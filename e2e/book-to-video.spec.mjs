import { test, expect } from '@playwright/test';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
const bookId = process.env.PLAYWRIGHT_BOOK_ID || 'book-debug-001';
const movieId = 'mov_1';

const formats = {
  available: true,
  veoAvailable: true,
  styles: [{ id: 'COSMIC', label: 'Glowing energy' }],
  creditsPerVeoClip: 540,
  creditsPerManimClip: 85,
  creditsPerNarratedMinute: 41,
  formats: [{ id: 'AUTO', label: 'Auto' }, { id: 'EXPLAINER', label: 'Explainer' }, { id: 'DOCUMENTARY', label: 'Documentary' }],
  outputTypes: [
    { id: 'MOVIE', label: 'Movie', aspects: ['16:9', '9:16'], minSeconds: 300, maxSeconds: 600, defaultSeconds: 360, veoClips: { defaultCount: 2, max: 4 }, manimClips: { defaultCount: 8, max: 15 } },
    { id: 'SHORT', label: 'Short', aspects: ['9:16'], minSeconds: 30, maxSeconds: 60, defaultSeconds: 45, veoClips: { defaultCount: 1, max: 2 }, manimClips: { defaultCount: 2, max: 4 } },
  ],
};

const item = (itemId, kind, title, extra = {}) => ({
  itemId, kind, title, chapterId: 'c1', pageId: `p-${itemId}`, pageIds: [`p-${itemId}`], durationMs: 20_000,
  status: kind.endsWith('_CLIP') ? 'PLANNED' : 'READY', credits: kind === 'MANIM_CLIP' ? 10 : 0, ...extra,
});

