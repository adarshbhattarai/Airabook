const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');

process.env.GEMINI_API_KEY = 'test-key';
process.env.GCLOUD_PROJECT = 'demo-page-search';

const admin = require('firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'demo-page-search' });

const { EMBEDDING_MODEL, generateEmbeddings } = require('../utils/embeddingsClient');
const { needsVector, reindexPages } = require('../services/pageSearchIndex');
const { syncPageDerivedData } = require('../syncPageDerivedData');

const realFetch = global.fetch;
const requests = [];
before(() => {
  global.fetch = async (url, options) => {
    requests.push({ url: String(url), body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ embedding: { values: [0.5, 0.25] } }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
});
beforeEach(() => { requests.length = 0; });
after(() => { global.fetch = realFetch; });

test('asks the current model for vectors that fit the index', async () => {
  assert.deepEqual(await generateEmbeddings('A lake.', { taskType: 'RETRIEVAL_QUERY' }), [0.5, 0.25]);
  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /models\/gemini-embedding-001:embedContent/);
  assert.equal(requests[0].body.taskType, 'RETRIEVAL_QUERY');
  assert.equal(requests[0].body.outputDimensionality, 768);

  const { indexes } = require('../../firestore.indexes.json');
  const search = indexes.find((index) => index.collectionGroup === 'pages' && index.queryScope === 'COLLECTION_GROUP');
  assert.deepEqual(search.fields.map((field) => field.fieldPath), ['createdBy', 'embeddingModel', 'embeddings']);
  assert.equal(search.fields[2].vectorConfig.dimension, 768);
});

const snapshot = (data) => ({ exists: Boolean(data), data: () => data });
const change = (before, after) => syncPageDerivedData.run({
  params: { bookId: 'b', chapterId: 'c', pageId: 'p' },
  data: { before: snapshot(before), after: snapshot(after) },
}).catch(() => {}); // There is no database here; only the calls to the model matter.

test('makes a vector when the text changed, also when the writer set no status', async () => {
  const embedded = () => requests.filter(({ url }) => url.includes(':embedContent')).length;
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:1';
  await Promise.race([change(null, { plainText: 'Imported page.' }), new Promise((r) => setTimeout(r, 500))]);
  assert.equal(embedded(), 1);

  requests.length = 0;
  await Promise.race([
    change({ plainText: 'Same.', theme: 'a' }, { plainText: 'Same.', theme: 'b', embeddingStatus: 'ready' }),
    new Promise((r) => setTimeout(r, 500)),
  ]);
  assert.equal(embedded(), 0);
});

function fakeDb(pages) {
  const docs = pages.map((data, i) => ({ id: `p${i}`, ref: { i }, data: () => pages[i] }));
  const query = (from = 0, size = docs.length) => ({
    orderBy: () => query(from, size),
    select: () => query(from, size),
    limit: (count) => query(from, count),
    startAfter: (doc) => query(docs.indexOf(doc) + 1, size),
    get: async () => ({ docs: docs.slice(from, from + size) }),
  });
  return {
    collectionGroup: () => query(),
    batch: () => {
      const writes = [];
      return {
        update: (ref, data) => writes.push(() => Object.assign(pages[ref.i], data)),
        commit: async () => writes.forEach((write) => write()),
      };
    },
  };
}

test('only pages with text and no current vector need one', () => {
  assert.equal(needsVector({ plainText: 'a', embeddingModel: 'text-embedding-004' }), true);
  assert.equal(needsVector({ plainText: 'a' }), true);
  assert.equal(needsVector({ plainText: 'a', embeddingModel: EMBEDDING_MODEL, embeddingStatus: 'error' }), true);
  assert.equal(needsVector({ plainText: 'a', embeddingModel: EMBEDDING_MODEL, embeddingStatus: 'ready' }), false);
  assert.equal(needsVector({ plainText: ' ' }), false);
});

test('counts first, then starts pages up to the limit and never twice', async () => {
  const pages = Array.from({ length: 1100 }, () => ({ plainText: 'text', embeddingModel: 'text-embedding-004' }));
  pages.push({ plainText: 'done', embeddingModel: EMBEDDING_MODEL, embeddingStatus: 'ready' }, { plainText: '' });
  const db = fakeDb(pages);
  const pending = () => pages.filter((page) => page.embeddingStatus === 'pending').length;

  const count = await reindexPages({ db });
  assert.deepEqual(count, { pages: 1102, missing: 1100, marked: 0, maxCostUsd: 0.3379 });
  assert.equal(pending(), 0);

  assert.equal((await reindexPages({ db, apply: true, limit: 650 })).marked, 650);
  assert.equal(pending(), 650);
  assert.equal((await reindexPages({ db, apply: true, limit: 650 })).marked, 450);
  assert.equal(pending(), 1100);
});
