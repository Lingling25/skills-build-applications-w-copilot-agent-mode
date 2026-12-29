# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Keep route components responsible for rendering and UI states, and put URL construction and fetch/error handling in the shared `src/api/client.ts`. Use the existing React Router/Vite setup, relative `/api` paths, and accessible loading, empty, success, and error states.
- Logic tier decision: Keep HTTP parsing and response codes in Express routes and place reusable business behavior in explicit service functions. Validate request fields and ObjectId syntax before querying; return deliberate 4xx responses for invalid or missing references rather than exposing Mongoose cast errors.
- Data tier decision: Define required fields, sensible defaults, and field constraints in Mongoose schemas. Keep persistence in models/services and seed stable demo fixtures with upserts; do not clear collections, and remove a moved demo user's membership from its previous team.
- Activity tracking approach: Accept `userId`, `teamId`, `type`, and positive `minutes`; verify both IDs and that both records exist before creating. Store references as `user` and `team`, derive points in the service, and set `occurredAt` when creating the record.
- Team management approach: Support listing and creation while preserving `name` and `mascot`. Reject a missing/blank name with 400, default members to an empty array, and validate submitted member references before saving.
- Leaderboard approach: Aggregate activity points by team, include each team's name, sort by total points descending, and assign 1-based ranks in the returned result.
- Workout suggestions approach: Find the user by the requested email or return a deliberate 4xx. Select a workout matching the user's goal or recent activity pattern, prioritize the best match, and include a reason that explains the recommendation.

### Smallest safe implementation order

1. Implement schema constraints and defaults, preserving the passing seed/idempotency behavior; run the data contract tests.
2. Implement and validate backend behavior: activity creation/listing and team creation/listing, followed by leaderboard aggregation and personalized workout suggestions; run the API contract tests.
3. Implement the shared frontend API client, then wire route rendering and accessible loading, empty, and error states; run the frontend contract tests.
4. Run both production builds to catch backend TypeScript and frontend TypeScript/Vite integration issues.

## Test plan

Baseline results observed before implementation:

- `npm run test:data --prefix octofit-tracker/backend` — 4 failed, 1 passed. Failures indicate missing required-field validation/defaults in the user, team, activity, and workout models; the seed/idempotency contract passed.
- `npm run test:api --prefix octofit-tracker/backend` — 4 failed. Activity and team POSTs returned 501 instead of validating requests; the leaderboard returned no entries; workout suggestions did not match the user's goal/activity.
- `npm test --prefix octofit-tracker/frontend -- --run` — 15 failed. Route data was not rendered, the workout endpoint was not requested as specified, and loading, empty, or accessible error states were missing across the routes.

Run these checks in implementation order and record the results:

- `npm run test:data --prefix octofit-tracker/backend` — checks schema constraints/defaults and safe, repeatable demo seeding.
- `npm run test:api --prefix octofit-tracker/backend` — checks API responses, validation, activity persistence, ranking, and personalized workout suggestions.
- `npm test --prefix octofit-tracker/frontend -- --run` — checks route rendering, API requests, and accessible loading, empty, and failure states.
- `npm run build --prefix octofit-tracker/backend` — checks backend TypeScript compilation.
- `npm run build --prefix octofit-tracker/frontend` — checks frontend TypeScript compilation and Vite production build.
