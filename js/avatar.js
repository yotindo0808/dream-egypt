// 新人物系統（混合式）的站姿分件合成。規格見 AVATAR_SPEC.md 第四、五、七、九節。
// 圖層由下往上：雙腿 → 鞋 → 下身 → 脖子 → 團服 → Logo → 手臂 → 袖子 → 真人頭像。
// 身高以 y = 1120 分段拉伸：長度變化上段分 30%、下段分 70%；橫向只跟著變化平方根。

import { AVATAR } from './avatar-config.js';
import { CONFIG } from './config.js';
import { loadImage } from './compose.js';

const A = AVATAR.anchors;
const FIG_H = A.footY - (A.chinY - A.headHeight);      // 170 公分人物頭頂到腳底：1800
const BODY_H = A.footY - A.chinY;                      // 下巴到腳底：1440
const UPPER_H = A.splitY - A.chinY;                    // 600
const LOWER_H = A.footY - A.splitY;                    // 840
const SKIN_FALLBACK = [224, 180, 150];

// 補齊預設值，並把舊資料（gender、outfit）轉成新格式
export function normalizeAvatar(a = {}, legacy = {}) {
  const d = AVATAR.defaults;
  const body = a.body && AVATAR.bodies[a.body] ? a.body
    : legacy.gender === 'male' ? 'm-std' : legacy.gender === 'female' ? 'f-std' : d.body;
  const bottom = AVATAR.bottoms[a.bottom] ? a.bottom
    : AVATAR.bottoms[AVATAR.legacyOutfit[legacy.outfit]] ? AVATAR.legacyOutfit[legacy.outfit] : d.bottom;
  return {
    body,
    heightCm: clamp(Number(a.heightCm || legacy.heightCm) || d.heightCm, AVATAR.height.min, AVATAR.height.max),
    skin: a.skin && a.skin.mode === 'manual' && Array.isArray(a.skin.rgb) ? a.skin : { mode: 'auto', rgb: null },
    bottom,
    shoes: AVATAR.shoes[a.shoes] ? a.shoes : d.shoes,
    pose: AVATAR.poses[a.pose] ? a.pose : d.pose,
    acc: { ...(a.acc || {}) },
    headAdj: { dx: 0, dy: 0, scale: 1, rot: 0, ...(a.headAdj || legacy.headAdj || {}) }
  };
}

// 身高 → 上段、下段垂直比例與橫向比例（AVATAR_SPEC 第五節的表格由此算出）
export function heightScales(heightCm) {
  const h = clamp(heightCm, AVATAR.height.min, AVATAR.height.max);
  const headShare = A.headHeight / FIG_H;                            // 0.2
  const body = (h / AVATAR.height.ref - headShare) / (1 - headShare); // 身體長度比例
  const delta = (body - 1) * BODY_H;
  const share = AVATAR.height.upperShare;
  return {
    sU: (UPPER_H + delta * share) / UPPER_H,
    sL: (LOWER_H + delta * (1 - share)) / LOWER_H,
    sx: Math.sqrt(body),
    body
  };
}

// 從頭像臉部取樣膚色（臉頰到鼻子一帶，取各色版中位數）
export function sampleSkin(head) {
  if (!head) return SKIN_FALLBACK;
  const h = CONFIG.head;
  const c = document.createElement('canvas');
  c.width = head.width; c.height = head.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(head, 0, 0);
  const fw = h.faceWidth;
  const rx = Math.round(h.chin.x - fw * 0.18), ry = Math.round(h.chin.y - fw * 0.6);
  const d = x.getImageData(rx, ry, Math.round(fw * 0.36), Math.round(fw * 0.4)).data;
  const ch = [[], [], []];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) { ch[0].push(d[i]); ch[1].push(d[i + 1]); ch[2].push(d[i + 2]); }
  if (ch[0].length < 50) return SKIN_FALLBACK;
  return ch.map(v => v.sort((a, b) => a - b)[v.length >> 1]);
}

// 灰階膚色圖層上色：50% 灰＝膚色本身，較暗處依比例加深
const tintCache = new Map();
function tintGray(img, rgb) {
  const key = img.src + '|' + rgb.join(',');
  if (tintCache.has(key)) return tintCache.get(key);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const g = d[i] / 128;
    d[i] = Math.min(255, rgb[0] * g); d[i + 1] = Math.min(255, rgb[1] * g); d[i + 2] = Math.min(255, rgb[2] * g);
  }
  x.putImageData(im, 0, 0);
  tintCache.set(key, c);
  return c;
}

const file = name => AVATAR.dir + name;

