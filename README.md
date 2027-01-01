# StudySync — Multi-User Study Productivity & Focus Tracker

A full-stack, multi-user SaaS productivity application built with **Next.js 14 (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, **Lucide Icons**, and **Supabase (Auth + PostgreSQL + RLS)**.

> Note: The separate login-free static GitHub Pages version remains untouched in `../studysync`.

## Features
- **Authentication & Multi-User Isolation:** Register, login, logout, email confirmation, forgot/reset password, persistent SSR cookie sessions via `@supabase/ssr`, and strict PostgreSQL Row Level Security (RLS).
- **Dashboard:** Personalized greeting, timezone-aware date, daily goal progress bar, KPI cards, 7-day bar chart, 35-day activity heatmap, upcoming tasks, and recent sessions.
- **Focus Timer (Microsoft Clock-inspired):** Circular SVG progress ring, 25/45/50/60 min presets + custom duration, short/long breaks, optional auto-transition, motivational messages, Web Audio chime, browser notifications, subject & task association, wall-clock refresh recovery, and idempotent duplicate-proof saving (actual elapsed time only).
- **My Tasks:** Separate **Major Tasks** (description, category, priority, status, deadline, overdue badges) and **Minor Tasks** (notes, due date, reminder datetime, quick completion), with search, filters, and one-click Focus launch.
- **Subjects:** Color-coded subjects, weekly hour goals, progress bars, total hours, sessions, and open task counts.
- **Study Analytics:** Daily/7-day/30-day/month/custom filters, total & avg daily hours, goal completion %, most productive day, top subject, focus session stats, Recharts daily bar / weekly comparison / 6-month trend / subject donut / tasks bar charts, and 12-week streak heatmap.
- **Calendar:** Interactive monthly calendar highlighting streak days, grace days, study totals, and task deadlines, with a day-detail side panel.
- **Profile & Settings:** Profile details, IANA timezone selector, daily study goal, default focus/break lengths, auto-transition, sound & notification toggles, optional grace days per week, and Light / Dark / System themes.

## Database Schema & Security
All 8 tables live in [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql):
1. `profiles`
2. `user_settings`
3. `subjects`
4. `major_tasks`
5. `minor_tasks`
6. `focus_sessions` (client UUID primary key prevents duplicate inserts)
7. `study_records` (trigger-maintained, read-only to clients)
8. `daily_streaks` (trigger-maintained, read-only to clients; supports timezone-safe days & optional grace days)

Composite foreign keys `(subject_id, user_id)`, `(major_task_id, user_id)`, and `(minor_task_id, user_id)` ensure users can never link records across accounts, even with direct API calls.

## Local Setup
### 1. Prerequisites
- **Node.js 18.18+** (or 20 LTS / 22 LTS) and `npm`
- A free [Supabase](https://supabase.com) project

### 2. Configure Supabase
1. Create a new Supabase project.
2. Open **SQL Editor → New Query**, paste the contents of `supabase/migrations/0001_initial_schema.sql`, and click **Run**.
3. Open **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (change to your Vercel URL in production)
   - **Redirect URLs:**
     - `http://localhost:3000/auth/callback`
     - `https://YOUR-VERCEL-DOMAIN.vercel.app/auth/callback`
4. Open **Project Settings → API** and copy your **Project URL** and **anon / publishable key** (never use `service_role`).

### 3. Install & Run
```bash
cp .env.example .env.local
# Edit .env.local with your Supabase URL, anon key, and NEXT_PUBLIC_SITE_URL

npm install
npm run typecheck
npm run build
npm run dev
```
Open `http://localhost:3000`.

## Deploy to Vercel
1. Push `studysync-saas` to a GitHub repository.
2. In Vercel, click **Add New → Project** and import the repository (Framework Preset: **Next.js**).
3. Add Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` (`https://your-domain.vercel.app`)
4. Deploy, then add `https://your-domain.vercel.app/auth/callback` to Supabase **Authentication → URL Configuration → Redirect URLs** and update **Site URL**.
5. Verify `/api/health` returns `{"ok": true, "supabaseConfigured": true}`.

## End-to-End Test Checklist
- [ ] Register User A, confirm email, log in, refresh page (stays logged in).
- [ ] Create a subject, a major task, and a minor task.
- [ ] Run a 1-minute focus session; refresh mid-session (timer recovers elapsed time); finish & verify total updates on Dashboard, Analytics, and Calendar.
- [ ] Start another session and click **Finish & Save** after ~15 seconds; verify only actual elapsed seconds (~15s) are recorded.
- [ ] Set Daily Goal to `1` minute in Settings; verify streak turns `1 day` and duplicate sessions on the same day do **not** increment it to 2.
- [ ] Toggle **Grace Days** on/off and verify streak settings persist.
- [ ] Switch Light / Dark / System theme.
- [ ] Register User B in an incognito window; verify none of User A's subjects, tasks, sessions, or analytics appear.
- [ ] Test Forgot Password → email link → Reset Password.
- [ ] Log out and log back in; verify all data persists from PostgreSQL.
