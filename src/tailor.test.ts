import { describe, it, expect, vi, beforeEach } from "vitest";
import { selectResumePath, tailorResume } from "./tailor.js";
import type { Config } from "./config.js";

const mockConfig: Config = {
  anthropicApiKey: "test-api-key",
  telegramBotToken: "test-token",
  telegramChatId: "test-chat",
  databasePath: ":memory:",
  resumeFrontendPath: "/path/to/frontend-resume.pdf",
  resumeFullstackPath: "/path/to/fullstack-resume.pdf",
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

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("selectResumePath", () => {
  it("selects frontend resume for Frontend Engineer roles", () => {
    expect(selectResumePath(mockConfig, "Senior Frontend Engineer")).toBe(
      mockConfig.resumeFrontendPath,
    );
  });

  it("selects frontend resume for front-end roles (hyphenated)", () => {
    expect(selectResumePath(mockConfig, "Front-End Developer")).toBe(
      mockConfig.resumeFrontendPath,
    );
  });

  it("selects frontend resume for front end roles (space)", () => {
    expect(selectResumePath(mockConfig, "Front End Engineer")).toBe(
      mockConfig.resumeFrontendPath,
    );
  });

  it("selects frontend resume case-insensitively", () => {
    expect(selectResumePath(mockConfig, "FRONTEND ENGINEER")).toBe(
      mockConfig.resumeFrontendPath,
    );
  });

  it("selects fullstack resume for Full Stack roles", () => {
    expect(selectResumePath(mockConfig, "Senior Full Stack Engineer")).toBe(
      mockConfig.resumeFullstackPath,
    );
  });

  it("selects fullstack resume for generic Software Engineer roles", () => {
    expect(selectResumePath(mockConfig, "Software Engineer")).toBe(
      mockConfig.resumeFullstackPath,
    );
  });

  it("defaults to fullstack resume for unrecognized roles", () => {
    expect(selectResumePath(mockConfig, "Engineering Manager")).toBe(
      mockConfig.resumeFullstackPath,
    );
  });
});

describe("tailorResume", () => {
  const mockTailoredResume = {
    contactInfo: "John Doe | john@example.com | (555) 123-4567",
    summary: null,
    experience: [
      {
        company: "Acme Corp",
        title: "Senior Engineer",
        dates: "Jan 2022 - Present",
        bullets: [
          "Led development of scalable microservices architecture serving 1M+ users",
          "Implemented CI/CD pipelines reducing deployment time by 60%",
        ],
      },
    ],
    education: "BS Computer Science, MIT, 2018",
    skills: "TypeScript, React, Node.js, AWS",
  };

  function makeApiResponse(responseText: string) {
    return new Response(
      JSON.stringify({
        id: "msg_test123",
        type: "message",
        role: "assistant",
        content: [{ type: "text", text: responseText }],
        model: "claude-sonnet-4-0",
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 500, output_tokens: 300 },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  it("returns structured tailored resume from Claude API", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeApiResponse(JSON.stringify(mockTailoredResume)),
    );

    const result = await tailorResume(
      mockConfig,
      "John Doe | john@example.com\nSenior Engineer at Acme Corp\n- Built microservices",
      "We are looking for a Full Stack Engineer to build scalable systems...",
      "Full Stack Engineer",
      "TechCo",
    );

    expect(result.contactInfo).toBe(
      "John Doe | john@example.com | (555) 123-4567",
    );
    expect(result.summary).toBeNull();
    expect(result.experience).toHaveLength(1);
    expect(result.experience[0].company).toBe("Acme Corp");
    expect(result.experience[0].title).toBe("Senior Engineer");
    expect(result.experience[0].dates).toBe("Jan 2022 - Present");
    expect(result.experience[0].bullets).toHaveLength(2);
    expect(result.education).toBe("BS Computer Science, MIT, 2018");
    expect(result.skills).toBe("TypeScript, React, Node.js, AWS");
  });

  it("handles response wrapped in markdown code fences", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeApiResponse(
        "```json\n" + JSON.stringify(mockTailoredResume) + "\n```",
      ),
    );

    const result = await tailorResume(
      mockConfig,
      "resume text",
      "job description",
      "Frontend Engineer",
      "Company",
    );

    expect(result.contactInfo).toBe(mockTailoredResume.contactInfo);
    expect(result.experience).toHaveLength(1);
  });

  it("sends correct model and prompt to Claude API", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeApiResponse(JSON.stringify(mockTailoredResume)),
    );

    await tailorResume(
      mockConfig,
      "My resume content here",
      "Looking for engineers with React experience",
      "Senior Frontend Engineer",
      "Anthropic",
    );

    expect(spy).toHaveBeenCalledOnce();
    const callArgs = spy.mock.calls[0] as unknown[];
    const requestInit = callArgs[1] as RequestInit;
    const body = JSON.parse(requestInit.body as string);
    expect(body.model).toBe("claude-sonnet-4-0");
    expect(body.messages[0].content).toContain("My resume content here");
    expect(body.messages[0].content).toContain(
      "Senior Frontend Engineer at Anthropic",
    );
    expect(body.messages[0].content).toContain(
      "Looking for engineers with React experience",
    );
  });

  it("throws when Claude returns no text content", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: "msg_test456",
          type: "message",
          role: "assistant",
          content: [],
          model: "claude-sonnet-4-0",
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 500, output_tokens: 0 },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    await expect(
      tailorResume(
        mockConfig,
        "resume",
        "job desc",
        "Engineer",
        "Company",
      ),
    ).rejects.toThrow("No text response from Claude API");
  });
});
