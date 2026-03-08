import { loadConfig } from "./config.js";
import { initDatabase } from "./database.js";
import { runPipeline } from "./pipeline.js";

async function main() {
  const config = loadConfig();
  console.log("Configuration loaded.");
  console.log(`Dry run mode: ${config.dryRun ? "ON" : "OFF"}`);

  const db = initDatabase(config);
  console.log("Database initialized.");

  try {
    const stats = await runPipeline(config, db);
    console.log(
      `\nRun complete. Applied: ${stats.applied}, Rejected: ${stats.rejected}, Skipped (duplicate): ${stats.skippedDuplicate}, Errors: ${stats.errors}`,
    );
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
