import type { JobListing } from "./types.js";

interface GreenhouseJob {
  id: number;
  title: string;
  location: { name: string };
  absolute_url: string;
}

interface GreenhouseApiResponse {
  jobs: GreenhouseJob[];
  meta: { total: number };
}

/**
 * Extract company slug from a Greenhouse board URL.
 * Supports: https://boards.greenhouse.io/anthropic
 *           https://boards.greenhouse.io/anthropic/
 */
function extractCompanySlug(boardUrl: string): string {
  const url = new URL(boardUrl);
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length === 0) {
    throw new Error(`Invalid Greenhouse board URL: ${boardUrl}`);
  }
  return segments[0];
}

/**
 * Scrape jobs from a single Greenhouse board using the public JSON API.
 * Handles pagination via page parameter.
 */
async function scrapeBoard(
  boardUrl: string,
): Promise<JobListing[]> {
  const company = extractCompanySlug(boardUrl);
  const listings: JobListing[] = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${company}/jobs?per_page=${perPage}&page=${page}`;

    let data: GreenhouseApiResponse;
    try {
      const response = await fetch(apiUrl);
      if (!response.ok) {
        console.warn(
          `Greenhouse API error for ${company} (page ${page}): ${response.status}`,
        );
        break;
      }
      data = (await response.json()) as GreenhouseApiResponse;
    } catch (error) {
      console.warn(
        `Network error scraping ${company} (page ${page}): ${error}`,
      );
      break;
    }

    for (const job of data.jobs) {
      listings.push({
        jobId: String(job.id),
        platform: "greenhouse",
        company,
        title: job.title,
        location: job.location.name,
        url: job.absolute_url,
      });
    }

    if (data.jobs.length < perPage) {
      break;
    }
    page++;
  }

  return listings;
}

/**
 * Scrape job listings from multiple Greenhouse board URLs.
 * Returns all listings combined. Handles errors per-board gracefully.
 */
export async function scrapeGreenhouse(
  boardUrls: string[],
): Promise<JobListing[]> {
  const allListings: JobListing[] = [];

  for (const boardUrl of boardUrls) {
    try {
      const listings = await scrapeBoard(boardUrl);
      allListings.push(...listings);
    } catch (error) {
      console.warn(`Failed to scrape board ${boardUrl}: ${error}`);
    }
  }

  return allListings;
}
