<script setup lang="ts">
/**
 * Список сессий AI-чата внутри глобального виджета.
 *
 * Полностью серверный список: пустые сессии скрыты, превью одно на карточку,
 * пагинация и поиск выполняются на бэкенде. Активную сессию можно
 * архивировать, архивную — открыть или удалить.
 */
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import {
    GhBanner,
    GhButton,
    GhDialog,
    GhEmptyState,
    GhInput,
} from "@/components/ui";
import { useEdiniyAiAgentChat } from "@/modules/ai-chat/composables/useEdiniyAiAgentChat";
import { useStorSessiyAiChata } from "@/modules/ai-chat/store/StorSessiyAiChata";
import { useStorPaneliAiChata } from "@/modules/ai-chat/store/StorPaneliAiChata";
import type {
    AiChatServiceResult,
    AiChatSession,
} from "@/modules/ai-chat/model/types";
import KartaSessiiAiChata from "@/modules/ai-chat/view/components/KartaSessiiAiChata.vue";

const { t } = useI18n();

const chat = useEdiniyAiAgentChat();
const panel = useStorPaneliAiChata();
const store = useStorSessiyAiChata();

const {
    items,
    total,
    limit,
    offset,
    hasMore,
    loaderSpiska,
    oshibkaSpiska,
    session,
    udalyayemiId,
} = storeToRefs(store);

const poisk = ref<string>("");
const includeArchived = ref<boolean>(false);
const oshibkaDeystviya = ref<string | null>(null);
const kUdaleniyu = ref<AiChatSession | null>(null);

const pokazatUdalenie = computed<boolean>({
    get: () => kUdaleniyu.value !== null,
    set: (value: boolean) => {
        if (!value) {
            kUdaleniyu.value = null;
        }
    },
});

const pervayaStranica = computed<number>(() => (total.value === 0 ? 0 : offset.value + 1));
const poslednyayaStranica = computed<number>(
    () => Math.min(offset.value + limit.value, total.value),
);

const pustSpisok = computed<boolean>(
    () => !loaderSpiska.value && items.value.length === 0,
);

/** Каждое открытие режима списка перечитывает первую страницу. */
watch(
    () => panel.pokazyvaetSpisok,
    (pokazat) => {
        if (!pokazat) {
            return;
        }

        oshibkaDeystviya.value = null;
        store.sbrositSpisok();
        poisk.value = "";
        includeArchived.value = false;
        void store.zagruzitSpisok({ includeArchived: false, offset: 0 });
    },
    { immediate: true },
);

function izmenitPoisk(value: string | number | null): void {
    poisk.value = value === null ? "" : String(value);
    store.zadatPoiskSDebounce(poisk.value);
}

function izmenitArhiv(event: Event): void {
    const target = event.target as HTMLInputElement | null;

    includeArchived.value = target?.checked === true;
    store.sbrositPaginaciyu();
    void store.zagruzitSpisok({
        includeArchived: includeArchived.value,
        offset: 0,
    });
}

/** Открывает сессию и переключает виджет в режим диалога. */
async function otkryt(vybrannaaya: AiChatSession): Promise<void> {
    oshibkaDeystviya.value = null;

    const uspeh = await chat.loadSessionById(vybrannaaya.id);

    if (!uspeh) {
        oshibkaDeystviya.value = store.oshibkaSessii ?? t("aiChat.errors.title");

        return;
    }

    panel.pokazatChat();
}

function novayaSessiya(): void {
    chat.reset();
    panel.zapomnitSessiyu(null);
    panel.pokazatChat();
}

function tekstOshibki(result: AiChatServiceResult<unknown>): string {
    if (result.errorDetails !== null && result.errorDetails !== "") {
        return result.errorDetails;
    }

    return result.errorKey === null ? t("aiChat.errors.title") : t(result.errorKey);
}

async function arhivirovat(vybrannaaya: AiChatSession): Promise<void> {
    oshibkaDeystviya.value = null;

    const result = await store.arhivirovatSessiyu(vybrannaaya.id);

    if (!result.ok) {
        oshibkaDeystviya.value = tekstOshibki(result);
    }
}

function zaprositUdalenie(vybrannaaya: AiChatSession): void {
    if (!vybrannaaya.archived) {
        return;
    }

    oshibkaDeystviya.value = null;
    kUdaleniyu.value = vybrannaaya;
}

async function podtverditUdalenie(): Promise<void> {
    const vybrannaaya = kUdaleniyu.value;

    if (vybrannaaya === null) {
        return;
    }

    const bilaOtkryta = session.value?.id === vybrannaaya.id;
    const result = await store.udalitSessiyu(vybrannaaya.id);

    if (!result.ok) {
        oshibkaDeystviya.value = tekstOshibki(result);

        return;
    }

    kUdaleniyu.value = null;

    // Удалённая сессия больше не существует: чистим и ленту агента, и ссылку
    // для восстановления после перезагрузки.
    if (bilaOtkryta) {
        chat.reset();
    }

    if (panel.posledniyIdSessii === vybrannaaya.id) {
        panel.zapomnitSessiyu(null);
    }
}