/** Stands in for the Spring movies API. `api.movie` is what the server holds; `api.calls` is what the page sent. */
const mockMovies = async (page, movie = null) => {
  const api = { movie, calls: [], fail: null };
  const save = (change) => {
    api.movie = { ...api.movie, ...change, updatedAt: new Date().toISOString() };
    return api.movie;
  };
  api.save = save;
  const priced = (items) => {
    const waiting = items.filter((entry) => entry.status === 'PLANNED');
    const credits = waiting.reduce((sum, entry) => sum + entry.credits, 0);
    return {
      items,
      timelineVersion: (api.movie.timelineVersion || 0) + 1,
      status: waiting.length ? 'AWAITING_APPROVAL' : 'CLIPS_READY',
      quote: waiting.length ? {
        quoteId: `q${(api.movie.timelineVersion || 0) + 1}`, credits,
        breakdown: [{ step: 'MANIM_CLIPS', units: waiting.length, unit: 'clips', credits }],
      } : null,
    };
  };

  await page.route(/\/api\/v1\/movies(\/|\?|$)/, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/api/v1/movies')[1];
    const method = request.method();
    const body = request.postDataJSON?.() ?? null;
    const reply = (data, status = 200) => route.fulfill({
      status, contentType: 'application/json', body: JSON.stringify({ status: 'success', data }),
    });
    if (method === 'OPTIONS') return route.fallback();
    if (method !== 'GET') api.calls.push({ method, path, body, key: request.headers()['idempotency-key'] });
    if (method !== 'GET' && api.fail) {
      const { status, ...error } = api.fail;
      api.fail = null;
      return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(error) });
    }
    if (path === '/formats') return reply(api.formats || formats);
    if (path === `/books/${bookId}`) {
      return reply({ bookId, movies: api.movie ? [{ ...api.movie, items: api.movie.items.length, readyItems: 0 }] : [] });
    }
    if (path === `/books/${bookId}/clip-pages`) {
      return reply({ bookId, pages: [{ clipJobId: 'job-9', title: 'Finished page', engine: 'VEO_CLIP', chapterId: 'c1', pageId: 'p9' }] });
    }
    if (path === '' && method === 'POST') {
      api.movie = {
        movieId, bookId, createdBy: api.uid, title: 'Shapes', outputType: body.outputType, aspects: body.aspects,
        sourceKind: 'BOOK', status: 'PLANNING', items: [], skippedPages: [], warnings: [], creditsUsed: 0,
        timelineVersion: 0, stitchCredits: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
      return reply(api.movie, 202);
    }
    if (path === `/${movieId}` && method === 'GET') return reply(api.movie);
    if (path === `/${movieId}/stream`) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: `data:${JSON.stringify({ type: 'update', status: api.movie.status, movie: api.movie })}\n\n`,
      });
    }
    if (path === `/${movieId}/timeline`) {
      const known = new Map(api.movie.items.map((entry) => [entry.itemId, entry]));
      return reply(save(priced(body.items.map((entry, index) => (entry.itemId
        ? { ...known.get(entry.itemId), trimStartMs: entry.trimStartMs, trimEndMs: entry.trimEndMs }
        : item(`new${index}`, entry.kind || 'VEO_CLIP', 'Added part', entry.clipJobId ? { clipJobId: entry.clipJobId, status: 'READY' } : {}))))));
    }
    // The edits of single parts, sound and versions, close to what MovieEditService does.
    if (path === `/${movieId}/items` && method === 'POST') {
      const { timelineVersion, afterItemId, ...part } = body;
      const added = item(`added${timelineVersion}`, part.kind || 'VEO_CLIP', part.title || 'Added part', { ...part, credits: 85 });
      const items = [...api.movie.items];
      items.splice(items.findIndex((entry) => entry.itemId === afterItemId) + 1, 0, added);
      return reply(save(priced(items)));
    }
    if (/^\/[^/]+\/items\/[^/]+(\/undo)?$/.test(path)) {
      const itemId = path.split('/')[3];
      return reply(save(priced(api.movie.items.map((entry) => {
        if (entry.itemId !== itemId) return entry;
        if (path.endsWith('/undo')) return entry.previous;
        const { timelineVersion, ...change } = body;
        return change.prompt ? { ...entry, ...change, status: 'PLANNED', credits: 85, previewUrl: null, previous: entry } : { ...entry, ...change };
      }))));
    }
    if (path === `/${movieId}/audio`) {
      const { timelineVersion, music, ...audio } = body;
      return reply(save({
        ...priced(api.movie.items), audio: { ...api.movie.audio, ...audio, ...(music ? { music: { volume: 0.5, ...music } } : {}) }, stitchCredits: 30,
      }));
    }
    if (path.includes('/versions/')) {
      const exportId = path.split('/')[3];
      if (method === 'DELETE') return reply(save({ versions: api.movie.versions.filter((entry) => entry.exportId !== exportId) }));
      const timelineVersion = api.movie.timelineVersion + 1;
      return reply(save({
        status: 'COMPLETED', quote: null, timelineVersion,
        output: { ...api.movie.versions.find((entry) => entry.exportId === exportId), timelineVersion },
      }));
    }
    if (path === `/${movieId}/approve`) return reply(save({ status: 'RENDERING', maxCredits: body.maxCredits, quote: null }), 202);
    if (path === `/${movieId}/stitch`) return reply(save({ status: 'STITCHING' }), 202);
    if (path === `/${movieId}/cancel`) return reply(save({ status: 'CANCELLED' }));
    if (path === `/${movieId}/revise`) return reply(save({ status: 'PLANNING', quote: null }), 202);
    if (path.endsWith('/retry')) {
      return reply(save({ status: 'RENDERING', items: api.movie.items.map((entry) => (entry.status === 'FAILED' ? { ...entry, status: 'RENDERING', errorCode: null } : entry)) }), 202);
    }
    if (path.endsWith('/narration')) {
      return reply(save({
        timelineVersion: api.movie.timelineVersion + 1,
        items: api.movie.items.map((entry) => (path.includes(entry.itemId) ? { ...entry, narration: body.text } : entry)),
      }));
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: `Not mocked: ${path}` }) });
  });
  await page.route(/\/api\/v1\/videos\//, (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { jobs: [], books: [] } }),
  }));
  return api;
};

