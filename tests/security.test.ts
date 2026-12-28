import { EventEmitter } from 'events';
import { PassThrough } from 'stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pushTransport } from '../server/push.ts';

type TableName =
  | 'events'
  | 'registrations'
  | 'announcements'
  | 'team_members'
  | 'team_members_public'
  | 'sponsors'
  | 'site_settings'
  | 'contact_messages'
  | 'organizers'
  | 'audit_logs'
  | 'push_subscriptions'
  | 'rate_limits';

interface MockDbState {
  events: Record<string, unknown>[];
  registrations: Record<string, unknown>[];
  announcements: Record<string, unknown>[];
  team_members: Record<string, unknown>[];
  sponsors: Record<string, unknown>[];
  site_settings: Record<string, unknown>[];
  contact_messages: Record<string, unknown>[];
  organizers: Record<string, unknown>[];
  audit_logs: Record<string, unknown>[];
  push_subscriptions: Record<string, unknown>[];
  rate_limits: Map<string, { count: number; reset_at: number }>;
  passwords: Map<string, string>;
  invitedEmails: { email: string; redirectTo?: string }[];
  signedOutUserIds: string[];
  bannedUsers: Map<string, string>;
  storageObjects: Map<string, Buffer>;
  turnstileShouldPass: boolean;
  nextIds: Record<string, number>;
}

const mockState = vi.hoisted((): MockDbState => ({
  events: [],
  registrations: [],
  announcements: [],
  team_members: [],
  sponsors: [],
  site_settings: [],
  contact_messages: [],
  organizers: [],
  audit_logs: [],
  push_subscriptions: [],
  rate_limits: new Map(),
  passwords: new Map(),
  invitedEmails: [],
  signedOutUserIds: [],
  bannedUsers: new Map(),
  storageObjects: new Map(),
  turnstileShouldPass: true,
  nextIds: {
    registrations: 100,
    announcements: 100,
    team_members: 100,
    sponsors: 100,
    contact_messages: 100,
    audit_logs: 100,
    push_subscriptions: 100,
  },
}));

function getTableRows(table: TableName): Record<string, unknown>[] {
  if (table === 'team_members_public') {
    return mockState.team_members.map((row) => ({
      id: row.id,
      group_type: row.group_type,
      name: row.name,
      role: row.role,
      dept: row.dept,
      image: row.image,
      email: row.email,
      phone: row.show_phone ? row.phone : '',
      instagram: row.instagram,
      linkedin: row.linkedin,
      sort_order: row.sort_order,
    }));
  }
  return (mockState as unknown as Record<string, Record<string, unknown>[]>)[table] || [];
}

function setTableRows(table: TableName, rows: Record<string, unknown>[]) {
  (mockState as unknown as Record<string, Record<string, unknown>[]>)[table] = rows;
}

function createQueryBuilder(table: TableName) {
  let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  let payload: Record<string, unknown> | Record<string, unknown>[] | null = null;
  let headOnly = false;
  let wantCount = false;
  let wantSingle = false;
  let wantMaybeSingle = false;
  let limitVal: number | null = null;
  let rangeVal: [number, number] | null = null;
  const orderBys: { col: string; asc: boolean }[] = [];
  const filters: ((row: Record<string, unknown>) => boolean)[] = [];

  const run = async () => {
    let rows = getTableRows(table);

    if (op === 'insert' && payload) {
      const items = Array.isArray(payload) ? payload : [payload];
      const inserted = items.map((item) => {
        const nextId = (mockState.nextIds[table] ?? 1) + 1;
        mockState.nextIds[table] = nextId;
        const copy: Record<string, unknown> = {
          id: item.id ?? nextId,
          created_at: item.created_at ?? new Date().toISOString(),
          ...item,
        };
        rows.push(copy);
        return copy;
      });
      return formatResult(inserted);
    }

    if (op === 'upsert' && payload) {
      const items = Array.isArray(payload) ? payload : [payload];
      const upserted: Record<string, unknown>[] = [];
      for (const item of items) {
        const keyCol =
          table === 'organizers' ? 'user_id' : table === 'push_subscriptions' ? 'endpoint' : 'id';
        const idx = rows.findIndex((r) => r[keyCol] === item[keyCol]);
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...item };
          upserted.push(rows[idx]);
        } else {
          const nextId = (mockState.nextIds[table] ?? 1) + 1;
          mockState.nextIds[table] = nextId;
          const copy = { id: item.id ?? nextId, created_at: new Date().toISOString(), ...item };
          rows.push(copy);
          upserted.push(copy);
        }
      }
      return formatResult(upserted);
    }

    let matched = rows.filter((r) => filters.every((fn) => fn(r)));

    if (op === 'update' && payload) {
      const updatedRows: Record<string, unknown>[] = [];
      for (const row of matched) {
        Object.assign(row, payload);
        updatedRows.push({ ...row });
      }
      return formatResult(updatedRows);
    }

    if (op === 'delete') {
      const remaining = rows.filter((r) => !filters.every((fn) => fn(r)));
      setTableRows(table, remaining);
      return formatResult(matched);
    }

    // select
    matched = matched.map((r) => ({ ...r }));
    for (let i = orderBys.length - 1; i >= 0; i -= 1) {
      const { col, asc } = orderBys[i];
      matched.sort((a, b) => {
        const va = a[col];
        const vb = b[col];
        if (va === vb) return 0;
        if (va === undefined || va === null) return 1;
        if (vb === undefined || vb === null) return -1;
        return (va < vb ? -1 : 1) * (asc ? 1 : -1);
      });
    }

    const totalCount = matched.length;
    if (rangeVal) {
      matched = matched.slice(rangeVal[0], rangeVal[1] + 1);
    } else if (limitVal !== null) {
      matched = matched.slice(0, limitVal);
    }

    if (headOnly) {
      return { data: null, count: totalCount, error: null };
    }
    return formatResult(matched, wantCount ? totalCount : undefined);
  };

  function formatResult(resultRows: Record<string, unknown>[], countVal?: number) {
    if (wantSingle) {
      if (resultRows.length === 0) {
        return { data: null, count: countVal ?? null, error: { message: 'Row not found' } };
      }
      return { data: resultRows[0], count: countVal ?? null, error: null };
    }
    if (wantMaybeSingle) {
      return { data: resultRows[0] ?? null, count: countVal ?? null, error: null };
    }
    return { data: resultRows, count: countVal ?? resultRows.length, error: null };
  }

  const builder: Record<string, unknown> = {
    select: (_cols?: string, opts?: { count?: string; head?: boolean }) => {
      if (opts?.head) headOnly = true;
      if (opts?.count === 'exact') wantCount = true;
      return builder;
    },
    insert: (data: Record<string, unknown> | Record<string, unknown>[]) => {
      op = 'insert';
      payload = data;
      return builder;
    },
    update: (data: Record<string, unknown>) => {
      op = 'update';
      payload = data;
      return builder;
    },
    upsert: (data: Record<string, unknown> | Record<string, unknown>[]) => {
      op = 'upsert';
      payload = data;
      return builder;
    },
    delete: () => {
      op = 'delete';
      return builder;
    },
    eq: (col: string, val: unknown) => {
      filters.push((r) => r[col] === val);
      return builder;
    },
    neq: (col: string, val: unknown) => {
      filters.push((r) => r[col] !== val);
      return builder;
    },
    is: (col: string, val: unknown) => {
      filters.push((r) => (r[col] ?? null) === val);
      return builder;
    },
    in: (col: string, vals: unknown[]) => {
      filters.push((r) => vals.includes(r[col]));
      return builder;
    },
    or: () => builder,
    order: (col: string, opts?: { ascending?: boolean }) => {
      orderBys.push({ col, asc: opts?.ascending !== false });
      return builder;
    },
    limit: (n: number) => {
      limitVal = n;
      return builder;
    },
    range: (from: number, to: number) => {
      rangeVal = [from, to];
      return builder;
    },
    single: () => {
      wantSingle = true;
      return builder;
    },
    maybeSingle: () => {
      wantMaybeSingle = true;
      return builder;
    },
    then: (onFulfilled: (val: unknown) => unknown, onRejected?: (err: unknown) => unknown) =>
      run().then(onFulfilled, onRejected),
  };

  return builder;
}

