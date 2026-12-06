<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Migration architecture

- Keep migrated SnapSolve pages in TanStack file routes and server work in server functions or route handlers, preserving generated Cloud auth wiring so the app remains compatible with its Worker runtime.
- Keep NCERT reference parsing and quiz question extraction in browser-safe pure helpers, because citation display and option boundaries need deterministic tests.
- Keep Vercel's Nitro preset in a separate Vite config so the default Lovable build stays host-independent.

- App sign-in uses the connected Supabase Auth; protected server functions verify its bearer tokens, and admin access is decided by public.user_roles. Why: the user selected their own Supabase as the app identity provider instead of the Lovable Auth tenant.
- Render matching uploaded interface icons through the shared attached-SVG wrapper and a same-origin static sprite; keep Lucide for symbols without a clear match. Why: make the supplied SVGs load on both Lovable and Vercel without relying on Lovable-only asset routes.
