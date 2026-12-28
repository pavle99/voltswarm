/** Tags the version at the top of the release notes, once everything about it checks out. Never pushes. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { changes, type Release, RELEASES, VERSION } from "../src/release-notes.ts";

const git = (...args: string[]): string => execFileSync("git", args, { encoding: "utf8" }).trim();

function tagMessage(release: Release): string {
  const parts = changes(release).map(([name, lines]) => `${name}:\n${lines.map((line) => `- ${line}`).join("\n")}`);
  return [`Voltswarm ${release.version}: ${release.title}`, ...parts].join("\n\n");
}

/** Why the version can't be tagged yet, or null if it can. */
function obstacle(tag: string): string | null {
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
  const checks: [blocked: boolean, why: string][] = [
    [version !== VERSION, `package.json says ${version}, but the release notes say ${VERSION}.`],
    [git("branch", "--show-current") !== "master", "Releases are tagged on master."],
    [git("status", "--porcelain") !== "", "There are uncommitted changes."],
    [
      git("tag", "--list", tag) !== "",
      `${tag} is already tagged. Add the new version to src/release-notes.ts and package.json first.`,
    ],
  ];
  return checks.find(([blocked]) => blocked)?.[1] ?? null;
}

const tag = `v${VERSION}`;
const problem = obstacle(tag);
if (problem) {
  console.error(problem);
  process.exit(1);
}
execFileSync("pnpm", ["check"], { stdio: "inherit" });
execFileSync("git", ["tag", "--annotate", tag, "--file=-"], { input: tagMessage(RELEASES[0]) });
console.log(`Tagged ${tag}. To put it live:\n\ngit push --atomic origin master ${tag}`);
