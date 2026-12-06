// 《夢到我在埃及》後端 API（Cloudflare Worker）
// 所有影響資料的判斷都在這裡完成，前端只送出「要做什麼」。

import {
  json, readJson, HttpError, now, sha256, safeEqual,
  newTicketKey, newId, newSessionToken, normalizeKey
} from './util.js';

const MAX_HEAD_BYTES = 600 * 1024;
const HEAD_MIME = new Set(['image/webp', 'image/png']);

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = allowed.includes(origin) ? {
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'authorization, content-type, x-admin-key',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-max-age': '86400',
      vary: 'origin'
    } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      res = await route(req, env);
    } catch (e) {
      if (e instanceof HttpError) res = json({ error: e.code, message: e.message }, e.status);
      else {
        console.error(e);
        const limit = /limit|exceeded/i.test(String(e && e.message));
        res = limit
          ? json({ error: 'quota', message: '夢境訊號不穩，請明天早上 8 點後再試' }, 503)
          : json({ error: 'server', message: '夢境系統暫時故障，請稍後再試' }, 500);
      }
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  }
};

async function route(req, env) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/+$/, '');
  const m = req.method;

  if (p === '/api/health') return json({ ok: true });
  if (p === '/api/login' && m === 'POST') return login(req, env);

  if (p.startsWith('/api/admin/')) {
    await requireAdmin(req, env);
    if (p === '/api/admin/travelers' && m === 'GET') return adminList(env);
    if (p === '/api/admin/travelers' && m === 'POST') return adminCreate(req, env);
    let mm;
    if ((mm = p.match(/^\/api\/admin\/travelers\/([\w-]+)\/reissue$/)) && m === 'POST') return adminReissue(env, mm[1]);
    if ((mm = p.match(/^\/api\/admin\/travelers\/([\w-]+)\/revoke$/)) && m === 'POST') return adminRevoke(env, mm[1]);
    if ((mm = p.match(/^\/api\/admin\/travelers\/([\w-]+)$/)) && m === 'DELETE') { await deleteTraveler(env, mm[1]); return json({ ok: true }); }
    throw new HttpError(404, 'not_found', '找不到這個功能');
  }

  const me = await requireSession(req, env);
  if (p === '/api/me' && m === 'GET') return getMe(env, me);
  if (p === '/api/logout' && m === 'POST') return logout(env, me);
  if (p === '/api/intro/complete' && m === 'POST') return completeIntro(req, env, me);
  if (p === '/api/character' && m === 'PUT') return updateCharacter(req, env, me);
  if (p === '/api/character/head' && m === 'PUT') return uploadHead(req, env, me);
  if (p === '/api/roster' && m === 'GET') return roster(env, me);
  if (p === '/api/nickname/check' && m === 'POST') {
    await checkNickname(env, me.id, cleanNickname((await readJson(req)).nickname));
    return json({ ok: true });
  }
  if (p === '/api/events' && m === 'GET') return listEvents(env, url);
  if (p === '/api/notifications/read' && m === 'POST') return markRead(env, me);
  if (p === '/api/leave' && m === 'POST') return leave(req, env, me);
  let mm;
  if ((mm = p.match(/^\/api\/heads\/([\w-]+)$/)) && m === 'GET') return getHead(env, me, mm[1]);
  throw new HttpError(404, 'not_found', '找不到這個功能');
}

// ---------- 身分驗證 ----------

async function requireAdmin(req, env) {
  const k = req.headers.get('x-admin-key') || '';
  if (!env.ADMIN_KEY || !k || !(await safeEqual(k, env.ADMIN_KEY))) throw new HttpError(401, 'admin_only', '需要管理金鑰');
}

