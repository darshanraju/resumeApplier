import { describe, it, expect, vi, beforeEach } from "vitest";
import { scrapeLever } from "./lever.js";

const mockJobs = [
  {
    id: "abc-123-def",
    text: "Senior Full Stack Engineer",
    categories: {
      location: "San Francisco, CA",
      team: "Engineering",
      commitment: "Full-time",
    },
    hostedUrl: "https://jobs.lever.co/openai/abc-123-def",
  },
  {
    id: "ghi-456-jkl",
    text: "Frontend Engineer",
    categories: {
      location: "Remote",
      team: "Engineering",
      commitment: "Full-time",
    },
    hostedUrl: "https://jobs.lever.co/openai/ghi-456-jkl",
  },
];

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("scrapeLever", () => {
  it("returns structured JobListing objects from a board", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(mockJobs), { status: 200 }),
    );

    const listings = await scrapeLever(["https://jobs.lever.co/openai"]);

    expect(listings).toHaveLength(2);
    expect(listings[0]).toEqual({
      jobId: "abc-123-def",
      platform: "lever",
      company: "openai",
      title: "Senior Full Stack Engineer",
      location: "San Francisco, CA",
      url: "https://jobs.lever.co/openai/abc-123-def",
    });
    expect(listings[1]).toEqual({
      jobId: "ghi-456-jkl",
      platform: "lever",
      company: "openai",
      title: "Frontend Engineer",
      location: "Remote",
      url: "https://jobs.lever.co/openai/ghi-456-jkl",
    });
  });

  it("uses the Lever JSON API endpoint", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([]), { status: 200 }),
    );

    await scrapeLever(["https://jobs.lever.co/openai"]);

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.lever.co/v0/postings/openai?mode=json",
    );
  });

  it("gracefully handles network errors and returns partial results", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify([mockJobs[0]]), { status: 200 }),
      )
      .mockRejectedValueOnce(new Error("Network timeout"));

    const listings = await scrapeLever([
      "https://jobs.lever.co/goodco",
      "https://jobs.lever.co/badco",
    ]);

    expect(listings).toHaveLength(1);
    expect(listings[0].company).toBe("goodco");
    expect(warnSpy).toHaveBeenCalled();
  });

  it("handles API error responses gracefully", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Not Found", { status: 404 }),
    );

    const listings = await scrapeLever([
      "https://jobs.lever.co/nonexistent",
    ]);

    expect(listings).toHaveLength(0);
    expect(warnSpy).toHaveBeenCalled();
  });

  it("handles multiple board URLs", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify([mockJobs[0]]), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([mockJobs[1]]), { status: 200 }),
      );

    const listings = await scrapeLever([
      "https://jobs.lever.co/company1",
      "https://jobs.lever.co/company2",
    ]);

    expect(listings).toHaveLength(2);
    expect(listings[0].company).toBe("company1");
    expect(listings[1].company).toBe("company2");
  });

  it("handles board URL with trailing slash", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([mockJobs[0]]), { status: 200 }),
    );

    const listings = await scrapeLever(["https://jobs.lever.co/openai/"]);

    expect(listings).toHaveLength(1);
    expect(listings[0].company).toBe("openai");
  });
});
