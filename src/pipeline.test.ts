import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchJobDescription, runPipeline } from "./pipeline.js";
import type { Config } from "./config.js";
import type { JobListing } from "./types.js";

beforeEach(() => {
  vi.restoreAllMocks();
});

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    anthropicApiKey: "test-key",
    telegramBotToken: "test-token",
    telegramChatId: "test-chat",
    databasePath: ":memory:",
    resumeFrontendPath: "/path/to/frontend.pdf",
    resumeFullstackPath: "/path/to/fullstack.pdf",
    dryRun: false,
    applicantFirstName: "Darshan",
    applicantLastName: "Raju",
    applicantEmail: "darshan@example.com",
    applicantPhone: "555-123-4567",
    applicantLinkedin: "https://linkedin.com/in/darshan",
    applicantCurrentCompany: "Current Co",
    greenhouseBoardUrls: ["https://boards.greenhouse.io/testco"],
    leverBoardUrls: ["https://jobs.lever.co/testco"],
    ...overrides,
  };
}

describe("fetchJobDescription", () => {
  it("fetches Greenhouse job description and strips HTML", async () => {
    const fetchSpy: any = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        content: "<p>We are looking for a <strong>Senior Engineer</strong>.</p>",
      }),
    } as Response);

    const job: JobListing = {
      jobId: "123",
      platform: "greenhouse",
      company: "testco",
      title: "Senior Full Stack Engineer",
      location: "San Francisco",
      url: "https://boards.greenhouse.io/testco/jobs/123",
    };

    const desc = await fetchJobDescription(job);

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://boards-api.greenhouse.io/v1/boards/testco/jobs/123",
    );
    expect(desc).toBe("We are looking for a Senior Engineer .");
  });

  it("fetches Lever job description using descriptionPlain", async () => {
    const fetchSpy: any = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        descriptionPlain: "Build amazing products with our team.",
      }),
    } as Response);

    const job: JobListing = {
      jobId: "abc-123",
      platform: "lever",
      company: "testco",
      title: "Frontend Engineer",
      location: "Remote",
      url: "https://jobs.lever.co/testco/abc-123",
    };

    const desc = await fetchJobDescription(job);

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.lever.co/v0/postings/testco/abc-123",
    );
    expect(desc).toBe("Build amazing products with our team.");
  });

  it("returns fallback on Greenhouse API error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 404,
    } as Response);

    const job: JobListing = {
      jobId: "999",
      platform: "greenhouse",
      company: "testco",
      title: "Senior Engineer",
      location: "SF",
      url: "https://boards.greenhouse.io/testco/jobs/999",
    };

    const desc = await fetchJobDescription(job);
    expect(desc).toBe("Senior Engineer at testco");
  });

  it("returns fallback on Lever API error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 500,
    } as Response);

    const job: JobListing = {
      jobId: "xyz",
      platform: "lever",
      company: "testco",
      title: "Frontend Engineer",
      location: "Remote",
      url: "https://jobs.lever.co/testco/xyz",
    };

    const desc = await fetchJobDescription(job);
    expect(desc).toBe("Frontend Engineer at testco");
  });

  it("falls back to HTML description when descriptionPlain is empty for Lever", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        descriptionPlain: "",
        description: "<div>Join our <b>engineering</b> team</div>",
      }),
    } as Response);

    const job: JobListing = {
      jobId: "abc",
      platform: "lever",
      company: "testco",
      title: "Engineer",
      location: "SF",
      url: "https://jobs.lever.co/testco/abc",
    };

    const desc = await fetchJobDescription(job);
    expect(desc).toBe("Join our engineering team");
  });
});

