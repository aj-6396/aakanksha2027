import dotenv from 'dotenv';
import readline from 'node:readline/promises';
import { createClient } from '@supabase/supabase-js';
import { EMAIL_RE } from '../server/utils.ts';

dotenv.config();

function parseArg(flag: string): string {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1].trim() : '';
}

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
  const secretKey =
    process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';

  if (!supabaseUrl || !secretKey) {
    console.error('Error: SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env before running setup.');
    process.exit(1);
  }

  let email = parseArg('--email').toLowerCase();
  let fullName = parseArg('--name');
  let password = parseArg('--password');

  if (!email || !fullName || !password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (!email) email = (await rl.question('Superadmin Email: ')).trim().toLowerCase();
      if (!fullName) fullName = (await rl.question('Full Name: ')).trim();
      if (!password) password = (await rl.question('Password (min 10 characters): ')).trim();
    } finally {
      rl.close();
    }
  }

  if (!EMAIL_RE.test(email)) {
    console.error('Error: Please provide a valid email address.');
    process.exit(1);
  }
  if (fullName.length < 2) {
    console.error('Error: Full name must be at least 2 characters.');
    process.exit(1);
  }
  if (password.length < 10) {
    console.error('Error: Superadmin password must be at least 10 characters.');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Check if user already exists in auth.users
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listErr) {
    console.error('Error reading Supabase Auth users:', listErr.message);
    process.exit(1);
  }

  const existingAuthUser = listData.users.find((u) => u.email?.toLowerCase() === email);
  let userId: string;

  if (existingAuthUser) {
    const { error: updErr } = await supabase.auth.admin.updateUserById(existingAuthUser.id, {
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (updErr) {
      console.error('Error updating existing Supabase Auth user:', updErr.message);
      process.exit(1);
    }
    userId = existingAuthUser.id;
  } else {
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createErr || !created.user) {
      console.error('Error creating Supabase Auth user:', createErr?.message || 'Unknown error');
      process.exit(1);
    }
    userId = created.user.id;
  }

  const { error: orgErr } = await supabase.from('organizers').upsert(
    {
      user_id: userId,
      email,
      full_name: fullName,
      role: 'superadmin',
      disabled: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (orgErr) {
    console.error('Error inserting superadmin into public.organizers:', orgErr.message);
    process.exit(1);
  }

  console.log(`Superadmin provisioned: ${fullName} <${email}> (role: superadmin)`);
}

main().catch((err) => {
  console.error('Unexpected failure:', err instanceof Error ? err.message : err);
  process.exit(1);
});
