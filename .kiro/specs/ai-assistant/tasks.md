# Implementation Plan: AI Campus Assistant

## Overview

Build the backend in layers (calculations, assistant module, context builder, endpoint), then the shared chat page for students and faculty. Backend languages and tools: Python 3.13 in `backend/venv`, FastAPI, SQLAlchemy 2.x, pytest, Hypothesis. Frontend: React, Vitest. No schema change and no Alembic migration. Run all backend commands after activating `.\venv\Scripts\activate`. Work on branch `spec/ai-assistant`. Tests never call the real Gemini API.

Optional tasks (marked `*`) are property tests and extra example tests. The required tests are the 401 test, the context isolation property, and the student-asks-about-another-student test.

## Notes

- Tasks marked `*` are optional and can be skipped for a faster MVP. The required tests are in tasks 4.5 and 6.2.
- Each task references the requirements it satisfies for traceability.
- Property tests use Hypothesis with at least 100 examples and validate the numbered properties in the design.
- The AI module under `backend/app/ai/` never imports `sqlalchemy` or `app.models`. The context builder in `backend/app/services/` fetches the data.
- Checkpoints (tasks 5, 7, and 9) are points to run tests and ask the user about open questions.

## Tasks

- [x] 1. Add configuration and dependencies
  - Make `gemini_api_key` default to an empty string in `Settings` and add an optional `gemini_model` setting with a default model name
  - Add `google-genai` to `backend/requirements.txt` and install it in `backend/venv`
  - Add a `GEMINI_MODEL` placeholder line to `.env.example` and confirm `.env` stays in `.gitignore`
  - Confirm the installed SDK's call signature for `system_instruction` and request timeout before writing the client
  - _Requirements: 11.4, 14.1, 14.2, 14.3, 14.4_

- [x] 2. Implement the Calculation_Service
  - [x] 2.1 Create `backend/app/services/ai_calculations.py`
    - Implement `classes_can_miss`, `classes_needed_to_reach_threshold`, and `attendance_advice` with integer arithmetic only
    - Return `has_data: false` and `None` values when `total` is 0
    - Guarantee `classes_needed` is at least 1 whenever attendance is below 75 percent
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

  - [x] 2.2 Write property test for classes that can be missed
    - **Property 1: Classes-can-miss keeps attendance at or above the threshold**
    - **Validates: Requirements 8.1, 8.2, 8.4**
    - Use Hypothesis with at least 100 examples

  - [x] 2.3 Write property test for classes needed to reach the threshold
    - **Property 2: Classes needed to reach the threshold is minimal**
    - **Validates: Requirements 8.2, 8.4**
    - Use Hypothesis with at least 100 examples

- [x] 3. Implement the assistant module
  - [x] 3.1 Create `backend/app/ai/assistant.py`
    - Define `SYSTEM_PROMPT` with the six rules from the design, `FALLBACK_MESSAGE`, and the `GeminiClient` protocol
    - Implement `GoogleGeminiClient` with a 20 second timeout, no tools, and an immediate failure when the API key is empty
    - Implement `AskResult` and `answer_question`, which serializes the context with `json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False)`, catches every client exception, treats `None` and whitespace-only replies as failures, and logs only the exception class name
    - Add `get_gemini_client` as a FastAPI dependency that builds the client from settings
    - Do not import `sqlalchemy` or `app.models` anywhere under `app/ai/`
    - _Requirements: 7.1, 7.2, 8.6, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 11.1, 11.2, 11.3, 11.4, 11.5, 13.3_

  - [x] 3.2 Write example tests for the assistant module
    - Assert the prompt text contains each of the six rules
    - Assert `answer_question` returns the fallback for a raised error, a timeout exception, an empty reply, and an empty API key
    - Assert no module under `app/ai/` imports `sqlalchemy` or `app.models`
    - Assert `caplog` does not contain the question text after a failure
    - _Requirements: 7.2, 8.6, 9.1, 9.2, 9.3, 9.4, 11.1, 11.2, 11.3, 11.4, 11.5, 13.3_

