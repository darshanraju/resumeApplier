import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import pdfParse from "pdf-parse";
import type { Config } from "./config.js";

export interface ExperienceEntry {
  company: string;
  title: string;
  dates: string;
  bullets: string[];
}

export interface TailoredResume {
  contactInfo: string;
  summary: string | null;
  experience: ExperienceEntry[];
  education: string;
  skills: string;
}

export async function extractPdfText(filePath: string): Promise<string> {
  const buffer = fs.readFileSync(filePath);
  const data = await pdfParse(buffer);
  return data.text;
}

export function selectResumePath(config: Config, roleTitle: string): string {
  const lower = roleTitle.toLowerCase();
  if (
    lower.includes("frontend") ||
    lower.includes("front end") ||
    lower.includes("front-end")
  ) {
    return config.resumeFrontendPath;
  }
  return config.resumeFullstackPath;
}

const TAILOR_SYSTEM_PROMPT = `You are a professional resume tailoring assistant. Given a base resume and a job description, rewrite ONLY the bullet points under each work experience role to better match the job description's keywords, priorities, and requirements.

RULES:
1. NEVER modify contact information (name, email, phone, LinkedIn, etc.)
2. NEVER modify company names, job titles, or dates
3. NEVER modify education section
4. NEVER change the overall structure or add/remove sections
5. ONLY rewrite the bullet points under each work experience entry
6. Mirror keywords and priorities from the job description
7. Keep the same number of bullet points per role
8. Maintain truthfulness - only rephrase and emphasize, don't fabricate experience

Return the result as a JSON object with this exact structure:
{
  "contactInfo": "exact contact info from the original resume as a single string",
  "summary": "summary/objective if present, otherwise null",
  "experience": [
    {
      "company": "exact company name",
      "title": "exact job title",
      "dates": "exact date range",
      "bullets": ["tailored bullet 1", "tailored bullet 2"]
    }
  ],
  "education": "exact education section text",
  "skills": "exact skills section text"
}

Return ONLY the JSON object, no markdown formatting or additional text.`;

export async function tailorResume(
  config: Config,
  resumeText: string,
  jobDescription: string,
  jobTitle: string,
  company: string,
): Promise<TailoredResume> {
  const client = new Anthropic({ apiKey: config.anthropicApiKey });

  const response = await client.messages.create({
    model: "claude-sonnet-4-0",
    max_tokens: 4096,
    system: TAILOR_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `BASE RESUME:\n${resumeText}\n\nJOB DESCRIPTION:\nTitle: ${jobTitle} at ${company}\n${jobDescription}`,
      },
    ],
  });

  const textBlock = response.content.find(
    (block): block is Anthropic.TextBlock => block.type === "text",
  );
  if (!textBlock) {
    throw new Error("No text response from Claude API");
  }

  let jsonText = textBlock.text.trim();
  // Strip markdown code fences if present
  if (jsonText.startsWith("```")) {
    jsonText = jsonText.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
  }

  return JSON.parse(jsonText) as TailoredResume;
}
