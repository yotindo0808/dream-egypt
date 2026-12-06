// 前置相機：啟動、拍照、錯誤處理。拍下的照片一律以「非鏡像」（他人眼中的樣子）保存，
// 預覽畫面則做鏡像，符合一般自拍習慣。

export function cameraSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext;
}

export async function startCamera(video) {
  if (!cameraSupported()) throw Object.assign(new Error('unsupported'), { code: 'unsupported' });
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } }
    });
  } catch (e) {
    const map = {
      NotAllowedError: 'denied', SecurityError: 'denied',
      NotFoundError: 'nocamera', OverconstrainedError: 'nocamera',
      NotReadableError: 'busy', AbortError: 'busy'
    };
    throw Object.assign(new Error(e.name), { code: map[e.name] || 'unknown' });
  }
  video.setAttribute('playsinline', '');   // iPhone Safari 必要，否則會跳全螢幕
  video.muted = true;
  video.srcObject = stream;
  await video.play().catch(() => {});
  await new Promise(r => video.videoWidth ? r() : video.addEventListener('loadedmetadata', r, { once: true }));
  return stream;
}

export function stopCamera(video) {
  const s = video && video.srcObject;
  if (s) s.getTracks().forEach(t => t.stop());
  if (video) video.srcObject = null;
}

// 拍照並計算「頭部定位框」在照片中的位置，供手動模式預設裁切範圍使用
export function capture(video, guideEl) {
  const vw = video.videoWidth, vh = video.videoHeight;
  const c = document.createElement('canvas');
  c.width = vw; c.height = vh;
  c.getContext('2d').drawImage(video, 0, 0, vw, vh);

  // 預覽用 object-fit: cover + 鏡像；把定位框從畫面座標換算回影像座標
  const vr = video.getBoundingClientRect();
  const gr = guideEl.getBoundingClientRect();
  const k = Math.max(vr.width / vw, vr.height / vh);
  const ox = (vr.width - vw * k) / 2, oy = (vr.height - vh * k) / 2;
  const gx = (gr.left - vr.left - ox) / k, gy = (gr.top - vr.top - oy) / k;
  const gw = gr.width / k, gh = gr.height / k;
  // 鏡像：畫面左邊 = 影像右邊
  const guide = { cx: vw - (gx + gw / 2), cy: gy + gh / 2, w: gw, h: gh };
  return { canvas: c, guide };
}

// 讀取上傳照片。現代瀏覽器（iOS 13.4+、Chrome 81+）載入 <img> 時會自動依 EXIF 轉正。
export async function loadFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return downscale(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 長邊縮到 1600 以內，避免手機記憶體不足
export function downscale(src, w, h, max = 1600) {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}
