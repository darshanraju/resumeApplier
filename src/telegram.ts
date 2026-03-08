import * as fs from "node:fs";
import * as path from "node:path";
import type { Config } from "./config.js";

export type ApprovalResult = "approved" | "rejected" | "timed_out";

export interface JobInfo {
  title: string;
  company: string;
  location: string;
  salary?: string;
  url: string;
}

export function formatJobMessage(job: JobInfo): string {
  const lines = [
    `*${job.title}*`,
    `Company: ${job.company}`,
    `Location: ${job.location}`,
  ];

  if (job.salary) {
    lines.push(`Salary: ${job.salary}`);
  }

  lines.push(`[View Job](${job.url})`);

  return lines.join("\n");
}

export async function sendNotification(
  config: Config,
  message: string,
): Promise<void> {
  const url = `https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: config.telegramChatId,
      text: message,
      parse_mode: "Markdown",
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `Telegram API error (${response.status}): ${body}`,
    );
  }
}

export function formatApprovalCaption(job: JobInfo): string {
  const lines = [
    `📋 *Approval Request*`,
    ``,
    `*${job.title}*`,
    `Company: ${job.company}`,
    `Location: ${job.location}`,
  ];

  if (job.salary) {
    lines.push(`Salary: ${job.salary}`);
  }

  lines.push(`[View Job](${job.url})`);
  lines.push(``);
  lines.push(`Please review the attached resume and approve or reject.`);

  return lines.join("\n");
}

export async function sendApprovalRequest(
  config: Config,
  job: JobInfo,
  pdfPath: string,
): Promise<number> {
  const url = `https://api.telegram.org/bot${config.telegramBotToken}/sendDocument`;

  const caption = formatApprovalCaption(job);
  const fileName = path.basename(pdfPath);
  const fileBuffer = fs.readFileSync(pdfPath);
  const blob = new Blob([fileBuffer], { type: "application/pdf" });

  const formData = new FormData();
  formData.append("chat_id", config.telegramChatId);
  formData.append("document", blob, fileName);
  formData.append("caption", caption);
  formData.append("parse_mode", "Markdown");
  formData.append(
    "reply_markup",
    JSON.stringify({
      inline_keyboard: [
        [
          { text: "✅ Approve", callback_data: "approve" },
          { text: "❌ Reject", callback_data: "reject" },
        ],
      ],
    }),
  );

  const response = await fetch(url, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Telegram sendDocument error (${response.status}): ${body}`);
  }

  const data = (await response.json()) as {
    result: { message_id: number };
  };
  return data.result.message_id;
}

const APPROVAL_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 hours
const POLL_INTERVAL_MS = 3000; // 3 seconds

export async function waitForApproval(
  config: Config,
  messageId: number,
  timeoutMs: number = APPROVAL_TIMEOUT_MS,
): Promise<ApprovalResult> {
  const deadline = Date.now() + timeoutMs;
  let offset = 0;

  while (Date.now() < deadline) {
    const url = `https://api.telegram.org/bot${config.telegramBotToken}/getUpdates`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        offset,
        timeout: 5,
        allowed_updates: ["callback_query"],
      }),
    });

    if (!response.ok) {
      await sleep(POLL_INTERVAL_MS);
      continue;
    }

    const data = (await response.json()) as {
      result: Array<{
        update_id: number;
        callback_query?: {
          id: string;
          data: string;
          message?: { message_id: number };
        };
      }>;
    };

    for (const update of data.result) {
      offset = update.update_id + 1;

      const cq = update.callback_query;
      if (
        cq &&
        cq.message?.message_id === messageId &&
        (cq.data === "approve" || cq.data === "reject")
      ) {
        // Acknowledge the callback query
        await answerCallbackQuery(config, cq.id, cq.data === "approve" ? "Approved!" : "Rejected.");

        return cq.data === "approve" ? "approved" : "rejected";
      }
    }

    await sleep(POLL_INTERVAL_MS);
  }

  return "timed_out";
}

async function answerCallbackQuery(
  config: Config,
  callbackQueryId: string,
  text: string,
): Promise<void> {
  const url = `https://api.telegram.org/bot${config.telegramBotToken}/answerCallbackQuery`;

  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text,
    }),
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
