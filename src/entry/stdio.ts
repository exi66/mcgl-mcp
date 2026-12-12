#!/usr/bin/env node
/**
 * Локальный режим: MCP-клиент запускает процесс и общается через stdin/stdout.
 * Креды игрока берутся из env (FORUM_LOGIN / FORUM_PASSWORD), которые пользователь
 * сам прописывает в конфиге клиента. Без них доступны только публичные инструменты.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadForumEnv, loadPlayerCredentials, loadSessionFile } from "../env.js";
import { ForumHttp } from "../forum/http.js";
import { PlayerSession } from "../forum/player-session.js";
import { ForumReader } from "../forum/reader.js";
import { RateLimiter } from "../forum/rate-limiter.js";
import { FileSessionStore, defaultSessionPath } from "../forum/session-store.js";
import { createLogger } from "../logger.js";
import { createMcpServer } from "../mcp/server.js";

const logger = createLogger("stdio");

async function main(): Promise<void> {
  const forumEnv = loadForumEnv();
  const credentials = loadPlayerCredentials();
  const http = new ForumHttp(forumEnv, new RateLimiter(forumEnv.minIntervalMs));

  if (!credentials) {
    await createMcpServer({ reader: new ForumReader(http) }).connect(new StdioServerTransport());
    logger.info("Started with public tools only (FORUM_LOGIN/FORUM_PASSWORD not set)");
    return;
  }

  const owner = { baseUrl: forumEnv.baseUrl, login: credentials.login };
  const sessionFile = loadSessionFile();
  const store =
    sessionFile === "off" ? undefined : new FileSessionStore(sessionFile ?? defaultSessionPath(owner), owner);
  // Вход — при первом обращении к форуму, а не при старте: клиенты запускают сервер часто.
  const session = new PlayerSession(http, credentials, store);
  await createMcpServer({ reader: new ForumReader(http, session), session }).connect(new StdioServerTransport());
  logger.info(`Started with player tools for login "${credentials.login}"`);
}

main().catch((error) => {
  logger.error("Fatal", error);
  process.exit(1);
});
