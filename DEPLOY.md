# Build and deploy

## Local build (one command)

```bash
npm ci
npm run build:run
```

`build:run` runs the typecheck, builds the client and starts the server on port 3002.
Open `http://localhost:3002`.

Other commands:

- `npm run dev` — Vite client on port 3002. It expects the API on port 3010 (`npm run server`).
- `npm run check` — typecheck plus production build, no server.
- `npm start` — serve the last build on port 3002.

## Fly.io

The app uses one machine, one volume and SQLite. Do not scale this app to more than one machine until the database moves to a shared service.

1. Install the Fly CLI and sign in:

   ```bash
   fly auth login
   ```

2. Change `app` in `fly.toml` to a name that is free in your organization. Keep `primary_region` near your players.

3. Create the app and the volume in the same region. The app name must match `app` in `fly.toml`:

   ```bash
   fly apps create corporate-universe
   fly volumes create corporate_universe_data --region jnb --size 1
   ```

4. Set the AI secrets. Without them, chat uses scripted replies.

   ```bash
   fly secrets set AI_API_KEY=... AI_MODEL=gpt-4o-mini
   ```

   A Google Gemini key also works. Use a secret name of `AI_API_KEY`, `GEMINI_API_KEY` or
   `GOOGLE_API_KEY`; the server then uses Google's OpenAI-compatible endpoint with model
   `gemini-3.5-flash-lite` unless you set `AI_MODEL`.

   Optional: `AI_BASE_URL` for an OpenAI-compatible provider, and `AI_MAX_MESSAGES_PER_HOUR` (default 60).

   Fallback settings: `AI_FALLBACK_MODELS` (comma-separated list, tried in order),
   `AI_FALLBACK_MODEL` (one model), `AI_FALLBACK_BASE_URL` and `AI_FALLBACK_API_KEY`.
   On Gemini the server uses `gemini-3.5-flash-lite,gemini-3-flash-preview,gemini-3.5-flash,gemini-3.6-flash,gemini-3.8-flash`
   as fallbacks when the primary model is another Gemini model. A fallback key must have billing
   enabled. A key that returns 401 or 403 is skipped for 10 minutes; the fallback
   models then use the primary key.

   Check a live reply from a machine that has the key:

   ```bash
   npx tsx scripts/ai-live-check.ts
   ```

5. Deploy:

   ```bash
   npm run deploy
   ```

6. Check the health route:

   ```bash
   fly status
   curl https://YOUR-APP.fly.dev/api/health
   ```

The database file is `/data/corporate-universe.db` on the volume. It survives deploys and restarts. `fly apps destroy` deletes the app; delete the volume separately if you want a clean world.
