# Planner Web

Next.js 15 (App Router, plain JavaScript) frontend for the Planner fitness tracker: today's workout, one-tap check-off, streaks/history, and exercise demo videos. Responsive (phone bottom tabs, desktop sidebar) and installable as a PWA.

The API lives in its own repo (`planner-server`). Requests to `/api/*` are proxied to `API_URL` by `next.config.mjs`, so the browser sees one origin and the auth cookie stays first-party (no CORS).

## Local setup
```bash
npm install
cp .env.example .env.local   # API_URL=http://localhost:4000
npm run dev                  # http://localhost:3000 (start the API first)
```

## Screens
| Route | What it does |
|---|---|
| `/today` | Today's sessions from your active plan; tick items, mark the session done, watch demos, add a note |
| `/plans`, `/plans/[id]` | Your plans (one active), weekly editor: sessions per day, items with sets/reps/weight/time/distance/rest, drag to reorder, copy a day, templates |
| `/library` | Exercise demos: YouTube links, uploaded videos (Cloudinary), other links, form cues; admin can share |
| `/history` | Streak and completion stats, month calendar, 12-week heatmap; tap a day to see or back-fill it |
| `/settings` | Name, timezone, custom session types, password, theme, sign out |
| `/admin` | (admin) Invite codes/links, activate/deactivate/promote/delete users |
| `/login`, `/register` | Sign in; register with an invite code (`/register?code=XXXX-XXXX` prefills it) |

## Stack
Tailwind CSS v4, shadcn/ui (Base UI, JS), TanStack Query, React Hook Form + Zod, dnd-kit, lucide-react, next-themes.

## Deploy (Vercel)
1. Deploy the API first (see the server repo) and note its URL.
2. Push this repo to GitHub and import it in Vercel (framework: Next.js).
3. Set the env var `API_URL=https://<your-api>.onrender.com`.
4. Deploy, then set the API's `CLIENT_ORIGIN` to the Vercel URL.
5. On your phone, open the site and choose **Add to Home Screen** (iOS Safari: Share → Add to Home Screen).
