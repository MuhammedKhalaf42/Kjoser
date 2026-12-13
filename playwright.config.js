// Browser tests for the static site. Run with: npm install && npx playwright install chromium && npm test
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "tests",
  use: {
    baseURL: "http://localhost:8799",
    // Set CHROME to a Chromium binary to run against that instead of Playwright's own
    // download - some machines have one already and no room for another.
    ...(process.env.CHROME ? { launchOptions: { executablePath: process.env.CHROME } } : {}),
  },
  webServer: {
    command: "python3 -m http.server 8799",
    url: "http://localhost:8799",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
