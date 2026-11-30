<script setup lang="ts">
/**
 * Оболочка глобального виджета AI-чата: шапка, режимы и секция инструментов.
 *
 * Панель ничего не знает о маршрутах и позиционировании — за это отвечает
 * [`PlavayushchiyChat`](PlavayushchiyChat.vue). Здесь только:
 * - переключение между диалогом и списком сессий;
 * - «Новый чат», «Архивировать», развернуть и закрыть;
 * - сворачиваемая секция активных инструментов.
 */
import { computed, ref } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { GhBanner, GhButton, GhIcon } from "@/components/ui";
import { useEdiniyAiAgentChat } from "@/modules/ai-chat/composables/useEdiniyAiAgentChat";
import { useStorSessiyAiChata } from "@/modules/ai-chat/store/StorSessiyAiChata";
import { useStorPaneliAiChata } from "@/modules/ai-chat/store/StorPaneliAiChata";
import { MAX_STEPS } from "@/modules/ai-chat/composables/useAiAgentChat";
import TeloChata from "@/modules/ai-chat/view/components/TeloChata.vue";
import SpisokSessiyVPaneli from "@/modules/ai-chat/view/components/SpisokSessiyVPaneli.vue";
import PanelInstrumentov from "@/modules/ai-chat/view/components/PanelInstrumentov.vue";

const { t } = useI18n();

const chat = useEdiniyAiAgentChat();
const { activeTools, stepCount, isRunning, isReadOnly } = chat;

const panel = useStorPaneliAiChata();
const { rezhim, razvernuta } = storeToRefs(panel);

const storeSessiy = useStorSessiyAiChata();
const { session } = storeToRefs(storeSessiy);

const instrumentyOtkryty = ref<boolean>(false);
const oshibkaArhivacii = ref<string | null>(null);

const metaSessii = computed<string | null>(() => {
  if (session.value === null) {
    return null;
  }

  return `${session.value.provider} / ${session.value.model}`;
});

const mozhnoArhivirovat = computed<boolean>(
  () => session.value !== null && !session.value.archived && !isReadOnly.value,
);

function noviyChat(): void {
  chat.reset();
  panel.zapomnitSessiyu(null);
  panel.pokazatChat();
  instrumentyOtkryty.value = false;
  oshibkaArhivacii.value = null;
}

function pereklyuchitInstrumenty(): void {
  instrumentyOtkryty.value = !instrumentyOtkryty.value;
}

function pereklyuchitRazmer(): void {
  panel.razvernut();
}

function zakrit(): void {
  panel.zakrit();
}

async function arhivirovat(): Promise<void> {
  const current = session.value;

  if (current === null || current.archived) {
    return;
  }

  oshibkaArhivacii.value = null;
  const result = await storeSessiy.arhivirovatSessiyu(current.id);

  if (!result.ok) {
    oshibkaArhivacii.value = result.errorDetails ?? result.errorKey ?? t("aiChat.errors.title");
  }
}
</script>

<template>
  <section class="panel" :class="{ 'panel--expanded': razvernuta }">
    <header class="panel__header">
      <div class="panel__title">
        <GhIcon name="copilot" :size="18" class="panel__title-icon" />

        <div class="panel__title-text">
          <span class="panel__title-main">{{ t("aiChat.widget.title") }}</span>
          <span v-if="metaSessii !== null" class="panel__meta">{{ metaSessii }}</span>
          <span v-else class="panel__meta">{{ t("aiChat.widget.subtitle") }}</span>
        </div>
      </div>

      <div class="panel__actions">
        <GhButton
          v-if="rezhim === 'chat'"
          variant="invisible"
          size="sm"
          icon="list-unordered"
          :ariaLabel="t('aiChat.widget.sessions')"
          :title="t('aiChat.widget.sessions')"
          @click="panel.pokazatSpisok"
        />
        <GhButton
          v-else
          variant="invisible"
          size="sm"
          icon="comment-discussion"
          :ariaLabel="t('aiChat.widget.back_to_chat')"
          :title="t('aiChat.widget.back_to_chat')"
          @click="panel.pokazatChat"
        />

        <GhButton
          v-if="rezhim === 'chat'"
          variant="invisible"
          size="sm"
          icon="plus"
          :ariaLabel="t('aiChat.widget.new_chat')"
          :title="t('aiChat.widget.new_chat')"
          :disabled="isRunning"
          @click="noviyChat"
        />

        <GhButton
          v-if="rezhim === 'chat'"
          variant="invisible"
          size="sm"
          :icon="instrumentyOtkryty ? 'chevron-up' : 'tools'"
          :ariaLabel="t('aiChat.widget.tools')"
          :aria-expanded="instrumentyOtkryty"
          :title="t('aiChat.widget.tools')"
          @click="pereklyuchitInstrumenty"
        />

        <GhButton
          v-if="mozhnoArhivirovat"
          variant="invisible"
          size="sm"
          icon="archive"
          :ariaLabel="t('aiChat.chat.archive')"
          :title="t('aiChat.chat.archive')"
          :disabled="isRunning"
          :loading="storeSessiy.arhiviruemiId === session?.id"
          @click="arhivirovat"
        />

        <GhButton
          variant="invisible"
          size="sm"
          :icon="razvernuta ? 'screen-normal' : 'screen-full'"
          :ariaLabel="razvernuta ? t('aiChat.widget.collapse') : t('aiChat.widget.expand')"
          :aria-expanded="razvernuta"
          :title="razvernuta ? t('aiChat.widget.collapse') : t('aiChat.widget.expand')"
          @click="pereklyuchitRazmer"
        />

        <GhButton
          variant="invisible"
          size="sm"
          icon="x"
          :ariaLabel="t('aiChat.widget.close')"
          :title="t('aiChat.widget.close')"
          @click="zakrit"
        />
      </div>
    </header>

    <GhBanner
      v-if="oshibkaArhivacii"
      variant="danger"
      :title="t('aiChat.errors.title')"
      class="panel__banner"
    >
      {{ oshibkaArhivacii }}
    </GhBanner>

    <div
      v-if="rezhim === 'chat' && instrumentyOtkryty"
      class="panel__tools"
    >
      <PanelInstrumentov
        :tools="activeTools"
        :step-count="stepCount"
        :max-steps="MAX_STEPS"
      />
    </div>

    <div v-show="rezhim === 'chat'" class="panel__body">
      <TeloChata />
    </div>

    <SpisokSessiyVPaneli v-if="rezhim === 'sessions'" />
  </section>
</template>

<style scoped>
.panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background-color: var(--bgColor-default);
}

.panel__header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 8px 8px 12px;
  border-bottom: 1px solid var(--borderColor-muted);
}

.panel__title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.panel__title-icon {
  color: var(--fgColor-accent);
}

.panel__title-text {
  display: flex;
  min-width: 0;
  flex-direction: column;
  line-height: var(--lineHeight-tight);
}

.panel__title-main {
  overflow: hidden;
  color: var(--fgColor-default);
  font-size: var(--fontSize-body);
  font-weight: var(--fontWeight-semibold);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.panel__meta {
  overflow: hidden;
  color: var(--fgColor-muted);
  font-size: var(--fontSize-caption);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.panel__actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
}

.panel__banner {
  flex-shrink: 0;
  margin: 8px 12px 0;
}

.panel__tools {
  flex-shrink: 0;
  max-height: 40%;
  padding: 8px 12px 0;
  overflow-y: auto;
}

.panel__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
</style>
