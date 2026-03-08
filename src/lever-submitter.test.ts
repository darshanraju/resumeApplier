import { describe, it, expect, vi, beforeEach } from "vitest";
import { getLeverApplicationUrl, submitLeverApplication, type SubmissionResult } from "./lever-submitter.js";
import { Config } from "./config.js";

// Mock playwright
vi.mock("playwright", () => {
  const mockLocator = {
    count: vi.fn().mockResolvedValue(0),
    fill: vi.fn().mockResolvedValue(undefined),
    setInputFiles: vi.fn().mockResolvedValue(undefined),
    first: vi.fn(),
    locator: vi.fn(),
    allTextContents: vi.fn().mockResolvedValue([]),
    selectOption: vi.fn().mockResolvedValue(undefined),
  };
  mockLocator.first.mockReturnValue(mockLocator);
  mockLocator.locator.mockReturnValue(mockLocator);

  const mockPage = {
    goto: vi.fn().mockResolvedValue(undefined),
    click: vi.fn().mockResolvedValue(undefined),
    locator: vi.fn().mockReturnValue(mockLocator),
    waitForSelector: vi.fn().mockRejectedValue(new Error("timeout")),
    url: vi.fn().mockReturnValue("https://jobs.lever.co/testco/abc-123"),
  };

  const mockBrowser = {
    newPage: vi.fn().mockResolvedValue(mockPage),
    close: vi.fn().mockResolvedValue(undefined),
  };

  return {
    chromium: {
      launch: vi.fn().mockResolvedValue(mockBrowser),
    },
    _mockPage: mockPage,
    _mockLocator: mockLocator,
    _mockBrowser: mockBrowser,
  };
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
    greenhouseBoardUrls: [],
    leverBoardUrls: [],
    ...overrides,
  };
}

const mockJob = {
  jobId: "abc-123",
  platform: "lever" as const,
  company: "TestCo",
  title: "Senior Full Stack Engineer",
  location: "San Francisco, CA",
  url: "https://jobs.lever.co/testco/abc-123",
};

describe("getLeverApplicationUrl", () => {
  it("appends /apply to lever job URL", () => {
    expect(getLeverApplicationUrl("https://jobs.lever.co/testco/abc-123")).toBe(
      "https://jobs.lever.co/testco/abc-123/apply"
    );
  });

  it("does not double-append /apply", () => {
    expect(getLeverApplicationUrl("https://jobs.lever.co/testco/abc-123/apply")).toBe(
      "https://jobs.lever.co/testco/abc-123/apply"
    );
  });
});

describe("submitLeverApplication", () => {
  let playwrightMock: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    playwrightMock = await import("playwright");
  });

  it("fills form fields and submits in normal mode", async () => {
    const config = makeConfig();
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;

    // Simulate fields found
    mockLocator.count.mockResolvedValue(1);

    // Simulate submission success
    let callCount = 0;
    mockPage.waitForSelector.mockImplementation(async (selector: string) => {
      callCount++;
      if (callCount === 1) return {}; // First success selector matches
      throw new Error("timeout");
    });

    const result = await submitLeverApplication(config, mockJob, "/tmp/resume.pdf");

    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(false);
    expect(mockPage.goto).toHaveBeenCalledWith(
      "https://jobs.lever.co/testco/abc-123/apply",
      { waitUntil: "domcontentloaded" }
    );
    expect(mockPage.click).toHaveBeenCalled();
  });

  it("fills form but skips submit in dry run mode", async () => {
    const config = makeConfig({ dryRun: true });
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;

    mockLocator.count.mockResolvedValue(1);

    const result = await submitLeverApplication(config, mockJob, "/tmp/resume.pdf");

    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(result.message).toBe("dry run, skipping submit");
    expect(mockPage.click).not.toHaveBeenCalled();
  });

  it("navigates to the correct application URL", async () => {
    const config = makeConfig({ dryRun: true });
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;
    mockLocator.count.mockResolvedValue(0);

    await submitLeverApplication(config, mockJob, "/tmp/resume.pdf");

    expect(mockPage.goto).toHaveBeenCalledWith(
      "https://jobs.lever.co/testco/abc-123/apply",
      { waitUntil: "domcontentloaded" }
    );
  });

  it("uploads resume PDF", async () => {
    const config = makeConfig({ dryRun: true });
    const mockLocator = playwrightMock._mockLocator;

    // Simulate file input found
    mockLocator.count.mockResolvedValue(1);

    await submitLeverApplication(config, mockJob, "/tmp/resume.pdf");

    expect(mockLocator.setInputFiles).toHaveBeenCalledWith("/tmp/resume.pdf");
  });

  it("closes browser even if an error occurs", async () => {
    const config = makeConfig();
    const mockPage = playwrightMock._mockPage;
    const mockBrowser = playwrightMock._mockBrowser;

    mockPage.goto.mockRejectedValueOnce(new Error("Navigation failed"));

    await expect(
      submitLeverApplication(config, mockJob, "/tmp/resume.pdf")
    ).rejects.toThrow("Navigation failed");

    expect(mockBrowser.close).toHaveBeenCalled();
  });

  it("returns failure when submission success cannot be confirmed", async () => {
    const config = makeConfig();
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;

    mockLocator.count.mockResolvedValue(1);
    mockPage.waitForSelector.mockRejectedValue(new Error("timeout"));
    mockPage.url.mockReturnValue("https://jobs.lever.co/testco/abc-123");

    const result = await submitLeverApplication(config, mockJob, "/tmp/resume.pdf");

    expect(result.success).toBe(false);
    expect(result.message).toBe("Could not confirm submission success");
  });

  it("detects success via URL containing thank", async () => {
    const config = makeConfig();
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;

    mockLocator.count.mockResolvedValue(1);
    mockPage.waitForSelector.mockRejectedValue(new Error("timeout"));
    mockPage.url.mockReturnValue("https://jobs.lever.co/testco/thank-you");

    const result = await submitLeverApplication(config, mockJob, "/tmp/resume.pdf");

    expect(result.success).toBe(true);
  });

  it("fills full name from first and last name", async () => {
    const config = makeConfig({ dryRun: true });
    const mockLocator = playwrightMock._mockLocator;

    mockLocator.count.mockResolvedValue(1);

    await submitLeverApplication(config, mockJob, "/tmp/resume.pdf");

    // The name field should receive the combined full name
    expect(mockLocator.fill).toHaveBeenCalledWith("Darshan Raju");
  });

  it("fills current company field", async () => {
    const config = makeConfig({ dryRun: true });
    const mockLocator = playwrightMock._mockLocator;

    mockLocator.count.mockResolvedValue(1);

    await submitLeverApplication(config, mockJob, "/tmp/resume.pdf");

    expect(mockLocator.fill).toHaveBeenCalledWith("Current Co");
  });
});
