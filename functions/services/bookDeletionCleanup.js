/**
 * Removes what a deleted book leaves behind in Firestore and Storage, and queues the
 * Spring-side cleanup (My files source, pgvector index, file references, import receipts).
 *
 * Every step is idempotent so a retry or a second run is safe.
 *
 * Storage layout this relies on:
 * - {uploaderUid}/{bookId}/... : page media, album media (_album_), video clips, written by the
 *   owner and by co-authors under their own uid.
 * - renders/{bookId}/...      : Manim renders written by Spring.
 */

const BOOK_DELETIONS = "bookDeletions";
const MEDIA_SEGMENTS = ["/media/image/", "/media/video/"];

/** Uploads under /media/image|video/ are the ones onMediaUpload counts towards storageBytesUsed. */
function isCountedMedia(path) {
  return typeof path === "string" && MEDIA_SEGMENTS.some((segment) => path.includes(segment));
}

/** Storage prefixes that only ever hold this book's objects. */
function bookStoragePrefixes(bookId, userIds) {
  if (!isSafeId(bookId)) return [];
  const prefixes = Array.from(userIds)
    .filter(isSafeId)
    .map((uid) => `${uid}/${bookId}/`);
  prefixes.push(`renders/${bookId}/`);
  return prefixes;
}

function isSafeId(value) {
  return typeof value === "string" && value.length > 0 && !value.includes("/") && value !== "." && value !== "..";
}

/** Owner plus members (co-authors) of the deleted book. */
function bookUserIds(bookData) {
  const members = bookData?.members || {};
  return new Set([bookData?.ownerId, ...Object.keys(members)].filter(Boolean));
}

/**
 * Write a tombstone that Spring polls. The book's `source` (the My files file an import created
 * the book from) is copied so Spring can find it without the deleted book document.
 */
async function queueSpringCleanup({ db, FieldValue, bookId, bookData }) {
  const tombstone = {
    bookId,
    ownerId: bookData?.ownerId || null,
    memberIds: Object.keys(bookData?.members || {}),
    status: "PENDING",
    attempts: 0,
    createdAt: FieldValue.serverTimestamp(),
    // Spring polls tombstones whose leaseUntil has passed; it starts out claimable.
    leaseUntil: FieldValue.serverTimestamp(),
  };
  const source = bookData?.source;
  if (source && typeof source === "object" && source.type === "ACCOUNT_FILE") {
    tombstone.source = {
      type: "ACCOUNT_FILE",
      accountId: source.accountId || null,
      fileId: source.fileId || null,
    };
  }
  await db.collection(BOOK_DELETIONS).doc(bookId).set(tombstone);
  return tombstone;
}

/**
 * Remove albums/{bookId}. Pages in OTHER books that embed this album's media lose those items,
 * and users lose the album from accessibleAlbums. The album document goes first so that
 * onMediaDelete finds no album and does not decrement storage a second time.
 */
async function deleteBookAlbum({ db, bookId, userIds, log = console }) {
  const albumRef = db.collection("albums").doc(bookId);
  const albumSnap = await albumRef.get();
  const affectedUsers = new Set(userIds);
  let pagesCleaned = 0;

  if (albumSnap.exists) {
    const album = albumSnap.data() || {};
    const ownerId = album.accessPermission?.ownerId;
    if (ownerId) affectedUsers.add(ownerId);
    Object.keys(album.accessPermission?.members || {}).forEach((uid) => affectedUsers.add(uid));

    const removeByPage = new Map();
    for (const item of [...(album.images || []), ...(album.videos || [])]) {
      if (!item || typeof item !== "object" || !item.storagePath) continue;
      for (const usage of item.usedIn || []) {
        if (!usage?.bookId || usage.bookId === bookId || !usage.chapterId || !usage.pageId) continue;
        const key = `${usage.bookId}/${usage.chapterId}/${usage.pageId}`;
        if (!removeByPage.has(key)) removeByPage.set(key, { usage, paths: new Set() });
        removeByPage.get(key).paths.add(item.storagePath);
      }
    }

    for (const { usage, paths } of removeByPage.values()) {
      try {
        const pageRef = db.collection("books").doc(usage.bookId)
          .collection("chapters").doc(usage.chapterId)
          .collection("pages").doc(usage.pageId);
        const pageSnap = await pageRef.get();
        if (!pageSnap.exists) continue;
        const page = pageSnap.data() || {};
        const media = page.media || [];
        const embedded = page.embeddedMedia || [];
        const keptMedia = media.filter((m) => !paths.has(m?.storagePath));
        const keptEmbedded = embedded.filter((m) => !paths.has(m?.storagePath));
        if (keptMedia.length !== media.length || keptEmbedded.length !== embedded.length) {
          await pageRef.update({ media: keptMedia, embeddedMedia: keptEmbedded });
          pagesCleaned++;
        }
      } catch (err) {
        log.error(`bookDeletion: failed to clean page ${usage.pageId} in book ${usage.bookId}:`, err?.message || err);
      }
    }

    await albumRef.delete();
  }

  await Promise.all(
    Array.from(affectedUsers).map(async (uid) => {
      try {
        const userRef = db.collection("users").doc(uid);
        const snap = await userRef.get();
        if (!snap.exists) return;
        const albums = snap.data()?.accessibleAlbums || [];
        const kept = albums.filter((a) => (typeof a === "string" ? a : a?.id) !== bookId);
        if (kept.length !== albums.length) await userRef.update({ accessibleAlbums: kept });
      } catch (err) {
        log.error(`bookDeletion: failed to update accessibleAlbums for ${uid}:`, err?.message || err);
      }
    })
  );

  return { albumDeleted: albumSnap.exists, pagesCleaned };
}

