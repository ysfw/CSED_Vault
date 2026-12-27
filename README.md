<div align="center">

<img src="frontend/public/app-logo.png" alt="CSED Vault logo" width="64" height="64" />

# CSED Vault

**Persistent Resource Hub for CSED Students**

Single-department academic archive built with Angular 21, Supabase (PostgreSQL, Auth, RLS, Edge Functions), and Web Push.

<p>
  <img src="https://img.shields.io/badge/Angular-21-DD0031?style=flat-square&logo=angular&logoColor=white" alt="Angular 21" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.9" />
  <img src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/PWA-Service%20Worker-5A0FC8?style=flat-square&logo=pwa&logoColor=white" alt="PWA" />
  <img src="https://img.shields.io/badge/Vercel-Deployed-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
</p>

<p>
  <a href="#architecture-and-stack">Architecture</a> ·
  <a href="#database-and-notifications">Database</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#moderation-and-roles">Moderation</a> ·
  <a href="#verification">Verification</a>
</p>

</div>

Students submit external study resources (links, videos, papers, tools) and advice organized by subject, year group, and optional lecture/unit. Approved submissions surface on subject pages and contribute to the contributor leaderboard, replacing scattered group chats and ad-hoc Drive folders with a moderated archive that persists across student generations.

## Demo

https://github.com/user-attachments/assets/b1e37604-b5a0-41c7-b3c7-127eb5fc69c6

## Architecture and stack

There is no custom backend server. The Angular 21 SPA talks directly to Supabase using `@supabase/supabase-js` with Google OAuth and Row Level Security (RLS). When a moderator approves a post, a PostgreSQL trigger invokes the `notify-users` Deno Edge Function to dispatch Web Push notifications to subscribed students in the relevant year group.

| Layer | Technology |
| :--- | :--- |
| Frontend | Angular 21 (zoneless, standalone components, signals), Angular Router, Angular Service Worker (PWA), vanilla CSS |
| Backend / BaaS | Supabase (PostgreSQL, Google OAuth, Row Level Security, database triggers, Deno Edge Functions) |
| Push notifications | Web Push (`web-push` + VAPID keys) delivered via `ngsw-worker.js` |
| Testing | Vitest, jsdom |
| Hosting | Vercel (Root Directory: `frontend`) |

<details>
<summary>Repository layout</summary>

```text
CSED_Vault/
├── frontend/
│   ├── angular.json
│   ├── ngsw-config.json
│   ├── package.json
│   ├── vercel.json
│   ├── public/                # app-logo.png, nav-logo.png, manifest.webmanifest
│   └── src/
│       ├── environments/      # Supabase URL, anon key, VAPID public key
│       └── app/
│           ├── core/          # Auth/admin guards, models, Supabase & feature services
│           ├── features/      # Home, subject, submit, leaderboard, my-posts, settings, auth, admin
│           └── shared/
│               └── components/ # Nav, post card, toast
└── supabase/
    ├── config.toml
    ├── functions/
    │   └── notify-users/      # Deno Edge Function for Web Push dispatch
    └── migrations/            # 001–021 sequential SQL migrations
```

</details>

## Database and notifications

All schema definitions, constraints, triggers, views, RLS policies, and seed data live in `supabase/migrations/` (`001` through `021`).

### Core tables and views

- `subjects`, `units`, `year_groups`, and `subject_year_groups` model the curriculum hierarchy and elective/year-group mappings.
- `posts` stores submitted resources and advice with an approval workflow (`status`) and text-length constraints.
- `votes` tracks user votes on posts and updates vote counts via trigger (`on_vote_change`).
- `profiles` and `user_roles` manage synced Auth user metadata (`on_auth_user_sync`) and admin/moderator privileges.
- `user_preferences` and `push_subscriptions` store per-user notification opt-ins and Web Push endpoints.
- `leaderboard` and `leaderboard_profiles` views rank top contributors using hardened security-invoker rules.

### Migration summary

| Range | Purpose |
| :--- | :--- |
| `001`–`004` | Core schema, year groups, push subscriptions schema, and initial webhook trigger |
| `005`–`008` | Subject seeds, electives, duplicate year-group fix, and 2020 curriculum subjects |
| `009`–`015` | Leaderboard profiles view, post titles, approval workflow, user post visibility, text limits, and notify-on-approval trigger |
| `016`–`021` | Lecture seeds, leaderboard security fixes, security hardening, subject sections, and general notifications |

### Approval-triggered Web Push

1. A moderator approves a submission in the admin queue (`/admin/pending`).
2. `trigger_notify_users_on_approve` (migration `015`) fires on `UPDATE` of `public.posts` when `status` transitions to `'approved'`.
3. The `notify-users` Edge Function verifies the transition, reads subscribed endpoints with the service-role key (bypassing RLS), and dispatches Web Push payloads via VAPID.

## Quick start

### 1. Install frontend dependencies

```bash
cd frontend
npm ci
```

### 2. Configure environment variables

Edit `frontend/src/environments/environment.ts` (and `environment.prod.ts` for production):

```typescript
export const environment = {
  production: false,
  supabaseUrl: 'https://<your-project-id>.supabase.co',
  supabaseKey: '<your-anon-key>',
  vapidPublicKey: '<your-vapid-public-key>',
};
```

### 3. Apply Supabase migrations

Run migrations `001` through `021` in order using either the Supabase CLI or the SQL Editor in the Supabase Dashboard:

```bash
npx supabase db push
```

### 4. Configure Web Push (Edge Function)

```bash
# Generate VAPID keys
npx web-push generate-vapid-keys

# Store secrets in Supabase
npx supabase secrets set --project-ref <your-project-ref> \
  VAPID_PUBLIC_KEY=<your-public-key> \
  VAPID_PRIVATE_KEY=<your-private-key>

# Deploy the Edge Function
npx supabase functions deploy notify-users --project-ref <your-project-ref>
```

Paste the generated `VAPID_PUBLIC_KEY` into both `frontend/src/environments/environment.ts` and `frontend/src/environments/environment.prod.ts`.

### 5. Run locally

```bash
cd frontend
npm start
```

Open `http://localhost:4200/`.

> **Testing Web Push locally:** `ng serve` does not serve `ngsw-worker.js`. Build and serve the production bundle instead:
> ```bash
> cd frontend && npm run build
> npx http-server dist/csed-vault/browser -p 8080
> ```

### 6. Deploy on Vercel

Set the Vercel project's **Root Directory** to `frontend` so builds pick up `frontend/package.json` and SPA rewrites from `frontend/vercel.json`.

## Moderation and roles

To grant a user admin or moderator access:

1. Copy their `user_id` from **Authentication → Users** in the Supabase Dashboard.
2. Insert a row into `public.user_roles`:

```sql
INSERT INTO public.user_roles (user_id, role)
VALUES ('<user-id>', 'admin');
```

Admins get access to `/admin` to manage subjects, units, year groups (`/admin/subjects`), and the pending submission queue (`/admin/pending`).

## Verification

```bash
# Production build
cd frontend && npm run build

# Unit tests (Vitest)
cd frontend && npm test -- --watch=false
```
