import { AppContext, json } from '../../lib/env';

export const onRequestGet = (ctx: AppContext) => {
  const user = ctx.data.user;
  if (!user) return json({ user: null });
  return json({ user });
};
