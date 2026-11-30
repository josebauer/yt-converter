import "dotenv/config";
import app from "./app.js";

import {
  startCleanupService,
  cleanupAbandonedSources,
} from "./services/cleanupService.js";

import { stopConversionQueue } from "./services/conversionQueueService.js";

import { getActiveConversions } from "./services/conversionLimitsService.js";

const PORT = Number(process.env.PORT || 3333);

async function startServer(): Promise<void> {
  try {
    await cleanupAbandonedSources();

    const server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`Servidor rodando na porta ${PORT}`);
    });

    const cleanupInterval = startCleanupService();

    let isShuttingDown = false;

    async function shutdown(signal: string): Promise<void> {
      if (isShuttingDown) {
        return;
      }

      isShuttingDown = true;

      console.log(`[Server] Recebido ${signal}. Encerrando...`);

      stopConversionQueue();

      clearInterval(cleanupInterval);

      let serverClosed = false;

      server.close(() => {
        serverClosed = true;
      });

      const deadline = Date.now() + 25000;

      while (
        (!serverClosed || getActiveConversions() > 0) &&
        Date.now() < deadline
      ) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      if (!serverClosed || getActiveConversions() > 0) {
        console.warn("[Server] Tempo de encerramento excedido.");
        process.exit(1);
      }

      console.log("[Server] Encerrado com sucesso.");

      process.exit(0);
    }

    process.on("SIGTERM", () => {
      void shutdown("SIGTERM");
    });

    process.on("SIGINT", () => {
      void shutdown("SIGINT");
    });
  } catch (error) {
    console.error("Erro ao iniciar servidor:", error);

    process.exit(1);
  }
}

void startServer();
