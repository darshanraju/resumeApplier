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
  applicantFirstName: string;
  applicantLastName: string;
  applicantEmail: string;
  applicantPhone: string;
  applicantLinkedin: string;
  applicantCurrentCompany: string;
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
    applicantFirstName: process.env.APPLICANT_FIRST_NAME ?? "",
    applicantLastName: process.env.APPLICANT_LAST_NAME ?? "",
    applicantEmail: process.env.APPLICANT_EMAIL ?? "",
    applicantPhone: process.env.APPLICANT_PHONE ?? "",
    applicantLinkedin: process.env.APPLICANT_LINKEDIN ?? "",
    applicantCurrentCompany: process.env.APPLICANT_CURRENT_COMPANY ?? "",
  };
}
