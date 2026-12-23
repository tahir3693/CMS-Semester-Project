# ER Diagram

```mermaid
erDiagram
    users ||--o| students : "user_id"
    users ||--o| faculty : "user_id"
    users ||--o{ announcements : "posted_by_user_id"
    users ||--o{ ai_chat_logs : "user_id"
    faculty ||--o{ courses : "faculty_id"
    students ||--o{ enrollments : "student_id"
    courses ||--o{ enrollments : "course_id"
    students ||--o{ attendance : "student_id"
    courses ||--o{ attendance : "course_id"
    students ||--o{ marks : "student_id"
    courses ||--o{ marks : "course_id"
    courses ||--o{ timetable_slots : "course_id"
    courses ||--o{ announcements : "course_id (optional)"
    students ||--o{ hostel_applications : "student_id"
    students ||--o{ complaints : "student_id"
    users ||--o{ complaints : "assigned_to_user_id (optional)"
    hostel_rooms ||--o{ hostel_beds : "room_id"
    hostel_applications ||--o{ hostel_allocations : "application_id"
    hostel_beds ||--o{ hostel_allocations : "bed_id"

    users {
        int id PK
        string email UK
        string password_hash
        string role "student|faculty|hostel_admin|system_admin"
        string full_name
        datetime created_at
    }
    students {
        int id PK
        int user_id FK, UK
        string roll_number UK
        string program
        string phone "nullable"
        string address "nullable"
    }
    faculty {
        int id PK
        int user_id FK, UK
        string department
    }
    courses {
        int id PK
        string code UK
        string title
        int faculty_id FK
    }
    enrollments {
        int id PK
        int student_id FK
        int course_id FK
    }
    attendance {
        int id PK
        int student_id FK
        int course_id FK
        date attendance_date
        string status "present|absent|leave"
    }
    marks {
        int id PK
        int student_id FK
        int course_id FK
        string assessment_type
        decimal score
        decimal max_score
    }
    timetable_slots {
        int id PK
        int course_id FK
        string day_of_week
        time start_time
        time end_time
    }
    announcements {
        int id PK
        int course_id FK "nullable"
        int posted_by_user_id FK
        string title
        text body
        datetime created_at
    }
    hostel_rooms {
        int id PK
        string building "default Main"
        string room_number UK
        int capacity
    }
    hostel_beds {
        int id PK
        int room_id FK
        string bed_label
        bool is_unavailable "default false"
    }
    hostel_applications {
        int id PK
        int student_id FK
        string status "pending|approved|rejected"
        datetime submitted_at
        string preferred_room_type "single|double|shared"
        text special_requirements "nullable"
    }
    hostel_allocations {
        int id PK
        int application_id FK
        int bed_id FK
        bool active
        datetime allocated_at
    }
    complaints {
        int id PK
        int student_id FK
        string status "open|in_progress|resolved"
        text description
        datetime created_at
        int assigned_to_user_id FK "nullable, ON DELETE SET NULL"
        datetime resolved_at "nullable"
        text resolution_note "nullable"
    }
    ai_chat_logs {
        int id PK
        int user_id FK
        text question
        text answer
        datetime created_at
    }
```

Constraints not shown above: unique (`student_id`, `course_id`) on enrollments; unique (`student_id`, `course_id`, `attendance_date`) on attendance; unique (`room_id`, `bed_label`) on hostel_beds; partial unique index on `hostel_allocations.bed_id` where `active`; partial unique index `uq_hostel_allocations_active_application_id` on `hostel_allocations.application_id` where `active` (an application has at most one active allocation, so it cannot hold two beds at once; released rows stay as history); partial unique index `uq_hostel_applications_active_student_id` on `hostel_applications.student_id` where `status IN ('pending','approved')` (a student has at most one active application); check constraint `ck_hostel_applications_preferred_room_type` limiting `preferred_room_type` to `single`, `double` or `shared`.