vi.mock('../server/supabase.ts', async () => {
  const actual = await vi.importActual<typeof import('../server/supabase.ts')>('../server/supabase.ts');
  const mockClient = {
    from: (table: TableName) => createQueryBuilder(table),
    storage: {
      from: (bucket: string) => ({
        upload: async (objectPath: string, data: Buffer) => {
          mockState.storageObjects.set(`${bucket}/${objectPath}`, Buffer.from(data));
          return { data: { path: objectPath }, error: null };
        },
        createSignedUploadUrl: async (objectPath: string) => ({
          data: {
            signedUrl: `https://mock-storage.local/${bucket}/${objectPath}?token=signed-tok`,
            token: 'signed-tok',
            path: objectPath,
          },
          error: null,
        }),
        createSignedUrl: async (objectPath: string) => ({
          data: { signedUrl: `https://mock-storage.local/dl/${bucket}/${objectPath}` },
          error: null,
        }),
        download: async (objectPath: string) => {
          const buf = mockState.storageObjects.get(`${bucket}/${objectPath}`);
          if (!buf) return { data: null, error: { message: 'Object not found' } };
          return { data: new Blob([new Uint8Array(buf)]), error: null };
        },
        remove: async (paths: string[]) => {
          for (const p of paths) mockState.storageObjects.delete(`${bucket}/${p}`);
          return { data: [], error: null };
        },
      }),
    },
    rpc: async (fn: string, params: { p_key: string; p_max: number; p_window_seconds: number }) => {
      if (fn !== 'check_rate_limit') return { data: null, error: { message: 'unknown rpc' } };
      const now = Date.now();
      const existing = mockState.rate_limits.get(params.p_key);
      if (!existing || existing.reset_at <= now) {
        const entry = { count: 1, reset_at: now + params.p_window_seconds * 1000 };
        mockState.rate_limits.set(params.p_key, entry);
        return { data: [{ allowed: true, current_count: 1 }], error: null };
      }
      if (existing.count >= params.p_max) {
        return { data: [{ allowed: false, current_count: existing.count }], error: null };
      }
      existing.count += 1;
      return { data: [{ allowed: true, current_count: existing.count }], error: null };
    },
    auth: {
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const stored = mockState.passwords.get(email.toLowerCase());
        const org = mockState.organizers.find((o) => o.email === email.toLowerCase());
        if (!stored || stored !== password || !org) {
          return { data: { user: null }, error: { message: 'Invalid login credentials' } };
        }
        return { data: { user: { id: org.user_id, email: org.email } }, error: null };
      },
      admin: {
        createUser: async ({
          email,
          password,
        }: {
          email: string;
          password: string;
        }) => {
          const userId = `uid-created-${mockState.passwords.size + 1}`;
          mockState.passwords.set(email.toLowerCase(), password);
          return { data: { user: { id: userId, email: email.toLowerCase() } }, error: null };
        },
        inviteUserByEmail: async (email: string, opts?: { redirectTo?: string }) => {
          const userId = `uid-invited-${mockState.invitedEmails.length + 1}`;
          mockState.invitedEmails.push({ email, redirectTo: opts?.redirectTo });
          return { data: { user: { id: userId, email } }, error: null };
        },
        updateUserById: async (uid: string, attrs: { password?: string; ban_duration?: string }) => {
          const org = mockState.organizers.find((o) => o.user_id === uid);
          if (org && attrs.password) {
            mockState.passwords.set(String(org.email), attrs.password);
          }
          if (attrs.ban_duration) {
            mockState.bannedUsers.set(uid, attrs.ban_duration);
          }
          return { data: { user: { id: uid } }, error: null };
        },
        signOut: async (uid: string) => {
          mockState.signedOutUserIds.push(uid);
          return { error: null };
        },
      },
      getUser: async (token: string) => {
        if (token === 'valid-invite-token') {
          const invited = mockState.organizers.find((o) => String(o.user_id).startsWith('uid-invited-'));
          if (invited) return { data: { user: { id: invited.user_id, email: invited.email } }, error: null };
        }
        return { data: { user: null }, error: { message: 'Invalid token' } };
      },
    },
  };

  return {
    ...actual,
    supabaseAdmin: mockClient,
    supabasePublic: mockClient,
  };
});

vi.mock('../server/turnstile.ts', async () => {
  const actual = await vi.importActual<typeof import('../server/turnstile.ts')>('../server/turnstile.ts');
  return {
    ...actual,
    verifyTurnstileToken: async (token: string) => {
      if (!actual.getTurnstileSecretKey()) {
        return { success: false, error: 'Human verification (Cloudflare Turnstile) is not configured on the server.' };
      }
      if (!token || !mockState.turnstileShouldPass || token === 'bad-token') {
        return { success: false, error: 'Verification check failed or expired. Please try again.' };
      }
      return { success: true };
    },
  };
});

import { createApiApp } from '../server/api.ts';
import { getSessionSecret, signOrganizerToken } from '../server/auth.ts';

interface DispatchResponse {
  status: number;
  headers: Record<string, string | string[]>;
  text: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

function sendAppRequest(
  app: ReturnType<typeof createApiApp>,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options?: {
    body?: Record<string, unknown>;
    headers?: Record<string, string>;
  }
): Promise<DispatchResponse> {
  return new Promise((resolve, reject) => {
    const reqStream = new PassThrough();
    const normalizedHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(options?.headers || {})) {
      normalizedHeaders[k.toLowerCase()] = v;
    }

    let rawBody = '';
    if (options?.body !== undefined) {
      rawBody = JSON.stringify(options.body);
      normalizedHeaders['content-type'] = 'application/json';
      normalizedHeaders['content-length'] = String(Buffer.byteLength(rawBody));
    }

    const mockSocket = Object.assign(new PassThrough(), { remoteAddress: '127.0.0.1' });
    mockSocket.end();

    const req = Object.assign(reqStream, {
      method,
      url: path,
      originalUrl: path,
      headers: normalizedHeaders,
      socket: mockSocket,
      connection: mockSocket,
    });

    const responseHeaders: Record<string, string | string[]> = {};
    const chunks: Buffer[] = [];
    const resEmitter = new EventEmitter();
    let statusCode = 200;

    const res = Object.assign(resEmitter, {
      statusCode: 200,
      headersSent: false,
      locals: {} as Record<string, unknown>,
      setHeader(name: string, value: string | string[]) {
        responseHeaders[name.toLowerCase()] = value;
      },
      getHeader(name: string) {
        return responseHeaders[name.toLowerCase()];
      },
      get(name: string) {
        return responseHeaders[name.toLowerCase()];
      },
      removeHeader(name: string) {
        delete responseHeaders[name.toLowerCase()];
      },
      writeHead(code: number, hdrs?: Record<string, string | string[]>) {
        statusCode = code;
        this.statusCode = code;
        if (hdrs) {
          for (const [k, v] of Object.entries(hdrs)) {
            responseHeaders[k.toLowerCase()] = v;
          }
        }
        return this;
      },
      write(chunk: Buffer | string) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        return true;
      },
      end(chunk?: Buffer | string) {
        if (chunk !== undefined) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        statusCode = this.statusCode || statusCode;
        this.headersSent = true;
        const text = Buffer.concat(chunks).toString('utf8');
        let parsed: unknown = null;
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch {
          parsed = text;
        }
        resolve({ status: statusCode, headers: responseHeaders, text, body: parsed });
      },
    });

    try {
      if (rawBody) {
        reqStream.write(rawBody);
      }
      reqStream.end();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (app as any)(req, res);
    } catch (err) {
      reject(err);
    }
  });
}

