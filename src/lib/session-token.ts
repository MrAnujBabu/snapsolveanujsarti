import { supabase } from '@/integrations/supabase/client';

/** Signed-in user's Lovable Cloud access token, or '' when signed out. */
export async function getAccessToken(): Promise<string> {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return '';
    return data.session?.access_token ?? '';
  } catch {
    return '';
  }
}

export async function getSignedInUser() {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) return null;
    return data.user;
  } catch {
    return null;
  }
}
