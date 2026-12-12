import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createLogger } from "../logger.js";

const logger = createLogger("session-store");

export interface StoredSession {
  /** Ник на форуме. */
  nick: string;
  /** Значение куки PHPSESSID. */
  sessionId: string;
}

export interface SessionStore {
  load(): StoredSession | undefined;
  save(session: StoredSession): void;
}

/**
 * Сессия в файле: переживает перезапуск процесса, чтобы не входить на форум
 * при каждом запуске. Пароля в файле нет, но кука даёт доступ к аккаунту,
 * поэтому права 0600 (в Windows файл защищён профилем пользователя).
 *
 * Ошибки чтения и записи не мешают работе: без файла сервер просто войдёт заново.
 */
export class FileSessionStore implements SessionStore {
  constructor(
    readonly path: string,
    /** Чья сессия: чужую (другой аккаунт или адрес форума) не берём. */
    private readonly owner: { baseUrl: string; login: string },
  ) {}

  load(): StoredSession | undefined {
    try {
      const data = JSON.parse(readFileSync(this.path, "utf8")) as Record<string, unknown>;
      const { baseUrl, login, nick, sessionId } = data;
      if (baseUrl !== this.owner.baseUrl || login !== this.owner.login) return undefined;
      // Значение уходит в заголовок Cookie — лишних символов быть не должно.
      if (typeof nick !== "string" || typeof sessionId !== "string" || !/^[\w,-]+$/.test(sessionId)) return undefined;
      return { nick, sessionId };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") logger.warn("Cannot read the saved session");
      return undefined;
    }
  }

  save(session: StoredSession): void {
    try {
      mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 });
      // Через временный файл: параллельный процесс не должен прочитать половину.
      const temp = `${this.path}.${process.pid}.tmp`;
      writeFileSync(temp, JSON.stringify({ ...this.owner, ...session }), { mode: 0o600 });
      renameSync(temp, this.path);
    } catch (error) {
      logger.warn(`Cannot save the session: ${(error as Error).message}`);
    }
  }
}

/** %LOCALAPPDATA%\mcgl-mcp в Windows, ~/.local/state/mcgl-mcp в остальных; у каждого аккаунта свой файл. */
export function defaultSessionPath(owner: { baseUrl: string; login: string }): string {
  const root =
    process.platform === "win32"
      ? process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local")
      : process.env.XDG_STATE_HOME || join(homedir(), ".local", "state");
  const id = createHash("sha256").update(`${owner.baseUrl}\n${owner.login}`).digest("hex").slice(0, 12);
  return join(root, "mcgl-mcp", `session-${id}.json`);
}
