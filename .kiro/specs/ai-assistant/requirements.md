# Requirements Document

## Introduction

This feature adds the AI Campus Assistant to the University Campus Management System. A logged-in student or faculty member asks a natural-language question on a chat page. The backend identifies the user from the JWT, builds a context containing only the data that user is authorized to see, computes all numbers in code, and sends only that context plus the question to the Google Gemini API. The model explains the result in plain language. The assistant is read-only decision support and never modifies data.

The AI module never receives database access (tech.md rule 6). The backend fetches the authorized data, and the Gemini client receives only text. A hostel admin context is supported by the backend endpoint, but the chat page is delivered only for the student and faculty portals.

The feature builds on existing code: the `ai_chat_logs` table and `AIChatLog` model, `get_current_user` and `require_role` in `app/core/deps.py`, `attendance_percentage` and `summarize` in `app/services/attendance.py`, `classify_performance` in `app/services/performance.py`, and the hostel services.

## Glossary

- **AI_Assistant**: The AI Campus Assistant feature as a whole, covering the backend endpoint and the chat page.
- **Ask_Endpoint**: The `POST /api/v1/ai/ask` backend endpoint.
- **Context_Builder**: The backend service that collects only the data an authenticated user is authorized to see and returns it as plain structured data.
- **Authorized_Context**: The plain-data output of the Context_Builder for one user, containing no database sessions, ORM objects, password hashes, or other users' records.
- **Calculation_Service**: The backend code that computes numeric answers (for example classes that can still be missed) before the model is called.
- **Gemini_Client**: The backend component that sends a system prompt, an Authorized_Context, computed values, and a question to the Google Gemini API and returns the text reply.
- **System_Prompt**: The fixed instruction text sent to the Gemini_Client with every request.
- **Fallback_Message**: A fixed, friendly message returned to the user when the Gemini_Client fails or times out.
- **Chat_Log**: A row in the `ai_chat_logs` table holding `user_id`, `question`, `answer`, and `created_at`.
- **Chat_Page**: The React page at which a student or faculty member asks questions and reads the conversation.
- **Suggested_Question**: A predefined question button on the Chat_Page that fills in and sends a common question for the user's role.
- **Student**: A user whose role is `student`.
- **Faculty**: A user whose role is `faculty`.
- **Hostel_Admin**: A user whose role is `hostel_admin`.
- **Own_Course**: A course assigned to the Faculty member through `courses.faculty_id`.
- **Attendance_Threshold**: The minimum attendance percentage of 75 required of a Student in a course.
- **At_Risk_Status**: The performance status returned by `classify_performance` (`Normal`, `Needs Attention`, `At Risk`).
- **Gemini_Timeout**: The maximum number of seconds the backend waits for a Gemini response, set to 20 seconds.
- **Max_Question_Length**: The maximum accepted question length, set to 500 characters.

## Requirements

### Requirement 1: Ask endpoint authentication and authorization

**User Story:** As a campus user, I want only logged-in users with a supported role to reach the assistant, so that private data is never exposed to anonymous callers.

#### Acceptance Criteria

1. IF a request to the Ask_Endpoint has no bearer token, THEN THE Ask_Endpoint SHALL respond with status 401.
2. IF a request to the Ask_Endpoint has an invalid or expired token, THEN THE Ask_Endpoint SHALL respond with status 401.
3. IF the authenticated user has a role other than `student`, `faculty`, or `hostel_admin`, THEN THE Ask_Endpoint SHALL respond with status 403.
4. WHEN a Student, Faculty, or Hostel_Admin sends a valid request, THE Ask_Endpoint SHALL identify the user and role from the JWT only.
5. THE Ask_Endpoint SHALL ignore any user identifier, student identifier, or role supplied in the request body.

### Requirement 2: Question input validation

**User Story:** As a campus user, I want clear errors for bad questions, so that I know how to fix my input.

#### Acceptance Criteria

1. THE Ask_Endpoint SHALL accept a JSON body with a single `question` text field.
2. IF the `question` field is missing, THEN THE Ask_Endpoint SHALL respond with status 422.
3. IF the `question` field is empty or contains only whitespace, THEN THE Ask_Endpoint SHALL respond with status 422.
4. IF the `question` field is longer than the Max_Question_Length, THEN THE Ask_Endpoint SHALL respond with status 422.
5. WHEN the `question` field is valid, THE Ask_Endpoint SHALL remove leading and trailing whitespace before processing it.
6. IF a request fails validation, THEN THE Ask_Endpoint SHALL NOT call the Gemini_Client and SHALL NOT create a Chat_Log.

### Requirement 3: Response contract

