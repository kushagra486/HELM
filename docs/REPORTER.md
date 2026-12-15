# Reporting from an app to Helm

Each app can send Helm its **token counts, models, errors** and a **deep health check**. Nothing about prompts, replies, keys or request bodies is ever sent.

## One-time setup
1. Pick a long random value (32+ characters) for the shared reporting key.
2. In Helm's own Vercel project, set `HELM_INGEST_KEY` to that value.
3. In each app's Vercel project, set `HELM_KEY` to the **same** value.
4. The app's name in Helm (Apps page) must match the `APP` constant at the top of the copied `helm-report.mjs`.

## Per app
- Copy `docs/reporter/helm-report.mjs` into the app and set `APP`.
- Wrap each LLM call: `await trackChat('groq', model, 'GROQ_API_KEY', () => fetch(url, opts))`. The response is returned unchanged.
- Add `/api/health` returning `healthResponse({ db: true, groq: true })` (see the file for the shape). In Helm, open the project page and paste the health address under "Health check".
- If the app is behind Vercel's login wall, add that project's *Protection Bypass for Automation* secret in the same place.

Without `HELM_KEY` the reporter does nothing, so it is safe to merge before the key is set.
