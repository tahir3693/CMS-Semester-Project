# Demo Accounts

> **All data is fictional.** Names, emails, roll numbers and passwords below are made up for demonstration. Emails use the reserved `cms.example.test` domain. These passwords are for local demos only. Never reuse them anywhere real.

> **These accounts exist only after you run `python seed.py`** (from `backend/`, venv active, after `alembic upgrade head`). On a fresh database none of them exist. The script is idempotent, so running it again creates no duplicates and resets these passwords to the values below.

The list matches `DEMO_ACCOUNTS` and the student constants in `backend/seed.py`.

## One account per role

| Role | Email | Password | Name | Portal |
|---|---|---|---|---|
| `student` | `student1@cms.example.test` | `Student@12345` | Aisha Khan | Student Portal |
| `faculty` | `faculty1@cms.example.test` | `Faculty@12345` | Dr. Sana Malik | Faculty Portal |
| `hostel_admin` | `hostel@cms.example.test` | `Hostel@12345` | Hamza Warden | Hostel Portal |
| `system_admin` | `admin@cms.example.test` | `Admin@12345` | Sys Admin | None (no admin UI) |

A second faculty account exists: `faculty2@cms.example.test` / `Faculty@12345` (Dr. Imran Raza).

## Students (`student1` to `student10`)

All ten students share the password `Student@12345`.

| Email | Name | Roll number |
|---|---|---|
| `student1@cms.example.test` | Aisha Khan | 24-BSSE-001 |
| `student2@cms.example.test` | Bilal Ahmed | 24-BSSE-002 |
| `student3@cms.example.test` | Chaudhry Danish | 24-BSSE-003 |
| `student4@cms.example.test` | Dua Fatima | 24-BSSE-004 |
| `student5@cms.example.test` | Eman Tariq | 24-BSSE-005 |
| `student6@cms.example.test` | Farhan Qureshi | 24-BSSE-006 |
| `student7@cms.example.test` | Gul Rukh | 24-BSSE-007 |
| `student8@cms.example.test` | Hira Sheikh | 24-BSSE-008 |
| `student9@cms.example.test` | Ibrahim Siddiqui | 24-BSSE-009 |
| `student10@cms.example.test` | Jawad Mirza | 24-BSSE-010 |

## Notable demo records

- **Under 75 percent attendance:** `student10@cms.example.test` (Jawad Mirza) has 6 present of 10 classes (60 percent) in CS201 Data Structures.
- **No hostel application yet:** `student6@cms.example.test` (Farhan Qureshi) can apply during the demo.
- **Pending hostel application:** `student2@cms.example.test` (Bilal Ahmed).
- **Not enrolled in CS501:** `student1@cms.example.test` is deliberately not enrolled in Machine Learning.
- **Faculty with CS101:** `faculty1@cms.example.test` teaches CS101 and CS201. CS101 has one unpublished final mark. `student8` (Hira Sheikh) is At Risk and `student7` (Gul Rukh) Needs Attention in CS101.
