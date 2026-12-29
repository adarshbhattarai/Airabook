/**
 * Publishing a book, or the movie made from it.
 *
 * Publishing writes a copy that is safe to show to anyone. The private book document stays private:
 * it holds members, permissions, the source file and every later edit.
 *
 *   publications/{kind}_{bookId}                              what the dashboard lists, one small document
 *   publications/{kind}_{bookId}/versions/{versionId}/parts/{0001}   one page, or one clip
 *
 * The ID is fixed per book and kind, so links survive an update and book deletion can find both
 * documents without a query. `versionId` points at the parts to show. An update writes new parts
 * first and then switches, so readers never see half of an update.
 *
 * Media is linked, not copied: it lives under the book's Storage prefixes and goes with the book.
 */
const sanitizeHtml = require("sanitize-html");

const PUBLICATIONS = "publications";
const KINDS = ["book", "movie"];
const MAX_PARTS = 500;
const MAX_DESCRIPTION = 280;
// Firestore allows 1 MiB a document; leave room for the media list and field names.
const MAX_PART_BYTES = 900 * 1024;
const WRITES_PER_BATCH = 20;

class PublishError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const isKind = (kind) => KINDS.includes(kind);
const publicationId = (kind, bookId) => `${kind}_${bookId}`;
const text = (value) => (typeof value === "string" ? value.trim() : "");
const partId = (index) => String(index + 1).padStart(4, "0");
const compareOrder = (a, b) => {
  const left = String(a.order ?? "");
  const right = String(b.order ?? "");
  return left < right ? -1 : left > right ? 1 : 0;
};
const millis = (value) => {
  if (typeof value?.toMillis === "function") return value.toMillis();
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i];

/**
 * Page HTML is written by one user and shown to others, so only plain formatting survives:
 * no scripts, handlers, frames, forms, ids, classes or positioning.
 */
function cleanPageHtml(html) {
  return sanitizeHtml(String(html || ""), {
    allowedTags: [
      "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "sub", "sup",
      "ul", "ol", "li", "blockquote", "pre", "code", "a", "span", "div", "figure", "figcaption", "img", "video",
      "table", "thead", "tbody", "tr", "th", "td",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt"],
      video: ["src", "controls", "preload"],
      ol: ["start"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
      "*": ["style"],
    },
    allowedStyles: {
      "*": {
        color: COLOR,
        "background-color": COLOR,
        "text-align": [/^(left|right|center|justify)$/],
        "font-weight": [/^(bold|normal|[1-9]00)$/],
        "font-style": [/^(italic|normal)$/],
        "text-decoration": [/^(underline|line-through|none)$/],
      },
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https"], video: ["http", "https"] },
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow ugc" }),
      video: sanitizeHtml.simpleTransform("video", { controls: "", preload: "metadata" }),
    },
    exclusiveFilter: (frame) => (frame.tag === "img" || frame.tag === "video") && !frame.attribs.src,
  });
}

/** A public URL for an object that storage.rules lets anyone read. Unlike a signed URL it does not expire. */
function storageUrl(bucketName, storagePath, emulatorHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
  const origin = emulatorHost ? `http://${emulatorHost.replace(/^https?:\/\//, "")}` : "https://firebasestorage.googleapis.com";
  return `${origin}/v0/b/${bucketName}/o/${encodeURIComponent(storagePath)}?alt=media`;
}

const webUrl = (value) => (/^https?:\/\//i.test(text(value)) ? text(value) : null);

function pageMedia(page) {
  return (Array.isArray(page.media) ? page.media : [])
    .map((item) => ({ type: item?.type === "video" ? "video" : "image", url: webUrl(item?.url) }))
    .filter((item) => item.url);
}

async function readChapters({ db, bookId, fields }) {
  const chaptersRef = db.collection("books").doc(bookId).collection("chapters");
  const snapshot = await chaptersRef.get();
  const chapters = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })).sort(compareOrder);
  return Promise.all(chapters.map(async (chapter) => {
    const pages = await chaptersRef.doc(chapter.id).collection("pages").select(...fields).get();
    return {
      id: chapter.id,
      title: text(chapter.title) || "Untitled chapter",
      pages: pages.docs.map((doc) => ({ id: doc.id, ...doc.data() })).sort(compareOrder),
    };
  }));
}