function seedDefaultFixtures() {
  mockState.events = [
    {
      slug: 'classical-vocal-solo',
      code: 'MUS01',
      serial_no: 1,
      title: 'Classical Vocal Solo',
      category: 'Music',
      category_slug: 'music',
      participation_type: 'Solo',
      min_team_size: 1,
      max_team_size: 1,
      max_accompanists: 2,
      allotted_minutes: 8,
      schedule_date: 'To Be Announced',
      schedule_time: 'NLTC, I.Sc.',
      phase: 'Phase 2 (Stage & Auditions)',
      venue: 'Swatantrata Bhawan',
      image: '/img/events/classical_vocal.jpeg',
      short_description: 'Hindustani or Carnatic solo classical vocal presentation.',
      extra_field_label: 'Style',
      extra_field_options: ['Hindustani', 'Carnatic'],
      accompaniment_label: '',
      accompaniment_options: [],
      rules: ['Valid BHU ID card required.'],
      registration_open: true,
    },
  ];
  mockState.registrations = [
    {
      id: 1,
      registration_code: 'AAK27-MUS01-ABC1',
      event_slug: 'classical-vocal-solo',
      event_title: 'Classical Vocal Solo',
      category: 'Music',
      full_name: 'Existing Student',
      email: 'existing@bhu.ac.in',
      phone: '9876543210',
      enrollment_no: '452101',
      department: 'Physics',
      course_year: 'B.Sc. Year 2',
      participation_mode: 'Solo',
      team_name: '',
      team_members: [],
      entry_details: '',
      accompaniment: '',
      attendance: 'Pending',
      score: '',
      created_at: new Date().toISOString(),
    },
  ];
  mockState.announcements = [];
  mockState.team_members = [
    {
      id: 1,
      group_type: 'students',
      name: 'Hidden Phone Coordinator',
      role: 'Coordinator',
      dept: 'Physics',
      image: '/img/logo.png',
      email: '',
      phone: '9876500001',
      show_phone: false,
      instagram: '',
      linkedin: '',
      sort_order: 1,
    },
    {
      id: 2,
      group_type: 'students',
      name: 'Visible Phone Coordinator',
      role: 'Coordinator',
      dept: 'Chemistry',
      image: '/img/logo.png',
      email: '',
      phone: '9876500002',
      show_phone: true,
      instagram: '',
      linkedin: '',
      sort_order: 2,
    },
    {
      id: 3,
      group_type: 'core',
      name: 'Core Team Member',
      role: 'Core Team',
      dept: 'Mathematics',
      image: '/img/logo.png',
      email: '',
      phone: '',
      show_phone: false,
      instagram: '',
      linkedin: '',
      sort_order: 3,
    },
  ];
  mockState.sponsors = [];
  mockState.site_settings = [];
  mockState.contact_messages = [];
  mockState.organizers = [
    {
      user_id: 'uid-super-1',
      email: 'super@bhu.ac.in',
      full_name: 'Root Superadmin',
      role: 'superadmin',
      disabled: false,
      token_version: 1,
      invited_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      user_id: 'uid-admin-1',
      email: 'coord@bhu.ac.in',
      full_name: 'Event Coordinator',
      role: 'admin',
      disabled: false,
      token_version: 1,
      invited_by: 'uid-super-1',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
  mockState.passwords = new Map([
    ['super@bhu.ac.in', 'SuperSecurePass!2027'],
    ['coord@bhu.ac.in', 'CoordSecurePass!2027'],
  ]);
  mockState.audit_logs = [];
  mockState.push_subscriptions = [];
  mockState.rate_limits = new Map();
  mockState.invitedEmails = [];
  mockState.signedOutUserIds = [];
  mockState.bannedUsers = new Map();
  mockState.storageObjects = new Map();
  mockState.turnstileShouldPass = true;
}

describe('Phase 1 Security & Access Controls', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://test-local.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      SUPABASE_SECRET_KEY: 'sb_secret_test',
      SESSION_SECRET: 'test-session-secret-with-more-than-32-chars',
      VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
      TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
    };
    seedDefaultFixtures();
  });

  it('removes public /api/admin/bootstrap takeover endpoint completely', async () => {
    const app = createApiApp();
    const res = await sendAppRequest(app, 'POST', '/api/admin/bootstrap', {
      body: {
        role: 'superadmin',
        passcode: 'attacker-passcode-1234',
      },
    });
    expect(res.status).toBe(404);
  });

  it('fails closed in production when SESSION_SECRET or Turnstile keys are absent', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.SESSION_SECRET;
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.VITE_TURNSTILE_SITE_KEY;

    expect(getSessionSecret()).toBeNull();
    expect(() =>
      signOrganizerToken({ userId: 'u1', email: 'a@bhu.ac.in', role: 'admin', tokenVersion: 1 })
    ).toThrow(/SESSION_SECRET/i);

    const app = createApiApp();
    const statusRes = await sendAppRequest(app, 'GET', '/api/admin/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.configured).toBe(false);
    expect(statusRes.body.missingConfig).toContain('SESSION_SECRET');
    expect(statusRes.body.missingConfig).toContain('TURNSTILE_SECRET_KEY');

    const loginRes = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'super@bhu.ac.in',
        password: 'SuperSecurePass!2027',
        turnstileToken: 'tok',
      },
    });
    expect(loginRes.status).toBe(503);

    const overviewRes = await sendAppRequest(app, 'GET', '/api/admin/overview', {
      headers: { Authorization: 'Bearer forged.token' },
    });
    expect(overviewRes.status).toBe(503);
  });

  it('enforces Supabase organizer login, blocks disabled accounts, and invalidates sessions on disable/password change', async () => {
    const app = createApiApp();

    const adminLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'coord@bhu.ac.in',
        password: 'CoordSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(adminLogin.status).toBe(200);
    const coordToken = adminLogin.body.token as string;
    expect(adminLogin.body.user.role).toBe('admin');

    const superLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'super@bhu.ac.in',
        password: 'SuperSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(superLogin.status).toBe(200);
    const superToken = superLogin.body.token as string;

    // Coordinator can access /api/admin/overview while active
    const okOverview = await sendAppRequest(app, 'GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${coordToken}` },
    });
    expect(okOverview.status).toBe(200);

    // Superadmin disables coordinator -> immediate session invalidation
    const disableRes = await sendAppRequest(app, 'PATCH', '/api/superadmin/organizers/uid-admin-1', {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { disabled: true },
    });
    expect(disableRes.status).toBe(200);
    expect(mockState.signedOutUserIds).toContain('uid-admin-1');

    const afterDisableOverview = await sendAppRequest(app, 'GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${coordToken}` },
    });
    expect(afterDisableOverview.status).toBe(401);

    const disabledLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'coord@bhu.ac.in',
        password: 'CoordSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(disabledLogin.status).toBe(403);

    // Password change invalidates existing token via token_version increment
    const pwRes = await sendAppRequest(app, 'POST', '/api/admin/account/change-password', {
      headers: { Authorization: `Bearer ${superToken}` },
      body: {
        currentPassword: 'SuperSecurePass!2027',
        newPassword: 'BrandNewSuperPassword!2027',
      },
    });
    expect(pwRes.status).toBe(200);
    expect(pwRes.body.signedOut).toBe(true);

    const staleSuperReq = await sendAppRequest(app, 'GET', '/api/superadmin/system', {
      headers: { Authorization: `Bearer ${superToken}` },
    });
    expect(staleSuperReq.status).toBe(401);
  });

  it('blocks admins from every superadmin action even on direct API calls, and restricts audit logs to superadmin', async () => {
    const app = createApiApp();

    const adminLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'coord@bhu.ac.in',
        password: 'CoordSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    const adminToken = adminLogin.body.token as string;
    const authHeader = { Authorization: `Bearer ${adminToken}` };

    const forbiddenCalls = [
      sendAppRequest(app, 'GET', '/api/superadmin/organizers', { headers: authHeader }),
      sendAppRequest(app, 'POST', '/api/superadmin/organizers/invite', {
        headers: authHeader,
        body: { email: 'new@bhu.ac.in', fullName: 'New Org', role: 'admin' },
      }),
      sendAppRequest(app, 'PATCH', '/api/superadmin/organizers/uid-super-1', {
        headers: authHeader,
        body: { disabled: true },
      }),
      sendAppRequest(app, 'GET', '/api/superadmin/audit-logs', { headers: authHeader }),
      sendAppRequest(app, 'POST', '/api/superadmin/events/bulk-toggle', {
        headers: authHeader,
        body: { registrationOpen: true },
      }),
      sendAppRequest(app, 'PATCH', '/api/superadmin/settings', {
        headers: authHeader,
        body: { datesBadge: 'Hack' },
      }),
      sendAppRequest(app, 'DELETE', '/api/admin/registrations/1', { headers: authHeader }),
      sendAppRequest(app, 'DELETE', '/api/admin/events/classical-vocal-solo', {
        headers: authHeader,
      }),
    ];

    const responses = await Promise.all(forbiddenCalls);
    for (const r of responses) {
      expect(r.status).toBe(403);
    }

    // Superadmin can invite, export CSV, update records, and read audit logs
    const superLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'super@bhu.ac.in',
        password: 'SuperSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    const superToken = superLogin.body.token as string;

    const inviteRes = await sendAppRequest(app, 'POST', '/api/superadmin/organizers/invite', {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { email: 'invited.coord@bhu.ac.in', fullName: 'Invited Coord', role: 'admin' },
    });
    expect(inviteRes.status).toBe(201);
    expect(mockState.invitedEmails[0].email).toBe('invited.coord@bhu.ac.in');

    const csvRes = await sendAppRequest(app, 'GET', '/api/admin/registrations.csv', {
      headers: authHeader,
    });
    expect(csvRes.status).toBe(200);

    const logsRes = await sendAppRequest(app, 'GET', '/api/superadmin/audit-logs', {
      headers: { Authorization: `Bearer ${superToken}` },
    });
    expect(logsRes.status).toBe(200);
    const actions = (logsRes.body.logs as { action: string }[]).map((l) => l.action);
    expect(actions).toContain('organizer.invite');
    expect(actions).toContain('registration.export_csv');
  });

  it('enforces Cloudflare Turnstile and @bhu.ac.in validation on registration without requiring email OTP', async () => {
    const app = createApiApp();

    const basePayload = {
      eventSlug: 'classical-vocal-solo',
      fullName: 'Ananya Mishra',
      email: 'ananya@bhu.ac.in',
      phone: '9876543210',
      enrollmentNo: '452142',
      department: 'Physics',
      courseYear: 'B.Sc. Year 2',
      participationMode: 'Solo',
      teamName: '',
      teamMembers: [],
      turnstileToken: 'ok-token',
    };

    // Reject missing or failed Cloudflare Turnstile token
    const missingTurnstile = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: { ...basePayload, turnstileToken: '' },
    });
    expect(missingTurnstile.status).toBe(400);

    const badTurnstile = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: { ...basePayload, turnstileToken: 'bad-token' },
    });
    expect(badTurnstile.status).toBe(400);

    // Reject non-BHU email even with valid Turnstile token
    const nonBhuRes = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: { ...basePayload, email: 'student@gmail.com' },
    });
    expect(nonBhuRes.status).toBe(400);

    // Valid Turnstile + @bhu.ac.in saves registration directly
    const validRes = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: basePayload,
    });
    expect(validRes.status).toBe(201);
    expect(validRes.body.registration.registrationCode).toMatch(/^AAK27-MUS01-/);
  });

  it('does not block student B when student A hits rate limits from the same campus IP', async () => {
    const app = createApiApp();
    const sharedCampusIp = '103.55.10.2';

    // Exhaust per-email contact rate limit (max 5 per 15 min) for student A
    for (let i = 0; i < 5; i += 1) {
      const r = await sendAppRequest(app, 'POST', '/api/contact', {
        headers: { 'x-forwarded-for': sharedCampusIp },
        body: {
          name: 'Student A',
          email: 'studenta@bhu.ac.in',
          subject: 'Schedule Question',
          message: 'Asking about reporting time.',
          turnstileToken: 'ok-token',
        },
      });
      expect(r.status).toBe(201);
    }

    const blockedA = await sendAppRequest(app, 'POST', '/api/contact', {
      headers: { 'x-forwarded-for': sharedCampusIp },
      body: {
        name: 'Student A',
        email: 'studenta@bhu.ac.in',
        subject: 'Another Question',
        message: 'Checking rate limits.',
        turnstileToken: 'ok-token',
      },
    });
    expect(blockedA.status).toBe(429);

    // Student B on the exact same campus IP still submits cleanly
    const allowedB = await sendAppRequest(app, 'POST', '/api/registrations', {
      headers: { 'x-forwarded-for': sharedCampusIp },
      body: {
        eventSlug: 'classical-vocal-solo',
        fullName: 'Student B',
        email: 'studentb@bhu.ac.in',
        phone: '9876543211',
        enrollmentNo: '452188',
        department: 'Chemistry',
        courseYear: 'B.Sc. Year 2',
        participationMode: 'Solo',
        teamName: '',
        teamMembers: [],
        turnstileToken: 'ok-token',
      },
    });
    expect(allowedB.status).toBe(201);
  });

  it('hides team phone numbers in public API unless show_phone is true, while exposing them to organizers', async () => {
    const app = createApiApp();

    const pubRes = await sendAppRequest(app, 'GET', '/api/team');
    expect(pubRes.status).toBe(200);
    const students = pubRes.body.students as { name: string; phone: string }[];
    const hidden = students.find((m) => m.name === 'Hidden Phone Coordinator');
    const visible = students.find((m) => m.name === 'Visible Phone Coordinator');

    expect(hidden?.phone).toBe('');
    expect(visible?.phone).toBe('9876500002');

    // Authenticated organizer sees full phone + showPhone flag
    const adminLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'coord@bhu.ac.in',
        password: 'CoordSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    const adminTeamRes = await sendAppRequest(app, 'GET', '/api/admin/team', {
      headers: { Authorization: `Bearer ${adminLogin.body.token}` },
    });
    expect(adminTeamRes.status).toBe(200);
    const adminHidden = (
      adminTeamRes.body.members as { name: string; phone: string; showPhone: boolean }[]
    ).find((m) => m.name === 'Hidden Phone Coordinator');
    expect(adminHidden?.phone).toBe('9876500001');
    expect(adminHidden?.showPhone).toBe(false);
  });

  it('allows superadmin to directly create admins, scope their access limits/wings, and reset their passwords', async () => {
    const app = createApiApp();

    const superLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'super@bhu.ac.in',
        password: 'SuperSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(superLogin.status).toBe(200);
    const superToken = superLogin.body.token as string;

    // Directly create a Dance-only coordinator without CSV export or Inbox access
    const createRes = await sendAppRequest(app, 'POST', '/api/superadmin/organizers', {
      headers: { Authorization: `Bearer ${superToken}` },
      body: {
        fullName: 'Dance Coordinator',
        email: 'dance.coord@bhu.ac.in',
        password: 'DanceCoordPass!2027',
        role: 'admin',
        permissions: {
          canViewRegistrations: true,
          canExportCsv: false,
          canEditAttendanceScore: true,
          canToggleEvents: true,
          canManageAnnouncements: false,
          canManageInbox: false,
          allowedCategories: ['Dance'],
        },
      },
    });
    expect(createRes.status).toBe(201);
    const createdUserId = createRes.body.organizer.userId as string;

    // Sign in immediately with created password
    const coordLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'dance.coord@bhu.ac.in',
        password: 'DanceCoordPass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(coordLogin.status).toBe(200);
    const coordToken = coordLogin.body.token as string;
    const coordHeaders = { Authorization: `Bearer ${coordToken}` };

    // Blocked on CSV export, announcements, inbox, and Music category (allowed only Dance)
    expect((await sendAppRequest(app, 'GET', '/api/admin/registrations.csv', { headers: coordHeaders })).status).toBe(403);
    expect((await sendAppRequest(app, 'GET', '/api/admin/announcements', { headers: coordHeaders })).status).toBe(403);
    expect((await sendAppRequest(app, 'GET', '/api/admin/contacts', { headers: coordHeaders })).status).toBe(403);
    expect(
      (await sendAppRequest(app, 'PATCH', '/api/admin/events/classical-vocal-solo', {
        headers: coordHeaders,
        body: { registrationOpen: false },
      })).status
    ).toBe(403);
    expect(
      (await sendAppRequest(app, 'PATCH', '/api/admin/registrations/1', {
        headers: coordHeaders,
        body: { attendance: 'Present' },
      })).status
    ).toBe(403);

    // Music registrations filtered out from Dance-only coordinator list
    const regsRes = await sendAppRequest(app, 'GET', '/api/admin/events-with-registrations', {
      headers: coordHeaders,
    });
    expect(regsRes.status).toBe(200);
    expect(regsRes.body.totalRegistrations).toBe(0);

    // Superadmin updates Dance coordinator's password -> terminates old session and activates new password
    const resetRes = await sendAppRequest(
      app,
      'PATCH',
      `/api/superadmin/organizers/${createdUserId}`,
      {
        headers: { Authorization: `Bearer ${superToken}` },
        body: {
          newPassword: 'UpdatedDancePass!2027',
          permissions: {
            canViewRegistrations: true,
            canExportCsv: true,
            canEditAttendanceScore: true,
            canToggleEvents: true,
            canManageAnnouncements: true,
            canManageInbox: true,
            allowedCategories: [],
          },
        },
      }
    );
    expect(resetRes.status).toBe(200);

    // Old coordinator session invalidated
    const staleReq = await sendAppRequest(app, 'GET', '/api/admin/overview', {
      headers: coordHeaders,
    });
    expect(staleReq.status).toBe(401);

    // Old password rejected, new password works with updated permissions
    const oldPwLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'dance.coord@bhu.ac.in',
        password: 'DanceCoordPass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(oldPwLogin.status).toBe(401);

    const newPwLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'dance.coord@bhu.ac.in',
        password: 'UpdatedDancePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(newPwLogin.status).toBe(200);
    expect(newPwLogin.body.user.permissions.canExportCsv).toBe(true);
    expect(newPwLogin.body.user.permissions.allowedCategories).toEqual([]);
  });

  it('allows only superadmins to validate and persist team member reordering', async () => {
    const app = createApiApp();

    // Unauthenticated rejected
    const anonRes = await sendAppRequest(app, 'PUT', '/api/admin/team/reorder', {
      body: { groupType: 'students', orderedIds: [2, 1] },
    });
    expect(anonRes.status).toBe(401);

    // Regular admin rejected
    const adminLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'coord@bhu.ac.in',
        password: 'CoordSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(adminLogin.status).toBe(200);
    const adminRes = await sendAppRequest(app, 'PUT', '/api/admin/team/reorder', {
      headers: { Authorization: `Bearer ${adminLogin.body.token}` },
      body: { groupType: 'students', orderedIds: [2, 1] },
    });
    expect(adminRes.status).toBe(403);

    // Superadmin login
    const superLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'super@bhu.ac.in',
        password: 'SuperSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(superLogin.status).toBe(200);
    const superHeaders = { Authorization: `Bearer ${superLogin.body.token}` };

    // Reject invalid payloads (empty, duplicate, unknown ID, mismatched groupType)
    expect(
      (await sendAppRequest(app, 'PUT', '/api/admin/team/reorder', {
        headers: superHeaders,
        body: { groupType: 'students', orderedIds: [] },
      })).status
    ).toBe(400);
    expect(
      (await sendAppRequest(app, 'PUT', '/api/admin/team/reorder', {
        headers: superHeaders,
        body: { groupType: 'students', orderedIds: [1, 1] },
      })).status
    ).toBe(400);
    expect(
      (await sendAppRequest(app, 'PUT', '/api/admin/team/reorder', {
        headers: superHeaders,
        body: { groupType: 'students', orderedIds: [999, 1] },
      })).status
    ).toBe(400);
    expect(
      (await sendAppRequest(app, 'PUT', '/api/admin/team/reorder', {
        headers: superHeaders,
        body: { groupType: 'web', orderedIds: [2, 1] },
      })).status
    ).toBe(400);

    // Valid superadmin reorder persists and reflects immediately on public /api/team
    const okRes = await sendAppRequest(app, 'PUT', '/api/admin/team/reorder', {
      headers: superHeaders,
      body: { groupType: 'students', orderedIds: [2, 1] },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.ok).toBe(true);
    expect((okRes.body.members as { id: number }[]).map((m) => m.id)).toEqual([2, 1, 3]);

    const publicTeamRes = await sendAppRequest(app, 'GET', '/api/team');
    expect(publicTeamRes.status).toBe(200);
    expect((publicTeamRes.body.students as { id: number; name: string }[]).map((m) => m.id)).toEqual([
      2, 1,
    ]);
    expect((publicTeamRes.body.core as { id: number; name: string }[]).map((m) => m.id)).toEqual([3]);
    expect(mockState.audit_logs.some((log) => log.action === 'team.reorder')).toBe(true);
  });

  it('validates and stores accompanists for both Solo and Group events while enforcing maxAccompanists', async () => {
    const app = createApiApp();
    mockState.events.push(
      {
        slug: 'group-vocal-indian',
        code: 'MUS07',
        serial_no: 7,
        title: 'Group Vocal Music: Indian',
        category: 'Music',
        category_slug: 'music',
        participation_type: 'Group',
        min_team_size: 2,
        max_team_size: 6,
        max_accompanists: 2,
        allotted_minutes: 10,
        schedule_date: 'To Be Announced',
        schedule_time: '',
        phase: 'Phase 2 (Stage & Auditions)',
        venue: 'Swatantrata Bhawan',
        image: '/img/events/groupsong.jpg',
        short_description: 'Indian group singing.',
        extra_field_label: '',
        extra_field_options: [],
        accompaniment_label: '',
        accompaniment_options: [],
        rules: [],
        registration_open: true,
      },
      {
        slug: 'essay-hindi',
        code: 'LIT01',
        serial_no: 20,
        title: 'Essay Writing: Hindi',
        category: 'Literary',
        category_slug: 'literary',
        participation_type: 'Solo',
        min_team_size: 1,
        max_team_size: 1,
        max_accompanists: 0,
        allotted_minutes: 60,
        schedule_date: 'To Be Announced',
        schedule_time: '',
        phase: 'Phase 1',
        venue: 'LT',
        image: '/img/events/essay.png',
        short_description: 'Essay.',
        extra_field_label: '',
        extra_field_options: [],
        accompaniment_label: '',
        accompaniment_options: [],
        rules: [],
        registration_open: true,
      }
    );

    const basePayload = {
      fullName: 'Aarav Sharma',
      phone: '9876543211',
      enrollmentNo: '452110',
      department: 'Department of Physics',
      courseYear: 'B.Sc. Year 2',
      turnstileToken: 'ok-token',
    };

    // Reject non-6-digit participant enrollment number
    const badParticipantRoll = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...basePayload,
        eventSlug: 'classical-vocal-solo',
        email: 'aarav0@bhu.ac.in',
        enrollmentNo: '2425ISC010',
      },
    });
    expect(badParticipantRoll.status).toBe(400);

    // Solo event allows up to max_accompanists (2 in fixture) and rejects 3
    const tooManySolo = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...basePayload,
        eventSlug: 'classical-vocal-solo',
        email: 'aarav1@bhu.ac.in',
        accompanists: [
          { name: 'Rohan', enrollmentNo: '452121', role: 'Tabla' },
          { name: 'Mohit', enrollmentNo: '452122', role: 'Harmonium' },
          { name: 'Karan', enrollmentNo: '452123', role: 'Tanpura' },
        ],
      },
    });
    expect(tooManySolo.status).toBe(400);

    // Event with max_accompanists = 0 rejects accompanists
    const disallowed = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...basePayload,
        eventSlug: 'essay-hindi',
        email: 'aarav2@bhu.ac.in',
        accompanists: [{ name: 'Helper Name', enrollmentNo: '452199', role: 'Helper' }],
      },
    });
    expect(disallowed.status).toBe(400);

    // Reject accompanist missing or non-6-digit BHU Enrollment No. (compulsory across all events)
    const missingRoll = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...basePayload,
        eventSlug: 'classical-vocal-solo',
        email: 'aarav2b@bhu.ac.in',
        accompanists: [{ name: 'Priya Singh', enrollmentNo: '', role: 'Harmonium' }],
      },
    });
    expect(missingRoll.status).toBe(400);

    const alphaRoll = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...basePayload,
        eventSlug: 'classical-vocal-solo',
        email: 'aarav2d@bhu.ac.in',
        accompanists: [{ name: 'Priya Singh', enrollmentNo: '2425ISC022', role: 'Harmonium' }],
      },
    });
    expect(alphaRoll.status).toBe(400);

    // Reject accompanist missing Full Name
    const missingName = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...basePayload,
        eventSlug: 'group-vocal-indian',
        email: 'aarav2c@bhu.ac.in',
        participationMode: 'Group',
        teamName: 'Kashi Swara',
        teamMembers: ['Neha Gupta'],
        accompanists: [{ name: '', enrollmentNo: '452122', role: 'Harmonium' }],
      },
    });
    expect(missingName.status).toBe(400);

    // Valid Solo registration with 2 accompanists (both name & 6-digit enrollment compulsory)
    const soloOk = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...basePayload,
        eventSlug: 'classical-vocal-solo',
        email: 'aarav3@bhu.ac.in',
        accompanists: [
          { name: 'Rohan Verma', enrollmentNo: '452121', role: 'Tabla' },
          { name: 'Priya Singh', enrollmentNo: '452122', role: 'Harmonium' },
        ],
      },
    });
    expect(soloOk.status).toBe(201);
    expect(soloOk.body.registration.accompaniment).toBe(
      'Rohan Verma (452121 · Tabla); Priya Singh (452122 · Harmonium)'
    );

    // Valid Group registration with both teammates AND accompanists
    const groupOk = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...basePayload,
        eventSlug: 'group-vocal-indian',
        email: 'aarav4@bhu.ac.in',
        participationMode: 'Group',
        teamName: 'Kashi Swara',
        teamMembers: ['Neha Gupta', 'Saurabh Tiwari'],
        accompanists: [{ name: 'Vikram Patel', enrollmentNo: '452188', role: 'Flute' }],
      },
    });
    expect(groupOk.status).toBe(201);
    expect(groupOk.body.registration.teamMembers).toEqual(['Neha Gupta', 'Saurabh Tiwari']);
    expect(groupOk.body.registration.accompaniment).toBe('Vikram Patel (452188 · Flute)');
  });

  it('allows authorized organizers to update individual event registration form settings and rejects invalid limits', async () => {
    const app = createApiApp();
    const superLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'super@bhu.ac.in',
        password: 'SuperSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(superLogin.status).toBe(200);
    const superHeaders = { Authorization: `Bearer ${superLogin.body.token}` };

    // Reject invalid limits (maxAccompanists > 15, Group minTeamSize < 2, maxTeamSize < minTeamSize)
    expect(
      (await sendAppRequest(app, 'PATCH', '/api/admin/events/classical-vocal-solo', {
        headers: superHeaders,
        body: { maxAccompanists: 99 },
      })).status
    ).toBe(400);
    expect(
      (await sendAppRequest(app, 'PATCH', '/api/admin/events/classical-vocal-solo', {
        headers: superHeaders,
        body: { participationType: 'Group', minTeamSize: 1, maxTeamSize: 4 },
      })).status
    ).toBe(400);
    expect(
      (await sendAppRequest(app, 'PATCH', '/api/admin/events/classical-vocal-solo', {
        headers: superHeaders,
        body: { participationType: 'Group', minTeamSize: 5, maxTeamSize: 3 },
      })).status
    ).toBe(400);

    // Valid update converts Solo event limits + accompanists + rules cleanly
    const patchRes = await sendAppRequest(app, 'PATCH', '/api/admin/events/classical-vocal-solo', {
      headers: superHeaders,
      body: {
        participationType: 'Group',
        minTeamSize: 3,
        maxTeamSize: 5,
        maxAccompanists: 4,
        allottedMinutes: 12,
        rules: ['Updated rule 1', 'Updated rule 2'],
      },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.event.participationType).toBe('Group');
    expect(patchRes.body.event.minTeamSize).toBe(3);
    expect(patchRes.body.event.maxTeamSize).toBe(5);
    expect(patchRes.body.event.maxAccompanists).toBe(4);
    expect(patchRes.body.event.allottedMinutes).toBe(12);
    expect(patchRes.body.event.rules).toEqual(['Updated rule 1', 'Updated rule 2']);
  });

  it('requires Instagram ID + valid photo for Face of the Fest, uploads to Drive webhook, and allows admin photo download with participant name', async () => {
    const app = createApiApp();
    mockState.events.push({
      slug: 'face-of-the-fest',
      code: 'MSC01',
      serial_no: 35,
      title: 'Face of the Fest',
      category: 'Miscellaneous',
      category_slug: 'miscellaneous',
      participation_type: 'Solo',
      min_team_size: 1,
      max_team_size: 1,
      max_accompanists: 0,
      allotted_minutes: null,
      schedule_date: 'To Be Announced',
      schedule_time: 'Online Self-Portrait',
      phase: 'Finale Week (Grand Finals)',
      venue: 'Online Contest',
      image: '/img/gallery/2027/16.jpg',
      short_description: 'Online self-portrait competition.',
      extra_field_label: '',
      extra_field_options: [],
      accompaniment_label: '',
      accompaniment_options: [],
      rules: [],
      registration_open: true,
    });

    const validJpegBase64 = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0xff,
      0xd9,
    ]).toString('base64');

    const baseFacePayload = {
      eventSlug: 'face-of-the-fest',
      fullName: 'Ananya Mishra',
      email: 'ananya.face@bhu.ac.in',
      phone: '9876543210',
      enrollmentNo: '452189',
      department: 'Department of Chemistry',
      courseYear: 'B.Sc. Year 2',
      turnstileToken: 'ok-token',
    };

    // Missing Instagram ID rejected
    expect(
      (await sendAppRequest(app, 'POST', '/api/registrations', {
        body: {
          ...baseFacePayload,
          instagramId: '',
          photo: { dataUrl: `data:image/jpeg;base64,${validJpegBase64}` },
        },
      })).status
    ).toBe(400);

    // Invalid non-image bytes rejected
    expect(
      (await sendAppRequest(app, 'POST', '/api/registrations', {
        body: {
          ...baseFacePayload,
          instagramId: '@ananya_isc',
          photo: {
            dataUrl: `data:image/jpeg;base64,${Buffer.from('not-a-real-image-file').toString('base64')}`,
          },
        },
      })).status
    ).toBe(400);

    // Configure Google Drive webhook and spy on outgoing Drive upload request
    process.env.GOOGLE_DRIVE_WEBHOOK_URL = 'https://script.google.com/macros/s/test-webhook/exec';
    process.env.GOOGLE_DRIVE_WEBHOOK_SECRET = 'drive-hook-secret';
    let capturedDrivePayload: Record<string, unknown> | null = null;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const targetUrl = String(input);
      if (targetUrl === process.env.GOOGLE_DRIVE_WEBHOOK_URL) {
        const parsed = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        if (parsed.action === 'download') {
          return new Response(
            JSON.stringify({ ok: true, base64Data: validJpegBase64, mimeType: 'image/jpeg' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        capturedDrivePayload = parsed;
        return new Response(
          JSON.stringify({
            ok: true,
            fileId: 'drive-file-123',
            webViewLink: 'https://drive.google.com/file/d/drive-file-123/view',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch in test: ${targetUrl}`);
    });

    const adminLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
      body: {
        email: 'coord@bhu.ac.in',
        password: 'CoordSecurePass!2027',
        turnstileToken: 'ok-token',
      },
    });
    expect(adminLogin.status).toBe(200);

    try {
      const okRes = await sendAppRequest(app, 'POST', '/api/registrations', {
        body: {
          ...baseFacePayload,
          instagramId: 'ananya_isc',
          photo: { dataUrl: `data:image/jpeg;base64,${validJpegBase64}` },
        },
      });
      expect(okRes.status).toBe(201);
      expect(okRes.body.registration.instagramId).toBe('@ananya_isc');
      expect(okRes.body.registration.hasPhoto).toBe(true);
      expect(okRes.body.registration.driveFileUrl).toBe(
        'https://drive.google.com/file/d/drive-file-123/view'
      );
      expect(capturedDrivePayload).not.toBeNull();
      expect(capturedDrivePayload!.folderId).toBe('1Xzc2yGe2k4AAOHGwV50hK97ILiFaSkym');
      expect(String(capturedDrivePayload!.filename)).toMatch(
        /^Ananya_Mishra_452189_AAK27-MSC01-[A-Z0-9]+\.jpg$/
      );

      // Temporary Supabase Storage object automatically removed once Drive save succeeds
      expect(mockState.storageObjects.size).toBe(0);

      const savedRow = mockState.registrations.find(
        (r) => r.email === 'ananya.face@bhu.ac.in'
      ) as { id: number; photo_storage_path: string; drive_file_id: string };
      expect(savedRow).toBeDefined();
      expect(savedRow.photo_storage_path).toBe('');
      expect(savedRow.drive_file_id).toBe('drive-file-123');

      // Unauthenticated download rejected
      expect(
        (await sendAppRequest(app, 'GET', `/api/admin/registrations/${savedRow.id}/photo`)).status
      ).toBe(401);

      // ?mode=url returns direct Drive download link
      const driveMetaRes = await sendAppRequest(
        app,
        'GET',
        `/api/admin/registrations/${savedRow.id}/photo?mode=url`,
        { headers: { Authorization: `Bearer ${adminLogin.body.token}` } }
      );
      expect(driveMetaRes.status).toBe(200);
      expect(driveMetaRes.body.source).toBe('drive');
      expect(driveMetaRes.body.directUrl).toBe(
        'https://drive.google.com/uc?export=download&id=drive-file-123'
      );

      // Regular organizer downloads photo from Drive named after participant
      const dlRes = await sendAppRequest(
        app,
        'GET',
        `/api/admin/registrations/${savedRow.id}/photo`,
        { headers: { Authorization: `Bearer ${adminLogin.body.token}` } }
      );
      expect(dlRes.status).toBe(200);
      expect(dlRes.headers['content-type']).toBe('image/jpeg');
      expect(String(dlRes.headers['content-disposition'])).toMatch(
        /^attachment; filename="Ananya_Mishra_452189_AAK27-MSC01-[A-Z0-9]+\.jpg"$/
      );
    } finally {
      fetchSpy.mockRestore();
      delete process.env.GOOGLE_DRIVE_WEBHOOK_URL;
      delete process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
    }

    // Direct signed upload handles >4 MB uncompressed original photo without compressing it
    const largeRawJpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
      Buffer.alloc(4_500_000, 0xab),
      Buffer.from([0xff, 0xd9]),
    ]);
    const initRes = await sendAppRequest(app, 'POST', '/api/registrations/photo-upload-url', {
      body: {
        eventSlug: 'face-of-the-fest',
        fullName: 'Riya Verma',
        email: 'riya.face@bhu.ac.in',
        enrollmentNo: '452190',
        mimeType: 'image/jpeg',
        fileSize: largeRawJpeg.length,
      },
    });
    expect(initRes.status).toBe(200);
    expect(initRes.body.directUploadAvailable).toBe(true);
    mockState.storageObjects.set(`face-of-the-fest/${initRes.body.storagePath}`, largeRawJpeg);

    const directOkRes = await sendAppRequest(app, 'POST', '/api/registrations', {
      body: {
        ...baseFacePayload,
        fullName: 'Riya Verma',
        email: 'riya.face@bhu.ac.in',
        enrollmentNo: '452190',
        instagramId: '@riya_isc',
        photoStoragePath: initRes.body.storagePath,
        photoProofToken: initRes.body.proofToken,
      },
    });
    expect(directOkRes.status).toBe(201);
    expect(directOkRes.body.registration.registrationCode).toBe(initRes.body.registrationCode);
    expect(directOkRes.body.registration.hasPhoto).toBe(true);
    const riyaRow = mockState.registrations.find((r) => r.email === 'riya.face@bhu.ac.in') as {
      id: number;
    };
    const riyaUrlRes = await sendAppRequest(
      app,
      'GET',
      `/api/admin/registrations/${riyaRow.id}/photo?mode=url`,
      { headers: { Authorization: `Bearer ${adminLogin.body.token}` } }
    );
    expect(riyaUrlRes.status).toBe(200);
    expect(riyaUrlRes.body.source).toBe('storage');
    expect(String(riyaUrlRes.body.url)).toMatch(/^https:\/\/mock-storage\.local\/dl\//);

    const riyaDlRes = await sendAppRequest(
      app,
      'GET',
      `/api/admin/registrations/${riyaRow.id}/photo`,
      { headers: { Authorization: `Bearer ${adminLogin.body.token}` } }
    );
    expect(riyaDlRes.status).toBe(200);
    expect(Number(riyaDlRes.headers['content-length'] || 0) || riyaDlRes.text.length).toBeGreaterThan(
      4_000_000
    );
  });

  it('protects homepage gallery uploads from bots, validates magic bytes, uploads to Gallery Drive folder, cleans up temp storage, and enforces rate limits', async () => {
    const app = createApiApp();
    mockState.storageObjects.clear();

    const tinyPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const tinyPngDataUrl = `data:image/png;base64,${tinyPng.toString('base64')}`;

    process.env.GOOGLE_DRIVE_WEBHOOK_URL = 'https://script.google.com/macros/s/mock-gallery/exec';
    process.env.GOOGLE_DRIVE_WEBHOOK_SECRET = 'drive-gallery-secret';

    const originalFetch = globalThis.fetch;
    const driveUploads: Array<{ folderId?: string; filename?: string; description?: string }> = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('mock-gallery')) {
        const payload = JSON.parse(String(init?.body || '{}'));
        driveUploads.push({
          folderId: payload.folderId,
          filename: payload.filename,
          description: payload.description,
        });
        return new Response(
          JSON.stringify({
            ok: true,
            fileId: 'gallery-drive-file-999',
            webViewLink: 'https://drive.google.com/file/d/gallery-drive-file-999/view',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(input as RequestInfo | URL, init);
    });

    try {
      // 1. Bots fail Turnstile on upload-init and direct upload
      const botInitMissing = await sendAppRequest(app, 'POST', '/api/gallery/upload-init', {
        body: { mimeType: 'image/png', fileSize: tinyPng.length, turnstileToken: '' },
      });
      expect(botInitMissing.status).toBe(400);

      const botInitInvalid = await sendAppRequest(app, 'POST', '/api/gallery/upload-init', {
        body: { mimeType: 'image/png', fileSize: tinyPng.length, turnstileToken: 'bad-token' },
      });
      expect(botInitInvalid.status).toBe(400);

      const botDirect = await sendAppRequest(app, 'POST', '/api/gallery/upload', {
        headers: { 'x-forwarded-for': '198.51.100.40' },
        body: {
          uploaderName: 'Bot',
          turnstileToken: 'bad-token',
          photo: { dataUrl: tinyPngDataUrl },
        },
      });
      expect(botDirect.status).toBe(400);

      // 2. Forged proof token is rejected without bypassing Turnstile
      const forgedProof = await sendAppRequest(app, 'POST', '/api/gallery/upload', {
        headers: { 'x-forwarded-for': '198.51.100.41' },
        body: {
          uploaderName: 'Forged User',
          photoProofToken: 'forged.proof.token',
          photoStoragePath: 'gallery-temp/GAL-fake.png',
        },
      });
      expect(forgedProof.status).toBe(400);

      // 3. Non-image payload is rejected by magic-byte inspection
      const spoofedBytes = Buffer.from('not-actually-an-image-script-payload').toString('base64');
      const nonImageRes = await sendAppRequest(app, 'POST', '/api/gallery/upload', {
        headers: { 'x-forwarded-for': '198.51.100.42' },
        body: {
          uploaderName: 'Sneaky Bot',
          turnstileToken: 'ok-token',
          photo: { dataUrl: `data:image/png;base64,${spoofedBytes}` },
        },
      });
      expect(nonImageRes.status).toBe(400);
      expect(driveUploads).toHaveLength(0);

      // 3b. Oversized uncompressed payload (>5 MB) is rejected on gallery upload-init
      const uncompressedRejectRes = await sendAppRequest(app, 'POST', '/api/gallery/upload-init', {
        headers: { 'x-forwarded-for': '198.51.100.44' },
        body: {
          mimeType: 'image/jpeg',
          fileSize: 8 * 1024 * 1024,
          turnstileToken: 'ok-token',
        },
      });
      expect(uncompressedRejectRes.status).toBe(400);

      // 4. Batch signed upload-init -> rejects missing uploaderName -> uploads multiple photos to Drive -> cleans temp Storage
      const batchInitRes = await sendAppRequest(app, 'POST', '/api/gallery/upload-init', {
        headers: { 'x-forwarded-for': '198.51.100.43' },
        body: {
          turnstileToken: 'ok-token',
          files: [
            { mimeType: 'image/png', fileSize: tinyPng.length },
            { mimeType: 'image/png', fileSize: tinyPng.length },
          ],
        },
      });
      expect(batchInitRes.status).toBe(200);
      expect(batchInitRes.body.directUploadAvailable).toBe(true);
      expect(Array.isArray(batchInitRes.body.uploads)).toBe(true);
      expect(batchInitRes.body.uploads).toHaveLength(2);
      const [ticket1, ticket2] = batchInitRes.body.uploads as Array<{
        storagePath: string;
        proofToken: string;
      }>;
      expect(String(ticket1.storagePath)).toMatch(/^gallery-temp\/GAL-/);
      expect(String(ticket2.storagePath)).toMatch(/^gallery-temp\/GAL-/);
      mockState.storageObjects.set(`face-of-the-fest/${ticket1.storagePath}`, tinyPng);
      mockState.storageObjects.set(`face-of-the-fest/${ticket2.storagePath}`, tinyPng);

      const missingNameRes = await sendAppRequest(app, 'POST', '/api/gallery/upload', {
        headers: { 'x-forwarded-for': '198.51.100.43' },
        body: {
          uploaderName: '',
          caption: 'Surya Stage Finale',
          photoStoragePath: ticket1.storagePath,
          photoProofToken: ticket1.proofToken,
        },
      });
      expect(missingNameRes.status).toBe(400);

      for (const ticket of [ticket1, ticket2]) {
        const uploadRes = await sendAppRequest(app, 'POST', '/api/gallery/upload', {
          headers: { 'x-forwarded-for': '198.51.100.43' },
          body: {
            uploaderName: 'Priya Singh',
            caption: 'Surya Stage Finale',
            photoStoragePath: ticket.storagePath,
            photoProofToken: ticket.proofToken,
          },
        });
        expect(uploadRes.status).toBe(201);
        expect(uploadRes.body.ok).toBe(true);
        expect(uploadRes.body.fileName).toMatch(/^Gallery_\d{8}_Priya_Singh_[A-Z0-9]+\.png$/);
      }

      expect(driveUploads).toHaveLength(2);
      expect(driveUploads[0].folderId).toBe('1u4W1OAS2E_X3N-pJqOSIUOhom1lQKe14');
      expect(driveUploads[0].description).toContain('Priya Singh');
      expect(driveUploads[0].description).toContain('Surya Stage Finale');
      // Temp Supabase Storage objects are immediately removed after Drive confirmation
      expect(mockState.storageObjects.size).toBe(0);

      // 5. Rate limit caps upload-init sessions at 30 per hour per IP (30th succeeds, 31st returns 429)
      for (let i = 0; i < 29; i++) {
        const okLoop = await sendAppRequest(app, 'POST', '/api/gallery/upload-init', {
          headers: { 'x-forwarded-for': '198.51.100.43' },
          body: {
            mimeType: 'image/png',
            fileSize: tinyPng.length,
            turnstileToken: 'ok-token',
          },
        });
        expect(okLoop.status).toBe(200);
      }
      const rateLimitedRes = await sendAppRequest(app, 'POST', '/api/gallery/upload-init', {
        headers: { 'x-forwarded-for': '198.51.100.43' },
        body: {
          mimeType: 'image/png',
          fileSize: tinyPng.length,
          turnstileToken: 'ok-token',
        },
      });
      expect(rateLimitedRes.status).toBe(429);
    } finally {
      fetchSpy.mockRestore();
      delete process.env.GOOGLE_DRIVE_WEBHOOK_URL;
      delete process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
      mockState.storageObjects.clear();
    }
  });

  it('subscribes devices, dispatches push alerts for notices and saved events, prunes expired endpoints, and authorizes broadcasts', async () => {
    const app = createApiApp();
    const vapidKeys = pushTransport.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = vapidKeys.publicKey;
    process.env.VAPID_PRIVATE_KEY = vapidKeys.privateKey;
    process.env.VAPID_SUBJECT = 'mailto:aakanksha@bhu.ac.in';

    const sentTargets: Array<{ endpoint: string; payload: { title: string; body: string; url: string } }> = [];
    const sendSpy = vi.spyOn(pushTransport, 'sendNotification').mockImplementation(async (sub, data) => {
      if (sub.endpoint === 'https://push.example/expired-device') {
        throw Object.assign(new Error('Gone'), { statusCode: 410 });
      }
      sentTargets.push({
        endpoint: sub.endpoint,
        payload: JSON.parse(String(data)),
      });
      return { statusCode: 201, body: '', headers: {} };
    });

    try {
      const cfgRes = await sendAppRequest(app, 'GET', '/api/push/config');
      expect(cfgRes.status).toBe(200);
      expect(cfgRes.body.configured).toBe(true);
      expect(cfgRes.body.publicKey).toBe(vapidKeys.publicKey);

      // Reject invalid / insecure endpoints
      const badSubRes = await sendAppRequest(app, 'POST', '/api/push/subscribe', {
        body: {
          subscription: {
            endpoint: 'http://evil.example/push',
            keys: { p256dh: 'short', auth: 'bad' },
          },
        },
      });
      expect(badSubRes.status).toBe(400);

      // Device 1: saved 'classical-vocal-solo', wants notices & saved event alerts
      const sub1 = await sendAppRequest(app, 'POST', '/api/push/subscribe', {
        body: {
          subscription: {
            endpoint: 'https://push.example/device-1',
            keys: { p256dh: 'p256dh_key_device_1_valid_value', auth: 'auth_dev_1' },
          },
          savedEventSlugs: ['classical-vocal-solo'],
          notifyAnnouncements: true,
          notifySavedEvents: true,
        },
      });
      expect(sub1.status).toBe(200);
      expect(sub1.body.savedCount).toBe(1);

      // Device 2: did NOT save 'classical-vocal-solo', wants ONLY saved events (no notices)
      const sub2 = await sendAppRequest(app, 'POST', '/api/push/subscribe', {
        body: {
          subscription: {
            endpoint: 'https://push.example/device-2',
            keys: { p256dh: 'p256dh_key_device_2_valid_value', auth: 'auth_dev_2' },
          },
          savedEventSlugs: ['drama'],
          notifyAnnouncements: false,
          notifySavedEvents: true,
        },
      });
      expect(sub2.status).toBe(200);

      // Device 3: expired (will return 410 on first send and get auto-pruned)
      await sendAppRequest(app, 'POST', '/api/push/subscribe', {
        body: {
          subscription: {
            endpoint: 'https://push.example/expired-device',
            keys: { p256dh: 'p256dh_key_expired_valid_value', auth: 'auth_dev_3' },
          },
          savedEventSlugs: ['classical-vocal-solo'],
          notifyAnnouncements: true,
          notifySavedEvents: true,
        },
      });

      const superLogin = await sendAppRequest(app, 'POST', '/api/admin/login', {
        body: {
          email: 'super@bhu.ac.in',
          password: 'SuperSecurePass!2027',
          turnstileToken: 'ok-token',
        },
      });
      expect(superLogin.status).toBe(200);
      const superHeaders = { Authorization: `Bearer ${superLogin.body.token}` };

      // Publishing a notice sends push ONLY to announcement subscribers and prunes expired device
      const annRes = await sendAppRequest(app, 'POST', '/api/admin/announcements', {
        headers: superHeaders,
        body: {
          title: 'Reporting Time Updated',
          summary: 'All Music prelims start at 9:30 AM.',
          tag: 'Urgent',
          link: '/events/music',
          published: true,
        },
      });
      expect(annRes.status).toBe(201);
      expect(sentTargets.map((t) => t.endpoint)).toEqual(['https://push.example/device-1']);
      expect(sentTargets[0].payload.title).toContain('Reporting Time Updated');
      expect(sentTargets[0].payload.url).toBe('/events/music');
      // Expired endpoint removed cleanly
      expect(
        mockState.push_subscriptions.some((r) => r.endpoint === 'https://push.example/expired-device')
      ).toBe(false);

      // Updating saved event schedule notifies ONLY Device 1 (not Device 2 which saved 'drama')
      sentTargets.length = 0;
      const evUpdateRes = await sendAppRequest(app, 'PATCH', '/api/admin/events/classical-vocal-solo', {
        headers: superHeaders,
        body: {
          scheduleDate: '12 Feb 2027 · 10:00 AM',
          venue: 'Swatantrata Bhawan',
        },
      });
      expect(evUpdateRes.status).toBe(200);
      expect(sentTargets).toHaveLength(1);
      expect(sentTargets[0].endpoint).toBe('https://push.example/device-1');
      expect(sentTargets[0].payload.url).toBe('/register/classical-vocal-solo');

      // Direct push endpoint blocks anonymous callers and respects admin stats
      expect((await sendAppRequest(app, 'POST', '/api/admin/push/send', { body: {} })).status).toBe(401);
      const statsRes = await sendAppRequest(app, 'GET', '/api/admin/push/stats', {
        headers: superHeaders,
      });
      expect(statsRes.status).toBe(200);
      expect(statsRes.body.totalSubscribers).toBe(2);

      // Unsubscribe removes device cleanly
      const unsubRes = await sendAppRequest(app, 'POST', '/api/push/unsubscribe', {
        body: { endpoint: 'https://push.example/device-2' },
      });
      expect(unsubRes.status).toBe(200);
      expect(mockState.push_subscriptions).toHaveLength(1);
    } finally {
      sendSpy.mockRestore();
      delete process.env.VAPID_PUBLIC_KEY;
      delete process.env.VAPID_PRIVATE_KEY;
      delete process.env.VAPID_SUBJECT;
    }
  });
});
