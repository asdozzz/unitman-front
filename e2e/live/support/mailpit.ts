import type { APIRequestContext } from "@playwright/test";
import { MAILPIT_URL } from "./config";

type MailpitMessage = {
  ID?: string;
  Id?: string;
  Subject?: string;
  To?: Array<{ Address?: string }>;
};

type MailpitList = {
  messages?: MailpitMessage[];
};

export type ReceivedEmail = {
  subject: string;
  text: string;
};

/**
 * Ждёт письмо на адрес и возвращает текст.
 *
 * Mailpit может принять письмо позже ответа API, поэтому используем polling,
 * а не фиксированную паузу.
 */
export async function waitForEmail(
  request: APIRequestContext,
  recipient: string,
  timeoutMs = 20_000,
): Promise<ReceivedEmail> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";

  while (Date.now() < deadline) {
    try {
      const listResponse = await request.get(
        `${MAILPIT_URL}/api/v1/messages?limit=50`,
      );

      if (listResponse.ok()) {
        const list = (await listResponse.json()) as MailpitList;
        const message = (list.messages ?? []).find((item) =>
          (item.To ?? []).some(
            (to) => (to.Address ?? "").toLowerCase() === recipient.toLowerCase(),
          ),
        );

        const id = message?.ID ?? message?.Id;

        if (message !== undefined && id !== undefined) {
          const detailResponse = await request.get(
            `${MAILPIT_URL}/api/v1/message/${id}`,
          );

          if (detailResponse.ok()) {
            const detail = (await detailResponse.json()) as {
              Text?: string;
              HTML?: string;
              Subject?: string;
            };

            return {
              subject: detail.Subject ?? message.Subject ?? "",
              text: `${detail.Text ?? ""}\n${detail.HTML ?? ""}`,
            };
          }
        }
      } else {
        lastError = `HTTP ${listResponse.status()}`;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(
    `Письмо для ${recipient} не найдено за ${timeoutMs} мс (${lastError})`,
  );
}

/** Достаёт 6-значный код подтверждения из текста письма. */
export function extractSixDigitCode(text: string): string {
  const match = text.match(/\b(\d{6})\b/u);

  if (match === null) {
    throw new Error(`В письме нет 6-значного кода: ${text.slice(0, 200)}`);
  }

  return match[1];
}
