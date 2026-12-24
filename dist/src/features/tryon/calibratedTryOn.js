import { deriveFaceAnchor, getFrameTransform } from './tryonMath.js?v=apple-1';
import { drawFrame, loadFaceLandmarker, revealActiveChip } from './tryon.js?v=apple-1';
import {
  estimateFaceMetrics,
  estimateMillimetersPerPixel,
  guideWidthInVideoPx,
  isPlausibleFaceWidth,
  pupilDistance,
  rankFramesByFit,
  sanitizePd,
} from './calibrationMath.js?v=apple-1';

const DEFAULT_CARD_WIDTH_MM = 85.6;
const DEFAULT_CARD_RATIO = 34;

function renderFrameChip(frame, fitLabel = '') {
  return `<button class="tryon-chip" type="button" data-calibrated-sku="${frame.skuId}"><span class="frame-plate"><img src="${frame.imageUrl}" alt="" /></span><span>${frame.name}</span><small data-fit-label>${fitLabel}</small></button>`;
}

function renderSummary(faceWidth, pupil, shape) {
  return `<div><dt>脸宽</dt><dd>${faceWidth}</dd></div><div><dt>瞳距</dt><dd>${pupil}</dd></div><div><dt>脸型</dt><dd>${shape}</dd></div>`;
}

const EMPTY_SUMMARY = renderSummary('—', '—', '—');

export function renderCalibratedTryOnPage({ frame, frames }) {
  return `
    <section class="page-section tryon-page calibrated-tryon-page">
      <h1>试戴</h1>
      <div class="segmented" role="group" aria-label="试戴方式"><button type="button" data-action="open-tryon" data-sku-id="${frame.skuId}" aria-pressed="false">直接试戴</button><button type="button" data-action="open-calibrated" data-sku-id="${frame.skuId}" aria-pressed="true">按尺寸试戴</button></div>
      <div class="tryon-stage">
        <video class="tryon-video" playsinline muted></video>
        <canvas class="tryon-canvas"></canvas>
        <div class="reference-card-guide" data-reference-guide hidden></div>
        <div class="tryon-status" role="status" data-tryon-status>正在准备摄像头…</div>
      </div>
      <div class="calibration-group">
        <div class="calibration-mode-tabs" role="group" aria-label="测量方式">
          <button class="calibration-mode-tab" type="button" data-calibration-mode="pd">填写瞳距</button>
          <button class="calibration-mode-tab" type="button" data-calibration-mode="card">用标准卡片</button>
        </div>
        <div data-calibration-panel="pd">
          <label class="field-row" for="pd-input"><span>瞳距（PD）</span><input id="pd-input" data-pd-input type="number" min="35" max="90" step="0.5" placeholder="例如 63.5" inputmode="decimal" /><span>mm</span></label>
          <p class="group-note">在验光单上找 PD。左右眼分开写的，把两个数加起来。</p>
        </div>
        <div data-calibration-panel="card" hidden>
          <label class="field-row" for="card-width-input"><span>卡片宽度</span><input id="card-width-input" data-card-width-input type="number" min="40" max="120" step="0.1" value="${DEFAULT_CARD_WIDTH_MM}" inputmode="decimal" /><span>mm</span></label>
          <label class="range-field" for="card-ratio-input"><span data-card-ratio-label>参考框宽度 ${DEFAULT_CARD_RATIO}%</span><input id="card-ratio-input" data-card-ratio-input type="range" min="20" max="60" step="0.5" value="${DEFAULT_CARD_RATIO}" /></label>
          <p class="group-note">把标准尺寸的卡片贴近脸，拖动滑块让虚线框和卡片一样宽。</p>
        </div>
      </div>
      <dl class="measurement-summary" data-measurement-summary>${EMPTY_SUMMARY}</dl>
      <div class="tryon-current"><strong data-current-frame>${frame.name}</strong><span data-current-width>总宽 ${frame.frameWidth} mm</span></div>
      <div class="tryon-picker calibrated-picker" role="group" aria-label="选择镜框">${frames.slice(0, 6).map((item) => renderFrameChip(item)).join('')}</div>
      <label class="range-field"><span>微调大小</span><input data-scale type="range" min="0.85" max="1.15" step="0.01" value="1" /></label>
      <p class="page-note">测量结果是估算值，最终以到店试戴和验光为准。画面只在你的手机上处理，不会上传。</p>
    </section>
  `;
}

