// Makes search vectors for pages that have none of the current model.
//   node scripts/reindex-page-search.mjs --project <id>                       only counts pages and cost
//   node scripts/reindex-page-search.mjs --project <id> --apply [--limit 500] starts up to 500 pages
// Uses your Google application default credentials. Deploy Functions first: syncPageDerivedData does the work.
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { values } = parseArgs({
  options: { project: { type: 'string' }, apply: { type: 'boolean' }, limit: { type: 'string', default: '500' } },
});
const limit = Number(values.limit);
if (!values.project || !Number.isInteger(limit) || limit < 1) {
  console.error('Usage: node scripts/reindex-page-search.mjs --project <id> [--apply] [--limit 500]');
  process.exit(1);
}

const admin = require('firebase-admin');
admin.initializeApp({ projectId: values.project });
const { reindexPages } = require('./services/pageSearchIndex');

const result = await reindexPages({ db: admin.firestore(), apply: values.apply, limit });
console.log(`${values.project}: ${result.pages} pages, ${result.missing} without a current vector.`);
console.log(`Making all of them costs at most $${result.maxCostUsd}.`);
console.log(values.apply ? `Started ${result.marked}. Run again for the rest.` : 'Nothing was changed. Add --apply to start.');
process.exit(0);
