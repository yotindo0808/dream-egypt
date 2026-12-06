// 《夢到我在埃及》主流程
import { CONFIG } from './config.js';
import { findPassenger, seatFor } from './passengers.js';
import * as api from './api.js';
import { startCamera, stopCamera, capture, loadFile, downscale, cameraSupported } from './camera.js';
import { preloadSegmenter, segmentHead, segStatus } from './segment.js';
import { HeadEditor, clamp } from './head.js';
import { renderPreview, renderScene, preloadBody } from './compose.js';
import { exportImage } from './export.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pick = a => a[Math.floor(Math.random() * a.length)];
const TOTAL_STEPS = 7;

// 線上模式：先把網址裡的機票憑證收起來，再決定旅客身分
const ticketKey = api.online() ? api.takeKeyFromUrl() : null;
if (api.online() && !ticketKey && !api.getToken()) api.disable();
const passenger = api.online() ? { code: '', name: '旅客', seat: '00X' } : findPassenger();
const state = {
  screen: 'checkin', history: [],
  src: null, guide: null, seg: null,
  fig: {
    gender: null, heightCm: CONFIG.body.refHeightCm,
    pose: 'stand', lower: 'jeans', footX: 560, mirror: false, head: null, enName: '', nickname: '',
    adj: { dx: 0, dy: 0, scale: 1, rot: 0 }
  },
  photoUrl: null, blob: null,
  me: null, share: false
};
const editor = new HeadEditor($('#head-cv'));

// ---------- 畫面切換 ----------
function show(name, { push = true } = {}) {
  if (state.screen === 'camera' && name !== 'camera') stopCamera($('#video'));
  if (push && state.screen !== name) state.history.push(state.screen);
  state.screen = name;
  $$('.screen').forEach(s => s.classList.toggle('on', s.dataset.screen === name));
  const step = +$(`[data-screen="${name}"]`).dataset.step;
  $('#stepno').textContent = step ? `STEP ${String(step).padStart(2, '0')} / ${String(TOTAL_STEPS).padStart(2, '0')}` : '';
  $('#progress').style.width = (step / TOTAL_STEPS * 100) + '%';
  // 審查動畫進行中不提供返回；其餘步驟都可以返回
  $('#back').hidden = !state.history.length || name === 'review';
  window.scrollTo(0, 0);
  enter[name] && enter[name]();
}
$('#back').addEventListener('click', () => {
  let prev = state.history.pop();
  while (prev === 'review' || prev === 'entry') prev = state.history.pop();   // 跳過動畫頁
  if (prev) show(prev, { push: false });
});
$$('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));

function busy(msg) {
  $('#busy').hidden = !msg;
  if (msg) $('#busy-msg').textContent = msg;
}

const enter = {};

// ---------- STEP 01 報到 ----------
function fillCheckin() {
  const f = CONFIG.flight;
  $('#p-name').textContent = passenger.name;
  $('#p-en').textContent = passenger.name;
  $('#p-seat').textContent = passenger.seat;
  $('#f-no').textContent = f.no;
  $('#f-from').textContent = f.from.code; $('#f-fromcity').textContent = f.from.city;
  $('#f-to').textContent = f.to.code; $('#f-tocity').textContent = f.to.city;
  $('#f-date').textContent = f.date; $('#f-gate').textContent = f.gate;
  $('#f-purpose').textContent = f.purpose;
  $$('[data-t="disclaimer"]').forEach(e => e.textContent = CONFIG.brand.disclaimer);
  $$('[data-t="agency-zh"]').forEach(e => e.textContent = CONFIG.brand.agency.zh);
  $$('[data-t="agency-en"]').forEach(e => e.textContent = CONFIG.brand.agency.en);
  $$('[data-t="airline"]').forEach(e => e.textContent = CONFIG.brand.airline.zh);
  document.title = CONFIG.brand.agency.zh;
}
enter.consent = () => {};

// ---------- STEP 02 相機 ----------
let hintTimer = null;
$('#cam-start').addEventListener('click', () => show('camera'));
enter.camera = async () => {
  $('#cam-err').hidden = true; $('#cam').hidden = false; $('#cam-actions').hidden = false;
  let i = 0;
  clearInterval(hintTimer);
  hintTimer = setInterval(() => {
    if (state.screen !== 'camera') return clearInterval(hintTimer);
    $('#cam-hint').textContent = CONFIG.text.cameraHints[++i % CONFIG.text.cameraHints.length];
  }, 2800);
  try {
    await startCamera($('#video'));
  } catch (e) {
    if (state.screen !== 'camera') return;
    const msg = {
      unsupported: cameraSupported() ? '這個瀏覽器無法直接開啟相機。' : '這個瀏覽器（或 LINE、IG 內建瀏覽器）無法在網頁中開啟相機。',
      denied: '相機權限未開啟。可以到瀏覽器設定允許相機，或改用下面的方式。',
      nocamera: '找不到可用的前置相機。',
      busy: '相機正被其他 App 使用中，請關閉後再試。',
      unknown: '相機啟動失敗。'
    }[e.code] || '相機啟動失敗。';
    $('#cam-err-msg').textContent = msg + '改用手機內建相機拍一張、或上傳既有照片都可以。';
    $('#cam-err').hidden = false; $('#cam').hidden = true; $('#cam-actions').hidden = true;
  }
};
$('#shutter').addEventListener('click', async () => {
  const v = $('#video');
  if (!v.videoWidth) return;
  const { canvas, guide } = capture(v, $('#guide'));
  stopCamera(v);
  const k = Math.min(1, 1600 / Math.max(canvas.width, canvas.height));
  const src = k < 1 ? downscale(canvas, canvas.width, canvas.height) : canvas;
  const g = { cx: guide.cx * k, cy: guide.cy * k, w: guide.w * k, h: guide.h * k };
  await processPhoto(src, g);
});
['#file-upload', '#file-upload2', '#file-upload3', '#file-capture'].forEach(id => {
  $(id).addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    busy('讀取照片中……');
    try {
      const src = await loadFile(f);
      await processPhoto(src, null);
    } catch {
      busy(null);
      alertBox('這張照片讀不出來，換一張試試（HEIC 格式請先轉成 JPEG）。');
    }
  });
});

