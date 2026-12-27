/** Sends lines to the dev server, which appends them to the run's file. */
import type { Sink } from "./recorder.ts";

const LAST_KEY = "voltswarm.recording";
/** A request that outlives the page may not carry more than 64 KiB. */
const KEEPALIVE_LIMIT = 60_000;

export interface HttpSink extends Sink {
  flush(): void;
}

export function createSink(endpoint: string): HttpSink {
  const pending = new Map<string, string>();
  let sending = false;

  async function send(file: string, body: string): Promise<boolean> {
    try {
      const response = await fetch(`${endpoint}/${file}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: body.length < KEEPALIVE_LIMIT,
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async function sendAll(): Promise<void> {
    sending = true;
    // A copy: a failed one goes back in while this runs.
    for (const [file, body] of Array.from(pending)) {
      pending.delete(file);
      // Kept for the next try, ahead of anything written meanwhile.
      if (!(await send(file, body))) pending.set(file, body + (pending.get(file) ?? ""));
    }
    sending = false;
  }

  return {
    write(file, line) {
      pending.set(file, `${pending.get(file) ?? ""}${line}\n`);
    },
    flush() {
      if (!sending) void sendAll();
    },
    recall() {
      try {
        return JSON.parse(localStorage.getItem(LAST_KEY) ?? "null") as ReturnType<Sink["recall"]>;
      } catch {
        return null;
      }
    },
    remember(key, file) {
      try {
        localStorage.setItem(LAST_KEY, JSON.stringify({ key, file }));
      } catch {
        // A continued run then starts a new file.
      }
    },
  };
}
