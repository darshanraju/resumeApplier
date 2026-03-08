import { chromium, type Browser, type Page } from "playwright";
import { Config } from "./config.js";
import { JobListing } from "./types.js";

export interface SubmissionResult {
  success: boolean;
  message: string;
  dryRun: boolean;
}

export async function submitGreenhouseApplication(
  config: Config,
  job: JobListing,
  resumePdfPath: string
): Promise<SubmissionResult> {
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    const applicationUrl = getApplicationUrl(job.url);
    await page.goto(applicationUrl, { waitUntil: "domcontentloaded" });

    await fillApplicationForm(page, config, resumePdfPath);

    if (config.dryRun) {
      console.log(`[DRY RUN] Form filled for ${job.company} - ${job.title}, skipping submit`);
      return { success: true, message: "dry run, skipping submit", dryRun: true };
    }

    await page.click('input[type="submit"], button[type="submit"]');

    const submitted = await detectSubmissionSuccess(page);
    if (submitted) {
      return { success: true, message: "Application submitted successfully", dryRun: false };
    }

    return { success: false, message: "Could not confirm submission success", dryRun: false };
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

export function getApplicationUrl(jobUrl: string): string {
  // Greenhouse job URLs: https://boards.greenhouse.io/company/jobs/12345
  // Application URL appends #app to the job page
  if (jobUrl.includes("#app")) {
    return jobUrl;
  }
  return `${jobUrl}#app`;
}

async function fillApplicationForm(
  page: Page,
  config: Config,
  resumePdfPath: string
): Promise<void> {
  // Fill standard Greenhouse form fields
  await fillField(page, "#first_name", config.applicantFirstName);
  await fillField(page, "#last_name", config.applicantLastName);
  await fillField(page, "#email", config.applicantEmail);
  await fillField(page, "#phone", config.applicantPhone);

  // LinkedIn URL field — Greenhouse uses various selectors for custom fields
  const linkedinSelectors = [
    'input[name*="linkedin" i]',
    'input[placeholder*="linkedin" i]',
    'input[aria-label*="linkedin" i]',
  ];
  for (const selector of linkedinSelectors) {
    const filled = await fillField(page, selector, config.applicantLinkedin);
    if (filled) break;
  }

  // Resume upload
  const fileInput = page.locator('input[type="file"]').first();
  if (await fileInput.count() > 0) {
    await fileInput.setInputFiles(resumePdfPath);
  }

  // "How did you hear about us?" field
  await fillHowDidYouHear(page);
}

async function fillField(
  page: Page,
  selector: string,
  value: string
): Promise<boolean> {
  try {
    const element = page.locator(selector).first();
    if ((await element.count()) > 0 && value) {
      await element.fill(value);
      return true;
    }
  } catch {
    // Field not found, skip
  }
  return false;
}

async function fillHowDidYouHear(page: Page): Promise<void> {
  // Try select dropdown first
  const selectSelectors = [
    'select[name*="how_did_you_hear" i]',
    'select[id*="how_did_you_hear" i]',
    'select[aria-label*="hear about" i]',
  ];
  for (const selector of selectSelectors) {
    try {
      const element = page.locator(selector).first();
      if ((await element.count()) > 0) {
        // Try to select "Job Board" option
        const options = await element.locator("option").allTextContents();
        const match = options.find(
          (opt) =>
            opt.toLowerCase().includes("job board") ||
            opt.toLowerCase().includes("website") ||
            opt.toLowerCase().includes("online")
        );
        if (match) {
          await element.selectOption({ label: match });
          return;
        }
      }
    } catch {
      // Continue trying
    }
  }

  // Try text input
  const textSelectors = [
    'input[name*="how_did_you_hear" i]',
    'input[id*="how_did_you_hear" i]',
    'input[aria-label*="hear about" i]',
  ];
  for (const selector of textSelectors) {
    const filled = await fillField(page, selector, "Job Board");
    if (filled) return;
  }
}

async function detectSubmissionSuccess(page: Page): Promise<boolean> {
  try {
    // Wait for common success indicators
    const successSelectors = [
      'text="Application submitted"',
      'text="Thank you for applying"',
      'text="Your application has been submitted"',
      'text="Thanks for applying"',
      ".flash-success",
      "#application_confirmation",
    ];

    for (const selector of successSelectors) {
      try {
        await page.waitForSelector(selector, { timeout: 5000 });
        return true;
      } catch {
        // Try next selector
      }
    }

    // Check if URL changed to a confirmation page
    const currentUrl = page.url();
    if (currentUrl.includes("thank") || currentUrl.includes("confirm")) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}
