# Module Dependencies

## Every module must wait for M01 → M02 → M03 to be done first. These are sequential and cannot be parallelized.

---

## After M03 is done — who can start immediately?

These 5 modules have **NO dependencies on each other**. And can be assigned to different engineers:

| # | Module | Why it's independent |
|---|--------|---------------------|
| **004** | Employee API | Only needs RBAC (M03) |
| **005** | Departments & Positions | Only needs RBAC (M03) |
| **008** | Holiday API | Only needs RBAC (M03) |
| **014** | Settings & Branding | Only needs RBAC (M03) |
| **018** | Next.js Setup | Only needs Project Setup (M01) — can start even earlier |

---

## What does each remaining module wait for?

| # | Module | Waits for |
|---|--------|-----------|
| 006 | Attendance & Work Plans | M04 (Employee) |
| 007 | Leave & Requests | M04 (Employee) + M06 (Attendance) |
| 009 | Recruitment | M05 (Departments) |
| 010 | Asset API | M04 (Employee) |
| 011 | Document API | M04 (Employee) |
| 012 | Medical Insurance | M04 (Employee) |
| 013 | Notification API | M04 (Employee) |
| 015 | Analytics API | M04 + M06 + M07 |
| 016 | QR Attendance | M06 (Attendance) |
| 017 | Jira Integration | M14 (Settings) |
| 019 | Dashboard Shell | M18 (Next.js Setup) |
| 020 | Employee Pages | M19 (Shell) + M04 |
| 021 | Attendance Pages | M19 (Shell) + M06 |
| 022 | Leave Pages | M19 (Shell) + M07 |
| 023 | Recruitment Pages | M19 (Shell) + M09 |
| 024 | Asset & Doc Pages | M19 (Shell) + M10 + M11 |
| 025 | Medical Pages | M19 (Shell) + M12 |
| 026 | Holiday & Notif Pages | M19 (Shell) + M08 + M13 |
| 027 | Settings & Analytics Pages | M19 (Shell) + M14 + M15 |
| 028 | Portal Shell | M18 (Next.js Setup) |
| 029 | Portal Home | M28 (Portal Shell) + M06 |
| 030 | Portal Requests | M28 (Portal Shell) + M07 |
| 031 | Portal Profile | M28 (Portal Shell) + M04 + M10 + M11 |
| 032 | Testing | All API modules (004-017) |
