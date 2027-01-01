import { createClient } from '@supabase/supabase-js';
import { createGame } from './game.js';
import { createJobs } from './jobs.js';
import { createMinimap } from './minimap.js';
import { PALETTE, cleanLook, MODEL_NAMES } from './people.js';
import { loadAssets } from './assets.js';
import { createNeeds, MENU } from './needs.js';
import { gameHour } from './daynight.js';
import { places } from './world.js';
import { createAudio } from './audio.js';
import { createBigMap } from './bigmap.js';
import { createCareer } from './career.js';

// Public browser credentials. Never put a Supabase service_role/secret key here.
const SUPABASE_URL = 'https://bekmfbkuagqseophchcr.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_qsvvR5O-HUCZqVkfXs1dig_F9hqE_fh';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (id) => document.getElementById(id);
const authPanel = $('auth-panel');
const authForm = $('auth-form');
const authMessage = $('auth-message');
const gameHud = $('game-hud');
const chatPanel = $('chat-panel');
const chatMessages = $('chat-messages');
const chatStatus = $('chat-status');
const chatForm = $('chat-form');
const chatInput = $('chat-input');

let currentUser = null;
let currentChannel = null;
let playerName = 'Player';

// ----- Game 3D -----
const chatToggle = $('chat-toggle');
const hint = $('action-hint');

let unread = 0;
function setUnread(n) {
  unread = n;
  $('unread').textContent = n > 9 ? '9+' : n;
  $('unread').classList.toggle('hidden', !n);
}
function setChat(open, focus = false) {
  chatPanel.classList.toggle('closed', !open);
  chatToggle.setAttribute('aria-expanded', open);
  if (open) { closeSheets(); setUnread(0); chatMessages.scrollTop = chatMessages.scrollHeight; }
  if (open && focus) chatInput.focus();
}
chatToggle.addEventListener('click', () => { setChat(chatPanel.classList.contains('closed')); chatToggle.blur(); });
$('chat-close').addEventListener('click', () => setChat(false));
chatInput.addEventListener('keydown', (e) => { if (e.code === 'Escape') chatInput.blur(); });

let jobs = null;
let drawMap = null;
let mapTimer = 0;

const audio = createAudio();
let bigMap = null;
let career = null;

let toastTimer = 0;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.add('hidden'), 4500);
}

// Adegan sinematik saat polisi tiba di dekat pemain.
let cinema = true;
try { cinema = localStorage.getItem('asterra-sinema') !== 'mati'; } catch { /* default menyala */ }
function playScene(data) {
  const { pos, vehicle } = game.info();
  if (!cinema || vehicle || career.fighting || career.busy || Math.hypot(pos.x - data.crook.x, pos.z - data.crook.z) > 40) return;
  document.body.classList.add('cinema');
  $('cine').classList.remove('hidden');
  game.cinematic(data.car, data.crook, 4.5, () => {
    document.body.classList.remove('cinema');
    $('cine').classList.add('hidden');
  });
}

function onCrime(name, data) {
  if (!currentUser) return;
  if (name === 'report') {
    const { pos } = game.info();
    toast(`Laporan 110: ${data.label}, ${Math.round(Math.hypot(pos.x - data.x, pos.z - data.z))} m dari kamu`);
  } else if (name === 'arrive') playScene(data);
  else if (name === 'solved') {
    toast('Situasi aman. Pelaku dibawa ke kantor polisi.');
    if (game.crime.playerCaught) career.solved(); else career.failed();
  } else if (name === 'lost') career.failed();
}

function updateCombat() {
  const state = game.combat.status(), allowed = game.combat.allowed.length > 0;
  const driving = Boolean(game.info().vehicle);
  $('btn-weapon').classList.toggle('hidden', !allowed || driving);
  $('btn-fire').classList.toggle('hidden', !state || driving);
  $('btn-reload').classList.toggle('hidden', !state || driving);
  $('ammo').classList.toggle('hidden', !state || driving);
  if (state) {
    const text = state.reloading ? `${state.name}: isi ulang` : `${state.name} ${state.ammo}/${state.mag}`;
    if ($('ammo').textContent !== text) $('ammo').textContent = text;
  }
  const suspect = career.duty === 'polisi' && !driving && game.crime.arrestable(game.info().pos);
  $('arrest-btn').classList.toggle('hidden', !suspect);
}
function arrest() {
  const suspect = career.duty === 'polisi' && game.crime.arrestable(game.info().pos);
  if (suspect) game.crime.arrest(suspect);
}

