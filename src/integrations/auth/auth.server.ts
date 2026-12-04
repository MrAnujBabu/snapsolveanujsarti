// Created by the Lovable Auth integration. Edit to tune SDK options; it is
// only re-created when deleted.
import { createAuthServer, type AuthServer } from "@lovable.dev/lovable-auth-js/server";

import { AUTH_SETUP } from "@/integrations/auth/setup";
import { isOwnerEmail } from "@/lib/owner";

let instance: AuthServer | null = null;

export function getAuth(): AuthServer {
  if (!instance) {
    instance = createAuthServer({
      setup: AUTH_SETUP,
      trustRequestOrigin: true,
      errorURL: "/admin",
      hooks: {
        session: {
          create: {
            // The owner's email (proven by the hosted sign-in, which requires verification) gets the admin role.
            before: async ({ user }) => {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { error: profileError } = await supabaseAdmin
                .from("profiles")
                .upsert({ id: user.id, display_name: user.name ?? "" }, { onConflict: "id", ignoreDuplicates: true });
              if (profileError) console.error("Could not initialize profile", profileError);
              if (!isOwnerEmail(user.email)) return;
              const { error } = await supabaseAdmin
                .from("user_roles")
                .upsert({ user_id: user.id, role: "admin" }, { onConflict: "user_id,role", ignoreDuplicates: true });
              if (error) console.error("Could not grant owner admin role", error);
            },
          },
        },
      },
    });
  }
  return instance;
}
