import { uniqueSuffix } from "./support/config";
import { expect, test } from "./support/live";
import { extractSixDigitCode, waitForEmail } from "./support/mailpit";
import { loginViaUi } from "./support/ui";

test.describe("Регистрация и активация live", () => {
  test("регистрация, письмо и подтверждение email", async ({
    page,
    request,
    admin,
  }) => {
    const email = `e2e-register-${uniqueSuffix()}@e2e.local`;
    const password = "E2ePass!234";

    await page.goto("/register");
    await page.locator("#register-email").fill(email);
    await page.locator("#register-password").fill(password);
    await page.locator("#register-password-repeat").fill(password);
    await page.getByRole("button", { name: "Зарегистрироваться", exact: true }).click();

    await expect(page).toHaveURL(/\/verify-email/u);

    const message = await waitForEmail(request, email);
    const code = extractSixDigitCode(message.text);

    await page.locator("#verify-code").fill(code);
    await page.getByRole("button", { name: "Подтвердить", exact: true }).click();

    await expect(page.getByText("Email подтверждён", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Аккаунт ожидает активации администратором."),
    ).toBeVisible();

    const account = await admin.findAccountByEmail(email);

    expect(account?.id).toBeTruthy();
  });

  test("после активации вход ведёт в приложение", async ({
    page,
    request,
    admin,
  }) => {
    const email = `e2e-activated-${uniqueSuffix()}@e2e.local`;
    const password = "E2ePass!234";

    await admin.requestRegistration(email, password);
    const message = await waitForEmail(request, email);
    await admin.verifyEmail(email, extractSixDigitCode(message.text));

    const account = await admin.findAccountByEmail(email);

    if (account === null) {
      throw new Error(`Аккаунт ${email} не найден после подтверждения email`);
    }

    await loginViaUi(page, email, password);

    await expect(page).toHaveURL(/\/pending$/u);
    await expect(
      page.getByText("Аккаунт ожидает активации", { exact: true }).first(),
    ).toBeVisible();

    await admin.activateAccount(account.id);
    await page.goto("/login");

    const logout = page.getByRole("button", { name: "Выйти", exact: true });

    if (await logout.isVisible()) {
      await logout.click();
    }

    await loginViaUi(page, email, password);

    await expect(page).toHaveURL(/\/unit\/list$/u);
  });
});
