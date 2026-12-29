/**
 * Removes what a deleted book leaves behind in Firestore and Storage, and queues the
 * Spring-side cleanup (My files source, pgvector index, file references, import receipts).
 *
 * Every step is idempotent so a retry or a second run is safe.
 *
 * Storage layout this relies on:
 * - {uploaderUid}/{bookId}/... : page media, album media (_album_), video clips, written by the
 *   owner and by co-authors under their own uid.
 * - {uid}/books/{bookId}/...  : page narration and music, written by Spring under the uid of whoever made it.
 * - renders/{bookId}/...      : clips, narration and finished movies written by Spring and the renderer. Their
 *   bytes are given back by onRenderFileDeleted (renderStorage.js), not by the storage release below.
 */

const { deleteBookPublications } = require("./publicationService");
const { deleteCoverOfDeleted } = require("./albumCover");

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
    .flatMap((uid) => [`${uid}/${bookId}/`, `${uid}/books/${bookId}/`]);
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
  // Merge, so a rerun or a duplicate event keeps a storageRelease that is still pending.
  await db.collection(BOOK_DELETIONS).doc(bookId).set(tombstone, { merge: true });
  return tombstone;
}

/**
 * Remove albums/{bookId}. Pages in OTHER books that embed this album's media lose those items,
 * and users lose the album from accessibleAlbums. The album document goes first so that
 * onMediaDelete finds no album and does not decrement storage a second time.
 * An album that belongs to another account than the book is left alone.
 */
async function deleteBookAlbum({ db, bookId, ownerId: bookOwnerId, userIds, log = console }) {
  const albumRef = db.collection("albums").doc(bookId);
  const albumSnap = await albumRef.get();
  const affectedUsers = new Set(userIds);
  // Uploaders seen in the album's own paths ({uid}/{bookId}/...), including co-authors removed since.
  const uploaderIds = [];
  let pagesCleaned = 0;

  if (albumSnap.exists) {
    const album = albumSnap.data() || {};
    const ownerId = album.accessPermission?.ownerId;
    if (ownerId && ownerId !== bookOwnerId) {
      log.log(`bookDeletion: kept album ${bookId}, it belongs to another account`);
      return { albumDeleted: false, pagesCleaned, uploaderIds, otherOwnerId: ownerId };
    }
    if (ownerId) affectedUsers.add(ownerId);
    Object.keys(album.accessPermission?.members || {}).forEach((uid) => affectedUsers.add(uid));

    const removeByPage = new Map();
    for (const item of [...(album.images || []), ...(album.videos || [])]) {
      if (!item || typeof item !== "object" || !item.storagePath) continue;
      const [uploader, pathBookId] = String(item.storagePath).split("/");
      if (ownerId && pathBookId === bookId && isSafeId(uploader) && !uploaderIds.includes(uploader)) uploaderIds.push(uploader);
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

  return { albumDeleted: albumSnap.exists, pagesCleaned, uploaderIds };
}

/** Every object under the book's prefixes, and the bytes of the ones that count towards storage. */
async function listBookStorage({ bucket, bookId, userIds, log = console }) {
  const files = [];
  for (const prefix of bookStoragePrefixes(bookId, userIds)) {
    try {
      const [found] = await bucket.getFiles({ prefix });
      files.push(...found);
    } catch (err) {
      log.error(`bookDeletion: could not list ${prefix}:`, err?.message || err);
    }
  }
  const countedBytes = files
    .filter((file) => isCountedMedia(file.name))
    .reduce((sum, file) => sum + (parseInt(file.metadata?.size || "0", 10) || 0), 0);
  return { files, countedBytes };
}

async function deleteFiles({ files, log = console }) {
  let deletedObjects = 0;
  let deletedCountedBytes = 0;
  await Promise.all(
    files.map(async (file) => {
      try {
        await file.delete({ ignoreNotFound: true });
        deletedObjects++;
        if (isCountedMedia(file.name)) deletedCountedBytes += parseInt(file.metadata?.size || "0", 10) || 0;
      } catch (err) {
        log.error(`bookDeletion: failed to delete ${file.name}:`, err?.message || err);
      }
    })
  );
  return { deletedObjects, deletedCountedBytes };
}

/**
 * Record the bytes to give back on the tombstone, once, before any object is deleted. Recording
 * first means a failed quota update can be retried: Spring's cleanup worker applies a release
 * that is still unapplied.
 */
async function recordStorageRelease({ db, bookId, ownerId, bytes }) {
  const ref = db.collection(BOOK_DELETIONS).doc(bookId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? snap.data()?.storageRelease : null;
    // An applied release belongs to an earlier deletion of the same book ID; a pending one is kept.
    if (existing && !existing.applied) return { release: existing, created: false };
    const release = { ownerId, bytes, applied: false };
    tx.set(ref, { storageRelease: release }, { merge: true });
    return { release, created: true };
  });
}

/** After deleting, lower a pending release to the bytes that were really deleted. */
async function confirmStorageRelease({ db, bookId, bytes }) {
  const ref = db.collection(BOOK_DELETIONS).doc(bookId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const release = snap.exists ? snap.data()?.storageRelease : null;
    if (!release || release.applied) return;
    tx.set(ref, { storageRelease: { ...release, bytes: Math.min(release.bytes || 0, bytes) } }, { merge: true });
  });
}

