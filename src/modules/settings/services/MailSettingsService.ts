import apiClient from "@/bootstrap/apiClient";
import type { ApiResponse } from "@/bootstrap/apiClient/ApiResponse";
import type {
    NastroikiPochti,
    RezultatTestaPochty,
    SohranitNastroikiPochtyPayload,
    StatusPochty,
} from "@/modules/settings/model/NastroikiPochti";

/**
 * Сервис административных SMTP-настроек.
 *
 * Конверт ответа `{status, data}` разворачивается `apiClient`, поэтому
 * вызывающий код получает `ApiResponse<данные>` без ручного разбора.
 * Пароль никогда не читается с сервера — только `hasPassword`.
 */
class MailSettingsService {
    /** Текущие сохранённые настройки SMTP. */
    getSettings(): Promise<ApiResponse<NastroikiPochti>> {
        return apiClient.get<NastroikiPochti>("/admin/mailSettings");
    }

    /** Сохранение настроек; пустой пароль сохраняет текущий. */
    saveSettings(
        payload: SohranitNastroikiPochtyPayload,
    ): Promise<ApiResponse<NastroikiPochti>> {
        return apiClient.post<NastroikiPochti>("/admin/mailSettings", payload);
    }

    /** Статус эффективной конфигурации почты. */
    getStatus(): Promise<ApiResponse<StatusPochty>> {
        return apiClient.get<StatusPochty>("/admin/mailSettings/status");
    }

    /**
     * Отправка тестового письма.
     *
     * Получатель необязателен: без него бэкенд отправляет на email текущего
     * администратора.
     */
    sendTest(recipient?: string): Promise<ApiResponse<RezultatTestaPochty>> {
        const adres = recipient?.trim() ?? "";
        const body = adres === "" ? {} : { recipient: adres };

        return apiClient.post<RezultatTestaPochty>("/admin/mailSettings/test", body);
    }
}

export default new MailSettingsService();
