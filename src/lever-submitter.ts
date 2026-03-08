import { chromium, type Browser, type Page } from "playwright";
import { Config } from "./config.js";
import { JobListing } from "./types.js";

export interface SubmissionResult {
  success: boolean;
  message: string;
  dryRun: boolean;
}

export async function submitLeverApplication(
  config: Config,
  job: JobListing,
  resumePdfPath: string
): Promise<SubmissionResult> {
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    const applicationUrl = getLeverApplicationUrl(job.url);
    await page.goto(applicationUrl, { waitUntil: "domcontentloaded" });

    await fillLeverForm(page, config, resumePdfPath);

    if (config.dryRun) {
      console.log(`[DRY RUN] Form filled for ${job.company} - ${job.title}, skipping submit`);
      return { success: true, message: "dry run, skipping submit", dryRun: true };
    }

    await page.click('button[type="submit"], input[type="submit"]');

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

export function getLeverApplicationUrl(jobUrl: string): string {
  // Lever job URLs: https://jobs.lever.co/company/job-uuid
  // Application URL appends /apply to the job page
  if (jobUrl.endsWith("/apply")) {
    return jobUrl;
  }
  return `${jobUrl}/apply`;
}

async function fillLeverForm(
  page: Page,
  config: Config,
  resumePdfPath: string
): Promise<void> {
  // Lever uses full name (not first/last separately)
  const fullName = `${config.applicantFirstName} ${config.applicantLastName}`;
  const nameSelectors = [
    'input[name="name"]',
    'input[name*="full_name" i]',
    'input[placeholder*="full name" i]',
  ];
  for (const selector of nameSelectors) {
    const filled = await fillField(page, selector, fullName);
    if (filled) break;
  }

  // Email
  const emailSelectors = [
    'input[name="email"]',
    'input[type="email"]',
    'input[placeholder*="email" i]',
  ];
  for (const selector of emailSelectors) {
    const filled = await fillField(page, selector, config.applicantEmail);
    if (filled) break;
  }

  // Phone
  const phoneSelectors = [
    'input[name="phone"]',
    'input[type="tel"]',
    'input[placeholder*="phone" i]',
  ];
  for (const selector of phoneSelectors) {
    const filled = await fillField(page, selector, config.applicantPhone);
    if (filled) break;
  }

  // LinkedIn URL
  const linkedinSelectors = [
    'input[name*="linkedin" i]',
    'input[placeholder*="linkedin" i]',
    'input[name*="urls[LinkedIn]" i]',
  ];
  for (const selector of linkedinSelectors) {
    const filled = await fillField(page, selector, config.applicantLinkedin);
    if (filled) break;
  }

  // Current company
  const companySelectors = [
    'input[name*="company" i]',
    'input[placeholder*="current company" i]',
    'input[name*="org" i]',
  ];
  for (const selector of companySelectors) {
    const filled = await fillField(page, selector, config.applicantCurrentCompany);
    if (filled) break;
  }

  // Resume upload
  const fileInput = page.locator('input[type="file"]').first();
  if (await fileInput.count() > 0) {
    await fileInput.setInputFiles(resumePdfPath);
  }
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

async function detectSubmissionSuccess(page: Page): Promise<boolean> {
  try {
    const successSelectors = [
      'text="Application submitted"',
      'text="Thank you for applying"',
      'text="Your application has been submitted"',
      'text="Thanks for applying"',
      'text="your application has been received"',
      ".application-confirmation",
    ];

    for (const selector of successSelectors) {
      try {
        await page.waitForSelector(selector, { timeout: 5000 });
        return true;
      } catch {
        // Try next selector
      }
    }

    // Check if URL changed to a confirmation/thank-you page
    const currentUrl = page.url();
    if (currentUrl.includes("thank") || currentUrl.includes("confirm")) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}
