import { ok, type ApiHandlerContext } from "../support/api";
import { repo } from "../support/data";
import { expect, test } from "../support/fixtures";

const REPOZITORII = [
  repo(),
  repo({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "other-repo",
    repoUrl: "https://github.com/example/other.git",
    type: "github",
    confirmed: false,
  }),
];

test.describe("Репозитории", () => {
  test.beforeEach(async ({ session }) => {
    await session.loginAs("admin");
  });

  test("показывает список репозиториев", async ({ page, api }) => {
    api.post("/repo/list", ok(REPOZITORII));

    await page.goto("/unit/repositories");

    await expect(
      page.getByRole("heading", { name: "Репозитории", exact: true }),
    ).toBeVisible();

    const karta = page.locator(".hranilisha-card").first();

    await expect(karta).toContainText("e2e-repo");
    await expect(karta).toContainText("gitlab");
    await expect(karta).toContainText(
      "https://gitlab.example.com/group/e2e-repo.git",
    );
  });

  test("показывает пустое состояние", async ({ page, api }) => {
    api.post("/repo/list", ok([]));

    await page.goto("/unit/repositories");

    await expect(
      page.getByText("Репозиториев пока нет", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Добавьте хранилище, чтобы создавать проекты и юниты."),
    ).toBeVisible();
  });

  test("фильтрует по имени или URL", async ({ page, api }) => {
    api.post("/repo/list", ok(REPOZITORII));

    await page.goto("/unit/repositories");

    await expect(page.getByText("e2e-repo", { exact: true })).toBeVisible();

    await page
      .locator('input[placeholder="Название или URL репозитория"]')
      .fill("other");

    await expect(page.getByText("other-repo", { exact: true })).toBeVisible();
    await expect(page.getByText("e2e-repo", { exact: true })).toHaveCount(0);
  });

  test("показывает выбор проектов в форме после ввода токена", async ({ page, api }) => {
    api.post("/repo/list", ok([]));
    api.post(
      "/repo/projectList",
      ok([{ value: "group/api", name: "Group API", defaultBranch: "main" }]),
    );

    await page.goto("/unit/repositories");
    await page.getByRole("button", { name: "Добавить репозиторий" }).click();

    await expect(
      page.getByText("Укажите токен, чтобы выбрать проекты репозитория"),
    ).toBeVisible();

    await page.locator('input[type="password"]').fill("token-value");

    const knopkaVybor = page.getByRole("button", { name: "Выбор проектов" });
    await expect(knopkaVybor).toBeVisible();
    await knopkaVybor.click();

    await expect(page.getByText("Group API", { exact: true })).toBeVisible();
    await page.getByText("Group API", { exact: true }).click();
    await page.getByRole("button", { name: "Применить" }).click();

    await expect(
      page.getByText("Выбрано проектов: 1", { exact: true }),
    ).toBeVisible();
  });

  test("создаёт выбранные проекты из карточки репозитория", async ({ page, api }) => {
    api.post("/repo/list", ok([repo()]));
    api.post(
      "/repo/projectList",
      ok([{ value: "group/api", name: "Group API", defaultBranch: "main" }]),
    );
    api.post("/project/list", ok([]));

    let payload: unknown = null;
    api.post("/project/addMany", (context: ApiHandlerContext) => {
      payload = context.body;

      return ok({ created: ["project-api"], skipped: [] });
    });

    await page.goto("/unit/repositories");

    await page.getByRole("button", { name: "Выбор проектов" }).click();

    await expect(page.getByText("Group API", { exact: true })).toBeVisible();
    await page.getByText("Group API", { exact: true }).click();
    await page.getByRole("button", { name: "Создать (1)" }).click();

    await expect.poll(() => payload).not.toBeNull();
    expect(payload).toEqual({
      repoId: "33333333-3333-4333-8333-333333333333",
      projects: [
        { code: "group/api", name: "Group_API", mainBranch: "main" },
      ],
    });
  });
});
