// 本機 API 測試：先執行 `npm run dev`，再執行 `npm test`
// 會在本機資料庫建立測試團員，最後全部刪除。

const BASE = process.env.API || 'http://localhost:8787';
const ADMIN = process.env.ADMIN_KEY || 'local-admin-key-for-tests-only';
let pass = 0, fail = 0;

function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); } else { fail++; console.log('  ✗', msg); }
}

async function call(path, { method = 'GET', token, admin, body, raw, type } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (admin) headers['x-admin-key'] = admin;
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (raw) headers['content-type'] = type;
  const res = await fetch(BASE + path, { method, headers, body: raw || (body !== undefined ? JSON.stringify(body) : undefined) });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : new Uint8Array(await res.arrayBuffer());
  return { status: res.status, data, headers: res.headers };
}

const profile = { nickname: `阿甲${Date.now() % 100000}`, enName: 'Test A', gender: 'female', heightCm: 162, headAdj: { scale: 1.1 }, outfit: 'skirt', shareConsent: true };
// 1×1 透明 PNG
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));

const tag = Date.now().toString(36);
console.log('管理權限');
ok((await call('/api/admin/travelers')).status === 401, '沒有管理金鑰會被拒絕');
ok((await call('/api/admin/travelers', { admin: 'wrong' })).status === 401, '管理金鑰錯誤會被拒絕');

const A = (await call('/api/admin/travelers', { method: 'POST', admin: ADMIN, body: { label: `甲${tag}` } })).data;
const B = (await call('/api/admin/travelers', { method: 'POST', admin: ADMIN, body: { label: `乙${tag}` } })).data;
ok(A.key && A.key.length === 26, '新增團員時回傳 26 字元憑證');
ok((await call('/api/admin/travelers', { method: 'POST', admin: ADMIN, body: { label: `甲${tag}` } })).status === 409, '備註名稱不能重複');

console.log('登入');
ok((await call('/api/me')).status === 401, '沒登入讀不到資料');
ok((await call('/api/login', { method: 'POST', body: { key: 'AAAAAAAAAAAAAAAAAAAAAAAAAA' } })).status === 401, '亂猜的憑證無法登入');
const loginA = await call('/api/login', { method: 'POST', body: { key: A.key.toLowerCase().replace(/(.{4})/g, '$1-') } });
ok(loginA.status === 200 && loginA.data.token, '憑證不分大小寫、可含分隔符號');
const tA = loginA.data.token;
let me = (await call('/api/me', { token: tA })).data;
ok(me.traveler.displayName === null && !me.traveler.entered && me.coins === 0, '首次登入：沒有暱稱、尚未入境、夢幣 0（備註名稱不外露）');

console.log('入境與夢幣');
ok((await call('/api/intro/complete', { method: 'POST', token: tA, body: { ...profile, heightCm: 300 } })).status === 400, '身高超出範圍會被拒絕');
ok((await call('/api/intro/complete', { method: 'POST', token: tA, body: { ...profile, nickname: '  ' } })).status === 400, '暱稱必填');
me = (await call('/api/intro/complete', { method: 'POST', token: tA, body: profile })).data;
ok(me.traveler.entered && me.coins === 2027, '完成入境後拿到 2,027 夢幣');
ok(me.traveler.enName === 'TEST A', '英文姓名轉成大寫');
ok(me.traveler.displayName === profile.nickname, '暱稱由旅客自己填寫');
await call('/api/intro/complete', { method: 'POST', token: tA, body: profile });
const tA2 = (await call('/api/login', { method: 'POST', body: { key: A.key } })).data.token;
me = (await call('/api/intro/complete', { method: 'POST', token: tA2, body: profile })).data;
ok(me.coins === 2027, '重新入境、換裝置登入都不會重複領夢幣');

console.log('頭部圖');
ok((await call('/api/character/head', { method: 'PUT', token: tA, raw: new Uint8Array([1, 2]), type: 'image/jpeg' })).status === 415, '只接受 WebP 或 PNG');
me = (await call('/api/character/head', { method: 'PUT', token: tA, raw: PNG, type: 'image/png' })).data;
ok(me.character.hasHead, '同意後可以保存頭部圖');
const tB = (await call('/api/login', { method: 'POST', body: { key: B.key } })).data.token;
const headByB = await call(`/api/heads/${A.id}`, { token: tB });
ok(headByB.status === 200 && headByB.data.length === PNG.length, '其他團員可以讀取已同意分享的頭部圖');
ok((await call(`/api/heads/${A.id}`)).status === 401, '沒登入讀不到頭部圖');

