import { AppContext, error, json, nowIso } from '../../../lib/env';
import { fromRow, resolveEntity, toRow } from '../../../lib/entities';

const canTouch = (
  entityKey: string,
  user: NonNullable<AppContext['data']['user']>,
  row: Record<string, unknown>
) => {
  if (user.role === 'admin') return true;
  if (entityKey === 'AssistRequest') return row.requester_id === user.id || row.assigned_to_id === user.id;
  // Default: anyone authenticated can view/edit (mastertech + fieldtech)
  return true;
};

const fetchRow = (ctx: AppContext, table: string, id: string) =>
  ctx.env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first<Record<string, unknown>>();

export const onRequestGet = async (ctx: AppContext) => {
  const user = ctx.data.user!;
  const entityKey = ctx.params.entity as string;
  const id = ctx.params.id as string;
  const def = resolveEntity(entityKey);
  if (!def) return error(404, 'unknown_entity');
  const row = await fetchRow(ctx, def.table, id);
  if (!row) return error(404, 'not_found');
  if (!canTouch(entityKey, user, row)) return error(403, 'forbidden');
  return json(fromRow(def, row));
};

export const onRequestPatch = async (ctx: AppContext) => {
  const user = ctx.data.user!;
  const entityKey = ctx.params.entity as string;
  const id = ctx.params.id as string;
  const def = resolveEntity(entityKey);
  if (!def) return error(404, 'unknown_entity');
  const existing = await fetchRow(ctx, def.table, id);
  if (!existing) return error(404, 'not_found');
  if (!canTouch(entityKey, user, existing)) return error(403, 'forbidden');

  let body: Record<string, unknown>;
  try { body = (await ctx.request.json()) as Record<string, unknown>; } catch { return error(400, 'invalid_json'); }

  const partial = def.schema.partial().safeParse(body);
  if (!partial.success) return error(400, 'validation_failed', { issues: partial.error.issues });

  const patch = toRow(def, partial.data as Record<string, unknown>);
  patch.updated_date = nowIso();

  const setSql = Object.keys(patch).map((c) => `${c} = ?`).join(',');
  const values = Object.values(patch).map((v) => v ?? null);
  await ctx.env.DB.prepare(`UPDATE ${def.table} SET ${setSql} WHERE id = ?`).bind(...values, id).run();

  const updated = (await fetchRow(ctx, def.table, id)) as Record<string, unknown>;
  return json(fromRow(def, updated));
};

export const onRequestDelete = async (ctx: AppContext) => {
  const user = ctx.data.user!;
  const entityKey = ctx.params.entity as string;
  const id = ctx.params.id as string;
  const def = resolveEntity(entityKey);
  if (!def) return error(404, 'unknown_entity');
  const existing = await fetchRow(ctx, def.table, id);
  if (!existing) return error(404, 'not_found');
  if (!canTouch(entityKey, user, existing)) return error(403, 'forbidden');

  await ctx.env.DB.prepare(`DELETE FROM ${def.table} WHERE id = ?`).bind(id).run();
  return json({ deleted: id });
};
