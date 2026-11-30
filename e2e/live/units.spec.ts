import { ADMIN_LOGIN, ADMIN_PASSWORD, uniqueSuffix } from "./support/config";
import { expect, test } from "./support/live";
import { expectLoggedIn, loginViaUi } from "./support/ui";

test.describe("Юниты live", () => {
  test("созданный юнит появляется в списке и находится поиском", async ({
    page,
    admin,
  }) => {
    const suffix = uniqueSuffix();
    const repoName = `e2e-unit-repo-${suffix}`;
    const projectCode = `e2e-unit-${suffix}`;
    const projectName = `E2E_Unit_Project_${suffix}`;
    const unitName = `e2e_unit_${suffix}`;

    await admin.addRepo(repoName);
    const repo = await admin.findRepoByName(repoName);
    await admin.addProject(repo.id, projectCode, projectName);

    const project = await admin.findProjectByCode(projectCode);

    if (project === null) {
      throw new Error(`Проект ${projectCode} не найден после создания`);
    }

    const runner = await admin.registerRunner(`e2e-unit-runner-${suffix}`);

    await admin.setPublicAddress(runner.runnerId, "http://127.0.0.1:8087");
    await admin.sendHealth(runner);
    await admin.createUnit(project.id, unitName);

    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await page.goto("/unit/list");

    const card = page.locator(".unit-card").filter({ hasText: unitName });

    await expect(card).toBeVisible();
    await expect(card).toContainText(projectName);

    await page
      .locator('input[placeholder="Название или ветка"]')
      .fill(unitName);

    await expect(page).toHaveURL(new RegExp(`search=${encodeURIComponent(unitName)}`, "u"));
    await expect(card).toBeVisible();
  });

  test("открывает форму создания юнита", async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);

    // В шапке две кнопки: обновление и добавление (иконка плюс).
    await page.locator(".gh-page-header__actions button").last().click();

    const dialog = page.locator(".q-dialog").last();

    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Имя юнита")).toBeVisible();
  });
});
