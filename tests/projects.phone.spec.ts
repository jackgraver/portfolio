import { test, expect } from "@playwright/test";
import { openProjects, row, stage } from "./setup";

test.beforeEach(({ page }) => openProjects(page));

test("tapping a row opens its preview under it, without leaving", async ({ page }) => {
  await row(page, "simple-track").locator(".name").tap();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await expect(row(page, "simple-track").locator("xpath=..").locator("#stage")).toHaveCount(1);
  await expect(page).toHaveURL(/#projects$/);
});

test("tapping the same row again closes it", async ({ page }) => {
  await row(page, "simple-track").locator(".name").tap();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await row(page, "simple-track").locator(".short").tap();
  await expect(stage(page)).not.toHaveClass(/\bon\b/);
  await row(page, "simple-track").locator(".name").tap();
  await expect(stage(page)).toHaveClass(/\bon\b/);
});

test("tapping another row switches to it", async ({ page }) => {
  await row(page, "simple-track").locator(".name").tap();
  await row(page, "vpsm").locator(".name").tap();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await expect(page.locator("#st-repo")).toHaveText("jackgraver/vpsm");
  await expect(row(page, "vpsm").locator("xpath=..").locator("#stage")).toHaveCount(1);
});

test("tapping inside the preview keeps it open", async ({ page }) => {
  await row(page, "simple-track").locator(".name").tap();
  await page.locator("#st-desc").tap();
  await page.waitForTimeout(400);
  await expect(stage(page)).toHaveClass(/\bon\b/);
});

test("tapping outside closes it", async ({ page }) => {
  await row(page, "simple-track").locator(".name").tap();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await page.locator(".list > .label").tap();
  await expect(stage(page)).not.toHaveClass(/\bon\b/);
});

test("the row's ↗ link opens the project", async ({ page }) => {
  await row(page, "vpsm").locator(".go").tap();
  await expect(page).toHaveURL("https://github.com/jackgraver/vpsm");
});

test("the preview's repo link opens the project", async ({ page }) => {
  await row(page, "vpsm").locator(".name").tap();
  await page.locator("#st-repo").tap();
  await expect(page).toHaveURL("https://github.com/jackgraver/vpsm");
});

test("the selected row doesn't indent, its number turns orange", async ({ page }) => {
  const idx = row(page, "simple-track").locator(".idx");
  const before = await idx.evaluate((e) => getComputedStyle(e).color);
  await row(page, "simple-track").locator(".name").tap();
  await expect(row(page, "simple-track")).toHaveCSS("padding-left", "0px");
  await expect(idx).not.toHaveCSS("color", before);
});
