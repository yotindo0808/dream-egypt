// 共用工具：亂數、雜湊、回應格式

const B32 = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';   // 去掉容易看錯的 I、L、O、U、0、1

export function randomBytes(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

// 從 30 個字元中均勻抽樣（拒絕取樣，避免偏差）
function randomChars(n) {
  let s = '';
  while (s.length < n) {
    for (const x of randomBytes(n * 2)) {
      if (x < 240 && s.length < n) s += B32[x % 30];
    }
  }
  return s;
}

// 機票憑證：26 個字元，每字約 4.9 位元，合計約 127 位元
export function newTicketKey() {
  return randomChars(26);
}

export function newId(prefix) {
  return `${prefix}_${randomChars(10)}`;
}

export function newSessionToken() {
  return base64url(randomBytes(32));
}

export function base64url(bytes) {
  let s = '';
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}

// 兩個字串比較時間固定，避免從回應時間猜出管理金鑰
export async function safeEqual(a, b) {
  const [x, y] = await Promise.all([sha256(String(a)), sha256(String(b))]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

export const now = () => new Date().toISOString();

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });
}

export async function readJson(req, maxBytes = 20000) {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, 'too_large', '資料太大');
  try { return text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, 'bad_json', '資料格式錯誤'); }
}

export function normalizeKey(k) {
  return String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
