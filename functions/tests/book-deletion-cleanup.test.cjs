const test = require("node:test");
const assert = require("node:assert/strict");

const {
  bookStoragePrefixes,
  cleanupDeletedBook,
  isCountedMedia,
} = require("../services/bookDeletionCleanup");

/** Minimal in-memory Firestore: documents keyed by full path. */
function fakeDb(initial = {}) {
  const docs = new Map(Object.entries(initial));
  const recursiveDeleted = [];

  const docRef = (path) => ({
    path,
    id: path.split("/").pop(),
    async get() {
      const data = docs.get(path);
      return { exists: data !== undefined, data: () => data, ref: docRef(path), id: path.split("/").pop() };
    },
    async set(data, options) { docs.set(path, options?.merge ? { ...(docs.get(path) || {}), ...data } : data); },
    async update(changes) { docs.set(path, { ...(docs.get(path) || {}), ...changes }); },
    async delete() { docs.delete(path); },
    collection: (name) => collectionRef(`${path}/${name}`),
    async listCollections() {
      const names = new Set();
      for (const key of docs.keys()) {
        if (key.startsWith(`${path}/`)) names.add(key.slice(path.length + 1).split("/")[0]);
      }
      return Array.from(names).map((name) => collectionRef(`${path}/${name}`));
    },
  });

  const collectionRef = (path) => ({
    path,
    id: path.split("/").pop(),
    doc: (id) => docRef(`${path}/${id}`),
    where: (field, op, value) => ({
      async get() {
        assert.equal(op, "==");
        const { docs: all } = await collectionRef(path).get();
        return { docs: all.filter((doc) => field.split(".").reduce((at, key) => at?.[key], doc.data()) === value) };
      },
    }),
    async get() {
      const depth = path.split("/").length + 1;
      const children = Array.from(docs.keys()).filter(
        (key) => key.startsWith(`${path}/`) && key.split("/").length === depth
      );
      return { docs: children.map((key) => ({ id: key.split("/").pop(), ref: docRef(key), data: () => docs.get(key) })) };
    },
  });

  return {
    docs,
    recursiveDeleted,
    collection: (name) => collectionRef(name),
    async runTransaction(fn) {
      const writes = [];
      const result = await fn({
        get: (ref) => ref.get(),
        set: (ref, data, options) => writes.push(() => ref.set(data, options)),
        update: (ref, data) => writes.push(() => {
          const current = { ...(docs.get(ref.path) || {}) };
          for (const [key, value] of Object.entries(data)) {
            const parts = key.split(".");
            let target = current;
            parts.slice(0, -1).forEach((part) => { target[part] = { ...(target[part] || {}) }; target = target[part]; });
            target[parts[parts.length - 1]] = value;
          }
          docs.set(ref.path, current);
        }),
      });
      for (const write of writes) await write();
      return result;
    },
    async recursiveDelete(ref) {
      recursiveDeleted.push(ref.path);
      for (const key of Array.from(docs.keys())) {
        if (key === ref.path || key.startsWith(`${ref.path}/`)) docs.delete(key);
      }
    },
  };
}

function fakeBucket(objects) {
  const store = new Map(Object.entries(objects));
  return {
    store,
    async getFiles({ prefix }) {
      const files = Array.from(store.keys())
        .filter((name) => name.startsWith(prefix))
        .map((name) => ({
          name,
          metadata: { size: String(store.get(name)) },
          async delete() { store.delete(name); },
        }));
      return [files];
    },
    file: (name) => ({ async delete() { store.delete(name); } }),
  };
}

const FieldValue = { serverTimestamp: () => "ts" };
const quietLog = { error() {}, log() {} };

test("only media under /media/image|video/ counts towards storage", () => {
  assert.equal(isCountedMedia("u1/b1/c1/p1/media/image/a.jpg"), true);
  assert.equal(isCountedMedia("u1/b1/_album_/_album_/media/video/v.mp4"), true);
  // Refunded one by one by onRenderFileDeleted, so counting them here would refund them twice.
  assert.equal(isCountedMedia("renders/b1/c1/p1/job/out.mp4"), false);
  assert.equal(isCountedMedia("u1/covers/c.jpg"), false);
});

test("storage prefixes are scoped to the book and skip unsafe ids", () => {
  assert.deepEqual(bookStoragePrefixes("b1", new Set(["owner", "coauthor"])),
    ["owner/b1/", "owner/books/b1/", "coauthor/b1/", "coauthor/books/b1/", "renders/b1/"]);
  assert.deepEqual(bookStoragePrefixes("b1", new Set(["bad/uid"])), ["renders/b1/"]);
  assert.deepEqual(bookStoragePrefixes("", new Set(["owner"])), []);
  assert.deepEqual(bookStoragePrefixes("../x", new Set(["owner"])), []);
});

