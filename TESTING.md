# Manual Testing Guide

End-to-end checklist across all three roles. No business-domain knowledge needed — just follow in order.

## Setup

1. Backend: `cd backend && go run ./cmd/api` (port 8090)
2. Mobile: `cd mobile && npm start` (not `npx expo start` — `npm start` auto-fixes your LAN IP first, see below) — press `w` for web, or scan the QR with Expo Go on your phone
3. Have 3 accounts ready to create: one **Student**, one **Faculty Supervisor**, one **Agency Supervisor**

Existing test data in your dev DB already has a linked university/agency/fieldwork-component combo — when registering, pick:
- University: **Gap Test University**
- Agency: **Gap Test Agency**

(Any matching university+agency pair works, just make sure agency and fieldwork component belong to the *same* university you pick.)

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

As **Agency Supervisor** then **Faculty Supervisor** → Review tab → Attendance segment:
- [ ] Approve both entries (agency first, then faculty) — same sequencing check as daily reports
- [ ] Try rejecting one entry as agency supervisor to confirm reject also works

## 5. Consolidated report + resubmission

As **Student** → Fieldwork tab → Reports segment:
- [ ] Submit a summary
- [ ] Try submitting a second one → should be rejected (only one allowed)

As **Agency Supervisor** → Review tab → Evaluations segment:
- [ ] **Reject** the report

As **Student** → Fieldwork tab → Reports segment:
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

## 9. Things that are placeholders (not real yet — just confirm they don't crash)

- [ ] Student → More → Competencies: shows a "coming soon" screen, no crash
- [ ] Any role → Resources with no manual uploaded: shows empty state, no crash

## 10. Error handling sanity checks

- [ ] Turn off WiFi mid-app, open any tab → shows "Something went wrong" with a Retry button (not a blank screen or infinite spinner)
- [ ] Tap Retry after reconnecting → loads normally
- [ ] Sign out (More → Account → Sign out) → back to login screen, session cleared

---

**If anything fails**, note: which role, which screen, which action, and the exact error text/status code shown (or check the Network tab if testing on web) — that's enough for me to reproduce and fix.
