import { supabase } from '../config/supabase';

export interface UpsertAcknowledgementOptions {
  userId: string;
  policyId: string;
  ipAddress?: string;
}

export interface AcknowledgementResult {
  userId: string;
  policyId: string;
  acknowledgedAt: string;
  action: 'acknowledged' | 'reacknowledged';
}

/**
 * Idempotently upserts a policy acknowledgement for a user.
 *
 * - If the record does not exist: inserts it and records action = 'acknowledged'
 * - If the record already exists: updates acknowledged_at and records action = 'reacknowledged'
 * - Always appends a row to acknowledgement_audit_log regardless of new/existing.
 *
 * Both operations happen within the same logical transaction via sequential Supabase calls.
 * If the audit log insert fails, the error is thrown so the caller receives a 500.
 */
export async function upsertAcknowledgement(
  opts: UpsertAcknowledgementOptions,
): Promise<AcknowledgementResult> {
  const { userId, policyId, ipAddress } = opts;
  const now = new Date().toISOString();

  // Check whether the acknowledgement already exists
  const { data: existing, error: lookupError } = await supabase
    .from('policy_acknowledgements')
    .select('acknowledged_at')
    .eq('user_id', userId)
    .eq('policy_id', policyId)
    .single();

  if (lookupError && lookupError.code !== 'PGRST116') {
    throw new Error(`Failed to look up acknowledgement: ${lookupError.message}`);
  }

  const action: 'acknowledged' | 'reacknowledged' = existing
    ? 'reacknowledged'
    : 'acknowledged';

  // Upsert into policy_acknowledgements
  const { error: upsertError } = await supabase
    .from('policy_acknowledgements')
    .upsert(
      { user_id: userId, policy_id: policyId, acknowledged_at: now },
      { onConflict: 'user_id,policy_id' },
    );

  if (upsertError) {
    throw new Error(`Failed to upsert acknowledgement: ${upsertError.message}`);
  }

  // Append to audit log — always, even for re-acknowledgements
  const { error: auditError } = await supabase.from('acknowledgement_audit_log').insert({
    user_id: userId,
    policy_id: policyId,
    action,
    timestamp: now,
    ip_address: ipAddress ?? null,
  });

  if (auditError) {
    throw new Error(`Failed to write audit log: ${auditError.message}`);
  }

  return {
    userId,
    policyId,
    acknowledgedAt: now,
    action,
  };
}
