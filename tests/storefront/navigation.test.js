import test from 'node:test';
import assert from 'node:assert/strict';
import { frames } from '../../src/data/seed.js';
import { renderHomePage, renderFrameListPage, renderFrameDetailPage, renderComparePage } from '../../src/features/storefront/pages.js';

test('home page shows featured frames', () => {
  const html = renderHomePage({ frames });
  assert.match(html, /香槟金细圆框/);
});

test('frame assets resolve from the app base path', () => {
  assert.match(frames[0].imageUrl, /assets\/frames\/gold-metal\.png$/);
  assert.doesNotMatch(frames[0].imageUrl, /^\/assets/);
});

test('frame list shows only the supplied filtered frames', () => {
  const html = renderFrameListPage({ frames: frames.slice(0, 2) });
  assert.match(html, /香槟金细圆框/);
  assert.doesNotMatch(html, /琥珀玳瑁方框/);
});

test('detail page includes frame dimensions and actions', () => {
  const html = renderFrameDetailPage({ frame: frames[0], fit: { label: '尺寸比较合适' } });
  assert.match(html, /镜框总宽/);
  assert.match(html, /开始试戴/);
  assert.match(html, /加入对比/);
});

test('compare page caps the visible list at three frames', () => {
  const html = renderComparePage({ frames });
  assert.equal((html.match(/data-compare-frame/g) ?? []).length, 3);
});

test('frame list keeps every style available while one is selected', () => {
  const html = renderFrameListPage({ frames: frames.slice(0, 1), styles: ['圆框', '方框', '猫眼'], activeStyle: '圆框' });
  for (const style of ['全部', '圆框', '方框', '猫眼']) assert.match(html, new RegExp(`data-style="${style}"`));
  assert.match(html, /is-active" type="button" aria-pressed="true" data-action="filter-style" data-style="圆框"/);
});

test('detail page gives no fit verdict before the face is measured', () => {
  const html = renderFrameDetailPage({ frame: frames[0], fit: null });
  assert.match(html, /去测量/);
  assert.doesNotMatch(html, /尺寸比较合适/);
});
