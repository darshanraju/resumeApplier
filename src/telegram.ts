import type { Config } from "./config.js";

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