// Mock all heavy dependencies for pipeline integration tests
vi.mock("./greenhouse.js", () => ({
  scrapeGreenhouse: vi.fn(),
}));
vi.mock("./lever.js", () => ({
  scrapeLever: vi.fn(),
}));
vi.mock("./tailor.js", () => ({
  extractPdfText: vi.fn().mockResolvedValue("Resume text content"),
  selectResumePath: vi.fn().mockReturnValue("/path/to/resume.pdf"),
  tailorResume: vi.fn().mockResolvedValue({
    contactInfo: "Darshan Raju",
    summary: null,
    experience: [{ company: "Co", title: "Eng", dates: "2024", bullets: ["Did stuff"] }],
    education: "BS CS",
    skills: "TypeScript",
  }),
}));
vi.mock("./pdf-generator.js", () => ({
  generateResumePdf: vi.fn().mockResolvedValue("/tmp/resume.pdf"),
}));
vi.mock("./telegram.js", () => ({
  sendNotification: vi.fn().mockResolvedValue(undefined),
  sendApprovalRequest: vi.fn().mockResolvedValue(42),
  waitForApproval: vi.fn().mockResolvedValue("approved"),
}));
vi.mock("./greenhouse-submitter.js", () => ({
  submitGreenhouseApplication: vi
    .fn()
    .mockResolvedValue({ success: true, message: "Submitted", dryRun: false }),
}));
vi.mock("./lever-submitter.js", () => ({
  submitLeverApplication: vi
    .fn()
    .mockResolvedValue({ success: true, message: "Submitted", dryRun: false }),
}));
vi.mock("./database.js", () => ({
  recordApplication: vi.fn(),
  isDuplicate: vi.fn().mockReturnValue(false),
}));