/**
 * Delete every object under the book's prefixes. Returns the bytes of counted media so the
 * caller can give them back to the owner's storage quota.
 */
async function deleteBookStorage({ bucket, bookId, userIds, log = console }) {
  let deletedObjects = 0;
  let countedBytes = 0;
  for (const prefix of bookStoragePrefixes(bookId, userIds)) {
    let files = [];
    try {
      [files] = await bucket.getFiles({ prefix });
    } catch (err) {
      log.error(`bookDeletion: could not list ${prefix}:`, err?.message || err);
      continue;
    }
    await Promise.all(
      files.map(async (file) => {
        try {
          await file.delete({ ignoreNotFound: true });
          deletedObjects++;
          if (isCountedMedia(file.name)) {
            countedBytes += parseInt(file.metadata?.size || "0", 10) || 0;
          }
        } catch (err) {
          log.error(`bookDeletion: failed to delete ${file.name}:`, err?.message || err);
        }
      })
    );
  }
  return { deletedObjects, countedBytes };
}

/**
 * Subcollections Firestore leaves behind when only the book document is deleted (movieJobs with
 * runs and revisions, and any chapter or page the client missed). Pages go before their chapter so
 * onChapterDeleted finds none and does not count them twice.
 */
async function deleteBookSubcollections({ db, bookId }) {
  const bookRef = db.collection("books").doc(bookId);
  const collections = await bookRef.listCollections();
  let deleted = 0;
  for (const collection of collections) {
    if (collection.id === "chapters") {
      const chapters = await collection.get();
      for (const chapter of chapters.docs) {
        await db.recursiveDelete(chapter.ref.collection("pages"));
        await db.recursiveDelete(chapter.ref);
        deleted++;
      }
    } else {
      await db.recursiveDelete(collection);
      deleted++;
    }
  }
  return { collectionsOrChaptersDeleted: deleted };
}

/** Runs every step; one failing step does not stop the others. */
async function cleanupDeletedBook({ db, bucket, FieldValue, addStorageUsage, bookId, bookData, log = console }) {
  const userIds = bookUserIds(bookData);
  const result = {};
  const step = async (name, fn) => {
    try {
      result[name] = await fn();
    } catch (err) {
      result[name] = { error: err?.message || String(err) };
      log.error(`bookDeletion: step ${name} failed for ${bookId}:`, err);
    }
  };

  await step("springCleanup", () => queueSpringCleanup({ db, FieldValue, bookId, bookData }).then(() => ({ queued: true })));
  await step("album", () => deleteBookAlbum({ db, bookId, userIds, log }));
  await step("storage", () => deleteBookStorage({ bucket, bookId, userIds, log }));
  const countedBytes = result.storage?.countedBytes || 0;
  if (countedBytes > 0 && bookData?.ownerId) {
    await step("storageUsage", () => addStorageUsage(db, bookData.ownerId, -countedBytes));
  }
  await step("subcollections", () => deleteBookSubcollections({ db, bookId }));
  return result;
}

module.exports = {
  BOOK_DELETIONS,
  bookStoragePrefixes,
  bookUserIds,
  cleanupDeletedBook,
  deleteBookAlbum,
  deleteBookStorage,
  deleteBookSubcollections,
  isCountedMedia,
  queueSpringCleanup,
};
