import { LiveApi } from "./support/api";
import { ADMIN_LOGIN, ADMIN_PASSWORD } from "./support/config";
import { createUser, expect, test } from "./support/live";
import { loginViaUi } from "./support/ui";

test.describe("Настройки аккаунта live", () => {
  test("загружает и сохраняет профиль", async ({ page, admin, request }) => {
    const user = await createUser(admin, "settings");
    const userApi = await LiveApi.login(request, user.email, user.password);

    await userApi.changeMyNickname("E2E Live User");

    await loginViaUi(page, user.email, user.password);
    await page.goto("/account/settings");

    const pole = page.getByLabel("Ник");

    await expect(pole).toHaveValue("E2E Live User");

    await pole.fill("E2E Live Updated");
    await page.getByRole("button", { name: "Сохранить" }).click();

    await expect(
      page.getByText("Изменения сохранены", { exact: true }),
    ).toBeVisible();

    const updated = await userApi.getSettings();

    expect(updated.nickname).toBe("E2E Live Updated");
  });

  test("открывает вкладки и показывает пустые токены", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await page.goto("/account/settings?tab=security");

    await expect(
      page.getByRole("heading", { name: "Настройки", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Новый пароль")).toBeVisible();

    await page.getByRole("tab", { name: "Токены" }).click();

    await expect(page).toHaveURL(/tab=tokens/u);
    await expect(page.getByText("Пока нет личных токенов.")).toBeVisible();
  });

  test("предупреждает о несохранённых изменениях", async ({ page, admin, request }) => {
    const user = await createUser(admin, "settings-dirty");
    const userApi = await LiveApi.login(request, user.email, user.password);

    await userApi.changeMyNickname("E2E Dirty User");

    await loginViaUi(page, user.email, user.password);
    await page.goto("/account/settings");

    const pole = page.getByLabel("Ник");

    await expect(pole).toHaveValue("E2E Dirty User");

    await pole.fill("E2E Dirty Changed");
    await page.getByRole("tab", { name: "Безопасность" }).click();

    const dialog = page.locator(".q-dialog").last();

    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText("Отменить изменения?", { exact: true }),
    ).toBeVisible();

    await dialog.getByRole("button", { name: "Остаться" }).click();

    await expect(page.getByLabel("Ник")).toHaveValue("E2E Dirty Changed");
  });
});
