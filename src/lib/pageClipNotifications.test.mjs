import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isClipInProgress, pageClipMoviesUrl, settledClipJobs } from './pageClipNotifications.js';

test('only tracked jobs in a finished state are reported', () => {
  const tracked = new Set(['veo-1', 'manim-1', 'bad-1', 'running-1']);
  const jobs = [
    { jobId: 'veo-1', status: 'COMPLETED', previewUrl: 'https://x/video.mp4' },
    { jobId: 'manim-1', status: 'READY_REVIEW' },
    { jobId: 'bad-1', status: 'FAILED', latestError: 'Veo could not render this clip.' },
    { jobId: 'running-1', status: 'GENERATING' },
    { jobId: 'untracked', status: 'COMPLETED' },
  ];

  assert.deepEqual(settledClipJobs(tracked, jobs).map(({ jobId, outcome, error }) => ({ jobId, outcome, error })), [
    { jobId: 'veo-1', outcome: 'ready', error: undefined },
    { jobId: 'manim-1', outcome: 'review', error: undefined },
    { jobId: 'bad-1', outcome: 'failed', error: 'Veo could not render this clip.' },
  ]);
});

test('nothing is reported without tracked jobs or data', () => {
  assert.deepEqual(settledClipJobs(new Set(), [{ jobId: 'a', status: 'COMPLETED' }]), []);
  assert.deepEqual(settledClipJobs(new Set(['a']), undefined), []);
});

test('in-progress statuses', () => {
  for (const status of ['QUEUED', 'GENERATING', 'DRAFTING', 'RENDERING']) assert.equal(isClipInProgress(status), true);
  for (const status of ['COMPLETED', 'FAILED', 'READY_REVIEW', undefined]) assert.equal(isClipInProgress(status), false);
});

test('movies link encodes its ids', () => {
  assert.equal(pageClipMoviesUrl({ bookId: 'b 1', chapterId: 'c', pageId: 'p', jobId: 'j' }),
    '/movies?bookId=b+1&chapterId=c&pageId=p&jobId=j');
});
