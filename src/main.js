import { createClient } from '@supabase/supabase-js';
import { createGame } from './game.js';
import { createJobs } from './jobs.js';
import { createMinimap } from './minimap.js';
import { PALETTE, cleanLook } from './models.js';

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

const game = createGame($('scene'), {
  onFrame: (dt) => {
    if (!currentUser || !jobs) return;
    jobs.update(dt);
    mapTimer -= dt;
    if (mapTimer <= 0) { mapTimer = 0.06; drawMap(jobs.target); }
  },
  isActive: () => Boolean(currentUser),
  onSpeed: (kmh) => {
    $('speed').classList.toggle('hidden', kmh === null);
    if (kmh !== null) $('speed').firstElementChild.textContent = kmh;
  },
  onChatKey: () => setChat(true, true),
  onHint: (text) => { if (hint.textContent !== text) hint.textContent = text; },
});

jobs = createJobs({
  supabase, game,
  ui: { money: $('money'), payout: $('payout'), bar: $('job-bar'), arrow: $('job-arrow'), status: $('job-status'), cancel: $('job-cancel') },
});
drawMap = createMinimap($('minimap'), game);

// ----- Panel kerja, baju, dan menu -----
const sheets = [['job-btn', 'job-menu'], ['look-btn', 'look-menu'], ['menu-btn', 'main-menu']].map(([button, menu]) => [$(button), $(menu)]);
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
  jobs.start(button.dataset.job);
  closeSheets();
  button.blur();
}));
$('job-cancel').addEventListener('click', () => jobs.cancel());

let look = cleanLook();
const swatches = [];
function applyLook(next) {
  look = cleanLook(next);
  game.setLook(look);
  for (const { part, index, button } of swatches) button.classList.toggle('on', look[part] === index);
}
for (const [part, label] of [['shirt', 'Baju'], ['pants', 'Celana'], ['hair', 'Rambut']]) {
  const row = document.createElement('div');
  row.className = 'swatch-row';
  row.append(Object.assign(document.createElement('span'), { textContent: label }));
  PALETTE[part].forEach((color, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.background = '#' + color.toString(16).padStart(6, '0');
    button.setAttribute('aria-label', `${label} ${index + 1}`);
    button.addEventListener('click', () => {
      applyLook({ ...look, [part]: index });
      button.blur();
      supabase.auth.updateUser({ data: { look } });   // tersimpan di akun
    });
    swatches.push({ part, index, button });
    row.append(button);
  });
  lookMenu.append(row);
}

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
    cityChannel.send({ type: 'broadcast', event: 'state', payload: { id: sessionId, name: playerName, ...game.getState() } });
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
  loadChat();
  subscribeToChat();
  joinCity();
}

function showSignedOut() {
  currentUser = null;
  jobs.cancel();
  closeSheets();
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
  $('nickname-field').classList.toggle('hidden', !signup);
  $('nickname').required = signup;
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

const explain = (error) => ({
  'Invalid login credentials': 'Email atau password salah.',
  'Email not confirmed': 'Email belum dikonfirmasi. Cek kotak masuk kamu.',
  'User already registered': 'Email ini sudah terdaftar. Pilih Masuk.',
}[error.message] || `Gagal: ${error.message}`);

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;
  const nickname = $('nickname').value.trim().slice(0, 24);
  if (signup && !nickname) { authMessage.textContent = 'Isi nama karakter dulu.'; return; }
  const button = $('auth-submit');
  button.disabled = true;
  authMessage.textContent = signup ? 'Membuat akun...' : 'Sedang masuk...';
  const { data, error } = signup
    ? await supabase.auth.signUp({ email, password, options: { data: { nickname } } })
    : await supabase.auth.signInWithPassword({ email, password });
  if (error) authMessage.textContent = explain(error);
  else if (signup && !data.session) authMessage.textContent = 'Akun dibuat. Konfirmasi lewat email, lalu masuk.';
  else authMessage.textContent = '';
  button.disabled = false;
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
  body.textContent = row.message;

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
