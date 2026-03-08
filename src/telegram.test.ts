import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  formatJobMessage,
  formatApprovalCaption,
  sendApprovalRequest,
  waitForApproval,
  type JobInfo,
  type ApprovalResult,
} from "./telegram.js";
import type { Config } from "./config.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

describe("formatJobMessage", () => {
  it("formats a job with all fields including salary", () => {
    const job: JobInfo = {
      title: "Senior Full Stack Engineer",
      company: "Anthropic",
      location: "San Francisco, CA",
      salary: "$400,000 - $500,000",
      url: "https://boards.greenhouse.io/anthropic/jobs/123",
    };

    const result = formatJobMessage(job);

    expect(result).toContain("*Senior Full Stack Engineer*");
    expect(result).toContain("Company: Anthropic");
    expect(result).toContain("Location: San Francisco, CA");
    expect(result).toContain("Salary: $400,000 - $500,000");
    expect(result).toContain("[View Job](https://boards.greenhouse.io/anthropic/jobs/123)");
  });

  it("formats a job without salary", () => {
    const job: JobInfo = {
      title: "Frontend Engineer",
      company: "OpenAI",
      location: "Remote",
      url: "https://jobs.lever.co/openai/456",
    };

    const result = formatJobMessage(job);

    expect(result).toContain("*Frontend Engineer*");
    expect(result).toContain("Company: OpenAI");
    expect(result).toContain("Location: Remote");
    expect(result).not.toContain("Salary:");
    expect(result).toContain("[View Job](https://jobs.lever.co/openai/456)");
  });

  it("produces expected line order", () => {
    const job: JobInfo = {
      title: "Engineer",
      company: "Acme",
      location: "NYC",
      salary: "$100K",
      url: "https://example.com/job",
    };

    const lines = formatJobMessage(job).split("\n");

    expect(lines[0]).toBe("*Engineer*");
    expect(lines[1]).toBe("Company: Acme");
    expect(lines[2]).toBe("Location: NYC");
    expect(lines[3]).toBe("Salary: $100K");
    expect(lines[4]).toBe("[View Job](https://example.com/job)");
  });
});

const mockConfig: Config = {
  anthropicApiKey: "test-key",
  telegramBotToken: "test-bot-token",
  telegramChatId: "12345",
  databasePath: ":memory:",
  resumeFrontendPath: "",
  resumeFullstackPath: "",
  dryRun: false,
  applicantFirstName: "Darshan",
  applicantLastName: "Raju",
  applicantEmail: "darshan@example.com",
  applicantPhone: "555-123-4567",
  applicantLinkedin: "https://linkedin.com/in/darshan",
  applicantCurrentCompany: "Current Co",
  greenhouseBoardUrls: [],
  leverBoardUrls: [],
};

const sampleJob: JobInfo = {
  title: "Senior Full Stack Engineer",
  company: "Anthropic",
  location: "San Francisco, CA",
  salary: "$400,000 - $500,000",
  url: "https://boards.greenhouse.io/anthropic/jobs/123",
};

describe("formatApprovalCaption", () => {
  it("includes job details and approval prompt", () => {
    const caption = formatApprovalCaption(sampleJob);

    expect(caption).toContain("Approval Request");
    expect(caption).toContain("*Senior Full Stack Engineer*");
    expect(caption).toContain("Company: Anthropic");
    expect(caption).toContain("Location: San Francisco, CA");
    expect(caption).toContain("Salary: $400,000 - $500,000");
    expect(caption).toContain("[View Job]");
    expect(caption).toContain("approve or reject");
  });

  it("omits salary when not provided", () => {
    const job: JobInfo = { ...sampleJob, salary: undefined };
    const caption = formatApprovalCaption(job);

    expect(caption).not.toContain("Salary:");
    expect(caption).toContain("Company: Anthropic");
  });
});

