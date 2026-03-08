import { describe, it, expect } from "vitest";
import { filterByRole, filterByLocation, filterBySalary, parseSalary } from "./filter.js";
import { JobListing } from "./types.js";

function makeJob(overrides: Partial<JobListing> = {}): JobListing {
  return {
    jobId: "1",
    platform: "greenhouse",
    company: "SomeStartup",
    title: "Software Engineer",
    location: "San Francisco, CA",
    url: "https://example.com/job/1",
    ...overrides,
  };
}

describe("filterByRole", () => {
  it("passes Senior Full Stack Engineer at any company", () => {
    const jobs = [makeJob({ title: "Senior Full Stack Engineer", company: "RandomCorp" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("passes Senior Frontend Engineer at any company", () => {
    const jobs = [makeJob({ title: "Senior Frontend Engineer", company: "RandomCorp" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("passes non-senior Full Stack Engineer at target company (Anthropic)", () => {
    const jobs = [makeJob({ title: "Full Stack Engineer", company: "Anthropic" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("passes non-senior Frontend Engineer at target company (OpenAI)", () => {
    const jobs = [makeJob({ title: "Frontend Engineer", company: "OpenAI" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("passes non-senior at Databricks", () => {
    const jobs = [makeJob({ title: "Full Stack Engineer", company: "Databricks" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("passes non-senior at Netflix", () => {
    const jobs = [makeJob({ title: "Frontend Engineer", company: "Netflix" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("rejects non-senior Full Stack Engineer at non-target company", () => {
    const jobs = [makeJob({ title: "Full Stack Engineer", company: "RandomCorp" })];
    expect(filterByRole(jobs)).toHaveLength(0);
  });

  it("rejects non-senior Frontend Engineer at non-target company", () => {
    const jobs = [makeJob({ title: "Frontend Engineer", company: "RandomCorp" })];
    expect(filterByRole(jobs)).toHaveLength(0);
  });

  it("rejects unrelated titles", () => {
    const jobs = [
      makeJob({ title: "Backend Engineer" }),
      makeJob({ title: "DevOps Engineer" }),
      makeJob({ title: "Engineering Manager" }),
      makeJob({ title: "Product Manager" }),
    ];
    expect(filterByRole(jobs)).toHaveLength(0);
  });

  it("handles Sr. abbreviation as Senior (case-insensitive)", () => {
    const jobs = [makeJob({ title: "Sr. Full Stack Engineer", company: "RandomCorp" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("handles Full-Stack hyphenation", () => {
    const jobs = [makeJob({ title: "Senior Full-Stack Engineer", company: "RandomCorp" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("is case-insensitive", () => {
    const jobs = [makeJob({ title: "SENIOR FRONTEND ENGINEER", company: "RandomCorp" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("handles mixed case company names", () => {
    const jobs = [makeJob({ title: "Frontend Engineer", company: "anthropic" })];
    expect(filterByRole(jobs)).toHaveLength(1);
  });

  it("filters a mixed list correctly", () => {
    const jobs = [
      makeJob({ jobId: "1", title: "Senior Full Stack Engineer", company: "RandomCorp" }),
      makeJob({ jobId: "2", title: "Backend Engineer", company: "Anthropic" }),
      makeJob({ jobId: "3", title: "Frontend Engineer", company: "OpenAI" }),
      makeJob({ jobId: "4", title: "Full Stack Engineer", company: "RandomCorp" }),
      makeJob({ jobId: "5", title: "Sr. Frontend Engineer", company: "Netflix" }),
    ];
    const result = filterByRole(jobs);
    expect(result).toHaveLength(3);
    expect(result.map((j) => j.jobId)).toEqual(["1", "3", "5"]);
  });
});

describe("filterByLocation", () => {
  it("passes San Francisco", () => {
    const jobs = [makeJob({ location: "San Francisco, CA" })];
    expect(filterByLocation(jobs)).toHaveLength(1);
  });

  it("passes SF abbreviation", () => {
    const jobs = [makeJob({ location: "SF, CA" })];
    expect(filterByLocation(jobs)).toHaveLength(1);
  });

  it("passes Remote", () => {
    const jobs = [makeJob({ location: "Remote" })];
    expect(filterByLocation(jobs)).toHaveLength(1);
  });

  it("passes Hybrid", () => {
    const jobs = [makeJob({ location: "Hybrid - San Francisco" })];
    expect(filterByLocation(jobs)).toHaveLength(1);
  });

  it("passes remote case-insensitive", () => {
    const jobs = [makeJob({ location: "REMOTE - US" })];
    expect(filterByLocation(jobs)).toHaveLength(1);
  });

  it("passes partial match (location contains SF)", () => {
    const jobs = [makeJob({ location: "SF Bay Area" })];
    expect(filterByLocation(jobs)).toHaveLength(1);
  });

  it("rejects New York", () => {
    const jobs = [makeJob({ location: "New York, NY" })];
    expect(filterByLocation(jobs)).toHaveLength(0);
  });

  it("rejects London", () => {
    const jobs = [makeJob({ location: "London, UK" })];
    expect(filterByLocation(jobs)).toHaveLength(0);
  });

  it("rejects Austin", () => {
    const jobs = [makeJob({ location: "Austin, TX" })];
    expect(filterByLocation(jobs)).toHaveLength(0);
  });
});

describe("parseSalary", () => {
  it("parses $350,000", () => {
    expect(parseSalary("$350,000")).toBe(350_000);
  });

  it("parses $350K", () => {
    expect(parseSalary("$350K")).toBe(350_000);
  });

  it("parses $350k/yr", () => {
    expect(parseSalary("$350k/yr")).toBe(350_000);
  });

  it("parses range 350K-400K (uses upper bound)", () => {
    expect(parseSalary("350K-400K")).toBe(400_000);
  });

  it("parses range $300,000-$400,000 (uses upper bound)", () => {
    expect(parseSalary("$300,000-$400,000")).toBe(400_000);
  });

  it("returns null for unparseable string", () => {
    expect(parseSalary("competitive")).toBeNull();
  });
});

describe("filterBySalary", () => {
  it("passes jobs with salary at threshold ($350,000)", () => {
    const jobs = [makeJob({ salary: "$350,000" })];
    expect(filterBySalary(jobs)).toHaveLength(1);
  });

  it("passes jobs with salary above threshold ($400K)", () => {
    const jobs = [makeJob({ salary: "$400K" })];
    expect(filterBySalary(jobs)).toHaveLength(1);
  });

  it("rejects jobs with salary below threshold ($300,000)", () => {
    const jobs = [makeJob({ salary: "$300,000" })];
    expect(filterBySalary(jobs)).toHaveLength(0);
  });

  it("rejects jobs with salary below threshold ($200K)", () => {
    const jobs = [makeJob({ salary: "$200K" })];
    expect(filterBySalary(jobs)).toHaveLength(0);
  });

  it("passes jobs with no salary listed", () => {
    const jobs = [makeJob()];
    expect(filterBySalary(jobs)).toHaveLength(1);
  });

  it("passes jobs with unparseable salary", () => {
    const jobs = [makeJob({ salary: "competitive" })];
    expect(filterBySalary(jobs)).toHaveLength(1);
  });

  it("uses upper bound for salary range (350K-400K passes)", () => {
    const jobs = [makeJob({ salary: "350K-400K" })];
    expect(filterBySalary(jobs)).toHaveLength(1);
  });

  it("rejects range where upper bound is below threshold (200K-300K)", () => {
    const jobs = [makeJob({ salary: "200K-300K" })];
    expect(filterBySalary(jobs)).toHaveLength(0);
  });
});
