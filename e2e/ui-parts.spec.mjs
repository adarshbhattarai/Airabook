import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';

// Renders the shared parts on a blank page with the app's own styles. No server or sign-in.
const root = process.cwd();
const source = `
  import React, { useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import { Badge } from '@/components/ui/badge';
  import { Button } from '@/components/ui/button';
  import { Checkbox } from '@/components/ui/checkbox';
  import { Input } from '@/components/ui/input';
  import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
  import { EmptyState, ErrorState, LoadingState } from '@/components/app/PageStates';
  import PageTitle, { PageContent } from '@/components/app/PageTitle';
  import { BookOpen } from 'lucide-react';
  const App = () => {
    const [tries, setTries] = useState(0);
    const [picked, setPicked] = useState(false);
    return <main style={{ padding: 24 }}>
      {['default', 'destructive', 'outline', 'secondary', 'ghost', 'appPrimary', 'appOutline', 'appGhost', 'appSuccess']
        .map((variant) => <Button key={variant} variant={variant} data-contrast={'button ' + variant}>{variant}</Button>)}
      {['default', 'outline', 'success', 'warning', 'danger']
        .map((variant) => <Badge key={variant} variant={variant} data-contrast={'badge ' + variant}>{variant}</Badge>)}
      {[400, 500, 600, 700, 800, 900].map((shade) => <a key={shade} data-contrast={'gray ' + shade} style={{ color: 'var(--app-gray-' + shade + ')' }}>gray</a>)}
      <a data-contrast="amber notice" className="bg-amber-50 text-amber-800">Notice</a>
      <a data-contrast="red notice" className="bg-red-50 text-red-700">Notice</a>
      <a data-contrast="action with white text" className="bg-app-iris text-white">Notice</a>
      <Input aria-label="Name" defaultValue="Sam" data-contrast="input" />
      <label><Checkbox checked={picked} onChange={(event) => setPicked(event.target.checked)} /> Pick me</label>
      <output>{picked ? 'picked' : 'not picked'}</output>
      <Tabs defaultValue="one">
        <TabsList aria-label="Sections">
          <TabsTrigger value="one" data-contrast="tab selected">One</TabsTrigger>
          <TabsTrigger value="two" disabled>Two</TabsTrigger>
          <TabsTrigger value="three" data-contrast="tab">Three</TabsTrigger>
        </TabsList>
        <TabsContent value="one">First panel</TabsContent>
        <TabsContent value="two">Second panel</TabsContent>
        <TabsContent value="three">Third panel</TabsContent>
      </Tabs>
      <PageContent data-testid="page-content">
        <PageTitle title="Your books" description="Everything you have written" actions={<Button>New book</Button>} />
        <EmptyState data-testid="empty" icon={BookOpen} title="No books yet" description="Start with an idea."><Button>Create a book</Button></EmptyState>
        <ErrorState title="Books couldn't load" description={'Tries: ' + tries} onRetry={() => setTries(tries + 1)} />
        <LoadingState label="Loading books…" />
      </PageContent>
    </main>;
  };
  createRoot(document.getElementById('root')).render(<App />);
`;

let script;
let css;
test.beforeAll(async () => {
  const bundle = await build({
    stdin: { contents: source, loader: 'jsx', resolveDir: root },
    bundle: true, write: false, format: 'iife', loader: { '.js': 'jsx' },
    alias: { '@': path.join(root, 'src') }, define: { 'process.env.NODE_ENV': '"production"' },
  });
  script = bundle.outputFiles[0].text;
  const input = (await readFile('src/index.css', 'utf8')).replace(/@import url\([^)]*\);/, '');
  css = (await postcss([tailwindcss(path.join(root, 'tailwind.config.js'))]).process(input, { from: undefined })).css;
});

const open = async (page, theme) => {
  await page.setContent(`<html class="theme-${theme}"><head><style>${css}\n* { transition: none !important; }</style></head><body><div id="root"></div></body></html>`);
  await page.addScriptTag({ content: script });
  await expect(page.getByRole('tablist')).toBeVisible();
};

// Matrix keeps its original colors, including these two pairs that were always below 4.5.
const originalMatrixColors = ['button destructive', 'action with white text'];