async function processPhoto(src, guide) {
  state.src = src; state.guide = guide;
  const pct = () => segStatus.state === 'loading'
    ? `首次使用，正在下載去背模型 ${Math.min(99, Math.round(segStatus.loaded / segStatus.total * 100))}%（約 31 MB）`
    : '正在辨識頭部輪廓……';
  busy(pct());
  segStatus.onprogress = () => { if (!$('#busy').hidden) busy(pct()); };
  let seg = null, why = '';
  try { seg = await segmentHead(src); if (!seg) why = '照片中找不到清楚的正臉'; }
  catch (e) { why = String(e && e.message || e).slice(0, 120); console.warn('自動去背失敗', e); }
  segStatus.onprogress = null;
  state.seg = seg;
  busy(null);
  editor.load(src, seg, guide);
  $('#head-title').textContent = seg ? '請確認頭部範圍' : '請把頭放進橢圓框內';
  $('#head-msg').textContent = seg
    ? '已自動去背並保留髮型。若頭髮被切掉，可改用橢圓裁切。'
    : `自動去背沒有成功（${why}），已改用橢圓裁切。拖曳照片讓整顆頭（含頭髮）落在框內、下巴對齊白線。`;
  syncHeadUI();
  show('head');
}

function alertBox(msg) {
  busy(msg);
  setTimeout(() => busy(null), 2600);
}

