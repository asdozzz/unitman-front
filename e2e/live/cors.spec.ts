import type { Response } from "@playwright/test";
import {
  ADMIN_LOGIN,
  ADMIN_PASSWORD,
  FRONT_URL,
} from "./support/config";
import { expect, test } from "./support/live";
import { expectLoggedIn, loginViaUi } from "./support/ui";

/**
 * Регрессия на баг CORS: реальный браузер обязан пройти preflight.
 *
 * Моки этого не проверяли, поэтому `CORS_ALLOW_ORIGIN='*'` и `Pragma`
 * в preflight могли ломать вход незаметно для остальных тестов.
 */
test.describe("CORS live", () => {
  test("preflight и POST /api/login проходят из origin фронта", async ({
    page,
  }) => {
    const loginResponses: Response[] = [];
    const corsErrors: string[] = [];

    page.on("response", (response) => {
      if (response.url().endsWith("/api/login")) {
        loginResponses.push(response);
      }
    });
    page.on("console", (message) => {
      if (message.type() !== "error") {
        return;
      }
      if (/CORS|Access-Control|preflight/iu.test(message.text())) {
        corsErrors.push(message.text());
      }
    });

    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await expectLoggedIn(page);

    const preflight = loginResponses.find(
      (response) => response.request().method() === "OPTIONS",
    );
    const post = loginResponses.find(
      (response) => response.request().method() === "POST",
    );

    // Playwright может не отдавать preflight в событии response.
    // Главное — POST дошёл и браузер не заблокировал его из-за CORS.
    expect(post, "после preflight должен уйти POST").toBeTruthy();

    if (preflight !== undefined) {
      const preflightHeaders = preflight.headers();

      expect(preflight.status()).toBe(200);
      expect(preflightHeaders["access-control-allow-origin"]).toBe(FRONT_URL);
      expect(preflightHeaders["access-control-allow-credentials"]).toBe("true");
    }

    if (post !== undefined) {
      expect(post.status()).toBe(200);
      expect(post.headers()["access-control-allow-origin"]).toBe(FRONT_URL);
    }

    expect(corsErrors).toEqual([]);
  });
});
