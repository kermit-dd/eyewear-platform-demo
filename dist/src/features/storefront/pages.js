function formatPrice(price) {
  return `¥${Number(price).toFixed(0)}`;
}

function renderFrameCard(frame) {
  return `
    <article class="frame-card" data-frame-id="${frame.skuId}">
      <button class="frame-card__link" type="button" data-action="open-detail" data-sku-id="${frame.skuId}">
        <span class="frame-plate"><img src="${frame.imageUrl}" alt="" loading="lazy" /></span>
        <span class="frame-card__name">${frame.name}</span>
        <span class="frame-card__meta">总宽 ${frame.frameWidth} mm</span>
        <span class="frame-card__price">${formatPrice(frame.price)}</span>
      </button>
    </article>
  `;
}

export function renderHomePage({ frames }) {
  const hero = frames.find((frame) => frame.style === '方框') ?? frames[0];
  return `
    <section class="page-section home-page">
      <div class="home-hero">
        <h1>先量尺寸，再试戴。</h1>
        <p class="home-hero__copy"><span>看清每一副的真实尺寸，</span><span>再看它戴在你脸上的样子。</span></p>
        <button class="frame-plate home-hero__visual" type="button" data-action="open-detail" data-sku-id="${hero.skuId}" aria-label="查看${hero.name}"><img src="${hero.imageUrl}" alt="" /></button>
        <div class="home-hero__actions">
          <button class="primary-button" type="button" data-action="open-tryon" data-sku-id="${hero.skuId}">开始试戴</button>
          <button class="text-button" type="button" data-action="open-calibrated" data-sku-id="${hero.skuId}">按我的尺寸试戴</button>
        </div>
      </div>
      <div class="section-heading"><h2>精选镜框</h2><button class="text-button" type="button" data-action="open-list">查看全部</button></div>
      <div class="frame-grid">${frames.filter((frame) => frame !== hero).slice(0, 4).map(renderFrameCard).join('')}</div>
    </section>
  `;
}

export function renderFrameListPage({ frames, styles = [...new Set(frames.map((frame) => frame.style))], activeStyle = '全部' }) {
  return `
    <section class="page-section">
      <h1>挑镜框</h1>
      <div class="filter-row" role="group" aria-label="按风格筛选">${['全部', ...styles].map((style) => `<button class="filter-chip ${style === activeStyle ? 'is-active' : ''}" type="button" aria-pressed="${style === activeStyle}" data-action="filter-style" data-style="${style}">${style}</button>`).join('')}</div>
      <div class="frame-grid">${frames.length ? frames.map(renderFrameCard).join('') : '<p class="empty-state">没有符合条件的镜框，换个风格看看。</p>'}</div>
    </section>
  `;
}

function renderFitRow(frame, fit, faceWidthMm) {
  if (!fit) {
    return `<div class="fit-callout"><div><strong>合不合适，量一下就知道</strong><span>用瞳距或一张标准卡片估算脸宽</span></div><button class="text-button" type="button" data-action="open-calibrated" data-sku-id="${frame.skuId}">去测量</button></div>`;
  }
  const basis = Number.isFinite(faceWidthMm) ? `按刚才测得的脸宽 ${faceWidthMm.toFixed(0)} mm 估算` : '尺寸建议';
  return `<div class="fit-callout"><div><strong>${fit.label}</strong><span>${basis}</span></div></div>`;
}

export function renderFrameDetailPage({ frame, fit, faceWidthMm, inCompare = false }) {
  const rows = [
    ['镜框总宽', frame.frameWidth],
    ['镜片宽', frame.lensWidth],
    ['镜片高', frame.lensHeight],
    ['鼻梁宽', frame.bridgeWidth],
    ['镜腿长', frame.templeLength],
  ];
  return `
    <section class="page-section detail-page">
      <button class="text-button back-button" type="button" data-action="back-list">‹ 全部镜框</button>
      <div class="detail-layout">
        <div class="frame-plate detail-visual"><img src="${frame.imageUrl}" alt="${frame.name}" /></div>
        <div class="detail-copy">
          <h1>${frame.name}</h1>
          <p class="detail-meta">${frame.style} · ${frame.fitTags.join(' · ')}</p>
          <p class="detail-price">${formatPrice(frame.price)}</p>
          ${renderFitRow(frame, fit, faceWidthMm)}
          <h2>尺寸</h2>
          <dl class="spec-list">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value} mm</dd></div>`).join('')}</dl>
          <button class="text-button detail-consult" type="button" data-action="open-lead" data-sku-id="${frame.skuId}">咨询这副镜框</button>
        </div>
      </div>
      <div class="action-bar"><div class="action-bar__inner">
        <button class="secondary-button" type="button" data-action="add-compare" data-sku-id="${frame.skuId}" ${inCompare ? 'disabled' : ''}>${inCompare ? '已加入对比' : '加入对比'}</button>
        <button class="primary-button" type="button" data-action="open-tryon" data-sku-id="${frame.skuId}">开始试戴</button>
      </div></div>
    </section>
  `;
}

export function renderComparePage({ frames, isSample = false }) {
  const visible = frames.slice(0, 3);
  const rows = [
    ['价格', (frame) => formatPrice(frame.price)],
    ['风格', (frame) => frame.style],
    ['镜框总宽', (frame) => `${frame.frameWidth} mm`],
    ['鼻梁宽', (frame) => `${frame.bridgeWidth} mm`],
    ['镜腿长', (frame) => `${frame.templeLength} mm`],
  ];
  return `
    <section class="page-section compare-page">
      <button class="text-button back-button" type="button" data-action="back-list">‹ 全部镜框</button>
      <h1>对比</h1>
      <p class="page-lead">${isSample ? '你还没有选镜框，先看这几副。在镜框详情里可以加入对比。' : '最多三副，再加会替换最早的一副。'}</p>
      <div class="compare-grid" style="--compare-count:${Math.max(visible.length, 2)}">${visible.map((frame) => `
        <article class="compare-card" data-compare-frame="${frame.skuId}">
          <button class="compare-card__link" type="button" data-action="open-detail" data-sku-id="${frame.skuId}"><span class="frame-plate"><img src="${frame.imageUrl}" alt="" /></span><span class="compare-card__name">${frame.name}</span></button>
          <dl>${rows.map(([label, read]) => `<div><dt>${label}</dt><dd>${read(frame)}</dd></div>`).join('')}</dl>
        </article>
      `).join('')}${visible.length === 1 ? '<button class="compare-add" type="button" data-action="open-list">再选一副</button>' : ''}</div>
    </section>
  `;
}
