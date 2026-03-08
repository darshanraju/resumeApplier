import Database from "better-sqlite3";
import type { Config } from "./config.js";

export interface AppliedJob {
  id: number;
  job_id: string;
  platform: string;
  company: string;
  role: string;
  job_url: string;
  resume_used: string;
  applied_at: string;
}

export function initDatabase(config: Config): Database.Database {
  const db = new Database(config.databasePath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS applied_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      company TEXT NOT NULL,
      role TEXT NOT NULL,
      job_url TEXT NOT NULL,
      resume_used TEXT NOT NULL,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(job_id, platform)
    )
  `);

  return db;
}

/**
 * Check if a job has already been applied to.
 */
export function isDuplicate(
  db: Database.Database,
  jobId: string,
  platform: string
): boolean {
  const row = db
    .prepare("SELECT 1 FROM applied_jobs WHERE job_id = ? AND platform = ?")
    .get(jobId, platform);
  return row !== undefined;
}

/**
 * Record a successful application in the database.
 */
export function recordApplication(
  db: Database.Database,
  job: { jobId: string; platform: string; company: string; title: string; url: string },
  resumeUsed: string
): void {
  db.prepare(
    `INSERT INTO applied_jobs (job_id, platform, company, role, job_url, resume_used)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(job.jobId, job.platform, job.company, job.title, job.url, resumeUsed);
}
