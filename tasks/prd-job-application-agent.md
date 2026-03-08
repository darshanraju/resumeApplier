# PRD: AI-Powered Job Application Agent (MVP — Greenhouse/Lever)

## Introduction

An AI-powered job application agent that automatically discovers, filters, tailors, and submits engineering job applications on behalf of Darshan Raju via Greenhouse and Lever job portals. The agent uses Claude API to tailor resumes per job description, sends each tailored application to Telegram for approval before submitting, and tracks every applied JobID to prevent duplicates. The system runs on a 6-hour schedule via Railway.

## Goals

- Scrape Greenhouse and Lever job boards for matching engineering roles
- Filter jobs against defined criteria (role title, target companies, location, salary)
- Automatically select the correct base resume (Frontend vs Full Stack) and tailor bullet points using Claude API
- Send tailored resume + job details to Telegram for manual approval before submitting
- Submit approved applications via Playwright headless browser automation
- Deduplicate — never apply to the same JobID twice
- Notify via Telegram after every successful submission

## User Stories

### US-001: Project scaffold and environment configuration
**Description:** As a developer, I need a TypeScript project with environment configuration and SQLite schema so all subsequent features have a foundation to build on.

**Acceptance Criteria:**
- [ ] TypeScript project initialized with `tsconfig.json`, `package.json`, and build script
- [ ] Environment variables loaded from `.env` file using `dotenv` (ANTHROPIC_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, DATABASE_PATH, RESUME_FRONTEND_PATH, RESUME_FULLSTACK_PATH, DRY_RUN)
- [ ] SQLite database created via `better-sqlite3` with `applied_jobs` table: `id` (INTEGER PK), `job_id` (TEXT UNIQUE), `platform` (TEXT), `company` (TEXT), `role` (TEXT), `job_url` (TEXT), `resume_used` (TEXT), `applied_at` (DATETIME)
- [ ] Database initialization runs on startup and is idempotent (CREATE TABLE IF NOT EXISTS)
- [ ] Typecheck passes

### US-002: Telegram bot setup and message delivery
**Description:** As a user, I want to receive Telegram notifications so I know when applications are submitted and can approve pending ones.

**Acceptance Criteria:**
- [ ] Telegram bot sends messages using Bot API via `node-telegram-bot-api` or raw HTTP
- [ ] `sendNotification(message: string)` function sends a message to the configured TELEGRAM_CHAT_ID
- [ ] Bot can send formatted messages with job title, company, location, salary, and job URL
- [ ] Unit test confirms message formatting produces expected output
- [ ] Typecheck passes

### US-003: Greenhouse job scraper
**Description:** As a developer, I need to scrape Greenhouse job boards to discover open engineering positions.

**Acceptance Criteria:**
- [ ] Scraper accepts a list of company Greenhouse board URLs (e.g., `https://boards.greenhouse.io/anthropic`)
- [ ] Extracts job listings with: job ID, title, location, URL
- [ ] Returns structured array of `JobListing` objects: `{ jobId, platform: 'greenhouse', company, title, location, url }`
- [ ] Handles pagination if the board has multiple pages
- [ ] Gracefully handles network errors and returns partial results with logged warnings
- [ ] Typecheck passes

### US-004: Lever job scraper
**Description:** As a developer, I need to scrape Lever job boards to discover open engineering positions.

**Acceptance Criteria:**
- [ ] Scraper accepts a list of company Lever board URLs (e.g., `https://jobs.lever.co/openai`)
- [ ] Extracts job listings with: job ID, title, location, URL
- [ ] Returns structured array of `JobListing` objects with `platform: 'lever'`
- [ ] Handles Lever's JSON API endpoint (`/jobs?mode=json`) for structured data
- [ ] Gracefully handles network errors and returns partial results with logged warnings
- [ ] Typecheck passes

### US-005: Filter engine — role title and company matching
**Description:** As a user, I want jobs filtered by role title and company so only relevant positions reach the application stage.

**Acceptance Criteria:**
- [ ] Accepts array of `JobListing` objects, returns filtered array
- [ ] Passes "Senior Full Stack Engineer" and "Senior Frontend Engineer" titles at any company
- [ ] Passes non-senior "Full Stack Engineer" and "Frontend Engineer" titles ONLY at Anthropic, OpenAI, Databricks, or Netflix
- [ ] Rejects all other role titles (e.g., "Backend Engineer", "DevOps", "Engineering Manager")
- [ ] Title matching is case-insensitive and handles variations (e.g., "Sr." = "Senior", "Full-Stack" = "Full Stack")
- [ ] Unit tests cover: senior title at random company (pass), non-senior at target company (pass), non-senior at non-target company (reject), unrelated title (reject)
- [ ] Typecheck passes

### US-006: Filter engine — location and salary filtering
**Description:** As a user, I want jobs filtered by location and salary so I only see SF-based or remote roles above my compensation threshold.

