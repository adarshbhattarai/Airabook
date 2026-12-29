/**
 * Counts files the server makes for a book (video clips, narration and finished movies under renders/{bookId}/)
 * towards the book owner's quotaCounters.storageBytesUsed.
 *
 * `renderFiles/{hash of the path}` remembers what each file was charged. That makes a repeated or late Storage
 * event harmless, and a file that was never charged is never refunded. It is a top-level collection because the
 * refund for a deleted book arrives after the book and its subcollections are gone.
 */
const { createHash } = require("node:crypto");

const RENDER_FILES = "renderFiles";
const ATTEMPTS = 3;

/** The book a file under renders/ belongs to, or null for any other file. */
function renderBookId(path) {
  const [root, bookId, ...rest] = String(path || "").split("/");
  return root === "renders" && bookId && rest.some(Boolean) ? bookId : null;
}

function renderFileRef(db, path) {
  return db.collection(RENDER_FILES).doc(createHash("sha256").update(path).digest("hex"));
}

const usedBytes = (user) => user.data()?.quotaCounters?.storageBytesUsed || 0;

/** The file is already saved and paid for, so usage may pass the plan's limit. New uploads are then refused. */
async function chargeRenderFile({ db, path, bytes, generation }) {
  const bookId = renderBookId(path);
  if (!bookId || !(bytes > 0)) return { charged: 0 };
  const fileRef = renderFileRef(db, path);
  return db.runTransaction(async (tx) => {
    const book = await tx.get(db.collection("books").doc(bookId));
    const ownerId = book.exists ? book.data()?.ownerId : null;
    if (!ownerId) return { charged: 0 };
    const saved = await tx.get(fileRef);
    const previous = saved.exists ? saved.data() : null;
    if (previous && BigInt(previous.generation) >= BigInt(generation)) return { charged: 0 };
    // A replaced file stays with the owner it was charged to.
    const payerId = previous?.ownerId || ownerId;
    const userRef = db.collection("users").doc(payerId);
    const user = await tx.get(userRef);
    if (!user.exists) return { charged: 0 };
    const charged = bytes - (previous?.bytes || 0);
    tx.update(userRef, { "quotaCounters.storageBytesUsed": Math.max(0, usedBytes(user) + charged) });
    tx.set(fileRef, { path, bookId, ownerId: payerId, bytes, generation: String(generation) });
    return { charged };
  });
}

/** Without a `generation`, whatever was charged for the path is given back. */
async function refundRenderFile({ db, path, generation }) {
  if (!renderBookId(path)) return { refunded: 0 };
  const fileRef = renderFileRef(db, path);
  return db.runTransaction(async (tx) => {
    const saved = await tx.get(fileRef);
    // Not charged, refunded before, or already replaced by a newer file.
    if (!saved.exists || (generation && saved.data().generation !== String(generation))) return { refunded: 0 };
    const { ownerId, bytes } = saved.data();
    const userRef = db.collection("users").doc(ownerId);
    const user = await tx.get(userRef);
    if (user.exists) tx.update(userRef, { "quotaCounters.storageBytesUsed": Math.max(0, usedBytes(user) - bytes) });
    tx.delete(fileRef);
    return { refunded: bytes };
  });
}

/** Safe to repeat, so a failed database call is tried again before the event is given up. */
async function retried(work) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 500));
    }
  }
}

async function onRenderSaved({ db, bucket, path, bytes, generation }) {
  if (!renderBookId(path)) return;
  await retried(() => chargeRenderFile({ db, path, bytes, generation }));
  // The delete event of a file that lived briefly can arrive first and then finds nothing to refund.
  const [exists] = await retried(() => bucket.file(path).exists());
  if (!exists) await retried(() => refundRenderFile({ db, path, generation }));
}

const onRenderRemoved = ({ db, path, generation }) => retried(() => refundRenderFile({ db, path, generation }));

/**
 * For the admin recalculation: remembers every render file of the books a user owns, including those from before
 * files were counted, and returns their total size.
 */
async function countRenderFiles({ db, bucket, ownerId }) {
  const books = await db.collection("books").where("ownerId", "==", ownerId).get();
  let total = 0;
  for (const book of books.docs) {
    const [files] = await bucket.getFiles({ prefix: `renders/${book.id}/` });
    for (const file of files) {
      const bytes = parseInt(file.metadata?.size || "0", 10) || 0;
      if (!bytes) continue;
      await renderFileRef(db, file.name).set({
        path: file.name, bookId: book.id, ownerId, bytes, generation: String(file.metadata.generation),
      });
      total += bytes;
    }
  }
  return total;
}

module.exports = {
  RENDER_FILES,
  chargeRenderFile,
  countRenderFiles,
  onRenderRemoved,
  onRenderSaved,
  refundRenderFile,
  renderBookId,
};
