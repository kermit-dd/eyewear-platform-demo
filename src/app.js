import { tenant } from './config/tenant.js?v=apple-1';
import { frames } from './data/seed.js?v=apple-1';
import { listFrames } from './domain/catalog.js?v=apple-1';
import { calculateFit } from './domain/fit.js?v=apple-1';
import { renderHomePage, renderFrameListPage, renderFrameDetailPage, renderComparePage } from './features/storefront/pages.js?v=apple-1';
import { renderTryOnPage, mountTryOnPage } from './features/tryon/tryon.js?v=apple-1';
import { renderCalibratedTryOnPage, mountCalibratedTryOnPage } from './features/tryon/calibratedTryOn.js?v=apple-1';
import { renderLeadPage, mountLeadForm } from './features/leads/LeadForm.js?v=apple-1';

export const demoMerchant = tenant;

const allStyles = [...new Set(frames.map((frame) => frame.style))];

const tabs = [
  { action: 'back-home', label: '首页', pages: ['home'], icon: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>' },
  { action: 'open-list', label: '挑镜框', pages: ['list', 'compare'], icon: '<circle cx="6.5" cy="13.5" r="3.5"/><circle cx="17.5" cy="13.5" r="3.5"/><path d="M10 13c1-1.2 3-1.2 4 0M3 13l1.6-5M21 13l-1.6-5"/>' },
  { action: 'open-tryon', label: '试戴', pages: ['tryon', 'calibrated'], icon: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M9 10v1M15 10v1M9 15c1.7 1.4 4.3 1.4 6 0"/>' },
];

function renderTabBar(page) {
  return `<nav class="bottom-nav" aria-label="主导航"><div class="bottom-nav__inner">${tabs.map((tab) => `<button type="button" data-action="${tab.action}" ${tab.pages.includes(page) ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${tab.icon}</svg><span>${tab.label}</span></button>`).join('')}</div></nav>`;
}

function renderShell(content, { page, compareCount = 0 } = {}) {
  // 详情页和填表页有自己的主操作，不再叠一层标签栏。
  const hasTabBar = !['detail', 'lead'].includes(page);
  return `
    <div class="app-shell" data-page="${page}" data-tenant-id="${tenant.tenantId}" style="--tenant-theme:${tenant.themeColor}">
      <header class="app-header"><div class="app-header__inner"><button class="brand-button" type="button" data-action="back-home">${tenant.name}</button><button class="text-button" type="button" data-action="open-compare">对比${compareCount ? `（${compareCount}）` : ''}</button></div></header>
      <main>${content}</main>
      ${hasTabBar ? renderTabBar(page) : ''}
    </div>
  `;
}

function renderPageContent(state) {
  const tenantFrames = listFrames(frames, { tenantId: tenant.tenantId });
  const frame = frames.find((item) => item.skuId === state.skuId) ?? frames[0];
  if (state.page === 'list') {
    const style = state.style === '全部' ? undefined : state.style;
    return renderFrameListPage({ frames: listFrames(frames, { tenantId: tenant.tenantId, style }), styles: allStyles, activeStyle: state.style });
  }
  if (state.page === 'detail') {
    // 没量过脸就不给尺寸结论，避免用假定脸宽误导用户。
    const fit = state.faceWidthMm ? calculateFit(frame, state.faceWidthMm) : null;
    return renderFrameDetailPage({ frame, fit, faceWidthMm: state.faceWidthMm, inCompare: state.compareIds.includes(frame.skuId) });
  }
  if (state.page === 'compare') {
    const selected = state.compareIds.map((id) => frames.find((item) => item.skuId === id)).filter(Boolean);
    return renderComparePage({ frames: selected.length ? selected : tenantFrames, isSample: !selected.length });
  }
  if (state.page === 'tryon') return renderTryOnPage({ frame, frames: tenantFrames });
  if (state.page === 'calibrated') return renderCalibratedTryOnPage({ frame, frames: tenantFrames });
  if (state.page === 'lead') return renderLeadPage({ frame });
  return renderHomePage({ frames: tenantFrames });
}

function renderCurrentPage(state) {
  return renderShell(renderPageContent(state), { page: state.page, compareCount: state.compareIds.length });
}

export function renderApp() {
  return renderCurrentPage({ page: 'home', style: '全部', compareIds: [] });
}

export function mountApp(root = document.querySelector('#app')) {
  if (!root) throw new Error('App root element was not found.');
  const state = { page: 'home', style: '全部', skuId: null, compareIds: [], faceWidthMm: null };
  let cleanupTryOn;
  let lastPage = state.page;
  const draw = () => {
    cleanupTryOn?.();
    cleanupTryOn = undefined;
    root.innerHTML = renderCurrentPage(state);
    if (state.page !== lastPage) globalThis.scrollTo?.(0, 0);
    lastPage = state.page;
    if (state.page === 'tryon') {
      const frame = frames.find((item) => item.skuId === state.skuId) ?? frames[0];
      cleanupTryOn = mountTryOnPage(root.querySelector('.tryon-page'), {
        frame,
        frames,
        onSelectFrame: (skuId) => { state.skuId = skuId; },
      });
    }
    if (state.page === 'calibrated') {
      const frame = frames.find((item) => item.skuId === state.skuId) ?? frames[0];
      cleanupTryOn = mountCalibratedTryOnPage(root.querySelector('.calibrated-tryon-page'), {
        frame,
        frames,
        onMeasured: (faceWidthMm) => { state.faceWidthMm = faceWidthMm; },
        onSelectFrame: (skuId) => { state.skuId = skuId; },
      });
    }
    if (state.page === 'lead') {
      const frame = frames.find((item) => item.skuId === state.skuId) ?? frames[0];
      mountLeadForm(root.querySelector('.lead-page'), { frame });
    }
  };
  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const skuId = target.dataset.skuId;
    if (action === 'back-home') state.page = 'home';
    if (action === 'open-list' || action === 'back-list') state.page = 'list';
    if (action === 'open-detail') { state.page = 'detail'; state.skuId = skuId; }
    if (action === 'open-compare') state.page = 'compare';
    if (action === 'open-tryon') { state.page = 'tryon'; state.skuId = skuId ?? state.skuId; }
    if (action === 'open-calibrated') { state.page = 'calibrated'; state.skuId = skuId ?? state.skuId; }
    if (action === 'open-lead') { state.page = 'lead'; state.skuId = skuId ?? state.skuId; }
    if (action === 'back-detail') state.page = 'detail';
    if (action === 'filter-style') { state.style = target.dataset.style; state.page = 'list'; }
    if (action === 'add-compare' && skuId && !state.compareIds.includes(skuId)) state.compareIds = [...state.compareIds, skuId].slice(-3);
    draw();
  });
  draw();
}
