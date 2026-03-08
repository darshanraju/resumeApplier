import { describe, it, expect, vi, beforeEach } from "vitest";
import { scrapeGreenhouse } from "./greenhouse.js";

const mockJobs = [
  {
    id: 12345,
    title: "Senior Software Engineer",
    location: { name: "San Francisco, CA" },
    absolute_url: "https://boards.greenhouse.io/acme/jobs/12345",
  },
  {
    id: 67890,
    title: "Frontend Engineer",
    location: { name: "Remote" },
    absolute_url: "https://boards.greenhouse.io/acme/jobs/67890",
  },
];

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("scrapeGreenhouse", () => {
  it("returns structured JobListing objects from a board", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ jobs: mockJobs, meta: { total: 2 } }), {
        status: 200,
      }),
    );

    const listings = await scrapeGreenhouse([
      "https://boards.greenhouse.io/acme",
    ]);

    expect(listings).toHaveLength(2);
    expect(listings[0]).toEqual({
      jobId: "12345",
      platform: "greenhouse",
      company: "acme",
      title: "Senior Software Engineer",
      location: "San Francisco, CA",
      url: "https://boards.greenhouse.io/acme/jobs/12345",
    });
    expect(listings[1]).toEqual({
      jobId: "67890",
      platform: "greenhouse",
      company: "acme",
      title: "Frontend Engineer",
      location: "Remote",
      url: "https://boards.greenhouse.io/acme/jobs/67890",
    });
  });

  it("handles pagination across multiple pages", async () => {
    const page1Jobs = Array.from({ length: 100 }, (_, i) => ({
      id: i,
      title: `Job ${i}`,
      location: { name: "NYC" },
      absolute_url: `https://boards.greenhouse.io/bigcorp/jobs/${i}`,
    }));
    const page2Jobs = [
      {
        id: 200,
        title: "Job 200",
        location: { name: "Remote" },
        absolute_url: "https://boards.greenhouse.io/bigcorp/jobs/200",
      },
    ];

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ jobs: page1Jobs, meta: { total: 101 } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ jobs: page2Jobs, meta: { total: 101 } }),
          { status: 200 },
        ),
      );

    const listings = await scrapeGreenhouse([
      "https://boards.greenhouse.io/bigcorp",
    ]);

    expect(listings).toHaveLength(101);
    expect(listings[100]).toEqual({
      jobId: "200",
      platform: "greenhouse",
      company: "bigcorp",
      title: "Job 200",
      location: "Remote",
      url: "https://boards.greenhouse.io/bigcorp/jobs/200",
    });
  });

  it("gracefully handles network errors and returns partial results", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    vi.spyOn(globalThis, "fetch")
      // First board succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ jobs: [mockJobs[0]], meta: { total: 1 } }),
          { status: 200 },
        ),
      )
      // Second board fails
      .mockRejectedValueOnce(new Error("Network timeout"));

    const listings = await scrapeGreenhouse([
      "https://boards.greenhouse.io/goodco",
      "https://boards.greenhouse.io/badco",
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

    const listings = await scrapeGreenhouse([
      "https://boards.greenhouse.io/nonexistent",
    ]);

    expect(listings).toHaveLength(0);
    expect(warnSpy).toHaveBeenCalled();
  });

  it("handles multiple board URLs", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ jobs: [mockJobs[0]], meta: { total: 1 } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ jobs: [mockJobs[1]], meta: { total: 1 } }),
          { status: 200 },
        ),
      );

    const listings = await scrapeGreenhouse([
      "https://boards.greenhouse.io/company1",
      "https://boards.greenhouse.io/company2",
    ]);

    expect(listings).toHaveLength(2);
    expect(listings[0].company).toBe("company1");
    expect(listings[1].company).toBe("company2");
  });

  it("handles board URL with trailing slash", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ jobs: [mockJobs[0]], meta: { total: 1 } }),
        { status: 200 },
      ),
    );

    const listings = await scrapeGreenhouse([
      "https://boards.greenhouse.io/acme/",
    ]);

    expect(listings).toHaveLength(1);
    expect(listings[0].company).toBe("acme");
  });
});