// Model 3D harus siap sebelum kota dibangun.
try {
  await loadAssets((done) => { $('boot-status').textContent = `Menyiapkan kota... ${Math.round(done * 100)}%`; });
} catch (error) {
  $('boot-status').textContent = 'Kota belum termuat. Cek internet, lalu buka ulang.';
  throw error;
}

const game = createGame($('scene'), {
  onSound: (name, volume) => audio.play(name, volume),
  onFrame: (dt, sound) => {
    audio.frame(dt, sound, gameHour());
    if (!currentUser || !jobs) return;
    $('btn-horn').classList.toggle('hidden', !sound.kind);
    $('btn-run').classList.toggle('hidden', Boolean(sound.kind));
    jobs.update(dt);
    career.update(dt);
    updateCombat();
    needs.update(dt);
    game.setTired(needs.tired);
    updateShop();
    const h = gameHour();
    const time = `${String(Math.floor(h)).padStart(2, '0')}.${String(Math.floor((h % 1) * 6) * 10).padStart(2, '0')}`;
    if ($('clock').textContent !== time) $('clock').textContent = time;
    mapTimer -= dt;
    if (mapTimer <= 0) {
      mapTimer = 0.06;
      const away = bigMap.distance();
      $('way-label').textContent = away === null ? '' : `Penanda ${away} m`;
      drawMap(jobs.target || career.target || (career.fighting ? game.crime.marker : null), bigMap.target);
      if (!$('map-view').classList.contains('hidden')) bigMap.draw();
    }
  },
  isActive: () => Boolean(currentUser),
  onCrime,
  onAim: (x, y) => {
    const mark = $('crosshair');
    mark.classList.toggle('hidden', x === null);
    if (x !== null) { mark.style.left = `${x * 100}%`; mark.style.top = `${y * 100}%`; }
  },
  onHealth: (hp, hit, fainted) => {
    const bar = $('bar-sehat');
    bar.style.setProperty('--fill', `${hp}%`);
    bar.classList.toggle('low', hp < 35);
    bar.setAttribute('aria-valuenow', Math.round(hp));
    if (hit) navigator.vibrate?.(60);
    if (fainted) { bar.style.setProperty('--fill', '100%'); career.cancel(); toast('Kamu pingsan kena tembak, lalu dibawa pulang.'); }
  },
  onSpeed: (kmh) => {
    $('speed').classList.toggle('hidden', kmh === null);
    if (kmh !== null) $('speed').firstElementChild.textContent = kmh;
  },
  onChatKey: () => setChat(true, true),
  onHint: (text) => { if (hint.textContent !== text) hint.textContent = text; },
});

jobs = createJobs({
  supabase, game,
  onSound: (name) => audio.play(name),
  ui: { money: $('money'), payout: $('payout'), bar: $('job-bar'), arrow: $('job-arrow'), status: $('job-status'), cancel: $('job-cancel') },
});
career = createCareer({
  supabase, game,
  onSound: (name, volume) => audio.play(name, volume),
  onStart: () => jobs.cancel(),
  onPay: (money, pay) => { if (pay) jobs.showMoney(money); },
  ui: { box: $('career-box'), bar: $('job-bar'), arrow: $('job-arrow'), status: $('job-status'), cancel: $('job-cancel'), rank: $('rank'), toast, close: () => closeSheets() },
});
game.isFighting = () => career.fighting;
drawMap = createMinimap($('minimap'), game);
bigMap = createBigMap({ canvas: $('big-map'), game, base: drawMap.base, getTarget: () => jobs.target });

