// 瀏覽器端頭部分割：MediaPipe Image Segmenter + selfie_multiclass_256x256 模型。
// 類別：0 背景、1 頭髮、2 身體皮膚、3 臉部皮膚、4 衣物、5 其他（配件）。
// 保留「頭髮 + 臉 + 配件 + 一小段脖子」，所以髮型會完整留下。全部在手機本機運算，不上傳。

import { CONFIG } from './config.js';

const BASE = new URL('../vendor/', import.meta.url).href;
const MODEL_URL = BASE + 'models/selfie_multiclass_256x256.tflite';
let segmenterPromise = null;

// 載入狀態，供畫面顯示下載進度與失敗原因
export const segStatus = { state: 'idle', loaded: 0, total: 16371837, error: '', onprogress: null };

// 自己下載模型，才能顯示進度（約 16 MB）；執行檔另約 15 MB 由 MediaPipe 載入
async function fetchModel() {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error('模型下載失敗 HTTP ' + res.status);
  const total = +res.headers.get('content-length') || segStatus.total;
  segStatus.total = total;
  if (!res.body || !res.body.getReader) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader(), chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    segStatus.loaded = got;
    segStatus.onprogress && segStatus.onprogress(got, total);
  }
  const buf = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { buf.set(c, o); o += c.length; }
  return buf;
}

// 一律使用 CPU 運算：iPhone Safari 的 GPU（WebGL）模式在部分機型會卡住或回傳空結果，
// 256x256 的小模型用 CPU 跑一張照片也只要零點幾秒。
export function preloadSegmenter() {
  if (!segmenterPromise) {
    segStatus.state = 'loading'; segStatus.error = '';
    segmenterPromise = (async () => {
      const [{ FilesetResolver, ImageSegmenter }, model] = await Promise.all([
        import('../vendor/mediapipe/vision_bundle.mjs'),
        fetchModel()
      ]);
      const fileset = await FilesetResolver.forVisionTasks(BASE + 'mediapipe/wasm');
      const seg = await ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true
      });
      segStatus.state = 'ready';
      return seg;
    })();
    segmenterPromise.catch(e => {
      segStatus.state = 'error'; segStatus.error = String(e && e.message || e).slice(0, 120);
      segmenterPromise = null;
    });
  }
  return segmenterPromise;
}

