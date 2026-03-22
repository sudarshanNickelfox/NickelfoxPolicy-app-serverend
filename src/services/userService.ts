import bcrypt from 'bcryptjs';
import { supabase } from '../config/supabase';

export interface DbUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'employee';
  password_hash: string;
  created_at: string;
  updated_at: string;
}

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'employee';
  created_at: string;
}

/**
 * Looks up a user by email.
 * Returns the full DB row including password_hash (for verification only).
 * Returns null if not found.
 */
export async function findByEmail(email: string): Promise<DbUser | null> {
  const { data, error } = await supabase
    .from('users')
    .select('id, email, name, role, password_hash, created_at, updated_at')
    .eq('email', email.toLowerCase().trim())
    .single();

  if (error) {
    // PGRST116 = no rows returned — not a real error
    if (error.code === 'PGRST116') return null;
    throw new Error(`Database error looking up user: ${error.message}`);
  }

  return data as DbUser;
}

/**
 * Verifies a plaintext password against a bcrypt hash.
 * Returns true if they match, false otherwise.
 */
export async function verifyPassword(plaintext: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}

/**
 * Strips password_hash from a DbUser, returning a safe-to-expose object.
 */
export function toSafeUser(user: DbUser): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    created_at: user.created_at,
  };
}
