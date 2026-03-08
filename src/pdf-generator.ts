import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fs from "fs";
import os from "os";
import path from "path";
import type { TailoredResume } from "./tailor.js";

const PAGE_WIDTH = 612; // Letter size
const PAGE_HEIGHT = 792;
const MARGIN_LEFT = 50;
const MARGIN_RIGHT = 50;
const MARGIN_TOP = 50;
const MARGIN_BOTTOM = 50;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

const FONT_SIZE_NAME = 18;
const FONT_SIZE_SECTION_HEADER = 12;
const FONT_SIZE_BODY = 10;
const FONT_SIZE_SMALL = 9;
const LINE_HEIGHT = 14;
const SECTION_GAP = 16;
const SUBSECTION_GAP = 8;

interface DrawContext {
  doc: PDFDocument;
  fontRegular: Awaited<ReturnType<PDFDocument["embedFont"]>>;
  fontBold: Awaited<ReturnType<PDFDocument["embedFont"]>>;
  y: number;
  page: ReturnType<PDFDocument["addPage"]>;
}

function ensureSpace(ctx: DrawContext, needed: number): void {
  if (ctx.y - needed < MARGIN_BOTTOM) {
    ctx.page = ctx.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    ctx.y = PAGE_HEIGHT - MARGIN_TOP;
  }
}

function wrapText(
  text: string,
  font: DrawContext["fontRegular"],
  fontSize: number,
  maxWidth: number,
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const width = font.widthOfTextAtSize(testLine, fontSize);
    if (width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

function drawText(
  ctx: DrawContext,
  text: string,
  fontSize: number,
  font: DrawContext["fontRegular"],
  options?: { indent?: number; color?: ReturnType<typeof rgb> },
): void {
  const indent = options?.indent ?? 0;
  const color = options?.color ?? rgb(0, 0, 0);
  const maxWidth = CONTENT_WIDTH - indent;
  const lines = wrapText(text, font, fontSize, maxWidth);

  for (const line of lines) {
    ensureSpace(ctx, LINE_HEIGHT);
    ctx.page.drawText(line, {
      x: MARGIN_LEFT + indent,
      y: ctx.y,
      size: fontSize,
      font,
      color,
    });
    ctx.y -= LINE_HEIGHT;
  }
}

function drawSectionHeader(ctx: DrawContext, title: string): void {
  ensureSpace(ctx, SECTION_GAP + LINE_HEIGHT + 2);
  ctx.y -= SECTION_GAP;

  // Draw section title
  ctx.page.drawText(title.toUpperCase(), {
    x: MARGIN_LEFT,
    y: ctx.y,
    size: FONT_SIZE_SECTION_HEADER,
    font: ctx.fontBold,
    color: rgb(0, 0, 0),
  });
  ctx.y -= 2;

  // Draw horizontal line under header
  ctx.page.drawLine({
    start: { x: MARGIN_LEFT, y: ctx.y },
    end: { x: PAGE_WIDTH - MARGIN_RIGHT, y: ctx.y },
    thickness: 0.5,
    color: rgb(0.3, 0.3, 0.3),
  });
  ctx.y -= LINE_HEIGHT;
}

export async function generateResumePdf(
  resume: TailoredResume,
  company: string,
  role: string,
): Promise<string> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const ctx: DrawContext = {
    doc,
    fontRegular,
    fontBold,
    y: PAGE_HEIGHT - MARGIN_TOP,
    page,
  };

  // Contact Info
  const contactLines = resume.contactInfo
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (contactLines.length > 0) {
    // First line is the name — draw centered and larger
    const name = contactLines[0];
    const nameWidth = fontBold.widthOfTextAtSize(name, FONT_SIZE_NAME);
    ctx.page.drawText(name, {
      x: (PAGE_WIDTH - nameWidth) / 2,
      y: ctx.y,
      size: FONT_SIZE_NAME,
      font: fontBold,
      color: rgb(0, 0, 0),
    });
    ctx.y -= FONT_SIZE_NAME + 4;

    // Remaining contact lines centered
    for (let i = 1; i < contactLines.length; i++) {
      const line = contactLines[i];
      const lineWidth = fontRegular.widthOfTextAtSize(line, FONT_SIZE_SMALL);
      ensureSpace(ctx, LINE_HEIGHT);
      ctx.page.drawText(line, {
        x: (PAGE_WIDTH - lineWidth) / 2,
        y: ctx.y,
        size: FONT_SIZE_SMALL,
        font: fontRegular,
        color: rgb(0.2, 0.2, 0.2),
      });
      ctx.y -= LINE_HEIGHT;
    }
  }

  // Summary
  if (resume.summary) {
    drawSectionHeader(ctx, "Summary");
    drawText(ctx, resume.summary, FONT_SIZE_BODY, fontRegular);
  }

  // Experience
  if (resume.experience.length > 0) {
    drawSectionHeader(ctx, "Experience");
    for (const entry of resume.experience) {
      ensureSpace(ctx, SUBSECTION_GAP + LINE_HEIGHT * 2);
      ctx.y -= SUBSECTION_GAP;

      // Company and title
      drawText(
        ctx,
        `${entry.title} — ${entry.company}`,
        FONT_SIZE_BODY,
        fontBold,
      );

      // Dates
      drawText(ctx, entry.dates, FONT_SIZE_SMALL, fontRegular, {
        color: rgb(0.4, 0.4, 0.4),
      });

      // Bullets
      for (const bullet of entry.bullets) {
        drawText(ctx, `•  ${bullet}`, FONT_SIZE_BODY, fontRegular, {
          indent: 10,
        });
      }
    }
  }

  // Education
  if (resume.education) {
    drawSectionHeader(ctx, "Education");
    const eduLines = resume.education
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of eduLines) {
      drawText(ctx, line, FONT_SIZE_BODY, fontRegular);
    }
  }

  // Skills
  if (resume.skills) {
    drawSectionHeader(ctx, "Skills");
    const skillLines = resume.skills
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of skillLines) {
      drawText(ctx, line, FONT_SIZE_BODY, fontRegular);
    }
  }

  // Save to temp directory
  const pdfBytes = await doc.save();
  const sanitize = (s: string) => s.replace(/[^a-zA-Z0-9]/g, "_");
  const filename = `Darshan_Raju_${sanitize(company)}_${sanitize(role)}.pdf`;
  const outputDir = path.join(os.tmpdir(), "job-application-agent");
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, filename);
  fs.writeFileSync(outputPath, pdfBytes);

  return outputPath;
}
