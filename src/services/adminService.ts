import { supabase } from '../config/supabase';

// ─── Users ───────────────────────────────────────────────────────────────────

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'employee';
  created_at: string;
  updated_at: string;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function getUsers(opts: {
  page: number;
  limit: number;
}): Promise<PaginatedResult<AdminUser>> {
  const { page, limit } = opts;
  const offset = (page - 1) * limit;

  const { data, error, count } = await supabase
    .from('users')
    // Explicitly exclude password_hash
    .select('id, email, name, role, created_at, updated_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw new Error(`Failed to fetch users: ${error.message}`);

  const total = count ?? 0;
  return {
    data: (data ?? []) as AdminUser[],
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// ─── Acknowledgements ─────────────────────────────────────────────────────────

export interface AdminAcknowledgement {
  user_id: string;
  policy_id: string;
  acknowledged_at: string;
  user_name: string;
  user_email: string;
  policy_title: string;
  policy_version: string;
}

export interface AcknowledgementFilterOpts {
  page: number;
  limit: number;
  policyId?: string;
  userId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export async function getAcknowledgements(
  opts: AcknowledgementFilterOpts,
): Promise<PaginatedResult<AdminAcknowledgement>> {
  const { page, limit, policyId, userId, dateFrom, dateTo } = opts;
  const offset = (page - 1) * limit;

  let query = supabase
    .from('policy_acknowledgements')
    .select(
      `
      user_id,
      policy_id,
      acknowledged_at,
      users!inner ( name, email ),
      policies!inner ( title, version )
    `,
      { count: 'exact' },
    )
    .order('acknowledged_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (policyId) query = query.eq('policy_id', policyId);
  if (userId) query = query.eq('user_id', userId);
  if (dateFrom) query = query.gte('acknowledged_at', dateFrom);
  if (dateTo) query = query.lte('acknowledged_at', dateTo);

  const { data, error, count } = await query;

  if (error) throw new Error(`Failed to fetch acknowledgements: ${error.message}`);

  // Supabase returns nested objects for joined tables
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normalized: AdminAcknowledgement[] = (data ?? []).map((row: any) => ({
    user_id: row.user_id,
    policy_id: row.policy_id,
    acknowledged_at: row.acknowledged_at,
    user_name: row.users?.name ?? '',
    user_email: row.users?.email ?? '',
    policy_title: row.policies?.title ?? '',
    policy_version: row.policies?.version ?? '',
  }));

  const total = count ?? 0;
  return {
    data: normalized,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// ─── Compliance Summary ───────────────────────────────────────────────────────

export interface PolicyComplianceSummary {
  policy_id: string;
  policy_title: string;
  policy_version: string;
  total_users: number;
  acknowledged_count: number;
  pending_count: number;
  compliance_rate: number;
}

export async function getComplianceSummary(): Promise<PolicyComplianceSummary[]> {
  // Count total employees (non-admin users)
  const { count: totalUsers, error: userCountError } = await supabase
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('role', 'employee');

  if (userCountError) throw new Error(`Failed to count users: ${userCountError.message}`);

  const employeeCount = totalUsers ?? 0;

  // Fetch all policies that require acknowledgement
  const { data: policies, error: policyError } = await supabase
    .from('policies')
    .select('id, title, version')
    .eq('requires_acknowledgement', true)
    .eq('is_archived', false);

  if (policyError) throw new Error(`Failed to fetch policies: ${policyError.message}`);

  if (!policies || policies.length === 0) return [];

  // For each policy, count acknowledgements
  const summaries: PolicyComplianceSummary[] = await Promise.all(
    policies.map(async (policy: { id: string; title: string; version: string }) => {
      const { count: ackCount, error: ackError } = await supabase
        .from('policy_acknowledgements')
        .select('*', { count: 'exact', head: true })
        .eq('policy_id', policy.id);

      if (ackError) throw new Error(`Failed to count acks for policy ${policy.id}: ${ackError.message}`);

      const acknowledged = ackCount ?? 0;
      const pending = Math.max(0, employeeCount - acknowledged);
      const rate = employeeCount > 0 ? Math.round((acknowledged / employeeCount) * 100) : 0;

      return {
        policy_id: policy.id,
        policy_title: policy.title,
        policy_version: policy.version,
        total_users: employeeCount,
        acknowledged_count: acknowledged,
        pending_count: pending,
        compliance_rate: rate,
      };
    }),
  );

  return summaries;
}