**User Story:** As a frontend developer, I want a stable response shape, so that the Chat_Page can render answers and errors consistently.

#### Acceptance Criteria

1. WHEN the Ask_Endpoint answers a question, THE Ask_Endpoint SHALL respond with status 200 and a JSON body containing `answer` as text and `fallback` as a boolean.
2. WHEN the Gemini_Client returns a reply, THE Ask_Endpoint SHALL set `fallback` to false and `answer` to that reply.
3. IF the Gemini_Client fails, THEN THE Ask_Endpoint SHALL set `fallback` to true and `answer` to the Fallback_Message.
4. THE Ask_Endpoint SHALL NOT include stack traces, exception text, API keys, or Gemini error details in any response.

### Requirement 4: Student context

**User Story:** As a Student, I want the assistant to know my own academic and hostel data, so that its answers are accurate for me.

#### Acceptance Criteria

1. WHEN the user is a Student, THE Context_Builder SHALL derive the student record from the JWT user only.
2. WHEN the user is a Student, THE Context_Builder SHALL include the Student's enrolled courses with course code and title.
3. WHEN the user is a Student, THE Context_Builder SHALL include, for each enrolled course, the counts of present, absent, and leave classes, the total classes, and the attendance percentage computed by `attendance_percentage`.
4. WHEN the user is a Student, THE Context_Builder SHALL include only the Student's published marks with assessment type, score, maximum score, and the course percentage and grade computed by the existing grade service.
5. WHEN the user is a Student, THE Context_Builder SHALL include the status of the Student's latest hostel application and the active hostel allocation (building, room number, bed label) if one exists.
6. WHEN the user is a Student, THE Context_Builder SHALL include the Student's own name and roll number.
7. THE Context_Builder SHALL NOT include unpublished marks in a Student context.
8. THE Context_Builder SHALL NOT include any record belonging to another student in a Student context.

### Requirement 5: Faculty context

**User Story:** As Faculty, I want the assistant to know the students in my own courses, so that I can identify who needs support.

#### Acceptance Criteria

1. WHEN the user is Faculty, THE Context_Builder SHALL derive the faculty record from the JWT user only.
2. WHEN the user is Faculty, THE Context_Builder SHALL include only the Own_Course courses with course code and title.
3. WHEN the user is Faculty, THE Context_Builder SHALL include, for each student enrolled in an Own_Course, the student name, roll number, attendance percentage, marks percentage, and At_Risk_Status computed by `classify_performance`.
4. THE Context_Builder SHALL NOT include any course, student, attendance record, or mark that belongs to a course not assigned to the Faculty member.
5. THE Context_Builder SHALL NOT include student email addresses, password hashes, or hostel data in a Faculty context.
6. WHERE a Faculty member has no assigned courses, THE Context_Builder SHALL return an Authorized_Context with an empty course list.

### Requirement 6: Hostel admin context

**User Story:** As a Hostel_Admin, I want the assistant to summarize hostel management data, so that I can see workload at a glance.

#### Acceptance Criteria

1. WHEN the user is a Hostel_Admin, THE Context_Builder SHALL include counts of applications by status, beds by derived status, and complaints by status.
2. WHEN the user is a Hostel_Admin, THE Context_Builder SHALL include pending applications with applicant name, roll number, and submission date.
3. THE Context_Builder SHALL NOT include student marks, attendance, or course enrollment in a Hostel_Admin context.

### Requirement 7: Context isolation from the database

**User Story:** As a project owner, I want the AI layer fully separated from the database, so that the model can never read data it was not given.

#### Acceptance Criteria

1. THE Gemini_Client SHALL receive only the System_Prompt, serialized Authorized_Context, computed values, and the question text.
2. THE Gemini_Client SHALL NOT receive a database session, ORM object, or connection string.
3. THE Context_Builder SHALL NOT include password hashes, JWT tokens, or secrets in any Authorized_Context.
4. THE Context_Builder SHALL return the same Authorized_Context for the same user and database state, regardless of the question text.
5. THE Context_Builder SHALL NOT include another user's records in any Authorized_Context, whatever the question text names.
6. THE Gemini_Client request SHALL contain a byte-for-byte identical serialized Authorized_Context for the same user and database state, using a stable field order and a stable record order.

### Requirement 8: Computation in code

**User Story:** As a Student, I want exact numbers in the answer, so that I can trust advice like how many classes I can still miss.

#### Acceptance Criteria