// 回傳 { mask: canvas(與原圖同尺寸，alpha=頭部), face: {...} }；找不到臉回傳 null；其他錯誤會丟出例外
export async function segmentHead(srcCanvas, timeoutMs = 120000) {
  const seg = await Promise.race([
    preloadSegmenter(),
    new Promise((_, rej) => setTimeout(() => rej(new Error('去背模型載入逾時')), timeoutMs))
  ]);
  // 縮小到長邊 640 做分割，速度快很多，結果再放大回原尺寸
  const W = srcCanvas.width, H = srcCanvas.height;
  const k = Math.min(1, 640 / Math.max(W, H));
  const w = Math.round(W * k), h = Math.round(H * k);
  const small = document.createElement('canvas');
  small.width = w; small.height = h;
  small.getContext('2d').drawImage(srcCanvas, 0, 0, w, h);

  const res = seg.segment(small);
  const masks = res.confidenceMasks;
  if (!masks || masks.length < 6) { res.close && res.close(); throw new Error('模型沒有回傳結果（' + (masks ? masks.length : 0) + '）'); }
  const mw = masks[0].width, mh = masks[0].height;
  const hair = masks[1].getAsFloat32Array();
  const skin = masks[2].getAsFloat32Array();
  const face = masks[3].getAsFloat32Array();
  const other = masks[5].getAsFloat32Array();

  // 臉部範圍：用臉部皮膚像素的分布估算中心、歪頭角度、臉寬與下巴位置
  // 只取面積最大的一塊臉（畫面裡有其他人時，不會被別人的臉干擾）
  const fm = largestBlob(face, mw, mh);
  for (let i = 0; i < mw * mh; i++) if (!fm[i]) face[i] = Math.min(face[i], 0.3);
  let n = 0, sx0 = 0, sy0 = 0;
  for (let i = 0; i < mw * mh; i++) if (fm[i]) { n++; sx0 += i % mw; sy0 += (i / mw) | 0; }
  if (n < mw * mh * 0.004) { res.close && res.close(); return null; }   // 找不到臉（例如太暗、側臉、臉太小）
  const cx = sx0 / n, cy = sy0 / n;
  let m20 = 0, m02 = 0, m11 = 0;
  for (let i = 0; i < mw * mh; i++) if (fm[i]) {
    const dx = (i % mw) - cx, dy = ((i / mw) | 0) - cy;
    m20 += dx * dx; m02 += dy * dy; m11 += dx * dy;
  }
  // 主軸方向（臉的上下方向），roll = 偏離垂直的角度，限制在 ±45 度
  let roll = 0.5 * Math.atan2(2 * m11, m20 - m02) - Math.PI / 2;
  while (roll < -Math.PI / 2) roll += Math.PI;
  while (roll > Math.PI / 2) roll -= Math.PI;
  roll = Math.max(-0.8, Math.min(0.8, roll));
  const ux = -Math.sin(roll), uy = Math.cos(roll);      // 往下巴的方向
  const vx = Math.cos(roll), vy = Math.sin(roll);       // 臉寬方向
  let pMax = -1e9, pMin = 1e9, qMax = -1e9, qMin = 1e9;
  for (let i = 0; i < mw * mh; i++) if (fm[i]) {
    const dx = (i % mw) - cx, dy = ((i / mw) | 0) - cy;
    const p = dx * ux + dy * uy, q = dx * vx + dy * vy;
    if (p > pMax) pMax = p; if (p < pMin) pMin = p;
    if (q > qMax) qMax = q; if (q < qMin) qMin = q;
  }
  const fw = qMax - qMin, fh = pMax - pMin;
  const qc = (qMax + qMin) / 2;
  const chin = { x: cx + ux * pMax + vx * qc, y: cy + uy * pMax + vy * qc };

  // 合成頭部 alpha（在臉部座標系判斷）：臉與配件到下巴為止；頭髮可以垂到肩膀並漸淡；脖子保留一小段
  const hairEnd = pMax + fh * 0.9, neckEnd = pMax + fh * CONFIG.head.neckStub;
  const out = new ImageData(mw, mh);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const i = y * mw + x, dx = x - cx, dy = y - cy;
    const p = dx * ux + dy * uy, q = dx * vx + dy * vy - qc;
    if (Math.abs(q) > fw * 1.25) continue;
    let a = 0;
    if (p <= pMax + fh * 0.04) a = hair[i] + face[i] + other[i] * 0.8;
    else {
      if (p < hairEnd) a += hair[i] * Math.min(1, (hairEnd - p) / (fh * 0.35));
      if (p < neckEnd && Math.abs(q) < fw * 0.36) a += skin[i] * Math.min(1, (neckEnd - p) / (fh * 0.12));
    }
    a = Math.min(1, Math.max(0, (a - 0.12) * 1.35));
    out.data[i * 4 + 3] = Math.round(a * 255);
  }
  res.close && res.close();
  keepConnected(out, fm, mw, mh);

  const mc = document.createElement('canvas');
  mc.width = mw; mc.height = mh;
  mc.getContext('2d').putImageData(out, 0, 0);
  const full = document.createElement('canvas');
  full.width = W; full.height = H;
  const fx = full.getContext('2d');
  fx.imageSmoothingQuality = 'high';
  fx.drawImage(mc, 0, 0, W, H);

  const sx = W / mw, sy = H / mh;
  return { mask: full, face: { cx: chin.x * sx, chinY: chin.y * sy, w: fw * sx, roll } };
}

// 只保留和臉部相連的區域，去掉旁邊其他人的頭髮或背景雜訊
function keepConnected(img, face, w, h) {
  const a = img.data, seen = new Uint8Array(w * h), q = new Int32Array(w * h);
  let qn = 0;
  for (let i = 0; i < w * h; i++) if (face[i]) { seen[i] = 1; q[qn++] = i; }
  for (let qi = 0; qi < qn; qi++) {
    const i = q[qi], x = i % w, y = (i / w) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of nb) if (j >= 0 && !seen[j] && a[j * 4 + 3] > 60) { seen[j] = 1; q[qn++] = j; }
  }
  // 連通區域外圍留 2 像素讓邊緣柔和
  for (let i = 0; i < w * h; i++) if (!seen[i]) {
    const x = i % w, y = (i / w) | 0;
    let near = false;
    for (let d = 1; d <= 2 && !near; d++) near = (x >= d && seen[i - d]) || (x < w - d && seen[i + d]) || (y >= d && seen[i - d * w]) || (y < h - d && seen[i + d * w]);
    if (!near) a[i * 4 + 3] = 0;
  }
}

function largestBlob(prob, w, h) {
  const lab = new Int32Array(w * h), q = new Int32Array(w * h);
  let best = 0, bestSize = 0, id = 0;
  for (let s = 0; s < w * h; s++) {
    if (lab[s] || prob[s] <= 0.5) continue;
    id++; let qn = 0; q[qn++] = s; lab[s] = id;
    for (let qi = 0; qi < qn; qi++) {
      const i = q[qi], x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < w * h && !lab[j] && prob[j] > 0.5) { lab[j] = id; q[qn++] = j; }
      }
    }
    if (qn > bestSize) { bestSize = qn; best = id; }
  }
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = lab[i] === best ? 1 : 0;
  return m;
}
