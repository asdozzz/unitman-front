import { expect, type Page } from "@playwright/test";

/** Вход через реальную форму. */
export async function loginViaUi(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  // Не перезагружаем страницу, если guard уже привёл на /login:
  // иначе Pinia-состояние с returnUrl потеряется.
  if (!/\/login(?:\?|$)/u.test(page.url())) {
    await page.goto("/login");
  }

  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);

  const loginResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/login") &&
      response.request().method() === "POST",
  );

  await page.getByRole("button", { name: "Вход", exact: true }).click();
  await loginResponse;
}

/** Ждёт, что пользователь оказался в приложении. */
export async function expectLoggedIn(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/unit\/list$/u);
  await expect(
    page.getByRole("heading", { name: "Юниты", exact: true }),
  ).toBeVisible();
}

/** Выход через страницу входа. */
export async function logoutViaUi(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page.locator("#login-email")).toBeVisible();
}

/** Читает `tokenData` из localStorage. */
export async function readTokenData(
  page: Page,
): Promise<{ token: string; user: { email?: string } } | null> {
  const raw = await page.evaluate(() => window.localStorage.getItem("tokenData"));

  return raw === null ? null : JSON.parse(raw);
}

/**
 * Портим `exp` access-токена в localStorage, не трогая refresh-cookie.
 *
 * Клиент считает токен просроченным и вызывает `/account/refreshToken` до
 * перехода. Подпись не проверяется клиентом, а сервер увидит уже новый токен.
 */
export async function expireAccessToken(page: Page): Promise<string> {
  const oldToken = await page.evaluate(() => {
    const raw = window.localStorage.getItem("tokenData");

    if (raw === null) {
      throw new Error("tokenData отсутствует");
    }

    const data = JSON.parse(raw) as { token: string };
    const parts = data.token.split(".");

    if (parts.length !== 3) {
      throw new Error("tokenData.token не похож на JWT");
    }

    const decode = (value: string): string =>
      atob(value.replace(/-/gu, "+").replace(/_/gu, "/"));
    const encode = (value: string): string =>
      btoa(value).replace(/\+/gu, "-").replace(/\//gu, "_").replace(/=+$/u, "");

    const payload = JSON.parse(decode(parts[1])) as Record<string, unknown>;
    payload.exp = Math.floor(Date.now() / 1000) - 60;
    data.token = [parts[0], encode(JSON.stringify(payload)), parts[2]].join(".");
    window.localStorage.setItem("tokenData", JSON.stringify(data));

    return data.token;
  });

  return oldToken;
}