test("deleting a book removes its album, assets, clips and subcollections and queues Spring cleanup", async () => {
  const db = fakeDb({
    "albums/b1": {
      accessPermission: { ownerId: "owner" },
      images: [
        {
          storagePath: "owner/b1/c1/p1/media/image/a.jpg",
          usedIn: [
            { bookId: "b1", chapterId: "c1", pageId: "p1" },
            { bookId: "other", chapterId: "oc", pageId: "op" },
          ],
        },
        { storagePath: "former/b1/c3/p3/media/image/gone-coauthor.jpg", usedIn: [] },
      ],
      videos: [],
    },
    "books/other/chapters/oc/pages/op": {
      media: [{ storagePath: "owner/b1/c1/p1/media/image/a.jpg" }, { storagePath: "owner/other/x/media/image/keep.jpg" }],
      embeddedMedia: [{ storagePath: "owner/b1/c1/p1/media/image/a.jpg" }],
    },
    "users/owner": { accessibleAlbums: [{ id: "b1" }, { id: "other" }], quotaCounters: { storageBytesUsed: 5000 } },
    "users/coauthor": { accessibleAlbums: [{ id: "b1" }] },
    "books/b1/movieJobs/j1": { status: "DONE" },
    "books/b1/movieJobs/j1/runs/r1": { status: "DONE" },
    "books/b1/movies/mov1": { status: "CLIPS_READY" },
    "books/b1/movies/mov1/versions/ex_1": { items: [] },
    "books/b1/movieBriefs/hash1": { json: "{}" },
    "books/b1/bookDrafts/bd_1": { status: "CHAPTER_READY" },
    "books/b1/chapters/c9": { title: "missed" },
    "books/b1/chapters/c9/pages/p9": { title: "missed" },
  });
  const bucket = fakeBucket({
    "owner/b1/c1/p1/media/image/a.jpg": 100,
    "owner/b1/_album_/_album_/media/video/v.mp4": 900,
    "coauthor/b1/c2/p2/media/image/b.png": 50,
    "former/b1/c3/p3/media/image/gone-coauthor.jpg": 25,
    "owner/books/b1/chapters/c1/pages/p1/narration/n1.mp3": 300,
    "coauthor/books/b1/chapters/c1/pages/p1/music/n2.mp3": 400,
    "renders/b1/c1/p1/job/out.mp4": 7000,
    "renders/b1/movies/mov1/out.mp4": 9000,
    "renders/b1/movies/mov1/ex_1/movie.mp4": 9000,
    "owner/other/x/media/image/keep.jpg": 10,
    "owner/b10/c/p/media/image/not-this-book.jpg": 10,
    "owner/books/b10/chapters/c/pages/p/narration/not-this-book.mp3": 10,
  });
  const result = await cleanupDeletedBook({
    db,
    bucket,
    FieldValue,
    bookId: "b1",
    bookData: {
      ownerId: "owner",
      members: { coauthor: "editor" },
      source: { type: "ACCOUNT_FILE", accountId: "acc", fileId: "file1", fileName: "x.pdf" },
    },
    log: quietLog,
  });

  const { storageRelease, ...tombstone } = db.docs.get("bookDeletions/b1");
  assert.deepEqual(storageRelease, { ownerId: "owner", bytes: 1075, applied: true });
  assert.deepEqual(tombstone, {
    bookId: "b1",
    ownerId: "owner",
    memberIds: ["coauthor"],
    status: "PENDING",
    attempts: 0,
    createdAt: "ts",
    leaseUntil: "ts",
    source: { type: "ACCOUNT_FILE", accountId: "acc", fileId: "file1" },
  });
  assert.equal(db.docs.has("albums/b1"), false);
  assert.deepEqual(db.docs.get("users/owner").accessibleAlbums, [{ id: "other" }]);
  assert.deepEqual(db.docs.get("users/coauthor").accessibleAlbums, []);
  assert.deepEqual(db.docs.get("books/other/chapters/oc/pages/op").media,
    [{ storagePath: "owner/other/x/media/image/keep.jpg" }]);
  assert.deepEqual(db.docs.get("books/other/chapters/oc/pages/op").embeddedMedia, []);

  assert.deepEqual(Array.from(bucket.store.keys()).sort(),
    ["owner/b10/c/p/media/image/not-this-book.jpg",
      "owner/books/b10/chapters/c/pages/p/narration/not-this-book.mp3", "owner/other/x/media/image/keep.jpg"]);
  assert.equal(db.docs.get("users/owner").quotaCounters.storageBytesUsed, 5000 - 1075);
  assert.equal(result.storage.deletedObjects, 9);

  for (const key of db.docs.keys()) assert.ok(!key.startsWith("books/b1/"), `left behind ${key}`);
  assert.ok(db.recursiveDeleted.indexOf("books/b1/chapters/c9/pages")
    < db.recursiveDeleted.indexOf("books/b1/chapters/c9"), "pages go before their chapter");
});