// ---------- STEP 02 頭部調整 ----------
let baseScale = 1;
function syncHeadUI() {
  $('#mode-auto').disabled = !editor.mask;
  $$('.seg button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === editor.mode)));
  baseScale = editor.t.s;
  $('#h-scale').value = 0;
  $('#h-rot').value = editor.t.r * 180 / Math.PI;
}
editor.onchange = t => {
  $('#h-rot').value = clamp(t.r * 180 / Math.PI, -45, 45);
  if (baseScale) $('#h-scale').value = clamp(Math.log2(t.s / baseScale), -1, 1);
};
$('#h-scale').addEventListener('input', e => editor.setScale(baseScale * 2 ** +e.target.value));
$('#h-rot').addEventListener('input', e => editor.setRotation(+e.target.value * Math.PI / 180));
$$('.seg button').forEach(b => b.addEventListener('click', () => {
  if (editor.setMode(b.dataset.mode)) { editor.reset(); syncHeadUI(); }
}));
$('#h-flip').addEventListener('click', () => editor.flip());
$('#h-reset').addEventListener('click', () => { editor.reset(); syncHeadUI(); });
$('#h-retake').addEventListener('click', () => { state.history.pop(); show('camera', { push: false }); });
$('#h-ok').addEventListener('click', () => {
  state.fig.head = editor.exportHead();
  show('form');
});

// ---------- STEP 03 申報表 ----------
enter.form = () => {
  $('#en-name').value = state.fig.enName;
  $('#nickname').value = state.fig.nickname;
  $$('input[name=gender]').forEach(r => r.checked = r.value === state.fig.gender);
  const [lo, hi] = CONFIG.body.heightRange;
  Object.assign($('#h-range'), { min: lo, max: hi, value: state.fig.heightCm });
  $('#h-out').textContent = state.fig.heightCm;
  $('#form-err').hidden = true;
  $('#share-consent').checked = state.share;
};
$('#h-range').addEventListener('input', e => $('#h-out').textContent = e.target.value);
$$('input[name=gender]').forEach(r => r.addEventListener('change', () => {
  const h = CONFIG.body.defaultHeight[r.value];
  $('#h-range').value = h; $('#h-out').textContent = h;
}));
$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  const nick = $('#nickname').value.trim();
  const en = $('#en-name').value.trim().toUpperCase().replace(/[^A-Z .,'-]/g, '');
  const g = $('input[name=gender]:checked');
  let err = api.online() && !nick ? '請填寫暱稱。' : !en ? '請填寫英文姓名（只接受英文字母）。' : !g ? '請選擇身體模板。' : '';
  if (!err && api.online()) {
    busy('核對旅客資料……');
    try { await api.checkNickname(nick); } catch (x) { err = x.message; }
    busy(null);
  }
  $('#form-err').textContent = err; $('#form-err').hidden = !err;
  if (err) return;
  if (api.online()) { state.fig.nickname = nick; passenger.name = nick; }
  const f = state.fig;
  if (f.gender !== g.value) f.lower = pick(Object.keys(CONFIG.body.templates[g.value].lower));
  Object.assign(f, { enName: en, gender: g.value, heightCm: +$('#h-range').value });
  state.share = $('#share-consent').checked;
  show('uniform');
});

// ---------- STEP 04 團服合規檢查 ----------
let uniformDone = false;
enter.uniform = async () => {
  const log = $('#uni-log');
  preloadBody(state.fig.gender).catch(() => {});
  if (!uniformDone) {
    $('#uni-body').hidden = true; log.innerHTML = '';
    for (const m of CONFIG.text.uniformChecks) {
      const li = document.createElement('li'); li.textContent = m; log.append(li);
      await sleep(750); li.classList.add('done');
      if (state.screen !== 'uniform') return;
    }
    uniformDone = true;
  }
  $('#uni-body').hidden = false;
  syncFigUI();
  await drawFig();
};
async function drawFig() {
  try {
    const L = await renderPreview($('#fig-cv'), state.fig);
    $('#ratio').textContent = `${state.fig.heightCm} 公分 · 約 ${L.headRatio.toFixed(1)} 頭身`;
  } catch (e) { $('#ratio').textContent = e.message; }
}
function syncFigUI() {
  $('#f-scale').value = state.fig.adj.scale;
  $('#f-rot').value = state.fig.adj.rot * 180 / Math.PI;
}
$('#f-scale').addEventListener('input', e => { state.fig.adj.scale = +e.target.value; drawFig(); });
$('#f-rot').addEventListener('input', e => { state.fig.adj.rot = +e.target.value * Math.PI / 180; drawFig(); });
$$('[data-nudge]').forEach(b => b.addEventListener('click', () => {
  const a = state.fig.adj;
  if (b.dataset.nudge === 'reset') Object.assign(a, { dx: 0, dy: 0, scale: 1, rot: 0 });
  else { const [x, y] = b.dataset.nudge.split(',').map(Number); a.dx += x * 0.03; a.dy += y * 0.03; }
  syncFigUI(); drawFig();
}));
$('#uni-ok').addEventListener('click', () => {
  photoJob = null;
  if (api.online()) saveJob = saveCharacter();   // 審查動畫進行時，同步在背景保存
  show('review');
});

// ---------- 線上模式：保存角色 ----------
let saveJob = null;
async function saveCharacter() {
  let me = await api.completeIntro(state.fig, state.share);
  if (state.share && state.fig.head) me = await api.uploadHead(state.fig.head);
  state.me = me;
  return me;
}

// ---------- STEP 05 入境審查 ----------
enter.review = async () => {
  const ol = $('#checks'); ol.innerHTML = '';
  $('#pass-badge').hidden = true; $('#meter').style.width = '0';
  const items = CONFIG.text.reviewChecks;
  for (let i = 0; i < items.length; i++) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><b></b>';
    li.firstChild.textContent = items[i] + '……';
    ol.append(li);
    await sleep(650 + Math.random() * 350);
    li.classList.add('done'); li.lastChild.textContent = 'PASS';
    $('#meter').style.width = ((i + 1) / items.length * 100) + '%';
  }
  $('#pass-badge').hidden = false;
  await sleep(1100);
  if (state.screen === 'review') show('entry');
};

