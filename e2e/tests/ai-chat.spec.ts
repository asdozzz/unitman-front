import { expect, test } from "../support/fixtures";

/**
 * Глобальный виджет AI-чата.
 *
 * Отдельных страниц больше нет: чат открывается плавающей кнопкой, кнопкой в
 * шапке и хоткеем `g c`, а список сессий живёт внутри виджета.
 */
test.describe("AI-чат", () => {
  test.beforeEach(async ({ session }) => {
    await session.loginAs("admin");
  });

  /** Панель виджета; её доступное имя — заголовок «AI-помощник». */
  function panel(page: import("@playwright/test").Page) {
    return page.getByRole("complementary", { name: "AI-помощник" });
  }

  test("открывается плавающей кнопкой и показывает пустой чат", async ({
    page,
  }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Открыть AI-помощника" }).click();

    await expect(panel(page)).toBeVisible();
    await expect(
      panel(page).getByText("Реквизиты OpenCode не настроены", { exact: true }),
    ).toBeVisible();
    await expect(
      panel(page).getByText("Начните диалог", { exact: true }),
    ).toBeVisible();
  });

  test("баннер без реквизитов ведёт сразу на таб OpenCode", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Открыть AI-помощника" }).click();

    await panel(page)
      .getByRole("button", { name: "Открыть настройки аккаунта" })
      .click();

    await expect(page).toHaveURL(/\/account\/settings\?tab=opencode$/);
  });

  test("открывается кнопкой в шапке", async ({ page }) => {
    await page.goto("/");

    await page
      .getByRole("button", { name: "AI-помощник", exact: true })
      .click();

    await expect(panel(page)).toBeVisible();
  });

  test("закрывается кнопкой закрытия", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Открыть AI-помощника" }).click();

    await panel(page)
      .getByRole("button", { name: "Закрыть AI-помощника" })
      .click();

    await expect(panel(page)).toHaveCount(0);
  });

  test("открывается и закрывается хоткеем g c", async ({ page }) => {
    await page.goto("/");

    await page.keyboard.press("g");
    await page.keyboard.press("c");

    await expect(panel(page)).toBeVisible();

    await page.keyboard.press("g");
    await page.keyboard.press("c");

    await expect(panel(page)).toHaveCount(0);
  });

  test("закрывается по Escape", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Открыть AI-помощника" }).click();

    await expect(panel(page)).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(panel(page)).toHaveCount(0);
  });

  test("показывает список сессий внутри виджета", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Открыть AI-помощника" }).click();

    await panel(page)
      .getByRole("button", { name: "Сессии", exact: true })
      .click();

    await expect(
      panel(page).getByText("Сессий пока нет", { exact: true }),
    ).toBeVisible();
    await expect(
      panel(page).getByRole("button", { name: "Новая сессия" }),
    ).toBeVisible();

    await panel(page)
      .getByRole("button", { name: "Вернуться в чат", exact: true })
      .click();

    await expect(
      panel(page).getByText("Начните диалог", { exact: true }),
    ).toBeVisible();
  });

  test("остаётся открытым после перезагрузки страницы", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Открыть AI-помощника" }).click();

    await expect(panel(page)).toBeVisible();

    await page.goto("/unit/list");

    await expect(panel(page)).toBeVisible();
  });

  test("legacy /ai/chat открывает виджет и уводит на главную", async ({
    page,
  }) => {
    await page.goto("/ai/chat");

    await expect(panel(page)).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });
});
