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
