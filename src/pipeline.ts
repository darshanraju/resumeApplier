import type Database from "better-sqlite3";
import type { Config } from "./config.js";
import type { JobListing } from "./types.js";
import { scrapeGreenhouse } from "./greenhouse.js";
import { scrapeLever } from "./lever.js";
import {
  filterByRole,
  filterByLocation,
  filterBySalary,
  filterDuplicates,
} from "./filter.js";
import { extractPdfText, selectResumePath, tailorResume } from "./tailor.js";
import { generateResumePdf } from "./pdf-generator.js";
import {
  sendNotification,
  sendApprovalRequest,
  waitForApproval,
} from "./telegram.js";
import type { JobInfo } from "./telegram.js";
import { submitGreenhouseApplication } from "./greenhouse-submitter.js";
import { submitLeverApplication } from "./lever-submitter.js";
import { recordApplication } from "./database.js";

interface PipelineStats {
  applied: number;
  rejected: number;
  skippedDuplicate: number;
  errors: number;
}

/**
 * Fetch the full job description from the platform's API.
 */
export async function fetchJobDescription(job: JobListing): Promise<string> {
  if (job.platform === "greenhouse") {
    const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${job.company}/jobs/${job.jobId}`;
    const response = await fetch(apiUrl);
    if (!response.ok) {
      console.warn(
        `Failed to fetch Greenhouse job description for ${job.jobId}: ${response.status}`,
      );
      return `${job.title} at ${job.company}`;
    }
    const data = (await response.json()) as { content?: string };
    // content is HTML — strip tags for plain text
    return (data.content ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() ||
      `${job.title} at ${job.company}`;
  }

  if (job.platform === "lever") {
    const apiUrl = `https://api.lever.co/v0/postings/${job.company}/${job.jobId}`;
    const response = await fetch(apiUrl);
    if (!response.ok) {
      console.warn(
        `Failed to fetch Lever job description for ${job.jobId}: ${response.status}`,
      );
      return `${job.title} at ${job.company}`;
    }
    const data = (await response.json()) as {
      descriptionPlain?: string;
      description?: string;
    };
    return data.descriptionPlain ||
      (data.description ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() ||
      `${job.title} at ${job.company}`;
  }

  return `${job.title} at ${job.company}`;
}

/**
 * Submit an application to the appropriate platform.
 */
async function submitApplication(
  config: Config,
  job: JobListing,
  resumePdfPath: string,
) {
  if (job.platform === "greenhouse") {
    return submitGreenhouseApplication(config, job, resumePdfPath);
  }
  return submitLeverApplication(config, job, resumePdfPath);
}

/**
 * Run the full job application pipeline:
 * scrape -> filter -> for each job: tailor -> PDF -> approval -> submit -> record -> notify
 */
export async function runPipeline(
  config: Config,
  db: Database.Database,
): Promise<PipelineStats> {
  const stats: PipelineStats = { applied: 0, rejected: 0, skippedDuplicate: 0, errors: 0 };
  const dryPrefix = config.dryRun ? "[DRY RUN] " : "";

  // 1. Scrape
  console.log(`${dryPrefix}Scraping job boards...`);
  const [greenhouseJobs, leverJobs] = await Promise.all([
    scrapeGreenhouse(config.greenhouseBoardUrls),
    scrapeLever(config.leverBoardUrls),
  ]);
  const allJobs = [...greenhouseJobs, ...leverJobs];
  console.log(`Found ${allJobs.length} total jobs (${greenhouseJobs.length} Greenhouse, ${leverJobs.length} Lever)`);

  // 2. Filter
  const afterRole = filterByRole(allJobs);
  console.log(`After role filter: ${afterRole.length} jobs`);
  const afterLocation = filterByLocation(afterRole);
  console.log(`After location filter: ${afterLocation.length} jobs`);
  const afterSalary = filterBySalary(afterLocation);
  console.log(`After salary filter: ${afterSalary.length} jobs`);
  const preDupCount = afterSalary.length;
  const candidates = filterDuplicates(db, afterSalary);
  stats.skippedDuplicate = preDupCount - candidates.length;
  console.log(`After dedup filter: ${candidates.length} jobs (${stats.skippedDuplicate} duplicates skipped)`);

  if (candidates.length === 0) {
    console.log(`${dryPrefix}No new matching jobs found.`);
    return stats;
  }

  // 3. Process each candidate
  for (const job of candidates) {
    try {
      console.log(`\n${dryPrefix}Processing: ${job.title} at ${job.company}`);

      // Fetch job description
      const jobDescription = await fetchJobDescription(job);

      // Select and read base resume
      const resumePath = selectResumePath(config, job.title);
      const resumeText = await extractPdfText(resumePath);

      // Tailor resume
      console.log(`  Tailoring resume...`);
      const tailoredResume = await tailorResume(
        config,
        resumeText,
        jobDescription,
        job.title,
        job.company,
      );

      // Generate PDF
      console.log(`  Generating PDF...`);
      const pdfPath = await generateResumePdf(
        tailoredResume,
        job.company,
        job.title,
      );

      // Send for approval
      console.log(`  Sending for approval via Telegram...`);
      const jobInfo: JobInfo = {
        title: job.title,
        company: job.company,
        location: job.location,
        salary: job.salary,
        url: job.url,
      };
      const messageId = await sendApprovalRequest(config, jobInfo, pdfPath);
      const approval = await waitForApproval(config, messageId);

      if (approval === "rejected") {
        console.log(`  Rejected by user. Skipping.`);
        stats.rejected++;
        continue;
      }

      if (approval === "timed_out") {
        console.log(`  Approval timed out. Skipping.`);
        stats.rejected++;
        continue;
      }

      // Submit application
      console.log(`  Submitting application...`);
      const result = await submitApplication(config, job, pdfPath);

      if (result.success) {
        // Record in DB (skip recording for dry runs)
        if (!config.dryRun) {
          recordApplication(db, job, pdfPath);
        }
        stats.applied++;
        await sendNotification(
          config,
          `${dryPrefix}Applied to *${job.title}* at *${job.company}*! ${result.message}`,
        );
        console.log(`  ${dryPrefix}Application submitted successfully.`);
      } else {
        stats.errors++;
        await sendNotification(
          config,
          `Failed to submit application for *${job.title}* at *${job.company}*: ${result.message}`,
        );
        console.log(`  Submission failed: ${result.message}`);
      }
    } catch (error) {
      stats.errors++;
      console.error(`  Error processing ${job.title} at ${job.company}: ${error}`);
      try {
        await sendNotification(
          config,
          `Error processing *${job.title}* at *${job.company}*: ${error}`,
        );
      } catch {
        // Don't let notification failure crash the pipeline
      }
    }
  }

  return stats;
}
