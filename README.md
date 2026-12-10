# The Sculptor — Backend API

Node/Express + **PostgreSQL via Prisma**. Sign-in is **Google OAuth**; the API then issues its own short-lived access token and a revocable refresh token as httpOnly cookies. All data lives in Postgres. The React web app talks only to this API — the database is never exposed to the browser.

## Requirements
- Node **22.18+** (Prisma 7 requirement) — check with `node -v`
- A PostgreSQL 14+ database
- A Google OAuth client ID (Google Cloud console → APIs & Services → Credentials)

## Setup
```bash
npm install express@4 cors helmet cookie-parser jsonwebtoken multer cloudinary dotenv express-rate-limit pg @prisma/client @prisma/adapter-pg
npm install -D prisma@7
cp .env.example .env                 # fill in DATABASE_URL, JWT secrets, GOOGLE_CLIENT_ID, Cloudinary

# local Postgres via Docker (or use Neon/Supabase and paste their URL)
docker run --name sculptor-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=sculptor -p 5432:5432 -d postgres:16

npm run db:migrate -- --name add_token_version   # applies the schema (incl. User.tokenVersion), generates the client
npm run seed                         # inserts the 42 exercises (skips ones that already exist)
npm run seed:admin                   # creates the admin row for ADMIN_EMAIL
npm run dev                          # http://localhost:4000   (npm start for production)
```

**Scripts** (`package.json`): `db:migrate`, `db:deploy`, `db:generate`, `db:studio`, `seed` (`node scripts/seedExercises.js`), `seed:admin` (`node scripts/seedAdmin.js`), `test`.
After pulling schema changes: `npm run db:migrate`. Commit the generated `prisma/migrations/` folder.

## Environment
See `.env.example`. The server refuses to start if `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` or `GOOGLE_CLIENT_ID` is missing, or if the two JWT secrets are equal (or shorter than 32 chars in production).

| Variable | Purpose |
|---|---|
| `PORT` | Server port (default `4000`) |
| `CORS_ORIGINS` | Comma-separated allowed web-app origins (falls back to `CLIENT_URL`, then `http://localhost:5173`) |
| `TRUST_PROXY` | Proxy hop count (e.g. `1`) so rate limiting sees real client IPs |
| `DATABASE_URL` | Postgres connection string (hosted DBs usually need `?sslmode=require`) |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | Signing keys for access / refresh tokens (must differ) |
| `JWT_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | Token lifetimes (default `15m` / `30d`) |
| `GOOGLE_CLIENT_ID` | OAuth client ID; Google tokens issued to any other client are rejected |
| `COOKIE_SAMESITE` | `lax` \| `strict` \| `none` (default: `none` in production, `lax` in dev) |
| `CLOUDINARY_*` | Cloud name / API key / secret for exercise media |
| `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_HEIGHT_CM` | Used by `seed:admin` |

## Data model (`prisma/schema.prisma`)
| Table | Holds |
|---|---|
| `User` | UUID id, `googleId`, unique email + username, role, account status, avatar material, height, streak, `tokenVersion` |
| `Measurement` | One row per log; the newest row is the user's "current" measurements |
| `Progression` | One row per user per ladder (6) — current stage, bests, consecutive-sessions counter |
| `Exercise` | The 42 ladder stages (reference data, editable from the admin panel); media stored as Cloudinary public ids |
| `WorkoutSession` | Every completed session |
| `CommitmentPlan` | 30-day plans + notification prefs |
| `AdminAction` | Audit log of admin writes (written in the same transaction as the write) |

## Authentication
1. The web app signs in with Google and sends the Google **access token** to `POST /api/v1/google`.
2. The server checks with Google that the token was issued to **this app** (`GOOGLE_CLIENT_ID`) and that the email is verified, then:
   - matches the user by Google's stable `sub`, or by email — which is how a pre-seeded admin row is linked on first sign-in;
   - refuses an email already linked to a *different* Google account, and deactivated accounts;
   - creates unknown users with a generated unique username **and their starting ladders**.
3. It sets two httpOnly cookies (`accessToken` ~15 min, `refreshToken` ~30 days) and also returns the access token in the body. `Authorization: Bearer <accessToken>` works too.
4. `POST /api/v1/refresh-token` mints a new access token from the refresh cookie. It fails if the user is deactivated or the token's version no longer matches `User.tokenVersion`.
5. Revocation: deactivating a user and `POST /api/v1/logout-all` bump `tokenVersion`, which invalidates every refresh token for that user. Plain `/logout` only clears this browser's cookies.

## Avatar materials
The 3D avatar can be shown in one of four materials. The backend stores only the **key**; how each one looks is defined in the web app's `materials.js` (`src/three/materials.js`), so the two must use identical keys.

| Key (stored / sent) | Shown in UI as | Look (starting values in `materials.js`) |
|---|---|---|
| `raw_clay` | Raw Clay | Matte terracotta — colour `#8a5a3c`, roughness 0.95, non-metallic |
| `carrara_marble` | Carrara Marble | Pale polished stone — colour `#f2f0ec`, roughness 0.25, clearcoat 0.4, slight translucency |
| `antique_bronze` | Antique Bronze | Dark metal — colour `#7c5a3a`, roughness 0.35, metalness 0.9, relies on the HDRI environment for reflections |
| `polished_gold` | Polished Gold | Bright mirror-like metal — colour `#d4af37`, roughness 0.25, metalness 1.0, relies on the HDRI environment for reflections |

