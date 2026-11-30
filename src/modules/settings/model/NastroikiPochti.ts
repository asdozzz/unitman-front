import type { Schema } from "@/api/types";

/**
 * Модель настроек SMTP администратора.
 *
 * Типы read-моделей и результата теста берутся прямо из сгенерированной
 * OpenAPI-схемы: ручное дублирование полей разошлось бы с бэкендом. Пароль
 * никогда не приходит с сервера — только флаг `hasPassword`.
 */
export type NastroikiPochti = Schema<"MailSettings">;
export type StatusPochty = Schema<"MailStatus">;
export type RezultatTestaPochty = Schema<"MailTestResult">;

export type ShifrovaniePochty = NastroikiPochti["encryption"];
export type IstochnikPochty = StatusPochty["source"];

/** Состояние формы редактирования SMTP-настроек. */
export type FormaNastroekPochty = {
    enabled: boolean;
    host: string;
    port: number;
    encryption: ShifrovaniePochty;
    username: string;
    /** Открытый пароль; пустая строка означает «оставить текущий». */
    password: string;
    /** Явное удаление сохранённого пароля. */
    clearPassword: boolean;
    fromAddress: string;
    fromName: string;
};

/**
 * Тело запроса `POST /admin/mailSettings`.
 *
 * Контракт объявляет тело inline, поэтому тип задан здесь. `password` не
 * обязателен: пустое значение сохраняет существующий пароль, `clearPassword`
 * удаляет его.
 */
export type SohranitNastroikiPochtyPayload = {
    enabled?: boolean;
    host: string;
    port: number;
    encryption: ShifrovaniePochty;
    username?: string;
    password?: string;
    clearPassword?: boolean;
    fromAddress: string;
    fromName?: string;
};

/**
 * Коды ошибок бэкенда (`mail_settings.*`) и их i18n-ключи.
 *
 * Стора и вьюха хранят именно код или готовый ключ, а не текст: перевод
 * подставляется на этапе отображения.
 */
const KLYUCHI_OSHIBOK: Record<string, string> = {
    "mail_settings.invalid_host": "mail.errors.invalid_host",
    "mail_settings.invalid_port": "mail.errors.invalid_port",
    "mail_settings.invalid_encryption": "mail.errors.invalid_encryption",
    "mail_settings.invalid_from_address": "mail.errors.invalid_from_address",
    "mail_settings.username_too_long": "mail.errors.username_too_long",
    "mail_settings.from_name_too_long": "mail.errors.from_name_too_long",
    "mail_settings.not_configured": "mail.errors.not_configured",
    "mail_settings.send_failed": "mail.errors.send_failed",
    "mail_settings.invalid_dsn": "mail.errors.invalid_dsn",
    "mail_settings.key_not_configured": "mail.errors.key_not_configured",
    "mail_settings.invalid_key": "mail.errors.invalid_key",
    "mail_settings.encrypt_failed": "mail.errors.encrypt_failed",
    "mail_settings.decrypt_failed": "mail.errors.decrypt_failed",
    "security.access_denied": "mail.errors.access_denied",
};

/** i18n-ключ для кода ошибки бэкенда либо `null`, если код неизвестен. */
export function klyuchOshibkiPochty(code: string): string | null {
    return KLYUCHI_OSHIBOK[code] ?? null;
}

/** Заполняет форму значениями сохранённых настроек (пароль всегда пустой). */
export function formaIzNastroek(settings: NastroikiPochti): FormaNastroekPochty {
    return {
        enabled: settings.enabled,
        host: settings.host,
        port: settings.port,
        encryption: settings.encryption,
        username: settings.username,
        password: "",
        clearPassword: false,
        fromAddress: settings.fromAddress,
        fromName: settings.fromName,
    };
}