/** Pages in reading order. Empty pages are left out. */
async function buildBook({ db, bookId }) {
  const chapters = await readChapters({ db, bookId, fields: ["note", "media", "pageName", "order"] });
  const parts = [];
  const contents = [];
  for (const chapter of chapters) {
    const firstPart = parts.length;
    for (const page of chapter.pages) {
      const html = cleanPageHtml(page.note);
      const media = pageMedia(page);
      const hasText = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).trim().length > 0;
      if (!hasText && !media.length && !/<(img|video)\b/.test(html)) continue;
      parts.push({ kind: "page", title: text(page.pageName), chapterTitle: chapter.title, html, media });
    }
    if (parts.length > firstPart) contents.push({ title: chapter.title, part: firstPart + 1 });
  }
  return { parts, contents };
}

/** The clips the Movies page plays: the newest clip of each page when it is finished, in book order. */
async function buildMovie({ db, bookId, bucketName }) {
  const jobsSnapshot = await db.collection("books").doc(bookId).collection("movieJobs")
    .select("pageId", "storagePath", "previewUrl", "updatedAt", "createdAt").get();
  if (jobsSnapshot.empty) return { parts: [], contents: [] };
  const newest = new Map();
  jobsSnapshot.docs.map((doc) => doc.data())
    .sort((a, b) => millis(b.updatedAt || b.createdAt) - millis(a.updatedAt || a.createdAt))
    .forEach((job) => { if (job.pageId && !newest.has(job.pageId)) newest.set(job.pageId, job); });

  const chapters = await readChapters({ db, bookId, fields: ["pageName", "order"] });
  const parts = [];
  for (const chapter of chapters) {
    chapter.pages.forEach((page, index) => {
      const job = newest.get(page.id);
      if (!job?.previewUrl) return;
      // Clip previews can be signed links that expire, so link the stored file whenever it is known.
      const url = text(job.storagePath) ? storageUrl(bucketName, text(job.storagePath)) : webUrl(job.previewUrl);
      if (url) parts.push({ kind: "clip", title: text(page.pageName) || `${chapter.title}, page ${index + 1}`, url });
    });
  }
  return { parts, contents: [] };
}

const build = (kind, args) => (kind === "movie" ? buildMovie(args) : buildBook(args));

async function requireOwnedBook({ db, bookId, uid }) {
  if (!text(bookId) || bookId.includes("/")) throw new PublishError("invalid-argument", "Choose a book to publish.");
  const snapshot = await db.collection("books").doc(bookId).get();
  if (!snapshot.exists) throw new PublishError("not-found", "This book no longer exists.");
  const book = snapshot.data();
  if (book.ownerId !== uid) throw new PublishError("permission-denied", "Only the book's owner can publish it.");
  return book;
}

const bookTitle = (book) => text(book.babyName) || text(book.title) || "Untitled book";
const bookCover = (book) => webUrl(book.coverImageUrl) || webUrl(book.coverImage);

async function authorName({ db, uid }) {
  const user = await db.collection("users").doc(uid).get();
  return text(user.exists ? user.data().displayName : "") || "Airabook author";
}

/** What the Publish dialog shows: what is ready, and what is already public. */
async function getOptions({ db, bucketName, bookId, uid }) {
  const book = await requireOwnedBook({ db, bookId, uid });
  const [author, ...kinds] = await Promise.all([
    authorName({ db, uid }),
    ...KINDS.map(async (kind) => {
      const [content, live] = await Promise.all([
        build(kind, { db, bookId, bucketName }),
        db.collection(PUBLICATIONS).doc(publicationId(kind, bookId)).get(),
      ]);
      return [kind, {
        parts: content.parts.length,
        chapters: content.contents.length,
        published: live.exists
          ? { id: live.id, description: live.data().description || "", updatedAt: millis(live.data().updatedAt) }
          : null,
      }];
    }),
  ]);
  return { bookId, title: bookTitle(book), coverUrl: bookCover(book), authorName: author, ...Object.fromEntries(kinds) };
}

async function writeParts({ db, versionRef, parts }) {
  for (let start = 0; start < parts.length; start += WRITES_PER_BATCH) {
    // Pages can be large and a commit is limited to 10 MiB, so batches stay small.
    let batch = db.batch();
    let bytes = 0;
    for (let index = start; index < Math.min(start + WRITES_PER_BATCH, parts.length); index += 1) {
      const size = Buffer.byteLength(JSON.stringify(parts[index]));
      if (bytes && bytes + size > 5 * 1024 * 1024) {
        await batch.commit();
        batch = db.batch();
        bytes = 0;
      }
      batch.set(versionRef.collection("parts").doc(partId(index)), { ...parts[index], index: index + 1 });
      bytes += size;
    }
    await batch.commit();
  }
}

