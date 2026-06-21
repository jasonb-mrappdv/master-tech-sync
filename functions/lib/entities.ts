import { z } from 'zod';

// Entity registry: maps Base44 entity name (PascalCase) to D1 table,
// field whitelist, and Zod schema for validation.
//
// Schemas derived from actual Base44 API exports (app ID: 6a1c741fd48b351a9eb746ea).
// `id`, `created_*`, `updated_*`, `created_by`, `created_by_id` are managed server-side.

const trim = (v: unknown) => (typeof v === 'string' ? v.trim() : v);

// ── WorkOrder ──
const WorkOrderSchema = z.object({
  customer_name: z.preprocess(trim, z.string().min(1)),
  customer_address: z.string().optional().nullable(),
  customer_city_state_zip: z.string().optional().nullable(),
  customer_phone: z.string().optional().nullable(),
  appliance_type: z.string().optional().nullable(),
  appliance_brand: z.string().optional().nullable(),
  appliance_model: z.string().optional().nullable(),
  appliance_serial: z.string().optional().nullable(),
  scheduled_date: z.string().optional().nullable(),
  scheduled_time: z.string().optional().nullable(),
  status: z.enum(['Upcoming', 'In Progress', 'Completed', 'Cancelled']).optional(),
  priority: z.enum(['Normal', 'Urgent', 'Follow-up']).optional(),
  assigned_field_tech: z.string().optional().nullable(),
  assigned_master_tech: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  checklist: z.array(z.object({
    task: z.string(),
    completed: z.boolean(),
  })).optional().nullable(),
  file_urls: z.array(z.string()).optional().nullable(),
  external_job_id: z.string().optional().nullable(),
  source_software: z.string().optional().nullable(),
  is_sample: z.boolean().optional(),
});

// ── DamageReport ──
const DamageReportSchema = z.object({
  work_order_id: z.string().optional().nullable(),
  work_order_ref: z.string().optional().nullable(),
  customer_name: z.string().optional().nullable(),
  damage_description: z.string().optional().nullable(),
  affected_items: z.string().optional().nullable(),
  severity: z.string().optional().nullable(),
  status: z.string().optional().nullable(),
  root_cause: z.string().optional().nullable(),
  additional_notes: z.string().optional().nullable(),
  photo_urls: z.array(z.string()).optional().nullable(),
  reported_by: z.string().optional().nullable(),
  visit_date: z.string().optional().nullable(),
  notion_page_id: z.string().optional().nullable(),
  is_sample: z.boolean().optional(),
});

// ── LearningReport ──
const LearningReportSchema = z.object({
  work_order_id: z.string().optional().nullable(),
  work_order_ref: z.string().optional().nullable(),
  customer_name: z.string().optional().nullable(),
  appliance_type: z.string().optional().nullable(),
  resolution_summary: z.string().optional().nullable(),
  root_cause: z.string().optional().nullable(),
  steps_taken: z.string().optional().nullable(),
  key_takeaways: z.string().optional().nullable(),
  sent_by: z.string().optional().nullable(),
  sent_to: z.string().optional().nullable(),
  is_read: z.boolean().optional(),
  read_at: z.string().optional().nullable(),
  photo_urls: z.array(z.string()).optional().nullable(),
  is_sample: z.boolean().optional(),
});

// ── AssistRequest ──
const AssistRequestSchema = z.object({
  description: z.preprocess(trim, z.string().min(1)),
  status: z.enum(['Open', 'In Progress', 'Resolved']).optional(),
  requester_id: z.string().optional().nullable(),
  assigned_to_id: z.string().optional().nullable(),
  sent_to: z.string().optional().nullable(),
});

// ── Notification ──
const NotificationSchema = z.object({
  recipient_email: z.string().email(),
  message: z.string().optional().nullable(),
  is_read: z.boolean().optional(),
  related_entity: z.string().optional().nullable(),
  related_id: z.string().optional().nullable(),
});

// ── User (admin-managed profiles; auth data stored separately) ──
const UserSchema = z.object({
  email: z.string().email().optional(),
  role: z.enum(['admin', 'mastertech', 'fieldtech']).optional(),
  name: z.string().optional().nullable(),
});

// ── Entity Registry ──

export type EntityKey =
  | 'WorkOrder'
  | 'DamageReport'
  | 'LearningReport'
  | 'AssistRequest'
  | 'Notification'
  | 'User';

export type EntityDef = {
  table: string;
  schema: z.ZodObject<z.ZodRawShape>;
  jsonFields?: string[];
  boolFields?: string[];
};

export const entities: Record<EntityKey, EntityDef> = {
  WorkOrder:      { table: 'work_orders',       schema: WorkOrderSchema,      jsonFields: ['checklist', 'file_urls'],              boolFields: ['is_sample'] },
  DamageReport:   { table: 'damage_reports',     schema: DamageReportSchema,   jsonFields: ['photo_urls'],                          boolFields: ['is_sample'] },
  LearningReport: { table: 'learning_reports',   schema: LearningReportSchema, jsonFields: ['photo_urls'],                          boolFields: ['is_read', 'is_sample'] },
  AssistRequest:  { table: 'assist_requests',    schema: AssistRequestSchema },
  Notification:   { table: 'notifications',      schema: NotificationSchema,                                                     boolFields: ['is_read'] },
  User:           { table: 'users',              schema: UserSchema },
};

export const resolveEntity = (name: string): EntityDef | null => {
  return (entities as Record<string, EntityDef>)[name] ?? null;
};

// ── Row Transform Helpers ──

export const fromRow = (def: EntityDef, row: Record<string, unknown>) => {
  const out: Record<string, unknown> = { ...row };
  if (def.jsonFields) {
    for (const f of def.jsonFields) {
      if (typeof out[f] === 'string') {
        try { out[f] = JSON.parse(out[f] as string); } catch { out[f] = null; }
      }
    }
  }
  if (def.boolFields) {
    for (const f of def.boolFields) {
      if (out[f] !== null && out[f] !== undefined) out[f] = Boolean(out[f]);
    }
  }
  return out;
};

export const toRow = (def: EntityDef, data: Record<string, unknown>) => {
  const out: Record<string, unknown> = { ...data };
  if (def.jsonFields) {
    for (const f of def.jsonFields) {
      if (Array.isArray(out[f]) || (typeof out[f] === 'object' && out[f] !== null)) {
        out[f] = JSON.stringify(out[f]);
      }
    }
  }
  if (def.boolFields) {
    for (const f of def.boolFields) {
      if (typeof out[f] === 'boolean') out[f] = out[f] ? 1 : 0;
    }
  }
  return out;
};

export const parseSort = (sort: string | null, def: EntityDef): string => {
  if (!sort) return 'created_date DESC';
  const desc = sort.startsWith('-');
  const field = (desc ? sort.slice(1) : sort).trim();
  const allowed = new Set([
    ...Object.keys(def.schema.shape),
    'id', 'created_date', 'updated_date', 'created_by', 'created_by_id',
  ]);
  if (!allowed.has(field)) return 'created_date DESC';
  return `${field} ${desc ? 'DESC' : 'ASC'}`;
};