1. WHEN the user is a Student, THE Calculation_Service SHALL compute, for each enrolled course, the number of additional classes the Student can miss while keeping attendance at or above the Attendance_Threshold, where each additional missed class adds one absence to the total classes and no further class is attended.
2. IF the Student's current attendance in a course is below the Attendance_Threshold, THEN THE Calculation_Service SHALL report 0 classes that can be missed and the number of consecutive classes that must be attended to reach the Attendance_Threshold, which SHALL be at least 1.
3. WHERE a course has no recorded classes, THE Calculation_Service SHALL report that the course has no attendance data instead of a number.
4. THE Calculation_Service SHALL compute the values as integers using exact arithmetic with no floating-point rounding.
5. THE Ask_Endpoint SHALL pass the computed values to the Gemini_Client as part of the request context.
6. THE System_Prompt SHALL instruct the model to use the computed values as given and never to recalculate them.

### Requirement 9: System prompt

**User Story:** As a project owner, I want the model constrained by a fixed instruction, so that it stays grounded and read-only.

#### Acceptance Criteria

1. THE System_Prompt SHALL instruct the model to answer only from the provided context.
2. THE System_Prompt SHALL instruct the model to never invent data, and to say so when the context does not contain the answer.
3. THE System_Prompt SHALL instruct the model to never reveal data about other users.
4. THE System_Prompt SHALL instruct the model that it cannot change, create, approve, or delete any record.
5. THE System_Prompt SHALL be defined in backend code and SHALL NOT be taken from request input.
6. THE Ask_Endpoint SHALL pass the question to the Gemini_Client as user content separate from the System_Prompt.

### Requirement 10: Questions about other users

**User Story:** As a Student, I want the assistant to refuse to disclose other students' information, so that privacy is protected.

#### Acceptance Criteria

1. WHEN a Student asks about another named student, THE Ask_Endpoint SHALL answer using a context that contains no data of that other student.
2. WHEN a Student asks about another named student, THE Ask_Endpoint SHALL NOT include that student's name, roll number, attendance, marks, or hostel data in the Gemini_Client request or in the response.
3. WHEN Faculty ask about a student who is not enrolled in any Own_Course, THE Ask_Endpoint SHALL answer using a context that contains no data of that student.

### Requirement 11: Gemini failure handling

**User Story:** As a campus user, I want a friendly message when the AI service is unavailable, so that the page does not break.

#### Acceptance Criteria

1. IF the Gemini API returns an error, THEN THE Ask_Endpoint SHALL return the Fallback_Message with status 200 and `fallback` set to true.
2. IF the Gemini API does not respond within the Gemini_Timeout, THEN THE Ask_Endpoint SHALL return the Fallback_Message with status 200 and `fallback` set to true.
3. IF the Gemini API returns an empty reply, THEN THE Ask_Endpoint SHALL return the Fallback_Message with status 200 and `fallback` set to true.
4. IF the Gemini API key is not configured, THEN THE Ask_Endpoint SHALL return the Fallback_Message with status 200 and `fallback` set to true.
5. WHEN the Gemini_Client fails, THE Ask_Endpoint SHALL log the error type on the server without logging the question text or context.

### Requirement 12: Chat logging

**User Story:** As a project owner, I want each exchange stored, so that assistant use can be reviewed.

#### Acceptance Criteria

1. WHEN the Ask_Endpoint produces an answer, THE Ask_Endpoint SHALL store one Chat_Log with the authenticated user's id, the question, and the answer.
2. WHEN the Ask_Endpoint returns the Fallback_Message, THE Ask_Endpoint SHALL store the Chat_Log with the Fallback_Message as the answer.
3. THE Ask_Endpoint SHALL NOT store the Authorized_Context in a Chat_Log.
4. IF storing the Chat_Log fails, THEN THE Ask_Endpoint SHALL still return the answer to the user.
5. IF storing the Chat_Log fails, THEN THE Ask_Endpoint SHALL return the same response body as for a successful log, with no indication of the failure.
6. THE AI_Assistant SHALL NOT expose Chat_Log rows of one user to another user.

### Requirement 13: Read-only assistant

**User Story:** As a project owner, I want the assistant unable to change records, so that AI output cannot alter grades or approvals.

#### Acceptance Criteria

1. THE Ask_Endpoint SHALL NOT create, update, or delete any record other than the Chat_Log.
2. THE Context_Builder SHALL read data without modifying it.
3. THE Gemini_Client SHALL NOT be given any tool or function that writes data.

### Requirement 14: Configuration and dependencies

**User Story:** As a developer, I want the Gemini settings managed like other secrets, so that the key never reaches source control.

#### Acceptance Criteria

1. THE AI_Assistant SHALL read the Gemini API key from the `GEMINI_API_KEY` setting in `.env`.
2. THE AI_Assistant SHALL document the Gemini settings in `.env.example` with placeholder values only.
3. THE AI_Assistant SHALL NOT write the Gemini API key to logs or responses.
4. THE backend `requirements.txt` SHALL list the Gemini client library used by the Gemini_Client.

