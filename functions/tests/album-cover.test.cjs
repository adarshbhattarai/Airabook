const test = require("node:test");
const assert = require("node:assert/strict");

const { deleteCoverOfDeleted, deleteUnusedCover, storagePathOf, unusedCoverPath } = require("../services/albumCover");

const link = (path, token = "t1") => `https://firebasestorage.googleapis.com/v0/b/bucket/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
const PHOTO = "owner/a1/_album_/_album_/media/image/1_beach.png";
const COVER = "owner/albums/a1/cover_1_mine.png";
const album = (change = {}) => ({
  accessPermission: { ownerId: "owner" }, coverImage: null, videos: [], images: [{ url: link(PHOTO), storagePath: PHOTO }], ...change,
});
const unused = (oldCover, change, otherLinks) => unusedCoverPath({ oldCover, albumId: "a1", album: album(change), otherLinks });

test("a photo that became the cover by itself is kept", () => {
  assert.equal(unused(link(PHOTO)), null);
  assert.equal(unused(link(PHOTO, "another-token")), null);
  assert.equal(unused(link(PHOTO), { images: [link(PHOTO)] }), null);
});

test("an uploaded cover that nothing uses any more is cleaned up", () => {
  assert.equal(unused(link(COVER)), COVER);
  assert.equal(unused(link("owner/covers/1_mine.png")), "owner/covers/1_mine.png");
  assert.equal(unused(link(COVER), { coverImage: link("owner/albums/a1/cover_2_new.png") }), COVER);
});

test("an uploaded cover is kept while the album, its book or its published page uses it", () => {
  assert.equal(unused(link(COVER), { images: [{ url: "https://cdn.example/x.png", storagePath: COVER }] }), null);
  assert.equal(unused(link(COVER), { videos: [link(COVER, "t2")] }), null);
  assert.equal(unused(link(COVER), { coverImage: link(COVER, "t2") }), null);
  assert.equal(unused(link(COVER), {}, [null, link(COVER, "t2")]), null);
});

test("the file is kept when it cannot be told what it is or whose it is", () => {
  assert.equal(unused("https://images.example/beach.png"), null);
  assert.equal(unused(link(COVER), { images: [{ url: "https://images.example/unknown.png" }] }), null);
  assert.equal(unused(link(COVER), { accessPermission: {} }), null);
  assert.equal(unused(null), null);
  assert.equal(storagePathOf("https://x/v0/b/bucket/o/%E0%A4%A?alt=media"), null);
});

test("only this album's own cover folders qualify", () => {
  assert.equal(unused(link("someone-else/covers/1_theirs.png")), null);
  assert.equal(unused(link("owner/albums/a2/cover_1.png")), null);
  assert.equal(unused(link("owner/b1/c1/p1/media/image/1_page.png")), null);
});

test("reads the path from every link form the app stores", () => {
  assert.equal(storagePathOf(link(PHOTO)), PHOTO);
  assert.equal(storagePathOf(`http://127.0.0.1:9199/v0/b/bucket/o/${encodeURIComponent(PHOTO)}?alt=media`), PHOTO);
  assert.equal(storagePathOf(`https://storage.googleapis.com/bucket/${PHOTO}?x=1`), PHOTO);
});

const run = async (docs, change = {}) => {
  const deleted = [];
  const db = {
    collection: (name) => ({ doc: (id) => `${name}/${id}` }),
    getAll: async (...paths) => paths.map((path) => ({ data: () => docs[path] })),
  };
  const bucket = { file: (path) => ({ delete: async () => { deleted.push(path); } }) };
  await deleteUnusedCover({ db, bucket, albumId: "a1", bookId: "a1", ownerId: "owner", oldCover: link(COVER), log: { log() {}, warn() {} }, ...change });
  return deleted;
};

test("a book's old cover is deleted once the book, its album and its published pages use another", async () => {
  const docs = { "albums/a1": album(), "books/a1": { coverImageUrl: null }, "publications/book_a1": { coverUrl: null } };
  assert.deepEqual(await run(docs), [COVER]);
  assert.deepEqual(await run({}), [COVER]);
  assert.deepEqual(await run({ ...docs, "publications/movie_a1": { coverUrl: link(COVER) } }), []);
  assert.deepEqual(await run({ ...docs, "books/a1": { coverImageUrl: link(COVER) } }), []);
  assert.deepEqual(await run(docs, { oldCover: link(PHOTO) }), []);
  assert.deepEqual(await run(docs, { ownerId: undefined, albumId: "missing" }), []);
});

test("an error while checking keeps the file and does not fail the update", async () => {
  assert.deepEqual(await run({}, { db: { collection: () => { throw new Error("offline"); } } }), []);
});

/** Runs deleteCoverOfDeleted for the deleted album a1 and lists the deleted files. */
const runDeleted = async (docs, change = {}) => {
  const deleted = [];
  const db = {
    collection: (name) => ({
      where: (field, op, value) => ({
        get: async () => ({
          docs: Object.entries(docs)
            .filter(([path, data]) => path.startsWith(`${name}/`) && field.split(".").reduce((at, key) => at?.[key], data) === value)
            .map(([, data]) => ({ data: () => data })),
        }),
      }),
    }),
  };
  const bucket = { file: (path) => ({ delete: async () => { deleted.push(path); } }) };
  await deleteCoverOfDeleted({ db, bucket, id: "a1", ownerId: "owner", cover: link(COVER), log: { log() {}, warn() {} }, ...change });
  return deleted;
};

test("the cover of a deleted album goes when nothing else uses it", async () => {
  assert.deepEqual(await runDeleted({}), [COVER]);
  assert.deepEqual(await runDeleted({ "albums/a2": album() }), [COVER]);
  assert.deepEqual(await runDeleted({ "albums/a2": album({ coverImage: link(COVER, "t2") }) }), []);
  assert.deepEqual(await runDeleted({ "albums/a2": album({ videos: [link(COVER)] }) }), []);
  assert.deepEqual(await runDeleted({ "albums/a1": album({ coverImage: link(COVER) }) }), [], "the album could not be deleted");
  assert.deepEqual(await runDeleted({ "books/b2": { ownerId: "someone", coverImageUrl: link(COVER) } }), []);
});

test("the cover of a deleted album is kept when it is not clearly the owner's", async () => {
  assert.deepEqual(await runDeleted({}, { ownerId: undefined }), []);
  assert.deepEqual(await runDeleted({}, { cover: link("someone/covers/1.png") }), []);
  assert.deepEqual(await runDeleted({}, { cover: "https://images.example/beach.png" }), []);
  assert.deepEqual(await runDeleted({}, { cover: null }), []);
  assert.deepEqual(await runDeleted({}, { db: { collection: () => { throw new Error("offline"); } } }), []);
});
