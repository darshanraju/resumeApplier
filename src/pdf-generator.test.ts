import { describe, it, expect, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import { generateResumePdf } from "./pdf-generator.js";
import type { TailoredResume } from "./tailor.js";

const sampleResume: TailoredResume = {
  contactInfo: "Darshan Raju\ndarshan@example.com | (555) 123-4567 | linkedin.com/in/darshan",
  summary: "Experienced full-stack engineer with expertise in React, Node.js, and cloud infrastructure.",
  experience: [
    {
      company: "Acme Corp",
      title: "Senior Software Engineer",
      dates: "Jan 2022 — Present",
      bullets: [
        "Led migration of monolithic app to microservices architecture, reducing deploy time by 60%",
        "Built real-time data pipeline processing 10M events/day using Kafka and Node.js",
      ],
    },
    {
      company: "StartupCo",
      title: "Software Engineer",
      dates: "Jun 2019 — Dec 2021",
      bullets: [
        "Developed React-based dashboard used by 500+ enterprise customers",
        "Implemented CI/CD pipeline reducing release cycle from 2 weeks to 1 day",
        "Mentored 3 junior engineers and led code review practices",
      ],
    },
  ],
  education: "B.S. Computer Science, UC Berkeley, 2019",
  skills: "TypeScript, React, Node.js, PostgreSQL, AWS, Docker, Kubernetes",
};

const generatedFiles: string[] = [];

afterEach(() => {
  for (const f of generatedFiles) {
    try {
      fs.unlinkSync(f);
    } catch {
      // ignore
    }
  }
  generatedFiles.length = 0;
});

describe("generateResumePdf", () => {
  it("generates a PDF file at the expected path", async () => {
    const outputPath = await generateResumePdf(sampleResume, "Anthropic", "Senior Full Stack Engineer");
    generatedFiles.push(outputPath);

    expect(fs.existsSync(outputPath)).toBe(true);
    expect(outputPath).toContain("Darshan_Raju_Anthropic_Senior_Full_Stack_Engineer.pdf");
  });

  it("saves to temp directory", async () => {
    const outputPath = await generateResumePdf(sampleResume, "OpenAI", "Frontend Engineer");
    generatedFiles.push(outputPath);

    const expectedDir = path.join(os.tmpdir(), "job-application-agent");
    expect(outputPath.startsWith(expectedDir)).toBe(true);
  });

  it("generates a valid PDF (starts with %PDF header)", async () => {
    const outputPath = await generateResumePdf(sampleResume, "Netflix", "Staff Engineer");
    generatedFiles.push(outputPath);

    const content = fs.readFileSync(outputPath);
    const header = content.subarray(0, 5).toString("ascii");
    expect(header).toBe("%PDF-");
  });

  it("sanitizes company and role names in filename", async () => {
    const outputPath = await generateResumePdf(sampleResume, "Some/Corp!", "Full-Stack Dev");
    generatedFiles.push(outputPath);

    const filename = path.basename(outputPath);
    expect(filename).toBe("Darshan_Raju_Some_Corp__Full_Stack_Dev.pdf");
    expect(filename).not.toMatch(/[^a-zA-Z0-9_.]/);
  });

  it("handles resume with no summary", async () => {
    const noSummary: TailoredResume = { ...sampleResume, summary: null };
    const outputPath = await generateResumePdf(noSummary, "Databricks", "SWE");
    generatedFiles.push(outputPath);

    expect(fs.existsSync(outputPath)).toBe(true);
    const content = fs.readFileSync(outputPath);
    expect(content.length).toBeGreaterThan(0);
  });

  it("handles resume with many bullets (multi-page)", async () => {
    const manyBullets: TailoredResume = {
      ...sampleResume,
      experience: Array.from({ length: 10 }, (_, i) => ({
        company: `Company ${i + 1}`,
        title: `Engineer ${i + 1}`,
        dates: `202${i} — Present`,
        bullets: Array.from(
          { length: 8 },
          (_, j) =>
            `Achievement ${j + 1}: Built scalable systems handling millions of requests per day with advanced observability and monitoring capabilities`,
        ),
      })),
    };
    const outputPath = await generateResumePdf(manyBullets, "BigCorp", "Engineer");
    generatedFiles.push(outputPath);

    expect(fs.existsSync(outputPath)).toBe(true);
    const content = fs.readFileSync(outputPath);
    expect(content.length).toBeGreaterThan(0);
  });

  it("generates non-empty PDF with expected content structure", async () => {
    const outputPath = await generateResumePdf(sampleResume, "TestCo", "Dev");
    generatedFiles.push(outputPath);

    // PDF should be reasonably sized (at least a few KB for a resume)
    const stats = fs.statSync(outputPath);
    expect(stats.size).toBeGreaterThan(1000);
  });
});