/** Publishes, or updates what is already public. The owner of the book only. */
async function publish({ db, FieldValue, bucketName, bookId, kind, description, uid, log = console }) {
  if (!isKind(kind)) throw new PublishError("invalid-argument", "Choose a book or a movie to publish.");
  await requireOwnedBook({ db, bookId, uid });
  const { parts, contents } = await build(kind, { db, bookId, bucketName });
  if (!parts.length) {
    throw new PublishError("failed-precondition", kind === "movie"
      ? "This book has no finished clips yet."
      : "This book has no pages with content yet.");
  }
  if (parts.length > MAX_PARTS) {
    throw new PublishError("failed-precondition", `Up to ${MAX_PARTS} pages can be published. This book has ${parts.length}.`);
  }
  const tooLarge = parts.findIndex((part) => Buffer.byteLength(JSON.stringify(part)) > MAX_PART_BYTES);
  if (tooLarge >= 0) {
    throw new PublishError("failed-precondition", `Page ${tooLarge + 1} is too large to publish. Split it into two pages.`);
  }

  const author = await authorName({ db, uid });
  const id = publicationId(kind, bookId);
  const ref = db.collection(PUBLICATIONS).doc(id);
  const versionRef = ref.collection("versions").doc();
  const bookRef = db.collection("books").doc(bookId);
  let previousVersion;
  try {
    await writeParts({ db, versionRef, parts });
    previousVersion = await db.runTransaction(async (tx) => {
      const [bookSnap, current] = await Promise.all([tx.get(bookRef), tx.get(ref)]);
      // Read again: the book may have been deleted or handed over while its pages were copied.
      if (!bookSnap.exists || bookSnap.data().ownerId !== uid) {
        throw new PublishError("not-found", "This book no longer exists.");
      }
      const book = bookSnap.data();
      const now = FieldValue.serverTimestamp();
      tx.set(ref, {
        kind,
        bookId,
        title: bookTitle(book),
        description: text(description).slice(0, MAX_DESCRIPTION),
        authorName: author,
        coverUrl: bookCover(book),
        partCount: parts.length,
        contents,
        versionId: versionRef.id,
        // An update keeps its place on the dashboard, so republishing is not a way to the top.
        publishedAt: current.exists ? current.data().publishedAt : now,
        updatedAt: now,
      });
      tx.update(bookRef, { [`published.${kind}`]: now });
      return current.exists ? current.data().versionId : null;
    });
  } catch (error) {
    await db.recursiveDelete(versionRef)
      .catch((cleanupError) => log.error(`publish: could not remove unused version of ${id}:`, cleanupError));
    throw error;
  }
  if (previousVersion) {
    await db.recursiveDelete(ref.collection("versions").doc(previousVersion))
      .catch((error) => log.error(`publish: could not remove the old version of ${id}:`, error));
  }
  return { id, partCount: parts.length };
}

/** Makes a book or movie private again. The owner, or an admin taking something down. */
async function unpublish({ db, FieldValue, bookId, kind, uid, isAdmin = false }) {
  if (!isKind(kind)) throw new PublishError("invalid-argument", "Choose a book or a movie.");
  if (!isAdmin) await requireOwnedBook({ db, bookId, uid });
  const ref = db.collection(PUBLICATIONS).doc(publicationId(kind, bookId));
  // The listed document goes first, so it leaves the dashboard at once.
  await ref.delete();
  await db.recursiveDelete(ref);
  const bookRef = db.collection("books").doc(bookId);
  if ((await bookRef.get()).exists) await bookRef.update({ [`published.${kind}`]: FieldValue.delete() });
}

/** Book deletion: removes both the published book and the published movie. */
async function deleteBookPublications({ db, bookId }) {
  for (const kind of KINDS) {
    const ref = db.collection(PUBLICATIONS).doc(publicationId(kind, bookId));
    await ref.delete();
    await db.recursiveDelete(ref);
  }
  return { deleted: true };
}

/** Changing a cover deletes the old image, so published copies must follow or they show a broken picture. */
async function updatePublishedCover({ db, bookId, coverUrl }) {
  await Promise.all(KINDS.map(async (kind) => {
    const ref = db.collection(PUBLICATIONS).doc(publicationId(kind, bookId));
    if ((await ref.get()).exists) await ref.update({ coverUrl: webUrl(coverUrl) });
  }));
}

module.exports = {
  PUBLICATIONS, MAX_PARTS, PublishError, publicationId, cleanPageHtml, storageUrl,
  getOptions, publish, unpublish, deleteBookPublications, updatePublishedCover,
};
