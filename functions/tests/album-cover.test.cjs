const test = require("node:test");
const assert = require("node:assert/strict");

const { storagePathOf, unusedCoverPath } = require("../services/albumCover");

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

test("a link to someone else's file, or to another album's cover, never deletes it", () => {
  assert.equal(unused(link("someone-else/covers/1_theirs.png")), null);
  assert.equal(unused(link("owner/albums/a2/cover_1.png")), null);
  assert.equal(unused(link("owner/b1/c1/p1/media/image/1_page.png")), null);
});

test("reads the path from every link form the app stores", () => {
  assert.equal(storagePathOf(link(PHOTO)), PHOTO);
  assert.equal(storagePathOf(`http://127.0.0.1:9199/v0/b/bucket/o/${encodeURIComponent(PHOTO)}?alt=media`), PHOTO);
  assert.equal(storagePathOf(`https://storage.googleapis.com/bucket/${PHOTO}?x=1`), PHOTO);
});
