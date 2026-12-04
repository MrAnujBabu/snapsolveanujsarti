import { beforeEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ result: { data: [] as unknown[] | null, error: null as unknown } }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ limit: async () => mock.result }) }) }) }),
}));
import { authorizeBatchContext } from '@/lib/vedantu/context-auth.server';

const req = (token?: string) => new Request('https://app.test/api/chat', token ? { headers: { Authorization: `Bearer ${token}` } } : {});

beforeEach(() => {
  vi.stubEnv('SUPABASE_URL', 'https://test.supabase.co');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'public-test');
  mock.result = { data: [{ role: 'admin' }], error: null };
});
describe('private batch context', () => {
  it('refuses a signed-out request', async () => {
    expect((await authorizeBatchContext(req()))?.status).toBe(401);
  });
  it('refuses an invalid token', async () => {
    mock.result = { data: null, error: { message: 'JWT invalid' } };
    expect((await authorizeBatchContext(req('bad')))?.status).toBe(401);
  });
  it('refuses signed-in non-admins', async () => {
    mock.result = { data: [], error: null };
    expect((await authorizeBatchContext(req('user-token')))?.status).toBe(403);
  });
  it('allows a verified admin', async () => {
    expect(await authorizeBatchContext(req('admin-token'))).toBeNull();
  });
});
