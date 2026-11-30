import { request } from "@playwright/test";
import {
  ADMIN_LOGIN,
  ADMIN_PASSWORD,
  API_URL,
  FRONT_URL,
  LIVE,
} from "./support/config";

/**
 * Проверяет, что живой стенд поднят, и что бутстрап-админ может войти.
 *
 * Скрипт не пересоздаёт БД: это делает `unitman/scripts/e2e/reset.sh`.
 * Здесь только fail-fast с понятным сообщением, чтобы не тратить 30 секунд
 * на каждый тест при недоступном бэкенде.
 */
export default async function globalSetup(): Promise<void> {
  if (!LIVE) {
    return;
  }

  const context = await request.newContext();

  try {
    await waitForUrl(context, `${API_URL}/doc.json`, "API");
    await waitForUrl(context, `${FRONT_URL}/`, "Фронт");

    const response = await context.post(`${API_URL}/login`, {
      data: { username: ADMIN_LOGIN, password: ADMIN_PASSWORD },
    });

    if (!response.ok()) {
      throw new Error(
        `Не удалось войти бутстрап-админом ${ADMIN_LOGIN}: ` +
          `HTTP ${response.status()} ${await response.text()}`,
      );
    }
  } finally {
    await context.dispose();
  }
}

async function waitForUrl(
  context: Awaited<ReturnType<typeof request.newContext>>,
  url: string,
  name: string,
): Promise<void> {
  const deadline = Date.now() + 120_000;
  let lastError = "";

  while (Date.now() < deadline) {
    try {
      const response = await context.get(url, { timeout: 3_000 });

      if (response.ok()) {
        return;
      }

      lastError = `HTTP ${response.status()}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }

  throw new Error(
    `${name} недоступен по ${url} за 120 секунд (${lastError}). ` +
      "Запустите unitman/scripts/e2e/up.sh.",
  );
}