// ---------- STEP 06 准予入境 ----------
enter.entry = () => {
  const s = $('#stamp'); s.style.animation = 'none'; s.offsetHeight; s.style.animation = '';
  $('#w-zh').textContent = CONFIG.text.welcome.zh;
  $('#w-en').textContent = CONFIG.text.welcome.en;
  $('#entry-sub').textContent = `${state.fig.enName} 旅客，停留期限：${CONFIG.flight.stay}。`;
  if (saveJob) {
    saveJob.then(me => {
      $('#entry-sub').textContent += `入境禮：夢幣 ${me.coins.toLocaleString('en-US')} 枚已存入。`;
    }).catch(e => {
      $('#entry-sub').textContent += `（角色保存失敗：${e.message}）`;
    });
  }
  renderPhoto(false);   // 先在背景沖洗照片
};

// ---------- STEP 07 紀念照 ----------
let photoJob = null;
function randomize() {
  const S = CONFIG.scenes.giza, f = state.fig;
  f.lower = pick(Object.keys(CONFIG.body.templates[f.gender].lower));
  f.pose = pick(S.person.poses);
  const [a, b] = S.person.footXRange;
  f.footX = Math.round(a + Math.random() * (b - a));
}
function renderPhoto(reroll) {
  if (reroll || !photoJob) {
    if (reroll || !state.photoUrl) randomize();
    photoJob = (async () => {
      await document.fonts.ready;
      const c = await renderScene('giza', state.fig, passenger);
      const out = await exportImage(c, CONFIG.output);
      if (state.photoUrl) URL.revokeObjectURL(state.photoUrl);
      state.blob = out.blob; state.photoUrl = out.url;
      return out;
    })();
  }
  return photoJob;
}
enter.photo = async () => {
  $('#photo-loading').hidden = false; $('#result').hidden = true;
  try {
    const out = await renderPhoto(false);
    $('#result').src = out.url; $('#result').hidden = false;
  } catch (e) {
    $('#photo-loading').textContent = '沖洗失敗：' + e.message;
    return;
  }
  $('#photo-loading').hidden = true;
  const file = new File([state.blob], CONFIG.output.fileName, { type: state.blob.type });
  $('#share').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
};
$('#regen').addEventListener('click', async () => { photoJob = null; await renderPhoto(true); enter.photo(); });
$('#download').addEventListener('click', () => {
  if (!state.photoUrl) return;
  const a = document.createElement('a');
  a.href = state.photoUrl; a.download = CONFIG.output.fileName;
  document.body.append(a); a.click(); a.remove();
});
$('#share').addEventListener('click', async () => {
  const file = new File([state.blob], CONFIG.output.fileName, { type: state.blob.type });
  try { await navigator.share({ files: [file], title: '我在埃及', text: '2027 開局順利' }); }
  catch (e) { if (e.name !== 'AbortError') alertBox('無法開啟分享，請改用長按儲存。'); }
});
$('#restart').addEventListener('click', () => {
  uniformDone = false; photoJob = null;
  state.history = [];
  Object.assign(state.fig.adj, { dx: 0, dy: 0, scale: 1, rot: 0 });
  show('checkin', { push: false });
});

