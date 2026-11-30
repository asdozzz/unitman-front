<script setup lang="ts">
/**
 * Глобальный виджет AI-чата: плавающая кнопка и окно поверх контента.
 *
 * Компонент смонтирован в [`App.vue`](../../../../App.vue:1) и живёт всё время
 * авторизованной сессии, поэтому открытый диалог не сбрасывается при переходах
 * между страницами. Позиционирование и размеры — здесь; содержимое — в
 * [`PanelAiChata`](PanelAiChata.vue).
 *
 * Доступность:
 * - FAB связан с панелью через `aria-controls`/`aria-expanded`;
 * - при открытии фокус переходит в панель, при закрытии возвращается на FAB;
 * - `Esc` закрывает виджет, но не перехватывает событие у открытых модалок.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { GhIcon } from "@/components/ui";
import { useStorPaneliAiChata } from "@/modules/ai-chat/store/StorPaneliAiChata";
import PanelAiChata from "@/modules/ai-chat/view/components/PanelAiChata.vue";

const ID_KNOPKI = "ai-chat-launcher";
const ID_PANELI = "ai-chat-panel";

const { t } = useI18n();

const panel = useStorPaneliAiChata();
const { otkryta, razvernuta } = storeToRefs(panel);

const korenPaneli = ref<HTMLElement | null>(null);

/** Открывает виджет из FAB. */
function otkryt(): void {
  panel.otkryt();
}

/** Закрывает виджет. */
function zakrit(): void {
  panel.zakrit();
}

/** Переводит фокус в панель после её появления в DOM. */
async function sfokusirovatPanel(): Promise<void> {
  await nextTick();
  korenPaneli.value?.focus();
}

watch(otkryta, async (znachenie, bylo) => {
  if (znachenie) {
    await sfokusirovatPanel();

    return;
  }

  if (bylo) {
    document.getElementById(ID_KNOPKI)?.focus();
  }
});

/**
 * `Esc` закрывает виджет, если поверх него не открыт другой модальный слой:
 * подтверждение удаления сессии и прочие диалоги Quasar имеют приоритет.
 */
function obrabotatEsc(event: KeyboardEvent): void {
  if (!otkryta.value || event.key !== "Escape") {
    return;
  }

  if (document.querySelector(".q-dialog") !== null) {
    return;
  }

  event.stopPropagation();
  zakrit();
}

onMounted(() => {
  window.addEventListener("keydown", obrabotatEsc);

  // Виджет мог быть открыт до перезагрузки: возвращаем фокус в панель.
  if (otkryta.value) {
    void sfokusirovatPanel();
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", obrabotatEsc);
});
</script>

<template>
  <button
    v-show="!otkryta"
    :id="ID_KNOPKI"
    type="button"
    class="plavayushchiy__knopka"
    :aria-label="t('aiChat.widget.open')"
    :title="t('aiChat.widget.open')"
    :aria-controls="ID_PANELI"
    :aria-expanded="otkryta"
    @click="otkryt"
  >
    <GhIcon name="copilot" :size="24" />
  </button>

  <Teleport to="body">
    <div
      v-if="otkryta"
      :id="ID_PANELI"
      ref="korenPaneli"
      class="plavayushchiy__panel primer-theme"
      :class="{ 'plavayushchiy__panel--razvernuta': razvernuta }"
      role="complementary"
      :aria-label="t('aiChat.widget.title')"
      tabindex="-1"
      @keydown.esc.stop="zakrit"
    >
      <PanelAiChata />
    </div>
  </Teleport>
</template>

<style scoped>
.plavayushchiy__knopka {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 1100;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 1px solid var(--borderColor-default);
  border-radius: 999px;
  background-color: var(--bgColor-default);
  box-shadow: var(--shadow-floating-small);
  color: var(--fgColor-accent);
  cursor: pointer;
  transition:
    background-color 80ms ease-out,
    transform 80ms ease-out;
}

.plavayushchiy__knopka:hover {
  background-color: var(--bgColor-muted);
}

.plavayushchiy__knopka:active {
  transform: scale(0.96);
}

.plavayushchiy__knopka:focus-visible {
  outline: 2px solid var(--fgColor-accent);
  outline-offset: 2px;
}

.plavayushchiy__panel {
  position: fixed;
  right: 24px;
  bottom: 88px;
  z-index: 1200;
  display: flex;
  flex-direction: column;
  width: 420px;
  max-width: calc(100vw - 32px);
  height: min(640px, calc(100vh - 120px));
  overflow: hidden;
  border: 1px solid var(--borderColor-default);
  border-radius: var(--borderRadius-large);
  background-color: var(--bgColor-default);
  box-shadow: var(--shadow-floating-small);
  color: var(--fgColor-default);
  outline: none;
}

.plavayushchiy__panel--razvernuta {
  width: min(720px, calc(100vw - 48px));
  height: calc(100vh - 120px);
}

@media (max-width: 640px) {
  .plavayushchiy__panel,
  .plavayushchiy__panel--razvernuta {
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100dvh;
    border: none;
    border-radius: 0;
  }
}
</style>
