import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { FileSessionStore } from "../../src/forum/session-store.js";

describe("FileSessionStore", () => {
  const dir = mkdtempSync(join(tmpdir(), "mcgl-session-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const owner = { baseUrl: "https://forum.example", login: "Capri" };

  test("saves and loads, creating the directory", () => {
    const path = join(dir, "nested", "session.json");
    new FileSessionStore(path, owner).save({ nick: "Capri", sessionId: "abc123" });
    expect(new FileSessionStore(path, owner).load()).toEqual({ nick: "Capri", sessionId: "abc123" });
  });

  test("ignores another account's session, a broken file and a missing one", () => {
    const path = join(dir, "other", "session.json");
    const store = new FileSessionStore(path, owner);
    expect(store.load()).toBeUndefined();

    store.save({ nick: "Capri", sessionId: "abc123" });
    expect(new FileSessionStore(path, { ...owner, login: "Other" }).load()).toBeUndefined();

    writeFileSync(path, "{broken");
    expect(store.load()).toBeUndefined();
  });
});