const showMap = (open) => {
  $('map-view').classList.toggle('hidden', !open);
  if (open) { setChat(false); closeSheets(); bigMap.draw(); }
};
$('minimap').addEventListener('click', () => showMap(true));
$('map-close').addEventListener('click', () => showMap(false));
$('map-clear').addEventListener('click', () => { bigMap.clear(); bigMap.draw(); });
addEventListener('keydown', (e) => {
  if (e.target.matches('input')) return;
  if (e.code === 'KeyM' && currentUser) showMap($('map-view').classList.contains('hidden'));
  if (e.code === 'Escape') showMap(false);
});

// ----- Panel kerja, baju, dan menu -----
const sheets = [['job-btn', 'job-menu'], ['look-btn', 'look-menu'], ['menu-btn', 'main-menu'], ['shop-btn', 'shop-menu'], ['emote-btn', 'emote-menu']].map(([button, menu]) => [$(button), $(menu)]);
const lookMenu = $('look-menu');
function closeSheets(except) {
  for (const [button, menu] of sheets) {
    if (menu === except) continue;
    menu.classList.add('hidden');
    button.setAttribute('aria-expanded', 'false');
  }
}
for (const [button, menu] of sheets) {
  button.addEventListener('click', () => {
    const open = menu.classList.contains('hidden');
    if (open) setChat(false);
    closeSheets(menu);
    menu.classList.toggle('hidden', !open);
    button.setAttribute('aria-expanded', open);
    button.blur();
  });
}
addEventListener('keydown', (e) => { if (e.code === 'Escape') { closeSheets(); setChat(false); } });
$('scene').addEventListener('pointerdown', () => closeSheets());
document.querySelectorAll('[data-job]').forEach((button) => button.addEventListener('click', () => {
  career.cancel();
  jobs.start(button.dataset.job);
  closeSheets();
  button.blur();
}));
$('job-cancel').addEventListener('click', () => { jobs.cancel(); career.cancel(); });
$('arrest-btn').addEventListener('click', arrest);
addEventListener('keydown', (e) => { if (e.code === 'KeyG' && !e.repeat && !e.target.matches('input') && currentUser) arrest(); });
$('cine').addEventListener('click', () => game.endCinematic());

document.querySelectorAll('[data-emote]').forEach((button) => button.addEventListener('click', () => {
  game.emote(button.dataset.emote);
  closeSheets();
  button.blur();
}));

// ----- Suara dan grafik -----
const soundButton = $('sound-btn'), gfxButton = $('gfx-btn');
const GFX = { otomatis: 'Otomatis', tinggi: 'Tinggi', hemat: 'Hemat' };
const label = () => {
  soundButton.textContent = `Suara: ${audio.on ? 'nyala' : 'mati'}`;
  gfxButton.textContent = `Grafik: ${GFX[game.quality.mode]}`;
};
soundButton.addEventListener('click', () => { audio.on = !audio.on; label(); soundButton.blur(); });
gfxButton.addEventListener('click', () => {
  const modes = Object.keys(GFX);
  game.quality.set(modes[(modes.indexOf(game.quality.mode) + 1) % modes.length]);
  label();
  gfxButton.blur();
});
label();

const cineButton = $('cine-btn');
const cineLabel = () => { cineButton.textContent = `Adegan sinematik: ${cinema ? 'nyala' : 'mati'}`; };
cineButton.addEventListener('click', () => {
  cinema = !cinema;
  try { localStorage.setItem('asterra-sinema', cinema ? 'nyala' : 'mati'); } catch { /* tidak tersimpan */ }
  cineLabel();
  cineButton.blur();
});
cineLabel();

