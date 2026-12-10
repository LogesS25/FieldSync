# FieldSync

A role-based digital platform for standardization and competency-based management of social work field work practicum.

Business requirements (primary source of truth): [`social_work_field_practicum_business_requirements.md`](./social_work_field_practicum_business_requirements.md)
Original platform spec (superseded on workflow specifics — see ARCHITECTURE.md §3a): [`field_sync_requirements.md`](./field_sync_requirements.md)
Architecture and technical decisions: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)

## Repository layout

```
mobile/     React Native (Expo) app — Student, Faculty Supervisor, Agency Supervisor
backend/    Go API (Gin) — modular monolith, PostgreSQL via SQLC
docs/       Architecture and planning docs
docker-compose.yml   Local PostgreSQL for development
```

## Prerequisites

- Node.js **>= 20.19.4**
- Go >= 1.26.4
- [SQLC](https://docs.sqlc.dev/en/stable/overview/install.html)
- Docker with Compose (for local PostgreSQL)
- The mobile app targets **Expo SDK 54** — use a matching Expo Go client
  version, or `npm start` + press `w` to test in a browser instead.

## Running locally

### 1. Start PostgreSQL

```bash
docker compose up -d postgres
```

This starts Postgres on `localhost:5433` (not the default 5432, to avoid clashing
with other local projects) with database/user/password `fieldsync`.

### 2. Run the backend

```bash
cd backend
cp .env.example .env
```

On a fresh PostgreSQL database, run the version-tracked migration command,
then generate the queries and start the API.

```bash
go run ./cmd/migrate
sqlc generate
go run ./cmd/api
```

The migration command serializes deploy jobs, checks the applied SQL
checksums, and applies pending migrations in one transaction. For local
databases previously migrated by hand, apply confirmed unapplied SQL
revisions in order until their schema can be reconciled with the ledger.
Restore and rollback procedures still need verification in each hosted
environment.

The API listens on `http://localhost:8090`. Verify it's up:

```bash
curl http://localhost:8090/health
# {"status":"ok","database":"connected"}
```

Regenerate SQLC code after changing `sql/queries/*.sql` or `migrations/*.sql`:

```bash
sqlc generate
```

### 3. Run the mobile app

```bash
cd mobile
cp .env.example .env
npm ci
npm run web
```

To test on a phone, run `npm start` and scan the QR code with Expo Go.

If testing on a physical device, `localhost` in `mobile/.env` won't reach
your machine — set `EXPO_PUBLIC_API_URL` to your machine's LAN IP instead
(e.g. `http://192.168.x.x:8090`), and make sure the phone is on the same
Wi-Fi network. A full `npm start` restart is required after changing `.env`
(env vars are baked in at bundler start, not hot-reloaded).

## Stakeholder pilot

See the [pilot release runbook](./docs/PILOT_RELEASE.md) for HTTPS hosting,
operator provisioning, and iOS TestFlight and Google Play distribution.

## Authentication

- `POST /auth/register` — self-registration for `student`, `faculty_supervisor`,
  or `agency_supervisor` roles only. Administrator accounts are provisioned
  separately once the Phase 9 Admin dashboard exists — see
  [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) §8. Requires `institutionId`
  (student/faculty) or `agencyId` (agency supervisor) — every stakeholder is
  tied to a university, directly or via their agency.
- `POST /auth/login` — returns a short-lived JWT access token (15 min) and an
  opaque refresh token (30 days, stored hashed, rotated on every use).
- `POST /auth/refresh` / `POST /auth/logout`
- `GET /users/me` — requires `Authorization: Bearer <accessToken>`
- `GET /public/institutions`, `GET /public/agencies` — unauthenticated, for
  the registration screen's university/agency picker.

The mobile app persists the session in the device's secure storage
(SecureStore) and automatically refreshes an expired access token once
before failing a request.

## Universities & Agencies

Administrator-only management (no Admin UI yet — see [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) §5b
for how to create an admin user directly in Postgres for local testing).
Agencies are university-scoped (`institutionId` required).

- `POST /institutions`, `GET /institutions`
- `POST /agencies` — body: `name`, `institutionId`; `GET /agencies`
- `GET /agencies/mine` — agencies within the caller's own university.
- `PATCH /agencies/:id`, `DELETE /agencies/:id` — university control over its
  own agency list (body for `PATCH`: `name`).
- `GET /faculty-supervisors/mine` (student) — faculty supervisors within the
  caller's own university.
- `GET /agency-supervisors?agencyId=` — agency supervisors at a given agency.
- `POST /fieldwork-components`, `GET /fieldwork-components` — body: `name`,
  `institutionId`. `PATCH /fieldwork-components/:id`, `DELETE
  /fieldwork-components/:id` — same university-control pattern as agencies.
- `GET /fieldwork-components/mine` (student) — fieldwork components within
  the caller's own university, for the team-request picker.

## Practicum Team Formation

Student-initiated, mutual accept/reject — replaces the earlier
admin-unilateral assignment flow entirely (see
[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) §3a #1). The
`Practicum`/`Placement`/`SupervisorAssignment` rows form automatically once
both supervisors accept.

- `POST /team-requests` (student) — body: `agencyId`, `facultySupervisorId`,
  `agencySupervisorId`, `fieldworkComponentId`, `fieldworkDescription`,
  `startDate`. The component must belong to the student's own university.
- `GET /team-requests/me` (student) — the student's own requests
- `GET /team-requests/pending` (faculty/agency supervisor) — requests naming
  the caller, awaiting their decision
- `POST /team-requests/:id/respond` (faculty/agency supervisor) — body:
  `{ "decision": "accepted" | "rejected" }`

Once formed:

- `GET /practicums/me` (student) — active practicum, institution, current
  placement/agency, and assigned supervisors in one response.
- `GET /students` (faculty/agency supervisor) — assigned students with their
  institution and current agency.
- `POST /assignment-changes` (student) — body: `agencyId`,
  `facultySupervisorId`, `agencySupervisorId`, and `reason`.
  Submit the desired full assignment. `GET /assignment-changes/me` lists
  student request history.
- `GET /assignment-changes/pending` and `POST /assignment-changes/:id/review`
  (administrator) — review body: `decision` (`approved` or `rejected`).
  An administrator associated with a university can only review its
  practicums. Approval ends the replaced assignments and preserves them in
  history.

Migration `0013` requires one active practicum per student. If it reports
existing duplicates, reconcile the affected active records before retrying.
To identify them, query `practicums` grouped by `student_id` for active rows
with a count above one.

## Student Fieldwork

Creating attendance and reports requires a formed practicum team. Student
endpoints use the signed-in student's identity. Supervisor reviews require
an assignment to the record's practicum.

- `POST /daily-reports` (student, `multipart/form-data`) — fields:
  `reportDate` (`YYYY-MM-DD`), `file` (PDF only, 20 MiB max). The
  handwritten daily fieldwork report (business requirements §10). One per
  (student, date).
- `GET /daily-reports` (student), `GET /daily-reports/pending` (supervisor,
  same agency-then-faculty visibility rule as attendance).
- `GET /daily-reports/:id/file` — downloads the PDF. Only the owning
  student or an assigned supervisor on that report's practicum may fetch
  it; everyone else gets `403 Forbidden`.
- `POST /daily-reports/:id/agency-review`, `POST /daily-reports/:id/faculty-review`
  — body: `decision`, the record’s `revision`, and `comment` when rejecting.
- `POST /daily-reports/:id/resubmit` (owning student, multipart) — a positive
  `revision` and a replacement PDF in `file`. The original PDF and correction
  are retained. Both reviews restart at pending.
- `POST /attendance` — body: `attendanceDate`, `session` (`"morning"` |
  `"evening"`), `hours?` (0.01 to 24, optional).
  One record per (date, session).
- `GET /attendance` (student) / `GET /attendance/pending` (assigned
  supervisor) — the latter only shows records ready for *that* supervisor:
  agency supervisors see agency-pending records, faculty supervisors only
  see records the agency has already approved. Responses include the record
  `revision` and the current `rejectionComment`, if available.
- `POST /attendance/:id/agency-review`, `POST /attendance/:id/faculty-review`
  — body: `decision` (`"approved"` or `"rejected"`), the record's `revision`,
  and `comment` when rejecting. Faculty review requires agency approval first.
  Requests without a revision apply only to the original submission.
- `POST /attendance/:id/resubmit` (owning student) — body: `revision`,
  `attendanceDate`, `session`, `hours?`. Either supervisor's rejection
  qualifies. The API retains the rejected submission's correction and sends
  the updated record back through agency and faculty review. Conflicting
  date/session or stale revision returns `409 Conflict`.
- `POST /consolidated-reports` (student) — body: `summary`. One per
  practicum (`409 Conflict` on a second submission).
- `GET /consolidated-reports/me` (student), `GET /consolidated-reports/pending`
  (supervisor, same agency-then-faculty visibility rule as attendance)
- `POST /consolidated-reports/:id/agency-review`,
  `POST /consolidated-reports/:id/faculty-review` — body: `decision`,
  `revision`, and `comment` when rejecting.
- `POST /consolidated-reports/:id/resubmit` (student) — body: `summary` and `revision`.
  Only valid once the report has been rejected by either reviewer; resets
  both review statuses to pending and re-runs the same agency-then-faculty
  approval sequence. The previous summary and correction remain in history.
- `PUT /institutions/:id/consolidated-report-deadline` (administrator) —
  body: `deadline` as an RFC 3339 timestamp or `null` to clear it.
  `GET /consolidated-reports/deadline` shows the deadline to the student.
  The deadline applies to initial submissions. Rejected reports can be corrected after it.

## Competencies

- `GET` and `POST /institutions/:institutionId/competencies`
  (administrator) list and create catalog entries. Creation accepts
  `name` and optional `description`. A university-scoped administrator
  manages the catalog for their university.
- `PATCH /institutions/:institutionId/competencies/:id` accepts one or more of
  `name`, `description`, and `active`. An inactive item stays in past
  records and stops accepting new demonstrations.
- `GET /competencies/mine` (student) returns the active university catalog.
  `POST /competency-demonstrations` accepts `competencyId`, `demonstratedOn`
  (YYYY-MM-DD), and optional `evidence` notes. A student can submit multiple
  demonstrations of the same competency, including on the same day.
- `GET /competency-demonstrations` (student) lists their demonstrations.
  `GET /competency-demonstrations/pending` lists the caller’s current
  supervisor review queue. `POST /competency-demonstrations/:id/review`
  accepts `revision`, `decision`, and `comment` when rejecting.
  Faculty review follows agency approval.
- `POST /competency-demonstrations/:id/resubmit` (owning student) accepts
  `revision`, `demonstratedOn`, and optional `evidence`. Both reviews start
  again at pending. `GET /competency-demonstrations/:id/history` returns the
  owning student’s archived evidence and correction comments.

Students open **Competencies** from Home or More. Supervisors open
**Review → Competencies**. Catalog management uses the administrator API
while the administrator UI is pending.

## Evaluations

- Administrators use `GET /institutions/:id/evaluation-policy` and
  `PUT /institutions/:id/evaluation-policy`. Set `interimAfterDays` (days after
  practicum start), `minimumScore`, `maximumScore`, `agencyWeight`,
  `facultyWeight`, and optionally `evidenceTypes`. Weights are percentages
  that add to 100. Set up the university’s competency catalog before marking.
- Students use `GET /evaluations/me/:stage`. Assigned supervisors use
  `GET /practicums/:id/evaluations/:stage` and
  `POST /practicums/:id/evaluations/:stage/marks` with `competencyId`,
  `score`, `feedback`, and `evidenceTypes` for final marks.
- `interim` opens at the configured point. `final` opens after consolidated
  report submission. The first assessment pins the stage’s catalog and
  scoring policy. Combined scores are calculated per competency once
  both supervisors submit. In the app, open **More → Evaluations**.

## Attendance and readiness

- Attendance creation and correction accept optional paired `signedInAt`
  and `signedOutAt` RFC 3339 timestamps. Sign-out must follow sign-in.
  Corrections retain the original timestamps in the rejection history.
  The app’s time pickers use the attendance date and the device’s time zone.
- Administrators can read and replace the university’s minimums using
  `GET /institutions/:id/readiness-policy` and
  `PUT /institutions/:id/readiness-policy`. Fields are
  `minimumAttendancePercent`, `minimumDailyReports`, and
  `minimumCompetencies`. A missing or null field leaves that minimum unset.
- Administrators list a practicum schedule at
  `GET /practicums/:id/scheduled-sessions` and add or remove a session using
  `PUT` or `DELETE /practicums/:id/scheduled-sessions/:date/:session`.
  Use `YYYY-MM-DD` and `morning` or `evening`.
- Students use `GET /readiness/me` or **More → Readiness**. Attendance is
  doubly approved scheduled sessions divided by all configured sessions.
  A competency counts once if any demonstration is approved by both
  supervisors. Official hours and overall completion depend on the
  outstanding university rules.

## Feedback

Mandatory daily formative feedback from both assigned supervisors, tied to the
practicum record (business requirements §12).

- `POST /feedback` (faculty/agency supervisor) — body: `practicumId`,
  `feedbackDate`, `feedback`. The caller must be assigned to the practicum.
  Each supervisor can submit one entry per practicum per day.
- `GET /feedback` (student) — all feedback from both supervisors across the
  student's practicum(s).
- `GET /feedback/mine` (supervisor) — feedback the caller has submitted.

## Guidelines & Manuals

One current practicum guidance manual (PDF) per university (business
requirements §17). Versioning/archiving is explicitly TBD, so re-uploading
replaces the previous manual rather than keeping history.

- `POST /manuals` (admin, `multipart/form-data`) — fields: `institutionId`,
  `file` (PDF only, 20 MiB max). Upserts — a second upload for the same
  university replaces the first.
- `GET /manuals` (admin) — list all universities' current manuals.
- `DELETE /manuals/:institutionId` (admin).
- `GET /manuals/mine` (student/faculty/agency supervisor) — the manual for
  the caller's own university (resolved directly for students/faculty,
  via their agency for agency supervisors).
- `GET /manuals/:id/file` — downloads the PDF. Only a member of that
  manual's university (or an administrator) may fetch it; everyone else
  gets `403 Forbidden`.

## Notifications

In-app notifications (business requirements §8, §10 — team request created
and daily report submitted must notify the relevant supervisors; reviewing
a student's own record notifies them too, as a natural extension), plus
push delivery to registered devices via Expo's push service.

- `GET /notifications` — the caller's own notifications, most recent first.
- `POST /notifications/:id/read` — mark one notification read.
- `POST /notifications/read-all` — mark all of the caller's notifications
  read.
- `POST /push-tokens` — body: `token` (an Expo push token). Registers this
  device to receive push for the caller; re-registering the same token
  under a different user reassigns it.
- `DELETE /push-tokens` — body: `token`. Called on logout.

**To actually receive push notifications on a device**, this project needs
an EAS project linked once: `cd mobile && eas login` (your own Expo
account) `&& eas init`. That writes `extra.eas.projectId` into `app.json`.
Until then, `registerForPushNotificationsAsync()` always resolves to `null`
(logged, not an error) and everything else — including in-app
notifications — works exactly the same.

## Development

For `APP_ENV=production`, set `CORS_ALLOWED_ORIGINS` to a comma-separated
list of explicit HTTPS web origins. Local development permits all origins
when the list is empty. The server ignores proxy forwarding headers.

- `npm run lint` (in `mobile/`) — ESLint via Expo's config
- `go build ./...` / `gofmt -l .` (in `backend/`) — build and format check

## Testing

Backend tests live next to the code they test (`*_test.go`), split into two kinds:

- **Pure unit tests** (`internal/auth/password_test.go`, `jwt_test.go`,
  `middleware_test.go`) — no external dependencies, always run.
- **DB-backed tests** (`service_test.go`, `handler_test.go` in every domain
  package) — require the local Postgres container running
  (`docker compose up -d postgres`). Each test runs inside a transaction
  that's rolled back in cleanup (`internal/testutil.NewTestQueries`), so
  tests never leave data behind or need a separate test database. If
  Postgres isn't reachable, these tests skip (not fail) so `go test ./...`
  still works for someone who hasn't started it yet.

```bash
cd backend
go test ./...          # run everything
go test ./... -v       # verbose, see each test name
```

No mobile test suite yet — revisit once there's mobile-side logic complex
enough to be worth testing beyond typecheck/lint/manual verification.

## Project phases

See [AGENTS.md](./AGENTS.md#status) for shipped features and the
[release checklist](./AGENTS.md#release-todo) for the path to stakeholder testing. The
[architecture document](./docs/ARCHITECTURE.md) records the original roadmap
and redesign. The [business requirements](./social_work_field_practicum_business_requirements.md)
cover the current workflows and remaining stakeholder decisions.
