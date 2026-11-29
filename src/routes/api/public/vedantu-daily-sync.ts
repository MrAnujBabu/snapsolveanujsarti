import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

export const Route = createFileRoute('/api/public/vedantu-daily-sync')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        try {
          const [{ supabaseAdmin }, { runDailySync }] = await Promise.all([
            import('@/integrations/supabase/client.server'),
            import('@/lib/vedantu/daily-sync.server'),
          ]);
          const counts = await runDailySync(supabaseAdmin);
          return Response.json({ ok: true, counts });
        } catch (error) {
          const { SyncBusyError, friendlySyncError } = await import('@/lib/vedantu/sync.server');
          if (error instanceof SyncBusyError) return Response.json({ ok: true, skipped: true });
          console.error('[Vedantu scheduled sync]', friendlySyncError(error));
          return Response.json({ ok: false, error: 'Daily Vedantu sync failed.' }, { status: 503 });
        }
      },
    },
  },
});