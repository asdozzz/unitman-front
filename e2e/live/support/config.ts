/**
 * Конфигурация live-контура.
 *
 * Все адреса нормализуются без хвостового слэша. `API_URL` уже содержит
 * префикс `/api`: отдельные методы добавляют только путь ресурса.
 */

function withoutTrailingSlash(value: string): string {
  return value.replace(/\/+$/u, "");
}

export const LIVE = process.env.E2E_LIVE_STACK === "1";

export const API_URL = withoutTrailingSlash(
  process.env.E2E_API_URL ?? "http://127.0.0.1:18082/api",
);

export const FRONT_URL = withoutTrailingSlash(
  process.env.E2E_BASE_URL ??
    process.env.E2E_FRONT_URL ??
    "http://127.0.0.1:18033",
);

export const MAILPIT_URL = withoutTrailingSlash(
  process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:18025",
);

export const ADMIN_LOGIN = process.env.E2E_ADMIN_LOGIN ?? "admin@admin.ru";
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "admin";

/** Уникальный суффикс для сущностей конкретного прогона/теста. */
export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Адрес ресурса API: путь начинается со слэша, префикс `/api` уже в базе. */
export function apiPath(path: string): string {
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
