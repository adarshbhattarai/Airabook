const { EMBEDDING_MODEL } = require('../utils/embeddingsClient');

const PAGE_SIZE = 500;
const WRITE_BATCH = 100;
// gemini-embedding-001 reads at most 2,048 tokens of a page, at $0.15 per 1M tokens.
const MAX_USD_PER_PAGE = 2048 * 0.15 / 1_000_000;

/** A page with text that has no vector of the current model. Pages whose last try failed count too. */
const needsVector = (page) => Boolean(String(page.plainText || '').trim())
  && (page.embeddingModel !== EMBEDDING_MODEL || page.embeddingStatus === 'error');

/**
 * Finds pages that search cannot find yet. With apply, marks up to `limit` of them as pending, and
 * syncPageDerivedData then makes their vectors. Safe to repeat: finished pages are skipped.
 */
async function reindexPages({ db, apply = false, limit = 500 }) {
  const result = { pages: 0, missing: 0, marked: 0 };
  let last = null;
  let batch = [];
  const mark = async () => {
    if (batch.length === 0) return;
    const writes = db.batch();
    batch.forEach((ref) => writes.update(ref, { embeddingStatus: 'pending' }));
    await writes.commit();
    result.marked += batch.length;
    batch = [];
  };

  for (;;) {
    let query = db.collectionGroup('pages').orderBy('__name__')
      .select('plainText', 'embeddingModel', 'embeddingStatus').limit(PAGE_SIZE);
    if (last) query = query.startAfter(last);
    const { docs } = await query.get();
    for (const doc of docs) {
      result.pages += 1;
      const page = doc.data();
      if (!needsVector(page)) continue;
      result.missing += 1;
      if (!apply || page.embeddingStatus === 'pending' || result.marked + batch.length >= limit) continue;
      batch.push(doc.ref);
      if (batch.length === WRITE_BATCH) await mark();
    }
    if (docs.length < PAGE_SIZE) break;
    last = docs[docs.length - 1];
  }
  await mark();
  return { ...result, maxCostUsd: Number((result.missing * MAX_USD_PER_PAGE).toFixed(4)) };
}

module.exports = { needsVector, reindexPages };
