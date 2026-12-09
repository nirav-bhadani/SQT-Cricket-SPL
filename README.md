# SPL Live: Softqube Premier League live score

Plain HTML + JavaScript with no npm and no build step. Supabase is loaded from the jsDelivr CDN.

- `/` is the live page everyone opens. It has Live, Scorecard and Teams tabs.
- `/score` is the scorer page, locked by a password.

While `js/config.js` is empty, the app runs in **local test mode**. The match is saved in this browser only, and tabs in the same browser update each other live.

## Supabase setup (done 9 Dec 2026)

- The database was created through Vercel Marketplace on the Vercel project `spl-live`, region Mumbai (`bom1`).
  The Supabase project ref is `odgxcivtnrpcwxcoxzit`. To open it, go to Vercel → Storage, or run `vercel integration open supabase`.
- `supabase-setup.sql` has already been run.
- The scorer user `scorer@spl-live.app` exists and is confirmed. To change the password, go to Supabase → Authentication → Users.
- `js/config.js` holds the Project URL and the **publishable** key. Both are public by design.
  Secret keys live only in Vercel env vars and `.env.local`, which is git-ignored. Never commit those.

## Deploy

The GitHub repo is connected to Vercel, so a push to `main` deploys to production.
To deploy by hand, run `vercel deploy --prod` in `E:\SPL`.

## Files

| File | What it does |
|---|---|
| `js/engine.js` | Scoring rules. It replays the list of ball events, so Undo just removes the last one |
| `js/store.js` | Supabase read, write and sign-in, or local test mode. Has an offline queue for the scorer |
| `js/view.js` | Live score, scorecard and teams HTML |
| `js/live.js` | Live page |
| `js/scorer.js` | Scorer page |
| `js/seed.js` | Teams, squads and rules from the WhatsApp announcement (used once, when the match is created) |
| `supabase-setup.sql` | Creates the table. Anyone can read it; only the scorer account can write |

## Scorer quick guide

- **Sign in the day before** on the phone you'll score with. It stays signed in.
  - If you tested the app, open **More → Reset scores** to clear the test data.
- **Setup:** check the overs (11–20) and the squads, enter the toss, then tap **Start match**.
- **Openers:** tap the striker first, then the non-striker.
- **Each ball:** tap the runs.
  - **Wide** and **No ball** ask how many runs were run or hit.
  - **5 / 7** is for overthrows.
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
