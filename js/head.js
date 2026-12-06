// 頭部編輯器：把旅客照片轉成標準化的透明頭部圖（800 x 1000，下巴對準固定點）。
// 兩種遮罩：auto（自動去背，保留頭髮）／oval（橢圓裁切，自動去背失敗時的備案）。
// 兩種模式共用同一組變形參數，使用者可拖曳、雙指縮放旋轉，也可用滑桿微調。

import { CONFIG } from './config.js';

const H = CONFIG.head;

export class HeadEditor {
  constructor(canvas) {
    this.cv = canvas;
    this.cv.width = H.canvas.w; this.cv.height = H.canvas.h;
    this.ctx = canvas.getContext('2d');
    this.src = null; this.mask = null; this.mode = 'oval';
    this.t = { x: 400, y: 500, s: 1, r: 0, flip: false };
    this.onchange = () => {};
    this._ovalMask = makeOvalMask();
    this._bindGestures();
  }

  // face：自動去背時的臉部資訊；guide：拍照定位框（手動模式的預設範圍）
  load(src, seg, guide) {
    this.src = src;
    this.mask = seg ? seg.mask : null;
    this.mode = seg ? 'auto' : 'oval';
    this.face = seg ? seg.face : null;
    this.guide = guide || { cx: src.width / 2, cy: src.height * 0.42, w: src.width * 0.42, h: src.width * 0.42 * 1.25 };
    this.t.flip = false;
    this.reset();
  }

  reset() {
    const { src } = this, t = this.t, fl = t.flip ? -1 : 1;
    t.r = 0;
    if (this.face) {   // 有臉部資訊時，兩種模式都用臉部定位
      // 下巴對準固定點，並自動把歪頭轉正
      const f = this.face;
      t.s = H.faceWidth / f.w;
      t.r = -fl * f.roll;
      const dx = fl * (f.cx - src.width / 2) * t.s, dy = (f.chinY - src.height / 2) * t.s;
      const c = Math.cos(t.r), sn = Math.sin(t.r);
      t.x = H.chin.x - (dx * c - dy * sn);
      t.y = H.chin.y - (dx * sn + dy * c);
    } else {
      const g = this.guide;
      t.s = (H.oval.rx * 2) / g.w;
      t.x = H.oval.cx - fl * (g.cx - src.width / 2) * t.s;
      t.y = H.oval.cy - (g.cy - src.height / 2) * t.s;
    }
    this.render();
  }

  setMode(m) {
    if (m === 'auto' && !this.mask) return false;
    this.mode = m; this.render(); return true;
  }

  flip() {
    // 以畫布中心線翻轉，位置保持對稱
    this.t.flip = !this.t.flip;
    this.t.x = H.canvas.w - this.t.x;
    this.t.r = -this.t.r;
    this.render();
  }

  // 以下巴定位點為支點縮放／旋轉（滑桿使用）
  setScale(s) {
    const k = s / this.t.s, P = H.chin;
    this.t.x = P.x + (this.t.x - P.x) * k; this.t.y = P.y + (this.t.y - P.y) * k; this.t.s = s;
    this.render();
  }
  setRotation(r) {
    const da = r - this.t.r, P = H.chin, ox = this.t.x - P.x, oy = this.t.y - P.y;
    this.t.x = P.x + ox * Math.cos(da) - oy * Math.sin(da);
    this.t.y = P.y + ox * Math.sin(da) + oy * Math.cos(da);
    this.t.r = r;
    this.render();
  }

  _apply(ctx) {
    const t = this.t;
    ctx.translate(t.x, t.y);
    ctx.rotate(t.r);
    ctx.scale(t.s * (t.flip ? -1 : 1), t.s);
    ctx.translate(-this.src.width / 2, -this.src.height / 2);
  }

  // 輸出標準化頭部圖
  exportHead() {
    const c = document.createElement('canvas');
    c.width = H.canvas.w; c.height = H.canvas.h;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.save(); this._apply(x); x.drawImage(this.src, 0, 0); x.restore();
    x.globalCompositeOperation = 'destination-in';
    if (this.mode === 'auto' && this.mask) {
      x.save(); this._apply(x); x.drawImage(this.mask, 0, 0); x.restore();
    } else {
      x.drawImage(this._ovalMask, 0, 0);
    }
    return c;
  }

