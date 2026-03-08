import { describe, it, expect } from "vitest";
import { formatJobMessage, type JobInfo } from "./telegram.js";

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
