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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- All saved data goes through `src/lib/ncr/storage.ts` (IndexedDB via idb-keyval); UI reads it through `src/lib/ncr/store.ts`. Why: one place to swap for a backend later.
- The NCR PDF is drawn only in `src/pdf-template/render.ts` (pdf-lib, absolute coordinates in pt on US Letter measured from the reference NCR documents); template assets such as the logo live in `src/pdf-template/`. Why: the export must match the corporate form, so layout never comes from HTML.
- Pure rules (numbering, photo split, validation, section copy) live in `src/lib/ncr/logic.ts` with tests in `src/test/ncr-rules.test.ts`. Why: they are business rules and must stay testable without a browser.
- pdf-lib, pdfjs-dist and jszip are loaded with dynamic `import()` from client code only. Why: they are browser-side and must stay out of the server bundle.
