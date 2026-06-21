import { AppContext, error, json, newId, nowIso } from '../../lib/env';
import { hashPassword, signJWT, sessionCookie } from '../../lib/auth';

export const onRequestPost = async (ctx: AppContext) => {
  let body: { email?: string; password?: string; name?: string };
  try { body = await ctx.request.json(); } catch { return error(400, 'invalid_json'); }

  if (!body.email || !body.password) return error(400, 'email_and_password_required');

  const email = body.email.toLowerCase().trim();

  // Check existing
  const existing = await ctx.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) return error(409, 'email_already_registered');

  const id = newId();
  const now = nowIso();
  const hash = await hashPassword(body.password);

  await ctx.env.DB.prepare(
    'INSERT INTO users (id, email, password_hash, name, role, created_date, updated_date) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(id, email, hash, body.name || null, 'fieldtech', now, now).run();

  const jwt = await signJWT(
    { sub: id, email, role: 'fieldtech', name: body.name || null },
    ctx.env.JWT_SECRET
  );

  return json(
    { user: { id, email, role: 'fieldtech', name: body.name || null } },
    { status: 201, headers: { 'set-cookie': sessionCookie(jwt) } }
  );
};
