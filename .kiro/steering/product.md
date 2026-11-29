# Product: University Campus Management System (CMS)

Semester project for the Artificial Intelligence course, International Islamic University Islamabad (BSSE). A single web application with three role-based portals sharing one database, plus an integrated AI Campus Assistant.

## Portals and roles
| Role | Portal | Main capabilities |
|---|---|---|
| student | Student Portal | Profile, courses, timetable, attendance, published results, announcements, hostel application and status, hostel complaints, AI assistant |
| faculty | Faculty Portal | Assigned courses, enrolled students, mark attendance, upload/update marks, post course announcements, student performance view, AI assistant |
| hostel_admin | Hostel Portal | View/review/approve/reject applications, manage rooms and beds, allocate rooms, manage/resolve complaints, publish hostel announcements |
| system_admin | None (seeded account only) | Creates user accounts through a seed script or a minimal protected endpoint. No admin portal UI. |

## AI Campus Assistant (integrated feature, not a separate module)
- Answers role-aware questions using ONLY data the logged-in user is authorized to see.
- Student examples: attendance status, how many classes can be missed before 75%, upcoming deadlines, hostel application status.
- Faculty examples: which students in my course are at risk (attendance + marks). Output is decision support only.
- The AI never modifies data (no grades, approvals or allocations).

## Out of scope
Online payments, fee gateways, biometric attendance, real university system integration, mobile apps, email/SMS notifications. All demo data is fictional.

## Quality bar
- A student must never reach another student's records by changing an ID in a URL.
- Every feature is demonstrable end to end with seeded data and one demo account per role.