- [x] 4. Implement the Context_Builder
  - [x] 4.1 Add the student context to `backend/app/services/ai_context.py`
    - Implement `assemble_student_context` as a pure function and `build_student_context` as the fetch layer
    - Derive the student from `user.id`, scope every query by that student id, and include published marks only
    - Include per-course attendance counts and percentage (via `summarize`), marks summary (via `summarize_marks`), `attendance_advice`, name, roll number, latest hostel application status, and active allocation
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 7.3, 8.5, 13.2_

  - [x] 4.2 Add the faculty context
    - Implement `assemble_faculty_context` and `build_faculty_context`
    - Derive the faculty member from `user.id`, restrict courses by `faculty_id`, and filter enrollment, attendance, and mark queries by those course ids
    - Compute per-student attendance percentage, marks percentage, and status with `summarize`, `summarize_marks`, and `classify_performance`
    - Exclude emails, password hashes, and hostel data
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 7.3, 13.2_

  - [x] 4.3 Add the hostel admin context
    - Implement `build_hostel_admin_context` with counts of applications by status, beds by derived status, and complaints by status, plus the pending application list (name, roll number, submission date)
    - Exclude marks, attendance, and enrollment data
    - _Requirements: 6.1, 6.2, 6.3, 13.2_

  - [x] 4.4 Add the `build_context(db, user)` dispatcher
    - Dispatch on `user.role`, take no question parameter, and raise for unsupported roles
    - Add explicit `ORDER BY` to every context query so record order is stable
    - _Requirements: 7.4, 7.5, 7.6_

  - [x] 4.5 Write property test for student context isolation
    - **Property 3: Student context contains no other user's records**
    - **Validates: Requirements 4.1, 4.8, 7.5, 10.1, 10.2**
    - Generate several students with distinct names and roll numbers plus related rows in `db_session`, then assert the serialized context for one student contains no value of any other student
    - Use Hypothesis with at least 100 examples

  - [x] 4.6 Write property test for student context content
    - **Property 4: Student context matches the reference computation**
    - **Validates: Requirements 4.3, 4.4, 4.7**
    - Test `assemble_student_context` with generated attendance and marks, including unpublished marks

  - [x] 4.7 Write property test for faculty context scope
    - **Property 5: Faculty context is limited to own courses and matches the reference**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 10.3**

  - [x] 4.8 Write property test for secrets
    - **Property 6: Contexts never contain secrets**
    - **Validates: Requirements 7.3**

  - [x] 4.9 Write example tests for context content
    - Student: courses, hostel states (none, pending, approved with allocation), name, roll number
    - Faculty: no email or hostel keys, empty course list for a faculty member with no courses
    - Hostel admin: counts equal direct SQL counts, pending list present, no academic keys
    - _Requirements: 4.2, 4.5, 4.6, 5.5, 5.6, 6.1, 6.2, 6.3_

- [x] 5. Checkpoint: context builder and calculations
  - Run `pytest` in `backend/venv` for the new tests and make sure they pass. Ask the user if questions arise.

