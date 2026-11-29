import { expect, test } from "@playwright/test";

/**
 * Admin access. Unauthenticated checks always run. Signed-in checks run only when the OWNER
 * provides a test account through environment variables (never committed):
 *   E2E_ADMIN_EMAIL=… E2E_ADMIN_PASSWORD=… npm run test:e2e
 */
const ADMIN_PAGES = [
  "/admin",
  "/admin/catalog/products",
  "/admin/catalog/products/new",
  "/admin/catalog/categories",
  "/admin/catalog/services",
  "/admin/sales/requests",
  "/admin/sales/messages",
  "/admin/sales/payments",
  "/admin/production",
  "/admin/inventory/purchases",
  "/admin/inventory/suppliers",
  "/admin/finance",
  "/admin/team/activity",
  "/admin/settings/company",
  "/admin/settings/numbering",
  "/admin/search",
];

/** Former back-office URLs (before ADR-029) → their new address; the query string is kept. */
const MOVED: Array<[string, string]> = [
  ["/admin/quotations?ref=MSQ-2026-000001", "/admin/sales/requests?ref=MSQ-2026-000001"],
  ["/admin/inquiries", "/admin/sales/messages"],
  ["/admin/business", "/admin"],
  ["/admin/business/products", "/admin/inventory"],
  ["/admin/business/products/new", "/admin/inventory/items/new"],
  ["/admin/business/sales/new", "/admin/sales/orders/new"],
  ["/admin/business/journal", "/admin/operations"],
  ["/admin/business/settings", "/admin/settings/business"],
  ["/admin/print-on-demand", "/admin/catalog/studio"],
];

test.describe("moved admin URLs", () => {
  for (const [from, to] of MOVED) {
    test(`${from} redirects permanently to ${to}`, async ({ request }) => {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      expect(response.headers()["location"]).toBe(to);
    });
  }
});

test.describe("without a session", () => {
  for (const path of ADMIN_PAGES) {
    test(`${path} redirects to login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/login$/);
      await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible();
    });
  }

  test("login page is not indexable", async ({ request }) => {
    const response = await request.get("/admin/login");
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
  });
});

const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;

test.describe("signed in (owner-provided test account)", () => {
  test.skip(!email || !password, "set E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD to run");
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "admin flows run once (desktop)");
    await page.goto("/admin/login");
    await page.getByLabel("E-mail").fill(email!);
    await page.getByLabel("Mot de passe").fill(password!);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("dashboard and navigation", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "À faire" })).toBeVisible();
    for (const label of ["Ventes", "Clients", "Stock", "Caisse", "Journal"]) {
      await page.getByRole("navigation", { name: "Menu principal" }).first().getByRole("link", { name: new RegExp(label) }).click();
      await expect(page.locator("h1")).toBeVisible();
    }
  });

  test("interface language switches to English and Arabic (RTL), then back", async ({ page }) => {
    // The FR / EN / ع switch stays visible in the top bar (ADR-029).
    await page.getByRole("button", { name: "English" }).first().click();
    await expect(page.getByRole("heading", { name: "To do" })).toBeVisible();
    await page.getByRole("button", { name: "العربية" }).first().click();
    await expect(page.getByRole("heading", { name: "للإنجاز" })).toBeVisible();
    await expect(page.locator("[dir=rtl]").first()).toBeVisible();
    await page.getByRole("button", { name: "Français" }).first().click();
    await expect(page.getByRole("heading", { name: "À faire" })).toBeVisible();
  });

  test("create, publish and delete a product", async ({ page }) => {
    const name = `Produit E2E ${Date.now()}`;
    await page.goto("/admin/catalog/products/new");
    await page.getByLabel("Français").first().fill(name);
    await page.getByRole("button", { name: "Créer le produit" }).click();
    await expect(page).toHaveURL(/\/admin\/catalog\/products\/[0-9a-f-]{36}\?created=1$/);
    await page.getByLabel("Statut").selectOption("published");
    await page.getByRole("button", { name: "Enregistrer" }).first().click();
    await expect(page.getByText("Produit enregistré.")).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Supprimer le produit" }).click();
    await expect(page).toHaveURL(/\/admin\/catalog\/products\?deleted=1$/);
  });
});
