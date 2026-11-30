<script setup lang="ts">
/**
 * Тело глобального виджета AI-чата: лента, баннеры, подтверждение и композер.
 *
 * Компонент не знает о маршрутах: открытая сессия хранится в
 * [`StorSessiyAiChata`](../../store/StorSessiyAiChata.ts), а агентный цикл — в
 * единственном экземпляре
 * [`useEdiniyAiAgentChat`](../../composables/useEdiniyAiAgentChat.ts).
 *
 * При первом открытии панели восстанавливает последнюю сессию из
 * `AppSettings`: если она удалена, архивирована или недоступна, сохранённый id
 * очищается и показывается пустой чат.
 */
import { computed, nextTick, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { GhBanner, GhButton, GhEmptyState, GhIcon } from "@/components/ui";
import { useEdiniyAiAgentChat } from "@/modules/ai-chat/composables/useEdiniyAiAgentChat";
import { useStorSessiyAiChata } from "@/modules/ai-chat/store/StorSessiyAiChata";
import { useStorPaneliAiChata } from "@/modules/ai-chat/store/StorPaneliAiChata";
import { useStorSpiskaRekvizitovOpenCode } from "@/modules/account/store/SpisokRekvizitovOpenCode/StorSpiskaRekvizitovOpenCode";
import SoobshenieChata from "@/modules/ai-chat/view/components/SoobshenieChata.vue";
import StrokaInstrumenta from "@/modules/ai-chat/view/components/StrokaInstrumenta.vue";
import KartaPodtverzhdeniya from "@/modules/ai-chat/view/components/KartaPodtverzhdeniya.vue";
import KompozerChata from "@/modules/ai-chat/view/components/KompozerChata.vue";
import VyborRekvizitov from "@/modules/ai-chat/view/components/VyborRekvizitov.vue";

const { t } = useI18n();
const router = useRouter();

const chat = useEdiniyAiAgentChat();
const {
  messages,
  isRunning,
  pendingConfirmation,
  isReadOnly,
} = chat;

const storeSessiy = useStorSessiyAiChata();
const { session, oshibkaSessii } = storeToRefs(storeSessiy);

const panel = useStorPaneliAiChata();

const storSpiska = useStorSpiskaRekvizitovOpenCode();
const { spisok, loaderSpiska, oshibkaZagruzki } = storeToRefs(storSpiska);

const vybranniyId = ref<string | null>(null);
const vybrannayaModel = ref<string | null>(null);
const spisokZagruzhen = ref<boolean>(false);
const oshibkaDeystviya = ref<string | null>(null);

/** Восстановление последней сессии выполняется один раз на открытие панели. */
let vosstanovlenieVypolneno = false;

const lenta = ref<HTMLElement | null>(null);
const derzhatsyaNiza = ref<boolean>(true);

/* ------------------------------ Реквизиты ------------------------------- */

/**
 * Приводит выбранные реквизиты/модель к валидным значениям и сообщает их
 * композаблу. Реквизиты меняются только до первого сообщения активной сессии.
 */
function sinhronizirovatVybor(): void {
  if (messages.value.length > 0 || isReadOnly.value) {
    return;
  }

  const rekvizity = spisok.value;

  if (rekvizity.length === 0) {
    vybranniyId.value = null;
    vybrannayaModel.value = null;
    chat.setCredentials({ credentialId: null, model: null });

    return;
  }

  const tekushie = rekvizity.find((rekvizityItem) => rekvizityItem.id === vybranniyId.value);

  if (tekushie === undefined) {
    const pervie = rekvizity[0];
    vybranniyId.value = pervie.id;
    vybrannayaModel.value = pervie.defaultModel || pervie.models[0] || null;
  } else if (
    vybrannayaModel.value === null ||
    !tekushie.models.includes(vybrannayaModel.value)
  ) {
    vybrannayaModel.value = tekushie.defaultModel || tekushie.models[0] || null;
  }

  chat.setCredentials({
    credentialId: vybranniyId.value,
    model: vybrannayaModel.value,
  });
}

watch(spisok, sinhronizirovatVybor, { immediate: true });

function izmenitRekvizity(id: string | null): void {
  vybranniyId.value = id;
  sinhronizirovatVybor();
}

function izmenitModel(model: string | null): void {
  vybrannayaModel.value = model;
  chat.setCredentials({ model });
}

/* ------------------------------- Скролл -------------------------------- */

function obrabotatProkrutku(): void {
  const element = lenta.value;

  if (element === null) {
    return;
  }

  derzhatsyaNiza.value =
    element.scrollHeight - element.scrollTop - element.clientHeight < 96;
}

function prokrutitVNiz(prinuditelno = false): void {
  const element = lenta.value;

  if (element !== null && (prinuditelno || derzhatsyaNiza.value)) {
    element.scrollTop = element.scrollHeight;
  }
}

watch(
  () => messages.value.length,
  () => {
    void nextTick(() => prokrutitVNiz());
  },
);

watch(isRunning, (vipolnyaetsya) => {
  if (vipolnyaetsya) {
    derzhatsyaNiza.value = true;
  }

  void nextTick(() => prokrutitVNiz(vipolnyaetsya));
});

watch(pendingConfirmation, (znachenie) => {
  if (znachenie !== null) {
    derzhatsyaNiza.value = true;
    void nextTick(() => prokrutitVNiz(true));
  }
});

/* --------------------- Восстановление последней сессии ------------------ */

/**
 * Загружает сохранённую сессию, если диалог ещё не открыт. Неудачная загрузка
 * означает, что сессия удалена или недоступна: id забывается, чат остаётся
 * пустым и готовым к новому диалогу.
 */
async function vosstanovitSessiyu(): Promise<void> {
  if (vosstanovlenieVypolneno || chat.sessionId.value !== null) {
    return;
  }

  const id = panel.posledniyIdSessii;

  if (id === null) {
    vosstanovlenieVypolneno = true;

    return;
  }

  vosstanovlenieVypolneno = true;

  const uspeh = await chat.loadSessionById(id);

  if (!uspeh) {
    panel.zapomnitSessiyu(null);

    return;
  }

  derzhatsyaNiza.value = true;
  await nextTick();
  prokrutitVNiz(true);
}

/** Защита от параллельных загрузок при быстром переключении режимов. */
let podgotovkaIdet = false;

/**
 * Каждое открытие панели может принести новый список реквизитов: пользователь
 * мог добавить ключ в настройках, пока виджет был закрыт.
 */
async function podgotovitOtkrytie(): Promise<void> {
  if (!panel.otkryta || panel.rezhim !== "chat" || podgotovkaIdet) {
    return;
  }

  podgotovkaIdet = true;

  try {
    await storSpiska.poluchitSpisok();
    spisokZagruzhen.value = true;

    await vosstanovitSessiyu();

    await nextTick();
    prokrutitVNiz(true);
  } finally {
    podgotovkaIdet = false;
  }
}

watch(
  () => [panel.otkryta, panel.rezhim] as const,
  () => {
    void podgotovitOtkrytie();
  },
  { immediate: true },
);

/**
 * Идентификатор открытой сессии запоминается для восстановления после reload.
 * Сброс сессии (новый чат или удаление) возвращает автовыбор реквизитов.
 */
watch(
  () => chat.sessionId.value,
  (id) => {
    if (id !== null) {
      panel.zapomnitSessiyu(id);

      return;
    }

    sinhronizirovatVybor();
  },
);

/* ------------------------------ Состояние ------------------------------- */

const pustayaLenta = computed<boolean>(() => messages.value.length === 0);

const netRekvizitov = computed<boolean>(
  () =>
    spisokZagruzhen.value &&
    oshibkaZagruzki.value === null &&
    spisok.value.length === 0,
);

const ozhidaetPodtverzhdeniya = computed<boolean>(
  () => pendingConfirmation.value !== null,
);

const mozhnoOtpravit = computed<boolean>(
  () =>
    !isRunning.value &&
    !ozhidaetPodtverzhdeniya.value &&
    !isReadOnly.value &&
    spisok.value.length > 0,
);

/** Реквизиты/модель можно менять только до первого сообщения активной сессии. */
const pokazatVyborRekvizitov = computed<boolean>(
  () =>
    pustayaLenta.value &&
    !isReadOnly.value &&
    !isRunning.value &&
    spisok.value.length > 0,
);

const readOnlyTitle = computed<string>(() => {
  if (session.value?.archived === true) {
    return t("aiChat.chat.read_only.archived_title");
  }

  if (session.value?.credentialDeleted === true) {
    return t("aiChat.chat.read_only.credential_deleted_title");
  }

  return t("aiChat.chat.read_only.expired_title");
});

const oshibkaChata = computed<string | null>(() => {
  if (oshibkaDeystviya.value !== null) {
    return oshibkaDeystviya.value;
  }

  return oshibkaSessii.value;
});

/* ------------------------------- Действия ------------------------------- */

function otpravit(tekst: string): void {
  if (!mozhnoOtpravit.value) {
    return;
  }

  derzhatsyaNiza.value = true;
  void chat.send(tekst);
}

function ostanovit(): void {
  chat.stop();
}

function otkrytNastroyki(): void {
  // Открываем сразу таб OpenCode: пользователь пришёл сюда, потому что
  // реквизитов нет, и не должен искать нужную вкладку вручную.
  void router.push({ name: "account_settings", query: { tab: "opencode" } });
}

function podtverdit(): void {
  pendingConfirmation.value?.confirm();
}

function otmenit(): void {
  pendingConfirmation.value?.cancel();
}
</script>

<template>
  <div class="telo">
    <GhBanner
      v-if="isReadOnly"
      variant="attention"
      :title="readOnlyTitle"
      class="telo__banner"
    >
      {{ t("aiChat.chat.read_only.description") }}
    </GhBanner>

    <GhBanner
      v-if="oshibkaZagruzki"
      variant="danger"
      :title="t('aiChat.credentials.load_error_title')"
      class="telo__banner"
    >
      {{ oshibkaZagruzki }}
    </GhBanner>

    <GhBanner
      v-else-if="netRekvizitov"
      variant="attention"
      :title="t('aiChat.credentials.no_credentials_title')"
      class="telo__banner"
    >
      <p class="telo__banner-text">
        {{ t("aiChat.credentials.no_credentials_description") }}
      </p>
      <template #actions>
        <GhButton
          size="sm"
          icon="gear"
          :label="t('aiChat.credentials.open_settings')"
          @click="otkrytNastroyki"
        />
      </template>
    </GhBanner>

    <GhBanner
      v-if="oshibkaChata"
      variant="danger"
      :title="t('aiChat.errors.title')"
      class="telo__banner"
    >
      {{ oshibkaChata }}
    </GhBanner>

    <div
      ref="lenta"
      class="telo__lenta"
      @scroll="obrabotatProkrutku"
    >
      <GhEmptyState
        v-if="pustayaLenta && !netRekvizitov"
        icon="comment-discussion"
        :title="t('aiChat.empty.title')"
        :description="t('aiChat.empty.description')"
      />

      <template v-else-if="!pustayaLenta">
        <template v-for="entry in messages" :key="entry.id">
          <StrokaInstrumenta
            v-if="entry.kind === 'tool'"
            :entry="entry"
          />
          <SoobshenieChata v-else :entry="entry" />
        </template>
      </template>

      <div v-if="isRunning && !ozhidaetPodtverzhdeniya" class="telo__thinking">
        <GhIcon name="sync" class="telo__spin" />
        <span>{{ t("aiChat.thinking") }}</span>
      </div>
    </div>

    <div v-if="pokazatVyborRekvizitov" class="telo__vybor">
      <VyborRekvizitov
        :credentials="spisok"
        :selected-id="vybranniyId"
        :selected-model="vybrannayaModel"
        :loading="loaderSpiska"
        :disabled="isRunning"
        @update:selected-id="izmenitRekvizity"
        @update:selected-model="izmenitModel"
      />
    </div>

    <KartaPodtverzhdeniya
      v-if="pendingConfirmation"
      :pending="pendingConfirmation"
      @confirm="podtverdit"
      @cancel="otmenit"
    />

    <KompozerChata
      :disabled="!mozhnoOtpravit"
      :running="isRunning"
      :paused="ozhidaetPodtverzhdeniya"
      @send="otpravit"
      @stop="ostanovit"
    />
  </div>
</template>

<style scoped>
.telo {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.telo__banner {
  flex-shrink: 0;
  margin: 8px 12px 0;
}

.telo__banner-text {
  margin: 0;
}

.telo__lenta {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  padding: 12px;
  overflow-y: auto;
}

.telo__thinking {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--fgColor-muted);
  font-size: var(--fontSize-caption);
}

.telo__spin {
  animation: ai-chat-spin 1s linear infinite;
}

.telo__vybor {
  flex-shrink: 0;
  padding: 0 12px 12px;
}

@keyframes ai-chat-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
