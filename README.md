# SPL Live: Softqube Premier League live score

A Next.js 16 app and installable PWA. It uses the same Supabase database, table, security rules and realtime as the first static version.

- `/` is the live page everyone opens. It has Live, Scorecard and Squads tabs.
- `/score` is the scorer page, locked by a password.
- Phones can install it to the home screen (Install button in the header, or Share → Add to Home Screen on iPhone). It keeps working on a weak signal.

## Commands

| Command                          | What it does                                                        |
| -------------------------------- | ------------------------------------------------------------------- |
| `npm install`                    | Install dependencies (Node 22+)                                     |
| `npm run dev`                    | Dev server on http://localhost:3000                                 |
| `npm run build` then `npm start` | Production build and server                                         |
| `npm run check`                  | Lint, typecheck and Prettier. Run it before every push              |
| `node scripts/make-avatars.mjs`  | Rebuilds the 40 player cartoons in `public/avatars` (all different) |
| `node scripts/make-brand.mjs`    | Rebuilds the logo, app icons and share image                        |

## Settings (environment variables)

| Variable                               | Default                                                    |
| -------------------------------------- | ---------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | The project URL in `src/lib/config.ts` (public)            |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable key in `src/lib/config.ts` (public)        |
| `NEXT_PUBLIC_MATCH_ID`                 | `spl-2026` in production, `spl-test` on preview deploys    |
| `NEXT_PUBLIC_LOCAL_MODE=1`             | Test mode: no database, the match is saved in this browser |
| `NEXT_PUBLIC_SITE_URL`                 | Production URL for share links                             |

Preview deploys (any branch other than `main`) score into the `spl-test` row, so testing never touches the real match.

**Secrets:** the service-role key, JWT secret and Postgres passwords live only in Vercel env vars and `.env` / `.env.local`, which are git-ignored. The app never reads them. Never commit them, and never import them into `src/`.

## Player cartoons

Every squad player (ids `a1`–`a13`, `b1`–`b13`) has their own cartoon in `public/avatars`. Players the scorer adds on the day get the spares `x1`–`x14`. Art: [Croodles](https://www.dicebear.com/styles/croodles/) by vijay verma, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), generated with DiceBear. The credit line on the Squads tab must stay.

## Supabase setup (done 9 Dec 2026)

- The database was created through Vercel Marketplace on the Vercel project `spl-live`, region Mumbai (`bom1`).
  The Supabase project ref is `odgxcivtnrpcwxcoxzit`. To open it, go to Vercel → Storage, or run `vercel integration open supabase`.
- `supabase-setup.sql` has already been run.
- The scorer user `scorer@spl-live.app` exists and is confirmed. To change the password, go to Supabase → Authentication → Users.

## Deploy

The GitHub repo is connected to Vercel, so a push to `main` deploys to production. Other branches get preview deploys.

## Files

| Path                     | What it does                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------ |
| `src/lib/engine.ts`      | Scoring rules. It replays the list of ball events, so Undo just removes the last one |
| `src/lib/store.ts`       | Supabase read, write, realtime and sign-in, or local test mode. Offline queue        |
| `src/lib/seed.ts`        | Teams, squads, rules and start time (used once, when the match is created)           |
| `src/components/live/`   | Live page shell, tabs and team-kit theme                                             |
| `src/components/score/`  | Scoreboard, scorecard, squads, charts and ball glyphs                                |
| `src/components/scorer/` | Scorer page                                                                          |
| `src/components/pwa/`    | Service worker registration and Install button                                       |
| `public/sw.js`           | Service worker (offline cache)                                                       |
| `src/styles/`            | All app styles (black and white kit theme)                                           |
| `supabase-setup.sql`     | Creates the table. Anyone can read it; only the scorer account can write             |

## Scorer quick guide

- **Sign in the day before** on the phone you'll score with. It stays signed in.
  - If you tested the app, open **More → Reset scores** to clear the test data.
- **Setup:** check the overs (11–20) and the squads, enter the toss, then tap **Start match**.
- **Openers:** tap the striker first, then the non-striker.
- **Each ball:** tap the runs.
  - **Wide** and **No ball** ask how many runs were run or hit.
  - **5+** is for overthrows.
- **Wicket:** pick how the batter was out.
  - On a free hit, only run out is offered.
  - For a stumping or run out off a wide, choose **Wide** under Delivery first.
- **Undo** removes the last tap, including a wrong bowler or batter choice.
- **Retired hurt** is not a wicket. The player shows up in the New batter list again when they want to come back.
- **More menu:**
  - Change the bowler mid-over (for an injury)
  - Edit squads: add or remove players at any time
  - Change overs per innings
  - End the innings early
  - Reset scores
- **Bad signal:** keep scoring. Taps are kept on the phone and sent when the signal returns. The line under the pad says "No signal" while that's happening.
- **Tie:** the app asks for the Super Over openers automatically. The Super Over is 1 over with 2 wickets, and the team that batted second bats first.
