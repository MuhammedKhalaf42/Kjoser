const { test, expect } = require("@playwright/test");

const isPhone = testInfo => testInfo.project.name === "phone";

test.describe("activity list", () => {
  test("hides single-option Country/City rows and says where we are instead", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#country-chips")).toBeHidden();
    await expect(page.locator("#city-chips")).toBeHidden();
    await expect(page.locator("#where")).toBeVisible();
    await expect(page.locator("#where")).toContainText("Aswan, Egypt");
    await expect(page.locator("#where")).toContainText("Sharm El Sheikh");
  });

  test("activity chips filter the grid, and an empty search can be cleared", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#count")).toHaveText("7 activities");
    await page.getByRole("button", { name: "Kayaking" }).click();
    await expect(page.locator("#count")).toHaveText("2 activities");
    await page.locator("#q").fill("zzz");
    await expect(page.locator(".empty")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.locator("#count")).toHaveText("7 activities");
  });
});

test.describe("booking", () => {
  test("validates, then confirms a booking", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-open]").first().click();
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await expect(page.locator("#e-name")).not.toBeEmpty();

    await page.getByLabel("Full name").fill("Sara Ali");
    await page.getByLabel("Email").fill("sara@example.com");
    await page.getByLabel("WhatsApp / phone").fill("+20 100 123 4567");
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await expect(page.locator(".confirm")).toBeVisible();
    await expect(page.locator("#mbar")).toBeHidden();
  });

  // Regression: the earliest date was computed in UTC, so in Egypt just after midnight "tomorrow" came out as today
  test.describe("earliest date uses the visitor's local day", () => {
    test.use({ timezoneId: "Africa/Cairo" });
    test("at 00:30 in Cairo the earliest date is tomorrow, not today", async ({ page }) => {
      await page.clock.setFixedTime(new Date("2026-03-10T00:30:00+02:00"));
      await page.goto("/");
      await page.locator("[data-open]").first().click();
      await expect(page.locator("#date")).toHaveAttribute("min", "2026-03-11");
      await expect(page.locator("#date")).toHaveValue("2026-03-11");
    });
  });
});

test.describe("mobile book bar", () => {
  test("shows on phones, jumps to the form, then hides", async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo), "phone layout only");
    await page.goto("/");
    await page.locator("[data-open]").first().click();
    const bar = page.locator("#mbar");
    await expect(bar).toBeVisible();
    await page.getByRole("link", { name: "Book now" }).click();
    await expect(page.locator("#panel")).toBeFocused();
    await expect(bar).toHaveClass(/off/);
    await expect(bar).toBeHidden(); // visibility: hidden, so it can't be tabbed to
  });

  test("is not shown on desktop", async ({ page }, testInfo) => {
    test.skip(isPhone(testInfo), "desktop layout only");
    await page.goto("/");
    await page.locator("[data-open]").first().click();
    await expect(page.locator("#mbar")).toBeHidden();
  });

  test("booking still works without IntersectionObserver", async ({ page }) => {
    await page.addInitScript(() => { delete window.IntersectionObserver; });
    await page.goto("/");
    await page.locator("[data-open]").first().click();
    await page.getByRole("button", { name: "Add a person" }).click();
    await expect(page.locator("#people")).toHaveText("3");
  });
});
