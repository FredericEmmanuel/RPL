import dotenv from "dotenv";
import path from "node:path";
import { createServer } from "node:http";

// Must load before other modules read process.env.
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

import app from "./app";
import { initializeLogger, writeLog } from "./logger";
import { setupChatRealtime } from "./chat-realtime";

const port = Number(process.env.API_PORT ?? 3001);

async function startServer(): Promise<void> {
  await initializeLogger();
  const httpServer = createServer(app);
  setupChatRealtime(httpServer);
  httpServer.listen(port, () => {
    void writeLog({
      level: "info",
      event: "api.started"
    }).catch(() => {
      console.error("Gagal menyimpan log diagnostik ke logs/studybuddy-api.log.");
    });
    console.log(`StudyBuddy API berjalan di http://localhost:${port}`);
  });
}

startServer().catch(() => {
  console.error("API gagal dimulai karena direktori log tidak dapat disiapkan.");
  process.exitCode = 1;
});
