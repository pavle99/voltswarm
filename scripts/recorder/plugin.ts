/** Dev server only: appends what the game's run recorder sends to files in runs/. */
import { execFileSync } from "node:child_process";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, join } from "node:path";

import type { Plugin } from "vite";

/** Also in src/recorder/attach.ts. */
const ENDPOINT = "/__runs";
const MAX_BYTES = 4 * 1024 * 1024;

const git = (cwd: string, ...args: string[]): string => {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

/** In the main checkout even from a worktree, so every run lands in one place and outlives the worktree. */
export function runsDir(root: string): string {
  const common = git(root, "rev-parse", "--path-format=absolute", "--git-common-dir");
  return join(common ? dirname(common) : root, "runs");
}

/** A plain .jsonl name, so nothing is written outside the folder. */
export const isRunFile = (name: string): boolean => /^[\w-]+\.jsonl$/.test(name);

async function read(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function append(dir: string, name: string, request: IncomingMessage): Promise<number> {
  // JSON as a type makes another site's page ask first, and it is not let in.
  if (!isRunFile(name) || request.headers["content-type"] !== "application/json") return 400;
  const body = await read(request);
  if (body === null) return 413;
  await mkdir(dir, { recursive: true });
  // The folder ignores itself: the main checkout may be on a branch without the rule.
  await writeFile(join(dir, ".gitignore"), "*\n");
  await appendFile(join(dir, name), body);
  return 204;
}

export function runRecorder(): Plugin {
  return {
    name: "voltswarm-run-recorder",
    apply: "serve",
    configureServer(server) {
      const { root } = server.config;
      const dir = runsDir(root);
      server.middlewares.use(ENDPOINT, (request: IncomingMessage, response: ServerResponse) => {
        if (request.method === "GET") {
          const dirty = git(root, "status", "--porcelain", "--untracked-files=no") ? "+changes" : "";
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify({ commit: `${git(root, "rev-parse", "--short", "HEAD")}${dirty}`, dir }));
          return;
        }
        void append(dir, (request.url ?? "").slice(1), request)
          .catch(() => 500)
          .then((status) => {
            response.statusCode = status;
            response.end();
          });
      });
    },
  };
}
