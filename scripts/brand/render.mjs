// Renders the PNG icons and the social card from public/favicon.svg and og.html.
// Run `node scripts/brand/render.mjs` after changing either one. Needs Google Chrome,
// or another Chromium browser named in CHROME_PATH.
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = fileURLToPath(new URL('../../', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'brand-'));

function shoot(page, output, width, height) {
  // A profile each, since browsers sharing one wait for each other.
  return run(
    chrome,
    [
      '--headless=new', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1',
      '--default-background-color=00000000', '--virtual-time-budget=3000', `--user-data-dir=${join(temp, output.replace(/\W/g, '-'))}`,
      `--window-size=${width},${height}`, `--screenshot=${join(root, 'public', output)}`, pathToFileURL(page).href,
    ],
    { timeout: 30000 },
  );
}

const svg = readFileSync(join(root, 'public/favicon.svg'), 'utf8');
// Platforms that crop icons to their own shape need an edge-to-edge background and a smaller mark.
const fullBleed = (scale) =>
  svg.replace(' rx="7.5"', '').replace('<g transform="', `<g transform="translate(16 16) scale(${scale}) translate(-16 -16) `);

const icons = [
  ['icon-32', 32, svg],
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['maskable-512', 512, fullBleed(0.8)],
  ['apple-touch-icon', 180, fullBleed(0.9)],
].map(([name, size, source]) => {
  const page = join(temp, name + '.html');
  writeFileSync(page, `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  return shoot(page, `icons/${name}.png`, size, size);
});
try {
  await Promise.all([...icons, shoot(join(root, 'scripts/brand/og.html'), 'og.png', 1200, 630)]);
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
