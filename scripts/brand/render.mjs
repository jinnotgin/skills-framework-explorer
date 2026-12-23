// Renders the PNG icons and the social card from public/favicon.svg and og.html.
// Run `node scripts/brand/render.mjs` after changing either one. Needs Google Chrome,
// or another Chromium browser named in CHROME_PATH.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = fileURLToPath(new URL('../../', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'brand-'));

function shoot(page, output, width, height) {
  execFileSync(
    chrome,
    [
      '--headless=new', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1',
      '--default-background-color=00000000', '--virtual-time-budget=3000', `--user-data-dir=${join(temp, 'profile')}`,
      `--window-size=${width},${height}`, `--screenshot=${join(root, 'public', output)}`, pathToFileURL(page).href,
    ],
    { stdio: 'ignore' },
  );
}

const svg = readFileSync(join(root, 'public/favicon.svg'), 'utf8');
// Platforms that crop icons to their own shape need an edge-to-edge background and a smaller mark.
const fullBleed = (scale) =>
  svg.replace(' rx="7.5"', '').replace('<g transform="', `<g transform="translate(16 16) scale(${scale}) translate(-16 -16) `);

for (const [name, size, source] of [
  ['icon-32', 32, svg],
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['maskable-512', 512, fullBleed(0.8)],
  ['apple-touch-icon', 180, fullBleed(0.9)],
]) {
  const page = join(temp, name + '.html');
  writeFileSync(page, `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  shoot(page, `icons/${name}.png`, size, size);
}
shoot(join(root, 'scripts/brand/og.html'), 'og.png', 1200, 630);
rmSync(temp, { recursive: true, force: true });
