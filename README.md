# Priorities

A private, single-user web app for a calm, bird's-eye view of everything in flight, and a week that fits inside sustainable hours.

Next.js 16 (App Router, TypeScript, Tailwind 4) · Postgres via Prisma 6 · Auth.js (Google sign-in, restricted to one email).

## Screens

| Route | What it does |
|---|---|
| `/` Today | 10-second energy check-in, today's items against the day's budget, anchors and meetings in time order, low-energy "what to move and where" suggestions |
| `/week` Sunday review & planner | Drag items and weekly-quota routines onto days; capacity bars, collision and overload warnings; last week's routines kept vs missed, neglected goals, energy patterns, done list |
| `/inbox` Triage | Accept / edit / dismiss new items; pull Granola action items, paste meeting notes, upload or paste a syllabus |
| `/timeline` | Deadlines and milestones over the next 3 or 6 months |
| `/goals` | 2-year goals, quarterly milestones, linked items, neglect alerts |
| `/routines` | Fixed anchors and weekly quotas |
| `/settings` | Hours, budgets, thresholds, connections, areas |

Quick-add is in the header on every screen: `help Sam move Sat M`, `draft ch. 5 +novel by Dec 15 L`, `call landlord tomorrow S #life`.
Tokens: size `S/M/L` · a day (`Sat`, `tomorrow`, `12/5`, `Dec 5`) schedules it · `by`/`due <day>` sets a deadline · `#area` · `+goal`.

## How the capacity model works

- Sizes are points: S = 1, M = 2, L = 4. A weekday budget of 6 means one L plus smalls, or two M plus smalls. Weekends default to 8.
- Every 1.5 hours of calendar blocks removes a point. A day with 4+ meeting hours is "meeting-heavy".
- A low-energy check-in multiplies the budget by 0.6.
- Warnings: two L items on one day, an L on a meeting-heavy day, over budget, day-job (Origin Social) work on a day off, work meetings outside 8am–6pm, anything running past the 9pm hard stop. Small day-job items on Sunday fit the prep block without a flag.
- Routines are protected time: anchors are never moved, and count as kept unless you tap one as skipped. Quota sessions count as kept once their day passes unless marked skipped.
- Horizons auto-promote as deadlines approach (≤7 days → This week, ≤31 → This month, ≤92 → This quarter). They never move later on their own.

All numbers are editable in Settings.

## External services (stubs in v1)

Each lives behind an interface in `src/lib/services/`:

- `calendar.ts`: `CalendarProvider`. The stub produces deterministic fake meetings for a "Personal" and an "Origin Social" calendar. Real calendar IDs belong in env vars, never in code.
- `notes.ts`: `MeetingNotesProvider` (Granola). Three sample meetings, plus an action-item extractor that also powers "paste meeting notes". It keeps lines assigned to the owner (`OWNER_FIRST_NAME`, default Neil) and skips other people's.
- `syllabus.ts`: `SyllabusExtractor`. Reads PDF text with `unpdf` and pattern-matches dated assignments. Manual entry is always available.

## Running locally

```bash
cp .env.example .env          # then fill in DATABASE_URL
npm install
npx prisma migrate dev        # creates tables
npm run db:seed               # areas, goals, routines, sample items
npm run dev                   # http://localhost:3000
npm test                      # planner / parser / extractor unit tests
```

With `AUTH_DEV_BYPASS="true"` sign-in is skipped in development. It is ignored in production.

## Deploying

Step-by-step instructions with links: see [DEPLOY.md](DEPLOY.md). Summary:

1. Create a hosted Postgres (Neon or Supabase) and set `DATABASE_URL`.
2. Create a Google OAuth client (web), redirect URI `https://<your-domain>/api/auth/callback/google`; set `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`.
3. Set `AUTH_SECRET` (`npx auth secret`), `ALLOWED_EMAIL` (the one Google account allowed in), `APP_TIMEZONE`.
4. On Vercel, the build runs `prisma generate`, `prisma migrate deploy` and the (idempotent) seed before `next build`, so the database sets itself up.
