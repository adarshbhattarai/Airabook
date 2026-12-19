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
    async set(data) { docs.set(path, data); },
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
  };
}

const FieldValue = { serverTimestamp: () => "ts" };
const quietLog = { error() {}, log() {} };

test("only media under /media/image|video/ counts towards storage", () => {
  assert.equal(isCountedMedia("u1/b1/c1/p1/media/image/a.jpg"), true);
  assert.equal(isCountedMedia("u1/b1/_album_/_album_/media/video/v.mp4"), true);
  assert.equal(isCountedMedia("renders/b1/c1/p1/job/out.mp4"), false);
  assert.equal(isCountedMedia("u1/covers/c.jpg"), false);
});

test("storage prefixes are scoped to the book and skip unsafe ids", () => {
  assert.deepEqual(bookStoragePrefixes("b1", new Set(["owner", "coauthor"])),
    ["owner/b1/", "coauthor/b1/", "renders/b1/"]);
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
      ],
      videos: [],
    },
    "books/other/chapters/oc/pages/op": {
      media: [{ storagePath: "owner/b1/c1/p1/media/image/a.jpg" }, { storagePath: "owner/other/x/media/image/keep.jpg" }],
      embeddedMedia: [{ storagePath: "owner/b1/c1/p1/media/image/a.jpg" }],
    },
    "users/owner": { accessibleAlbums: [{ id: "b1" }, { id: "other" }] },
    "users/coauthor": { accessibleAlbums: [{ id: "b1" }] },
    "books/b1/movieJobs/j1": { status: "DONE" },
    "books/b1/movieJobs/j1/runs/r1": { status: "DONE" },
    "books/b1/chapters/c9": { title: "missed" },
    "books/b1/chapters/c9/pages/p9": { title: "missed" },
  });
  const bucket = fakeBucket({
    "owner/b1/c1/p1/media/image/a.jpg": 100,
    "owner/b1/_album_/_album_/media/video/v.mp4": 900,
    "coauthor/b1/c2/p2/media/image/b.png": 50,
    "renders/b1/c1/p1/job/out.mp4": 7000,
    "owner/other/x/media/image/keep.jpg": 10,
    "owner/b10/c/p/media/image/not-this-book.jpg": 10,
  });
  const usage = [];

  const result = await cleanupDeletedBook({
    db,
    bucket,
    FieldValue,
    addStorageUsage: async (_db, uid, delta) => usage.push([uid, delta]),
    bookId: "b1",
    bookData: {
      ownerId: "owner",
      members: { coauthor: "editor" },
      source: { type: "ACCOUNT_FILE", accountId: "acc", fileId: "file1", fileName: "x.pdf" },
    },
    log: quietLog,
  });

  assert.deepEqual(db.docs.get("bookDeletions/b1"), {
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
    ["owner/b10/c/p/media/image/not-this-book.jpg", "owner/other/x/media/image/keep.jpg"]);
  assert.deepEqual(usage, [["owner", -1050]]);
  assert.equal(result.storage.deletedObjects, 4);

  for (const key of db.docs.keys()) assert.ok(!key.startsWith("books/b1/"), `left behind ${key}`);
  assert.ok(db.recursiveDeleted.indexOf("books/b1/chapters/c9/pages")
    < db.recursiveDeleted.indexOf("books/b1/chapters/c9"), "pages go before their chapter");
});

test("a book with nothing linked still queues Spring cleanup without a source", async () => {
  const db = fakeDb({});
  const usage = [];
  const result = await cleanupDeletedBook({
    db,
    bucket: fakeBucket({}),
    FieldValue,
    addStorageUsage: async (...args) => usage.push(args),
    bookId: "b2",
    bookData: { ownerId: "owner" },
    log: quietLog,
  });
  assert.equal(db.docs.get("bookDeletions/b2").source, undefined);
  assert.equal(result.album.albumDeleted, false);
  assert.deepEqual(usage, []);
});

test("one failing step does not stop the others", async () => {
  const db = fakeDb({ "albums/b3": { images: [], videos: [] } });
  const bucket = { async getFiles() { throw new Error("storage down"); } };
  const result = await cleanupDeletedBook({
    db,
    bucket,
    FieldValue,
    addStorageUsage: async () => {},
    bookId: "b3",
    bookData: { ownerId: "owner" },
    log: quietLog,
  });
  assert.equal(db.docs.has("albums/b3"), false);
  assert.equal(result.storage.deletedObjects, 0);
  assert.equal(db.docs.get("bookDeletions/b3").status, "PENDING");
});