const signIn = async (page, api) => {
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  const signedIn = page.waitForResponse((response) => response.url().includes('accounts:signInWithPassword') && response.ok());
  await page.locator('input[type="email"], input[name="email"]').fill(email);
  await page.locator('input[type="password"], input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  api.uid = (await (await signedIn).json()).localId;
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
};

const existing = (api, change) => {
  api.movie = {
    movieId, bookId, createdBy: api.uid, title: 'Shapes', outputType: 'MOVIE', aspects: ['16:9'], sourceKind: 'BOOK',
    status: 'CLIPS_READY', items: [], skippedPages: [], warnings: [], creditsUsed: 0, maxCredits: 0, timelineVersion: 1,
    stitchCredits: 0, updatedAt: new Date().toISOString(), ...change,
  };
};

/** A video that was joined twice, with both versions kept. */
const finished = (api) => {
  const version = (number) => ({
    exportId: `e${number}`, number, durationMs: 40_000, videoUrl: `https://files.example/e${number}.mp4`, createdAt: '2026-12-26T10:00:00Z',
  });
  existing(api, {
    status: 'COMPLETED', timelineVersion: 4, maxCredits: 500, versions: [version(1), version(2)], output: { ...version(2), timelineVersion: 4 },
    audio: { narration: 'AI', voiceId: null, captions: true, clipSound: false, music: null },
    items: [
      item('a', 'MANIM_CLIP', 'A point', { status: 'READY', prompt: 'A point', previewUrl: 'https://files.example/a.mp4' }),
      item('b', 'MANIM_CLIP', 'A line', { status: 'READY', prompt: 'A line', previewUrl: 'https://files.example/b.mp4' }),
    ],
  });
};

test.describe('Book to video', () => {
  test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to use the seeded emulator account.');

  test('goes from the dialog to a plan, an approval and a finished video', async ({ page }) => {
    test.setTimeout(90_000);
    const api = await mockMovies(page);
    await signIn(page, api);
    await page.goto(`/movies?bookId=${bookId}&create=video`);

    const dialog = page.getByTestId('create-video-dialog');
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('create-video-estimate')).toHaveText('About 2,006 credits');
    await page.getByTestId('create-video-type-SHORT').click();
    await expect(page.getByTestId('create-video-aspect-16:9')).toHaveCount(0);
    await page.getByTestId('create-video-type-MOVIE').click();
    await page.getByTestId('create-video-aspect-9:16').click();
    await page.getByTestId('create-video-advanced').click();
    await page.getByRole('button', { name: 'Fewer cinematic clips' }).click();
    await expect(page.getByTestId('create-video-veo-count')).toHaveText('1');
    await page.getByTestId('create-video-submit').click();

    await page.waitForURL(`**/movies/${bookId}/${movieId}`);
    await expect(page.getByTestId('movie-progress')).toContainText('Planning your video');
    expect(api.calls[0].body).toMatchObject({
      bookId, outputType: 'MOVIE', aspects: ['9:16'], engines: { veoClips: 1, manimClips: 8 }, review: 'REVIEW_PLAN',
    });
    expect(api.calls[0].key).toBeTruthy();

    api.save({
      status: 'AWAITING_APPROVAL',
      timelineVersion: 1,
      items: [item('t', 'TITLE', 'Shapes'), item('a', 'MANIM_CLIP', 'A point', { narration: 'Imagine a point.', style: 'COSMIC' }), item('b', 'MANIM_CLIP', 'A line')],
      skippedPages: [{ pageId: 'p7', chapterId: 'c1', title: 'Exercises', reason: 'Better as text' }],
      quote: { quoteId: 'q1', credits: 20, breakdown: [{ step: 'MANIM_CLIPS', units: 2, unit: 'clips', credits: 20 }] },
    });
    await expect(page.getByTestId('movie-status')).toHaveText('Needs your approval', { timeout: 15_000 });
    await expect(page.getByTestId('movie-quote-total')).toHaveText('20 credits');
    await expect(page.getByTestId('movie-item-a')).toContainText('Animated · Glowing energy');
    await expect(page.getByTestId('movie-item-b')).not.toContainText('Glowing energy');

    await page.getByTestId('movie-item-remove-b').click();
    await expect(page.getByTestId('movie-quote-total')).toHaveText('10 credits');
    expect(api.calls.at(-1)).toMatchObject({ method: 'PUT', body: { timelineVersion: 1, items: [{ itemId: 't' }, { itemId: 'a' }] } });

    const short = page.getByTestId('movie-quote-short');
    if (await short.count()) await expect(page.getByTestId('movie-approve')).toBeDisabled();
    else {
      await page.getByTestId('movie-approve').click();
      await expect(page.getByTestId('movie-progress')).toContainText('0 of 1 clips done');
      expect(api.calls.at(-1).body).toEqual({ quoteId: 'q2', maxCredits: 11 });
    }

    const done = api.movie.items.map((entry) => ({ ...entry, status: 'READY' }));
    api.save({ status: 'CLIPS_READY', items: done, creditsUsed: 9, maxCredits: 11, stitchCredits: 5, quote: null });
    await page.reload();
    await expect(page.getByTestId('movie-stitch')).toContainText('Join video · 5 credits');
    await page.getByTestId('movie-stitch').click();
    await expect(page.getByTestId('movie-progress')).toContainText('Joining your video');
    expect(api.calls.at(-1).body).toEqual({ maxCredits: 14 });

    api.save({
      status: 'COMPLETED',
      output: { exportId: 'e1', timelineVersion: api.movie.timelineVersion, durationMs: 40_000, videoUrl: 'https://files.example/video.mp4', captionsUrl: 'https://files.example/video.vtt', posterUrl: 'https://files.example/poster.jpg' },
    });
    await expect(page.getByTestId('movie-player')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('movie-download-video')).toHaveAttribute('href', 'https://files.example/video.mp4');
    await expect(page.getByTestId('movie-timeline')).toHaveCount(0);
    await page.getByTestId('movie-edit').click();
    await expect(page.getByTestId('movie-timeline')).toBeVisible();
  });

  test('a book without clips shows one way to start, and keeps page clips one click away', async ({ page }) => {
    const api = await mockMovies(page);
    await signIn(page, api);
    await page.goto(`/movies?bookId=${bookId}`);
    await expect(page.getByTestId('create-video-open')).toBeVisible();
    await expect(page.getByTestId('movies-clips-tucked')).toBeVisible();
    await expect(page.getByTestId('movies-page-strip')).toHaveCount(0);
    await page.getByTestId('movies-show-clips').click();
    await expect(page.getByTestId('movies-page-strip')).toBeVisible();
    await expect(page.getByTestId('movies-preview-panel')).toBeVisible();
  });

  test('retries a failed clip, edits narration, trims and adds a finished clip', async ({ page }) => {
    const api = await mockMovies(page);
    await signIn(page, api);
    existing(api, {
      status: 'NEEDS_ATTENTION',
      creditsUsed: 100,
      maxCredits: 120,
      items: [
        item('a', 'MANIM_CLIP', 'A point', { status: 'READY', previewUrl: 'https://files.example/a.mp4' }),
        item('b', 'MANIM_CLIP', 'A line', { status: 'FAILED', errorCode: 'MOVIE_BUDGET_REACHED' }),
      ],
    });
    await page.goto(`/movies/${bookId}/${movieId}`);
    await expect(page.getByTestId('movie-item-b')).toContainText('would pass your spending limit');

    await page.getByTestId('movie-item-line').fill('Start with a point.');
    await page.getByTestId('movie-item-line-save').click();
    await expect(page.getByTestId('movie-item-a')).toContainText('Start with a point.');

    await page.getByTestId('movie-item-trim-start').fill('1');
    await page.getByTestId('movie-item-trim-end').fill('5.5');
    api.fail = { status: 409, error: 'MOVIE_CHANGED', message: 'The plan or its price changed. Review it and try again.' };
    await page.getByTestId('movie-item-trim-save').click();
    await expect(page.getByTestId('movie-error')).toContainText('price changed');
    await page.getByTestId('movie-item-trim-save').click();
    await expect(page.getByTestId('movie-error')).toHaveCount(0);
    expect(api.calls.at(-1).body.items[0]).toEqual({ itemId: 'a', trimStartMs: 1000, trimEndMs: 5500 });

    await page.getByTestId('movie-add-page').click();
    await page.getByTestId('movie-add-clip-job-9').click();
    await expect(page.getByTestId('movie-add-dialog')).toHaveCount(0);
    expect(api.calls.at(-1).body.items.at(-1)).toEqual({ clipJobId: 'job-9' });
    await expect(page.getByTestId('movie-timeline')).toContainText('Added part');

    api.save({ status: 'NEEDS_ATTENTION' });
    await page.reload();
    await page.getByTestId('movie-item-retry-b').click();
    await expect(page.getByTestId('movie-status')).toHaveText('Making clips');
    expect(api.calls.at(-1)).toMatchObject({ path: `/${movieId}/items/b/retry`, body: { maxCredits: 194 } });

    await page.getByTestId('movie-cancel').click();
    await page.getByTestId('movie-cancel-confirm').click();
    await expect(page.getByTestId('movie-status')).toHaveText('Cancelled');
  });

  test('changes one clip of a finished video, takes it back, and adds a part in the middle', async ({ page }) => {
    const api = await mockMovies(page);
    api.formats = { ...formats, musicAvailable: true };
    await signIn(page, api);
    finished(api);
    await page.goto(`/movies/${bookId}/${movieId}?edit=1`);

    await page.getByTestId('movie-item-b').locator('button[aria-pressed]').click();
    await page.getByTestId('movie-item-panel').getByTestId('movie-part-change').click();
    await expect(page.getByTestId('movie-part-save')).toBeDisabled();
    await page.getByTestId('movie-part-seconds').fill('90');
    await expect(page.getByTestId('movie-part-form')).toContainText('from 5 to 60 seconds');
    await page.getByTestId('movie-part-seconds').fill('20');
    await page.getByTestId('movie-part-prompt').fill('A line that turns into a circle');
    await expect(page.getByTestId('movie-part-new-clip')).toContainText('about 85 credits');
    await page.getByTestId('movie-part-save').click();
    await expect(page.getByTestId('movie-status')).toHaveText('Needs your approval');
    await expect(page.getByTestId('movie-quote-total')).toHaveText('85 credits');
    await expect(page.getByTestId('movie-revise')).toHaveCount(0);
    expect(api.calls.at(-1)).toEqual(expect.objectContaining({
      method: 'PUT', path: `/${movieId}/items/b`, body: { timelineVersion: 4, prompt: 'A line that turns into a circle' },
    }));

    await page.getByTestId('movie-part-undo').click();
    await expect(page.getByTestId('movie-quote')).toHaveCount(0);
    await expect(page.getByTestId('movie-part-earlier')).toHaveCount(0);

    await page.getByTestId('movie-item-insert-a').click();
    await expect(page.getByTestId('movie-add-place')).toHaveValue('a');
    await page.getByTestId('movie-add-tab-describe').click();
    await page.getByTestId('movie-add-prompt').fill('Ripples on a lake');
    await page.getByTestId('movie-add-described-animated').click();
    await expect(page.getByTestId('movie-add-dialog')).toHaveCount(0);
    expect(api.calls.at(-1).body).toEqual({ timelineVersion: 6, afterItemId: 'a', kind: 'MANIM_CLIP', prompt: 'Ripples on a lake' });
    await expect(page.getByTestId('movie-timeline').locator('li').nth(1)).toContainText('Added part');
    await expect(page.getByTestId('movie-item-panel')).toHaveAttribute('aria-label', 'Part: Added part');

    await page.getByTestId('movie-add-page').click();
    await page.getByTestId('movie-add-place').selectOption('');
    await page.getByTestId('movie-add-tab-card').click();
    await page.getByTestId('movie-add-title').fill('Part one');
    await page.getByTestId('movie-add-title-save').click();
    await expect(page.getByTestId('movie-timeline').locator('li').first()).toContainText('Part one');
    expect(api.calls.at(-1).body).toEqual({ timelineVersion: 7, kind: 'TITLE', title: 'Part one' });
  });

  test('changes the sound, and keeps, brings back and deletes versions', async ({ page }) => {
    const api = await mockMovies(page);
    api.formats = { ...formats, musicAvailable: true };
    await signIn(page, api);
    finished(api);
    await page.goto(`/movies/${bookId}/${movieId}?edit=1`);

    await expect(page.getByTestId('movie-version-2')).toContainText('current');
    await expect(page.getByTestId('movie-version-delete-2')).toHaveCount(0);
    await expect(page.getByTestId('movie-sound-save')).toHaveCount(0);
    await page.getByTestId('movie-sound-captions').click();
    await page.getByTestId('movie-sound-music').fill('Calm piano');
    await page.getByTestId('movie-sound-save').click();
    await expect(page.getByTestId('movie-stitch')).toContainText('Join again · 30 credits');
    expect(api.calls.at(-1)).toEqual(expect.objectContaining({
      path: `/${movieId}/audio`, body: { timelineVersion: 4, captions: false, music: { prompt: 'Calm piano' } },
    }));

    // Going back drops changes that were not joined, so it asks first.
    const before = api.calls.length;
    await page.getByTestId('movie-version-restore-1').click();
    expect(api.calls.length).toBe(before);
    await page.getByTestId('movie-version-confirm').click();
    await expect(page.getByTestId('movie-version-1')).toContainText('current');
    await expect(page.getByTestId('movie-player')).toHaveAttribute('src', 'https://files.example/e1.mp4');

    await page.getByTestId('movie-version-watch-2').click();
    await expect(page.getByTestId('movie-version-player')).toHaveAttribute('src', 'https://files.example/e2.mp4');
    await page.getByTestId('movie-version-delete-2').click();
    await page.getByTestId('movie-version-confirm').click();
    await expect(page.getByTestId('movie-versions')).toHaveCount(0);
    expect(api.calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/${movieId}/versions/e2` });
  });

  test("shows another person's video without buttons that change it", async ({ page }) => {
    const api = await mockMovies(page);
    await signIn(page, api);
    api.formats = { ...formats, musicAvailable: true };
    existing(api, { createdBy: 'someone-else', items: [item('t', 'TITLE', 'Shapes')] });
    await page.goto(`/movies/${bookId}/${movieId}`);
    await expect(page.getByTestId('movie-timeline')).toBeVisible();
    for (const id of ['movie-sound', 'movie-part-change', 'movie-item-insert-t', 'movie-stitch', 'movie-cancel', 'movie-add-page', 'movie-item-remove-t']) {
      await expect(page.getByTestId(id)).toHaveCount(0);
    }
  });

  test('an account without videos goes to the page clip editor', async ({ page }) => {
    const api = await mockMovies(page);
    api.formats = { ...formats, available: false };
    await signIn(page, api);
    await page.goto(`/movies?bookId=${bookId}&create=video`);
    await expect(page.getByTestId('movies-right-inspector')).toBeVisible();
    await expect(page.getByTestId('book-videos')).toHaveCount(0);
  });
});
