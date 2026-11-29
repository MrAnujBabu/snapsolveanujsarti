import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const schemaMigration = readFileSync(
  resolve(process.cwd(), 'drizzle/migrations/0000_migrate_snapsolve_schema.sql'),
  'utf8',
);
const securityMigration = readFileSync(
  resolve(process.cwd(), 'drizzle/migrations/0002_tighten_role_security.sql'),
  'utf8',
);

function functionBody(sql: string, name: string) {
  const start = sql.indexOf(`CREATE FUNCTION public.${name}`);
  if (start < 0) throw new Error(`Missing database function: ${name}`);
  const end = sql.indexOf('$$;', start);
  if (end < 0) throw new Error(`Missing function terminator: ${name}`);
  return sql.slice(start, end + 3);
}

it('grants the owner admin role only after email verification', () => {
  const body = functionBody(schemaMigration, 'grant_owner_admin');
  expect(body).toMatch(/NEW\.email_confirmed_at\s+IS\s+NOT\s+NULL/);
  expect(body).toMatch(/lower\(coalesce\(NEW\.email,\s*''\)\)\s*=\s*'[^']+@[^']+'/i);
});

it('checks roles only for the signed-in person without elevated execution', () => {
  expect(functionBody(securityMigration, 'has_role')).toMatch(/_user_id\s*=\s*auth\.uid\(\)/i);
  expect(securityMigration).toMatch(/SECURITY\s+INVOKER/i);
});

it('keeps AI status and saved-key tables closed to browser accounts', () => {
  expect(securityMigration).toMatch(/ai_pause_state_server_only[\s\S]*?USING\s*\(false\)\s+WITH\s+CHECK\s*\(false\)/i);
  expect(securityMigration).toMatch(/ai_provider_keys_server_only[\s\S]*?USING\s*\(false\)\s+WITH\s+CHECK\s*\(false\)/i);
});