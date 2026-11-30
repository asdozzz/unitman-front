import { ADMIN_LOGIN, ADMIN_PASSWORD, apiPath, FRONT_URL } from "./support/config";
import { expect, test } from "./support/live";
import { expectLoggedIn, loginViaUi } from "./support/ui";

/**
 * Cookie-эндпоинты защищены Origin + X-Requested-With (CookieAuthRequestGuard).
 * Проверяем это из браузерного контекста, где refresh-cookie уже установлена.
 */
test.describe("CSRF live", () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);
  });

  test("refresh без X-Requested-With отклоняется", async ({ page }) => {
    const response = await page.request.post(apiPath("/account/refreshToken"), {
      headers: { Origin: FRONT_URL },
    });

    expect(response.status()).toBe(403);
  });

  test("refresh с чужим Origin отклоняется", async ({ page }) => {
    const response = await page.request.post(apiPath("/account/refreshToken"), {
      headers: {
        Origin: "https://evil.example",
        "X-Requested-With": "XMLHttpRequest",
      },
    });

    expect(response.status()).toBe(403);
  });

  test("refresh с валидными Origin и X-Requested-With проходит", async ({
    page,
  }) => {
    const response = await page.request.post(apiPath("/account/refreshToken"), {
      headers: {
        Origin: FRONT_URL,
        "X-Requested-With": "XMLHttpRequest",
      },
    });

    expect(response.status()).toBe(200);

    const body = (await response.json()) as {
      status?: string;
      data?: { token?: string };
    };

    expect(body.status).toBe("success");
    expect(typeof body.data?.token).toBe("string");
  });
});
