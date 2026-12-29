const test = require("node:test");
const assert = require("node:assert/strict");

const {
  RENDER_FILES, chargeRenderFile, countRenderFiles, onRenderRemoved, onRenderSaved, renderBookId,
} = require("../services/renderStorage");

const MOVIE = "renders/b1/movies/m1/exp1/movie.mp4";

function fakeDb(initial) {
  const docs = new Map(Object.entries(initial));
  const snapshot = (path) => ({ id: path.split("/").pop(), exists: docs.has(path), data: () => docs.get(path) });
  const ref = (path) => ({ path, async set(data) { docs.set(path, data); } });
  return {
    docs,
    failures: 0,
    used: (uid) => docs.get(`users/${uid}`).quotaCounters.storageBytesUsed,
    charged: () => [...docs.keys()].filter((key) => key.startsWith(`${RENDER_FILES}/`)).map((key) => docs.get(key)),
    collection: (name) => ({
      doc: (id) => ref(`${name}/${id}`),
      where: (field, _op, value) => ({
        async get() {
          return { docs: [...docs.keys()].filter((key) => key.startsWith(`${name}/`) && docs.get(key)[field] === value).map(snapshot) };
        },
      }),
    }),
    async runTransaction(work) {
      if (this.failures > 0) {
        this.failures--;
        throw new Error("contention");
      }
      return work({
        get: async (target) => snapshot(target.path),
        set: (target, data) => docs.set(target.path, data),
        delete: (target) => docs.delete(target.path),
        update: (target, change) => docs.set(target.path, {
          ...docs.get(target.path), quotaCounters: { storageBytesUsed: change["quotaCounters.storageBytesUsed"] },
        }),
      });
    },
  };
}

const setUp = (used = 1000) => fakeDb({
  "books/b1": { ownerId: "owner" },
  "users/owner": { quotaCounters: { storageBytesUsed: used } },
});
const bucket = (exists = true) => ({ file: () => ({ exists: async () => [exists] }) });

test("only files of a book under renders/ belong to a book", () => {
  assert.equal(renderBookId(MOVIE), "b1");
  assert.equal(renderBookId("renders/video.mp4"), null);
  assert.equal(renderBookId("owner/b1/c1/p1/media/video/a.mp4"), null);
  assert.equal(renderBookId(undefined), null);
});

test("a saved file counts once and its deletion gives the bytes back once", async () => {
  const db = setUp();
  const saved = { db, bucket: bucket(), path: MOVIE, bytes: 500, generation: "10" };
  await onRenderSaved(saved);
  await onRenderSaved(saved);
  assert.equal(db.used("owner"), 1500);

  // The book is gone by the time its files are deleted.
  db.docs.delete("books/b1");
  await onRenderRemoved({ db, path: MOVIE, generation: "10" });
  await onRenderRemoved({ db, path: MOVIE, generation: "10" });
  assert.equal(db.used("owner"), 1000);
  assert.deepEqual(db.charged(), []);
});

test("joining again keeps only the new movie on the bill", async () => {
  const db = setUp();
  await onRenderSaved({ db, bucket: bucket(), path: MOVIE, bytes: 500, generation: "10" });
  await onRenderSaved({ db, bucket: bucket(), path: MOVIE.replace("exp1", "exp2"), bytes: 700, generation: "11" });
  await onRenderRemoved({ db, path: MOVIE, generation: "10" });
  assert.equal(db.used("owner"), 1700);
});

test("overwriting a file charges the difference, in whichever order the events arrive", async () => {
  for (const removedFirst of [true, false]) {
    const db = setUp();
    await onRenderSaved({ db, bucket: bucket(), path: MOVIE, bytes: 500, generation: "9999999999999999" });
    const remove = () => onRenderRemoved({ db, path: MOVIE, generation: "9999999999999999" });
    if (removedFirst) await remove();
    await onRenderSaved({ db, bucket: bucket(), path: MOVIE, bytes: 200, generation: "10000000000000000" });
    if (!removedFirst) await remove();
    // A late repeat of the first event changes nothing.
    await onRenderSaved({ db, bucket: bucket(), path: MOVIE, bytes: 500, generation: "9999999999999999" });
    assert.equal(db.used("owner"), 1200);
  }
});

test("a file that is already gone, was never counted or has no book changes nothing", async () => {
  const db = setUp();
  await onRenderSaved({ db, bucket: bucket(false), path: MOVIE, bytes: 500, generation: "10" });
  await onRenderRemoved({ db, path: "renders/b1/c1/p1/old.mp4", generation: "3" });
  await onRenderSaved({ db, bucket: bucket(), path: "renders/gone/c1/p1/late.mp4", bytes: 500, generation: "4" });
  await onRenderSaved({ db, bucket: bucket(), path: "owner/b1/c1/p1/media/video/a.mp4", bytes: 500, generation: "5" });
  assert.equal(db.used("owner"), 1000);
  assert.deepEqual(db.charged(), []);
});

test("a failed database call is tried again", async () => {
  const db = setUp();
  db.failures = 1;
  await onRenderSaved({ db, bucket: bucket(), path: MOVIE, bytes: 500, generation: "10" });
  assert.equal(db.used("owner"), 1500);
});

test("the recalculation picks up older files, which are then refunded like any other", async () => {
  const db = setUp();
  db.docs.set("books/b2", { ownerId: "someone-else" });
  const files = { "renders/b1/": [{ name: MOVIE, metadata: { size: "500", generation: "10" } }] };
  const total = await countRenderFiles({
    db, ownerId: "owner", bucket: { getFiles: async ({ prefix }) => [files[prefix] || assert.fail(prefix)] },
  });
  assert.equal(total, 500);
  // The event for the same file does not charge it a second time.
  assert.deepEqual(await chargeRenderFile({ db, path: MOVIE, bytes: 500, generation: "10" }), { charged: 0 });
  await onRenderRemoved({ db, path: MOVIE, generation: "10" });
  assert.equal(db.used("owner"), 500);
});
