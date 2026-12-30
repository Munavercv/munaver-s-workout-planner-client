# Planner

Fitness plan tracker: today's workout, one-tap check-off with actual results, streaks/history, and exercise demo videos. Responsive (phone bottom tabs, desktop sidebar) and installable as a PWA.

One Next.js 15 app (App Router, plain JavaScript) with MongoDB. The UI and the API deploy together, e.g. to Vercel. Requires Node 22.9+.

## Local setup
```bash
npm install
cp .env.example .env   # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up -d   # local MongoDB on 127.0.0.1:27017
npm run seed           # creates the first admin account
npm run dev            # http://localhost:3000
```

## Scripts
| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server (UI + API) |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run seed` | Create/promote the admin from `ADMIN_*` env vars (safe to re-run; `RESET_ADMIN_PASSWORD=true` to reset) |
| `npm run seed:demo` | Fill a demo account with two years of made-up training (local databases, or ones named `…dev`; re-running replaces it) |
| `npm test` | API tests (Vitest) against a throwaway `planner_test` DB on the Docker Mongo (override with `TEST_MONGODB_URI`; the name must contain "test") |
| `npm run lint` | ESLint |

## Local database (Docker)
| Command | What it does |
|---|---|
| `docker compose up -d` | Start MongoDB in the background |
| `docker compose ps` | Check it's running / healthy |
| `docker compose down` | Stop it (data is kept) |
| `docker compose down -v` | Stop and **delete all local data** |
| `docker compose --profile ui up -d` | Also start mongo-express GUI at http://localhost:8081 |
| `docker exec -it planner-mongo mongosh planner` | Open a Mongo shell |

## Code layout
| Path | What's there |
|---|---|
| `app/` | Pages (`(auth)`, `(app)`) and `api/[...path]/route.js`, which hands every `/api/*` request to the API |
| `components/`, `lib/` | UI components, client hooks and helpers |
| `server/` | The API: `routes.js` (route table), `http/` (request handling, auth, rate limiting, errors), `controllers/`, `services/`, `models/` (Mongoose), `utils/`, `config/` |
| `middleware.js` | Without a session cookie, redirects every page except `/` to `/login`; with one, sends `/` to `/today` (the API does the real auth check) |
| `scripts/seed.js` | Admin seed script |
| `test/` | API tests; `test/request.js` calls the handler in-process |

## Screens
| Route | What it does |
|---|---|
| `/` | Landing page for signed-out visitors; signed-in ones go to `/today` |
| `/today` | Today's sessions from your active plan; tick items, mark the session done (records actual results against the targets), move or skip a session, log an extra workout, watch demos |
| `/plans`, `/plans/[id]` | Your plans (one active), weekly editor: sessions per day, items with sets/reps/weight/time/distance/rest, drag to reorder, copy a day, templates |
| `/library` | Exercise demos: YouTube links, uploaded videos (Cloudinary), other links, form cues; admin can share |
| `/history` | Streak and completion stats, month calendar, 12-week heatmap; tap a day to see or back-fill it |
| `/calendar` | Training totals for a week, month or year against the one before: workouts, time, distance, elevation, calories; filter by sport and planned/extra; calendar, chart and breakdown by sport |
| `/settings` | Name, timezone, custom session types, password, theme, sign out |
| `/admin` | (admin) Invite codes/links, activate/deactivate/promote/delete users |
| `/login`, `/register` | Sign in; register with an invite code (`/register?code=XXXX-XXXX` prefills it) |

## Importing from Strava or Komoot
"Import from file" in the results form and in "Log extra workout" reads a FIT, TCX or GPX file (also `.gz`) and fills in distance and time, plus speed or pace, elevation, calories and heart rate when the file has them. It's free: no API key or paid plan. Files are read in the browser (`lib/activity-file.js`); only the summary numbers are saved, never the route.

| From | How (on the website, not the phone app) |
|---|---|
| Strava | Open the activity → ••• → *Export Original* (often FIT, the most complete) or *Export GPX*. For TCX, add `/export_tcx` to the activity's address |
| Komoot | Open the completed tour → *Download GPX* (its region must be unlocked) |

**Many at once:** History → "Import past activities" takes several files, or the ZIP from Strava's account download (Strava website → Settings → My Account → *Download or Delete Your Account* → request your archive; you don't have to delete anything). You check a list before anything is saved:
- An activity goes to that day's unfinished session of the same sport, otherwise it becomes an extra workout. You can change either.
- Activities you already imported are skipped, so importing the same files again is safe.
- Like logging by hand, it goes back one year. Days before tracking started only get extra workouts, so they can't create missed days.

GPX has no calories, so type them in. Its moving time and elevation are worked out from the track and can differ slightly from what the app shows.

## API overview
All routes are under `/api`. Everything except auth/health needs the session cookie (httpOnly JWT), and every query is scoped to the signed-in user (another user's plan returns 404).

| Area | Routes |
|---|---|
| Auth | `POST /auth/register` (invite code) · `POST /auth/login` · `POST /auth/logout` · `GET/PATCH /auth/me` · `POST /auth/me/password` |
| Plans | `GET/POST /plans` · `GET/PUT/DELETE /plans/:id` · `POST /plans/:id/activate\|deactivate\|duplicate` · `GET /plans/templates` · `POST /plans/templates/:id/copy` |
| Days | `GET /today` · `GET /days/:date` · `PUT /logs/:date/:sessionId` (tick, items done, actual results per item, imported activity, notes, rating) |
| One-off changes | `PUT/DELETE /changes/:date/:sessionId` (skip or move one session) · `POST /breaks` · `POST /breaks/:id/end` · `DELETE /breaks/:id` · `POST /logs/:date/extra` · `DELETE /logs/:date/:sessionId` (extras only) · `GET /upcoming` · `POST /imports/preview` (suggests where each imported activity goes; saves nothing) |
| History | `GET /history?from&to` (per-day status) · `GET /stats` (streaks, completion %) · `GET /analytics?from&to` (finished workouts as numbers; the Calendar page adds them up) |
| Library | `GET/POST /exercises` · `GET/PUT/DELETE /exercises/:id` · `POST /exercises/:id/copy` · `GET /media/config` · `POST /media/sign` |
| Admin | `GET /admin/users` · `PATCH/DELETE /admin/users/:id` · `GET/POST /admin/invites` · `DELETE /admin/invites/:id` |

Key rules:
- **Dates** are `YYYY-MM-DD` in the user's timezone (set in Settings), so "today" is right wherever they are.
- **Logs snapshot the session**, so editing or switching plans never rewrites history.
- **Past days keep their schedule**: when the active plan is edited, switched, deactivated or deleted, the outgoing week is saved (`PastSchedule`). Days before the change are judged, shown and back-filled against what was planned then; the change counts from today.
- **Skips, moves and breaks** change one date, never the weekly plan. Skipped sessions are left out of streaks and completion %; a moved session counts on its new day (up to 7 days ahead).
- **Calendar totals** use the imported activity's numbers, or else the recorded results (× sets); plan targets never count. Elevation and calories only come from imports.
- **Extra workouts** count as workouts and make a rest day "done", but don't make up for a missed planned session or change completion %.
- **Streaks**: rest days, skipped days and an unfinished today never break a streak; days before your first plan was activated count as "untracked", not missed.
- **XP and levels**: every finished workout, planned or extra, is 100 XP; going from level L to L+1 takes L+1 workouts. Nothing is stored: it's worked out from the logs (`lib/game.js`), so undoing a workout takes its XP back.
- **Weekly goal**: the sessions planned from Monday to Sunday, without skipped ones or days before tracking started.
- **Sign-in rate limit**: 20 login/register attempts per IP per 15 minutes, counted in MongoDB so it holds across serverless instances.
- **Admin** manages accounts and invites, marks plans as templates and exercises as shared. Admins can't read other users' plans or logs.

## Deploy (Vercel + MongoDB Atlas + Cloudinary)
1. **MongoDB Atlas**: create a free M0 cluster and a database user with a strong password. Under *Network Access* allow `0.0.0.0/0` (Vercel has no fixed IPs). Copy the connection string and add the database name, e.g. `mongodb+srv://user:pass@cluster.xxxxx.mongodb.net/planner`.
2. **Cloudinary** (optional, for video uploads): create a free account and copy cloud name, API key and secret. Without it, YouTube/links still work.
3. **Vercel**: import the repo (framework: Next.js) and set these environment variables:
   - `MONGODB_URI`: your Atlas string
   - `JWT_SECRET`: a long random string (not the one you use locally)
   - Cloudinary keys if using uploads
4. **Create the admin** once, from your computer, against Atlas: put `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL` and a **strong** `ADMIN_PASSWORD` in a file such as `.env.production` (it's git-ignored), then run `node --env-file=.env.production scripts/seed.js`.
5. Check `https://<your-app>.vercel.app/api/health`, then sign in.
6. On your phone, open the site and install it: Android Chrome → ⋮ → **Install app**; iOS Safari → Share → **Add to Home Screen**.