test("a book with nothing linked still queues Spring cleanup without a source", async () => {
  const db = fakeDb({});
  const result = await cleanupDeletedBook({
    db,
    bucket: fakeBucket({}),
    FieldValue,
    bookId: "b2",
    bookData: { ownerId: "owner" },
    log: quietLog,
  });
  assert.equal(db.docs.get("bookDeletions/b2").source, undefined);
  assert.equal(result.album.albumDeleted, false);
  assert.equal(db.docs.get("bookDeletions/b2").storageRelease, undefined);
});

test("one failing step does not stop the others", async () => {
  const db = fakeDb({ "albums/b3": { images: [], videos: [] } });
  const bucket = { async getFiles() { throw new Error("storage down"); } };
  const result = await cleanupDeletedBook({
    db,
    bucket,
    FieldValue,
    bookId: "b3",
    bookData: { ownerId: "owner" },
    log: quietLog,
  });
  assert.equal(db.docs.has("albums/b3"), false);
  assert.equal(result.storage.deletedObjects, 0);
  assert.equal(db.docs.get("bookDeletions/b3").status, "PENDING");
});

test("a failed quota update stays recorded and is applied once on retry", async () => {
  const db = fakeDb({ "users/owner": { quotaCounters: { storageBytesUsed: 1000 } } });
  const bucket = fakeBucket({ "owner/b4/c/p/media/image/x.jpg": 400 });
  const realTransaction = db.runTransaction;
  let calls = 0;
  db.runTransaction = async (fn) => {
    calls++;
    if (calls === 2) throw new Error("contention");
    return realTransaction(fn);
  };

  const result = await cleanupDeletedBook({
    db, bucket, FieldValue, bookId: "b4", bookData: { ownerId: "owner" }, log: quietLog,
  });

  assert.ok(result.storageUsage.error);
  assert.equal(bucket.store.size, 0);
  assert.deepEqual(db.docs.get("bookDeletions/b4").storageRelease, { ownerId: "owner", bytes: 400, applied: false });

  const { applyStorageRelease } = require("../services/bookDeletionCleanup");
  assert.deepEqual(await applyStorageRelease({ db, bookId: "b4" }), { applied: true, bytes: 400 });
  assert.equal((await applyStorageRelease({ db, bookId: "b4" })).applied, false);
  assert.equal(db.docs.get("users/owner").quotaCounters.storageBytesUsed, 600);
});

test("a rerun keeps a pending release and refunds only objects that were deleted", async () => {
  const db = fakeDb({ "users/owner": { quotaCounters: { storageBytesUsed: 1000 } } });
  const bucket = fakeBucket({ "owner/b5/c/p/media/image/ok.jpg": 300, "owner/b5/c/p/media/image/stuck.jpg": 400 });
  const realGetFiles = bucket.getFiles.bind(bucket);
  bucket.getFiles = async (options) => {
    const [files] = await realGetFiles(options);
    return [files.map((file) => (file.name.endsWith("stuck.jpg")
      ? { ...file, async delete() { throw new Error("denied"); } } : file))];
  };
  const realTransaction = db.runTransaction;
  let failApply = true;
  db.runTransaction = async (fn) => {
    const stack = new Error().stack || "";
    if (failApply && stack.includes("applyStorageRelease")) throw new Error("contention");
    return realTransaction(fn);
  };
  const run = () => cleanupDeletedBook({ db, bucket, FieldValue, bookId: "b5", bookData: { ownerId: "owner" }, log: quietLog });

  await run();
  assert.deepEqual(db.docs.get("bookDeletions/b5").storageRelease, { ownerId: "owner", bytes: 300, applied: false });
  assert.equal(db.docs.get("users/owner").quotaCounters.storageBytesUsed, 1000);

  failApply = false;
  await run();
  // The rerun keeps the pending 300 bytes and applies them; the stuck object stays charged.
  assert.equal(db.docs.get("bookDeletions/b5").storageRelease.applied, true);
  assert.equal(db.docs.get("users/owner").quotaCounters.storageBytesUsed, 700);
  assert.ok(bucket.store.has("owner/b5/c/p/media/image/stuck.jpg"));
});

