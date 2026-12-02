# Astitvam (DeepTutor) — Setup, Hosting & Feature Walkthrough

This guide covers running the app locally, hosting the frontend on **Vercel** with the backend on **Railway**, managing user accounts, using **Research Collaboration**, resetting the app, and running automated tests.

---

## 1. Running Locally in Terminal

From the project root (`/Users/skumarr/Desktop/AIExplorations/Antigravity/DeepTutor`):

```bash
# Start both backend and frontend together
.venv/bin/deeptutor start
```

Or activate the virtual environment first:

```bash
source .venv/bin/activate
deeptutor start
```

Once running:
- **Frontend:** http://localhost:3782
- **Backend API:** http://localhost:8001

Press `Ctrl+C` in the terminal to stop both servers.

### Useful CLI Commands

```bash
deeptutor serve --port 8001                 # Start API server only
deeptutor chat                              # Interactive CLI chat REPL
deeptutor run chat "Explain Fourier series" # Run a single turn from CLI
deeptutor kb list                           # List knowledge bases
```

---

## 2. Hosting on Vercel (Frontend) + Railway (Backend)

Because the backend uses WebSockets (`/ws`, `/api/collaboration/ws`, `/ws/books`, `/ws/mastery`, `/ws/questions/judge`), persistent SQLite/file storage (`data/`), and long-running background jobs, it runs on **Railway** while the Next.js frontend (`web/`) runs on **Vercel**.

### Step 1: Deploy the Backend on Railway

