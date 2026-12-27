import { createClient } from '@supabase/supabase-js';
import { createGame } from './game.js';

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
const logoutButton = $('logout-btn');

let currentUser = null;
let currentChannel = null;
let playerName = 'Player';

// ----- Game 3D -----
const chatToggle = $('chat-toggle');
const hint = $('action-hint');

function setChat(open, focus = false) {
  chatPanel.classList.toggle('closed', !open);
  if (open && focus) chatInput.focus();
}
chatToggle.addEventListener('click', () => { setChat(chatPanel.classList.contains('closed')); chatToggle.blur(); });
chatInput.addEventListener('keydown', (e) => { if (e.code === 'Escape') chatInput.blur(); });

const game = createGame($('scene'), {
  isActive: () => Boolean(currentUser),
  onChatKey: () => setChat(true, true),
  onHint: (text) => { if (hint.textContent !== text) hint.textContent = text; },
});

// ----- Pemain lain (Supabase Realtime broadcast) -----
const sessionId = crypto.randomUUID();
let cityChannel = null;

function joinCity() {
  cityChannel = supabase.channel('hz-city', { config: { presence: { key: sessionId } } });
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
  $('online-count').textContent = currentUser ? `${game.remoteCount + 1} pemain` : '';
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
  logoutButton.classList.remove('hidden');
  setChat(innerWidth > 900 && innerHeight > 500);
  chatToggle.classList.remove('hidden');
  loadChat();
  subscribeToChat();
  joinCity();
}

function showSignedOut() {
  currentUser = null;
  authPanel.classList.remove('hidden');
  gameHud.classList.add('hidden');
  chatPanel.classList.add('hidden');
  logoutButton.classList.add('hidden');
  chatToggle.classList.add('hidden');
  if (cityChannel) {
    supabase.removeChannel(cityChannel);
    cityChannel = null;
  }
  if (currentChannel) {
    supabase.removeChannel(currentChannel);
    currentChannel = null;
  }
}

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;
  const button = $('login-btn');
  button.disabled = true;
  authMessage.textContent = 'Sedang masuk...';
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  authMessage.textContent = error ? error.message : 'Berhasil masuk.';
  button.disabled = false;
});

$('signup-btn').addEventListener('click', async () => {
  const email = $('email').value.trim();
  const password = $('password').value;
  const nickname = $('nickname').value.trim().slice(0, 24);
  if (!email || password.length < 6 || nickname.length < 1) {
    authMessage.textContent = 'Isi nama karakter, email, dan password minimal 6 karakter.';
    return;
  }
  const button = $('signup-btn');
  button.disabled = true;
  authMessage.textContent = 'Membuat akun...';
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { nickname } }
  });
  if (error) authMessage.textContent = error.message;
  else if (data.session) authMessage.textContent = 'Akun dibuat. Selamat datang!';
  else authMessage.textContent = 'Akun dibuat. Periksa email untuk konfirmasi, lalu masuk.';
  button.disabled = false;
});

logoutButton.addEventListener('click', async () => {
  await supabase.auth.signOut();
});

supabase.auth.onAuthStateChange((_event, session) => {
  if (session?.user) showSignedIn(session.user);
  else showSignedOut();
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
    .channel('hz-global-chat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'global_chat' }, (payload) => {
      addChatMessage(payload.new);
    })
    .subscribe((status) => {
      $('chat-count').textContent = status === 'SUBSCRIBED' ? 'LIVE' : 'CONNECTING';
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
