import { expect, test } from "@playwright/test";

test("visitors reach the sign-in page without browser errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");

  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("protected pages are closed to visitors", async ({ request }) => {
  for (const path of ["/overview", "/welcome", "/reset-password", "/unknown"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toMatch(/\/sign-in$/);
  }
});

test("sample screens do not exist in production", async ({ request }) => {
  for (const path of ["/preview", "/preview/overview", "/preview/properties"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text(), path).not.toContain("Sample");
  }
});

test("the sign-in form explains wrong input", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("not an address");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(page.getByText("Enter your password")).toBeVisible();
});

test("a used reset link leads to a clear message", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=used&type=recovery");

  await expect(page.getByText("already used or has expired")).toBeVisible();
});

test("the reset link stays on the same host", async ({ request }) => {
  const response = await request.get("/auth/confirm", { maxRedirects: 0 });

  expect(response.headers().location).toBe("/forgot-password?link=invalid");
});

test("health check responds with security headers", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
});
