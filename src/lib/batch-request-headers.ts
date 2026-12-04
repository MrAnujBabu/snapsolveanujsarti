import { getAccessToken } from '@/lib/session-token';
import { readDeviceFlag } from '@/lib/quiz-label-preference';

export async function batchRequestHeaders(): Promise<Record<string, string>> {
  if (!readDeviceFlag('snapsolve.batch-context', false)) return {};
  // No admin session means the tutor still answers without batch context.
  const token = await getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
