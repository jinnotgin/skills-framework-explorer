import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import type { Plugin } from 'vite';

function normalizeBasePath(path: string | undefined): string {
  if (!path) {
    return '/';
  }

  const trimmed = path.trim();
  if (!trimmed) {
    return '/';
  }

  return `/${trimmed.replace(/^\/+|\/+$/g, '')}/`;
}

function normalizeRouterMode(mode: string | undefined): 'history' | 'hash' {
  return mode?.trim().toLowerCase() === 'hash' ? 'hash' : 'history';
}

// Empty when building outside a git checkout; the footer then hides the link.
function commitHash(): string {
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

// Social networks need a full address for the preview image.
const siteUrl = (process.env.APP_SITE_URL?.trim() || 'https://jinnotgin.github.io/skills-framework-explorer').replace(/\/*$/, '/');

function socialTags(): Plugin {
  return { name: 'social-tags', transformIndexHtml: (html) => html.replace(/%SITE_URL%/g, siteUrl) };
}

// Writes sw.js with the names of the files this build produced.
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        // Inter ships a file per alphabet. The app is in English, so the others load on demand.
        const files = Object.keys(bundle)
          .filter((file) => !file.endsWith('.map') && (!/\.woff2?$/.test(file) || file.includes('inter-latin-wght')))
          .sort();
        if (!files.includes('index.html')) this.error('index.html is missing from the offline file list');
        const version = createHash('sha256').update(files.join());
        const page = bundle['index.html'];
        if (page.type === 'asset') version.update(page.source);
        const source = readFileSync('src/sw.js', 'utf8')
          .replace('__PRECACHE__', () => JSON.stringify(files))
          .replace('__VERSION__', version.digest('hex').slice(0, 10));
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}

export default defineConfig({
  base: normalizeBasePath(process.env.APP_BASE_PATH),
  define: {
    'import.meta.env.APP_COMMIT': JSON.stringify(commitHash()),
    'import.meta.env.APP_ROUTER_MODE': JSON.stringify(normalizeRouterMode(process.env.APP_ROUTER_MODE)),
  },
  plugins: [vue(), socialTags(), serviceWorker()],
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
