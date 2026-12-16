import { test, expect } from '@playwright/test';
import { revealPageClipAction } from './helpers/page-actions.mjs';
import { mockPersonalWorkspaceAccess } from './helpers/personal-workspace.mjs';

const email = process.env.PLAYWRIGHT_EMAIL || '';
const password = process.env.PLAYWRIGHT_PASSWORD || '';
// Seeded in Firebase emulator by functions/seed_emulator.mjs + functions/seed_user.mjs
const SEED_BOOK_ID = process.env.PLAYWRIGHT_BOOK_ID || 'book-debug-001';

const login = async (page) => {
  await mockPersonalWorkspaceAccess(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').waitFor({ state: 'visible' });
  await page.locator('input[type="email"], input[name="email"]').fill(email);
  await page.locator('input[type="password"], input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('**/dashboard', { timeout: 15000 });
};

const openBookAndGetGenerateBtn = async (page) => {
  await page.goto(`/book/${SEED_BOOK_ID}`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('view-pages-btn').click();
  return revealPageClipAction(page);
};

const clickGenerateBtn = async (_page, button) => button.click();

test.describe('Manim video dialog', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!email || !password, 'Set PLAYWRIGHT_EMAIL and PLAYWRIGHT_PASSWORD to run these tests.');
    await page.route(`**/api/v1/videos/books/${SEED_BOOK_ID}`, route => route.fulfill({ json: { data: { jobs: [] } } }));
    await page.route('**/api/v1/videos/models?details=true', route => route.fulfill({ json: { status: true, data: ['manim'] } }));
    await login(page);
  });

  test('Generate Clip button opens the Manim video dialog', async ({ page }) => {
    const generateBtn = await openBookAndGetGenerateBtn(page);

    await clickGenerateBtn(page, generateBtn);
    await expect(page.getByTestId('manim-video-dialog')).toBeVisible({ timeout: 5000 });
    const model = page.getByRole('button', { name: /^Video model Manim/ });
    await model.click();
    await expect(page.getByRole('menuitemradio', { name: /^Manim/ })).toHaveAttribute('aria-checked', 'true');
    const veo = page.getByRole('menuitemradio', { name: /^Google Veo/ });
    await expect(veo).toBeDisabled();
    await expect(veo).toContainText('Unavailable on this server');
    // Radix moves focus into the menu after it opens; pressing keys earlier is racy on slow CI runners.
    await expect(page.locator('[role="menu"]:focus-within')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(model).toBeFocused();
  });

  test('page header opens the generation prompt while clip status is still loading', async ({ page }) => {
    const lookup = Promise.withResolvers();
    await page.route(`**/api/v1/videos/books/${SEED_BOOK_ID}`, async route => {
      await lookup.promise;
      await route.fulfill({ json: { data: { jobs: [] } } });
    });

    try {
      await page.goto(`/book/${SEED_BOOK_ID}`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('view-pages-btn').click();
      await page.getByRole('button', { name: 'Page 1 clip: Checking clip status…' }).click();
      const generate = page.getByRole('menuitem', { name: 'Generate clip', exact: true });
      await expect(generate).toBeEnabled();
      await generate.click();
      await expect(page.getByTestId('manim-video-dialog')).toBeVisible();
    } finally {
      lookup.resolve();
    }
  });

  test('page header offers generation or playback for its own clips', async ({ page }) => {
    const clipUrl = '/page-clip-test.mp4';
    const completedJob = { chapterId: 'chapter-001', pageId: 'page-001', status: 'COMPLETED', previewUrl: clipUrl };
    let jobs = [{ ...completedJob, chapterId: 'another-chapter' }];
    await page.route(`**/api/v1/videos/books/${SEED_BOOK_ID}`, async route => {
      expect(route.request().headers().authorization).toMatch(/^Bearer /);
      await route.fulfill({ json: { data: { jobs } } });
    });
    await page.route(`**${clipUrl}`, route => route.fulfill({ status: 404 }));

    const openPages = async () => {
      await page.goto(`/book/${SEED_BOOK_ID}`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('view-pages-btn').click();
    };
    await openPages();
    const toolbar = page.getByRole('toolbar', { name: 'Page 1 actions' });
    const emptyTrigger = toolbar.getByRole('button', { name: 'Page 1 clip: Not created' });
    await emptyTrigger.hover();
    await expect(toolbar.getByText('Not created', { exact: true })).toBeVisible();
    await emptyTrigger.click();
    const generate = page.getByRole('menuitem', { name: 'Generate clip', exact: true });
    await expect(generate).toBeVisible();
    await generate.click();
    await expect(page.getByTestId('manim-video-dialog')).toBeVisible();
    await page.getByTestId('manim-video-cancel').click();

    jobs = [{ chapterId: 'chapter-001', pageId: 'page-001', status: 'RENDERING' }, completedJob];
    await openPages();
    const generatedTrigger = toolbar.getByRole('button', { name: 'Page 1 clip: Clips generated' });
    await generatedTrigger.hover();
    await expect(toolbar.getByText('Clips generated', { exact: true })).toBeVisible();
    await generatedTrigger.press('Enter');
    const watch = page.getByRole('menuitem', { name: 'Watch clip', exact: true });
    await expect(watch).toBeVisible();
    await watch.click();
    const player = page.getByRole('dialog', { name: 'Page 1 clip' });
    await expect(player.locator('video')).toHaveAttribute('src', clipUrl);
    await expect(player.getByRole('status')).toHaveText('This clip could not be played.');
    await player.getByRole('button', { name: 'Close clip player' }).click();
    await expect(generatedTrigger).toBeFocused();
  });

  test('dialog has instruction textarea and quality selector', async ({ page }) => {
    const generateBtn = await openBookAndGetGenerateBtn(page);

    await clickGenerateBtn(page, generateBtn);
    await expect(page.getByRole('button', { name: /^Video model Manim/ })).toBeVisible();
    await expect(page.getByTestId('manim-video-instruction')).toBeVisible();
    await expect(page.getByTestId('manim-video-quality-selector')).toBeVisible();
    await expect(page.getByTestId('manim-quality-low')).toBeVisible();
    await expect(page.getByTestId('manim-quality-medium')).toBeVisible();
    await expect(page.getByTestId('manim-quality-high')).toBeVisible();
  });

  test('catalog models and presets control the submitted page video request', async ({ page }) => {
    await page.route('**/api/v1/videos/models?details=true', async route => {
      expect(route.request().headers().authorization).toMatch(/^Bearer /);
      await route.fulfill({ json: { status: true, data: [
        { id: 'manim', label: 'Manim', kind: 'video', presets: ['summarize', 'animated_shapes'], supportsRenderQuality: true },
        { id: 'veo', label: 'Google Veo', kind: 'video', presets: ['summarize'] },
        { id: 'gpt-6-luna', label: 'GPT-6 Luna', kind: 'planning' },
        { id: 'claude-sonnet', label: 'Claude Sonnet', kind: 'planning' },
      ] } });
    });
    const job = {
      jobId: 'catalog-test-job',
      bookId: SEED_BOOK_ID,
      chapterId: 'chapter-001',
      pageId: 'page-001',
      model: 'veo',
      preset: 'summarize',
      status: 'QUEUED',
    };
    const videoUrl = '/test-veo-preview.mp4';
    const releaseStream = Promise.withResolvers();
    let accepted = false;
    await page.route('**/api/v1/videos/page-clips', route => {
      accepted = true;
      return route.fulfill({ status: 202, json: { status: true, data: job } });
    });
    await page.route(`**/api/v1/videos/books/${SEED_BOOK_ID}`, route => route.fulfill({
      json: { data: { jobs: accepted ? [job] : [] } },
    }));
    await page.route('**/api/v1/videos/page-clips/catalog-test-job/stream?*', async route => {
      await releaseStream.promise;
      await route.fulfill({
        contentType: 'text/event-stream',
        body: `data: ${JSON.stringify({ type: 'final', job: { ...job, status: 'COMPLETED', previewUrl: videoUrl } })}\n\n`,
      });
    });
    await page.route('**/demo-project/us-central1/updatePage', route => route.fulfill({
      json: { result: { success: true } },
    }));
    await clickGenerateBtn(page, await openBookAndGetGenerateBtn(page));

    const model = page.getByRole('button', { name: /^Video model/ });
    const planningModel = page.getByLabel('Planning model');
    const instruction = page.getByTestId('manim-video-instruction');
    await expect(planningModel.getByRole('option')).toHaveText(['Automatic', 'GPT-6 Luna', 'Claude Sonnet']);
    await model.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: /^Manim/ })).toBeVisible();
    const veoOption = page.getByRole('menuitemradio', { name: /^Google Veo/ });
    await expect(veoOption).toBeEnabled();
    await expect(veoOption).toContainText('AI video from page content or an instruction');
    await page.keyboard.press('End');
    await expect(veoOption).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(model).toContainText('Google Veo');
    await expect(page.getByTestId('manim-video-quality-selector')).toBeHidden();

    await page.getByRole('button', { name: 'Summarize as a video' }).click();
    await expect(model).toContainText('Google Veo');
    await expect(instruction).toHaveValue(/summarize the main ideas/i);
    await expect(page.getByTestId('manim-video-quality-selector')).toBeHidden();
    await page.getByRole('button', { name: 'Animate shapes' }).click();
    await expect(model).toContainText('Manim');
    await expect(instruction).toHaveValue(/shapes, labels, and motion/i);
    await expect(page.getByTestId('manim-video-quality-selector')).toBeVisible();

    await page.getByRole('button', { name: 'Summarize as a video' }).click();
    await planningModel.selectOption('gpt-6-luna');
    await instruction.fill('Focus on the first two ideas.');
    const createRequest = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/v1/videos/page-clips'));
    await page.getByTestId('manim-video-confirm').click();
    const submitted = await createRequest;
    expect(submitted.headers()['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(submitted.postDataJSON()).toEqual({
      bookId: SEED_BOOK_ID,
      chapterId: 'chapter-001',
      pageId: 'page-001',
      threadId: `movies-${SEED_BOOK_ID}-chapter-001-page-001`,
      model: 'veo',
      planningModel: 'gpt-6-luna',
      preset: 'summarize',
      instruction: 'Focus on the first two ideas.',
    });
    try {
      await expect(page).toHaveURL(/\/movies\?.*jobId=catalog-test-job/);
      await expect(page.getByRole('status', { name: '' }).filter({ hasText: 'Video queued' })).toBeVisible();
      await expect(page.getByTestId('movies-revision-submit')).toHaveCount(0);
      await expect(page.getByTestId('movies-render-button')).toHaveCount(0);
    } finally {
      releaseStream.resolve();
    }
    await expect(page.getByTestId('movies-video-preview')).toHaveAttribute('src', videoUrl);
  });

  test('Movies saves edited Manim source before rendering', async ({ page }) => {
    const clip = {
      jobId: 'manim-code-test', bookId: SEED_BOOK_ID, chapterId: 'chapter-001', pageId: 'page-001',
      currentRevisionId: 'draft-1', model: 'manim', status: 'READY_RENDER', manimCode: '# Draft', lastRenderQuality: 'high',
    };
    await page.route(`**/api/v1/videos/books/${SEED_BOOK_ID}`, route => route.fulfill({
      json: { data: { jobs: [clip] } },
    }));
    await page.route('**/api/v1/videos/page-clips/manim-code-test/code?*', route => {
      const { manimCode } = route.request().postDataJSON();
      expect(manimCode).toBe('# Edited draft');
      return route.fulfill({
        json: { data: { ...clip, currentRevisionId: 'draft-2', status: 'READY_REVIEW', manimCode } },
      });
    });
    await page.route('**/api/v1/videos/page-clips/manim-code-test/render?*', route => {
      expect(route.request().postDataJSON()).toEqual({ quality: 'high' });
      return route.fulfill({ json: { data: { ...clip, status: 'RENDERING' } } });
    });
    await page.route('**/api/v1/videos/page-clips/manim-code-test/stream?*', route => route.fulfill({
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ type: 'final', job: { ...clip, status: 'COMPLETED' } })}\n\n`,
    }));

    await page.goto(`/movies?bookId=${SEED_BOOK_ID}&chapterId=chapter-001&pageId=page-001&jobId=manim-code-test`);
    await page.getByTestId('movies-inspector-code').click();
    await page.getByLabel('Manim Python code').fill('# Edited draft');
    await page.getByRole('button', { name: 'Save code', exact: true }).click();
    await expect(page.getByText('Manim code saved', { exact: true })).toBeVisible();
    await page.getByTestId('movies-render-button').click();
    await expect(page.getByText('Render started', { exact: true })).toBeVisible();
  });

  test('Cancel closes the dialog without navigating', async ({ page }) => {
    const generateBtn = await openBookAndGetGenerateBtn(page);

    await clickGenerateBtn(page, generateBtn);
    await expect(page.getByTestId('manim-video-dialog')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('manim-video-cancel').click();
    await expect(page.getByTestId('manim-video-dialog')).not.toBeVisible();
    await expect(page).not.toHaveURL(/\/movies/);
  });

  test('quality selection highlights the chosen option', async ({ page }) => {
    const generateBtn = await openBookAndGetGenerateBtn(page);

    await clickGenerateBtn(page, generateBtn);
    await expect(page.getByTestId('manim-video-dialog')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('manim-quality-medium').click();
    await expect(page.getByTestId('manim-quality-medium')).toHaveClass(/manim-quality-option-selected/);
    await expect(page.getByTestId('manim-quality-low')).not.toHaveClass(/manim-quality-option-selected/);
  });
});