// 依角色設定列出要疊的圖層（由下往上）
export function layerList(av) {
  const b = av.body, p = av.pose;
  const tpl = AVATAR.bodies[b].template;
  // 完整身體模板（打樣或特殊姿勢）：整張身體一層，再貼 Logo 與頭像
  if (tpl) return [{ id: 'template', src: tpl }, { id: 'logo' }, { id: 'head' }];
  return [
    { id: 'legs', src: file(`av_legs_${b}_stand_v1.png`), skin: true },
    { id: 'shoes', src: file(`av_shoes_all_${av.shoes}_v1.png`) },
    { id: 'bottom', src: file(`av_bottom_${b}_${av.bottom}_v1.png`) },
    { id: 'neck', src: file(`av_neck_${b}_v1.png`), skin: true },
    { id: 'torso', src: file(`av_torso_${b}_tee_v1.png`) },
    { id: 'logo' },
    { id: 'arms', src: file(`av_arms_${b}_${p}_v1.png`), skin: true },
    { id: 'sleeves', src: file(`av_sleeves_${b}_${p}_v1.png`) },
    { id: 'head' }
  ];
}

/**
 * 合成一個角色，回傳透明背景的「角色快取圖」。
 * k：輸出比例，1 代表 170 公分人物高 1800 px。
 * 回傳 { canvas, foot: {x, y}, width, top }：foot 是腳底中心在快取圖上的位置，貼到場景時對齊這一點。
 */
export async function renderAvatar(avIn, head, k = 0.5) {
  const av = normalizeAvatar(avIn);
  const s = heightScales(av.heightCm);
  const H = CONFIG.head;
  const headK = (A.faceWidth * H.sizeBoost * av.headAdj.scale / H.faceWidth) * k;
  const lowerPx = LOWER_H * s.sL * k, upperPx = UPPER_H * s.sU * k;
  const headTop = upperPx + lowerPx + H.chin.y * headK - av.headAdj.dy * A.headHeight * k;
  const armsTop = upperPx + lowerPx + (A.chinY - 0) * s.sU * k;          // 舉手時手臂可能高過下巴
  const pad = Math.ceil(12 * k + 4);
  const top = Math.max(headTop, armsTop);
  const w = Math.ceil(Math.max(AVATAR.canvas.w * s.sx, H.canvas.w * headK / k) * k) + pad * 2;
  const h = Math.ceil(top) + pad * 2;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';

  const cx = w / 2, footY = h - pad;
  const splitY = footY - lowerPx;
  const mapY = y => (y >= A.splitY ? footY - (A.footY - y) * s.sL * k : splitY - (A.splitY - y) * s.sU * k);
  const mapX = x => cx + (x - A.centerX) * s.sx * k;
  const rgb = av.skin.mode === 'manual' ? av.skin.rgb : sampleSkin(head);

  const layers = layerList(av);
  const imgs = await Promise.all(layers.map(L => L.src ? loadImage(L.src).catch(() => null) : null));
  const logoImg = await loadImage(file(AVATAR.logo)).catch(() => null);
  const cw = AVATAR.canvas.w, chH = AVATAR.canvas.h;

  layers.forEach((L, i) => {
    if (L.id === 'logo') {
      const g = AVATAR.bodies[av.body].logo;
      if (!logoImg || !g) return;
      const lw = g.w * s.sx * k, lh = lw * logoImg.height / logoImg.width;
      ctx.drawImage(logoImg, mapX(g.x) - lw / 2, mapY(g.y) - lh / 2, lw, lh);   // 等比縮放，不跟著垂直拉伸
      return;
    }
    if (L.id === 'head') {
      if (!head) return;
      ctx.save();
      ctx.translate(cx + av.headAdj.dx * A.headHeight * k, mapY(A.chinY) + av.headAdj.dy * A.headHeight * k);
      ctx.rotate(av.headAdj.rot || 0);
      ctx.scale(headK, headK);
      ctx.drawImage(head, -H.chin.x, -H.chin.y);
      ctx.restore();
      return;
    }
    let img = imgs[i];
    if (!img) return;
    if (L.skin) img = tintGray(img, rgb);
    const x0 = mapX(0), dw = cw * s.sx * k;
    ctx.drawImage(img, 0, 0, cw, A.splitY, x0, mapY(0), dw, A.splitY * s.sU * k);
    ctx.drawImage(img, 0, A.splitY, cw, chH - A.splitY, x0, splitY, dw, (chH - A.splitY) * s.sL * k);
  });

  return { canvas: c, foot: { x: cx, y: footY }, width: AVATAR.canvas.w * s.sx * k * 0.45, avatar: av };
}

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
