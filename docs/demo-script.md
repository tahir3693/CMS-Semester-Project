# Demo Script

A repeatable end-to-end walkthrough of the University CMS. It uses only fictional seed data (see [demo-accounts.md](demo-accounts.md)). Expected time: about 10 minutes.

## Preconditions

Check each item before the demo starts.

1. PostgreSQL is running and the database is migrated: `alembic upgrade head` (run in `backend/` with `backend/venv` active).
2. The seed script has been run on a fresh database: `python seed.py` (in `backend/`).
3. The Backend is running: `uvicorn app.main:app --reload` in `backend/` (API at `http://localhost:8000/api/v1`).
4. The Frontend is running: `npm run dev` in `frontend/` (`http://localhost:5173`).
5. `GEMINI_API_KEY` is set to a valid key in `.env`, and the Backend was restarted after setting it.
6. The 375 px pre-flight check below has been done.
7. The database is in the seeded state. If a previous demo ran, follow the [Reset procedure](#reset-procedure) first.

Use a separate browser window or private window per role, or sign out between steps (the token is stored per browser profile).

## Accounts used

| Role | Email | Password (fictional demo credential) |
|---|---|---|
| Student (applicant) | `student6@cms.example.test` (Farhan Qureshi, 24-BSSE-006) | `Student@12345` |
| Hostel admin | `hostel@cms.example.test` | `Hostel@12345` |
| Faculty | `faculty1@cms.example.test` (Dr. Sana Malik, teaches CS101 and CS201) | `Faculty@12345` |

`student6` has no hostel application in the seed, and `A-101 Bed-2` is a vacant bed in the seed. The flow below targets those two records, so approve and allocate act on the application created in step 1.

## Steps

### Step 1. Student applies for a hostel bed

- **Account:** `student6@cms.example.test`
- **Page:** Student portal, sidebar **Hostel** (`/student/hostel`)
- **Action:** The page shows "No application submitted" and an "Apply for hostel" card. Choose Room type **Double**, optionally type a special requirement, and click **Submit application**.
- **Expected result:** The button shows "Submitting..." while the request runs. The "Application status" card then shows Status **pending** with Preferred room type `double`. The "Apply for hostel" card disappears. Sign out.

### Step 2. Hostel admin approves the application

- **Account:** `hostel@cms.example.test`
- **Page:** Hostel portal, sidebar **Applications** (`/hostel/applications`)
- **Action:** Set the Status filter to **Pending**. Find the row **Farhan Qureshi** (24-BSSE-006), submitted today, and click **Approve**. Do not touch the seeded pending row for Bilal Ahmed (24-BSSE-002).
- **Expected result:** A green message "Application approved." appears and the row status becomes `approved`. The Approve and Reject buttons disappear from that row.

### Step 3. Hostel admin allocates a room and bed

- **Account:** `hostel@cms.example.test` (still signed in)
- **Page:** Hostel portal, sidebar **Allocation** (`/hostel/allocation`)
- **Action:** In **Approved application** select **Farhan Qureshi (24-BSSE-006)**. The list also contains Eman Tariq (24-BSSE-005), a seeded approved application that is not part of this flow. Do not select it. In **Available bed** select **Block A - Room A-101 - Bed Bed-2**. Click **Allocate**.
- **Expected result:** A green message "Bed allocated." appears. "Active allocations" now contains a row for Farhan Qureshi with Building `Block A`, Room `A-101`, Bed `Bed-2`. Farhan no longer appears in the Approved application list. Sign out.

### Step 4. Student sees the allocated room

- **Account:** `student6@cms.example.test`
- **Page:** Student portal, sidebar **Hostel** (`/student/hostel`)
- **Action:** Open the page.
- **Expected result:** "Application status" shows **approved**. An "Allocated room" card shows Room number `A-101` and Bed `Bed-2`. Sign out.

### Step 5. Faculty marks attendance

- **Account:** `faculty1@cms.example.test`
- **Page:** Faculty portal, sidebar **Mark Attendance** (`/faculty/attendance`)
- **Action:** Select course **CS101 - Programming Fundamentals**. Set Date to today (future dates are blocked). The roster loads with every student preset to `present`. Set Farhan Qureshi to **absent** (or leave it as present), then click **Save**.
- **Expected result:** A green message "Attendance saved successfully." appears. Today's date appears under "Recorded dates" and the "Attendance overview" summary counts update for the changed student.

### Step 6. Faculty enters and publishes marks

- **Account:** `faculty1@cms.example.test` (still signed in)
- **Page:** Faculty portal, sidebar **Marks** (`/faculty/marks`)
- **Action:** Select course **CS101**, Assessment type **assignment**. Total marks prefills to `10`. Change Farhan Qureshi's marks to `9`, click **Save marks**, then click **Publish selected type**. The seeded assignment marks start unpublished, so this is the publish demonstration.
- **Expected result:** "Marks saved successfully." appears after saving. After publishing, a message "N mark(s) published (assignment)." appears (N is the number of students enrolled in CS101, 10) and the Published column shows `Published` or `x/y published` for each student, depending on the other assessment types. Sign out.

### Step 7. Student sees attendance and published marks

- **Account:** `student6@cms.example.test`
- **Pages:** Student portal, sidebar **Attendance** (`/student/attendance`), then **Results** (`/student/results`)
- **Action:** Open each page.
- **Expected result:**
  - Attendance: the "Attendance by course" table lists CS101 with one more class than before step 5, and the "Overall attendance" card shows a percentage. Seeded values for student6 before step 5 are CS201 70.00%, CS301 70.00%, CS401 60.00%, CS501 70.00% (present divided by total classes). CS101 is 80.00% before step 5.
  - Results: the CS101 card now lists the `assignment` row with Score `9` and Max score `10`, next to the already-published quiz and midterm rows.

### Step 8. Student asks the AI assistant an attendance question

- **Account:** `student6@cms.example.test`
- **Page:** Student portal, sidebar **Assistant** (`/student/assistant`)
- **Action:** Click the suggestion **How many classes can I still miss in each course?** or type the question in the "Question" box and click **Send**.
- **Expected result:** "Assistant is thinking..." appears, then an assistant message. See the next section for the answer shape.

## AI example question and expected answer shape

**Example question:** `What is my attendance in each course, and where am I below 75%?`

**Expected answer shape.** Gemini wording varies, so check the content and not the exact text. A correct answer:

- lists the student's enrolled courses only (CS101, CS201, CS301, CS401, CS501 for student6);
- gives the attendance percentage for each course, matching the Attendance page;
- flags courses below 75 percent (CS201, CS301, CS401 and CS501 for student6) and states that the threshold is 75 percent;
- for a course below 75 percent, says the student cannot miss further classes without recovering, and for a course above 75 percent, gives the number of classes that can still be missed;
- mentions no other student, no password and no hash;
- does not claim to change any data. The assistant is read-only.

The answer is shown as plain text in a grey bubble with no "Temporary service problem" badge. That badge marks the fallback.

## If Gemini is unavailable

When the Gemini call fails (missing key, timeout, network error or an empty reply), `POST /api/v1/ai/ask` still returns status 200 with `fallback: true`. The assistant bubble shows the badge **Temporary service problem** and this exact text, taken from `FALLBACK_MESSAGE` in `backend/app/ai/assistant.py`:

> The assistant is temporarily unavailable. Please try again in a moment.

Say that the rest of the system works without Gemini, then ask the question again. If the key is wrong, fix `GEMINI_API_KEY` in `.env` and restart the Backend.

## Reset procedure

Run in `backend/` with `backend/venv` active (`.\venv\Scripts\activate`), with the Backend stopped:

```powershell
alembic downgrade base
alembic upgrade head
python seed.py
```

Dropping all tables with the downgrade removes every row created during the demo (the new `student6` application and allocation, today's attendance, edited marks). Re-running `python seed.py` alone is idempotent and restores edited seeded rows, but it does not delete rows that the demo created, so it is not enough on its own. Restart the Backend afterwards and sign in again.

## 375 px pre-flight check

Do this once before the demo, with the Frontend running and the database seeded.

1. Open browser developer tools and set the device width to **375 px**.
2. Sign in as each role (`student6`, `faculty1`, `hostel`) and open every page in the sidebar, including the pages used above.
3. For each page, confirm:
   - the page itself has no horizontal scrollbar (wide tables scroll inside their own container);
   - the sidebar is collapsed and opens and closes with the toggle in the navbar;
   - buttons and form fields in the steps above are reachable and not cut off.
4. Fix or note any page that fails before presenting. Then set the width back to normal.