// ---------- 線上模式：夢境大廳 ----------
$('#to-hub').addEventListener('click', () => { state.history = []; show('hub', { push: false }); });
enter.hub = async () => {
  $('#back').hidden = true;
  try {
    const [me, r] = await Promise.all([api.getMe(), api.roster()]);
    state.me = me;
    $('#hub-name').textContent = me.traveler.displayName || '旅客';
    $('#hub-coins').textContent = me.coins.toLocaleString('en-US');
    $('#hub-share').checked = !!(me.character && me.character.shareConsent);
    const entered = r.travelers.filter(t => t.entered).length;
    $('#hub-count').textContent = `已入境 ${entered} / ${r.travelers.length}`;
    const ul = $('#hub-roster'); ul.innerHTML = '';
    for (const t of r.travelers) {
      const li = document.createElement('li');
      if (t.id === r.me) li.className = 'me';
      const face = document.createElement('div'); face.className = 'face';
      const nm = document.createElement('b'); nm.textContent = t.displayName || '新旅客';
      const st = document.createElement('small'); st.textContent = t.entered ? '已入境' : '尚未報到';
      li.append(face, nm, st); ul.append(li);
      if (t.character && t.character.hasHead) {
        api.loadHead(t.character.headUrl, CONFIG.head.canvas)
          .then(c => { face.style.backgroundImage = `url(${c.toDataURL('image/webp', 0.7)})`; })
          .catch(() => {});
      }
    }
  } catch (e) { handleApiError(e); }
};
// 從伺服器載入自己的角色，直接拍紀念照
$('#hub-photo').addEventListener('click', async () => {
  const me = state.me;
  if (!me || !me.character || !me.character.hasHead) {
    alertBox('伺服器上沒有你的頭像（可能當初沒有勾選保存）。請先重新拍攝頭像。');
    return;
  }
  busy('從夢境倉庫調出你的角色……');
  try {
    const t = me.traveler, ch = me.character;
    Object.assign(state.fig, {
      nickname: t.displayName || '', enName: t.enName, gender: t.gender, heightCm: t.heightCm,
      adj: { dx: 0, dy: 0, scale: 1, rot: 0, ...ch.headAdj },
      head: await api.loadHead(ch.headUrl, CONFIG.head.canvas)
    });
    if (ch.outfit && CONFIG.body.templates[t.gender].lower[ch.outfit]) state.fig.lower = ch.outfit;
    state.share = ch.shareConsent;
    await preloadBody(t.gender);
    photoJob = null; state.photoUrl = null;
    busy(null);
    show('photo');
  } catch (e) { busy(null); handleApiError(e); }
});
$('#hub-redo').addEventListener('click', () => {
  const me = state.me;
  if (me && me.traveler.entered) {
    const t = me.traveler;
    Object.assign(state.fig, { nickname: t.displayName || '', enName: t.enName || '', gender: t.gender, heightCm: t.heightCm || CONFIG.body.refHeightCm });
    state.share = !!(me.character && me.character.shareConsent);
  }
  uniformDone = false;
  show('consent');
});
$('#hub-share').addEventListener('change', async e => {
  const me = state.me, on = e.target.checked;
  if (!me || !me.traveler.entered) return;
  if (on && !(me.character && me.character.hasHead)) {
    e.target.checked = false;
    alertBox('要先重新拍攝頭像，才能保存給團員看。');
    return;
  }
  const t = me.traveler;
  busy(on ? '更新中……' : '刪除頭像中……');
  try {
    state.me = await api.updateCharacter({ nickname: t.displayName, enName: t.enName, gender: t.gender, heightCm: t.heightCm, adj: me.character.headAdj, lower: me.character.outfit }, on);
    busy(null);
    if (!on) alertBox('已刪除伺服器上的頭像。之後想拍紀念照，需要重新拍攝頭像。');
    enter.hub();
  } catch (err) { busy(null); e.target.checked = !on; handleApiError(err); }
});
$('#hub-logout').addEventListener('click', async () => {
  busy('登出中……');
  try { await api.logout(); } catch {}
  busy(null);
  lock('已登出。想再進來，請重新掃描機票上的 QR Code。');
});
enter.leave = () => {
  $('#leave-name').textContent = (state.me && state.me.traveler.displayName) || '退團';
  $('#leave-input').value = ''; $('#leave-err').hidden = true;
};
$('#leave-ok').addEventListener('click', async () => {
  busy('刪除資料中……');
  try {
    await api.leave($('#leave-input').value.trim());
    busy(null);
    lock('已退團，你的所有資料都已刪除。謝謝你一起做過這場夢。');
  } catch (e) {
    busy(null);
    if (e.status === 400) { $('#leave-err').textContent = e.message; $('#leave-err').hidden = false; }
    else handleApiError(e);
  }
});

