/**
 * Состояние глобального виджета AI-чата.
 *
 * Виджет живёт вне маршрутов: он открывается с любой страницы, поэтому его
 * состояние не может принадлежать ни одному view. Стор хранит:
 * - открыт ли виджет и в каком режиме (`chat` или `sessions`);
 * - развёрнут ли он на большую часть экрана;
 * - идентификатор последней сессии, чтобы восстановить диалог после
 *   перезагрузки страницы.
 *
 * Открытость виджета и последняя сессия сохраняются в `AppSettings`, поэтому
 * после reload пользователь возвращается в тот же диалог. Сам агентный цикл
 * сюда не входит: единственный экземпляр живёт в
 * [`useEdiniyAiAgentChat`](../composables/useEdiniyAiAgentChat.ts).
 */

import { defineStore } from "pinia";
import { loadAppSettings, saveAppSettings } from "@/utils/appSettings";

/** Режим тела виджета. */
export type RezhimPaneliAiChata = "chat" | "sessions";

export type StorPaneliAiChataState = {
    /** Виджет открыт. */
    otkryta: boolean;
    /** Что показывать: диалог или список сессий. */
    rezhim: RezhimPaneliAiChata;
    /** Виджет развёрнут на большую часть экрана. */
    razvernuta: boolean;
    /** Последняя открытая сессия; восстанавливается после reload. */
    posledniyIdSessii: string | null;
};

/** Начальное состояние читается из локальных настроек устройства. */
function nachalnoeSostoyanie(): StorPaneliAiChataState {
    const nastroiki = loadAppSettings();

    return {
        otkryta: nastroiki.aiChatOpen,
        rezhim: "chat",
        razvernuta: false,
        posledniyIdSessii: nastroiki.aiChatSessionId,
    };
}

export const useStorPaneliAiChata = defineStore("StorPaneliAiChata", {
    state: (): StorPaneliAiChataState => nachalnoeSostoyanie(),

    getters: {
        /** Виджет открыт в режиме диалога. */
        pokazyvaetChat: (state): boolean => state.otkryta && state.rezhim === "chat",

        /** Виджет открыт в режиме списка сессий. */
        pokazyvaetSpisok: (state): boolean => state.otkryta && state.rezhim === "sessions",
    },

    actions: {
        /** Открывает виджет; режим можно задать явно. */
        otkryt(rezhim: RezhimPaneliAiChata = "chat"): void {
            this.otkryta = true;
            this.rezhim = rezhim;
            saveAppSettings({ aiChatOpen: true });
        },

        /** Закрывает виджет, сохраняя выбранный режим и сессию. */
        zakrit(): void {
            this.otkryta = false;
            saveAppSettings({ aiChatOpen: false });
        },

        /** Переключает видимость виджета. */
        pereklyuchit(): void {
            if (this.otkryta) {
                this.zakrit();

                return;
            }

            this.otkryt();
        },

        /** Показывает диалог. */
        pokazatChat(): void {
            this.otkryta = true;
            this.rezhim = "chat";
            saveAppSettings({ aiChatOpen: true });
        },

        /** Показывает список сессий. */
        pokazatSpisok(): void {
            this.otkryta = true;
            this.rezhim = "sessions";
            saveAppSettings({ aiChatOpen: true });
        },

        /** Разворачивает или сворачивает виджет. */
        razvernut(znachenie?: boolean): void {
            this.razvernuta = znachenie ?? !this.razvernuta;
        },

        /** Запоминает открытую сессию, чтобы восстановить её после reload. */
        zapomnitSessiyu(id: string | null): void {
            this.posledniyIdSessii = id;
            saveAppSettings({ aiChatSessionId: id });
        },

        /** Полный сброс — при выходе из аккаунта. */
        sbrosit(): void {
            this.otkryta = false;
            this.rezhim = "chat";
            this.razvernuta = false;
            this.posledniyIdSessii = null;
            saveAppSettings({ aiChatOpen: false, aiChatSessionId: null });
        },
    },
});

export default useStorPaneliAiChata;