  render() {
    if (!this.src) return;
    const x = this.ctx, W = H.canvas.w, Hh = H.canvas.h;
    x.clearRect(0, 0, W, Hh);
    // 淡淡的原圖，方便對位
    x.save(); x.globalAlpha = this.mode === 'oval' ? 0.35 : 0.18; this._apply(x); x.drawImage(this.src, 0, 0); x.restore();
    x.drawImage(this.exportHead(), 0, 0);
    // 參考線
    x.save();
    x.setLineDash([14, 10]); x.lineWidth = 4; x.strokeStyle = 'rgba(255,255,255,.9)';
    x.beginPath(); x.moveTo(120, H.chin.y); x.lineTo(680, H.chin.y); x.stroke();
    x.strokeStyle = 'rgba(214,170,74,.95)';
    if (this.mode === 'oval') {
      x.beginPath(); x.ellipse(H.oval.cx, H.oval.cy, H.oval.rx, H.oval.ry, 0, 0, Math.PI * 2); x.stroke();
    }
    x.setLineDash([]);
    const l = H.chin.x - H.faceWidth / 2, r = H.chin.x + H.faceWidth / 2;
    x.beginPath(); x.moveTo(l, H.chin.y - 330); x.lineTo(l, H.chin.y - 270); x.moveTo(r, H.chin.y - 330); x.lineTo(r, H.chin.y - 270); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.95)'; x.font = '600 30px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('下巴對齊此線', 400, H.chin.y + 46);
    x.fillText('◀ 臉頰寬度 ▶', 400, H.chin.y - 290);
    x.restore();
    this.onchange(this.t);
  }

  _bindGestures() {
    const pts = new Map();
    let start = null;
    const cv = this.cv;
    const toCanvas = e => {
      const r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * H.canvas.w / r.width, y: (e.clientY - r.top) * H.canvas.h / r.height };
    };
    const snap = () => {
      const p = [...pts.values()];
      start = { t: { ...this.t }, p };
      if (p.length === 2) {
        start.d = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
        start.a = Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
        start.c = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
      }
    };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, toCanvas(e)); snap(); });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !this.src) return;
      pts.set(e.pointerId, toCanvas(e));
      const p = [...pts.values()];
      if (p.length === 1 && start.p.length === 1) {
        this.t.x = start.t.x + p[0].x - start.p[0].x;
        this.t.y = start.t.y + p[0].y - start.p[0].y;
      } else if (p.length === 2 && start.d) {
        const d = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
        const a = Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
        const c = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
        // 以雙指中心為支點縮放、旋轉
        const k = clamp(start.t.s * d / start.d, 0.05, 20) / start.t.s, da = a - start.a;
        const ox = start.t.x - start.c.x, oy = start.t.y - start.c.y;
        this.t.s = start.t.s * k;
        this.t.r = start.t.r + da;
        this.t.x = c.x + k * (ox * Math.cos(da) - oy * Math.sin(da));
        this.t.y = c.y + k * (ox * Math.sin(da) + oy * Math.cos(da));
      }
      this.render();
    });
    const end = e => { pts.delete(e.pointerId); snap(); };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', e => { e.preventDefault(); this.setScale(clamp(this.t.s * (e.deltaY < 0 ? 1.04 : 0.96), 0.05, 20)); }, { passive: false });
  }
}

function makeOvalMask() {
  const c = document.createElement('canvas');
  c.width = H.canvas.w; c.height = H.canvas.h;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.beginPath(); x.ellipse(H.oval.cx, H.oval.cy, H.oval.rx, H.oval.ry, 0, 0, Math.PI * 2); x.fill();
  // 邊緣羽化：縮小再放大（Safari 不支援 ctx.filter，用這個方法替代模糊）
  const s = document.createElement('canvas');
  s.width = c.width / 10; s.height = c.height / 10;
  s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
  const o = document.createElement('canvas');
  o.width = c.width; o.height = c.height;
  const ox = o.getContext('2d');
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(s, 0, 0, o.width, o.height);
  return o;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
