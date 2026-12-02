import { ok } from "../support/api";
import { project } from "../support/data";
import { expect, test } from "../support/fixtures";

/**
 * Редактирование основной ветки проекта в табе «Данные проекта».
 *
 * Вынесено из `projects.spec.ts`, чтобы сценарии списка/создания проектов
 * не смешивались с правкой `mainBranch` при ревью.
 */
test.describe("Редактирование основной ветки проекта", () => {
  test.beforeEach(async ({ session }) => {
    await session.loginAs("admin");
  });

  test("edits project main branch", async ({ page, api }) => {
    const projectId = "22222222-2222-4222-8222-222222222222";
    /*
     * Текущая ветка намеренно отсутствует в подсказках: QSelect после каждого
     * серверного поиска подсвечивает опцию с текущим значением, и Enter выбрал
     * бы её вместо ручного ввода. Без совпадения `new-value-mode` добавляет
     * ровно набранное значение.
     */
    const currentBranch = "release/current";
    const newBranch = "release/e2e-main-branch";

    api.post(/^\/project\/read\//, ok(project({ mainBranch: currentBranch })));
    api.post(
      "/project/branchesList",
      ok([{ name: "main" }, { name: "develop" }]),
    );
    api.post("/project/updateData", ok(null));

    await page.goto(`/unit/projects/${projectId}/home`);

    /* Форма берёт текущую ветку проекта из `POST /project/read/{id}`. */
    const form = page.locator(".edit-project__form");
    const poleVetki = form
      .locator(".gh-form-field")
      .filter({ hasText: "Основная ветка" })
      .locator("input")
      .first();

    await expect(poleVetki).toHaveValue(currentBranch);

    /* При открытии формы подсказки веток запрашиваются у сервера. */
    await expect
      .poll(() => api.countCalls("POST", "/project/branchesList"))
      .toBeGreaterThan(0);

    /*
     * Ручной ввод ветки, которой нет в подсказках (`add-unique`).
     * Печатаем посимвольно: `fill()` конфликтует с `fill-input` Quasar.
     */
    await poleVetki.click();
    await poleVetki.press("Control+A");
    await poleVetki.pressSequentially(newBranch);

    /*
     * Ввод пробрасывается в серверный поиск как `query`. Проверяем до Enter:
     * фиксация значения перезапускает фильтр Quasar с пустым запросом.
     */
    await expect
      .poll(() =>
        api
          .callsFor("POST", "/project/branchesList")
          .some(
            (call) =>
              (call.body as { query?: string | null } | null)?.query ===
              newBranch,
          ),
      )
      .toBe(true);

    await poleVetki.press("Enter");
    await expect(poleVetki).toHaveValue(newBranch);

    await form.getByRole("button", { name: "Сохранить" }).click();

    await expect(page.locator(".q-notification")).toContainText("Успех операции");

    const updateCall = api.lastCall("POST", "/project/updateData");
    expect(updateCall).not.toBeNull();
    expect(
      (updateCall?.body as { mainBranch?: string } | null)?.mainBranch,
    ).toBe(newBranch);

    /* После сохранения форма остаётся с введённой веткой. */
    await expect(poleVetki).toHaveValue(newBranch);
  });

  test("выбор варианта из списка не дублирует значение", async ({
    page,
    api,
  }) => {
    const projectId = "22222222-2222-4222-8222-222222222222";

    /*
     * Текущая ветка «main» есть в подсказках: проверяется путь клика по
     * готовой опции. Без `hide-selected` QSelect рендерит выбранное значение
     * рядом с input, и поле показывает его дважды («mainmain»).
     */
    api.post(/^\/project\/read\//, ok(project({ mainBranch: "main" })));
    api.post(
      "/project/branchesList",
      ok([{ name: "main" }, { name: "develop" }]),
    );
    api.post("/project/updateData", ok(null));

    await page.goto(`/unit/projects/${projectId}/home`);

    const form = page.locator(".edit-project__form");
    const poleVetki = form
      .locator(".gh-form-field")
      .filter({ hasText: "Основная ветка" })
      .locator("input")
      .first();

    await expect(poleVetki).toHaveValue("main");

    /* Открываем список и выбираем другую готовую опцию. */
    await poleVetki.click();
    await page.locator(".gh-select__option-label", { hasText: "develop" }).click();

    /* Значение ровно одно: дубль «developdevelop» — регрессия hide-selected. */
    await expect(poleVetki).toHaveValue("develop");

    await form.getByRole("button", { name: "Сохранить" }).click();

    const updateCall = api.lastCall("POST", "/project/updateData");
    expect(
      (updateCall?.body as { mainBranch?: string } | null)?.mainBranch,
    ).toBe("develop");
  });

  test("не отправляет пустую основную ветку", async ({ page, api }) => {
    const projectId = "22222222-2222-4222-8222-222222222222";

    /* Пустая ветка проекта: форма сразу показывает ошибку обязательности. */
    api.post(/^\/project\/read\//, ok(project({ mainBranch: "" })));
    api.post(
      "/project/branchesList",
      ok([{ name: "main" }, { name: "develop" }]),
    );
    api.post("/project/updateData", ok(null));

    await page.goto(`/unit/projects/${projectId}/home`);

    const form = page.locator(".edit-project__form");
    const poleVetki = form
      .locator(".gh-form-field")
      .filter({ hasText: "Основная ветка" })
      .locator("input")
      .first();

    await expect(poleVetki).toHaveValue("");
    await expect(
      form.getByText("Обязательное поле", { exact: true }),
    ).toBeVisible();

    const updateRequest = page
      .waitForResponse(
        (response) => response.url().includes("/project/updateData"),
        { timeout: 500 },
      )
      .then(() => true)
      .catch(() => false);

    await form.getByRole("button", { name: "Сохранить" }).click();

    /* Защита не даёт отправить форму: сетевого запроса нет. */
    expect(await updateRequest).toBe(false);
    expect(api.countCalls("POST", "/project/updateData")).toBe(0);
  });
});
