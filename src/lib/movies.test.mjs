import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  audioChange,
  canEditParts,
  createMovieRequest,
  defaultMovieOptions,
  defaultSpendingLimit,
  estimateCredits,
  formatDuration,
  isOutputOutdated,
  itemDuration,
  listedVersions,
  makesNewClip,
  movieErrorText,
  movieStatus,
  movieUrl,
  movieWarnings,
  moveItem,
  newerMovie,
  partChange,
  partForm,
  quoteLine,
  raisedLimit,
  retryLimit,
  timelineItems,
} from './movies.js';

const formats = {
  available: true,
  veoAvailable: true,
  creditsPerVeoClip: 540,
  creditsPerManimClip: 85,
  creditsPerNarratedMinute: 41,
  outputTypes: [
    { id: 'MOVIE', aspects: ['16:9', '9:16'], defaultSeconds: 360, veoClips: { defaultCount: 2, max: 4 }, manimClips: { defaultCount: 8, max: 15 } },
    { id: 'SHORT', aspects: ['9:16'], defaultSeconds: 45, veoClips: { defaultCount: 1, max: 2 }, manimClips: { defaultCount: 2, max: 4 } },
  ],
};

test('defaults come from the server and leave out Veo for an account without it', () => {
  assert.deepEqual(defaultMovieOptions(formats, 'SHORT'), {
    outputType: 'SHORT', aspect: '9:16', targetSeconds: 45, veoClips: 1, manimClips: 2,
  });
  assert.equal(defaultMovieOptions({ ...formats, veoAvailable: false }, 'MOVIE').veoClips, 0);
});

test('the estimate adds clips and narration', () => {
  const options = { ...defaultMovieOptions(formats, 'MOVIE'), narration: true };
  assert.equal(estimateCredits(formats, options), 2 * 540 + 8 * 85 + 6 * 41);
  assert.equal(estimateCredits(formats, { ...options, narration: false }), 1760);
  assert.equal(estimateCredits({ ...formats, creditsPerNarratedMinute: undefined }, options), 1760);
});

test('a limit is sent only when the video runs without a review', () => {
  const options = {
    ...defaultMovieOptions(formats, 'MOVIE'), format: 'AUTO', chapterIds: ['c1'], narration: false, captions: true,
    clipSound: false, autoRun: false, maxCredits: 500, instruction: '  simple ',
  };
  const request = createMovieRequest('b1', options);
  assert.equal('maxCredits' in request, false);
  assert.equal(request.review, 'REVIEW_PLAN');
  assert.equal(request.instruction, 'simple');
  assert.equal(request.audio.narration, 'NONE');
  assert.deepEqual(request.source, { kind: 'BOOK', chapterIds: ['c1'] });
  const idea = createMovieRequest(null, options);
  assert.equal('bookId' in idea, false);
  assert.deepEqual(idea.source, { kind: 'PROMPT' });
  const auto = createMovieRequest('b1', { ...options, autoRun: true, instruction: ' ' });
  assert.equal(auto.maxCredits, 500);
  assert.equal(auto.review, 'AUTO');
  assert.equal('instruction' in auto, false);
});

test('timeline changes keep trims and order', () => {
  const items = [{ itemId: 'a', title: 'A', trimStartMs: 0, trimEndMs: 4000 }, { itemId: 'b', trimStartMs: null }];
  assert.deepEqual(timelineItems(items), [{ itemId: 'a', trimStartMs: 0, trimEndMs: 4000 }, { itemId: 'b' }]);
  assert.deepEqual(moveItem(items, 0, 1).map((item) => item.itemId), ['b', 'a']);
  assert.equal(moveItem(items, 0, -1), items);
  assert.equal(moveItem(items, 1, 1), items);
});

test('durations respect the trim', () => {
  assert.equal(itemDuration({ durationMs: 8000 }), 8000);
  assert.equal(itemDuration({ durationMs: 8000, trimStartMs: 1000, trimEndMs: 5000 }), 4000);
  assert.equal(formatDuration(370_000), '6:10');
  assert.equal(formatDuration(undefined), '0:00');
});

test('limits count what is already spent', () => {
  const movie = { creditsUsed: 100, maxCredits: 300, stitchCredits: 20, quote: { credits: 95 } };
  assert.equal(defaultSpendingLimit(movie), 205);
  assert.equal(raisedLimit(movie, 200), undefined);
  assert.equal(raisedLimit(movie, 250), 350);
  assert.equal(raisedLimit(movie, 0), undefined);
});

test('only a clip stopped by the limit raises it', () => {
  const movie = {
    creditsUsed: 100,
    maxCredits: 150,
    stitchCredits: 20,
    items: [{ kind: 'MANIM_CLIP', status: 'RENDERING', credits: 85 }, { kind: 'STILL', status: 'READY', credits: 0 }],
  };
  assert.equal(retryLimit(movie, { errorCode: 'CLIP_TIMEOUT' }, 85), undefined);
  assert.equal(retryLimit(movie, { errorCode: 'MOVIE_BUDGET_REACHED' }, 100), 100 + 85 + 20 + 110);
  assert.equal(retryLimit({ ...movie, maxCredits: 900 }, { errorCode: 'MOVIE_BUDGET_REACHED' }, 100), 900);
});

