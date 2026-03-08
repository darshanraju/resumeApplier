import type { JobListing } from "./types.js";

interface LeverJob {
  id: string;
  text: string;
  categories: {
    location: string;
    team: string;
    commitment: string;
  };
  hostedUrl: string;
}

/**
 * Extract company slug from a Lever board URL.
 * Supports: https://jobs.lever.co/openai
 *           https://jobs.lever.co/openai/
 */
function extractCompanySlug(boardUrl: string): string {
  const url = new URL(boardUrl);
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length === 0) {
    throw new Error(`Invalid Lever board URL: ${boardUrl}`);
  }
  return segments[0];
}

/**
 * Scrape jobs from a single Lever board using the public JSON API.
 */
async function scrapeBoard(boardUrl: string): Promise<JobListing[]> {
  const company = extractCompanySlug(boardUrl);
  const apiUrl = `https://api.lever.co/v0/postings/${company}?mode=json`;

  let jobs: LeverJob[];
  try {
    const response = await fetch(apiUrl);
    if (!response.ok) {
      console.warn(
        `Lever API error for ${company}: ${response.status}`,
      );
      return [];
    }
    jobs = (await response.json()) as LeverJob[];
  } catch (error) {
    console.warn(`Network error scraping Lever board ${company}: ${error}`);
    return [];
  }

  return jobs.map((job) => ({
    jobId: job.id,
    platform: "lever" as const,
    company,
    title: job.text,
    location: job.categories.location,
    url: job.hostedUrl,
  }));
}

/**
 * Scrape job listings from multiple Lever board URLs.
 * Returns all listings combined. Handles errors per-board gracefully.
 */
export async function scrapeLever(
  boardUrls: string[],
): Promise<JobListing[]> {
  const allListings: JobListing[] = [];

  for (const boardUrl of boardUrls) {
    try {
      const listings = await scrapeBoard(boardUrl);
      allListings.push(...listings);
    } catch (error) {
      console.warn(`Failed to scrape Lever board ${boardUrl}: ${error}`);
    }
  }

  return allListings;
}
