import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The database migrations belong to the user's own Supabase project and are not in this checkout.
const authMiddleware = readFileSync(
  resolve(process.cwd(), 'src/lib/supabase-auth-middleware.ts'),
  'utf8',
);
const memoryFunctions = readFileSync(
  resolve(process.cwd(), 'src/lib/memory.functions.ts'),
  'utf8',
);

describe('application role security', () => {
  it('derives server identity only from a verified bearer token', () => {
    expect(authMiddleware).toContain("await supabase.auth.getClaims(token)");
    expect(authMiddleware).toContain('if (error || !data?.claims || typeof data.claims.sub !== "string")');
    expect(authMiddleware).toContain('userId: data.claims.sub');
  });

  it('requires authenticated server middleware before protected memory actions', () => {
    const guardedFunctions = memoryFunctions.match(/\.middleware\(\[requireSupabaseAuth\]\)/g) ?? [];
    expect(guardedFunctions).toHaveLength(10);
  });

  it('checks the caller’s server-verified user ID and denies errors or non-admins', () => {
    expect(memoryFunctions).toContain('supabase.rpc("has_role", { _user_id: userId, _role: "admin" })');
    expect(memoryFunctions).toContain('if (error || !data) throw new Error("Access denied")');
    expect(memoryFunctions).toContain('context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" })');
  });

  it('uses the connected Supabase Auth for app account actions', () => {
    const adminAuth = readFileSync(resolve(process.cwd(), 'src/components/admin-auth.tsx'), 'utf8');
    expect(adminAuth).toContain('supabase.auth.signInWithPassword');
    expect(adminAuth).toContain('supabase.auth.signUp');
    expect(adminAuth).toContain('supabase.auth.signOut');
    expect(adminAuth).not.toContain('lovable.auth');
  });
});