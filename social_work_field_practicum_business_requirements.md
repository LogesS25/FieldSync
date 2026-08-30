# Social Work Field Practicum Platform — Business Requirements

> **Status:** This document reflects the latest stakeholder discussion.
>
> **Important:** Items explicitly marked **TBD / To Be Provided** are not finalized and must not be hard-coded as business rules.

## 1. Purpose

The application is a digital platform connecting **universities, students, faculty supervisors, and agency supervisors** for managing the complete Social Work fieldwork practicum.

Universities are the primary institutional partners. A university has tie-ups with agencies, maintains its agency and faculty-supervisor information, defines basic practicum requirements, and manages university-specific manuals/guidelines.

The platform is **not only an activity-recording application**. It manages the complete practicum workflow:

```text
University
    ↓
Agencies + Faculty Supervisors
    ↓
Student selects fieldwork + supervisors
    ↓
Agency Supervisor + Faculty Supervisor accept
    ↓
3-person practicum team
    ↓
Daily fieldwork
    ├── Morning attendance → Agency approval → Faculty approval
    ├── Fieldwork
    ├── Handwritten daily report
    ├── Competency / fieldwork requirements
    │       → Agency approval/rejection
    │       → Faculty approval/rejection
    ├── Formative Feedback (daily, narrative)
    └── Evening attendance → Agency approval → Faculty approval
    ↓
Interim Evaluation (university-configured timing)
    → Competency scores (Agency + Faculty, kept separate)
    ↓
Consolidated Report
    → Agency review
    → Faculty review
    ↓
Final / Summative Evaluation
    → Competency + Score + Narrative Feedback + Evidence
    → Agency + Faculty scores, weights, weighted contributions, final combined score
    ↓
System checks university requirements
    ↓
Student progress / practicum completion
```

---

# 2. Core Business Structure

The main relationship is:

```text
UNIVERSITY
    ↓
AGENCIES + FACULTY SUPERVISORS
    ↓
STUDENT
    ↓
FIELDWORK
    ↓
AGENCY SUPERVISOR + FACULTY SUPERVISOR
```

For a student's fieldwork, the following three people form the working practicum team:

- Student
- Agency Supervisor
- Faculty Supervisor

---

# 3. Stakeholders

## 3.1 University

The university is the institutional partner.

Responsibilities:

- Register with the platform.
- Provide university-specific basic practicum requirements.
- Provide/upload the list of agencies tied to the university.
- Provide/upload the list of faculty supervisors.
- Upload/update university-specific manuals/guidelines.

## 3.2 Student

The student performs the fieldwork practicum.

Responsibilities:

- Log in.
- Select an agency.
- Select a fieldwork component from the university-provided list.
- Select the fieldwork.
- Select a faculty supervisor.
- Select an agency supervisor.
- Record morning attendance.
- Record evening attendance.
- Upload daily handwritten reports.
- Check/select applicable competency or fieldwork requirements.
- Submit consolidated report.
- View progress and requirement status.
- Receive feedback from supervisors.

## 3.3 Agency Supervisor

The agency supervisor is responsible for field-level supervision.

Responsibilities:

- Receive student's supervisor/team request.
- Accept/reject the request.
- Approve/reject morning attendance.
- Approve/reject evening attendance.
- Approve/reject competency/fieldwork requirements.
- Review consolidated report.
- Approve/reject consolidated report.
- Provide feedback.
- Provide evaluation marks.

## 3.4 Faculty Supervisor

The faculty supervisor provides academic supervision.

Responsibilities:

- Receive student's supervisor/team request.
- Accept/reject the request.
- Approve/reject morning attendance.
- Approve/reject evening attendance.
- Approve/reject competency/fieldwork requirements.
- Review consolidated report.
- Approve/reject consolidated report.
- Provide feedback.
- Provide evaluation marks.

---

# 4. University Registration and Setup

When a university registers, the application should collect the university's basic practicum requirements.

These requirements can include:

- Attendance requirements.
- Checkbox-based requirements.
- Other basic practicum conditions.
- Agency list.
- Faculty supervisor list.
- Fieldwork component list.
- University-specific manuals/guidelines.

## University Control

The university has full control over its own requirements and lists.

The university can:

- Add items.
- Remove items.
- Modify existing items.
- Make changes at any time.

This applies to all university-defined requirements and lists, including agencies, faculty supervisors, fieldwork components, attendance requirements, checkbox conditions, manuals/guidelines, and any other university-defined lists.

