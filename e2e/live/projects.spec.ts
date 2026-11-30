import { ADMIN_LOGIN, ADMIN_PASSWORD, uniqueSuffix } from "./support/config";
import { expect, test } from "./support/live";
import { loginViaUi } from "./support/ui";

test.describe("Проекты live", () => {
  test("показывает созданный проект и фильтрует по названию", async ({
    page,
    admin,
  }) => {
    const suffix = uniqueSuffix();
    const repoName = `e2e-repo-${suffix}`;
    const projectName = `E2E_Project_${suffix}`;

    await admin.addRepo(repoName);
    const repo = await admin.findRepoByName(repoName);
    await admin.addProject(repo.id, `e2e-${suffix}`, projectName);

    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await page.goto("/unit/projects");

    await expect(
      page.getByRole("heading", { name: "Проекты", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(projectName, { exact: true }),
    ).toBeVisible();

    await page
      .locator('input[placeholder="Название или код проекта"]')
      .fill(suffix);

    await expect(
      page.getByText(projectName, { exact: true }),
    ).toBeVisible();
  });

  test("открывает форму создания проекта", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await page.goto("/unit/projects");

    await page
      .getByRole("button", { name: "Создать проект", exact: true })
      .first()
      .click();

    const dialog = page.locator(".q-dialog").last();

    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText("Добавить проект", { exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByText("Код проекта из репозитория", { exact: true }),
    ).toBeVisible();
  });
});
