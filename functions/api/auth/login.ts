import { AppContext, error, json } from '../../lib/env';
import { getUserFromRequest, signJWT, verifyPassword, sessionCookie } from '../../lib/auth';

export const onRequestPost = async (ctx: AppContext) => {
  // If already logged in, return current user
  const existing = await getUserFromRequest(ctx.request, ctx.env);
  if (existing) return json({ user: existing });

  let body: { email?: string; password?: string };
  try { body = await ctx.request.json(); } catch { return error(400, 'invalid_json'); }

  if (!body.email || !body.password) return error(400, 'email_and_password_required');

  const row = await ctx.env.DB.prepare('SELECT * FROM users WHERE email = ?')
    .bind(body.email.toLowerCase().trim())
    .first<{ id: string; email: string; password_hash: string; role: string; name: string | null }>();

  if (!row) return error(401, 'invalid_credentials');

  const ok = await verifyPassword(body.password, row.password_hash);
  if (!ok) return error(401, 'invalid_credentials');

  const jwt = await signJWT(
    { sub: row.id, email: row.email, role: row.role as 'admin' | 'mastertech' | 'fieldtech', name: row.name },
    ctx.env.JWT_SECRET
  );

  return json(
    { user: { id: row.id, email: row.email, role: row.role, name: row.name } },
    { headers: { 'set-cookie': sessionCookie(jwt) } }
  );
};
