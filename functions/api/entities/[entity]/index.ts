import { AppContext, error, json, newId, nowIso } from '../../../lib/env';
import { entities, fromRow, parseSort, resolveEntity, toRow } from '../../../lib/entities';

const scopeWhere = (entityKey: string, user: NonNullable<AppContext['data']['user']>) => {
  if (user.role === 'admin') return { sql: '', params: [] as unknown[] };
  // Field techs see work orders assigned to them
  if (entityKey === 'WorkOrder' && user.role === 'fieldtech') {
    return { sql: "WHERE (assigned_field_tech = ? OR assigned_master_tech = ?)", params: [user.email, user.email] };
  }
  if (entityKey === 'AssistRequest') {
    return { sql: "WHERE (requester_id = ? OR assigned_to_id = ?)", params: [user.id, user.id] };
  }
  // Default: all records (for mastertech in most entities)
  return { sql: '', params: [] };
};

export const onRequestGet = async (ctx: AppContext) => {
  const user = ctx.data.user!;
  const entityKey = ctx.params.entity as string;
  const def = resolveEntity(entityKey);
  if (!def) return error(404, 'unknown_entity');

  const url = new URL(ctx.request.url);
  const sort = url.searchParams.get('sort');
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '500', 10) || 500, 1000);
  const search = url.searchParams.get('search');

  const { sql: whereSql, params } = scopeWhere(entityKey, user);
  let where = whereSql;
  const allParams = [...params];

  if (search && entityKey === 'WorkOrder') {
    const searchTerm = `%${search}%`;
    const prefix = where ? 'AND' : 'WHERE';
    where = `${where} ${prefix} (customer_name LIKE ? OR appliance_type LIKE ? OR appliance_brand LIKE ? OR appliance_model LIKE ? OR work_order_ref LIKE ?)`;
    allParams.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }

  if (search && entityKey === 'DamageReport') {
    const st = `%${search}%`;
    const pfx = where ? 'AND' : 'WHERE';
    where = `${where} ${pfx} (title LIKE ? OR description LIKE ?)`;
    allParams.push(st, st);
  }

  const sortSql = parseSort(sort, def);
  const stmt = ctx.env.DB.prepare(
    `SELECT * FROM ${def.table} ${where} ORDER BY ${sortSql} LIMIT ?`
  ).bind(...allParams, limit);
  const { results } = await stmt.all<Record<string, unknown>>();
  return json(results.map((r) => fromRow(def, r)));
};

export const onRequestPost = async (ctx: AppContext) => {
  const user = ctx.data.user!;
  const entityKey = ctx.params.entity as string;
  const def = resolveEntity(entityKey);
  if (!def) return error(404, 'unknown_entity');

  if (entityKey === 'User' && user.role !== 'admin') return error(403, 'forbidden');

  let body: Record<string, unknown>;
  try { body = (await ctx.request.json()) as Record<string, unknown>; } catch { return error(400, 'invalid_json'); }

  const parsed = def.schema.safeParse(body);
  if (!parsed.success) return error(400, 'validation_failed', { issues: parsed.error.issues });

  const row = toRow(def, parsed.data as Record<string, unknown>);
  const id = newId();
  const now = nowIso();
  row.id = id;
  row.created_by = user.id;
  row.created_date = now;
  row.updated_date = now;

  const cols = Object.keys(row);
  const placeholders = cols.map(() => '?').join(',');
  const values = cols.map((c) => row[c] ?? null);
  await ctx.env.DB.prepare(`INSERT INTO ${def.table} (${cols.join(',')}) VALUES (${placeholders})`).bind(...values).run();

  const created = await ctx.env.DB.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  return json(fromRow(def, created!), { status: 201 });
};

export const _ = entities;
