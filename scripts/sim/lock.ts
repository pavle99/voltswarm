/** Lets one process at a time through, across every worktree on the computer. */
import { linkSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const codeOf = (e: unknown): string | undefined => (e as NodeJS.ErrnoException).code;

function running(pid: number): boolean {
  // 0 and negative numbers would ask about whole process groups.
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return codeOf(e) === "EPERM";
  }
}

/** Puts our id in the lock file, unless there is one. Linked into place, so it is never half written. */
function take(path: string): boolean {
  const mine = `${path}.${process.pid}`;
  writeFileSync(mine, String(process.pid));
  try {
    linkSync(mine, path);
    return true;
  } catch (e) {
    if (codeOf(e) === "EEXIST") return false;
    throw e;
  } finally {
    rmSync(mine, { force: true });
  }
}

/** The id in the lock file, or null if it has just gone. */
function holder(path: string): number | null {
  try {
    return Number(readFileSync(path, "utf8"));
  } catch (e) {
    if (codeOf(e) === "ENOENT") return null;
    throw e;
  }
}

/**
 * Resolves, once the lock is ours, to the function that gives it back. One left by a process that
 * has gone is removed. `onWait` is called once, with the id of the process being waited for.
 */
export async function acquireLock(path: string, onWait: (pid: number) => void, pollMs = 500): Promise<() => void> {
  let told = false;
  while (!take(path)) {
    const pid = holder(path);
    if (pid === null) continue;
    if (!running(pid)) {
      rmSync(path, { force: true });
      continue;
    }
    if (!told) onWait(pid);
    told = true;
    await new Promise((done) => setTimeout(done, pollMs));
  }
  return () => rmSync(path, { force: true });
}
