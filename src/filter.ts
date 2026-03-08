import type Database from "better-sqlite3";
import { isDuplicate } from "./database.js";
import { JobListing } from "./types.js";

const TARGET_COMPANIES = ["anthropic", "openai", "databricks", "netflix"];

/**
 * Normalize a job title for matching:
 * - lowercase
 * - "sr." / "sr " → "senior"
 * - "full-stack" → "full stack"
 */
function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\bsr\.?\s/g, "senior ")
    .replace(/full-stack/g, "full stack");
}

function isSenior(normalizedTitle: string): boolean {
  return normalizedTitle.includes("senior") || normalizedTitle.includes("lead") || normalizedTitle.includes("staff") || normalizedTitle.includes("principal");
}

function isTargetRole(normalizedTitle: string): boolean {
  return (
    normalizedTitle.includes("full stack") ||
    normalizedTitle.includes("fullstack") ||
    normalizedTitle.includes("frontend") ||
    normalizedTitle.includes("front end") ||
    normalizedTitle.includes("front-end")
  );
}

function isTargetCompany(company: string): boolean {
  return TARGET_COMPANIES.includes(company.toLowerCase());
}

/**
 * Filter jobs by role title and company matching.
 *
 * Rules:
 * - Senior Full Stack / Frontend Engineer → pass at any company
 * - Non-senior Full Stack / Frontend Engineer → pass only at target companies
 * - All other titles → reject
 */
export function filterByRole(jobs: JobListing[]): JobListing[] {
  return jobs.filter((job) => {
    const normalized = normalizeTitle(job.title);

    if (!isTargetRole(normalized)) {
      return false;
    }

    if (isSenior(normalized)) {
      return true;
    }

    return isTargetCompany(job.company);
  });
}

const ACCEPTED_LOCATIONS = ["san francisco", "sf", "remote", "hybrid"];

/**
 * Filter jobs by location.
 * Passes: San Francisco, SF, Remote, Hybrid (case-insensitive, partial match).
 * Rejects everything else.
 */
export function filterByLocation(jobs: JobListing[]): JobListing[] {
  return jobs.filter((job) => {
    const loc = job.location.toLowerCase();
    return ACCEPTED_LOCATIONS.some((accepted) => loc.includes(accepted));
  });
}

const SALARY_THRESHOLD = 350_000;

/**
 * Parse a salary string and return the numeric value.
 * Handles: $350,000 | $350K | $350k/yr | 350K-400K (uses upper bound for ranges).
 * Returns null if no salary can be parsed.
 */
export function parseSalary(salary: string): number | null {
  // Remove $ signs and whitespace
  const cleaned = salary.replace(/[$\s]/g, "");

  // Check for range format (e.g., 350K-400K, 350,000-400,000)
  const rangeMatch = cleaned.match(/(\d[\d,]*\.?\d*)\s*[kK]?\s*[-–]\s*(\d[\d,]*\.?\d*)\s*[kK]?/);
  if (rangeMatch) {
    const upper = rangeMatch[2].replace(/,/g, "");
    const upperNum = parseFloat(upper);
    // If the match included K after the upper bound, or the number is small enough to imply K
    const hasK = /\d\s*[kK]/.test(cleaned.split(/[-–]/)[1]);
    return hasK || upperNum < 10_000 ? upperNum * 1000 : upperNum;
  }

  // Single value (e.g., $350,000 or $350K or $350k/yr)
  const singleMatch = cleaned.match(/(\d[\d,]*\.?\d*)\s*([kK])?\s*(\/\w+)?/);
  if (singleMatch) {
    const num = parseFloat(singleMatch[1].replace(/,/g, ""));
    const hasKSuffix = singleMatch[2] !== undefined;
    return hasKSuffix || num < 10_000 ? num * 1000 : num;
  }

  return null;
}

/**
 * Filter jobs by salary.
 * Rejects jobs with salary below $350,000.
 * Passes jobs with no salary listed (best-effort).
 */
export function filterBySalary(jobs: JobListing[]): JobListing[] {
  return jobs.filter((job) => {
    if (!job.salary) {
      return true;
    }

    const parsed = parseSalary(job.salary);
    if (parsed === null) {
      return true; // Can't parse → pass (best-effort)
    }

    return parsed >= SALARY_THRESHOLD;
  });
}

/**
 * Filter out jobs that have already been applied to.
 */
export function filterDuplicates(
  db: Database.Database,
  jobs: JobListing[]
): JobListing[] {
  return jobs.filter((job) => !isDuplicate(db, job.jobId, job.platform));
}
