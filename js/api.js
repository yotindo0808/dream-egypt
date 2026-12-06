// 與後端溝通。CONFIG.api.base 留空時整個網站維持單機模式，不會呼叫任何 API。
import { CONFIG } from './config.js';

const TOKEN_KEY = 'dream-egypt-session';
let enabled = !!CONFIG.api.base;
export const online = () => enabled;
// 沒有機票憑證、也沒登入過的訪客：維持單機版（發機票前不影響現有網站）
export const disable = () => { enabled = false; };

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

// 網址 #k=憑證：讀出後立刻從網址列移除，避免截圖、分享或瀏覽紀錄帶出憑證
export function takeKeyFromUrl() {
  const m = location.hash.match(/(?:^#|&)k=([A-Za-z0-9-]+)/);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return m[1];
}

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
const setToken = t => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} };

async function call(path, { method = 'GET', body, blob } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (blob) headers['content-type'] = blob.type;
  let res;
  try {
    res = await fetch(CONFIG.api.base + path, { method, headers, body: blob || (body !== undefined ? JSON.stringify(body) : undefined) });
  } catch {
    throw new ApiError(0, 'network', '連不上夢境伺服器，請確認網路後再試一次。');
  }
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.blob();
  if (!res.ok) {
    if (res.status === 401) setToken(null);
    throw new ApiError(res.status, data.error, data.message || '夢境系統暫時故障');
  }
  return data;
}

export async function login(key) {
  const { token } = await call('/api/login', { method: 'POST', body: { key, device: navigator.userAgent.slice(0, 80) } });
  setToken(token);
}
export async function logout() {
  try { await call('/api/logout', { method: 'POST' }); } finally { setToken(null); }
}
export const getMe = () => call('/api/me');
export const roster = () => call('/api/roster');
export const leave = confirmName => call('/api/leave', { method: 'POST', body: { confirmName } }).then(r => (setToken(null), r));

function profileOf(fig, share) {
  return { nickname: fig.nickname, enName: fig.enName, gender: fig.gender, heightCm: fig.heightCm, headAdj: fig.adj, outfit: fig.lower, shareConsent: share };
}
export const checkNickname = nickname => call('/api/nickname/check', { method: 'POST', body: { nickname } });
export const completeIntro = (fig, share) => call('/api/intro/complete', { method: 'POST', body: profileOf(fig, share) });
export const updateCharacter = (fig, share) => call('/api/character', { method: 'PUT', body: profileOf(fig, share) });

// 頭部圖：優先 WebP；瀏覽器不支援（會變成 PNG）又太大時，逐步縮小
export async function uploadHead(canvas) {
  let c = canvas, blob;
  for (let i = 0; i < 4; i++) {
    blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.86));
    if (blob && blob.size <= 560 * 1024) break;
    const s = document.createElement('canvas');
    s.width = Math.round(c.width * 0.75); s.height = Math.round(c.height * 0.75);
    s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
    c = s;
  }
  return call('/api/character/head', { method: 'PUT', blob });
}

// 讀取頭部圖並還原成標準尺寸的畫布（縮小保存的也放大回來）
export async function loadHead(headUrl, size) {
  const blob = await call(headUrl);
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = size.w; c.height = size.h;
  c.getContext('2d').drawImage(bmp, 0, 0, size.w, size.h);
  return c;
}
