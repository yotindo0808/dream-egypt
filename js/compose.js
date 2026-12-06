// 圖層合成：背景 → 地面陰影 → 下半身 → 上半身（團服）→ 真人頭部 → 前景遮擋 → 紀念文字／印記
// 每一層都來自 config.js 的路徑，可個別替換。

import { CONFIG } from './config.js';

const A = CONFIG.body.anchors;
const FIG_TEMPLATE_H = A.foot.y - (A.chin.y - A.headHeight);   // 模板人物總高（頭頂到鞋底）
const BODY_TEMPLATE_H = A.foot.y - A.chin.y;                  // 下巴到鞋底

const cache = new Map();
export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (!cache.has(src)) {
    cache.set(src, new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => { cache.delete(src); rej(new Error('素材載入失敗：' + src)); };
      i.src = src;
    }));
  }
  return cache.get(src);
}

export function preloadBody(gender) {
  const t = CONFIG.body.templates[gender];
  return Promise.all([...Object.values(t.upper), ...Object.values(t.lower)].map(loadImage));
}

// 依身高計算人物各部位在畫面上的位置。refPx = 170 公分人物的總高（畫面像素）
// 頭部大小固定（成年人頭部尺寸差異不大），身高只影響身體長度，所以高的人頭身比較大。
export function layoutFigure({ heightCm, adj }, refPx, foot) {
  const ref = CONFIG.body.refHeightCm;
  const headPx = refPx * A.headHeight / FIG_TEMPLATE_H;
  const total = refPx * heightCm / ref;
  const s0 = (refPx - headPx) / BODY_TEMPLATE_H;
  const sy = (total - headPx) / BODY_TEMPLATE_H;
  const sx = s0 * Math.sqrt(sy / s0);          // 橫向只跟著變一點點，避免高的人變瘦長竹竿
  const chin = { x: foot.x, y: foot.y - BODY_TEMPLATE_H * sy };
  const faceW = A.faceWidth * (refPx / FIG_TEMPLATE_H) * CONFIG.head.sizeBoost * adj.scale;
  const headK = faceW / CONFIG.head.faceWidth;
  return {
    sx, sy, foot, headPx,
    headRatio: total / (headPx * CONFIG.head.sizeBoost * adj.scale),   // 頭身比
    head: { x: chin.x + adj.dx * headPx, y: chin.y + adj.dy * headPx, k: headK, r: adj.rot },
    top: chin.y + adj.dy * headPx - headPx * CONFIG.head.sizeBoost * adj.scale
  };
}

export async function drawFigure(ctx, fig, L, opt = {}) {
  const t = CONFIG.body.templates[fig.gender];
  const [lower, upper] = await Promise.all([loadImage(t.lower[fig.lower]), loadImage(t.upper[fig.pose])]);
  if (opt.shadow) drawShadow(ctx, L, opt.shadow);
  for (const img of [lower, upper]) {
    ctx.save();
    ctx.translate(L.foot.x, L.foot.y);
    if (fig.mirror) ctx.scale(-1, 1);
    ctx.scale(L.sx, L.sy);
    ctx.drawImage(img, -A.foot.x, -A.foot.y);
    ctx.restore();
  }
  if (fig.head) {
    const h = CONFIG.head;
    ctx.save();
    ctx.translate(L.head.x, L.head.y);
    ctx.rotate(L.head.r);
    ctx.scale(L.head.k, L.head.k);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fig.head, -h.chin.x, -h.chin.y);
    ctx.restore();
  }
}

