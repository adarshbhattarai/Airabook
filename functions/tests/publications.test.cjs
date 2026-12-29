const test = require("node:test");
const assert = require("node:assert/strict");

const { cleanPageHtml, publicationId, storageUrl } = require("../services/publicationService");

test("page HTML keeps formatting and drops everything that can run or escape the page", () => {
  const html = cleanPageHtml([
    '<h2 id="x" class="y">Title</h2>',
    '<p style="text-align:center;position:fixed;top:0" onclick="steal()">Hello <strong>you</strong></p>',
    "<script>steal()</script><style>body{display:none}</style>",
    '<iframe src="https://evil.example"></iframe><form action="https://evil.example"><input name="p"></form>',
    '<img src="https://img.example/a.jpg" onerror="steal()"><img src="data:dropzone/placeholder">',
    '<a href="javascript:steal()">bad</a><a href="https://ok.example">ok</a>',
    '<svg onload="steal()"></svg>',
  ].join(""));
  assert.match(html, /<h2>Title<\/h2>/);
  assert.match(html, /<p style="text-align:center">Hello <strong>you<\/strong><\/p>/);
  assert.match(html, /<img src="https:\/\/img\.example\/a\.jpg" \/>/);
  assert.match(html, /href="https:\/\/ok\.example" target="_blank" rel="noopener noreferrer nofollow ugc"/);
  assert.doesNotMatch(html, /steal|script|<style|iframe|form|input|position|dropzone|svg|onerror|class=|id=/);
});

test("missing HTML becomes an empty page", () => {
  assert.equal(cleanPageHtml(undefined), "");
  assert.equal(cleanPageHtml(null), "");
});

test("clip links point at the stored file and carry no expiring signature", () => {
  assert.equal(
    storageUrl("bucket", "renders/b1/c1/p1/a clip.mp4", ""),
    "https://firebasestorage.googleapis.com/v0/b/bucket/o/renders%2Fb1%2Fc1%2Fp1%2Fa%20clip.mp4?alt=media",
  );
  assert.match(storageUrl("bucket", "a.mp4", "127.0.0.1:9199"), /^http:\/\/127\.0\.0\.1:9199\/v0\/b\/bucket\/o\/a\.mp4/);
});

test("a book and its movie are published separately under fixed IDs", () => {
  assert.equal(publicationId("book", "b1"), "book_b1");
  assert.equal(publicationId("movie", "b1"), "movie_b1");
});
