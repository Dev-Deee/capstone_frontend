import { defineConfig, devices } from "@playwright/test";

// End-to-end tests: drive the real web app against a real backend.
// Both must already be running (see e2e/README.md). Nothing here starts or
// stops servers, and nothing touches a hosted environment unless you point
// E2E_BASE_URL / E2E_API_URL at it yourself.
//
//   npm run e2e          headless, fast
//   npm run e2e:watch    visible Chrome window, slowed down so you can follow
//   npm run e2e:report   open the last HTML report (videos + step traces)

const watch = !!process.env.E2E_WATCH;

// One id per run, shared by the setup step and every worker process (each
// imports the helpers separately), so generated names and passwords match.
process.env.E2E_RUN ??= Date.now().toString(36);

export default defineConfig({
  testDir: "./e2e",
  // One journey builds on the last (sign up → invite → message …), so run in order.
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e-report" }]],
  outputDir: "e2e-results",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    // The Chrome installed on this machine; no Playwright browser download needed.
    channel: "chrome",
    headless: !watch,
    launchOptions: { slowMo: watch ? 350 : 0 },
    trace: "on",
    // Video needs Playwright's ffmpeg download; traces already have a screenshot per step.
    video: process.env.E2E_VIDEO ? "on" : "off",
    screenshot: "only-on-failure",
  },
  projects: [
    // Builds the shared school the feature specs sign in to (features/*.spec.ts).
    { name: "setup", testMatch: /school\.setup\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" }, dependencies: ["setup"] },
    // Phone-sized pass over the public pages and the phone-specific checks.
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" }, testMatch: /(smoke|mobile)\.spec\.ts/,
      dependencies: ["setup"] },
  ],
});