function sleduyushaya(): void {
    void store.sleduyushayaStranica();
}

function predidushaya(): void {
    void store.predidushayaStranica();
}
</script>

<template>
    <div class="spisok">
        <div class="spisok__toolbar">
            <GhInput
                :model-value="poisk"
                type="search"
                icon="search"
                :placeholder="t('aiChat.sessions.search_placeholder')"
                @update:model-value="izmenitPoisk"
            />

            <label class="spisok__toggle">
                <input
                    type="checkbox"
                    :checked="includeArchived"
                    @change="izmenitArhiv"
                />
                <span>{{ t("aiChat.sessions.include_archived") }}</span>
            </label>
        </div>

        <GhBanner
            v-if="oshibkaSpiska"
            variant="danger"
            :title="t('aiChat.sessions.load_error_title')"
            class="spisok__banner"
        >
            {{ oshibkaSpiska }}
        </GhBanner>

        <GhBanner
            v-if="oshibkaDeystviya"
            variant="danger"
            :title="t('aiChat.errors.title')"
            class="spisok__banner"
        >
            {{ oshibkaDeystviya }}
        </GhBanner>

        <div v-if="loaderSpiska" class="spisok__loading">
            {{ t("aiChat.sessions.loading") }}
        </div>

        <GhEmptyState
            v-else-if="pustSpisok"
            icon="comment-discussion"
            :title="t('aiChat.sessions.empty_title')"
            :description="t('aiChat.sessions.empty_description')"
        >
            <template #actions>
                <GhButton
                    variant="primary"
                    size="sm"
                    icon="plus"
                    :label="t('aiChat.sessions.new_session')"
                    @click="novayaSessiya"
                />
            </template>
        </GhEmptyState>

        <div v-else class="spisok__items">
            <KartaSessiiAiChata
                v-for="element in items"
                :key="element.id"
                :session="element"
                compact
                @open="otkryt(element)"
                @archive="arhivirovat(element)"
                @delete="zaprositUdalenie(element)"
            />
        </div>

        <footer v-if="total > 0" class="spisok__pagination">
            <span class="spisok__range">
                {{ t("aiChat.sessions.range", { from: pervayaStranica, to: poslednyayaStranica, total }) }}
            </span>

            <div class="spisok__pagination-actions">
                <GhButton
                    size="sm"
                    icon="arrow-left"
                    :aria-label="t('aiChat.sessions.previous')"
                    :disabled="offset === 0 || loaderSpiska"
                    @click="predidushaya"
                />
                <GhButton
                    size="sm"
                    icon-right="arrow-right"
                    :aria-label="t('aiChat.sessions.next')"
                    :disabled="!hasMore || loaderSpiska"
                    @click="sleduyushaya"
                />
            </div>
        </footer>

        <GhDialog
            v-model="pokazatUdalenie"
            :title="t('aiChat.sessions.delete_confirm_title')"
            width="420px"
        >
            <p class="spisok__dialog-text">
                {{ t("aiChat.sessions.delete_confirm_description", { title: kUdaleniyu?.title }) }}
            </p>
            <p class="spisok__dialog-warning">
                {{ t("aiChat.sessions.delete_confirm_warning") }}
            </p>

            <template #footer>
                <GhButton
                    :label="t('common.buttons.cancel')"
                    @click="pokazatUdalenie = false"
                />
                <GhButton
                    variant="danger"
                    icon="trash"
                    :label="t('aiChat.sessions.delete')"
                    :loading="udalyayemiId !== null"
                    @click="podtverditUdalenie"
                />
            </template>
        </GhDialog>
    </div>
</template>

<style scoped>
.spisok {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    padding: 12px;
    overflow-y: auto;
}

.spisok__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.spisok__toolbar :deep(.gh-input) {
    flex: 1 1 180px;
}

.spisok__toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--fgColor-default);
    font-size: var(--fontSize-caption);
    cursor: pointer;
}

.spisok__banner {
    flex-shrink: 0;
}

.spisok__loading {
    padding: 24px;
    color: var(--fgColor-muted);
    text-align: center;
}

.spisok__items {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.spisok__pagination {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 4px;
}

.spisok__range {
    color: var(--fgColor-muted);
    font-size: var(--fontSize-caption);
}

.spisok__pagination-actions {
    display: flex;
    gap: 8px;
}

.spisok__dialog-text {
    margin: 0;
    font-size: var(--fontSize-body);
}

.spisok__dialog-warning {
    margin: 8px 0 0;
    color: var(--fgColor-danger);
    font-size: var(--fontSize-caption);
}
</style>