let look = cleanLook();
const swatches = [];
function applyLook(next) {
  look = cleanLook(next);
  game.setLook(look);
  for (const { part, index, button } of swatches) button.classList.toggle('on', look[part] === index);
}
// Pilih sosok (14 model), lalu warna kalau mau diganti dari warna aslinya.
function saveLook(next) {
  applyLook(next);
  supabase.auth.updateUser({ data: { look } });   // tersimpan di akun
}
const modelRows = ['Karakter pria', 'Karakter wanita'].map((label) => {
  const row = document.createElement('div');
  row.className = 'swatch-row model-row';
  row.append(Object.assign(document.createElement('span'), { textContent: label }));
  lookMenu.append(row);
  return row;
});
MODEL_NAMES.forEach((name, index) => {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
  button.addEventListener('click', () => { saveLook({ model: index }); button.blur(); });
  swatches.push({ part: 'model', index, button });
  modelRows[index < 8 ? 0 : 1].append(button);
});
for (const [part, label] of [['shirt', 'Baju'], ['pants', 'Celana'], ['hair', 'Rambut']]) {
  const row = document.createElement('div');
  row.className = 'swatch-row';
  row.append(Object.assign(document.createElement('span'), { textContent: label }));
  [-1, ...PALETTE[part].keys()].forEach((index) => {
    const button = document.createElement('button');
    button.type = 'button';
    if (index < 0) button.textContent = 'Asli';
    else button.style.background = '#' + PALETTE[part][index].toString(16).padStart(6, '0');
    button.setAttribute('aria-label', index < 0 ? `${label} asli` : `${label} ${index + 1}`);
    button.addEventListener('click', () => { saveLook({ ...look, [part]: index }); button.blur(); });
    swatches.push({ part, index, button });
    row.append(button);
  });
  lookMenu.append(row);
}

// ----- Warung: jajan untuk mengisi lapar dan haus -----
const needs = createNeeds({ bars: { lapar: $('bar-lapar'), haus: $('bar-haus') } });
const rupiah = (n) => 'Rp ' + n.toLocaleString('id-ID');
let buying = false;

function updateShop() {
  const { pos, vehicle } = game.info();
  const close = !vehicle && places.some((p) => p.type === 'warung' && Math.hypot(p.x - pos.x, p.z - pos.z) < 4.2);
  $('shop-btn').classList.toggle('hidden', !close);
  if (!close) $('shop-menu').classList.add('hidden');
  else if (needs.tired) $('shop-note').textContent = 'Badan lemas, tidak kuat lari. Makan dan minum dulu.';
}

for (const item of MENU) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'job-option';
  const gives = [item.lapar && `lapar +${item.lapar}`, item.haus && `haus +${item.haus}`].filter(Boolean).join(', ');
  button.append(
    Object.assign(document.createElement('strong'), { textContent: `${item.name}, ${rupiah(item.price)}` }),
    Object.assign(document.createElement('span'), { textContent: `Isi ${gives}` }),
  );
  button.addEventListener('click', async () => {
    if (buying) return;
    buying = true;
    const { data, error } = await supabase.rpc('hz_buy', { p_item: item.id });
    buying = false;
    if (error) {
      $('shop-note').textContent = error.message.includes('not enough money')
        ? 'Uang belum cukup. Ambil kerjaan dulu.' : 'Gagal jajan. Cek internet lalu coba lagi.';
      audio.play('gagal');
      return;
    }
    jobs.showMoney(data);
    needs.consume(item);
    audio.play('makan');
    $('shop-note').textContent = `${item.name} sudah dinikmati.`;
  });
  $('shop-menu').append(button);
}
addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && !e.repeat && !e.target.matches('input') && !$('shop-btn').classList.contains('hidden')) $('shop-btn').click();
});

// ----- Tombol kembali Android (hanya ada di APK) -----
const nativeApp = window.Capacitor?.Plugins?.App;
nativeApp?.addListener('backButton', () => {
  const sheetOpen = sheets.some(([, menu]) => !menu.classList.contains('hidden'));
  if (!$('map-view').classList.contains('hidden')) showMap(false);
  else if (!$('cine').classList.contains('hidden')) game.endCinematic();
  else if (sheetOpen) closeSheets();
  else if (currentUser && !chatPanel.classList.contains('closed')) setChat(false);
  else if (currentUser) $('menu-btn').click();
  else nativeApp.minimizeApp();
});

// ----- Pemain lain (Supabase Realtime broadcast) -----
const sessionId = crypto.randomUUID();
let cityChannel = null;

function joinCity() {
  cityChannel = supabase.channel('arp-city', { config: { presence: { key: sessionId } } });
  cityChannel
    .on('broadcast', { event: 'state' }, ({ payload }) => {
      if (typeof payload?.id !== 'string') return;
      game.updateRemote(payload.id, String(payload.name || 'Player').slice(0, 24), payload);
    })
    .on('presence', { event: 'leave' }, ({ key }) => game.removeRemote(key))
    .subscribe((status) => { if (status === 'SUBSCRIBED') cityChannel.track({ name: playerName }); });
}