Students and agency supervisors must **not** be able to modify these university-defined requirements/lists.

## Important

The exact requirements have not yet been provided.

**Do not assume fixed values.**

In particular:

> **The exact minimum/base attendance percentage is TBD / To Be Provided.**

The application should therefore support university-specific/configurable requirements.

---

# 5. University Agency Management

A university will have tie-ups with agencies.

The university will upload/provide its agency list.

Business flow:

```text
University registers
        ↓
University provides agency list
        ↓
Agencies become available for that university
        ↓
Students can select from those agencies
```

A student should only see/select agencies available to their university.

---

# 6. Faculty Supervisor Management

The university will upload/provide its faculty supervisor list.

Faculty supervisors are associated with the university and should be available to students when selecting a faculty supervisor.

---

# 7. Student Onboarding and Fieldwork Selection

After student login, the student needs to:

1. Select an agency from the university's available agency list.
2. Select a fieldwork component from the university-provided list.
3. Select the relevant fieldwork.
4. Select a faculty supervisor.
5. Select an agency supervisor.

The university provides the list of fieldwork components; the student selects from it rather than providing/uploading one.

Do not invent additional business rules around fieldwork components/selection beyond what the stakeholder has confirmed here.

---

# 8. Team Formation and Acceptance

After the student selects the agency supervisor and faculty supervisor:

```text
Student selects:
    ├── Agency
    ├── Fieldwork
    ├── Faculty Supervisor
    └── Agency Supervisor

            ↓

Agency Supervisor receives notification
            ↓
        Accept / Reject

Faculty Supervisor receives notification
            ↓
        Accept / Reject

            ↓

Student + Agency Supervisor + Faculty Supervisor
            ↓
        Practicum Team
```

The supervisors must receive a notification.

The exact rule for whether **both supervisors must accept before fieldwork can start** should be confirmed.

## 8.1 Change Requests (Post-Formation)

A student can **request** a change to their assignment (e.g., their agency and/or supervisor assignment) after the practicum team is formed.

Confirmed rules:

- The student **cannot directly make the change** — they can only submit a request.
- Only an **authorised faculty member or administrator** can approve the request.
- The authorised person performs the **actual change** after approval.
- The system must **retain the old assignment**.
- The system must **retain the new assignment**.
- The system must **maintain a history** of the change.

```text
Student submits change request
            ↓
Authorised Faculty / Administrator reviews
            ↓
        Approve / Reject
            ↓
   (if approved) Change is applied
            ↓
Old assignment retained + New assignment recorded + Change history maintained
```

---

# 9. Daily Fieldwork Workflow

Each fieldwork day follows a structured process.

The stakeholder specifically defined **morning and evening attendance**.

## 9.1 Morning Attendance

```text
Student records morning attendance
            ↓
Agency Supervisor approves
            ↓
Faculty Supervisor approves
```

Both supervisors participate in the approval flow.

## 9.2 Fieldwork

The student goes to the fieldwork placement and performs the day's fieldwork.

## 9.3 Evening Attendance

```text
Student records evening attendance
            ↓
Agency Supervisor approves
            ↓
Faculty Supervisor approves
```

## 9.4 End of Day

Conceptually:

```text
Morning Attendance
        ↓
Agency Approval
        ↓
Faculty Approval
        ↓
Fieldwork
        ↓
Daily Report
        ↓
Competency Requirements
        ↓
Feedback
        ↓
Evening Attendance
        ↓
Agency Approval
        ↓
Faculty Approval
        ↓
Day Complete
```

---

# 10. Daily Handwritten Report

After the day's fieldwork, the student uploads a handwritten report for that day.

Business requirements:

- Student uploads the handwritten daily fieldwork report.
- The report becomes part of the student's practicum record.
- After submission, the agency supervisor and faculty supervisor are notified.
- The agency supervisor reviews and approves/rejects the submission.
- The faculty supervisor reviews and approves/rejects the submission.

Approval flow:

```text
Student submits report
            ↓
Agency Supervisor reviews
    Approve / Reject
            ↓
Faculty Supervisor reviews
    Approve / Reject
```

If the report is rejected, the following correction/resubmission workflow applies:

```text
Rejected
        ↓
Supervisor provides correction/comments
        ↓
Student corrects
        ↓
Student resubmits
        ↓
Status returns to Pending
        ↓
Fresh supervisor review
        ↓
Approve / Reject
```

The supervisor's correction/comments must be retained with the rejected submission.