test("deleting a book takes its published book and movie off the dashboard", async () => {
  const db = fakeDb({
    "publications/book_b6": { kind: "book" },
    "publications/book_b6/versions/v1/parts/0001": { html: "<p>Hi</p>" },
    "publications/movie_b6": { kind: "movie" },
    "publications/movie_b6/versions/v1/parts/0001": { url: "https://example.com/a.mp4" },
    "publications/book_other": { kind: "book" },
  });
  await cleanupDeletedBook({
    db, bucket: fakeBucket({}), FieldValue, bookId: "b6", bookData: { ownerId: "owner" }, log: quietLog,
  });
  assert.deepEqual([...db.docs.keys()].filter((key) => key.startsWith("publications/")), ["publications/book_other"]);
});

const coverLink = (path) => `https://firebasestorage.googleapis.com/v0/b/bucket/o/${encodeURIComponent(path)}?alt=media&token=t`;

/** Deletes book b7 with this cover and tells which of the files are left. */
const coversLeft = async (cover, docs = {}, bookData = { ownerId: "owner" }) => {
  const db = fakeDb({ "albums/b7": { accessPermission: { ownerId: "owner" }, coverImage: coverLink(cover) }, ...docs });
  const bucket = fakeBucket({ [cover]: 10 });
  await cleanupDeletedBook({
    db, bucket, FieldValue, bookId: "b7", bookData: { ...bookData, coverImageUrl: coverLink(cover) }, log: quietLog,
  });
  return [...bucket.store.keys()];
};

test("deleting a book deletes the cover uploaded for it", async () => {
  assert.deepEqual(await coversLeft("owner/covers/1.png"), []);
  assert.deepEqual(await coversLeft("owner/albums/b7/cover_1.png"), []);
  assert.deepEqual(await coversLeft("owner/b7/c1/p1/media/image/1.png"), []);
  assert.deepEqual(await coversLeft("owner/covers/1.png", {}, { ownerId: "owner", members: { owner: "Owner", coauthor: "Co-author" } }), []);
});

test("deleting a book keeps a cover file outside the owner's cover folders", async () => {
  for (const path of ["someone/covers/1.png", "coauthor/covers/1.png", "owner/other/c/p/media/image/1.png", "renders/other/1.png"]) {
    assert.deepEqual(await coversLeft(path, {}, { ownerId: "owner", members: { coauthor: "Co-author" } }), [path]);
  }
});

test("deleting a book keeps a cover another book, album or published page uses", async () => {
  const cover = "owner/covers/1.png";
  for (const docs of [
    { "books/b8": { ownerId: "owner", coverImageUrl: `${coverLink(cover)}2` } },
    { "books/b8": { ownerId: "someone", coverImageUrl: coverLink(cover) } },
    { "albums/a8": { accessPermission: { ownerId: "owner" }, images: [{ storagePath: cover }] } },
    { "publications/book_b8": { coverUrl: coverLink(cover) } },
  ]) assert.deepEqual(await coversLeft(cover, docs), [cover]);
});

test("an album of another account is left alone, with its files", async () => {
  const photo = "someone/b9/_album_/_album_/media/image/1.png";
  const album = { accessPermission: { ownerId: "someone" }, images: [{ storagePath: photo }] };
  const run = async (docs, members = {}) => {
    const db = fakeDb({ "users/someone": { accessibleAlbums: [{ id: "b9" }] }, ...docs });
    const bucket = fakeBucket({ [photo]: 10, "owner/b9/c/p/media/image/mine.png": 10 });
    await cleanupDeletedBook({ db, bucket, FieldValue, bookId: "b9", bookData: { ownerId: "owner", members }, log: quietLog });
    return { db, left: [...bucket.store.keys()] };
  };
  for (const members of [{}, { someone: "Co-author" }]) {
    const { db, left } = await run({ "albums/b9": album }, members);
    assert.deepEqual(left, [photo]);
    assert.deepEqual(db.docs.get("albums/b9"), album);
    assert.deepEqual(db.docs.get("users/someone").accessibleAlbums, [{ id: "b9" }]);
  }
  // Without an owner on the album, its photos of people outside the book are kept too.
  assert.deepEqual((await run({ "albums/b9": { ...album, accessPermission: {} } })).left, [photo]);
});
