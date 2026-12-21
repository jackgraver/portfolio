import { expect, type Page } from "@playwright/test";

export async function openProjects(page: Page) {
  // Project links lead to GitHub: answer them locally so a test can see the navigation
  await page.route("https://github.com/**", (r) => r.fulfill({ body: "github" }));
  await page.goto("/#projects");
  await expect(page.locator("#projects-panel")).not.toHaveAttribute("inert");
}

// Tests avoid the portfolio row: its scene zooms the whole page and locks the pointer
export const row = (page: Page, name: string) => page.locator(".row[data-scene]", { has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) });
export const stage = (page: Page) => page.locator("#stage");