---

# 11. Competency / Fieldwork Requirements

The practicum contains competency/fieldwork requirements.

For relevant fieldwork, the student checks/selects the requirements that were addressed or completed.

Approval flow:

```text
Student checks competency / requirement
            ↓
Agency Supervisor
    Approve / Reject
            ↓
Faculty Supervisor
    Approve / Reject
```

The application has a default/core competency list. The stakeholder will provide this default list later — **the exact competency list is still TBD**.

In addition to the default/core list, **universities can configure their own competencies**.

A student can demonstrate the same competency multiple times across different fieldwork experiences/days. Each demonstration is treated as a **separate competency/evidence instance**, not a single record that gets updated.

Example:

```text
Day 2 → Client Assessment (instance 1)
Day 7 → Client Assessment (instance 2)
```

If a competency is rejected, the same correction/resubmission workflow defined in §10 applies (correction/comments retained, student resubmits, status returns to Pending, fresh review).

---

# 12. Feedback (Formative Feedback)

This day-to-day feedback is the **Formative Feedback** stage of the three-stage evaluation model (see §14).

Formative Feedback is:

- **Daily.**
- **Mandatory.**
- **Narrative feedback only** — no numerical score at this stage.
- Used for regular developmental feedback during fieldwork.

Feedback is provided by:

- Agency Supervisor
- Faculty Supervisor

The feedback should be associated with the student's fieldwork/practicum record.

The exact rule for whether feedback is attached to specific activities/reports (versus the practicum record generally) is still TBD.

---

# 13. Consolidated Report

Students must submit a consolidated report covering their fieldwork.

The university sets the submission deadline. The application does not require a predefined report format.

The agency supervisor gets the opportunity to approve or reject the report. The faculty supervisor gets the opportunity to approve or reject the report.

Approval flow:

```text
Student submits consolidated report
            ↓
Agency Supervisor reviews
    Approve / Reject
            ↓
Faculty Supervisor reviews
    Approve / Reject
```

If the report is rejected, the supervisor's correction/comments are retained with the rejected submission, the student must resubmit it, and status returns to Pending for a fresh review. The resubmitted report goes through the approval process again.

---

# 14. Evaluation

The application contains an evaluation process, structured into **three evaluation/feedback stages**.

## 14.1 Three Evaluation Stages

### Stage 1 — Formative Feedback

- Daily, mandatory, narrative feedback only.
- See §12 for the full definition.

### Stage 2 — Interim Evaluation

- Occurs at a **university-configured mid-practicum point**. The university determines/selects the exact timing.
- Competencies are assessed.
- Numerical marks are given.
- The competency list assessed comes from the configured competency list (default/core list + any university-defined competencies — see §11).

### Stage 3 — Final / Summative Evaluation

- Occurs **after submission of the consolidated report** (see §13).
- Competencies are assessed.
- Numerical marks are given.
- Narrative feedback is provided.
- Supporting evidence is selected (see §14.3).

Both the Interim and Final/Summative stages are completed independently by:

```text
Agency Supervisor
        ↓
    Score + Feedback (+ Evidence at Final stage)

Faculty Supervisor
        ↓
    Score + Feedback (+ Evidence at Final stage)
```

## 14.2 Structured Score + Narrative Feedback

At the Interim and Final stages, an evaluation captures **two separate but related parts**:

- A structured **numerical score**.
- **Qualitative/narrative feedback**.

These are not interchangeable — both must be captured.

## 14.3 Final Supervisor Evaluation — What Is Captured

At the Final/Summative stage, for each competency, the supervisor:

1. Selects/assesses a competency.
2. Gives a numerical score.
3. Provides narrative feedback.
4. Selects the supporting evidence from a predefined evidence list.

Example:

```text
Competency:        Client Assessment
Score:              4/5
Supervisor Feedback: Student communicated well and identified the client's
                      main problem, but needs to improve assessment of the
                      client's social and family background.
Evidence:            Daily Report + Client Assessment Record + Supervisor Observation
```

Supported evidence types:

- Daily report
- Client assessment record
- Supervisor observation
- Intervention report
- Intervention plan
- Other university-defined evidence

So the final competency assessment record captures: **Competency + Score + Narrative Feedback + Evidence**.

## 14.4 Configurable Marking Scale

Universities can configure the evaluation marking scale used for scoring (Interim and Final stages).

Examples:

- 1–5
- 1–100
- Other university-defined scales