setInterval(() => {
  if (cityChannel?.state === 'joined') {
    cityChannel.send({ type: 'broadcast', event: 'state', payload: { id: sessionId, u: currentUser?.id, name: playerName, ...game.getState() } });
  }
  game.dropStale(8000);
  $('online-count').textContent = currentUser ? `${game.remoteCount + 1} pemain di kota` : '';
}, 100);

// ----- Authentication -----
function showSignedIn(user) {
  if (currentUser?.id === user.id) return; // hindari langganan ganda
  currentUser = user;
  playerName = (user.user_metadata?.nickname || user.email?.split('@')[0] || 'Player').trim().slice(0, 24);
  $('player-name').textContent = playerName;
  authPanel.classList.add('hidden');
  gameHud.classList.remove('hidden');
  chatPanel.classList.remove('hidden');
  setChat(false);
  setUnread(0);
  applyLook(user.user_metadata?.look);
  jobs.loadMoney();
  needs.load(user.id);
  career.load();
  game.setSelf(user.id);
  loadChat();
  subscribeToChat();
  joinCity();
}

function showSignedOut() {
  currentUser = null;
  jobs.cancel();
  career?.reset();
  game.endCinematic();
  closeSheets();
  game.setSelf(null);
  $('map-view')?.classList.add('hidden');
  bigMap?.clear();
  authPanel.classList.remove('hidden');
  gameHud.classList.add('hidden');
  chatPanel.classList.add('hidden');
  if (cityChannel) {
    supabase.removeChannel(cityChannel);
    cityChannel = null;
  }
  if (currentChannel) {
    supabase.removeChannel(currentChannel);
    currentChannel = null;
  }
}

let signup = false;
function setMode(next) {
  signup = next;
  $('tab-login').setAttribute('aria-selected', !signup);
  $('tab-signup').setAttribute('aria-selected', signup);
  $('auth-hint').textContent = signup
    ? 'Username 3 sampai 20 huruf, angka, atau _. Catat password kamu, tidak bisa dipulihkan.'
    : 'Akun lama yang daftar pakai email: isi email itu di kolom username.';
  $('password').autocomplete = signup ? 'new-password' : 'current-password';
  $('auth-submit').textContent = signup ? 'Buat akun' : 'Masuk ke kota';
  authMessage.textContent = '';
}
$('tab-login').addEventListener('click', () => setMode(false));
$('tab-signup').addEventListener('click', () => setMode(true));
$('show-password').addEventListener('click', (e) => {
  const show = $('password').type === 'password';
  $('password').type = show ? 'text' : 'password';
  e.currentTarget.textContent = show ? 'Tutup' : 'Lihat';
  e.currentTarget.setAttribute('aria-pressed', show);
});

// Login pakai username. Di Supabase setiap akun tetap butuh email, jadi dibuatkan alamat dalam
// yang tidak pernah dikirimi apa pun. Akun lama (email asli) tetap bisa masuk dengan emailnya.
const toEmail = (name) => (name.includes('@') ? name : `${name.toLowerCase()}@pemain.asterra.invalid`);
const explain = (error) => ({
  'Invalid login credentials': 'Username atau password salah.',
  'Email not confirmed': 'Email belum dikonfirmasi. Cek kotak masuk kamu.',
}[error.message] || `Gagal: ${error.message}`);

async function register(username, password) {
  const { error } = await supabase.functions.invoke('daftar', { body: { username, password } });
  if (!error) return null;
  const detail = await error.context?.json?.().catch(() => null);
  return detail?.error || 'Gagal membuat akun. Cek internet lalu coba lagi.';
}

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const username = $('username').value.trim();
  const password = $('password').value;
  if (signup && !/^[a-z0-9_]{3,20}$/i.test(username)) { authMessage.textContent = 'Username 3 sampai 20 huruf, angka, atau _ (tanpa spasi).'; return; }
  const button = $('auth-submit');
  button.disabled = true;
  authMessage.textContent = signup ? 'Membuat akun...' : 'Sedang masuk...';
  try {
    const failed = signup ? await register(username, password) : null;
    if (failed) authMessage.textContent = failed;
    else {
      const { error } = await supabase.auth.signInWithPassword({ email: toEmail(username), password });
      authMessage.textContent = error ? explain(error) : '';
    }
  } finally {
    button.disabled = false;
  }
});