/** Apply the recorded release to users/{ownerId}.quotaCounters.storageBytesUsed exactly once. */
async function applyStorageRelease({ db, bookId }) {
  const ref = db.collection(BOOK_DELETIONS).doc(bookId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const release = snap.exists ? snap.data()?.storageRelease : null;
    if (!release || release.applied) return { applied: false, reason: release ? "ALREADY_APPLIED" : "NONE" };
    const userRef = db.collection("users").doc(release.ownerId);
    const user = await tx.get(userRef);
    if (user.exists) {
      const current = user.data()?.quotaCounters?.storageBytesUsed || 0;
      tx.update(userRef, { "quotaCounters.storageBytesUsed": Math.max(0, current - (release.bytes || 0)) });
    }
    tx.set(ref, { storageRelease: { ...release, applied: true } }, { merge: true });
    return { applied: true, bytes: release.bytes };
  });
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
async function cleanupDeletedBook({ db, bucket, FieldValue, bookId, bookData, log = console }) {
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
  // Before the media goes, so nobody opens a public copy with missing pictures.
  await step("publications", () => deleteBookPublications({ db, bookId }));
  await step("album", () => deleteBookAlbum({ db, bookId, ownerId: bookData?.ownerId, userIds, log }));
  (result.album?.uploaderIds || []).forEach((uid) => userIds.add(uid));
  if (result.album?.otherOwnerId) userIds.delete(result.album.otherOwnerId);
  await step("storage", async () => {
    const { files, countedBytes } = await listBookStorage({ bucket, bookId, userIds, log });
    let created = false;
    if (countedBytes > 0 && bookData?.ownerId) {
      // Throws when it can't be recorded, so nothing is deleted without a way to give the bytes back.
      ({ created } = await recordStorageRelease({ db, bookId, ownerId: bookData.ownerId, bytes: countedBytes }));
    }
    const { deletedObjects, deletedCountedBytes } = await deleteFiles({ files, log });
    if (created && deletedCountedBytes < countedBytes) {
      // Objects that failed to delete stay charged; a later run picks them up.
      await confirmStorageRelease({ db, bookId, bytes: deletedCountedBytes });
    }
    return { deletedObjects, countedBytes: deletedCountedBytes };
  });
  await step("storageUsage", () => applyStorageRelease({ db, bookId }));
  // After the album and the published copies are gone, so only uses elsewhere keep the cover.
  if (bookData?.coverImageUrl) {
    await step("cover", () => deleteCoverOfDeleted({
      db, bucket, id: bookId, ownerId: bookData.ownerId, cover: bookData.coverImageUrl, log,
    }));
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
  applyStorageRelease,
  listBookStorage,
  recordStorageRelease,
  deleteBookSubcollections,
  isCountedMedia,
  queueSpringCleanup,
};
