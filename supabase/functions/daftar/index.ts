// Pendaftaran pakai username. Dijalankan di server Supabase, jadi kunci admin tidak pernah ada di game.
// Akun dibuat langsung aktif dengan alamat dalam yang tidak pernah dikirimi email.
import { createClient } from 'npm:@supabase/supabase-js@2.80.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Rem sederhana: paling banyak 5 pendaftaran per alamat internet per jam.
const recent = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  const list = (recent.get(ip) || []).filter((t) => now - t < 3_600_000);
  list.push(now);
  recent.set(ip, list);
  return list.length > 5;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Metode tidak didukung.' });

  const body = await req.json().catch(() => null);
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!/^[a-z0-9_]{3,20}$/i.test(username)) return reply(400, { error: 'Username 3 sampai 20 huruf, angka, atau _.' });
  if (password.length < 6 || password.length > 72) return reply(400, { error: 'Password minimal 6 karakter.' });

  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'tanpa-alamat';
  if (tooMany(ip)) return reply(429, { error: 'Terlalu banyak pendaftaran. Coba lagi nanti.' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await admin.auth.admin.createUser({
    email: `${username.toLowerCase()}@pemain.asterra.invalid`,
    password,
    email_confirm: true,
    user_metadata: { nickname: username },
  });
  if (!error) return reply(200, { ok: true });
  if (error.code === 'email_exists' || /already/i.test(error.message)) return reply(409, { error: 'Username sudah dipakai. Pilih yang lain.' });
  console.error('daftar gagal', error.code, error.message);
  return reply(500, { error: 'Gagal membuat akun. Coba lagi.' });
});
