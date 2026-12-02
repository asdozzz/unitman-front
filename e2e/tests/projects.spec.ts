import { ok } from "../support/api";
import { project, repo } from "../support/data";
import { expect, test } from "../support/fixtures";

const PROEKTY = [
  project(),
  project({
    id: "88888888-8888-4888-8888-888888888888",
    code: "second-project",
    name: "Second Project",
    repoId: "99999999-9999-4999-8999-999999999999",
  }),
];

test.describe("Проекты", () => {
  test.beforeEach(async ({ session }) => {
    await session.loginAs("admin");
  });

  test("показывает список проектов", async ({ page, api }) => {
    api.post("/project/list", ok(PROEKTY));

    await page.goto("/unit/projects");

    await expect(
      page.getByRole("heading", { name: "Проекты", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("E2E Project", { exact: true })).toBeVisible();
    await expect(page.getByText("Second Project", { exact: true })).toBeVisible();
  });

  test("показывает пустое состояние", async ({ page, api }) => {
    api.post("/project/list", ok([]));

    await page.goto("/unit/projects");

    await expect(page.getByText("Проектов пока нет", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Создайте проект из репозитория, чтобы собирать юниты."),
    ).toBeVisible();
  });

  test("фильтрует проекты по названию", async ({ page, api }) => {
    api.post("/project/list", ok(PROEKTY));

    await page.goto("/unit/projects");

    await expect(page.getByText("E2E Project", { exact: true })).toBeVisible();

    await page
      .locator('input[placeholder="Название или код проекта"]')
      .fill("second");

    await expect(page.getByText("Second Project", { exact: true })).toBeVisible();
    await expect(page.getByText("E2E Project", { exact: true })).toHaveCount(0);
  });

  test("открывает форму создания проекта", async ({ page, api }) => {
    api.post("/project/list", ok([]));

    await page.goto("/unit/projects");

    await page
      .getByRole("button", { name: "Создать проект", exact: true })
      .first()
      .click();

    const dialog = page.locator(".q-dialog").last();

    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Добавить проект", { exact: true })).toBeVisible();
    await expect(
      dialog.getByText("Код проекта из репозитория", { exact: true }),
    ).toBeVisible();
  });

  test("подставляет ветку репозитория в mainBranch при выборе проекта", async ({
    page,
    api,
  }) => {
    api.post("/project/list", ok([]));
    api.post("/repo/activeList", ok([repo({ name: "E2E Repo" })]));
    api.post(
      "/repo/projectList",
      ok([
        { value: "group/api", name: "Group API", defaultBranch: "develop" },
        { value: "group/web", name: "Group Web", defaultBranch: null },
      ]),
    );
    api.post("/project/branchesListByCode", ok([]));

    await page.goto("/unit/projects");

    await page
      .getByRole("button", { name: "Создать проект", exact: true })
      .first()
      .click();

    const dialog = page.locator(".q-dialog").last();

    /* Выбор репозитория подгружает список его проектов. */
    const vyborRepozitoriya = dialog.locator(".gh-select").nth(0);
    await vyborRepozitoriya.locator("input").first().click();
    await page
      .locator(".gh-select__option-label", { hasText: "E2E Repo" })
      .click();

    await expect
      .poll(() => api.countCalls("POST", "/repo/projectList"))
      .toBeGreaterThan(0);

    /* Ветка выбранного проекта из провайдера попадает в поле mainBranch. */
    const vyborProekta = dialog.locator(".gh-select").nth(1);
    await vyborProekta.locator("input").first().click();
    await page
      .locator(".gh-select__option-label", { hasText: "Group API" })
      .click();

    const poleVetki = dialog
      .locator(".gh-form-field")
      .filter({ hasText: "Master ветка" })
      .locator("input")
      .first();
    await expect(poleVetki).toHaveValue("develop");

    /* Провайдер не вернул ветку — сохраняется прежнее поведение с мастер-веткой. */
    await vyborProekta.locator("input").first().click();
    await page
      .locator(".gh-select__option-label", { hasText: "Group Web" })
      .click();
    await expect(poleVetki).toHaveValue("master");
  });

});