describe("sendApprovalRequest", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fetchSpy: any;
  let tmpPdfPath: string;

  beforeEach(() => {
    const tmpDir = path.join(os.tmpdir(), "telegram-test");
    fs.mkdirSync(tmpDir, { recursive: true });
    tmpPdfPath = path.join(tmpDir, "test_resume.pdf");
    fs.writeFileSync(tmpPdfPath, "fake-pdf-content");
  });

  afterEach(() => {
    if (fetchSpy) fetchSpy.mockRestore();
    if (fs.existsSync(tmpPdfPath)) fs.unlinkSync(tmpPdfPath);
  });

  it("sends document with inline keyboard and returns message_id", async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: true, result: { message_id: 42 } }),
        { status: 200 },
      ),
    );

    const messageId = await sendApprovalRequest(mockConfig, sampleJob, tmpPdfPath);

    expect(messageId).toBe(42);
    expect(fetchSpy).toHaveBeenCalledOnce();

    const callUrl = (fetchSpy.mock.calls[0] as unknown[])[0] as string;
    expect(callUrl).toContain("/sendDocument");
    expect(callUrl).toContain("test-bot-token");

    const callInit = (fetchSpy.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(callInit.method).toBe("POST");
    expect(callInit.body).toBeInstanceOf(FormData);

    const formData = callInit.body as FormData;
    expect(formData.get("chat_id")).toBe("12345");
    expect(formData.get("parse_mode")).toBe("Markdown");

    const replyMarkup = JSON.parse(formData.get("reply_markup") as string);
    expect(replyMarkup.inline_keyboard[0]).toHaveLength(2);
    expect(replyMarkup.inline_keyboard[0][0].callback_data).toBe("approve");
    expect(replyMarkup.inline_keyboard[0][1].callback_data).toBe("reject");
  });

  it("throws on non-ok response", async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Forbidden", { status: 403 }),
    );

    await expect(
      sendApprovalRequest(mockConfig, sampleJob, tmpPdfPath),
    ).rejects.toThrow("Telegram sendDocument error (403)");
  });
});

describe("waitForApproval", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fetchSpy: any;

  afterEach(() => {
    if (fetchSpy) fetchSpy.mockRestore();
  });

  it("returns 'approved' when approve callback received", async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch")
      // First poll: no updates
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 }),
      )
      // Second poll: approve callback
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            result: [
              {
                update_id: 100,
                callback_query: {
                  id: "cq-1",
                  data: "approve",
                  message: { message_id: 42 },
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      // answerCallbackQuery response
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );

    const result = await waitForApproval(mockConfig, 42, 10000);

    expect(result).toBe("approved");
  });

  it("returns 'rejected' when reject callback received", async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch")
      // Poll: reject callback
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            result: [
              {
                update_id: 200,
                callback_query: {
                  id: "cq-2",
                  data: "reject",
                  message: { message_id: 55 },
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      // answerCallbackQuery
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );

    const result = await waitForApproval(mockConfig, 55, 10000);

    expect(result).toBe("rejected");
  });

  it("ignores callbacks for different message_id", async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch")
      // Poll: callback for a different message
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            result: [
              {
                update_id: 300,
                callback_query: {
                  id: "cq-3",
                  data: "approve",
                  message: { message_id: 999 },
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      // Next poll: correct message
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            result: [
              {
                update_id: 301,
                callback_query: {
                  id: "cq-4",
                  data: "reject",
                  message: { message_id: 42 },
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      // answerCallbackQuery
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );

    const result = await waitForApproval(mockConfig, 42, 10000);

    expect(result).toBe("rejected");
  });

  it("returns 'timed_out' when no response within timeout", async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 }),
    );

    // Use very short timeout to make test fast
    const result = await waitForApproval(mockConfig, 42, 100);

    expect(result).toBe("timed_out");
  });

  it("continues polling on fetch error", async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch")
      // First poll: error
      .mockResolvedValueOnce(
        new Response("Server Error", { status: 500 }),
      )
      // Second poll: approve
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            result: [
              {
                update_id: 400,
                callback_query: {
                  id: "cq-5",
                  data: "approve",
                  message: { message_id: 42 },
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      // answerCallbackQuery
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );

    const result = await waitForApproval(mockConfig, 42, 10000);

    expect(result).toBe("approved");
  });
});