function lock(msg) {
  if (msg) $('#locked-msg').textContent = msg;
  state.history = []; state.me = null;
  show('locked', { push: false });
}
function handleApiError(e) {
  if (e.status === 401) return lock('登入已失效或機票已停用。請重新掃描機票上的 QR Code；仍無法進入請聯絡策劃人。');
  alertBox(e.message || '夢境系統暫時故障，請稍後再試。');
}

// 線上模式開場：換發登入、讀取旅客資料，已入境的人直接進大廳
async function startOnline() {
  $$('[data-only="offline"]').forEach(e => e.hidden = true);
  $$('[data-only="online"]').forEach(e => e.hidden = false);
  busy('報到中……');
  try {
    if (ticketKey) await api.login(ticketKey);
    if (!api.getToken()) { busy(null); return lock(); }
    const me = await api.getMe();
    state.me = me;
    passenger.name = me.traveler.displayName || '旅客';
    state.fig.nickname = me.traveler.displayName || '';
    passenger.seat = seatFor(me.traveler.id);
    fillCheckin();
    busy(null);
    show(me.traveler.entered ? 'hub' : 'checkin', { push: false });
  } catch (e) {
    busy(null);
    if (e.status === 401) lock(ticketKey ? '這張機票無法辨識，可能已經停用。請聯絡策劃人。' : null);
    else lock(e.message);
  }
}

// ---------- 啟動 ----------
fillCheckin();
if (api.online()) startOnline();
else show('checkin', { push: false });

// 一進站就在背景下載去背模型，等拍完照通常已經準備好
preloadSegmenter().catch(() => {});
// 頁面開著時又掃了一張機票（只有 # 後面改變，不會重新載入）：重新報到
window.addEventListener('hashchange', () => { if (CONFIG.api.base && /(?:^#|&)k=/.test(location.hash)) location.reload(); });