$('logout-btn').addEventListener('click', async () => {
  await supabase.auth.signOut();
});

supabase.auth.onAuthStateChange((_event, session) => {
  if (session?.user) showSignedIn(session.user);
  else showSignedOut();
  $('boot').classList.add('done'); // sesi sudah diketahui: tutup layar muat
});

// ----- Global chat (Postgres + Realtime) -----
// "/me mengangguk" jadi aksi karakter, "/do pintu terkunci" jadi keterangan adegan.
function roleplay(row) {
  const match = /^\/(me|do)\s+(.+)/is.exec(row.message);
  if (!match) return { line: row.message, bubble: row.message, action: false };
  const [, kind, text] = match;
  const who = row.username || 'Player';
  return kind.toLowerCase() === 'me'
    ? { line: `* ${who} ${text}`, bubble: `* ${text}`, action: true }
    : { line: `* ${text} (( ${who} ))`, bubble: `(( ${text} ))`, action: true };
}

function addChatMessage(row) {
  const empty = chatMessages.querySelector('.chat-empty');
  if (empty) empty.remove();
  if (chatMessages.querySelector('[data-message-id="' + CSS.escape(row.id) + '"]')) return;

  const item = document.createElement('article');
  item.className = 'message';
  item.dataset.messageId = row.id;

  const meta = document.createElement('div');
  meta.className = 'message-meta';
  const name = document.createElement('span');
  name.className = 'message-name';
  name.textContent = row.username || 'Player';
  const time = document.createElement('span');
  time.className = 'message-time';
  time.textContent = new Date(row.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const body = document.createElement('div');
  body.className = 'message-body';
  const said = roleplay(row);
  body.textContent = said.line;
  if (said.action) item.classList.add('action');

  meta.append(name, time);
  item.append(meta, body);
  chatMessages.appendChild(item);
  while (chatMessages.children.length > 80) chatMessages.firstElementChild.remove();
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function loadChat() {
  if (!currentUser) return;
  chatMessages.replaceChildren();
  const { data, error } = await supabase
    .from('global_chat')
    .select('id, username, message, created_at')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) {
    chatStatus.textContent = 'Chat belum bisa dimuat: ' + error.message;
    return;
  }
  (data || []).reverse().forEach(addChatMessage);
  if (!data?.length) {
    const empty = document.createElement('p');
    empty.className = 'chat-empty';
    empty.textContent = 'Belum ada pesan. Sapa pemain lain!';
    chatMessages.appendChild(empty);
  }
}

function subscribeToChat() {
  if (!currentUser) return;
  if (currentChannel) supabase.removeChannel(currentChannel);
  currentChannel = supabase
    .channel('arp-global-chat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'global_chat' }, (payload) => {
      addChatMessage(payload.new);
      game.say(payload.new.user_id, roleplay(payload.new).bubble);
      if (payload.new.user_id !== currentUser?.id) audio.play('pesan');
      if (chatPanel.classList.contains('closed') && payload.new.user_id !== currentUser?.id) setUnread(unread + 1);
    })
    .subscribe((status) => {
      $('chat-count').textContent = status === 'SUBSCRIBED' ? '' : 'Menyambung...';
    });
}

chatForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!currentUser) return;
  const message = chatInput.value.trim();
  if (!message) return;
  chatInput.disabled = true;
  chatStatus.textContent = 'Mengirim...';
  const { error } = await supabase.from('global_chat').insert({
    user_id: currentUser.id,
    username: playerName,
    message
  });
  if (error) chatStatus.textContent = 'Gagal mengirim: ' + error.message;
  else {
    chatInput.value = '';
    chatStatus.textContent = '';
  }
  chatInput.disabled = false;
  chatInput.blur(); // kembali ke kontrol game
});
