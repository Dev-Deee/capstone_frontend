import fs from "node:fs";
import { expect } from "@playwright/test";
import { BACKEND_LOG } from "./env";

// Finds the newest link of the given kind emailed to `to`, waiting for the
// async email to be logged. Only looks at log written after `since` (a byte
// offset from mark()), so an older email can't satisfy the check.
export function mark(): number {
  return fs.existsSync(BACKEND_LOG) ? fs.statSync(BACKEND_LOG).size : 0;
}

export async function linkFor(to: string, path: string, since: number): Promise<string> {
  let found: string | null = null;
  await expect.poll(() => {
    const text = readFrom(since);
    // The body can span lines, so look in the text after the last "to=<email>".
    const at = text.lastIndexOf(`(log provider — not sent) — to=${to},`);
    if (at < 0) return null;
    const m = text.slice(at).match(new RegExp(`https?://[^\\s"'<>]*${escape(path)}\\?[^\\s"'<>]+`));
    found = m ? m[0] : null;
    return found;
  }, { message: `email with ${path} link to ${to} in ${BACKEND_LOG}`, timeout: 15_000 }).not.toBeNull();
  return found!;
}

function readFrom(offset: number): string {
  const fd = fs.openSync(BACKEND_LOG, "r");
  try {
    const size = fs.fstatSync(fd).size;
    const buf = Buffer.alloc(Math.max(0, size - offset));
    fs.readSync(fd, buf, 0, buf.length, offset);
    return buf.toString("utf8");
  } finally {
    fs.closeSync(fd);
  }
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
