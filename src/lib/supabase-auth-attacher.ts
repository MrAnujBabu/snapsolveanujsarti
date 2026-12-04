import { createMiddleware } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";

export const attachSupabaseSession = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { data, error } = await supabase.auth.getSession();
  const token = error ? null : data.session?.access_token ?? null;
  return next({
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
});