1. Go to [railway.com](https://railway.com) → **New Project → Deploy from GitHub repo** → select `DeepTutor` (branch `sunilV1`).
2. Railway automatically uses the root `Dockerfile`.
3. Under **Settings → Networking**, click **Generate Domain** (port **`8001`**) to get your backend URL (e.g. `https://deeptutor-production-49018670.up.railway.app`).
4. Under **Variables**, add:
   - `PORT` = `8001`
   - `AUTH_ENABLED` = `true`
   - `AUTH_COOKIE_SECURE` = `true`
   - `CORS_ORIGIN` = `https://your-vercel-domain.vercel.app` *(allows direct `FormData` file uploads > 4.5 MB)*
   - *(Optional, for Math Animator)*:
     - `DEEPTUTOR_EXTRAS` = `math-animator`
     - `DEEPTUTOR_APT_PACKAGES` = `ffmpeg libcairo2-dev libpango1.0-dev pkg-config`
5. **Attach a Persistent Volume (Required):**
   - On the Railway project canvas, click **`+ Create` → Volume**, attach it to your `DeepTutor` service, and set **Mount Path** to:
     ```
     /app/data
     ```
   - Without this volume, every Railway redeploy creates an empty `/app/data` folder and asks you to create a new account.

### Step 2: Deploy the Frontend on Vercel

1. Go to [vercel.com](https://vercel.com) → **Add New Project** → import `DeepTutor`.
2. Under **Project Settings**:
   - **Root Directory:** `web`
   - **Application Preset:** `Next.js`
   - **Production Branch** (under *Environments → Production → Branch Tracking*): `sunilV1`
   - **Build Command:** `npm run build`
   - **Install Command:** `npm ci --legacy-peer-deps`
3. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_API_BASE` = `https://your-railway-domain.up.railway.app`
   - `NEXT_PUBLIC_API_BASE_EXTERNAL` = `https://your-railway-domain.up.railway.app`
   - `NEXT_PUBLIC_AUTH_ENABLED` = `true`
4. Click **Deploy** (or **Redeploy** after changing environment variables).

### How Cross-Origin Auth, WebSockets & Uploads Work

- **WebSockets:** `resolveWsUrl()` in `web/shared/api/client.ts` fetches an authenticated JWT from `GET /api/auth/ws-token` (proxied with your session cookie) and connects directly to `wss://<railway-domain>/...`.
- **Large Uploads (> 4.5 MB):** `apiFetch()` in `web/shared/api/client.ts` sends `FormData` uploads directly to Railway with `Authorization: Bearer <token>`, bypassing Vercel's 4.5 MB serverless payload limit.

---

## 3. User Accounts & Presets

- **First registered user** becomes **Admin** (`role: "admin"`).
- Additional users can be created via `/register` or **Admin → Users** (`/admin/users`).
- **Account Presets:**
  - **Standard:** Full access to all modes (`Chat`, `Deep Solve`, `Deep Research`, `Visualize`, `Math Animator`, etc.) and personal settings.
  - **Learner:** Restricted learning account (`chat`, `immersive_reading`, `mastery_path` only). Switch a user from **Learner** to **Standard** in `/admin/users` if they need all modes.
- **LLM Access:** Non-admin users need at least one LLM model configured by the admin (in **Settings → Language models**) and granted to them (in `/admin/users`).

---

## 4. Research Collaboration Walkthrough

1. **Open Collaboration:** Go to **Settings → Learning & conversation → Collaboration** (`/settings/collaboration`).
2. **Choose Sync Mode:**
   - **Real-time:** Connects over `/api/collaboration/ws` to receive requests, acceptances, and shared items live.
   - **Async (manual):** Refreshes on page load or when clicking **Refresh**.
3. **Connect with Another User:**
   - Search by username under **Connect with researchers** (auto-selects when 1 match remains), add an optional note, and click **Send request**.
   - The recipient receives a notification in the **Notifications** bell (top-left workspace menu) and can **Accept** or **Decline** in `/settings/collaboration`.
4. **View Collaborator Dashboard:**
   - Click **View dashboard** on any collaborator card to see their overall mastery %, topics studied, active/completed paths, estimated time spent, and per-path breakdown.
5. **Share & Preview Items:**
   - Share from **Knowledge Base** detail (`Share` button), **Mastery Path** page (`Share` button), **Deep Research** chat results (`Share` button), or directly from the collaborator card (**Share item**).
   - Recipients can click any shared item in the collaborator's dashboard to open a **read-only preview** (KB file list, Mastery Path modules, or Deep Research report markdown).
   - Sharers can revoke a shared item at any time, or remove the collaborator (with confirmation).

---

## 5. Resetting the App to a Fresh State

1. Sign in as **Admin** and go to **Settings → General**.
2. Scroll to **Reset configurations** and click **Reset all configurations** → confirm in the dialog.
3. This calls `POST /api/settings/reset`, which:
   - Resets all settings, model profiles, providers, drafts, and cached LLM/embedding clients.
   - Deletes all runtime data under `data/` (chats, learning progress, knowledge bases, collaborations, accounts, and logs).
   - Re-initializes clean defaults, clears browser `localStorage`/`sessionStorage`, and redirects to `/`.

---

## 6. Running Automated Tests

### Backend Tests (`pytest`)

```bash
# Collaboration unit + E2E API tests + auth password tests
.venv/bin/python -m pytest tests/api/test_collaboration_api.py tests/api/test_auth_password.py deeptutor/collaboration/tests/test_collaboration.py -v
```

### Frontend Typecheck & Tests (`tsc` + `vitest`)

```bash
cd web
npx tsc --noEmit
npx vitest run tests/collaboration-and-ws.spec.ts tests/settings-reset.spec.tsx
```

---

## 7. Quick Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Asks to create an account after every Railway deploy | No persistent Volume mounted | Attach a Railway Volume at `/app/data` |
| `Error code: 429` in chat | LLM API key rate limit or quota exhausted | Wait ~60s and retry, or check provider billing/model in **Settings → Language models** |
| `413 FUNCTION_PAYLOAD_TOO_LARGE` on upload | Upload routed through Vercel's 4.5 MB proxy | Ensure `CORS_ORIGIN` is set on Railway and `NEXT_PUBLIC_API_BASE` is set on Vercel |
| Non-admin user cannot select modes | Account preset is set to `Learner` | Change preset to `Standard` in `/admin/users` |
| `math_animator requires optional dependencies` | `manim` not installed in container | Set `DEEPTUTOR_EXTRAS=math-animator` and `DEEPTUTOR_APT_PACKAGES=ffmpeg libcairo2-dev libpango1.0-dev pkg-config` on Railway |
