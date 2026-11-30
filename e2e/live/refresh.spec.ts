import { ADMIN_LOGIN, ADMIN_PASSWORD } from "./support/config";
import { expect, test } from "./support/live";
import {
  expectLoggedIn,
  expireAccessToken,
  loginViaUi,
  readTokenData,
} from "./support/ui";

test.describe("Refresh live", () => {
  test("просроченный access-токен обновляется по refresh-cookie", async ({
    page,
  }) => {
    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);

    const oldToken = await expireAccessToken(page);
    const refreshResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/account/refreshToken") &&
        response.request().method() === "POST",
    );

    await page.goto("/unit/list");

    const response = await refreshResponse;

    expect(response.status()).toBe(200);

    const tokenData = await readTokenData(page);

    expect(tokenData).not.toBeNull();
    expect(tokenData?.token).not.toBe(oldToken);
    await expectLoggedIn(page);
  });
});
