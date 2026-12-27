import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const testUrl = process.env.TEST_SUPABASE_URL?.trim() || '';
const testAnonKey =
  process.env.TEST_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.TEST_SUPABASE_ANON_KEY?.trim() ||
  '';
const testSecretKey = process.env.TEST_SUPABASE_SECRET_KEY?.trim() || '';

const PROD_PROJECT_REF = 'imkyosrqmmfavrnephsf';

if (testUrl.includes(PROD_PROJECT_REF)) {
  throw new Error(
    `Refusing to run integration tests against production Supabase (${PROD_PROJECT_REF}). Use local Supabase CLI or a staging project.`
  );
}

const hasTestSupabase = Boolean(testUrl && testAnonKey && testSecretKey);

describe.skipIf(!hasTestSupabase)('Supabase RLS & Phone Privacy Integration (non-production)', () => {
  let anonClient: SupabaseClient;
  let serviceClient: SupabaseClient;
  let hiddenMemberId: number | null = null;
  let visibleMemberId: number | null = null;

  beforeAll(async () => {
    anonClient = createClient(testUrl, testAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    serviceClient = createClient(testUrl, testSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: hiddenData, error: e1 } = await serviceClient
      .from('team_members')
      .insert({
        group_type: 'students',
        name: '__rls_test_hidden__',
        role: 'Coordinator',
        dept: 'Test Dept',
        image: '/img/logo.png',
        phone: '9999900001',
        show_phone: false,
        sort_order: 9991,
      })
      .select('id')
      .single();
    if (e1) throw e1;
    hiddenMemberId = hiddenData.id;

    const { data: visibleData, error: e2 } = await serviceClient
      .from('team_members')
      .insert({
        group_type: 'students',
        name: '__rls_test_visible__',
        role: 'Coordinator',
        dept: 'Test Dept',
        image: '/img/logo.png',
        phone: '9999900002',
        show_phone: true,
        sort_order: 9992,
      })
      .select('id')
      .single();
    if (e2) throw e2;
    visibleMemberId = visibleData.id;
  });

  afterAll(async () => {
    const ids = [hiddenMemberId, visibleMemberId].filter((id): id is number => Boolean(id));
    if (ids.length > 0 && serviceClient) {
      await serviceClient.from('team_members').delete().in('id', ids);
    }
  });

  it('denies direct anonymous SELECT on team_members and exposes phone only via team_members_public when show_phone = true', async () => {
    const directRes = await anonClient.from('team_members').select('id, phone');
    expect(directRes.error).not.toBeNull();

    const publicRes = await anonClient
      .from('team_members_public')
      .select('id, name, phone')
      .in('id', [hiddenMemberId!, visibleMemberId!]);
    expect(publicRes.error).toBeNull();

    const hiddenRow = publicRes.data?.find((r) => r.id === hiddenMemberId);
    const visibleRow = publicRes.data?.find((r) => r.id === visibleMemberId);
    expect(hiddenRow?.phone).toBe('');
    expect(visibleRow?.phone).toBe('9999900002');
  });

  it('blocks anonymous public access to registrations, organizers, audit_logs, email_verifications, rate_limits, and contact_messages', async () => {
    const tables = [
      'registrations',
      'organizers',
      'audit_logs',
      'email_verifications',
      'rate_limits',
      'contact_messages',
    ];

    for (const table of tables) {
      const res = await anonClient.from(table).select('*').limit(1);
      // Either explicit Postgres permission error or empty RLS-blocked dataset
      if (!res.error) {
        expect(res.data).toEqual([]);
      }
    }
  });
});
