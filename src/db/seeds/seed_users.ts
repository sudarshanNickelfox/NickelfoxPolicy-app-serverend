/**
 * seed_users.ts
 *
 * Seeds the users table with initial admin and employee accounts.
 * Uses bcrypt cost factor 12 for password hashing.
 *
 * GUARD: This script refuses to run in production environments to prevent
 * accidental seed data injection.
 *
 * Usage:
 *   npm run seed
 *   NODE_ENV=development npx ts-node src/db/seeds/seed_users.ts
 */

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { createClient } from '@supabase/supabase-js';

// ─── Production Guard ─────────────────────────────────────────────────────────

if (process.env.NODE_ENV === 'production') {
  console.error('[seed] ERROR: Refusing to run seed script in production.');
  console.error('[seed] Set NODE_ENV to "development" or "staging" to proceed.');
  process.exit(1);
}

// ─── Supabase Client ──────────────────────────────────────────────────────────

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.error('[seed] ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// ─── Seed Data ────────────────────────────────────────────────────────────────

interface SeedUser {
  email: string;
  password: string;
  name: string;
  role: 'admin' | 'employee';
}

const SEED_USERS: SeedUser[] = [
  {
    email: 'admin@admin.com',
    password: 'admin',
    name: 'Admin',
    role: 'admin',
  },
  {
    email: 'test@test.com',
    password: 'test',
    name: 'Test User',
    role: 'employee',
  },
];

const BCRYPT_COST = 12;

// ─── Runner ───────────────────────────────────────────────────────────────────

async function seedUsers(): Promise<void> {
  console.log(`[seed] Starting user seed (NODE_ENV=${process.env.NODE_ENV ?? 'unset'})...`);
  console.log(`[seed] Bcrypt cost factor: ${BCRYPT_COST}`);

  let created = 0;
  let skipped = 0;

  for (const seedUser of SEED_USERS) {
    // Check if user already exists
    const { data: existing, error: lookupError } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', seedUser.email)
      .single();

    if (lookupError && lookupError.code !== 'PGRST116') {
      throw new Error(`Failed to check existing user "${seedUser.email}": ${lookupError.message}`);
    }

    if (existing) {
      console.log(`[seed] Skipping "${seedUser.email}" — already exists (id: ${existing.id})`);
      skipped++;
      continue;
    }

    // Hash password
    const passwordHash = await bcrypt.hash(seedUser.password, BCRYPT_COST);

    const { data: inserted, error: insertError } = await supabase
      .from('users')
      .insert({
        email: seedUser.email,
        name: seedUser.name,
        role: seedUser.role,
        password_hash: passwordHash,
      })
      .select('id, email, role')
      .single();

    if (insertError) {
      throw new Error(`Failed to insert user "${seedUser.email}": ${insertError.message}`);
    }

    console.log(
      `[seed] Created "${inserted.email}" (id: ${inserted.id}, role: ${inserted.role})`,
    );
    created++;
  }

  console.log(`[seed] Done. Created: ${created}, Skipped: ${skipped}`);
}

seedUsers().catch((err: Error) => {
  console.error('[seed] Fatal error:', err.message);
  process.exit(1);
});