- **Default:** `antique_bronze`.
- **Where it's stored:** `User.avatarMaterial` — a Postgres **enum** (`AvatarMaterial`).
- **How it's set:** optionally in `POST /users/init`, and any time later with `PATCH /users/me/material`. Anything outside the enum returns `400`.
- **Adding a material:** add the value to `enum AvatarMaterial` in `schema.prisma` and run a migration (the API list is derived from the enum, so no controller change), add a matching preset in the web app's `materials.js`, and add a pill in the Material Studio screen.

## Conventions
- **Auth:** see above. The user always comes from the token, never the request body. Deactivated accounts get `403` (and no new tokens).
- **Dates:** the client sends its own calendar day as `localDate` (`YYYY-MM-DD`) so streaks and plan days follow the user's timezone. Dates more than 1 day from the server date are rejected.
- **Errors:** always `{ "error": "message" }` with `400` (validation), `401` (auth), `403` (forbidden/deactivated), `404`, `409` (conflict), `429` (rate limited). Unknown `/api/v1/*` paths return `401` to anonymous callers (the auth gate runs first).
- **Concurrency:** workout submissions and plan starts lock the user's row for the duration of the transaction, so simultaneous requests can't overwrite each other.
- **Rate limiting:** 30 requests / 15 min per IP on `/google` and `/refresh-token`; 1000 / 15 min per IP across `/api/v1`.
- **Admin routes** need the matching permission (see `src/config/roles.js`), checked server-side on every request from the role stored in the DB.

## Endpoints (`/api/v1`)
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/google` | – | Sign in / sign up with a Google access token |
| POST | `/refresh-token` | refresh cookie | New access token |
| POST | `/logout` | – | Clear this browser's cookies |
| POST | `/logout-all` | yes | Clear cookies and revoke all refresh tokens |
| GET | `/exercises/ladder?region=&subLadder=` | optional | Whole ladder (+ current stage when signed in) |
| POST | `/users/init` | yes | Finish onboarding (height, material). Idempotent |
| GET | `/users/me?localDate=` | yes | Profile, progression, effective streak |
| PATCH | `/users/me/material` | yes | One of the four materials |
| POST | `/measurements` | yes | Log measurements → morph weights |
| GET | `/measurements?limit=` | yes | History for the slider (oldest → newest) |
| GET | `/exercises/current?region=&subLadder=` | yes | Exercise for the user's current stage |
| POST | `/workouts/complete` | yes | Log session; updates streak, ladder, plan |
| GET | `/workouts?limit=` | yes | Session history (newest first) |
| GET | `/focus/today?localDate=` | yes | Today's Focus (active plan beats weekly split) |
| POST | `/commitment-plans` | yes | Start plan (abandons any active one) |
| GET | `/commitment-plans/active?localDate=` | yes | Active plan + today's schedule |
| PATCH | `/commitment-plans/:planId/notifications` | yes | Notification prefs |
| POST | `/commitment-plans/:planId/abandon` | yes | Abandon plan |
| GET / POST | `/admin/exercises` | admin | List / create |
| PATCH / DELETE | `/admin/exercises/:id` | admin | Edit / delete (delete refused while users are on that stage) |
| POST | `/admin/exercises/:id/media` | admin | Upload `images[]` (≤12) and/or `video`; optional `mediaType` field |
| GET | `/admin/users?search=&cursor=&limit=` | admin | Cursor-paged list; `search` matches email, username or exact id |
| GET | `/admin/users/:userId` | admin | User detail |
| PATCH | `/admin/users/:userId/status` | admin | Deactivate (also revokes refresh tokens) / reactivate |
| POST | `/admin/users/:userId/reset-progress` | admin | Reset ladders + streak |

Regions: `pectorals`, `deltoids`, `pull`, `legs`, `core`. Sub-ladders: `primary` for all, plus `horizontal` for `pull` (the front-lever track).

### Examples
`POST /google` → `200 { "status": "success", "data": { "user": { "id", "email", "username", "role", "lastLogin" }, "accessToken": "…" } }`
```json
{ "accessToken": "<Google OAuth access token>" }
```
`POST /users/init` → `201 { "created": true }` (first time) or `200 { "created": false }` (already onboarded)
```json
{ "heightCm": 180, "avatarMaterial": "antique_bronze" }
```
`POST /measurements` (all in cm; `heightCm` optional after init) → `201 { "success": true, "morphWeights": { "morph_chest": 0.522, ... } }`
```json
{ "chest": 104.5, "waist": 82, "arms": 38, "thighs": 60, "calves": 37, "bodyFatPercentage": 14.5 }
```
`POST /workouts/complete` (hold stages send `{ "holdSeconds": 45 }` per set)
```json
{ "region": "pectorals", "subLadder": "primary",
  "sets": [{ "reps": 12 }, { "reps": 12 }, { "reps": 11 }],
  "durationSeconds": 900, "warmupStatus": "completed", "localDate": "2026-10-12" }