ok((await call('/api/nickname/check', { method: 'POST', token: tB, body: { nickname: profile.nickname } })).status === 409, '填表時就能檢查暱稱是否重複');
ok((await call('/api/nickname/check', { method: 'POST', token: tA, body: { nickname: profile.nickname } })).status === 200, '沿用自己的暱稱不算重複');
ok((await call('/api/intro/complete', { method: 'POST', token: tB, body: { ...profile, enName: 'Test B', shareConsent: false } })).status === 409, '暱稱不能跟其他團員重複');
await call('/api/intro/complete', { method: 'POST', token: tB, body: { ...profile, nickname: profile.nickname + 'B', enName: 'Test B', shareConsent: false } });
ok((await call('/api/character/head', { method: 'PUT', token: tB, raw: PNG, type: 'image/png' })).status === 403, '沒同意分享就不能上傳頭部圖');
const roster = (await call('/api/roster', { token: tB })).data.travelers;
const rA = roster.find(t => t.id === A.id), rB = roster.find(t => t.id === B.id);
ok(rA.character && rA.character.hasHead, '名冊看得到同意分享的角色');
ok(rB.character && rB.heightCm === 162, '本人在名冊看得到自己的資料');
const rBbyA = (await call('/api/roster', { token: tA })).data.travelers.find(t => t.id === B.id);
ok(!rBbyA.character && rBbyA.heightCm === null, '別人看不到未同意分享者的角色與身高');

me = (await call('/api/character', { method: 'PUT', token: tA, body: { ...profile, shareConsent: false } })).data;
ok(!me.character.hasHead, '撤回同意後，伺服器立即刪除頭部圖');
ok((await call(`/api/heads/${A.id}`, { token: tB })).status === 404, '撤回同意後其他人讀不到');

console.log('撤銷與重新核發');
const re = (await call(`/api/admin/travelers/${A.id}/reissue`, { method: 'POST', admin: ADMIN })).data;
ok((await call('/api/me', { token: tA })).status === 401, '重新核發後，舊裝置的登入失效');
ok((await call('/api/login', { method: 'POST', body: { key: A.key } })).status === 401, '舊憑證無法再登入');
const tA3 = (await call('/api/login', { method: 'POST', body: { key: re.key } })).data.token;
me = (await call('/api/me', { token: tA3 })).data;
ok(me.coins === 2027 && me.traveler.entered, '新憑證登入，角色與夢幣都還在');

console.log('退團');
ok((await call('/api/leave', { method: 'POST', token: tA3, body: { confirmName: '錯的名字' } })).status === 400, '名稱不符不能退團');
await call('/api/character', { method: 'PUT', token: tA3, body: profile });
await call('/api/character/head', { method: 'PUT', token: tA3, raw: PNG, type: 'image/png' });
ok((await call('/api/leave', { method: 'POST', token: tA3, body: { confirmName: profile.nickname } })).status === 200, '輸入自己的暱稱即可退團');
ok((await call('/api/me', { token: tA3 })).status === 401, '退團後登入立即失效');
ok((await call('/api/login', { method: 'POST', body: { key: re.key } })).status === 401, '退團後憑證無法再使用');
ok((await call(`/api/heads/${A.id}`, { token: tB })).status === 404, '退團後頭部圖已刪除');
ok(!(await call('/api/roster', { token: tB })).data.travelers.some(t => t.id === A.id), '退團後名冊沒有這個人');
const ev = (await call('/api/events', { token: tB })).data.events;
ok(!ev.some(e => e.traveler_id === A.id) && ev.some(e => e.type === 'member_left' && !e.traveler_id), '活動紀錄只留下匿名的「有一位團員離團」');

console.log('清除測試資料');
ok((await call(`/api/admin/travelers/${B.id}`, { method: 'DELETE', admin: ADMIN })).status === 200, '管理端刪除團員');
ok((await call('/api/me', { token: tB })).status === 401, '刪除後登入失效');

console.log(`\n通過 ${pass}，失敗 ${fail}`);
process.exit(fail ? 1 : 0);
