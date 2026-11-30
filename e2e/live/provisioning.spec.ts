import { LiveApi } from "./support/api";
import { uniqueSuffix } from "./support/config";
import { createUser, expect, test } from "./support/live";

/**
 * Проверяет, что реальный API позволяет подготовить данные для live-тестов:
 * аккаунт, репозиторий, проект, fake runner и юнит. Браузер здесь не нужен.
 */
test.describe("Провижининг live", () => {
  test("аккаунт создаётся, пароль меняется и вход работает", async ({
    admin,
    request,
  }) => {
    const user = await createUser(admin, "provision-user");
    const userApi = await LiveApi.login(request, user.email, user.password);
    const settings = await userApi.getSettings();

    expect(settings).toBeDefined();
  });

  test("репозиторий, проект, раннер и юнит создаются", async ({ admin }) => {
    const suffix = uniqueSuffix();
    const repoName = `provision-repo-${suffix}`;
    const projectCode = `provision-${suffix}`;
    const projectName = `Provision_Project_${suffix}`;
    const unitName = `e2e_unit_${suffix}`;

    await admin.addRepo(repoName);
    const repo = await admin.findRepoByName(repoName);

    await admin.addProject(repo.id, projectCode, projectName);
    const project = await admin.findProjectByCode(projectCode);

    if (project === null) {
      throw new Error(`Проект ${projectCode} не найден после создания`);
    }

    const runner = await admin.registerRunner(`provision-runner-${suffix}`);

    await admin.setPublicAddress(runner.runnerId, "http://127.0.0.1:8087");
    await admin.sendHealth(runner);

    const unitId = await admin.createUnit(project.id, unitName);

    expect(unitId).toMatch(/[0-9a-f-]{36}/u);
  });
});
