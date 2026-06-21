import { AppContext, error, json, newId, nowIso } from '../../lib/env';

// Stores a reset token in KV with 1-hour TTL.
// In production, you'd send an email. For now, returns the token for testing.
export const onRequestPost = async (ctx: AppContext) => {
  let body: { email?: string };
  try { body = await ctx.request.json(); } catch { return error(400, 'invalid_json'); }
  if (!body.email) return error(400, 'email_required');

  const email = body.email.toLowerCase().trim();
  const user = await ctx.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (!user) return json({ ok: true }); // Don't reveal whether email exists

  const token = crypto.randomUUID();
  await ctx.env.SESSIONS.put(`reset:${token}`, email, { expirationTtl: 3600 });

  // TODO: send email with reset link containing the token
  return json({ ok: true, reset_token: token }); // Remove reset_token in production
};