- [x] 6. Implement the Ask_Endpoint
  - [x] 6.1 Create the schemas, router, and registration
    - Add `AskRequest` (strip, non-empty, at most 500 characters, extra fields ignored) and `AskResponse` in `backend/app/schemas/ai.py`
    - Add `POST /ai/ask` in `backend/app/routers/ai.py` guarded by `require_role("student", "faculty", "hostel_admin")`
    - Build the context, call `answer_question`, then insert and commit the `AIChatLog` in its own try block that rolls back and still returns the answer on failure
    - Register the router in `backend/app/main.py` under `/api/v1`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 13.1_

  - [x] 6.2 Add test fakes and the required endpoint tests
    - Create `FakeGeminiClient` (records `system_prompt`, `context_json`, `question`; returns a reply or raises) and an override fixture for `get_gemini_client`
    - Test that `POST /api/v1/ai/ask` returns 401 with no token and with an invalid token, and 403 for `system_admin`
    - Test that a student asking about another named student produces a recorded Gemini call and a response that contain none of that student's name, roll number, or marks
    - Test that faculty asking about a non-enrolled student gets the same result
    - _Requirements: 1.1, 1.2, 1.3, 10.1, 10.2, 10.3, 19.1, 19.4, 19.7_

  - [x] 6.3 Write property test for question independence
    - **Property 7: The model request does not depend on the question or on body-supplied identity**
    - **Validates: Requirements 1.4, 1.5, 7.4, 7.6, 9.5**
    - Compare `context_json` strings for byte equality

  - [x] 6.4 Write property test for question validation
    - **Property 8: Invalid questions are rejected without side effects**
    - **Validates: Requirements 2.3, 2.4, 2.6**

  - [x] 6.5 Write property test for trimming and logging
    - **Property 9: The question is trimmed, forwarded, and logged once**
    - **Validates: Requirements 2.5, 12.1**

  - [x] 6.6 Write property test for reply passthrough
    - **Property 10: Replies pass through and empty replies fall back**
    - **Validates: Requirements 3.2, 11.3**

  - [x] 6.7 Write property test for error leakage
    - **Property 11: Error details never reach the response**
    - **Validates: Requirements 3.4, 11.1, 14.3**

  - [x] 6.8 Write property test for read-only behavior
    - **Property 12: Asking a question only writes a Chat_Log**
    - **Validates: Requirements 13.1, 13.2**

  - [x] 6.9 Write example tests for fallback and logging
    - Error, timeout, empty reply, and empty API key each return status 200 with `fallback: true` and create a Chat_Log holding the Fallback_Message
    - A forced commit failure on the log insert still returns the answer, with a response body identical to the success case
    - The Chat_Log row holds no context data
    - The fake receives only strings and no tools, and the computed attendance values appear in the recorded context
    - Smoke checks: `.env.example` lists the Gemini settings, `requirements.txt` lists `google-genai`, and no route returns `ai_chat_logs` rows
    - _Requirements: 3.1, 3.3, 7.1, 8.5, 11.1, 11.2, 11.3, 11.4, 12.2, 12.3, 12.4, 12.5, 12.6, 14.2, 14.4, 19.6_

- [x] 7. Checkpoint: backend complete
  - Run the full backend `pytest` suite in `backend/venv` and make sure existing tests still pass. Ask the user if questions arise.

- [x] 8. Build the chat page
  - [x] 8.1 Create `frontend/src/components/ChatAssistant.jsx`
    - Render the message history, text input (hard cap of 500 characters through `maxLength` and truncation of pasted text), send control (disabled for blank input and while loading), and suggested question buttons (disabled while loading)
    - Call `api.post('/ai/ask', { question })` through the shared Axios instance
    - Show a loading indicator, a "temporary service problem" label when `fallback` is true, an error message with a Retry button on failure, and the decision-support note
    - Scroll to the newest message and keep history in component state only
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 17.3, 17.4, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_

  - [x] 8.2 Add the role pages, routes, and sidebar entries
    - Create `pages/student/Assistant.jsx` and `pages/faculty/Assistant.jsx` that pass the role's suggested questions to `ChatAssistant`
    - Add `/student/assistant` and `/faculty/assistant` routes in `App.jsx` and an `Assistant` entry for each role in `config/sidebarItems.js`
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 17.1, 17.2_

  - [x] 8.3 Write Vitest tests for the chat page
    - Sidebar entry and route for each role, wrong-role redirect, and unauthenticated redirect
    - Submit appends the question then the answer in order, blank input disables send, and the input has a 500 character limit
    - Suggested questions per role send on click and are disabled while loading
    - Loading indicator, fallback label, error with Retry, and the decision-support note
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 16.1, 16.2, 16.3, 16.4, 16.7, 16.8, 17.1, 17.2, 17.3, 17.4, 18.1, 18.2, 18.3, 18.5, 18.6_

- [x] 9. Final checkpoint
  - Run the backend and frontend test suites and make sure they pass. Check manually with seeded demo accounts that a student and a faculty member each get a role-specific answer. Ask the user if questions arise.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.2", "4.1", "4.2", "4.3"] },
    { "id": 3, "tasks": ["4.4"] },
    { "id": 4, "tasks": ["4.5", "4.6", "4.7", "4.8", "4.9"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6.1"] },
    { "id": 7, "tasks": ["6.2"] },
    { "id": 8, "tasks": ["6.3", "6.4", "6.5", "6.6", "6.7", "6.8", "6.9"] },
    { "id": 9, "tasks": ["7", "8.1"] },
    { "id": 10, "tasks": ["8.2"] },
    { "id": 11, "tasks": ["8.3"] },
    { "id": 12, "tasks": ["9"] }
  ]
}
```