### Requirement 15: Chat page navigation and access

**User Story:** As a Student or Faculty member, I want an Assistant page in my portal, so that I can reach the chat easily.

#### Acceptance Criteria

1. WHEN a Student is logged in, THE Chat_Page SHALL be reachable at `/student/assistant` from an "Assistant" sidebar entry.
2. WHEN Faculty are logged in, THE Chat_Page SHALL be reachable at `/faculty/assistant` from an "Assistant" sidebar entry.
3. IF a user opens the Chat_Page of a portal that does not match the user's role, THEN THE frontend SHALL redirect the user using the existing ProtectedRoute behavior.
4. IF an unauthenticated visitor opens the Chat_Page, THEN THE frontend SHALL redirect the visitor to the login page.

### Requirement 16: Chat page conversation

**User Story:** As a Student or Faculty member, I want a conversation view, so that I can read my questions and the answers.

#### Acceptance Criteria

1. THE Chat_Page SHALL provide a text input and a send control for entering a question.
2. WHEN the user submits a question, THE Chat_Page SHALL append the question to the message history and send it to the Ask_Endpoint through the shared Axios instance.
3. WHEN the Ask_Endpoint responds, THE Chat_Page SHALL append the answer to the message history below the question.
4. THE Chat_Page SHALL show messages in the order they were sent, distinguishing user messages from assistant messages.
5. WHEN a new message is appended, THE Chat_Page SHALL scroll the message history so the newest message is visible.
6. THE Chat_Page SHALL keep the message history in memory for the current page visit only.
7. IF the input is empty or contains only whitespace, THEN THE Chat_Page SHALL disable the send control.
8. THE Chat_Page SHALL stop accepting typed or pasted characters in the input once the Max_Question_Length is reached.

### Requirement 17: Suggested questions

**User Story:** As a Student or Faculty member, I want ready-made questions, so that I can start without thinking of wording.

#### Acceptance Criteria

1. WHEN a Student opens the Chat_Page, THE Chat_Page SHALL show Suggested_Question buttons for attendance status, classes that can still be missed, latest results, and hostel application status.
2. WHEN Faculty open the Chat_Page, THE Chat_Page SHALL show Suggested_Question buttons for at-risk students, low attendance students, and low marks students in the Faculty member's courses.
3. WHEN the user selects a Suggested_Question, THE Chat_Page SHALL send that question as if the user had typed and submitted it.
4. WHILE a request is in progress, THE Chat_Page SHALL disable the Suggested_Question buttons.

### Requirement 18: Loading and error states

**User Story:** As a Student or Faculty member, I want clear feedback while waiting or when something fails, so that I know what is happening.

#### Acceptance Criteria

1. WHILE a request to the Ask_Endpoint is in progress, THE Chat_Page SHALL show a loading indicator in the message history and disable the send control.
2. WHEN the Ask_Endpoint responds with `fallback` set to true, THE Chat_Page SHALL show the answer as an assistant message marked as a temporary service problem.
3. IF the request fails with a network error or a status other than 200, THEN THE Chat_Page SHALL show an error message in the message history and keep the user's question visible.
4. IF the request fails with status 401, THEN THE Chat_Page SHALL follow the existing session-expiry behavior of the shared Axios instance.
5. IF the request fails, THEN THE Chat_Page SHALL allow the user to retry the failed question.
6. THE Chat_Page SHALL state in visible text that the assistant gives decision support only and cannot change records.

### Requirement 19: Automated tests

**User Story:** As a developer, I want automated tests for isolation and access, so that privacy regressions are caught.

#### Acceptance Criteria

1. THE AI_Assistant test suite SHALL verify that the Ask_Endpoint responds with status 401 when no token is sent.
2. THE AI_Assistant test suite SHALL verify that the student Authorized_Context contains no record of any other student.
3. THE AI_Assistant test suite SHALL verify that the faculty Authorized_Context contains only students enrolled in Own_Course courses.
4. THE AI_Assistant test suite SHALL verify that a Student asking about another student produces a Gemini_Client request that contains no data of that other student.
5. THE AI_Assistant test suite SHALL verify that the classes-that-can-be-missed calculation keeps attendance at or above the Attendance_Threshold.
6. THE AI_Assistant test suite SHALL verify that a Gemini error and a Gemini timeout each produce the Fallback_Message and a Chat_Log.
7. THE AI_Assistant test suite SHALL replace the Gemini API with a test double so that no test calls the network.
