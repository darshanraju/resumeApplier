import { loadConfig } from "./config.js";
import { initDatabase } from "./database.js";

function main() {
  const config = loadConfig();
  console.log("Configuration loaded.");
  console.log(`Dry run mode: ${config.dryRun ? "ON" : "OFF"}`);

  const db = initDatabase(config);
  console.log("Database initialized.");

  db.close();
  console.log("Done.");
}

main();
