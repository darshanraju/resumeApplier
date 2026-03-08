import dotenv from "dotenv";

dotenv.config();

export interface Config {
  anthropicApiKey: string;
  telegramBotToken: string;
  telegramChatId: string;
  databasePath: string;
  resumeFrontendPath: string;
  resumeFullstackPath: string;
  dryRun: boolean;
}

export function loadConfig(): Config {
  return {
    anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
    telegramChatId: process.env.TELEGRAM_CHAT_ID ?? "",
    databasePath: process.env.DATABASE_PATH ?? "./jobs.db",
    resumeFrontendPath: process.env.RESUME_FRONTEND_PATH ?? "",
    resumeFullstackPath: process.env.RESUME_FULLSTACK_PATH ?? "",
    dryRun: process.env.DRY_RUN === "true",
  };
}
