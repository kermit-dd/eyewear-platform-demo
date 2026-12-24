import { deriveFaceAnchor, getFrameDimensions, getFrameTransform } from './tryonMath.js?v=apple-1';

// 组件和模型随项目发布，国内网络不需要访问国外站点。
const VENDOR_URL = new URL('../../../assets/vendor/mediapipe', import.meta.url).href;

export function renderTryOnPage({ frame, frames }) {
  return `
    <section class="page-section tryon-page">
      <h1>试戴</h1>
      <div class="segmented" role="group" aria-label="试戴方式"><button type="button" data-action="open-tryon" data-sku-id="${frame.skuId}" aria-pressed="true">直接试戴</button><button type="button" data-action="open-calibrated" data-sku-id="${frame.skuId}" aria-pressed="false">按尺寸试戴</button></div>
      <div class="tryon-stage">
        <video class="tryon-video" playsinline muted></video>
        <canvas class="tryon-canvas"></canvas>
        <div class="tryon-status" role="status" data-tryon-status>正在准备摄像头…</div>
      </div>
      <div class="tryon-current"><strong data-current-frame>${frame.name}</strong><span data-current-width>总宽 ${frame.frameWidth} mm</span></div>
      <div class="tryon-picker" role="group" aria-label="选择镜框">${frames.map((item) => `<button class="tryon-chip ${item.skuId === frame.skuId ? 'is-active' : ''}" type="button" aria-pressed="${item.skuId === frame.skuId}" data-tryon-sku="${item.skuId}"><span class="frame-plate"><img src="${item.imageUrl}" alt="" /></span><span>${item.name}</span></button>`).join('')}</div>
      <label class="range-field"><span>镜框大小</span><input data-scale type="range" min="0.75" max="1.3" step="0.01" value="${frame.tryOnAsset?.scale ?? 1}" /></label>
      <p class="page-note">这里看的是外观效果，大小是估计的。想看真实比例，请用“按尺寸试戴”。画面只在你的手机上处理，不会上传。</p>
    </section>
  `;
}

// 只横向滚动选择条，不影响页面位置。
export function revealActiveChip(picker) {
  const chip = picker.querySelector('.is-active');
  if (chip) picker.scrollLeft = chip.offsetLeft - (picker.clientWidth - chip.offsetWidth) / 2;
}

export async function loadFaceLandmarker() {
  const vision = await import(`${VENDOR_URL}/vision_bundle.mjs`);
  const fileset = await vision.FilesetResolver.forVisionTasks(`${VENDOR_URL}/wasm`);
  return vision.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `${VENDOR_URL}/face_landmarker.task`, delegate: 'GPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: false,
  });
}

export function drawFrame(ctx, image, transform) {
  if (!image.complete || !image.naturalWidth || !transform.width) return;
  const { height } = getFrameDimensions(image.naturalWidth, image.naturalHeight, transform.width);
  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.rotate(transform.rotation);
  ctx.drawImage(image, -transform.width / 2, -height / 2, transform.width, height);
  ctx.restore();
}

export function mountTryOnPage(container, { frame, frames, onSelectFrame } = {}) {
  const video = container.querySelector('.tryon-video');
  const canvas = container.querySelector('.tryon-canvas');
  const status = container.querySelector('[data-tryon-status]');
  const scaleInput = container.querySelector('[data-scale]');
  const currentFrameLabel = container.querySelector('[data-current-frame]');
  const currentWidthLabel = container.querySelector('[data-current-width]');
  const context = canvas.getContext('2d');
  let activeFrame = frame;
  let stream;
  let disposed = false;
  let tracker;
  let animationId;
  let manualScale = Number(scaleInput.value) || 1;
  const imageCache = new Map();

  const setStatus = (message, tone = '') => {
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

  const drawFrameForResult = (landmarks) => {
    const left = landmarks[33];
    const right = landmarks[263];
    const nose = landmarks[1];
    if (!left || !right) return;
    const anchor = deriveFaceAnchor(
      { x: left.x * canvas.width, y: left.y * canvas.height },
      { x: right.x * canvas.width, y: right.y * canvas.height },
      nose ? { x: nose.x * canvas.width, y: nose.y * canvas.height } : null,
    );
    const asset = { ...(activeFrame.tryOnAsset ?? {}), scale: (activeFrame.tryOnAsset?.scale ?? 1) * manualScale };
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
    if (tracker) {
      const result = tracker.detectForVideo(video, performance.now());
      const landmarks = result.faceLandmarks?.[0];
      if (landmarks) {
        setStatus('试戴中，左右转头看看', 'ready');
        drawFrameForResult(landmarks);
      } else {
        setStatus('请正对摄像头，保持脸部在画面中', 'waiting');
      }
    }
    animationId = requestAnimationFrame(renderLoop);
  };

  const start = async () => {
    if (!window.isSecureContext) {
      setStatus('微信内试戴需要 HTTPS，请使用 HTTPS 地址打开', 'error');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('当前浏览器不支持摄像头，请换手机浏览器打开', 'error');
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
      setStatus(stream ? '试戴组件没有加载成功，请检查网络，再点一次“试戴”' : '没有打开摄像头。允许使用后，再点一次“试戴”', 'error');
    }
  };

  scaleInput.addEventListener('input', () => { manualScale = Number(scaleInput.value); });
  container.querySelectorAll('[data-tryon-sku]').forEach((button) => {
    button.addEventListener('click', () => {
      const next = frames.find((item) => item.skuId === button.dataset.tryonSku);
      if (!next) return;
      activeFrame = next;
      currentFrameLabel.textContent = next.name;
      currentWidthLabel.textContent = `总宽 ${next.frameWidth} mm`;
      container.querySelectorAll('[data-tryon-sku]').forEach((chip) => {
        chip.classList.toggle('is-active', chip === button);
        chip.setAttribute('aria-pressed', String(chip === button));
      });
      if (onSelectFrame) onSelectFrame(next.skuId);
    });
  });
  revealActiveChip(container.querySelector('.tryon-picker'));
  start();

  return () => {
    disposed = true;
    cancelAnimationFrame(animationId);
    stream?.getTracks().forEach((track) => track.stop());
    tracker?.close?.();
  };
}