**Acceptance Criteria:**
- [ ] Location filter passes: "San Francisco", "SF", "Remote", "Hybrid" (case-insensitive, partial match)
- [ ] Location filter rejects: "New York", "London", "Austin" (not SF and not remote)
- [ ] Salary filter: if salary/TC is listed and below $350,000, reject the job
- [ ] Salary filter: if salary is not listed, pass the job (best-effort — do not reject unknowns)
- [ ] Salary parsing handles formats: "$350,000", "$350K", "$350k/yr", range "350K-400K" (use upper bound)
- [ ] Unit tests cover each scenario
- [ ] Typecheck passes

### US-007: Filter engine — deduplication check
**Description:** As a developer, I need to ensure the agent never applies to the same job twice by checking the SQLite database.

**Acceptance Criteria:**
- [ ] `isDuplicate(jobId: string, platform: string): boolean` checks `applied_jobs` table
- [ ] Returns `true` if a row exists with matching `job_id` and `platform`
- [ ] `recordApplication(job: JobListing, resumeUsed: string): void` inserts a row after successful application
- [ ] Filter engine calls `isDuplicate` and removes duplicates from the candidate list
- [ ] Unit test: insert a job, confirm `isDuplicate` returns true for it and false for a new ID
- [ ] Typecheck passes

### US-008: Resume tailor via Claude API
**Description:** As a user, I want my resume bullet points rewritten to match each job description so my application is tailored without changing my actual work history.

**Acceptance Criteria:**
- [ ] Reads both base resume PDFs and extracts text content
- [ ] Selects Frontend resume for Frontend roles, Full Stack resume for Full Stack roles
- [ ] Sends job description + selected base resume text to Claude API (`claude-sonnet-4-20250514`)
- [ ] Prompt instructs Claude to: rewrite ONLY bullet points under each role to mirror JD keywords and priorities; never modify contact info, company names, dates, education, or overall structure
- [ ] Returns tailored resume text as structured data (JSON with sections)
- [ ] Typecheck passes

### US-009: PDF generation from tailored resume
**Description:** As a developer, I need to generate a PDF from the tailored resume text so it can be uploaded to application forms.

**Acceptance Criteria:**
- [ ] Uses `pdf-lib` to generate a formatted PDF from tailored resume data
- [ ] Output PDF maintains professional formatting: consistent fonts, spacing, section headers
- [ ] Contact info, company names, dates, and education render exactly as in the base resume
- [ ] Only bullet points reflect the tailored content
- [ ] Generated PDF saved to a temp directory with filename `Darshan_Raju_[Company]_[Role].pdf`
- [ ] Typecheck passes

### US-010: Telegram approval gate
**Description:** As a user, I want to review each tailored application via Telegram and approve or reject it before the agent submits, so I maintain control over what gets sent.

**Acceptance Criteria:**
- [ ] Bot sends approval request with: job title, company, location, salary (if known), job URL, and the tailored resume as a PDF attachment
- [ ] Message includes inline keyboard buttons: "Approve" and "Reject"
- [ ] Bot listens for callback query responses on those buttons
- [ ] On "Approve": returns approval signal to the pipeline so submission proceeds
- [ ] On "Reject": logs rejection, skips submission, does NOT record in `applied_jobs`
- [ ] Timeout after 2 hours: auto-skip and log "timed out"
- [ ] Typecheck passes

### US-011: Greenhouse application submitter via Playwright
**Description:** As a developer, I need to automate filling and submitting Greenhouse application forms so approved applications get submitted without manual effort.

**Acceptance Criteria:**
- [ ] Navigates to Greenhouse job application URL
- [ ] Fills standard fields: first name, last name, email, phone, LinkedIn URL
- [ ] Uploads the tailored PDF resume to the resume upload field
- [ ] Handles common additional fields: "How did you hear about us?" (fills "Job Board")
- [ ] Submits the form
- [ ] Detects submission success (confirmation page or message)
- [ ] If `DRY_RUN=true`, fills form but does NOT click submit — logs "dry run, skipping submit"
- [ ] Typecheck passes

### US-012: Lever application submitter via Playwright
**Description:** As a developer, I need to automate filling and submitting Lever application forms.

**Acceptance Criteria:**
- [ ] Navigates to Lever job application URL
- [ ] Fills standard fields: full name, email, phone, LinkedIn URL, current company
- [ ] Uploads the tailored PDF resume
- [ ] Handles Lever's specific form structure (different from Greenhouse)
- [ ] Submits the form and detects success
- [ ] If `DRY_RUN=true`, fills form but does NOT click submit
- [ ] Typecheck passes

### US-013: Pipeline orchestrator
**Description:** As a developer, I need a main orchestrator that ties scraping, filtering, tailoring, approval, and submission into one automated pipeline.

