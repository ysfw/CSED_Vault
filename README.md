# CSED Vault

CSED Vault is a lightweight, single-department hub where students submit external resources (links, videos, papers, tools) and advice/tips, organized by subject and optionally by lecture/chapter. Built to persist across student generations, replacing the current scattered/ad-hoc state (group chats, random Drive folders, word of mouth).

## Features
- **Google OAuth**: Fast and secure sign-in using Supabase Auth.
- **Resource Sharing**: Upload links to resources (Drive, Youtube, etc.) tied to specific subjects and units.
- **Leaderboard**: Gamified experience showing top contributors.
- **Web Push Notifications**: Users can opt-in to receive native background notifications when a resource is added to their current Year Group.
- **PWA Ready**: Can be installed as a standalone app on desktop and mobile.

## Tech Stack
- **Frontend**: [Angular 21](https://angular.dev/) (Zoneless, Standalone Components, Signals).
- **Backend (Serverless)**: [Supabase](https://supabase.com/) (BaaS, Postgres, Auth, Edge Functions, Row Level Security).
- **Styling**: Vanilla CSS.
- **Hosting**: Deployed on [Vercel](https://vercel.com).

---

## 🚀 Local Development Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
You need to connect the app to your Supabase project. Edit `src/environments/environment.ts` and update it with your Supabase URL and Anon Key:

```typescript
export const environment = {
  production: false,
  supabaseUrl: 'https://<your-project-id>.supabase.co',
  supabaseKey: '<your-anon-key>',
  vapidPublicKey: '<your-vapid-public-key>' // See Notifications setup below
};
```

### 3. Run the Development Server
```bash
ng serve
```
Navigate to `http://localhost:4200/`.

> **Note on Push Notifications locally**: Angular's `ng serve` does not serve the Service Worker (`ngsw-worker.js`). To test push notifications locally, you must run a production build:
> `ng build`
> `npx http-server dist/csed-vault/browser -p 8080`

---

## 🗄️ Supabase Setup & Migrations

All database schema, tables, Row Level Security (RLS) policies, and seed data are stored in the `supabase/migrations/` folder.

To apply them to your Supabase project, go to the **SQL Editor** in your Supabase Dashboard and run them in order:
1. `001_schema.sql` (Core tables, enums, RLS policies)
2. `002_year_groups.sql` (Seed data for subjects and years)
3. `003_notifications.sql` (Push subscriptions schema)
4. `004_webhook_trigger.sql` (Database trigger for Edge Functions)

---

## 🔔 Web Push Notifications (Edge Functions)

When a user submits a new resource (Post), Supabase triggers an Edge Function via a Postgres Webhook to dispatch a Web Push Notification to all users subscribed to that Year Group.

### Setup Instructions

1. **Generate VAPID Keys**:
   If you haven't already, generate VAPID keys for Web Push.
   ```bash
   npx web-push generate-vapid-keys
   ```

2. **Set Secrets in Supabase**:
   Store the VAPID keys securely in your Supabase project's Edge Function environment.
   ```bash
   npx supabase secrets set --project-ref <your-project-ref> VAPID_PUBLIC_KEY=<your-public-key> VAPID_PRIVATE_KEY=<your-private-key>
   ```

3. **Deploy the Edge Function**:
   ```bash
   npx supabase functions deploy notify-users --project-ref <your-project-ref>
   ```

4. **Update Frontend**:
   Take the `VAPID_PUBLIC_KEY` you generated and paste it into `src/environments/environment.ts` and `environment.prod.ts` under the `vapidPublicKey` property.

---

## 🛡️ Moderation & Roles

To grant a user Admin or Moderator permissions:
1. Find their `user_id` in the **Authentication > Users** tab in Supabase.
2. Manually insert a row into the `user_roles` table:
   ```sql
   INSERT INTO user_roles (user_id, role) VALUES ('<user-id>', 'admin');
   ```

Admins gain access to the **Moderation** tab in the navigation bar to manage Subjects, Units, and Year Groups.