**Do not hard-code a universal maximum mark.** Any "out of 5" / "out of 100" values elsewhere in this document are illustrative examples only.

## 14.5 Agency and Faculty Scores Stay Separate

Agency supervisor and faculty supervisor scores must **remain separate even after final evaluation** — they are never collapsed into only a combined number.

Example:

```text
Agency Supervisor:    80/100   Weight: 40%   Weighted contribution: 32
Faculty Supervisor:   90/100   Weight: 60%   Weighted contribution: 54
Final Score:          86/100
```

The system/report must continue to show, at minimum:

- Agency supervisor score
- Faculty supervisor score
- Agency weight
- Faculty weight
- Each weighted contribution
- Final combined score

## To Be Provided

- Default/core competency list (§11).
- Exact interim-evaluation timing per university (mechanism is confirmed as university-configurable; the specific schedule per university is not a fixed business rule).
- Exact marking-scale values per university (mechanism is confirmed as university-configurable — see §14.4).
- Exact agency/faculty weighting values per university.
- Full evaluation form layout beyond the fields confirmed in §14.3.

Do not invent values for these; the mechanisms (three stages, configurable scale, separate scores + weights) are confirmed above and must not be re-litigated.

---

# 15. Attendance, Attendance Percentage, and Total Fieldwork Hours

Attendance should automatically contribute to the student's total fieldwork hours.

Conceptually:

```text
Approved Attendance Records
            ↓
Calculate Fieldwork Time
            ↓
Student Total Fieldwork Hours
```

Only attendance that satisfies the university's approval/validation process should contribute to the final total.

## 15.1 Attendance Percentage — Confirmed Formula

```text
Attendance Percentage = (Approved / Attended Sessions ÷ Scheduled Fieldwork Sessions) × 100
```

Example:

```text
50 scheduled sessions
45 attended
45 / 50 × 100 = 90%
```

The **minimum required attendance percentage remains university-configurable** — the exact minimum value is still TBD (see §16).

## 15.2 Fieldwork Hours — Confirmed Source

Fieldwork hours are calculated from **sign-in and sign-out data** (attendance records). The application should provide:

- Daily fieldwork hours.
- Weekly fieldwork hours.
- Total fieldwork hours for the practicum.

## 15.3 Attendance Rejection and Resubmission

Attendance follows the same correction/resubmission pattern as other approval workflows (see §10, §11):

```text
Attendance submitted
        ↓
Supervisor reviews
        ↓
Rejected + correction provided
        ↓
Student corrects
        ↓
Student resubmits
        ↓
Pending
        ↓
Fresh review
        ↓
Approve / Reject
```

## 15.4 Missing Attendance

There is **no separate special workflow** for missing attendance based on the current stakeholder decision. The important requirement is calculating total fieldwork hours from the actual sign-in/sign-out records. Do not introduce additional business rules for missing attendance beyond this.

## TBD — Hours Calculation Detail

The following detailed rules have not yet been provided:

- Break handling.
- Partial attendance.
- Late arrival.
- Early departure.
- Holidays.
- Whether rejected attendance contributes to hours.

Do not hard-code assumptions for these rules.

---

# 16. Basic Requirement Checking

The system should automatically check whether the student meets the basic practicum requirements defined by their university. Universities can configure requirements such as:

- Minimum attendance percentage (formula confirmed — see §15.1).
- Minimum fieldwork hours.
- Minimum number of approved daily reports.
- Minimum number of completed competencies.
- Other university-defined requirements.

Universities can also configure the **practicum completion readiness percentage/threshold** — i.e., the system checks the university-defined checklist/requirements above and calculates the student's overall readiness against that configured threshold.

The system should be able to identify whether a student:

- Meets the requirement.
- Has not yet met the requirement.
- Has missing information.
- Has pending approvals.

## Critical TBD

The exact minimum attendance percentage value, minimum fieldwork hours, minimum report count, minimum competency count, and completion-readiness threshold have **not yet been provided**.

Do not assume:

- 75%
- 80%
- 85%
- Any other fixed value

**Do not assume fixed requirement values.** The mechanism (university-configurable requirements + configurable readiness threshold) is confirmed above; only the specific numbers are TBD.

---

# 17. Guidelines and Manuals

The application should contain a **Guidelines** page.

Users should be able to access the relevant practicum guidance/manual.

Universities should have the ability to:

- Upload a new manual.
- Update the manual.
- Make the updated manual available in the application.

The exact rules for:

