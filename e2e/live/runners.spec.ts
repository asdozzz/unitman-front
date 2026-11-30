import { ADMIN_LOGIN, ADMIN_PASSWORD, uniqueSuffix } from "./support/config";
import { expect, test } from "./support/live";
import { loginViaUi } from "./support/ui";

test.describe("Раннеры live", () => {
  test("зарегистрированный раннер виден в списке", async ({ page, admin }) => {
    const hostname = `e2e-runner-${uniqueSuffix()}`;
    const publicAddress = "http://127.0.0.1:8087";

    const runner = await admin.registerRunner(hostname);

    await admin.setPublicAddress(runner.runnerId, publicAddress);
    await admin.sendHealth(runner);

    await loginViaUi(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await page.goto("/runner/list");

    await expect(
      page.getByRole("heading", { name: "Раннеры", exact: true }),
    ).toBeVisible();

    const card = page
      .locator(".runner-card")
      .filter({ hasText: runner.runnerId });

    await expect(card).toBeVisible();
    await expect(card).toContainText(publicAddress);
  });
});
