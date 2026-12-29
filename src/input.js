// Keyboard, joystick sentuh, dan geser layar untuk memutar kamera.
export const keys = new Set();
export const stick = { x: 0, y: 0 };
export const look = { dx: 0, dy: 0, zoom: 0 };
export const touch = { run: false };
const pressed = new Set();
export const consume = (code) => pressed.delete(code);

const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export function initInput({ canvas, isActive, onChatKey }) {
  const typing = (t) => t instanceof HTMLElement && t.matches('input, textarea, button');

  addEventListener('keydown', (e) => {
    // Jangan rebut tombol saat pemain mengetik.
    if (!isActive() || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyT') { e.preventDefault(); onChatKey(); return; }
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('focusin', (e) => { if (typing(e.target)) keys.clear(); });
  addEventListener('blur', () => keys.clear());

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    document.activeElement?.blur();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    look.dx += e.clientX - drag.x;
    look.dy += e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const end = (e) => { if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { look.zoom += Math.sign(e.deltaY); }, { passive: true });

  const pad = document.getElementById('stick');
  const knob = pad.firstElementChild;
  let stickId = null;
  const move = (e) => {
    const r = pad.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    stick.x = x; stick.y = y;
    knob.style.transform = `translate(${x * 32}px, ${y * 32}px)`;
  };
  const release = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null; stick.x = stick.y = 0; knob.style.transform = '';
  };
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); stickId = e.pointerId; pad.setPointerCapture(e.pointerId); move(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) move(e); });
  pad.addEventListener('pointerup', release);
  pad.addEventListener('pointercancel', release);

  // Tombol tembak ditahan untuk senjata otomatis.
  const fire = document.getElementById('btn-fire');
  fire.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.add('Fire'); fire.setPointerCapture(e.pointerId); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) fire.addEventListener(type, () => keys.delete('Fire'));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousedown', (e) => { if (e.button === 2 && e.target === canvas) keys.add('Fire'); });
  addEventListener('mouseup', (e) => { if (e.button === 2) keys.delete('Fire'); });

  document.getElementById('btn-run').addEventListener('click', (e) => {
    touch.run = !touch.run;
    e.currentTarget.classList.toggle('on', touch.run);
    e.currentTarget.blur();
  });
  for (const [id, code] of [['btn-jump', 'Space'], ['btn-car', 'KeyF'], ['btn-horn', 'KeyH'], ['btn-weapon', 'KeyQ'], ['btn-reload', 'KeyR']]) {
    document.getElementById(id).addEventListener('pointerdown', (e) => { e.preventDefault(); pressed.add(code); });
  }
}
