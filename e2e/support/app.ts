import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { API_URL } from "./env";

// Fails the test on any uncaught page error or a Next.js error screen.
export function watchForCrashes(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  return errors;
}

export async function expectNoCrashScreen(page: Page) {
  await expect(page.getByText(/Application error|Unhandled Runtime Error|Internal Server Error/i)).toHaveCount(0);
}

// The access token the web app keeps in localStorage, for API setup calls
// made as the same person the browser is signed in as.
export async function tokenOf(page: Page): Promise<string> {
  const t = await page.evaluate(() => localStorage.getItem("cadence_access_token"));
  expect(t, "signed in").toBeTruthy();
  return t!;
}

// Thin JSON client for setup steps that aren't what a test is about.
export async function api<T = any>(
  request: APIRequestContext, token: string | null, method: string, path: string, body?: unknown,
): Promise<T> {
  const res = await request.fetch(`${API_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    data: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  expect(res.ok(), `${method} ${path} → ${res.status()} ${text.slice(0, 300)}`).toBeTruthy();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/dashboard/);
}
