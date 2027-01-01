import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, describe, expect, it } from "vitest";

import { acquireLock } from "../scripts/sim/lock.ts";

const folder = mkdtempSync(join(tmpdir(), "voltswarm-lock-test-"));
const path = join(folder, "sim.lock");

afterEach(() => rmSync(path, { force: true }));
afterAll(() => rmSync(folder, { recursive: true }));

const never = (): never => {
  throw new Error("waited, though the lock was free");
};

describe("the lock that lets one simulation play at a time", () => {
  it("holds our process id until it is given back", async () => {
    const release = await acquireLock(path, never);
    expect(readFileSync(path, "utf8")).toBe(String(process.pid));
    release();
    expect(existsSync(path)).toBe(false);
  });

  it("is not blocked by one left by a process that no longer runs", async () => {
    const gone = spawnSync(process.execPath, ["-e", ""]).pid;
    writeFileSync(path, String(gone));
    const release = await acquireLock(path, never);
    expect(readFileSync(path, "utf8")).toBe(String(process.pid));
    release();
  });

  it("waits for a running holder and says who it is", async () => {
    const first = await acquireLock(path, never);
    const waitedFor: number[] = [];
    const second = acquireLock(path, (pid) => waitedFor.push(pid), 5);
    await new Promise((done) => setTimeout(done, 20));
    expect(waitedFor).toEqual([process.pid]);
    first();
    (await second)();
    expect(existsSync(path)).toBe(false);
  });
});