async function requireSession(req, env) {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw new HttpError(401, 'no_session', '請掃描機票上的 QR Code 登入');
  const row = await env.DB.prepare(
    `SELECT s.token_hash, s.traveler_id, s.credential_id, s.last_seen_at, c.status, t.display_name
       FROM sessions s JOIN credentials c ON c.id = s.credential_id JOIN travelers t ON t.id = s.traveler_id
      WHERE s.token_hash = ?`
  ).bind(await sha256(token)).first();
  if (!row || row.status !== 'active') throw new HttpError(401, 'no_session', '登入已失效，請重新掃描機票');
  // 每 10 分鐘最多更新一次最後使用時間，節省寫入次數
  if (Date.now() - Date.parse(row.last_seen_at) > 600000) {
    await env.DB.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').bind(now(), row.token_hash).run();
  }
  return { id: row.traveler_id, name: row.display_name, tokenHash: row.token_hash };
}

async function login(req, env) {
  const body = await readJson(req);
  const key = normalizeKey(body.key);
  if (key.length < 20) throw new HttpError(400, 'bad_key', '機票憑證格式不正確');
  const cred = await env.DB.prepare(
    "SELECT id, traveler_id FROM credentials WHERE key_hash = ? AND status = 'active'"
  ).bind(await sha256(key)).first();
  if (!cred) throw new HttpError(401, 'bad_key', '這張機票無法辨識，可能已經停用。請聯絡策劃人。');
  const token = newSessionToken();
  const t = now();
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, traveler_id, credential_id, device, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(await sha256(token), cred.traveler_id, cred.id, String(body.device || '').slice(0, 80), t, t).run();
  return json({ token });
}

async function logout(env, me) {
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(me.tokenHash).run();
  return json({ ok: true });
}

// ---------- 旅客資料 ----------

async function getMe(env, me) {
  const [t, ch, bal, notes] = await Promise.all([
    env.DB.prepare('SELECT id, display_name, en_name, gender, height_cm, entered_at FROM travelers WHERE id = ?').bind(me.id).first(),
    env.DB.prepare('SELECT head_media_id, head_adj, outfit, share_consent, version, updated_at FROM characters WHERE traveler_id = ?').bind(me.id).first(),
    env.DB.prepare('SELECT COALESCE(SUM(amount), 0) AS b FROM coin_ledger WHERE traveler_id = ?').bind(me.id).first(),
    env.DB.prepare('SELECT id, type, payload, created_at FROM notifications WHERE traveler_id = ? AND read_at IS NULL ORDER BY id DESC LIMIT 50').bind(me.id).all()
  ]);
  return json({
    traveler: publicTraveler(t),
    character: ch ? publicCharacter(ch, me.id) : null,
    coins: bal.b,
    notifications: notes.results.map(n => ({ ...n, payload: JSON.parse(n.payload) }))
  });
}

function publicTraveler(t) {
  return {
    id: t.id, displayName: t.display_name || null, enName: t.en_name, gender: t.gender,
    heightCm: t.height_cm, entered: !!t.entered_at, enteredAt: t.entered_at
  };
}

function publicCharacter(ch, id) {
  return {
    hasHead: !!ch.head_media_id,
    headUrl: ch.head_media_id ? `/api/heads/${id}?v=${ch.version}` : null,
    headAdj: JSON.parse(ch.head_adj || '{}'),
    outfit: ch.outfit,
    shareConsent: !!ch.share_consent,
    version: ch.version
  };
}

function cleanNickname(v) {
  const n = String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
  if (!n) throw new HttpError(400, 'bad_profile', '請填寫暱稱');
  return n;
}

