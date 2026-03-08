import { describe, it, expect, vi, beforeEach } from "vitest";
import { getApplicationUrl, submitGreenhouseApplication, type SubmissionResult } from "./greenhouse-submitter.js";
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
    url: vi.fn().mockReturnValue("https://boards.greenhouse.io/test/jobs/123"),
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
  jobId: "123",
  platform: "greenhouse" as const,
  company: "TestCo",
  title: "Senior Frontend Engineer",
  location: "San Francisco, CA",
  url: "https://boards.greenhouse.io/testco/jobs/123",
};

describe("getApplicationUrl", () => {
  it("appends #app to greenhouse job URL", () => {
    expect(getApplicationUrl("https://boards.greenhouse.io/testco/jobs/123")).toBe(
      "https://boards.greenhouse.io/testco/jobs/123#app"
    );
  });

  it("does not double-append #app", () => {
    expect(getApplicationUrl("https://boards.greenhouse.io/testco/jobs/123#app")).toBe(
      "https://boards.greenhouse.io/testco/jobs/123#app"
    );
  });
});

describe("submitGreenhouseApplication", () => {
  let playwrightMock: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    playwrightMock = await import("playwright");
  });

  it("fills form fields and submits in normal mode", async () => {
    const config = makeConfig();
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;

    // Simulate file input found
    mockLocator.count.mockResolvedValue(1);

    // Simulate submission success
    let callCount = 0;
    mockPage.waitForSelector.mockImplementation(async (selector: string) => {
      callCount++;
      if (callCount === 1) return {}; // First success selector matches
      throw new Error("timeout");
    });

    const result = await submitGreenhouseApplication(config, mockJob, "/tmp/resume.pdf");

    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(false);
    expect(mockPage.goto).toHaveBeenCalledWith(
      "https://boards.greenhouse.io/testco/jobs/123#app",
      { waitUntil: "domcontentloaded" }
    );
    expect(mockPage.click).toHaveBeenCalled();
  });

  it("fills form but skips submit in dry run mode", async () => {
    const config = makeConfig({ dryRun: true });
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;

    mockLocator.count.mockResolvedValue(1);

    const result = await submitGreenhouseApplication(config, mockJob, "/tmp/resume.pdf");

    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(result.message).toBe("dry run, skipping submit");
    // Should NOT click submit
    expect(mockPage.click).not.toHaveBeenCalled();
  });

  it("navigates to the correct application URL", async () => {
    const config = makeConfig({ dryRun: true });
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;
    mockLocator.count.mockResolvedValue(0);

    await submitGreenhouseApplication(config, mockJob, "/tmp/resume.pdf");

    expect(mockPage.goto).toHaveBeenCalledWith(
      "https://boards.greenhouse.io/testco/jobs/123#app",
      { waitUntil: "domcontentloaded" }
    );
  });

  it("uploads resume PDF", async () => {
    const config = makeConfig({ dryRun: true });
    const mockLocator = playwrightMock._mockLocator;

    // Simulate file input found
    mockLocator.count.mockResolvedValue(1);

    await submitGreenhouseApplication(config, mockJob, "/tmp/resume.pdf");

    expect(mockLocator.setInputFiles).toHaveBeenCalledWith("/tmp/resume.pdf");
  });

  it("closes browser even if an error occurs", async () => {
    const config = makeConfig();
    const mockPage = playwrightMock._mockPage;
    const mockBrowser = playwrightMock._mockBrowser;

    mockPage.goto.mockRejectedValueOnce(new Error("Navigation failed"));

    await expect(
      submitGreenhouseApplication(config, mockJob, "/tmp/resume.pdf")
    ).rejects.toThrow("Navigation failed");

    expect(mockBrowser.close).toHaveBeenCalled();
  });

  it("returns failure when submission success cannot be confirmed", async () => {
    const config = makeConfig();
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;

    mockLocator.count.mockResolvedValue(1);
    // All success selectors fail
    mockPage.waitForSelector.mockRejectedValue(new Error("timeout"));
    mockPage.url.mockReturnValue("https://boards.greenhouse.io/testco/jobs/123");

    const result = await submitGreenhouseApplication(config, mockJob, "/tmp/resume.pdf");

    expect(result.success).toBe(false);
    expect(result.message).toBe("Could not confirm submission success");
  });

  it("detects success via URL containing thank", async () => {
    const config = makeConfig();
    const mockPage = playwrightMock._mockPage;
    const mockLocator = playwrightMock._mockLocator;

    mockLocator.count.mockResolvedValue(1);
    // All selector-based checks fail
    mockPage.waitForSelector.mockRejectedValue(new Error("timeout"));
    // But URL indicates success
    mockPage.url.mockReturnValue("https://boards.greenhouse.io/testco/thank-you");

    const result = await submitGreenhouseApplication(config, mockJob, "/tmp/resume.pdf");

    expect(result.success).toBe(true);
  });
});
