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
  await expect(page.getByRole("heading", { name: "Најава" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("protected pages are closed to visitors", async ({ request }) => {
  for (const path of [
    "/overview",
    "/properties",
    "/properties/new",
    "/buildings/1",
    "/units/1",
    "/work-orders",
    "/work-orders/new",
    "/work-orders/1",
    "/properties/1/qr-codes",
    "/report",
    "/report/short",
    "/track/short",
    "/welcome",
    "/reset-password",
    "/unknown",
  ]) {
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

test("the sign-in form explains wrong input in the chosen language", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle(/^Sign in/);
  await page.getByLabel("Email").fill("not an address");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(page.getByText("Enter your password")).toBeVisible();

  await page.getByRole("button", { name: "Македонски" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "mk");
  await page.getByRole("button", { name: "Најави се" }).click();
  await expect(page.getByText("Внесете важечка е-пошта")).toBeVisible();
});

test("a used reset link leads to a clear message", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=used&type=recovery");

  await expect(page.getByText("веќе искористена или е истечена")).toBeVisible();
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
