import { describe, it, expect } from "vitest";
import { filterByRole } from "./filter.js";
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
