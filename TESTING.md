# Manual Testing Guide

End-to-end checklist for student, agency supervisor, faculty supervisor,
and administrator workflows.

## Setup

1. Follow the [local setup in the README](./README.md#running-locally) to apply migrations, generate SQLC code, and start the API (port 8090).
2. Mobile: `cd mobile && npm start` (not `npx expo start` — `npm start` auto-fixes your LAN IP first, see below) — press `w` for web, or scan the QR with Expo Go on your phone
3. Have 3 accounts ready to create: one **Student**, one **Faculty Supervisor**, one **Agency Supervisor**

If your dev database contains the previous test fixtures, register with:
- University: **Gap Test University**
- Agency: **Gap Test Agency**

For a fresh database, use the administrator API in the README to create a university with an agency and a fieldwork component. Use that university and agency throughout this checklist.

On web, check the workspace at desktop and phone widths. Both have four
primary destinations, with a sidebar on desktop and a bottom bar on phones.
From Home, open two different shortcuts into Fieldwork or Review and verify
the intended segment opens each time. Reload a segment URL to verify it
stays selected. Check that the student Home shows one agency supervisor
and one faculty supervisor for the demo practicum.

**If every screen fails at once** ("something went wrong" everywhere, nothing loads): your machine's LAN IP probably changed. `npm start` auto-corrects `mobile/.env` before launching — just make sure you used `npm start`, not `npx expo start`, and do a full restart (not just a reload).

---

## 1. Register the 3 accounts

Register screen → pick role → pick university (student/faculty) or agency (agency supervisor).

- [ ] Register **Student** under Gap Test University
- [ ] Register **Faculty Supervisor** under Gap Test University
- [ ] Register **Agency Supervisor** under Gap Test Agency
- [ ] Each lands on their own Home tab after registering (no manual login needed)

## 2. Form the practicum team (Student → both Supervisors)

As **Student** → Team tab:
- [ ] Pick the agency, faculty supervisor, agency supervisor, fieldwork component, description, start date → Send Team Request
- [ ] Bell icon shows unread badge for both supervisors (check by logging into each)

As **Faculty Supervisor** → Team tab → Requests segment:
- [ ] See the pending request → Accept

As **Agency Supervisor** → Team tab → Requests segment:
- [ ] See the pending request → Accept
- [ ] After both accept: Student's Home tab now shows an active practicum with both supervisors listed
- [ ] All 3 users got a "team formed" notification (bell icon)

## 3. Daily report (PDF upload)

As **Student** → Fieldwork tab → Daily Reports segment:
- [ ] Pick a date, choose any PDF file, Submit Report
- [ ] Report appears in the list below with "pending" badges

As **Agency Supervisor** → Review tab → Daily Reports segment:
- [ ] Report shows up → tap filename to preview it → Approve
- [ ] Student got a notification

As **Faculty Supervisor** → Review tab → Daily Reports segment:
- [ ] Report now shows up here (it didn't before agency approved — confirm that sequencing) → Approve
- [ ] Student got a notification

## 4. Attendance

As **Student** → Fieldwork tab → Attendance segment:
- [ ] Record one **morning** and one **evening** entry for the same date (two separate submissions)
- [ ] Try submitting the same date+session twice → should be rejected (already recorded)

As **Agency Supervisor** → Review tab → Attendance segment:
- [ ] Approve the morning entry and reject the evening entry with a correction
- [ ] Check that a blank correction cannot be sent

As **Student** → Fieldwork tab → Attendance segment:
- [ ] Read the correction on the rejected entry, tap **Correct attendance**, update the entry, and resubmit
- [ ] Both review badges return to Pending. The resubmission keeps the same attendance entry

As **Faculty Supervisor** → Review tab → Attendance segment:
- [ ] The morning entry is available. The corrected evening entry appears after the agency supervisor approves it
- [ ] Reject the morning entry with a correction and repeat the student resubmission. Confirm it returns to the agency queue for fresh review

As **Agency Supervisor** then **Faculty Supervisor**:
- [ ] Approve the corrected entries in sequence

## 5. Consolidated report + resubmission

As **Student** → Fieldwork tab → Consolidated segment:
- [ ] Submit a summary
- [ ] Try submitting a second one → should be rejected (only one allowed)

As **Agency Supervisor** → Review tab → Consolidated segment:
- [ ] **Reject** the report

As **Student** → Fieldwork tab → Consolidated segment:
- [ ] A "Resubmit Report" form now appears → update summary → Resubmit
- [ ] Status resets to pending for both supervisors

As **Agency Supervisor** then **Faculty Supervisor**:
- [ ] Approve the resubmitted report

## 6. Daily (formative) feedback

As **Faculty Supervisor** (or Agency Supervisor) → Team tab → Feedback segment:
- [ ] Pick the student, enter a feedback date + feedback text → Submit
- [ ] Try submitting a second entry for the same student + same date → should be rejected (one per day)

As **Student** → Team tab:
- [ ] Feedback appears in the "Feedback" list

## 7. Notifications

For any user with unread notifications:
- [ ] Bell icon in header shows a red badge with count
- [ ] Tap bell → list of notifications, most recent first
- [ ] Tap one unread notification → it marks as read, badge count drops
- [ ] "Mark all read" clears the badge entirely

## 8. Resources / manual (admin-only upload, no mobile UI — use curl)

```bash
# One-time: create a throwaway admin (skip if you already have admin creds)
docker exec -i fieldsync-postgres psql -U fieldsync -d fieldsync -c "
INSERT INTO users (email, password_hash, role, full_name)
VALUES ('test-admin@test.com', crypt('password123', gen_salt('bf')), 'administrator', 'Test Admin');"

ADMIN_TOKEN=$(curl -s -X POST http://localhost:8090/auth/login -H "Content-Type: application/json" \
  -d '{"email":"test-admin@test.com","password":"password123"}' | python -c "import sys,json;print(json.load(sys.stdin)['accessToken'])")

# Upload a manual for Gap Test University (replace with a real PDF path)
curl -X POST http://localhost:8090/manuals -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "institutionId=3da66c1a-4502-4170-ba47-fadf7979ddf8" -F "file=@/path/to/some.pdf;type=application/pdf"
```

As **Student** or either **Supervisor** → More tab → Resources:
- [ ] Manual shows up → View Manual opens/downloads the PDF

## 9. Competencies

- [ ] As an administrator, add a competency to the demo university catalog.
- [ ] As a student, open **More → Competencies** and submit two demonstrations
  of the same competency. Confirm both appear as separate records.
- [ ] As faculty, confirm the demonstrations stay out of the queue until agency approval.
- [ ] As agency, reject one demonstration with a correction and approve the other.
- [ ] As faculty, approve the agency-approved demonstration.
- [ ] As the student, revise and resubmit the rejected demonstration. Open
  **Show correction history** and verify the original notes and reviewer comment.
- [ ] As agency and faculty, approve the corrected revision in sequence.
- [ ] As an administrator, deactivate the catalog entry. Confirm it disappears
  from the student picker and earlier demonstrations stay visible.

- [ ] Open Resources for a university without a manual and verify the empty state.

## 10. Error handling sanity checks

- [ ] Turn off WiFi mid-app, open any tab → shows "Something went wrong" with a Retry button (not a blank screen or infinite spinner)
- [ ] Tap Retry after reconnecting → loads normally
- [ ] Open Account from the header avatar and sign out → back to login screen, session cleared

## Release QA baseline, 30 November 2026

Use the [release TODO](./AGENTS.md#release-todo) to track fixes and phase
completion. This run used a separate PostgreSQL database, a separate
uploads directory, and synthetic accounts in two universities.

| Area | Scope verified |
| --- | --- |
| Accounts and directory | Authenticated student, agency supervisor, faculty supervisor, and administrator. Checked role restrictions, university-scoped directories, administrator API CRUD, password hashes, invalid credentials, and refresh rotation and revocation. |
| Team and attendance | Verified team formation and assignment rows; simultaneous supervisor acceptance of one request; concurrent duplicate attendance creation; separate morning and evening sessions; wrong-role, ownership and date errors; agency-first review; stale revisions; resubmission; and history and final review state in PostgreSQL. |
| Reports | Verified sequential approvals, report ownership, unauthenticated and cross-university download rejection, upload size limits, and the stored PDF bytes. Verified consolidated report rejection, resubmission, repeat-submission rejection, and final state in PostgreSQL. |
| Feedback, manuals, and notifications | Verified feedback from both supervisors, one submission per supervisor per day, manual replacement and university-scoped viewing, notification ownership, and persisted unread and read states. |

The first live pass executed 149 checks, with 144 passing and five findings.
Three fixes passed 15 follow-up live checks: attendance precision, PDF
signature validation, and daily-report duplicate-file cleanup. The repeat
database-backed Go suite passed 182 tests with the race detector enabled.

The built web app was tested in Chrome at desktop and phone widths. The
student recorded and corrected attendance, uploaded a PDF, and resubmitted a
consolidated report. Both supervisors signed in, worked through their queues,
and submitted daily feedback. The walkthrough also covered notification
read states, manual preview, and administrator sign-in and role routing.
The administrator used the API for management. PostgreSQL checks matched
the browser-created attendance, rejection history, approvals, feedback, and
notification reads. The uploaded PDF also matched its stored bytes.

### Follow-up verification

- **Team formation:** Four competing-request races confirmed that exactly
  one request forms a practicum. The losing acceptance did not persist.
  Separate simultaneous agency and faculty responses formed one placement
  and two supervisor assignments.
- **Manual storage:** Six concurrent uploads produced one current manual
  and one corresponding PDF. Deleting the manual removed that file.
  Interrupted copies are covered by a storage regression test.
- **Reports:** Verified correction notes, stale revision conflicts, archived
  PDF bytes and consolidated text, and the university deadline using live
  HTTP, PostgreSQL, and file checks. Both report types restart at agency
  review after correction.
- **Assignment changes:** Verified university scope, administrator-only
  approval, single-winner concurrent review, historical assignments, and
  access changing from the former supervisor to the newly assigned one.

The follow-up runs passed 107 and 41 live HTTP, PostgreSQL, and storage
checks. The final PostgreSQL-backed suite passed 187 Go tests with the race
detector. Chrome verified both correction workflows at desktop and phone
widths, and persisted a new student assignment change awaiting administrator
review. The original demo database was upgraded separately and its active
practicum remained available.

### Competency verification

- The full race-detector suite passed 189 tests against PostgreSQL.
  Competency integration tests cover university boundaries, inactive
  catalog entries, unassigned supervisors, early faculty reviews,
  blank corrections, and stale revisions.
- In Chrome at desktop and phone widths, two same-day demonstrations of
  one competency passed through review. One was rejected, revised, and
  reviewed again. Direct database checks verified the original evidence
  and correction, both final approvals, and that one of two
  concurrent review decisions won.

### Evaluation, attendance, and pilot setup verification

- In Chrome, faculty submitted a final mark before agency. The student
  saw separate marks of 5 and 8, weighted contributions of 2 and 4.8,
  and a combined score of 6.8. PostgreSQL contained exactly two mark rows.
  Automated tests cover the interim opening date, final report prerequisite,
  authorization, missing or unknown evidence, score limits, duplicate
  submissions, and preservation of the original policy after configuration
  changes.
- The student entered sign-in and sign-out times from a browser set to
  Asia/Kolkata. An agency supervisor rejected the entry and the student
  corrected it. PostgreSQL retained the original times with revision 1
  and the corrected submission returned to pending review.
- An administrator configured two scheduled sessions. The student saw 50%
  with one doubly approved session. Two approved demonstrations of the same
  competency counted as one. Automated checks cover missing schedules,
  pending approvals, an approved but unscheduled session, schedule
  deletion, and administrator scope.
- Two simultaneous migration commands initialized a fresh database with
  21 ledger entries, with one process applying the migrations and the
  other reporting that it was current. An injected table conflict caused
  migration 0003 to fail and rolled back the earlier changes and ledger.
  The production CORS test verifies allowed and disallowed origins.
- Ten concurrent requests using one refresh token produced one successful
  rotation and nine rejections. In Chrome, an interrupted refresh kept the
  user signed in, and retrying after reconnecting loaded the expected view.
- The full PostgreSQL-backed suite passed 192 tests with the race detector.
  Go build, vet, and formatting passed. Expo TypeScript, lint, and bundle
  export passed for web, iOS, and Android. Physical device behavior remains
  open.

### Pilot packaging rehearsal

- Built the production Docker image locally from the backend source. The
  image generated SQLC, ran all 21 migrations on fresh PostgreSQL, and
  served the API as UID 10001. Verified clean shutdown on SIGTERM.
- Provisioned administrator, student, faculty supervisor, and agency
  supervisor accounts, then signed in as each. Verified production rejected
  public registration and student access to administrator endpoints.
- Uploaded a synthetic PDF, replaced the container, and retrieved identical
  bytes. Restored a PostgreSQL dump and matching upload copy into separate
  local targets and retrieved the same authenticated PDF.
- Confirmed the hosted Expo configuration rejects missing or HTTP endpoints
  and disables self-registration. Hosted web, iOS, and Android bundles
  exported. Native prebuild generated the intended identifiers on both
  platforms, API level 36 on Android, and an opaque iOS store icon.
- The PostgreSQL-backed race suite passed 192 tests. TypeScript, Expo lint,
  Go vet, and Go build passed. Cloud deployment, signed store builds, and
  installation on physical devices remain open.

Keep physical-device checks, wider concurrency tests, and hosted-environment
checks open until they have their own recorded results.

---

**If anything fails**, note: which role, which screen, which action, and the exact error text/status code shown (or check the Network tab if testing on web) — that's enough for me to reproduce and fix.
