// Browser tests for the static site. Run with: npm install && npx playwright install chromium && npm test
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "tests",
  use: { baseURL: "http://localhost:8799" },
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
