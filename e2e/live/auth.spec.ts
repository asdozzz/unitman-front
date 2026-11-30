import { ADMIN_LOGIN, ADMIN_PASSWORD } from "./support/config";
import { expect, test } from "./support/live";
import {
  expectLoggedIn,
  loginViaUi,
  logoutViaUi,
  readTokenData,
} from "./support/ui";

test.describe("Аутентификация live", () => {
  test("неавторизованного перенаправляет на /login", async ({ page }) => {
    await page.goto("/unit/list");

    await expect(page).toHaveURL(/\/login$/u);
    await expect(page.locator("#login-email")).toBeVisible();
    expect(await readTokenData(page)).toBeNull();
  });

  test("показывает форму входа", async ({ page }) => {
    await page.goto("/login");

    await expect(page.locator("#login-email")).toBeVisible();
    await expect(page.locator("#login-password")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Вход", exact: true }),
    ).toBeVisible();
  });

  test("неверный пароль показывает реальный 401", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, "definitely-wrong-password");

    await expect(page).toHaveURL(/\/login$/u);
    await expect(
      page.getByText("Ошибка входа", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Invalid credentials.")).toBeVisible();
    expect(await readTokenData(page)).toBeNull();
  });

  test("успешный вход сохраняет реальную сессию", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);

    const tokenData = await readTokenData(page);

    expect(tokenData).not.toBeNull();
    expect(tokenData?.user.email).toBe(ADMIN_LOGIN);
    expect(tokenData?.token.split(".")).toHaveLength(3);
  });

  test("возвращает на исходный защищённый URL", async ({ page }) => {
    await page.goto("/unit/projects");
    await expect(page).toHaveURL(/\/login$/u);

    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);

    await expect(page).toHaveURL(/\/unit\/projects$/u);
    await expect(
      page.getByRole("heading", { name: "Проекты", exact: true }),
    ).toBeVisible();
  });

  test("повторный заход на /login показывает уже авторизованного", async ({
    page,
  }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);

    await page.goto("/login");

    await expect(
      page.getByText("Уже авторизован", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Выйти", exact: true }),
    ).toBeVisible();
  });

  test("выход очищает сессию", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);

    await logoutViaUi(page);

    expect(await readTokenData(page)).toBeNull();
  });
});
