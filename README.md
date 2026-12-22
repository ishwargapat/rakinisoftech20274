<<<<<<< HEAD
# Rakini Smart Education

A responsive React and Vite front-end prototype for the Rakini Smart Education
ecosystem. The workspace switcher includes an Admin Web dashboard, a Teacher
App with teaching workflows, and a Student App with learning workflows. It also
includes student records, attendance, timetable, admissions, courses,
examinations, fees, analytics, and AI feature previews.
The Admin Panel lists Admissions before Students and Staff. Student records can
be filtered by class, and completing an admission adds the applicant and their
guardian contact details to the corresponding class in the student directory.
The Admin Panel also provides a course catalog with editable active and archived
courses, course-wise enrollment counts, student rosters, and admission history.
Only active courses are offered for enrollment, and each student can be enrolled
in one course at a time. The Timetable Panel provides a separate Monday-to-
Saturday schedule for each course, with editable subject, teacher, day, time,
and room details. Conflicting sessions for the same course or teacher are
rejected.
Students can submit an admission form with subjects drawn from their selected
class; administrators review applications and maintain class-wise subject and
fee settings. Approved 25%, 50%, 100%, or enabled custom fee options and
manually recorded payments are reflected in the student's profile and Fees
panel.
The Examination Management panel supports class-wise theory/practical and
backlog subjects, draft/published forms, locked student submissions,
administrator-authorized corrections with audit history, holiday-aware
Monday-to-Saturday timetable generation, timetable approval, and configurable
hall-ticket branding. Published forms appear on eligible student dashboards.
Hall Ticket Numbers use the permanent format `YYYY-NNNN` (for example,
`2027-0001`). Serial numbers are allocated globally across all classes in an
academic year and remain fixed for approved student examination records.
The Staff section provides a teacher directory, editable multi-class
assignments, class-wise rosters, and teacher views limited to their assigned
classes. Student-to-teacher mapping is derived from each student's class.
The Teacher and Student panels include an Online Compiler and Video Lectures
workspace. Projects use browser-local autosave and revision snapshots; production
cross-device project storage requires authenticated server storage. JavaScript
and HTML previews run in browser-isolated workers or sandboxed frames, while
other languages require a secured Judge0-compatible execution service. Video
lectures use class/subject metadata and local approval; YouTube recommendations
require `VITE_YOUTUBE_API_KEY` and return at most three ranked results.
The Teacher App also includes a virtual-classroom flow with scheduled or
instant demo meetings, an automatically opened interactive whiteboard,
autosaved multi-page notes, and student note sharing with PDF export.
The Student App includes subject-wise digital notebooks that can be used
alongside the read-only teacher board during a live class.
It also includes a board-, class-, and subject-filtered digital book library,
with chapter previews, reading progress, bookmarks, highlights, personal
reading notes, and notebook links. Teachers can add and assign sample learning
resources from the Teacher App.
The Teacher and Student Apps also include a database-backed assignment workflow
for publishing class assignments, writing individual notebook answers, submitting
work, and returning question-level grades and feedback.

## Run locally

```bash
npm install
npm run dev
```

`npm run dev` starts the Vite frontend and API. Without provider configuration,
the classroom and assignment demos remain available.

## Digital assignments

The assignment workflow uses Supabase Auth and PostgreSQL; it does not require
LiveKit. To enable it, set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the
server-only `SUPABASE_SERVICE_ROLE_KEY` in `.env`, and set the matching
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` browser variables. Apply all
three SQL migrations in `supabase/migrations/` to the Supabase project.

Assign teachers and students server-managed Supabase `app_metadata` containing
their role and class IDs, for example
`{"role":"teacher","class_ids":["grade10-a"]}` and
`{"role":"student","class_ids":["grade10-a"]}`. Teachers can publish assignments
for their classes; students receive individual submissions, autosave typed and
handwritten answers, and can view marks after the teacher publishes results.
The API must be reachable at the same origin as the frontend or `/api` must be
proxied to it. Set `APP_ORIGIN` to the frontend origin.

## Live audio/video classroom

The LiveKit integration uses authenticated Supabase accounts, a server-issued
short-lived room token, and a Supabase `classroom_sessions` table. To enable it:

1. Copy `.env.example` to `.env` and set the Supabase project URL, anon key,
   server-only service role key, and LiveKit API credentials. LiveKit settings
   are only required for the live classroom. Set
   `LIVEKIT_SERVER_URL` to the LiveKit HTTPS API endpoint and both public URL
   fields to the LiveKit WSS endpoint. Also set `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, and `VITE_LIVEKIT_URL` to the corresponding public
   project and WSS values. The `VITE_` variables are public browser settings;
   never put the service role key or LiveKit API secret in a `VITE_` variable.
