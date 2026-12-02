import { ADMIN_LOGIN, ADMIN_PASSWORD } from "./support/config";
import { expect, test } from "./support/live";
import { expectLoggedIn, loginViaUi } from "./support/ui";

test.describe("Навигация live", () => {
  test("показывает навигацию и переходит в проекты", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);

    const navigaciya = page.locator(".gh-side-nav");

    await expect(navigaciya).toBeVisible();
    await expect(navigaciya.getByText("Тестирование")).toBeVisible();
    await expect(navigaciya.getByText("Юниты", { exact: true })).toBeVisible();
    await expect(
      navigaciya.getByText("Чаты юнитов", { exact: true }),
    ).toBeVisible();
    await expect(navigaciya.getByText("Разработка")).toBeVisible();
    await expect(
      navigaciya.getByText("Рабочие пространства", { exact: true }),
    ).toBeVisible();
    await expect(
      navigaciya.getByText("Администрирование"),
    ).toBeVisible();

    await navigaciya
      .locator(".gh-side-nav__item")
      .filter({ hasText: "Проекты" })
      .click();

    await expect(page).toHaveURL(/\/unit\/projects$/u);
    await expect(
      page.getByRole("heading", { name: "Проекты", exact: true }),
    ).toBeVisible();
  });

  test("поиск в шапке ведёт в юниты с query", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);

    await page.locator("#app-header-search").fill("feature/e2e");
    await page.locator("#app-header-search").press("Enter");

    await expect(page).toHaveURL(/\/unit\/list\?search=feature(\/|%2F)e2e/u);
  });

  test("переключает тему", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);

    await page.getByRole("button", { name: "Тёмная тема" }).click();

    await expect(page.locator(".app-shell").first()).toHaveAttribute(
      "data-color-mode",
      "dark",
    );
    await expect(
      page.getByRole("button", { name: "Светлая тема" }),
    ).toBeVisible();
  });

  test("показывает 404", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);

    await page.goto("/definitely-missing-page");

    await expect(
      page.getByText("Возможно, адрес устарел или страница была перемещена."),
    ).toBeVisible();
  });
});