**Acceptance Criteria:**
- [ ] Runs the full pipeline in sequence: scrape → filter → for each job: tailor resume → generate PDF → send for approval → on approve: submit → record in DB → notify
- [ ] Handles errors per-job without crashing the entire run (try/catch per job, log and continue)
- [ ] Logs summary at end: "Run complete. Applied: 3, Rejected: 1, Skipped (duplicate): 5, Errors: 0"
- [ ] Respects `DRY_RUN` flag end-to-end
- [ ] Typecheck passes

### US-014: Railway deployment with cron schedule
**Description:** As a user, I want the agent deployed to Railway running every 6 hours so applications are submitted automatically.

**Acceptance Criteria:**
- [ ] Dockerfile builds and runs the TypeScript project
- [ ] Railway cron configured to run every 6 hours
- [ ] Environment variables configured in Railway dashboard (not committed to repo)
- [ ] SQLite database stored on a Railway volume mount at `/data/jobs.db` so it persists across deploys
- [ ] Logs are visible in Railway dashboard
- [ ] Typecheck passes

### US-015: Dry-run end-to-end validation
**Description:** As a developer, I need a dry-run mode that validates the entire pipeline without submitting real applications, so I can test safely.

**Acceptance Criteria:**
- [ ] `DRY_RUN=true` environment variable activates dry-run mode
- [ ] Scraping and filtering run normally
- [ ] Resume tailoring runs normally and generates PDFs
- [ ] Telegram approval gate runs normally
- [ ] Playwright fills forms but does NOT click submit
- [ ] Application is NOT recorded in `applied_jobs` table during dry run
- [ ] Telegram notification says "DRY RUN" prefix: "🧪 DRY RUN: Applied to [Role] at [Company]"
- [ ] Typecheck passes

## Functional Requirements

- FR-1: The system must scrape Greenhouse and Lever job boards given a configurable list of company board URLs
- FR-2: The system must filter jobs by role title using the rules in Section 3.1 of the source PRD (senior titles at any company, non-senior only at Anthropic/OpenAI/Databricks/Netflix)
- FR-3: The system must filter jobs by location (San Francisco or remote/hybrid only)
- FR-4: The system must reject jobs with explicitly listed salary/TC below $350,000; jobs without listed salary pass through
- FR-5: The system must check SQLite `applied_jobs` table before each application and skip duplicates
- FR-6: The system must use Claude API to select the correct base resume (FE vs FS) and rewrite only bullet points to match the job description
- FR-7: The system must generate a PDF of the tailored resume using `pdf-lib`
- FR-8: The system must send the tailored resume + job details to Telegram with Approve/Reject buttons and wait for response (2-hour timeout)
- FR-9: The system must fill and submit Greenhouse application forms via Playwright on approval
- FR-10: The system must fill and submit Lever application forms via Playwright on approval
- FR-11: The system must record each successful application in the `applied_jobs` SQLite table
- FR-12: The system must send a Telegram notification after each successful submission
- FR-13: The system must support a `DRY_RUN` mode that runs the full pipeline without submitting forms or recording applications
- FR-14: The system must run on a 6-hour cron schedule via Railway

## Non-Goals (Out of Scope)

- LinkedIn and Indeed scrapers (future platforms)
- Glassdoor scraper
- Cover letter generation
- Application status tracking or follow-ups
- Multi-step applications requiring assessments or video interviews
- Salary negotiation
- Roles outside defined criteria
- Automatic submission without Telegram approval

## Technical Considerations

- **Runtime:** Node.js with TypeScript
- **Hosting:** Railway with cron scheduler
- **Browser automation:** Playwright in headless mode
- **Database:** SQLite via `better-sqlite3` on Railway volume mount
- **Resume tailoring:** Claude API (`claude-sonnet-4-20250514`)
- **PDF generation:** `pdf-lib`
- **Notifications:** Telegram Bot API
- **Base resumes:** Two PDFs stored in `/resumes/` directory — `Darshan_Raju_Senior_Frontend.pdf` and `Darshan_Raju_Senior_Fullstack.pdf`
- Greenhouse and Lever have relatively structured, consistent form layouts — easier to automate than LinkedIn Easy Apply
- Telegram bot must handle both sending messages and receiving callback queries (polling or webhook mode)

## Success Metrics

- Agent successfully discovers and filters relevant Greenhouse/Lever jobs each run
- Tailored resumes accurately reflect JD keywords while preserving original structure
- Telegram approval flow works end-to-end with < 5 second latency on button press
- Zero duplicate applications (same JobID never submitted twice)
- Dry-run mode validates full pipeline without side effects

## Open Questions

- What specific Greenhouse/Lever company board URLs should be configured for the initial run?
- Should rejected applications (via Telegram) be recorded in a separate table for tracking?
- What personal details (phone, LinkedIn URL, etc.) should be pre-configured for form filling?
- Should the 2-hour approval timeout be configurable?
