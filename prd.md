# AI-Powered Job Application Agent

### Product Requirements Document

|                  |                      |
| ---------------- | -------------------- |
| **Author**       | Darshan Raju         |
| **Version**      | v1.0 — Initial Draft |
| **Status**       | Planning             |
| **Last Updated** | March 2026           |

---

## 1. Overview

An AI-powered job application agent that automatically discovers, filters, tailors, and submits engineering job applications on behalf of Darshan Raju — notifying him via Telegram each time an application is submitted. The system runs on a cloud schedule, uses Claude API to tailor resumes per job description, and tracks every applied JobID to ensure no duplicate applications are ever submitted.

---

## 2. Goals & Non-Goals

### Goals

- Automatically search multiple job boards on a recurring 6-hour schedule
- Filter jobs against defined criteria (role, company, location, salary)
- Tailor the correct base resume to each job description using Claude API
- Fill and submit application forms using headless browser automation
- Deduplicate applications — never apply to the same JobID twice
- Notify Darshan via Telegram immediately after every successful submission

### Non-Goals

- Writing cover letters (out of scope for v1)
- Following up on applications after submission
- Handling multi-stage applications that require assessments or video interviews
- Applying to roles outside the defined criteria

---

## 3. Job Criteria

### 3.1 Target Roles

| Role Type                        | Rule                                                  |
| -------------------------------- | ----------------------------------------------------- |
| Senior Full Stack Engineer       | Apply to all matching postings                        |
| Senior Frontend Engineer         | Apply to all matching postings                        |
| Full Stack Engineer (non-senior) | **Only** at Anthropic, OpenAI, Databricks, or Netflix |
| Frontend Engineer (non-senior)   | **Only** at Anthropic, OpenAI, Databricks, or Netflix |

### 3.2 Filters

| Filter                  | Value                                                      |
| ----------------------- | ---------------------------------------------------------- |
| **Location**            | San Francisco, CA — remote, hybrid, or onsite all accepted |
| **Minimum Salary (TC)** | $350,000 USD total compensation                            |
| **Excluded Industries** | None specified                                             |

---

## 4. Job Sources

The agent will scrape and apply across the following platforms:

- **LinkedIn** — via LinkedIn Easy Apply where available
- **Indeed** — via Indeed's Quick Apply flow
- **Glassdoor** — job listings with apply redirect handling
- **Greenhouse / Lever** — direct company portal applications

---

## 5. Resume Strategy

Two base resumes are maintained as source-of-truth:

| Resume                              | Used For               |
| ----------------------------------- | ---------------------- |
| `Darshan_Raju_Senior_Frontend.pdf`  | Frontend-focused roles |
| `Darshan_Raju_Senior_Fullstack.pdf` | Full stack roles       |

**Tailoring rules:**

- Claude API reads the job description and selects the appropriate base resume
- Only bullet points under each role are rewritten to mirror JD keywords and priorities
- Contact info, structure, company names, dates, and education are **never modified**
- The tailored resume is generated as a new PDF using `pdf-lib` before each application

---

## 6. System Architecture

```
Scheduler (every 6 hours)
        │
        ▼
Job Scraper Layer
        ├── LinkedIn scraper
        ├── Indeed scraper
        ├── Glassdoor scraper
        └── Greenhouse/Lever scraper
        │
        ▼
Filter Engine
        ├── Role title match (Senior FE / Senior FS / target companies)
        ├── Location filter (SF / remote)
        ├── Salary filter (≥$350K TC where listed)
        └── Dedup check (SQLite — never apply to same JobID twice)
        │
        ▼
Resume Tailor (Claude API)
        ├── Reads job description
        ├── Selects correct base resume (FE or FS)
        └── Rewrites bullet points to match JD keywords & priorities
        │
        ▼
Application Submitter (Playwright)
        ├── Fills out application form fields
        ├── Uploads tailored PDF resume
        └── Submits form
        │
        ▼
Telegram Notification
        └── "✅ Applied to [Role] at [Company] — [link]"
```

---

## 7. Tech Stack