- Manual versioning
- Replacing old manuals
- Archiving old manuals
- Which users can see which manual

are still TBD.

---

# 18. Complete Business Flow

```text
UNIVERSITY REGISTRATION
        ↓
University provides:
    ├── Basic requirements
    ├── Attendance requirement
    ├── Agency list
    ├── Faculty supervisor list
    ├── Fieldwork component list
    └── Manual / Guidelines
        ↓
STUDENT LOGIN
        ↓
Student selects:
    ├── Agency
    ├── Fieldwork component
    ├── Fieldwork
    ├── Faculty Supervisor
    └── Agency Supervisor
        ↓
SUPERVISORS RECEIVE NOTIFICATION
        ↓
Agency Supervisor accepts/rejects
Faculty Supervisor accepts/rejects
        ↓
PRACTICUM TEAM
Student + Agency Supervisor + Faculty Supervisor
        ↓
DAILY FIELDWORK
        ↓
Morning Attendance
    → Agency Approval
    → Faculty Approval
        ↓
Fieldwork
        ↓
Daily Handwritten Report
        ↓
Student Checks Competencies
    → Agency Approval/Rejection
    → Faculty Approval/Rejection
    → (if Rejected) Correction → Resubmit → Pending → Fresh Review
        ↓
Formative Feedback (daily, mandatory, narrative only)
        ↓
Evening Attendance
    → Agency Approval
    → Faculty Approval
    → (if Rejected) Correction → Resubmit → Pending → Fresh Review
        ↓
DAY COMPLETE
        ↓
... repeat for fieldwork period ...
        ↓
INTERIM EVALUATION (university-configured timing)
    → Competency scores: Agency + Faculty (kept separate)
        ↓
CONSOLIDATED REPORT
    → Agency Review
    → Faculty Review
    → (if Rejected) Resubmit → Pending → Fresh Review
        ↓
FINAL / SUMMATIVE EVALUATION
    → Competency + Score + Narrative Feedback + Evidence
    → Agency Score + Faculty Score, each with weight + weighted contribution
    → Final Combined Score
        ↓
SYSTEM CHECKS BASIC REQUIREMENTS
    → Attendance % (Approved Sessions ÷ Scheduled Sessions × 100)
    → Fieldwork Hours (from sign-in/sign-out)
    → Competencies
    → Reports
    → University-specific requirements + configurable readiness threshold
        ↓
STUDENT PROGRESS / PRACTICUM COMPLETION
```

Change Requests (e.g., agency/supervisor reassignment) can occur at any point after team formation and follow a separate approval flow — see §8.1.

---

# 19. Business States

The application should represent meaningful states for workflow records.

These are conceptual states and should be refined with stakeholders.

## Supervisor Request

```text
Pending
   ↓
Accepted / Rejected
```

## Attendance

```text
Submitted
   ↓
Agency Approved / Rejected
   ↓
Faculty Approved / Rejected
   ↓
(if Rejected) Correction provided → Student resubmits → back to Pending
```

Rejection and resubmission are supported (see §15.3).

## Competency

```text
Selected (one instance per demonstration)
   ↓
Agency Approved / Rejected
   ↓
Faculty Approved / Rejected
   ↓
(if Rejected) Correction provided → Student resubmits → back to Pending
```

The same competency may have multiple independent instances (see §11).

## Consolidated Report

```text
Submitted
   ↓
Agency Approved / Rejected
   ↓
Faculty Approved / Rejected
   ↓
(if Rejected) Student resubmits → back to Pending
```

## Evaluation (per stage — Interim and Final/Summative)

```text
Pending
   ↓
Agency: Score + Feedback (+ Evidence at Final stage)
+
Faculty: Score + Feedback (+ Evidence at Final stage)
   ↓
Complete (scores remain separate — see §14.5)
```

## Change Request

```text
Requested
   ↓
Approved / Rejected (by authorised faculty/administrator)
   ↓
(if Approved) Applied — old + new assignment retained, history maintained
```

## Manual

Conceptually:

```text
Current
   ↓
Updated
   ↓
Potentially Archived
```

Exact manual lifecycle is TBD.

---

# 20. Items Still To Be Provided

The following requirements are not finalized:

