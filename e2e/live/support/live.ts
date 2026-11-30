import { test as base, expect } from "@playwright/test";
import { LiveApi } from "./api";
import { uniqueSuffix } from "./config";

export type LiveUser = {
  email: string;
  password: string;
  accountId: string;
};

export type LiveFixtures = {
  /** API-клиент с токеном бутстрап-админа. */
  admin: LiveApi;
};

/**
 * Базовый test для live-контура.
 *
 * Никаких моков API: `admin` ходит в реальный бэкенд через request-контекст
 * Playwright. Браузерные контексты изолируются Playwright между тестами.
 */
export const test = base.extend<LiveFixtures>({
  admin: async ({ request }, use) => {
    await use(await LiveApi.asAdmin(request));
  },
});

export { expect };

/** Создаёт активного пользователя с уникальным email и известным паролем. */
export async function createUser(
  admin: LiveApi,
  prefix: string,
  roles = "ROLE_USER",
): Promise<LiveUser> {
  const email = `${prefix}-${uniqueSuffix()}@e2e.local`;
  const password = "E2ePass!234";
  const accountId = await admin.createActiveAccount(email, password, roles);

  return { email, password, accountId };
}