function cleanProfile(b) {
  const nick = cleanNickname(b.nickname);
  const en = String(b.enName || '').toUpperCase().replace(/[^A-Z .,'-]/g, '').trim().slice(0, 24);
  const gender = b.gender === 'male' || b.gender === 'female' ? b.gender : null;
  const h = Math.round(Number(b.heightCm));
  if (!en) throw new HttpError(400, 'bad_profile', '請填寫英文姓名');
  if (!gender) throw new HttpError(400, 'bad_profile', '請選擇身體模板');
  if (!(h >= 140 && h <= 200)) throw new HttpError(400, 'bad_profile', '身高需在 140 到 200 公分之間');
  const adj = b.headAdj && typeof b.headAdj === 'object' ? b.headAdj : {};
  const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
  return {
    nick, en, gender, h,
    adj: JSON.stringify({ dx: num(adj.dx, -1, 1, 0), dy: num(adj.dy, -1, 1, 0), scale: num(adj.scale, 0.5, 2, 1), rot: num(adj.rot, -1, 1, 0) }),
    outfit: String(b.outfit || '').replace(/[^a-z_]/g, '').slice(0, 20) || null,
    share: b.shareConsent ? 1 : 0
  };
}

// 完成入境序章：保存資料、建立角色、發放初始夢幣（每人只會發一次）
async function completeIntro(req, env, me) {
  const p = cleanProfile(await readJson(req));
  await checkNickname(env, me.id, p.nick);
  const t = now();
  const initial = parseInt(env.INITIAL_COINS || '2027', 10);
  const first = await env.DB.prepare('SELECT entered_at FROM travelers WHERE id = ?').bind(me.id).first();
  await env.DB.batch([
    env.DB.prepare('UPDATE travelers SET display_name = ?, en_name = ?, gender = ?, height_cm = ?, entered_at = COALESCE(entered_at, ?) WHERE id = ?')
      .bind(p.nick, p.en, p.gender, p.h, t, me.id),
    env.DB.prepare(
      `INSERT INTO characters (traveler_id, head_adj, outfit, share_consent, consent_at, version, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(traveler_id) DO UPDATE SET head_adj = excluded.head_adj, outfit = excluded.outfit,
         share_consent = excluded.share_consent, consent_at = excluded.consent_at, version = version + 1, updated_at = excluded.updated_at`
    ).bind(me.id, p.adj, p.outfit, p.share, p.share ? t : null, t),
    env.DB.prepare("INSERT OR IGNORE INTO coin_ledger (traveler_id, amount, reason, created_at) VALUES (?, ?, 'initial', ?)")
      .bind(me.id, initial, t)
  ]);
  if (!first.entered_at) {
    await env.DB.prepare("INSERT INTO events (traveler_id, type, payload, created_at) VALUES (?, 'entered', '{}', ?)").bind(me.id, t).run();
  }
  return getMe(env, me);
}

async function updateCharacter(req, env, me) {
  const p = cleanProfile(await readJson(req));
  await checkNickname(env, me.id, p.nick);
  const t = now();
  const ch = await env.DB.prepare('SELECT traveler_id FROM characters WHERE traveler_id = ?').bind(me.id).first();
  if (!ch) throw new HttpError(409, 'no_character', '請先完成入境');
  await env.DB.batch([
    env.DB.prepare('UPDATE travelers SET display_name = ?, en_name = ?, gender = ?, height_cm = ? WHERE id = ?').bind(p.nick, p.en, p.gender, p.h, me.id),
    env.DB.prepare('UPDATE characters SET head_adj = ?, outfit = ?, share_consent = ?, consent_at = CASE WHEN ? = 1 THEN COALESCE(consent_at, ?) ELSE NULL END, version = version + 1, updated_at = ? WHERE traveler_id = ?')
      .bind(p.adj, p.outfit, p.share, p.share, t, t, me.id)
  ]);
  if (!p.share) await deleteHead(env, me.id);   // 不同意分享：伺服器不保留頭部圖
  return getMe(env, me);
}

async function checkNickname(env, id, nick) {
  const dup = await env.DB.prepare('SELECT id FROM travelers WHERE display_name = ? AND id != ?').bind(nick, id).first();
  if (dup) throw new HttpError(409, 'dup_nickname', '這個暱稱已經有團員用了，換一個吧');
}

// 上傳頭部圖：只有同意分享給團員時才保存
async function uploadHead(req, env, me) {
  const ch = await env.DB.prepare('SELECT share_consent FROM characters WHERE traveler_id = ?').bind(me.id).first();
  if (!ch) throw new HttpError(409, 'no_character', '請先完成入境');
  if (!ch.share_consent) throw new HttpError(403, 'no_consent', '需要先同意保存並分享角色');
  const mime = (req.headers.get('content-type') || '').split(';')[0];
  if (!HEAD_MIME.has(mime)) throw new HttpError(415, 'bad_type', '頭部圖格式需為 WebP 或 PNG');
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_HEAD_BYTES) throw new HttpError(413, 'too_large', '頭部圖太大');
  const id = newId('head');
  const t = now();
  await env.MEDIA.prepare('INSERT INTO media (id, kind, owner_id, mime, size, data, created_at) VALUES (?, \'head\', ?, ?, ?, ?, ?)')
    .bind(id, me.id, mime, buf.byteLength, buf, t).run();
  const old = await env.DB.prepare('SELECT head_media_id FROM characters WHERE traveler_id = ?').bind(me.id).first();
  await env.DB.prepare('UPDATE characters SET head_media_id = ?, version = version + 1, updated_at = ? WHERE traveler_id = ?').bind(id, t, me.id).run();
  if (old && old.head_media_id) await env.MEDIA.prepare('DELETE FROM media WHERE id = ?').bind(old.head_media_id).run();
  return getMe(env, me);
}

async function deleteHead(env, travelerId) {
  await env.MEDIA.prepare("DELETE FROM media WHERE owner_id = ? AND kind = 'head'").bind(travelerId).run();
  await env.DB.prepare('UPDATE characters SET head_media_id = NULL WHERE traveler_id = ?').bind(travelerId).run();
}

// 讀取頭部圖：本人隨時可讀；其他團員只能讀已同意分享的角色
async function getHead(env, me, id) {
  const ch = await env.DB.prepare('SELECT head_media_id, share_consent FROM characters WHERE traveler_id = ?').bind(id).first();
  if (!ch || !ch.head_media_id || (id !== me.id && !ch.share_consent)) throw new HttpError(404, 'no_head', '找不到這位團員的角色');
  const img = await env.MEDIA.prepare('SELECT mime, data FROM media WHERE id = ?').bind(ch.head_media_id).first();
  if (!img) throw new HttpError(404, 'no_head', '找不到這位團員的角色');
  return new Response(new Uint8Array(img.data), {
    headers: { 'content-type': img.mime, 'cache-control': 'private, max-age=31536000, immutable' }
  });
}

// ---------- 團員 ----------

async function roster(env, me) {
  const rows = await env.DB.prepare(
    `SELECT t.id, t.display_name, t.en_name, t.gender, t.height_cm, t.entered_at,
            c.head_media_id, c.head_adj, c.outfit, c.share_consent, c.version
       FROM travelers t LEFT JOIN characters c ON c.traveler_id = t.id
      ORDER BY t.created_at`
  ).all();
  return json({
    me: me.id,
    travelers: rows.results.map(r => {
      const shared = r.share_consent || r.id === me.id;
      return {
        ...publicTraveler(r),
        // 未同意分享的團員，只顯示名字與入境狀態
        gender: shared ? r.gender : null,
        heightCm: shared ? r.height_cm : null,
        character: shared && r.version ? publicCharacter(r, r.id) : null
      };
    })
  });
}

async function listEvents(env, url) {
  const before = parseInt(url.searchParams.get('before') || '0', 10) || 2 ** 31;
  const rows = await env.DB.prepare(
    `SELECT e.id, e.traveler_id, t.display_name, e.type, e.payload, e.created_at
       FROM events e LEFT JOIN travelers t ON t.id = e.traveler_id
      WHERE e.id < ? ORDER BY e.id DESC LIMIT 30`
  ).bind(before).all();
  return json({ events: rows.results.map(r => ({ ...r, payload: JSON.parse(r.payload) })) });
}

async function markRead(env, me) {
  await env.DB.prepare('UPDATE notifications SET read_at = ? WHERE traveler_id = ? AND read_at IS NULL').bind(now(), me.id).run();
  return json({ ok: true });
}

// ---------- 退團 ----------

// 刪除一位團員的所有資料。新增資料表時，記得在這裡加上對應的刪除。
async function deleteTraveler(env, id) {
  const like = `%,${id},%`;
  await env.MEDIA.prepare('DELETE FROM media WHERE owner_id = ?').bind(id).run();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM notifications WHERE traveler_id = ? OR related LIKE ?').bind(id, like),
    env.DB.prepare('DELETE FROM events WHERE traveler_id = ? OR related LIKE ?').bind(id, like),
    env.DB.prepare('DELETE FROM coin_ledger WHERE traveler_id = ?').bind(id),
    env.DB.prepare('DELETE FROM characters WHERE traveler_id = ?').bind(id),
    env.DB.prepare('DELETE FROM sessions WHERE traveler_id = ?').bind(id),
    env.DB.prepare('DELETE FROM credentials WHERE traveler_id = ?').bind(id),
    env.DB.prepare('DELETE FROM travelers WHERE id = ?').bind(id),
    env.DB.prepare("INSERT INTO events (traveler_id, type, payload, created_at) VALUES (NULL, 'member_left', '{}', ?)").bind(now())
  ]);
}