- Exact minimum attendance percentage value (formula is confirmed — see §15.1).
- Exact university basic requirements/values (mechanism confirmed — see §16).
- Exact checkbox conditions.
- Exact fieldwork components.
- Exact fieldwork categories.
- Default/core competency list (universities-can-also-configure-their-own is confirmed — see §11).
- Exact competency rubric detail beyond score + narrative + evidence (see §14.3).
- Exact marking-scale values per university (mechanism confirmed — see §14.4).
- Exact agency/faculty weighting values per university (that weights + weighted contributions must be shown separately is confirmed — see §14.5).
- Exact interim-evaluation timing per university (mechanism confirmed as university-configurable — see §14.1).
- Exact attendance-to-hours calculation detail (break handling, partial attendance, late arrival, early departure, holidays — see §15).
- Consolidated report deadline (university-set; exact per-university value TBD).
- Supervision frequency and exact supervision workflow, if applicable.
- Manual versioning/replacement rules.
- Who counts as an "authorised faculty member" for approving change requests, beyond administrators (see §8.1).

---

# 21. Important Stakeholder Decisions

Before treating the workflows as final, clarify:

1. Can university requirements differ between universities? — **Resolved:** yes, requirements are university-configurable (see §16).
2. Can a student change the selected agency after the team is formed? — **Resolved:** via a Change Request, approved by authorised faculty/administrator only (see §8.1).
3. Can a student change supervisors after the team is formed? — **Resolved:** same Change Request mechanism (see §8.1).
4. Must both supervisors accept before fieldwork can start? — Still open.
5. What happens if one supervisor accepts and the other rejects? — Still open.
6. Does every morning attendance require both approvals? — Still open (workflow shows both approve — see §9.1 — but the "what if only one approves" edge case is unconfirmed).
7. Does every evening attendance require both approvals? — Still open (same caveat as above).
8. What happens if one supervisor approves attendance and the other rejects it? — Still open.
9. What happens when a competency is rejected? — **Resolved:** correction/resubmission workflow applies (see §11).
10. Can students edit a rejected record? — **Resolved:** students correct and resubmit; the record returns to Pending for fresh review (see §10, §11, §15.3).
11. Can students resubmit rejected records? — **Resolved:** yes, universally, for daily reports, competencies, attendance, and the consolidated report (see §10, §11, §13, §15.3).
12. What exactly counts toward total fieldwork hours? — **Partially resolved:** hours are calculated from sign-in/sign-out attendance data (daily/weekly/total — see §15.2); detailed edge-case rules (breaks, late arrival, etc.) remain TBD.
13. What happens if only morning or only evening attendance is recorded? — Still open (no special "missing attendance" workflow is required per §15.4, but the effect on that day's hours/percentage specifically is not detailed).
14. What exactly does the basic-requirement check determine? — **Resolved:** university-configured requirements (attendance %, hours, reports, competencies, other) checked against a university-configured readiness threshold (see §16).
15. What is the final definition of practicum completion? — Still open beyond the requirement-checking mechanism confirmed in §16.
16. Who exactly qualifies as an "authorised faculty member" for approving change requests? — Still open (see §8.1, §20).

---

# 22. Business Definition

> **A university-connected platform where students complete and document fieldwork with a selected agency and two supervisors, while the agency and faculty supervisors jointly verify attendance and competencies, review reports, provide feedback and marks, and the system tracks practicum progress and university-defined requirements.**

---

# 23. Rules for Product Development

This document is the current **business source of truth** based on the latest stakeholder discussion.

Claude Code / developers should follow these rules:

1. **Do not invent missing business rules.**
2. **Do not hard-code TBD values.**
3. University-specific requirements must be configurable.
4. The attendance percentage formula is confirmed (§15.1); the exact minimum-percentage value is TBD and must not be assumed.
5. The default/core competency list is TBD until provided; universities may also configure their own competencies (§11).
6. The three-stage evaluation model, configurable marking scale, and separate agency/faculty scoring are confirmed (§14); exact scale values and weightings per university are TBD until provided.
7. Exact report formats are TBD until provided, except where explicitly resolved in this document (the consolidated report has no predefined format — see §13).
8. Where the workflow is ambiguous, flag the ambiguity instead of silently deciding it.
9. Keep business logic separate from UI/technical implementation.
10. When implementing a requirement, refer back to this document to ensure the implementation matches the stakeholder-approved workflow.

---

# 24. Current Product Priority

The immediate product priority is the **mobile application workflow** for:

- Students
- Agency Supervisors
- Faculty Supervisors

The administrator experience can be developed later as a web dashboard.

The initial implementation should focus on the core practicum workflow described in this document, while keeping university-specific requirements and TBD business rules configurable.
