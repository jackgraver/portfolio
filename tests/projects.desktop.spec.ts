import { test, expect } from "@playwright/test";
import { openProjects, row, stage } from "./setup";

test.beforeEach(({ page }) => openProjects(page));

test("hovering a row shows its preview beside the list", async ({ page }) => {
  await row(page, "simple-track").hover();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await expect(page.locator("#st-repo")).toHaveText("jackgraver/simple-track");
  await expect(page.locator("#stage-col #stage")).toHaveCount(1);
});

test("moving to another row switches the preview", async ({ page }) => {
  await row(page, "simple-track").hover();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await row(page, "j-task").hover();
  await expect(page.locator("#st-repo")).toHaveText("jackgraver/j-task");
});

test("leaving the rows hides the preview", async ({ page }) => {
  await row(page, "simple-track").hover();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await page.mouse.move(5, 850);
  await expect(stage(page)).not.toHaveClass(/\bon\b/);
});

test("the preview stays open on the way to it and on it", async ({ page }) => {
  await row(page, "simple-track").hover();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await page.locator("#st-view").hover();
  await page.waitForTimeout(400);
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await expect(page.locator("#st-repo")).toHaveText("jackgraver/simple-track");
});

test("clicking a row opens the project", async ({ page }) => {
  await row(page, "simple-track").locator(".name").click();
  await expect(page).toHaveURL("https://github.com/jackgraver/simple-track");
});

test("focusing a row shows its preview", async ({ page }) => {
  await row(page, "vpsm").focus();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await expect(page.locator("#st-repo")).toHaveText("jackgraver/vpsm");
});

test("the selected row indents", async ({ page }) => {
  await row(page, "simple-track").hover();
  await expect(row(page, "simple-track")).toHaveCSS("padding-left", /^1[34]/);
});

test("narrowing the window switches to tap mode, and back", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await row(page, "simple-track").locator(".name").click();
  await expect(stage(page)).toHaveClass(/\bon\b/);
  await expect(page).toHaveURL(/#projects$/);
  await row(page, "simple-track").locator(".name").click();
  await expect(stage(page)).not.toHaveClass(/\bon\b/);

  await page.setViewportSize({ width: 1400, height: 900 });
  await row(page, "vpsm").hover();
  await expect(page.locator("#stage-col #stage")).toHaveClass(/\bon\b/);
  await row(page, "vpsm").locator(".name").click();
  await expect(page).toHaveURL("https://github.com/jackgraver/vpsm");
});
