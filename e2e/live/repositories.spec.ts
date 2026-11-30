import { ADMIN_LOGIN, ADMIN_PASSWORD, uniqueSuffix } from "./support/config";
import { expect, test } from "./support/live";
import { loginViaUi } from "./support/ui";

test.describe("Репозитории live", () => {
  test("показывает созданные репозитории и фильтрует по имени", async ({
    page,
    admin,
  }) => {
    const suffix = uniqueSuffix();
    const first = `e2e-repo-a-${suffix}`;
    const second = `e2e-repo-b-${suffix}`;

    await admin.addRepo(first);
    await admin.addRepo(second);

    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await page.goto("/unit/repositories");

    await expect(
      page.getByRole("heading", { name: "Репозитории", exact: true }),
    ).toBeVisible();
    await expect(page.getByText(first, { exact: true })).toBeVisible();
    await expect(page.getByText(second, { exact: true })).toBeVisible();

    await page
      .locator('input[placeholder="Название или URL репозитория"]')
      .fill(second);

    await expect(page.getByText(second, { exact: true })).toBeVisible();
    await expect(page.getByText(first, { exact: true })).toHaveCount(0);
  });
});