async function leave(req, env, me) {
  const b = await readJson(req);
  if (String(b.confirmName || '').trim() !== (me.name || '退團')) throw new HttpError(400, 'confirm', '輸入的文字不符，請再確認一次');
  await deleteTraveler(env, me.id);
  return json({ ok: true });
}

// ---------- 管理（策劃人） ----------

async function adminList(env) {
  const rows = await env.DB.prepare(
    `SELECT t.id, t.label, t.display_name, t.en_name, t.entered_at, t.created_at,
            (SELECT COUNT(*) FROM credentials c WHERE c.traveler_id = t.id AND c.status = 'active') AS active_keys,
            (SELECT COUNT(*) FROM sessions s WHERE s.traveler_id = t.id) AS sessions
       FROM travelers t ORDER BY t.created_at`
  ).all();
  return json({ travelers: rows.results });
}

async function issueKey(env, travelerId) {
  const key = newTicketKey();
  await env.DB.prepare("INSERT INTO credentials (id, traveler_id, key_hash, status, issued_at) VALUES (?, ?, ?, 'active', ?)")
    .bind(newId('cred'), travelerId, await sha256(key), now()).run();
  return key;   // 原文只在這一次回傳，資料庫不保存
}

async function adminCreate(req, env) {
  const b = await readJson(req);
  const label = String(b.label || '').trim().slice(0, 20);
  if (!label) throw new HttpError(400, 'bad_label', '請填寫備註名稱');
  const dup = await env.DB.prepare('SELECT id FROM travelers WHERE label = ?').bind(label).first();
  if (dup) throw new HttpError(409, 'dup_label', '已經有相同備註的團員');
  const id = newId('trv');
  await env.DB.prepare("INSERT INTO travelers (id, label, display_name, created_at) VALUES (?, ?, '', ?)").bind(id, label, now()).run();
  return json({ id, label, key: await issueKey(env, id) });
}

// 重新核發：舊憑證全部停用、相關裝置登出，再發一組新的
async function adminReissue(env, id) {
  await revokeAll(env, id);
  return json({ id, key: await issueKey(env, id) });
}

async function adminRevoke(env, id) {
  await revokeAll(env, id);
  return json({ ok: true });
}

async function revokeAll(env, id) {
  const t = await env.DB.prepare('SELECT id FROM travelers WHERE id = ?').bind(id).first();
  if (!t) throw new HttpError(404, 'not_found', '找不到這位團員');
  await env.DB.batch([
    env.DB.prepare("UPDATE credentials SET status = 'revoked', revoked_at = ? WHERE traveler_id = ? AND status = 'active'").bind(now(), id),
    env.DB.prepare('DELETE FROM sessions WHERE traveler_id = ?').bind(id)
  ]);
}