2. Apply all three SQL migrations in `supabase/migrations/` to the Supabase project.
3. Assign users server-managed Supabase `app_metadata`: teachers need
   `{"role":"teacher","class_ids":["grade10-a"]}` and students need
   `{"role":"student","class_ids":["grade10-a"]}` for the matching class.
   The teacher who creates a meeting is its host. The class IDs are
   `grade10-a`, `grade9-b`, and `grade8-c`. Do not trust client-editable user
   metadata for roles or enrollment.
4. Create Supabase Auth email/password accounts for teachers and students,
   then sign in from Smart Classroom. Deploy the API behind the same origin as
   the frontend (or proxy `/api` to it) and set `APP_ORIGIN` to the frontend
   origin.

Live sessions use browser echo cancellation, noise suppression, and automatic
gain control; LiveKit Opus audio, adaptive video, and reconnection behavior;
and a pre-join camera/microphone preview plus speaker test. Students join with
camera access and control their own camera; microphone publishing is disabled
until the student raises a hand and the teacher approves them. The server keeps
an ordered, database-backed hand queue and allows only one approved student
microphone at a time. Teachers can stop the active speaker, dismiss raised
hands, share a screen, and use class chat; they control only their own camera.
Teachers see the full participant list, while students see only the teacher's
video/name and the current student count. Rooms allow up to 100 students plus
the teacher. Meeting links are listed for enrolled users in the app.

For production, deploy LiveKit with its SFU/TURN configuration, HTTPS/WSS,
firewall/media ports, monitoring, and capacity appropriate to the institution.
This workspace has no provider credentials, so multi-network, multi-device,
load, and recovery testing against a real LiveKit deployment has not been run.
Recording and server-generated attendance reports are not enabled. The
whiteboard, published lecture-note metadata, and personal notebooks still use
browser storage and are not synchronized across devices by this integration.

Create a production build with `npm run build`.

## Prototype scope

This is a frontend MVP using sample institution, teacher, and student data.
Admission applications, student records, course catalogs, enrollments, and
timetables, class subjects, fee structures, and student fee approvals are saved
in browser storage and remain available after a reload on the same browser.
They are not synchronized to a server or across devices. Fee payments are
recorded manually by the administrator; payment processing is not connected.
Examination forms, submissions, holidays, timetables, and hall-ticket data are
also browser-local. Online examination-fee checkout, provider verification,
email/push notifications, and cross-device examination records require a
server-side integration and are not enabled; hall-ticket issuance remains
blocked until payment is securely confirmed.
Teacher profiles and class assignments are also held in memory and are not
server-synced; a production deployment needs a backend with role-based
authorization for these records. The AI insights
are illustrative, and payment processing and the Java/MySQL backend are not
connected in this prototype. Supabase authentication and class-session APIs are
used only when their environment settings are provided.
Student notebooks are initialized from the sample subject list and save locally
in the browser, so they remain usable offline on that device. Cross-device
notebook synchronization, server-side student/course assignments, OCR search,
page rename/delete, and cloud backups are not implemented in this frontend.
The digital library uses original sample reading content rather than official
textbooks. Teacher uploads retain only file metadata in browser storage; the
file itself is not uploaded or delivered. Production authentication, licensing
checks and PDF/e-book rendering require additional backend services. The
assignment API uses Supabase when configured; without it, the assignment page
uses browser-local demo data.
Without provider settings, classroom links, board pages, and shared-note
metadata use browser storage. Image upload is supported; email/push
notifications, recording, and cross-device whiteboard/notebook sync are not
implemented. PDF export is supported, but importing PDFs, infinite-canvas
manipulation, and object-level selection/resizing are not included yet.
=======
# rakinisoftech20273
>>>>>>> 67ac697d02839870283132b5e702c9eecfbed596
