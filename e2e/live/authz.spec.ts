import { ADMIN_LOGIN, ADMIN_PASSWORD, apiPath } from "./support/config";
import { createUser, expect, test } from "./support/live";
import { expectLoggedIn, loginViaUi } from "./support/ui";

test.describe("Авторизация live", () => {
  test("API без JWT отвечает 401", async ({ request }) => {
    const response = await request.get(apiPath("/account/myStatus"));

    expect(response.status()).toBe(401);
  });

  test("обычный пользователь не попадает в админ-раздел", async ({
    page,
    admin,
  }) => {
    const user = await createUser(admin, "authz-user");

    await loginViaUi(page, user.email, user.password);
    await expectLoggedIn(page);
    await page.goto("/account/list");

    await expect(page).toHaveURL(/\/unauthorized$/u);
    await expect(
      page.getByRole("heading", { name: "Недостаточно прав", exact: true }),
    ).toBeVisible();
  });

  test("администратор открывает список аккаунтов", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);
    await page.goto("/account/list");

    await expect(
      page.getByRole("heading", { name: "Аккаунты", exact: true }),
    ).toBeVisible();
  });
});
