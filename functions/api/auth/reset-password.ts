import { AppContext, error, json, nowIso } from '../../lib/env';
import { hashPassword } from '../../lib/auth';

export const onRequestPost = async (ctx: AppContext) => {
  let body: { token?: string; password?: string };
  try { body = await ctx.request.json(); } catch { return error(400, 'invalid_json'); }
  if (!body.token || !body.password) return error(400, 'token_and_password_required');

  const email = await ctx.env.SESSIONS.get(`reset:${body.token}`);
  if (!email) return error(400, 'invalid_or_expired_token');

  const hash = await hashPassword(body.password);
  const now = nowIso();
  await ctx.env.DB.prepare('UPDATE users SET password_hash = ?, updated_date = ? WHERE email = ?')
    .bind(hash, now, email).run();

  await ctx.env.SESSIONS.delete(`reset:${body.token}`);
  return json({ ok: true });
};
