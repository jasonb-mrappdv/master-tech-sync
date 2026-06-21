// Cloudflare API client — drop-in replacement for the Base44 SDK.
// Mirrors the Base44 SDK surface (xe.auth.*, xe.entities.*, xe.integrations.*)
// so the frontend adaptation requires minimal changes.

const API_BASE = import.meta.env.VITE_API_URL || '/api';

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
export const auth = {
  async me(): Promise<User | null> {
    const res = await fetch(`${API_BASE}/auth/me`, { credentials: 'include' });
    if (!res.ok) return null;
    const { user } = await res.json();
    return user;
  },

  async login(email: string, password: string): Promise<{ user: User }> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'login_failed');
    }
    return res.json();
  },

  async register(email: string, password: string, name?: string): Promise<{ user: User }> {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password, name }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'register_failed');
    }
    return res.json();
  },

  async logout(): Promise<void> {
    await fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include' });
  },

  async forgotPassword(email: string): Promise<{ ok: boolean }> {
    const res = await fetch(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    return res.json();
  },

  async resetPassword(token: string, password: string): Promise<{ ok: boolean }> {
    const res = await fetch(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    return res.json();
  },

  async isAuthenticated(): Promise<boolean> {
    const user = await auth.me();
    return !!user;
  },

  redirectToLogin(returnUrl?: string): void {
    const url = returnUrl
      ? `/Login?return=${encodeURIComponent(returnUrl)}`
      : '/Login';
    window.location.href = url;
  },

  setToken(_token: string): void {
    // No-op: we use HttpOnly cookies, not localStorage tokens
  },
};

// ---------------------------------------------------------------------------
// Entities (generic CRUD)
// ---------------------------------------------------------------------------
type EntityName = 'WorkOrder' | 'DamageReport' | 'LearningReport' | 'AssistRequest' | 'Notification' | 'User';

function entityApi(entity: EntityName) {
  const base = `${API_BASE}/entities/${entity}`;

  return {
    async list(params?: { sort?: string; limit?: number; search?: string }): Promise<any[]> {
      const url = new URL(base, window.location.origin);
      if (params?.sort) url.searchParams.set('sort', params.sort);
      if (params?.limit) url.searchParams.set('limit', String(params.limit));
      if (params?.search) url.searchParams.set('search', params.search);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error(`${entity}.list failed`);
      return res.json();
    },

    async get(id: string): Promise<any> {
      const res = await fetch(`${base}/${id}`, { credentials: 'include' });
      if (!res.ok) throw new Error(`${entity}.get failed`);
      return res.json();
    },

    async create(data: Record<string, unknown>): Promise<any> {
      const res = await fetch(base, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || `${entity}.create failed`);
      }
      return res.json();
    },

    async update(id: string, data: Record<string, unknown>): Promise<any> {
      const res = await fetch(`${base}/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(`${entity}.update failed`);
      return res.json();
    },

    async delete(id: string): Promise<{ deleted: string }> {
      const res = await fetch(`${base}/${id}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error(`${entity}.delete failed`);
      return res.json();
    },

    async filter(query: Record<string, unknown>, opts?: { sort?: string; limit?: number }): Promise<any[]> {
      const res = await fetch(`${base}/filter`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ query, ...opts }),
      });
      if (!res.ok) throw new Error(`${entity}.filter failed`);
      return res.json();
    },
  };
}

export const entities = {
  WorkOrder: entityApi('WorkOrder'),
  DamageReport: entityApi('DamageReport'),
  LearningReport: entityApi('LearningReport'),
  AssistRequest: entityApi('AssistRequest'),
  Notification: entityApi('Notification'),
  User: entityApi('User'),
};

// ---------------------------------------------------------------------------
// Integrations
// ---------------------------------------------------------------------------
export const integrations = {
  Core: {
    async UploadFile({ file }: { file: File }): Promise<{ file_url: string }> {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`${API_BASE}/files/upload`, {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      if (!res.ok) throw new Error('UploadFile failed');
      const { url } = await res.json();
      return { file_url: url };
    },
  },
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface User {
  id: string;
  email: string;
  role: 'admin' | 'mastertech' | 'fieldtech';
  name: string | null;
}
