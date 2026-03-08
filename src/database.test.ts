import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDatabase, isDuplicate, recordApplication } from "./database.js";
import { filterDuplicates } from "./filter.js";
import type { JobListing } from "./types.js";

function createTestDb(): Database.Database {
  const config = { databasePath: ":memory:" } as any;
  return initDatabase(config);
}

function makeJob(overrides: Partial<JobListing> = {}): JobListing {
  return {
    jobId: "job-123",
    platform: "greenhouse",
    company: "Anthropic",
    title: "Senior Frontend Engineer",
    location: "San Francisco, CA",
    url: "https://boards.greenhouse.io/anthropic/jobs/123",
    ...overrides,
  };
}

describe("isDuplicate", () => {
  let db: Database.Database;

  beforeEach(() => {
    db = createTestDb();
  });

  it("returns false for a job not in the database", () => {
    expect(isDuplicate(db, "job-999", "greenhouse")).toBe(false);
  });

  it("returns true after recording an application", () => {
    const job = makeJob();
    recordApplication(db, job, "frontend_resume.pdf");
    expect(isDuplicate(db, job.jobId, job.platform)).toBe(true);
  });

  it("returns false for same jobId on different platform", () => {
    const job = makeJob({ platform: "greenhouse" });
    recordApplication(db, job, "frontend_resume.pdf");
    expect(isDuplicate(db, job.jobId, "lever")).toBe(false);
  });
});

describe("recordApplication", () => {
  let db: Database.Database;

  beforeEach(() => {
    db = createTestDb();
  });

  it("inserts a row into applied_jobs", () => {
    const job = makeJob();
    recordApplication(db, job, "fullstack_resume.pdf");

    const row = db
      .prepare("SELECT * FROM applied_jobs WHERE job_id = ?")
      .get(job.jobId) as any;

    expect(row).toBeDefined();
    expect(row.job_id).toBe("job-123");
    expect(row.platform).toBe("greenhouse");
    expect(row.company).toBe("Anthropic");
    expect(row.role).toBe("Senior Frontend Engineer");
    expect(row.resume_used).toBe("fullstack_resume.pdf");
  });
});

describe("filterDuplicates", () => {
  let db: Database.Database;

  beforeEach(() => {
    db = createTestDb();
  });

  it("returns all jobs when none are duplicates", () => {
    const jobs = [makeJob({ jobId: "a" }), makeJob({ jobId: "b" })];
    expect(filterDuplicates(db, jobs)).toHaveLength(2);
  });

  it("removes jobs that have already been applied to", () => {
    const applied = makeJob({ jobId: "a" });
    recordApplication(db, applied, "resume.pdf");

    const jobs = [makeJob({ jobId: "a" }), makeJob({ jobId: "b" })];
    const result = filterDuplicates(db, jobs);

    expect(result).toHaveLength(1);
    expect(result[0].jobId).toBe("b");
  });

  it("returns empty array when all are duplicates", () => {
    recordApplication(db, makeJob({ jobId: "a" }), "resume.pdf");
    recordApplication(db, makeJob({ jobId: "b" }), "resume.pdf");

    const jobs = [makeJob({ jobId: "a" }), makeJob({ jobId: "b" })];
    expect(filterDuplicates(db, jobs)).toHaveLength(0);
  });
});
