# Philippine Provincial Statistics Map
1. `npm install`
2. Import `n8n/ph-stats-workflow.json` into n8n. On the "Gemini Flash" node, create a Header Auth credential (name `x-goog-api-key`, value = your Gemini API key). Activate the workflow.
3. `cp .env.example .env.local` and set `N8N_WEBHOOK_URL` (production URL) and optionally `N8N_AUTH_TOKEN`.
4. `npm run dev`
Province IDs live in `public/philippines.svg` (`PH-XXX`; the original `PH_MG` is now `PH-MAG`). The default dataset is `data/default.json`.