describe("runPipeline", () => {
  let mockDb: any;

  beforeEach(async () => {
    vi.restoreAllMocks();

    // Re-setup mocks after restoreAllMocks
    const greenhouse = await import("./greenhouse.js");
    const lever = await import("./lever.js");
    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([]);
    (lever.scrapeLever as any).mockResolvedValue([]);

    mockDb = {
      prepare: vi.fn().mockReturnValue({
        get: vi.fn().mockReturnValue(undefined),
      }),
      close: vi.fn(),
    };
  });

  it("returns zero stats when no jobs found", async () => {
    const config = makeConfig({ greenhouseBoardUrls: [], leverBoardUrls: [] });
    const stats = await runPipeline(config, mockDb);

    expect(stats).toEqual({
      applied: 0,
      rejected: 0,
      skippedDuplicate: 0,
      errors: 0,
    });
  });

  it("processes a Greenhouse job through the full pipeline", async () => {
    const greenhouse = await import("./greenhouse.js");
    const tailor = await import("./tailor.js");
    const pdfGen = await import("./pdf-generator.js");
    const telegram = await import("./telegram.js");
    const ghSubmitter = await import("./greenhouse-submitter.js");
    const database = await import("./database.js");

    const job: JobListing = {
      jobId: "123",
      platform: "greenhouse",
      company: "anthropic",
      title: "Senior Full Stack Engineer",
      location: "San Francisco, CA",
      url: "https://boards.greenhouse.io/anthropic/jobs/123",
    };

    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([job]);

    // Mock fetchJobDescription (fetch for job description)
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ content: "<p>Job description here</p>" }),
    } as Response);

    (tailor.extractPdfText as any).mockResolvedValue("Resume text");
    (tailor.selectResumePath as any).mockReturnValue("/path/to/fullstack.pdf");
    (tailor.tailorResume as any).mockResolvedValue({
      contactInfo: "Darshan",
      summary: null,
      experience: [],
      education: "BS CS",
      skills: "TS",
    });
    (pdfGen.generateResumePdf as any).mockResolvedValue("/tmp/resume.pdf");
    (telegram.sendApprovalRequest as any).mockResolvedValue(42);
    (telegram.waitForApproval as any).mockResolvedValue("approved");
    (ghSubmitter.submitGreenhouseApplication as any).mockResolvedValue({
      success: true,
      message: "Submitted",
      dryRun: false,
    });

    const config = makeConfig();
    const stats = await runPipeline(config, mockDb);

    expect(stats.applied).toBe(1);
    expect(stats.errors).toBe(0);
    expect(database.recordApplication).toHaveBeenCalled();
    expect(telegram.sendNotification).toHaveBeenCalled();
  });

  it("increments rejected count when user rejects via Telegram", async () => {
    const greenhouse = await import("./greenhouse.js");
    const telegram = await import("./telegram.js");
    const tailor = await import("./tailor.js");
    const pdfGen = await import("./pdf-generator.js");

    const job: JobListing = {
      jobId: "456",
      platform: "greenhouse",
      company: "anthropic",
      title: "Senior Frontend Engineer",
      location: "San Francisco",
      url: "https://boards.greenhouse.io/anthropic/jobs/456",
    };

    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([job]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ content: "<p>JD</p>" }),
    } as Response);
    (tailor.extractPdfText as any).mockResolvedValue("Resume");
    (tailor.selectResumePath as any).mockReturnValue("/path/to/resume.pdf");
    (tailor.tailorResume as any).mockResolvedValue({
      contactInfo: "D", summary: null, experience: [], education: "BS", skills: "TS",
    });
    (pdfGen.generateResumePdf as any).mockResolvedValue("/tmp/resume.pdf");
    (telegram.sendApprovalRequest as any).mockResolvedValue(42);
    (telegram.waitForApproval as any).mockResolvedValue("rejected");

    const config = makeConfig();
    const stats = await runPipeline(config, mockDb);

    expect(stats.rejected).toBe(1);
    expect(stats.applied).toBe(0);
  });

  it("increments rejected count on approval timeout", async () => {
    const greenhouse = await import("./greenhouse.js");
    const telegram = await import("./telegram.js");
    const tailor = await import("./tailor.js");
    const pdfGen = await import("./pdf-generator.js");

    const job: JobListing = {
      jobId: "789",
      platform: "greenhouse",
      company: "openai",
      title: "Senior Full Stack Engineer",
      location: "Remote",
      url: "https://boards.greenhouse.io/openai/jobs/789",
    };

    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([job]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ content: "<p>JD</p>" }),
    } as Response);
    (tailor.extractPdfText as any).mockResolvedValue("Resume");
    (tailor.selectResumePath as any).mockReturnValue("/path/to/resume.pdf");
    (tailor.tailorResume as any).mockResolvedValue({
      contactInfo: "D", summary: null, experience: [], education: "BS", skills: "TS",
    });
    (pdfGen.generateResumePdf as any).mockResolvedValue("/tmp/resume.pdf");
    (telegram.sendApprovalRequest as any).mockResolvedValue(42);
    (telegram.waitForApproval as any).mockResolvedValue("timed_out");

    const config = makeConfig();
    const stats = await runPipeline(config, mockDb);

    expect(stats.rejected).toBe(1);
    expect(stats.applied).toBe(0);
  });

  it("increments error count when per-job processing throws", async () => {
    const greenhouse = await import("./greenhouse.js");
    const tailor = await import("./tailor.js");
    const telegram = await import("./telegram.js");

    const job: JobListing = {
      jobId: "err1",
      platform: "greenhouse",
      company: "anthropic",
      title: "Senior Full Stack Engineer",
      location: "San Francisco",
      url: "https://boards.greenhouse.io/anthropic/jobs/err1",
    };

    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([job]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ content: "<p>JD</p>" }),
    } as Response);
    // Make tailoring throw
    (tailor.extractPdfText as any).mockRejectedValue(new Error("PDF read failed"));
    (telegram.sendNotification as any).mockResolvedValue(undefined);

    const config = makeConfig();
    const stats = await runPipeline(config, mockDb);

    expect(stats.errors).toBe(1);
    expect(stats.applied).toBe(0);
  });

  it("does not record application in DB during dry run", async () => {
    const greenhouse = await import("./greenhouse.js");
    const tailor = await import("./tailor.js");
    const pdfGen = await import("./pdf-generator.js");
    const telegram = await import("./telegram.js");
    const ghSubmitter = await import("./greenhouse-submitter.js");
    const database = await import("./database.js");

    const job: JobListing = {
      jobId: "dry1",
      platform: "greenhouse",
      company: "anthropic",
      title: "Senior Full Stack Engineer",
      location: "San Francisco",
      url: "https://boards.greenhouse.io/anthropic/jobs/dry1",
    };

    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([job]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ content: "<p>JD</p>" }),
    } as Response);
    (tailor.extractPdfText as any).mockResolvedValue("Resume");
    (tailor.selectResumePath as any).mockReturnValue("/path/to/resume.pdf");
    (tailor.tailorResume as any).mockResolvedValue({
      contactInfo: "D", summary: null, experience: [], education: "BS", skills: "TS",
    });
    (pdfGen.generateResumePdf as any).mockResolvedValue("/tmp/resume.pdf");
    (telegram.sendApprovalRequest as any).mockResolvedValue(42);
    (telegram.waitForApproval as any).mockResolvedValue("approved");
    (ghSubmitter.submitGreenhouseApplication as any).mockResolvedValue({
      success: true,
      message: "dry run",
      dryRun: true,
    });

    const config = makeConfig({ dryRun: true });
    const stats = await runPipeline(config, mockDb);

    expect(stats.applied).toBe(1);
    expect(database.recordApplication).not.toHaveBeenCalled();
  });

  it("sends Telegram notification with DRY RUN prefix during dry run", async () => {
    const greenhouse = await import("./greenhouse.js");
    const tailor = await import("./tailor.js");
    const pdfGen = await import("./pdf-generator.js");
    const telegram = await import("./telegram.js");
    const ghSubmitter = await import("./greenhouse-submitter.js");

    const job: JobListing = {
      jobId: "dry2",
      platform: "greenhouse",
      company: "anthropic",
      title: "Senior Full Stack Engineer",
      location: "San Francisco",
      url: "https://boards.greenhouse.io/anthropic/jobs/dry2",
    };

    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([job]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ content: "<p>JD</p>" }),
    } as Response);
    (tailor.extractPdfText as any).mockResolvedValue("Resume");
    (tailor.selectResumePath as any).mockReturnValue("/path/to/resume.pdf");
    (tailor.tailorResume as any).mockResolvedValue({
      contactInfo: "D", summary: null, experience: [], education: "BS", skills: "TS",
    });
    (pdfGen.generateResumePdf as any).mockResolvedValue("/tmp/resume.pdf");
    (telegram.sendApprovalRequest as any).mockResolvedValue(42);
    (telegram.waitForApproval as any).mockResolvedValue("approved");
    (ghSubmitter.submitGreenhouseApplication as any).mockResolvedValue({
      success: true,
      message: "dry run",
      dryRun: true,
    });

    const config = makeConfig({ dryRun: true });
    await runPipeline(config, mockDb);

    expect(telegram.sendNotification).toHaveBeenCalledWith(
      config,
      expect.stringContaining("[DRY RUN]"),
    );
  });

  it("dry run still runs scraping, filtering, tailoring, and approval", async () => {
    const greenhouse = await import("./greenhouse.js");
    const lever = await import("./lever.js");
    const tailor = await import("./tailor.js");
    const pdfGen = await import("./pdf-generator.js");
    const telegram = await import("./telegram.js");
    const ghSubmitter = await import("./greenhouse-submitter.js");

    const job: JobListing = {
      jobId: "dry3",
      platform: "greenhouse",
      company: "anthropic",
      title: "Senior Full Stack Engineer",
      location: "San Francisco",
      url: "https://boards.greenhouse.io/anthropic/jobs/dry3",
    };

    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([job]);
    (lever.scrapeLever as any).mockResolvedValue([]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ content: "<p>JD</p>" }),
    } as Response);
    (tailor.extractPdfText as any).mockResolvedValue("Resume");
    (tailor.selectResumePath as any).mockReturnValue("/path/to/resume.pdf");
    (tailor.tailorResume as any).mockResolvedValue({
      contactInfo: "D", summary: null, experience: [], education: "BS", skills: "TS",
    });
    (pdfGen.generateResumePdf as any).mockResolvedValue("/tmp/resume.pdf");
    (telegram.sendApprovalRequest as any).mockResolvedValue(42);
    (telegram.waitForApproval as any).mockResolvedValue("approved");
    (ghSubmitter.submitGreenhouseApplication as any).mockResolvedValue({
      success: true,
      message: "dry run",
      dryRun: true,
    });

    const config = makeConfig({ dryRun: true });
    await runPipeline(config, mockDb);

    // Scraping runs normally
    expect(greenhouse.scrapeGreenhouse).toHaveBeenCalled();
    expect(lever.scrapeLever).toHaveBeenCalled();
    // Tailoring runs normally
    expect(tailor.tailorResume).toHaveBeenCalled();
    // PDF generation runs normally
    expect(pdfGen.generateResumePdf).toHaveBeenCalled();
    // Telegram approval gate runs normally
    expect(telegram.sendApprovalRequest).toHaveBeenCalled();
    expect(telegram.waitForApproval).toHaveBeenCalled();
    // Submission still called (submitter handles dry-run internally)
    expect(ghSubmitter.submitGreenhouseApplication).toHaveBeenCalled();
  });

  it("routes Lever jobs to Lever submitter", async () => {
    const lever = await import("./lever.js");
    const tailor = await import("./tailor.js");
    const pdfGen = await import("./pdf-generator.js");
    const telegram = await import("./telegram.js");
    const leverSubmitter = await import("./lever-submitter.js");

    const job: JobListing = {
      jobId: "lev1",
      platform: "lever",
      company: "openai",
      title: "Senior Frontend Engineer",
      location: "Remote",
      url: "https://jobs.lever.co/openai/lev1",
    };

    (lever.scrapeLever as any).mockResolvedValue([job]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ descriptionPlain: "Lever JD" }),
    } as Response);
    (tailor.extractPdfText as any).mockResolvedValue("Resume");
    (tailor.selectResumePath as any).mockReturnValue("/path/to/frontend.pdf");
    (tailor.tailorResume as any).mockResolvedValue({
      contactInfo: "D", summary: null, experience: [], education: "BS", skills: "TS",
    });
    (pdfGen.generateResumePdf as any).mockResolvedValue("/tmp/resume.pdf");
    (telegram.sendApprovalRequest as any).mockResolvedValue(42);
    (telegram.waitForApproval as any).mockResolvedValue("approved");
    (leverSubmitter.submitLeverApplication as any).mockResolvedValue({
      success: true,
      message: "Submitted",
      dryRun: false,
    });

    const config = makeConfig();
    const stats = await runPipeline(config, mockDb);

    expect(stats.applied).toBe(1);
    expect(leverSubmitter.submitLeverApplication).toHaveBeenCalled();
  });

  it("increments error count on submission failure", async () => {
    const greenhouse = await import("./greenhouse.js");
    const tailor = await import("./tailor.js");
    const pdfGen = await import("./pdf-generator.js");
    const telegram = await import("./telegram.js");
    const ghSubmitter = await import("./greenhouse-submitter.js");
    const database = await import("./database.js");

    const job: JobListing = {
      jobId: "fail1",
      platform: "greenhouse",
      company: "anthropic",
      title: "Senior Full Stack Engineer",
      location: "San Francisco",
      url: "https://boards.greenhouse.io/anthropic/jobs/fail1",
    };

    (greenhouse.scrapeGreenhouse as any).mockResolvedValue([job]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ content: "<p>JD</p>" }),
    } as Response);
    (tailor.extractPdfText as any).mockResolvedValue("Resume");
    (tailor.selectResumePath as any).mockReturnValue("/path/to/resume.pdf");
    (tailor.tailorResume as any).mockResolvedValue({
      contactInfo: "D", summary: null, experience: [], education: "BS", skills: "TS",
    });
    (pdfGen.generateResumePdf as any).mockResolvedValue("/tmp/resume.pdf");
    (telegram.sendApprovalRequest as any).mockResolvedValue(42);
    (telegram.waitForApproval as any).mockResolvedValue("approved");
    (ghSubmitter.submitGreenhouseApplication as any).mockResolvedValue({
      success: false,
      message: "Form submission failed",
      dryRun: false,
    });
    (telegram.sendNotification as any).mockResolvedValue(undefined);

    const config = makeConfig();
    const stats = await runPipeline(config, mockDb);

    expect(stats.errors).toBe(1);
    expect(stats.applied).toBe(0);
    expect(database.recordApplication).not.toHaveBeenCalled();
  });
});