```
→ `201 { "sessionId", "streakCount", "targetMet", "consecutiveMet", "advanced": null | { "fromStage", "toStage", "stageName" }, "planCredited" }`

`POST /commitment-plans` (`pushSubscription.endpoint` must be an https URL on a known push service)
```json
{ "planType": "full_body", "localDate": "2026-10-12", "notificationsEnabled": true,
  "notificationTime": "07:00", "timezone": "Africa/Lagos" }
```

## Rules the server enforces
- **Streak:** +1 per new workout day. It breaks after any missed day *except* scheduled rest days — the active plan's rest days, or Sunday when no plan is running. Rest days don't add to the streak. "Last workout date" never moves backwards.
- **Ladder advancement:** a session "meets target" when enough sets reach the stage's `targetRepsMin` (or `targetHoldSeconds`). Two consecutive sessions meeting target advance the user one stage; a miss resets the counter. The top stage of a ladder never advances.
- **Commitment plans:** 30 days, 5 on / 2 off, one active plan at a time. Single-region plans train that region every on-day; Full Body rotates pectorals → deltoids → pull → legs → core. A session only credits a plan day if its region matches that day's scheduled region.
- **Weekly split** (no active plan): Mon pectorals, Tue pull, Wed legs, Thu core, Fri deltoids, Sat full body, Sun rest.
- **Morph weights:** each measurement ÷ height is mapped across a tuned ratio range to 0–1 (`src/utils/morphMath.js`). Output keys (`morph_chest`, `morph_waist`, `morph_arms`, `morph_thighs`, `morph_calves`) must match the shape-key names in the GLB exactly. The ranges are starting guesses — tune them against the real avatar.
- **Exercise admin:** numeric fields are validated as integers; `nextStage` must be later than the stage and (on edit) must exist; a stage that users are currently on can't be deleted.

## Project layout
```
prisma/schema.prisma         Tables (migrations are generated into prisma/migrations/)
prisma.config.ts             Prisma CLI config (reads DATABASE_URL)
src/
  app.js, server.js          Express app / entry point
  config/env.js              Boot-time env validation
  config/dbConnect.js        Prisma client (pg adapter) + lockUser row-lock helper
  config/roles.js            Roles and permissions
  config/cloudinary.js       Cloudinary client
  routes/index.js            All routes + middleware order; routes/authRoutes.js (rate-limited auth)
  middleware/                authMiddleware (+ optionalAuthenticate), authorization, authorizeAccess,
                             authorizeResourceAccess, upload (multer), errorHandler
  controllers/               auth, user, measurement, exercise, exerciseMedia, workout, commitment, admin
  db_services/               userService (sign-in, user creation), exercises (lookup for authorization)
  utils/                     tokenUtils, google, httpError, validate, asyncHandler, morphMath, streak, plan,
                             progression, present
  data/exercises.js          The 42 ladder stages (single source of truth)
scripts/seedExercises.js     Seeds `Exercise` (skips existing; `--force` resets content but never media)
scripts/seedAdmin.js         Creates/re-promotes the admin row for ADMIN_EMAIL
test/auth.smoke.test.mjs     node:test — real app + middleware with an in-memory Prisma fake
```

## First admin
There is intentionally no in-app way to become admin. Set `ADMIN_EMAIL` in `.env`, run `npm run seed:admin`, then sign in with Google using that email — the first verified sign-in links your Google account to the seeded row. (Alternatively: `UPDATE "User" SET role = 'admin' WHERE email = '<your email>';`, or edit the row in `npm run db:studio`.)

## Testing
```bash
node --test test/auth.smoke.test.mjs        # no database needed
```
It runs the real Express app and middleware against an in-memory fake of the Prisma `user`/`exercise` models: sign-in/linking, refresh and revocation, deactivation, role checks, admin validation, push-endpoint allow-list, cookies, and the pure streak/plan/progression/morph logic.

The earlier Postgres-backed integration suite (`TEST_DATABASE_URL`, wipes the `public` schema of a database whose name contains `test`) stubbed Firebase token verification. It will need updating to mint JWT cookies instead before it runs again.

## Not built yet
- Web Push delivery for plan reminders (needs a scheduled job + web-push keys, spec §5). Preferences are stored; nothing sends.
- Deleting Cloudinary media when an exercise is deleted.