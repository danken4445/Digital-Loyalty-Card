import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFiles() {
  const candidates = ['.env.local', '.env'];
  for (const name of candidates) {
    const filePath = path.resolve(process.cwd(), name);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  }
}

function parseArgs(argv) {
  let email = 'superadmin@odc.com';
  let password = process.env.SUPERADMIN_PASSWORD || 'Test123!';

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--email' && argv[i + 1]) {
      email = argv[++i];
    } else if (arg.startsWith('--email=')) {
      email = arg.slice('--email='.length);
    } else if (arg === '--password' && argv[i + 1]) {
      password = argv[++i];
    } else if (arg.startsWith('--password=')) {
      password = arg.slice('--password='.length);
    }
  }

  return {
    email: email.trim().toLowerCase(),
    password,
  };
}

async function main() {
  loadEnvFiles();
  const { email, password } = parseArgs(process.argv.slice(2));

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment or .env.local.',
    );
    process.exit(1);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Find existing auth user by email (paginate if needed)
  let existingUser = null;
  let page = 1;
  while (!existingUser) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) {
      throw new Error(`Failed to list auth users: ${error.message}`);
    }
    const users = data?.users ?? [];
    existingUser = users.find((u) => u.email?.toLowerCase() === email) ?? null;
    if (users.length < 200) break;
    page += 1;
  }

  let userId;
  if (existingUser) {
    const { data, error } = await admin.auth.admin.updateUserById(existingUser.id, {
      password,
      email_confirm: true,
      user_metadata: { display_name: 'Platform Superadmin' },
    });
    if (error || !data?.user) {
      throw new Error(`Failed to update existing user "${email}": ${error?.message ?? 'unknown'}`);
    }
    userId = data.user.id;
    console.log(`Updated existing auth user: ${email} (${userId})`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'Platform Superadmin' },
    });
    if (error || !data?.user) {
      throw new Error(`Failed to create auth user "${email}": ${error?.message ?? 'unknown'}`);
    }
    userId = data.user.id;
    console.log(`Created auth user: ${email} (${userId})`);
  }

  const { error: adminInsertError } = await admin
    .from('platform_admins')
    .upsert({ user_id: userId }, { onConflict: 'user_id' });

  if (adminInsertError) {
    throw new Error(`Failed to grant platform_admins access: ${adminInsertError.message}`);
  }

  console.log(`Superadmin ready: ${email} -> /platform (no MFA required).`);
}

main().catch((err) => {
  console.error('[create-superadmin] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
