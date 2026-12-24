import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { renderApp } from '../src/app.js';
import { frames } from '../src/data/seed.js';
import { renderCalibratedTryOnPage } from '../src/features/tryon/calibratedTryOn.js';
import { renderHomePage } from '../src/features/storefront/pages.js';
import { renderTryOnPage } from '../src/features/tryon/tryon.js';

test('renders the demo merchant name', () => {
  const markup = renderApp();
  assert.match(markup, /丹阳眼镜样板店/);
});

test('exposes the merchant theme token in the app shell', () => {
  const markup = renderApp();
  assert.match(markup, /--tenant-theme:#b87855/);
});

test('renders the reference-card calibration entry points', () => {
  const markup = renderCalibratedTryOnPage({ frame: frames[0], frames });
  assert.match(markup, /填写瞳距/);
  assert.match(markup, /用标准卡片/);
  assert.match(markup, /85\.6/);
});

test('puts a frame and the try-on action first on the home page', () => {
  const markup = renderHomePage({ frames });
  assert.match(markup, /先量尺寸，再试戴。/);
  assert.ok(markup.indexOf('home-hero__visual') < markup.indexOf('frame-grid'));
  assert.match(markup, /开始试戴/);
});

test('keeps decorative instrumentation out of the try-on stage', () => {
  const markup = renderTryOnPage({ frame: frames[0], frames });
  assert.match(markup, /data-tryon-status/);
  assert.doesNotMatch(markup, /LIVE|crosshair|FACE TRACKING/);
});

test('uses one cache version for the page and every module import', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const version = read('index.html').match(/app\.js\?v=([\w-]+)/)[1];
  for (const [, found] of read('index.html').matchAll(/\?v=([\w-]+)/g)) assert.equal(found, version);
  const modules = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((file) => file.endsWith('.js'));
  for (const file of modules) {
    for (const [, path] of read(`src/${file}`).matchAll(/from '(\.[^']+)'/g)) assert.ok(path.endsWith(`.js?v=${version}`), `${file}: ${path}`);
  }
});

test('serves the try-on engine from the project instead of a foreign CDN', () => {
  for (const file of ['tryon.js', 'calibratedTryOn.js']) {
    const source = readFileSync(new URL(`../src/features/tryon/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /https?:\/\//);
  }
});