test('an older answer does not replace a newer one', () => {
  const old = { movieId: 'm', updatedAt: '2026-12-24T08:00:00.100Z' };
  const next = { movieId: 'm', updatedAt: '2026-12-24T08:00:01Z' };
  assert.equal(newerMovie(old, next), next);
  assert.equal(newerMovie(next, old), next);
  assert.equal(newerMovie(undefined, old), old);
});

test('states, errors and warnings read as plain words', () => {
  assert.deepEqual(movieStatus('AWAITING_APPROVAL'), { label: 'Needs your approval', tone: 'waiting' });
  assert.equal(movieStatus('NEW_STATE').tone, 'idle');
  assert.equal(movieErrorText('SOMETHING_NEW', 'Try again.'), 'Try again.');
  assert.equal(movieErrorText(null), '');
  assert.deepEqual(movieWarnings({ warnings: ['UNKNOWN', 'LENGTH_OUTSIDE_RANGE', 'LENGTH_OUTSIDE_RANGE'] }).length, 1);
  assert.equal(quoteLine({ step: 'NARRATION', units: 1 }), 'AI narration · 1 line');
  assert.equal(quoteLine({ step: 'VEO_CLIPS', units: 2 }), 'Cinematic clips · 2');
});

test('a finished file is out of date once the timeline changes', () => {
  assert.equal(isOutputOutdated({ timelineVersion: 3, output: { timelineVersion: 2 } }), true);
  assert.equal(isOutputOutdated({ timelineVersion: 2, output: { timelineVersion: 2 } }), false);
  assert.equal(isOutputOutdated({ timelineVersion: 2 }), false);
});

test('links encode their ids', () => {
  assert.equal(movieUrl('a b', 'mov_1'), '/movies/a%20b/mov_1');
});

test('a changed part sends only what the user touched', () => {
  const clip = { itemId: 'a', kind: 'MANIM_CLIP', title: 'Ripples', prompt: 'A lake', durationMs: 12_000, style: null };
  const form = partForm(clip);
  assert.deepEqual(partChange(clip, form), {});
  assert.deepEqual(partChange(clip, { ...form, title: ' Waves ', transition: 'CUT' }), { title: 'Waves', transition: 'CUT' });
  assert.equal(makesNewClip(clip, { title: 'Waves', transition: 'CUT' }), false);
  const cinematic = partChange(clip, { ...form, kind: 'VEO_CLIP', prompt: 'A lake at dawn', seconds: '20' });
  assert.deepEqual(cinematic, { kind: 'VEO_CLIP', prompt: 'A lake at dawn' });
  assert.equal(makesNewClip(clip, cinematic), true);
  // Clearing the look is a change too: the clip then follows its description.
  assert.deepEqual(partChange({ ...clip, style: 'COSMIC' }, form), { style: '' });
  const card = { itemId: 't', kind: 'TITLE', title: 'One', durationMs: 4_000 };
  const longer = partChange(card, { ...partForm(card), seconds: '6' });
  assert.deepEqual(longer, { seconds: 6 });
  assert.equal(makesNewClip(card, longer), false);
});

test('a sound change keeps what was not touched, and an empty description removes the music', () => {
  const audio = { narration: 'AI', voiceId: 'v1', captions: true, clipSound: false, music: { prompt: 'Piano', volume: 0.5 } };
  const form = { narration: 'AI', voiceId: 'v1', captions: true, clipSound: false, musicPrompt: 'Piano', musicVolume: 0.5 };
  assert.deepEqual(audioChange(audio, form), {});
  assert.deepEqual(audioChange(audio, { ...form, voiceId: '', captions: false }), { voiceId: '', captions: false });
  assert.deepEqual(audioChange(audio, { ...form, musicVolume: 0.25 }), { music: { volume: 0.25 } });
  assert.deepEqual(audioChange(audio, { ...form, musicPrompt: ' ', musicVolume: 0.25 }), { music: { prompt: '' } });
});

test('versions are listed newest first, and a lone current one only when there are changes to drop', () => {
  const [one, two] = [{ exportId: 'e1', number: 1 }, { exportId: 'e2', number: 2 }];
  const movie = { timelineVersion: 3, output: { ...two, timelineVersion: 3 }, versions: [one, two] };
  assert.deepEqual(listedVersions(movie), [two, one]);
  assert.deepEqual(listedVersions({ ...movie, versions: [two] }), []);
  assert.deepEqual(listedVersions({ ...movie, versions: [two], timelineVersion: 4 }), [two]);
  assert.deepEqual(listedVersions({ timelineVersion: 1 }), []);
});

test('a server from before part editing keeps the older page', () => {
  assert.equal(canEditParts(formats), false);
  assert.equal(canEditParts({ ...formats, musicAvailable: false }), true);
});
