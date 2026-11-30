import { defineStore } from "pinia";
import type { ApiResponse } from "@/bootstrap/apiClient/ApiResponse";
import MailSettingsService from "@/modules/settings/services/MailSettingsService";
import type {
    NastroikiPochti,
    RezultatTestaPochty,
    SohranitNastroikiPochtyPayload,
    StatusPochty,
} from "@/modules/settings/model/NastroikiPochti";

export type SostoyanieNastroekPochty = {
    settings: NastroikiPochti | null;
    status: StatusPochty | null;
    loading: boolean;
    saving: boolean;
    testing: boolean;
    /** Ошибка загрузки настроек или статуса (код бэкенда либо i18n-ключ). */
    oshibkaZagruzki: string | null;
    oshibkaSohraneniya: string | null;
    /** i18n-ключ сообщения об успешном сохранении. */
    uspehSohraneniya: string | null;
    oshibkaTesta: string | null;
    /** i18n-ключ сообщения об успешной отправке теста. */
    uspehTesta: string | null;
};

/** Текст ошибки из конверта ответа; `null`, если ответ успешный. */
function tekstOshibki(response: ApiResponse<unknown>): string | null {
    if (response.status === "fail") {
        return response.data.message;
    }

    if (response.status === "error") {
        return response.message;
    }

    return null;
}

/**
 * Стора административных настроек SMTP.
 *
 * Хранит безопасную read-модель (`hasPassword`, без пароля) и эффективный
 * статус. Сообщения об успехе — i18n-ключи, ошибки — коды бэкенда, чтобы
 * вьюха могла перевести их сама.
 */
export const useStorNastroekPochty = defineStore("StorNastroekPochty", {
    state: (): SostoyanieNastroekPochty => {
        return {
            settings: null,
            status: null,
            loading: false,
            saving: false,
            testing: false,
            oshibkaZagruzki: null,
            oshibkaSohraneniya: null,
            uspehSohraneniya: null,
            oshibkaTesta: null,
            uspehTesta: null,
        };
    },
    getters: {
        /** Почта готова к отправке (БД или env-fallback). */
        configured: (state): boolean => state.status?.configured ?? false,
        /** Источник эффективной конфигурации. */
        source: (state): StatusPochty["source"] => state.status?.source ?? "none",
        /** Поля, которых не хватает для полноценной настройки. */
        missingFields: (state): string[] => state.status?.missingFields ?? [],
        /** Есть ли сохранённый пароль (сам пароль недоступен). */
        hasPassword: (state): boolean => state.settings?.hasPassword ?? false,
    },
    actions: {
        /** Загружает настройки и статус параллельно. */
        async zagruzit(): Promise<void> {
            this.loading = true;
            this.oshibkaZagruzki = null;

            const [otvetNastroek, otvetStatusa] = await Promise.all([
                MailSettingsService.getSettings(),
                MailSettingsService.getStatus(),
            ]);

            if (otvetNastroek.status === "success") {
                this.settings = otvetNastroek.data;
            } else {
                this.oshibkaZagruzki = tekstOshibki(otvetNastroek);
            }

            if (otvetStatusa.status === "success") {
                this.status = otvetStatusa.data;
            } else {
                this.oshibkaZagruzki = this.oshibkaZagruzki ?? tekstOshibki(otvetStatusa);
            }

            this.loading = false;
        },

        /**
         * Обновляет только статус.
         *
         * Нужен после сохранения и для индикатора в шапке (следующая задача).
         */
        async zagruzitStatus(): Promise<void> {
            const otvet = await MailSettingsService.getStatus();

            if (otvet.status === "success") {
                this.status = otvet.data;
                return;
            }

            this.oshibkaZagruzki = this.oshibkaZagruzki ?? tekstOshibki(otvet);
        },

        /** Сохраняет настройки и обновляет статус при успехе. */
        async sohranit(
            payload: SohranitNastroikiPochtyPayload,
        ): Promise<ApiResponse<NastroikiPochti>> {
            this.saving = true;
            this.oshibkaSohraneniya = null;
            this.uspehSohraneniya = null;

            const otvet = await MailSettingsService.saveSettings(payload);

            if (otvet.status === "success") {
                this.settings = otvet.data;
                this.uspehSohraneniya = "mail.messages.saved";
                await this.zagruzitStatus();
            } else {
                this.oshibkaSohraneniya = tekstOshibki(otvet);
            }

            this.saving = false;

            return otvet;
        },

        /** Отправляет тестовое письмо текущему администратору. */
        async otpravitTest(recipient?: string): Promise<ApiResponse<RezultatTestaPochty>> {
            this.testing = true;
            this.oshibkaTesta = null;
            this.uspehTesta = null;

            const otvet = await MailSettingsService.sendTest(recipient);

            if (otvet.status === "success") {
                this.uspehTesta = "mail.messages.test_sent";
            } else {
                this.oshibkaTesta = tekstOshibki(otvet);
            }

            this.testing = false;

            return otvet;
        },
    },
});
