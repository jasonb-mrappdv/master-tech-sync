import { json } from '../../lib/env';
import { clearSessionCookie } from '../../lib/auth';

export const onRequestPost = () => {
  return json({ ok: true }, { headers: { 'set-cookie': clearSessionCookie() } });
};