| Layer               | Technology                              | Rationale                                  |
| ------------------- | --------------------------------------- | ------------------------------------------ |
| Runtime             | Node.js (TypeScript)                    | Type safety across the full pipeline       |
| Hosting             | Railway                                 | Simple cron-based cloud deployment         |
| Browser Automation  | Playwright (headless)                   | Form filling across all job board UIs      |
| Deduplication Store | SQLite (`better-sqlite3`)               | Persistent — survives redeploys            |
| Resume Tailoring    | Claude API (`claude-sonnet-4-20250514`) | Rewrites bullet points per JD              |
| PDF Generation      | `pdf-lib`                               | Outputs tailored resume in existing format |
| Notifications       | Telegram Bot API                        | Instant message on every submission        |
| Scheduler           | Railway Cron                            | Runs pipeline every 6 hours                |

---

## 8. Data Model

### `applied_jobs` table (SQLite)

| Column        | Type        | Description                                              |
| ------------- | ----------- | -------------------------------------------------------- |
| `id`          | INTEGER PK  | Auto-increment                                           |
| `job_id`      | TEXT UNIQUE | Platform-native job ID                                   |
| `platform`    | TEXT        | `linkedin`, `indeed`, `glassdoor`, `greenhouse`, `lever` |
| `company`     | TEXT        | Company name                                             |
| `role`        | TEXT        | Job title                                                |
| `job_url`     | TEXT        | Direct link to posting                                   |
| `resume_used` | TEXT        | `frontend` or `fullstack`                                |
| `applied_at`  | DATETIME    | Timestamp of submission                                  |

---

## 9. Build Plan

| #   | Step                      | Description                                             |
| --- | ------------------------- | ------------------------------------------------------- |
| 1   | **Project Scaffold**      | TS monorepo, env config, SQLite schema                  |
| 2   | **Telegram Bot**          | Set up bot, configure webhook, test message delivery    |
| 3   | **Job Scrapers**          | LinkedIn → Indeed → Glassdoor → Greenhouse/Lever        |
| 4   | **Filter Engine**         | Title matching, company whitelist, salary filter, dedup |
| 5   | **Resume Tailor**         | Claude API prompt: JD + base resume → tailored text     |
| 6   | **PDF Generator**         | pdf-lib writes tailored resume to clean PDF             |
| 7   | **Playwright Applicator** | Per-platform form filler for each job board             |
| 8   | **Orchestrator**          | Ties all steps into one pipeline with error handling    |
| 9   | **Railway Deploy**        | Dockerfile, env vars, cron schedule                     |
| 10  | **End-to-End Test**       | `--dry-run` flag: validates without real submissions    |

---

## 10. Notification Format

Each Telegram message on successful application:

```
✅ Applied: Senior Frontend Engineer @ Anthropic
📍 San Francisco, CA (Hybrid)
💰 $380K TC
🔗 https://boards.greenhouse.io/anthropic/jobs/...
⏱ Applied at 09:42 AM — March 8, 2026
```

---

## 11. Key Design Decisions

- **Two base resumes** act as source-of-truth; Claude only modifies bullet points, never structure or contact info
- **Dry-run mode** (`--dry-run`) allows full pipeline validation without submitting real applications
- **Per-platform apply modules** are isolated — LinkedIn Easy Apply, Indeed, and Greenhouse all have different form flows and need independent handlers
- **SQLite over a remote DB** keeps the stack simple and removes an external dependency; the `applied_jobs` table is committed to a mounted Railway volume so it persists across deploys
- **Salary filtering is best-effort** — many postings don't list TC; the agent applies unless the listed salary is explicitly below threshold

---

## 12. Environment Variables

```
ANTHROPIC_API_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
DATABASE_PATH=/data/jobs.db
RESUME_FRONTEND_PATH=/resumes/Darshan_Raju_Senior_Frontend.pdf
RESUME_FULLSTACK_PATH=/resumes/Darshan_Raju_Senior_Fullstack.pdf
LINKEDIN_EMAIL=
LINKEDIN_PASSWORD=
INDEED_EMAIL=
INDEED_PASSWORD=
DRY_RUN=false
```

---

## 13. Out of Scope (v1)

- Cover letter generation
- Application status tracking / follow-ups
- Roles outside defined criteria
- Multi-step applications requiring assessments or video interviews
- Salary negotiation automation
