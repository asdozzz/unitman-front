import { ADMIN_LOGIN, ADMIN_PASSWORD } from "./support/config";
import { createUser, expect, test } from "./support/live";
import { loginViaUi } from "./support/ui";

test.describe("Аккаунты live", () => {
  test("показывает созданные аккаунты и фильтрует заблокированные", async ({
    page,
    admin,
  }) => {
    const active = await createUser(admin, "acc-active");
    const blocked = await createUser(admin, "acc-blocked");

    await admin.blockAccount(blocked.accountId);

    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await page.goto("/account/list");

    await expect(
      page.getByRole("heading", { name: "Аккаунты", exact: true }),
    ).toBeVisible();
    await expect(page.getByText(active.email, { exact: true })).toBeVisible();
    await expect(page.getByText(blocked.email, { exact: true })).toBeVisible();

    await page
      .locator(".status-filter__chip")
      .filter({ hasText: "Заблокирован" })
      .click();

    await expect(page.getByText(blocked.email, { exact: true })).toBeVisible();
    await expect(page.getByText(active.email, { exact: true })).toHaveCount(0);
  });

  test("открывает форму регистрации аккаунта", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await page.goto("/account/list");

    await page
      .getByRole("button", { name: "Добавить", exact: true })
      .first()
      .click();

    const dialog = page.locator(".q-dialog").last();

    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText("Добавить учетную запись", { exact: true }),
    ).toBeVisible();
  });
});
