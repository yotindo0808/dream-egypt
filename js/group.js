// 團體合照：排位與合成（V3_PLAN 第十二節、AVATAR_SPEC 第五節）。
// 所有人共用同一個比例尺 k，身高差如實呈現；後排整體縮小 10%、往後退。

import { renderAvatar } from './avatar.js';

const ROW_SCALE = 0.9;      // 每往後一排縮小的比例
const SPACING = 300;        // 預設左右間距（素材像素，k = 1）；身體較寬的素材可用 scene.spacing 調整

// 1–4 人一排、5–9 人兩排、10 人以上每排最多 5–6 人
export function rowCount(n) {
  if (n <= 4) return 1;
  if (n <= 9) return 2;
  return Math.ceil(n / 5.5);
}

/**
 * 排位：較矮的人在前排；同一排最高的人站中間，往兩側依序變矮。
 * people：[{ id, heightCm, ... }]，回傳 [[前排], [第二排], ...]，每排已依左右順序排好。
 */
export function arrangeRows(people) {
  const sorted = [...people].sort((a, b) => a.heightCm - b.heightCm);
  const rows = rowCount(people.length);
  const out = [];
  let i = 0;
  for (let r = 0; r < rows; r++) {
    const n = Math.ceil((sorted.length - i) / (rows - r));
    const row = sorted.slice(i, i + n);
    i += n;
    // 最高的在中間：由矮到高輪流放左右兩側
    const arranged = [];
    row.forEach((p, j) => (j % 2 ? arranged.push(p) : arranged.unshift(p)));
    out.push(arranged);
  }
  return out;
}

/**
 * 算出每個人在場景上的腳底位置與比例。
 * scene：{ w, h, groundY（前排腳底）, refPx（170 公分人物在前排的高度）, rowGap（每排後退的像素）, margin }
 */
export function layoutGroup(people, scene) {
  const rows = arrangeRows(people);
  const widest = Math.max(...rows.map(r => r.length));
  const usable = scene.w - scene.margin * 2;
  const kByHeight = scene.refPx / 1800;
  const spacing = scene.spacing || SPACING;
  const kByWidth = usable / (widest * spacing);
  const k = Math.min(kByHeight, kByWidth);
  const spots = [];
  rows.forEach((row, r) => {
    const rk = k * Math.pow(ROW_SCALE, r);
    const gap = spacing * rk;
    const y = scene.groundY - r * scene.rowGap;
    const x0 = scene.w / 2 - (gap * (row.length - 1)) / 2 + (r % 2 ? gap / 2 * (row.length < widest ? 0 : 1) : 0);
    row.forEach((p, j) => spots.push({ person: p, row: r, k: rk, x: x0 + j * gap, y }));
  });
  return { k, spots };
}

/**
 * 合成團體照：背景 → 各排人物（後排先畫）→ 前景。
 * people：[{ id, avatar, head(Canvas|Image|null) }]；bg、fg 為已載入的圖片（fg 可省略）。
 */
export async function renderGroup(people, scene, bg, fg = null) {
  const c = document.createElement('canvas');
  c.width = scene.w; c.height = scene.h;
  const ctx = c.getContext('2d');
  if (bg) ctx.drawImage(bg, 0, 0, scene.w, scene.h);
  const { spots } = layoutGroup(people.map(p => ({ ...p, heightCm: p.avatar.heightCm })), scene);
  const figs = await Promise.all(spots.map(s => renderAvatar(s.person.avatar, s.person.head, s.k)));
  // 後排先畫；同一排由兩側往中間畫，讓中間的人蓋在旁邊的人前面
  const order = spots.map((s, i) => i).sort((a, b) =>
    spots[b].row - spots[a].row || Math.abs(spots[b].x - scene.w / 2) - Math.abs(spots[a].x - scene.w / 2));
  for (const i of order) {
    const s = spots[i], f = figs[i];
    shadow(ctx, s.x, s.y, f.width);
    ctx.drawImage(f.canvas, s.x - f.foot.x, s.y - f.foot.y);
  }
  if (fg) ctx.drawImage(fg, 0, 0, scene.w, scene.h);
  return { canvas: c, spots };
}

function shadow(ctx, x, y, w) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.18);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
  g.addColorStop(0, 'rgba(60,38,15,.35)');
  g.addColorStop(1, 'rgba(60,38,15,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, w, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