function drawShadow(ctx, L, s) {
  const w = A.shadowWidth * L.sx, h = w * s.squash;
  ctx.save();
  ctx.translate(L.foot.x + s.offsetX, L.foot.y - h * 0.15);
  ctx.scale(1, h / w);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
  g.addColorStop(0, `rgba(60,38,15,${s.opacity})`);
  g.addColorStop(0.55, `rgba(60,38,15,${s.opacity * 0.6})`);
  g.addColorStop(1, 'rgba(60,38,15,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, w, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 完整旅遊紀念照
export async function renderScene(sceneId, fig, passenger) {
  const S = CONFIG.scenes[sceneId];
  const c = document.createElement('canvas');
  c.width = S.canvas.w; c.height = S.canvas.h;
  const ctx = c.getContext('2d');
  const [bg, fg] = await Promise.all([loadImage(S.layers.background), loadImage(S.layers.foreground)]);
  ctx.drawImage(bg, 0, 0, c.width, c.height);
  const L = layoutFigure(fig, S.person.refHeightPx, { x: fig.footX, y: S.person.footY });
  const graded = { ...fig, head: fig.head && S.grade ? gradeHead(fig.head, S.grade) : fig.head };
  await drawFigure(ctx, graded, L, { shadow: S.shadow });
  if (fg) ctx.drawImage(fg, 0, 0, c.width, c.height);
  drawCaption(ctx, S, passenger, fig);
  if (S.grade && S.grade.grain) addGrain(ctx, c.width, c.height, S.grade.grain);
  return c;
}

// 讓室內自拍的頭部接近場景光線：把亮度往目標值拉一半，再加上場景色溫
function gradeHead(head, g) {
  const c = document.createElement('canvas');
  c.width = head.width; c.height = head.height;
  const x = c.getContext('2d');
  x.drawImage(head, 0, 0);
  const img = x.getImageData(0, 0, c.width, c.height), d = img.data;
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 200) { sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; }
  const mean = n ? sum / n / 255 : g.luma;
  const k = Math.min(1.35, Math.max(0.75, 1 + (g.luma / mean - 1) * 0.5));
  const [wr, wg, wb] = g.tint;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    d[i] = Math.min(255, d[i] * k * wr); d[i + 1] = Math.min(255, d[i + 1] * k * wg); d[i + 2] = Math.min(255, d[i + 2] * k * wb);
  }
  x.putImageData(img, 0, 0);
  return c;
}

// 整張照片加一層細微顆粒，讓插畫、照片與自拍質感比較一致
function addGrain(ctx, w, h, amount) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = (Math.random() - 0.5) * amount;
    d[i] += r; d[i + 1] += r; d[i + 2] += r;
  }
  ctx.putImageData(img, 0, 0);
}

const FONT = '"Barlow Condensed", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

function drawCaption(ctx, S, p, fig) {
  const W = S.canvas.w, Hh = S.canvas.h;
  // 左下：紀念照標籤
  ctx.save();
  ctx.fillStyle = 'rgba(24,40,34,.86)';
  const bx = W - 608;
  roundRect(ctx, bx, Hh - 196, 560, 148, 18); ctx.fill();
  ctx.fillStyle = '#f4ead7';
  ctx.font = `600 64px ${FONT}`; ctx.textBaseline = 'alphabetic';
  ctx.fillText(S.caption.line1, bx + 32, Hh - 126);
  ctx.fillStyle = '#d8b35a';
  ctx.font = `600 38px ${FONT}`;
  ctx.fillText(`${S.caption.line2} · ${fig.enName}`, bx + 32, Hh - 74);
  ctx.restore();
  // 右上：入境章
  ctx.save();
  ctx.translate(210, 230); ctx.rotate(-0.22);
  ctx.strokeStyle = 'rgba(125,31,44,.85)'; ctx.fillStyle = 'rgba(125,31,44,.85)';
  ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, 130, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 112, 0, Math.PI * 2); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `700 40px ${FONT}`; ctx.fillText('ARRIVED', 0, -28);
  ctx.font = `700 64px ${FONT}`; ctx.fillText('CAI', 0, 34);
  ctx.font = `600 28px ${FONT}`; ctx.fillText(CONFIG.flight.no + ' · 2027', 0, 76);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// 團服合規檢查用的預覽：身高尺背景 + 人物
export async function renderPreview(canvas, fig) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, Hh = canvas.height;
  const footY = Hh - 40;
  const refPx = (Hh - 110) * 170 / 205;          // 讓 205 公分剛好在畫面頂端附近
  const pxPerCm = refPx / 170;
  ctx.clearRect(0, 0, W, Hh);
  ctx.fillStyle = '#efe6d4'; ctx.fillRect(0, 0, W, Hh);
  ctx.font = `600 22px ${FONT}`; ctx.textAlign = 'left';
  for (let cm = 100; cm <= 200; cm += 10) {
    const y = footY - cm * pxPerCm;
    ctx.fillStyle = cm % 50 === 0 ? 'rgba(31,58,48,.5)' : 'rgba(31,58,48,.18)';
    ctx.fillRect(0, y, W, cm % 50 === 0 ? 3 : 2);
    ctx.fillStyle = 'rgba(31,58,48,.75)'; ctx.fillText(cm + ' cm', 12, y - 6);
  }
  const L = layoutFigure(fig, refPx, { x: W / 2, y: footY });
  await drawFigure(ctx, fig, L, { shadow: { opacity: 0.25, offsetX: 0, squash: 0.14 } });
  return L;
}