function formatMetric(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)} mm` : '—';
}

export function mountCalibratedTryOnPage(container, { frame, frames, onSelectFrame, onMeasured } = {}) {
  const video = container.querySelector('.tryon-video');
  const canvas = container.querySelector('.tryon-canvas');
  const status = container.querySelector('[data-tryon-status]');
  const pdInput = container.querySelector('[data-pd-input]');
  const cardWidthInput = container.querySelector('[data-card-width-input]');
  const cardRatioInput = container.querySelector('[data-card-ratio-input]');
  const cardRatioLabel = container.querySelector('[data-card-ratio-label]');
  const cardGuide = container.querySelector('[data-reference-guide]');
  const summary = container.querySelector('[data-measurement-summary]');
  const scaleInput = container.querySelector('[data-scale]');
  const currentFrameLabel = container.querySelector('[data-current-frame]');
  const currentWidthLabel = container.querySelector('[data-current-width]');
  const stage = container.querySelector('.tryon-stage');
  const picker = container.querySelector('.calibrated-picker');
  const context = canvas.getContext('2d');
  let activeFrame = frame;
  let mode = 'pd';
  let manualScale = 1;
  let cardAligned = false;
  let stream;
  let disposed = false;
  let failed = false;
  let tracker;
  let animationId;
  let imageCache = new Map();
  let lastRankedFaceWidth;
  let lastStatusKey;
  let lastSummaryKey;

  const setStatus = (message, tone = '') => {
    const nextKey = `${tone}:${message}`;
    if (nextKey === lastStatusKey) return;
    lastStatusKey = nextKey;
    status.textContent = message;
    status.dataset.tone = tone;
  };

  const loadImage = (src) => {
    if (imageCache.has(src)) return imageCache.get(src);
    const image = new Image();
    image.src = src;
    imageCache.set(src, image);
    return image;
  };

  const setSummary = (metrics) => {
    const nextKey = metrics ? `${metrics.eyeDistanceMm.toFixed(1)}:${metrics.faceWidthMm.toFixed(1)}:${metrics.faceShape}` : 'empty';
    if (nextKey === lastSummaryKey) return;
    lastSummaryKey = nextKey;
    if (!metrics) {
      summary.innerHTML = EMPTY_SUMMARY;
      return;
    }
    summary.innerHTML = renderSummary(formatMetric(metrics.faceWidthMm), formatMetric(metrics.eyeDistanceMm), metrics.faceShape);
  };

  const renderRankedFrames = (metrics) => {
    const ranked = metrics ? rankFramesByFit(frames, metrics.faceWidthMm) : frames.map((item) => ({ frame: item, fit: null }));
    const visible = ranked.slice(0, 6);
    if (!visible.some(({ frame: item }) => item.skuId === activeFrame.skuId)) {
      visible[visible.length - 1] = ranked.find(({ frame: item }) => item.skuId === activeFrame.skuId) ?? visible[visible.length - 1];
    }
    picker.innerHTML = visible.map(({ frame: item, fit }) => renderFrameChip(item, fit?.label ?? '')).join('');
    picker.querySelectorAll('[data-calibrated-sku]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.calibratedSku === activeFrame.skuId);
      button.setAttribute('aria-pressed', String(button.dataset.calibratedSku === activeFrame.skuId));
    });
  };

  const updateModeUi = () => {
    lastRankedFaceWidth = undefined;
    container.querySelectorAll('[data-calibration-mode]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.calibrationMode === mode));
    });
    container.querySelectorAll('[data-calibration-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.calibrationPanel !== mode;
    });
    cardGuide.hidden = mode !== 'card';
    setSummary(null);
    if (!failed) setStatus(mode === 'pd' ? '在下方填写瞳距' : '把卡片贴近脸，再调整参考框', 'ready');
  };

  const getScaleForLandmarks = (landmarks) => {
    if (mode === 'pd') {
      const pixels = landmarks.map((point) => ({ x: point.x * canvas.width, y: point.y * canvas.height }));
      return estimateMillimetersPerPixel(sanitizePd(pdInput.value), pupilDistance(pixels));
    }
    if (!cardAligned) return null;
    return estimateMillimetersPerPixel(cardWidthInput.value, guideWidthInVideoPx({
      videoWidth: canvas.width,
      videoHeight: canvas.height,
      stageWidth: stage.clientWidth,
      stageHeight: stage.clientHeight,
      percent: cardRatioInput.value,
    }));
  };

  const drawCalibratedFrame = (landmarks, millimetersPerPixel) => {
    const left = landmarks[33];
    const right = landmarks[263];
    if (!left || !right || !millimetersPerPixel) return;
    const anchor = deriveFaceAnchor(
      { x: left.x * canvas.width, y: left.y * canvas.height },
      { x: right.x * canvas.width, y: right.y * canvas.height },
      landmarks[1] ? { x: landmarks[1].x * canvas.width, y: landmarks[1].y * canvas.height } : null,
    );
    const baseScale = activeFrame.frameWidth / (anchor.eyeDistance * 2 * millimetersPerPixel);
    const asset = { ...(activeFrame.tryOnAsset ?? {}), scale: baseScale * (activeFrame.tryOnAsset?.scale ?? 1) * manualScale };
    drawFrame(context, loadImage(asset.url), getFrameTransform(anchor, asset));
  };

  const renderLoop = () => {
    if (!video.videoWidth) {
      animationId = requestAnimationFrame(renderLoop);
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    if (!tracker) {
      animationId = requestAnimationFrame(renderLoop);
      return;
    }
    const landmarks = tracker.detectForVideo(video, performance.now()).faceLandmarks?.[0];
    if (!landmarks) {
      setStatus(mode === 'card' ? '请正对摄像头，让脸和卡片都在画面里' : '请正对摄像头', 'waiting');
      animationId = requestAnimationFrame(renderLoop);
      return;
    }
    const millimetersPerPixel = getScaleForLandmarks(landmarks);
    if (!millimetersPerPixel) {
      setStatus(mode === 'pd' ? '在下方填写瞳距（35–90 mm）' : '拖动滑块，让虚线框和卡片一样宽', 'waiting');
      animationId = requestAnimationFrame(renderLoop);
      return;
    }
    const pixelLandmarks = landmarks.map((point) => ({ x: point.x * canvas.width, y: point.y * canvas.height }));
    const metrics = estimateFaceMetrics(pixelLandmarks, millimetersPerPixel);
    if (!isPlausibleFaceWidth(metrics?.faceWidthMm)) {
      setSummary(null);
      setStatus(mode === 'card' ? '还没对齐，请继续调整虚线框' : '测量结果不对，请正对摄像头并检查瞳距', 'waiting');
      animationId = requestAnimationFrame(renderLoop);
      return;
    }
    setSummary(metrics);
    if (Math.abs(metrics.faceWidthMm - (lastRankedFaceWidth ?? Infinity)) >= 0.5) {
      renderRankedFrames(metrics);
      lastRankedFaceWidth = metrics.faceWidthMm;
      onMeasured?.(metrics.faceWidthMm);
    }
    drawCalibratedFrame(landmarks, millimetersPerPixel);
    setStatus('已按真实比例显示', 'ready');
    animationId = requestAnimationFrame(renderLoop);
  };

  const start = async () => {
    if (!window.isSecureContext) {
      setStatus('微信内试戴需要 HTTPS，请使用 HTTPS 地址打开', 'error');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('当前浏览器不支持摄像头，请使用 HTTPS 手机浏览器打开', 'error');
      return;
    }
    try {
      setStatus('正在请求摄像头权限…');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      // 用户可能在授权或加载期间离开，必须立刻关掉摄像头。
      if (disposed) { stream.getTracks().forEach((track) => track.stop()); return; }
      video.srcObject = stream;
      await video.play();
      if (disposed) return;
      renderLoop();
      setStatus('正在加载试戴组件，首次需要多等一会儿…');
      const loaded = await loadFaceLandmarker();
      if (disposed) { loaded.close?.(); return; }
      tracker = loaded;
    } catch (error) {
      if (disposed) return;
      failed = true;
      setStatus(stream ? '试戴组件没有加载成功，请检查网络，再点一次“试戴”' : '没有打开摄像头。允许使用后，再点一次“试戴”', 'error');
    }
  };

  scaleInput.addEventListener('input', () => { manualScale = Number(scaleInput.value) || 1; });
  cardRatioInput.addEventListener('input', () => {
    cardAligned = true;
    cardRatioLabel.textContent = `参考框宽度 ${Number(cardRatioInput.value).toFixed(1)}%`;
    cardGuide.style.width = `${Number(cardRatioInput.value)}%`;
  });
  container.querySelectorAll('[data-calibration-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      mode = button.dataset.calibrationMode;
      updateModeUi();
    });
  });
  picker.addEventListener('click', (event) => {
    const button = event.target.closest('[data-calibrated-sku]');
    if (!button) return;
    const next = frames.find((item) => item.skuId === button.dataset.calibratedSku);
    if (!next) return;
    activeFrame = next;
    currentFrameLabel.textContent = next.name;
    currentWidthLabel.textContent = `总宽 ${next.frameWidth} mm`;
    picker.querySelectorAll('[data-calibrated-sku]').forEach((chip) => {
      chip.classList.toggle('is-active', chip === button);
      chip.setAttribute('aria-pressed', String(chip === button));
    });
    onSelectFrame?.(next.skuId);
  });
  renderRankedFrames(null);
  revealActiveChip(picker);
  updateModeUi();
  start();

  return () => {
    disposed = true;
    cancelAnimationFrame(animationId);
    stream?.getTracks().forEach((track) => track.stop());
    tracker?.close?.();
    imageCache.clear();
  };
}
