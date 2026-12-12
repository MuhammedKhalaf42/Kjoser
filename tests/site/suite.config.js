// The website's pass/fail test suite, on a desktop and a phone:
//   npm test
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: ".",
  testMatch: /site\.spec\.js/,
  outputDir: "../../test-results/suite",
  use: {
    baseURL: "http://127.0.0.1:8799",
    // Set CHROME to a Chromium binary to run against that instead of Playwright's own
    // download — some machines have one already and no room for another.
    ...(process.env.CHROME ? { launchOptions: { executablePath: process.env.CHROME } } : {}),
  },
  webServer: {
    // serve.mjs serves site/ the way GitHub Pages does
    command: "node serve.mjs",
    env: { PORT: "8799" },
    url: "http://127.0.0.1:8799/index.html",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
