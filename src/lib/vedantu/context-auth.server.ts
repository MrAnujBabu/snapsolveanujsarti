import { createClient } from '@supabase/supabase-js';

export type BatchAuthResult = { ok: true } | { ok: false; status: 401 | 403 | 503; error: string };

/** Verifies a Lovable Cloud access token belongs to an admin. Never logs the token. */
export async function authorizeBatchToken(token: string | null | undefined): Promise<BatchAuthResult> {
  if (!token) return { ok: false, status: 401, error: 'Mera Batch ke liye admin sign in karein.' };
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) return { ok: false, status: 503, error: 'Batch access is not configured.' };
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    accessToken: async () => token,
  });
  // RLS only returns the caller's own role rows, so the database itself validates the token.
  const { data, error } = await client.from('user_roles').select('role').eq('role', 'admin').limit(1);
  if (error) return { ok: false, status: 401, error: 'Mera Batch ke liye admin sign in karein.' };
  if (!data || data.length === 0) return { ok: false, status: 403, error: 'Mera Batch sirf admin ke liye hai.' };
  return { ok: true };
}

/** Batch data is private even when the ordinary tutor is public. */
export async function authorizeBatchContext(request: Request): Promise<Response | null> {
  const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get('authorization') ?? '');
  const result = await authorizeBatchToken(match?.[1]);
  return result.ok ? null : Response.json({ error: result.error }, { status: result.status });
}