for (const theme of ['light', 'dark', 'matrix']) {
  test(`shared parts are readable in ${theme}`, async ({ page }) => {
    await open(page, theme);
    const results = await page.locator('[data-contrast]').evaluateAll((elements) => {
      const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      // Paint every background from the page down to the element, then the text, and read the pixels.
      const paint = (colors) => {
        context.clearRect(0, 0, 1, 1);
        for (const color of colors) { context.fillStyle = color; context.fillRect(0, 0, 1, 1); }
        return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const luminance = (rgb) => rgb.map((value) => value / 255)
        .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      return elements.map((element) => {
        const backgrounds = [];
        for (let node = element; node; node = node.parentElement) backgrounds.unshift(getComputedStyle(node).backgroundColor);
        backgrounds.unshift(`hsl(${getComputedStyle(document.documentElement).getPropertyValue('--background')})`);
        const [light, dark] = [paint(backgrounds), paint([...backgrounds, getComputedStyle(element).color])]
          .map(luminance).sort((a, b) => b - a);
        return { name: element.dataset.contrast, contrast: Number(((light + 0.05) / (dark + 0.05)).toFixed(2)) };
      });
    });
    expect(results.length).toBeGreaterThan(20);
    expect(results.filter(({ name, contrast }) => contrast < 4.5
      && !(theme === 'matrix' && originalMatrixColors.includes(name)))).toEqual([]);
  });
}

test('controls use the shared height and corners', async ({ page }) => {
  await open(page, 'light');
  for (const control of [page.getByRole('button', { name: 'default' }), page.getByLabel('Name')]) {
    await expect(control).toHaveCSS('height', '33px');
    await expect(control).toHaveCSS('border-radius', '7px');
    await expect(control).toHaveCSS('font-size', '14px');
  }
});

test('tabs work with the mouse and keyboard and skip disabled tabs', async ({ page }) => {
  await open(page, 'light');
  const one = page.getByRole('tab', { name: 'One' });
  const three = page.getByRole('tab', { name: 'Three' });
  await expect(page.getByRole('tabpanel', { name: 'One' })).toBeVisible();
  await three.click();
  await expect(three).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Third panel')).toBeVisible();
  await expect(page.getByText('First panel')).toBeHidden();
  await three.press('ArrowRight');
  await expect(one).toBeFocused();
  await expect(page.getByText('First panel')).toBeVisible();
  await one.press('ArrowRight');
  await expect(three).toBeFocused();
  await three.press('Home');
  await expect(one).toHaveAttribute('aria-selected', 'true');
});

test('checkbox works through its label and the keyboard', async ({ page }) => {
  await open(page, 'light');
  const checkbox = page.getByRole('checkbox', { name: 'Pick me' });
  await page.getByText('Pick me').click();
  await expect(checkbox).toBeChecked();
  await expect(page.locator('output')).toHaveText('picked');
  await checkbox.press('Space');
  await expect(page.locator('output')).toHaveText('not picked');
});

test('a ticked checkbox is filled in every theme', async ({ page }) => {
  for (const theme of ['light', 'dark', 'matrix']) {
    await open(page, theme);
    const checkbox = page.getByRole('checkbox', { name: 'Pick me' });
    const background = () => checkbox.evaluate((element) => getComputedStyle(element).backgroundColor);
    const empty = await background();
    await checkbox.check();
    // The theme's primary color. Filled buttons have their own color in matrix.
    const primary = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.backgroundColor = 'hsl(var(--primary))';
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    await expect.poll(background, theme).toBe(primary);
    expect(primary, theme).not.toBe(empty);
  }
});

test('page title, empty, error and loading parts', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'light');
  const title = page.getByRole('heading', { level: 1, name: 'Your books' });
  await expect(title).toHaveCSS('font-size', '23px');
  await expect(title).toHaveCSS('font-weight', '600');
  await expect(page.getByTestId('page-content')).toHaveCSS('max-width', '1130px');
  await expect(page.getByTestId('page-content')).toHaveCSS('padding', '32px');

  const empty = page.getByTestId('empty');
  await expect(empty.getByRole('heading', { name: 'No books yet' })).toHaveCSS('font-size', '17px');
  await expect(empty.locator('span').first()).toHaveCSS('width', '46px');
  await expect(empty.getByRole('button', { name: 'Create a book' })).toBeVisible();

  const error = page.getByRole('alert');
  await expect(error).toContainText("Books couldn't load");
  await error.getByRole('button', { name: 'Try again' }).click();
  await expect(error).toContainText('Tries: 1');

  const block = page.getByRole('status', { name: 'Loading books…' }).locator('div').first();
  await expect(block).toHaveCSS('animation-name', 'pulse');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(block).toHaveCSS('animation-name', 'none');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('page-content')).toHaveCSS('padding', '24px 16px');
});

test('text is smooth and icons use the lighter line, except where a part sets its own', async ({ page }) => {
  await open(page, 'light');
  await expect(page.locator('body')).toHaveCSS('-webkit-font-smoothing', 'antialiased');
  await page.getByRole('checkbox').first().click();
  const strokes = await page.locator('svg[stroke-width]').evaluateAll((icons) => icons.map((icon) => [icon.getAttribute('stroke-width'), getComputedStyle(icon).strokeWidth]));
  expect(new Set(strokes.map(([own]) => own))).toEqual(new Set(['2', '3']));
  for (const [own, shown] of strokes) expect(shown).toBe(own === '2' ? '1.75px' : `${own}px`);
  // The spacing of buttons and fields follows the page.
  const spacing = await page.locator('body').evaluate((body) => getComputedStyle(body).letterSpacing);
  expect(spacing).toBe('-0.09px');
  await expect(page.getByLabel('Name')).toHaveCSS('letter-spacing', spacing);
});
