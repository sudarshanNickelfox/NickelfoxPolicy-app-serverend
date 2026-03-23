import { supabase } from '../config/supabase';

export interface Policy {
  id: string;
  title: string;
  category: string;
  department: string;
  version: string;
  effective_date: string;
  file_url: string | null;
  content_summary: string | null;
  requires_acknowledgement: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface PolicyWithAck extends Policy {
  acknowledged: boolean;
  acknowledged_at: string | null;
}

export interface PaginatedPolicies {
  data: PolicyWithAck[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface GetPoliciesOptions {
  page: number;
  limit: number;
  search?: string;
  category?: string;
  department?: string;
  date_from?: string;
  date_to?: string;
  userId: string;
}

export interface GetPolicyByIdOptions {
  id: string;
  userId: string;
}

/**
 * Returns a paginated list of policies, each annotated with whether the
 * requesting user has acknowledged it.
 */
export async function getPolicies(opts: GetPoliciesOptions): Promise<PaginatedPolicies> {
  const { page, limit, search, category, department, date_from, date_to, userId } = opts;
  const offset = (page - 1) * limit;

  // Build base query
  let query = supabase
    .from('policies')
    .select('*', { count: 'exact' })
    .eq('is_archived', false)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search) {
    query = query.or(`title.ilike.%${search}%,content_summary.ilike.%${search}%`);
  }

  if (category) {
    query = query.eq('category', category);
  }

  if (department) {
    query = query.eq('department', department);
  }

  if (date_from) {
    query = query.gte('effective_date', date_from);
  }

  if (date_to) {
    query = query.lte('effective_date', date_to);
  }

  const { data: policies, error, count } = await query;

  if (error) {
    throw new Error(`Failed to fetch policies: ${error.message}`);
  }

  if (!policies || policies.length === 0) {
    return {
      data: [],
      meta: { page, limit, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / limit) },
    };
  }

  // Fetch acknowledgements for this user for the returned policy IDs
  const policyIds = policies.map((p: Policy) => p.id);

  const { data: acks, error: ackError } = await supabase
    .from('policy_acknowledgements')
    .select('policy_id, acknowledged_at')
    .eq('user_id', userId)
    .in('policy_id', policyIds);

  if (ackError) {
    throw new Error(`Failed to fetch acknowledgements: ${ackError.message}`);
  }

  const ackMap = new Map<string, string>();
  for (const ack of acks ?? []) {
    ackMap.set(ack.policy_id, ack.acknowledged_at);
  }

  const data: PolicyWithAck[] = policies.map((policy: Policy) => ({
    ...policy,
    acknowledged: ackMap.has(policy.id),
    acknowledged_at: ackMap.get(policy.id) ?? null,
  }));

  const total = count ?? 0;

  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Returns a single policy by ID, annotated with the requesting user's acknowledgement state.
 * Throws a structured error with a 404 code if not found.
 */
export async function getPolicyById(opts: GetPolicyByIdOptions): Promise<PolicyWithAck> {
  const { id, userId } = opts;

  const { data: policy, error } = await supabase
    .from('policies')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      const notFound = new Error('Policy not found') as Error & { statusCode: number };
      notFound.statusCode = 404;
      throw notFound;
    }
    throw new Error(`Failed to fetch policy: ${error.message}`);
  }

  const { data: ack, error: ackError } = await supabase
    .from('policy_acknowledgements')
    .select('acknowledged_at')
    .eq('user_id', userId)
    .eq('policy_id', id)
    .single();

  if (ackError && ackError.code !== 'PGRST116') {
    throw new Error(`Failed to fetch acknowledgement: ${ackError.message}`);
  }

  return {
    ...(policy as Policy),
    acknowledged: !!ack,
    acknowledged_at: ack?.acknowledged_at ?? null,
  };
}
