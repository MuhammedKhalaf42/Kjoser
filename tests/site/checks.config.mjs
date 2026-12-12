import { defineConfig, devices } from "@playwright/test";

// Quality checks for the website. Every check that fails becomes an item on a to-do list:
//   npm run checks
// For Playwright's normal output (stack traces, diffs):
//   PW_REPORTER=list npm run checks
export default defineConfig({
  testDir: ".",
  testMatch: /(a11y|booking|browse|data|mobile)\.spec\.mjs/,
  outputDir: "../../test-results/checks",
  fullyParallel: true,
  retries: 0,
  reporter: process.env.PW_REPORTER ? [[process.env.PW_REPORTER]] : [["./todo-reporter.mjs"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    locale: "en-GB",
    // Set CHROME to a Chromium binary to run against that instead of Playwright's own
    // download — some machines have one already and no room for another.
    ...(process.env.CHROME ? { launchOptions: { executablePath: process.env.CHROME } } : {}),
  },
  webServer: {
    // serve.mjs serves site/ the way GitHub Pages does
    command: "node serve.mjs",
    url: "http://127.0.0.1:4173/index.html",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } }, testMatch: /mobile\.spec\.mjs/ },
  ],
});
