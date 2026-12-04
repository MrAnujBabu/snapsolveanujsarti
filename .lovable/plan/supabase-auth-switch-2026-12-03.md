# Supabase Auth switch

## User-facing changes
- Make SnapSolve sign-in, account creation, password recovery, and sign-out use the user's connected Supabase project.
- Stop routing app sign-in through Lovable Auth. Existing users have confirmed they can register again or reset access under Supabase Auth.

## Technical approach
- Use the existing Supabase browser client and the existing `auth.users` profile/admin triggers and `user_roles`; do not enable Lovable Cloud or create a new database schema.
- Attach Supabase access tokens to protected server-function calls and verify them against Supabase, preserving server-side `user_roles` checks.
- Keep generated integration files untouched; remove app-level entry points and switch project-owned auth code to Supabase.
- Validate the sign-in flow with the provided account, then verify the admin-gated page and relevant tests.
