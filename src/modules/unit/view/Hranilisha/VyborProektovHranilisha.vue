<script setup lang="ts">
import {computed, reactive, ref, watch} from "vue";
import {
  GhBanner,
  GhButton,
  GhCheckbox,
  GhDialog,
  GhEmptyState,
  GhInput,
  GhSkeleton,
} from "@/components/ui";
import HranilishaService from "@/modules/unit/services/HranilishaService";
import ProektiService from "@/modules/unit/services/ProektiService";
import type {
  RezultatDobavleniyaProektov,
  VibranniyProektHranilisha,
} from "@/modules/unit/model/VibranniyProektHranilisha";
import {normalizovatImyaProekta} from "@/modules/unit/utils/imyaProekta";
import type {Schema} from "@/api/types";

const props = withDefaults(defineProps<{
  modelValue: boolean;
  /** `add` — только выбор до создания репозитория, `repo` — создание сразу. */
  mode: "add" | "repo";
  repoId?: string;
  credentials?: {repoType: string; repoUrl: string; token: string} | null;
  initialSelected?: VibranniyProektHranilisha[];
}>(), {
  repoId: "",
  credentials: null,
  initialSelected: () => [],
});

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  selected: [items: VibranniyProektHranilisha[]];
  created: [result: RezultatDobavleniyaProektov];
}>();

const otkryt = computed<boolean>({
  get: () => props.modelValue,
  set: (value: boolean) => emit("update:modelValue", value),
});

const spisok = ref<VibranniyProektHranilisha[]>([]);
const vybrannie = reactive(new Set<string>());
const sushchestvuyushchie = reactive(new Set<string>());
const poisk = ref<string>("");
const loader = ref<boolean>(false);
const sozdanieLoader = ref<boolean>(false);
const oshibka = ref<string | null>(null);

const zagruzhen = ref<boolean>(false);

const otfiltrovanniySpisok = computed<VibranniyProektHranilisha[]>(() => {
  const igla = poisk.value.trim().toLowerCase();

  if (igla === "") {
    return spisok.value;
  }

  return spisok.value.filter((item) =>
      item.name.toLowerCase().includes(igla)
      || item.value.toLowerCase().includes(igla),
  );
});

const dostupnie = computed<VibranniyProektHranilisha[]>(
    () => otfiltrovanniySpisok.value.filter((item) => !sushchestvuyushchie.has(item.value)),
);

const kolichestvoVybrannih = computed<number>(
    () => spisok.value.filter((item) => vybrannie.has(item.value) && !sushchestvuyushchie.has(item.value)).length,
);

const zagolovok = computed<string>(
    () => props.mode === "add"
        ? "Выбор проектов репозитория"
        : "Добавить проекты в Unitman",
);

function ochistitSostoyanie(): void {
  spisok.value = [];
  vybrannie.clear();
  sushchestvuyushchie.clear();
  poisk.value = "";
  oshibka.value = null;
  loader.value = false;
  sozdanieLoader.value = false;
  zagruzhen.value = false;
}

function perekluchit(item: VibranniyProektHranilisha, value: boolean): void {
  if (sushchestvuyushchie.has(item.value)) {
    return;
  }

  if (value) {
    vybrannie.add(item.value);
  } else {
    vybrannie.delete(item.value);
  }
}

function vybratVse(value: boolean): void {
  dostupnie.value.forEach((item) => {
    if (value) {
      vybrannie.add(item.value);
    } else {
      vybrannie.delete(item.value);
    }
  });
}

async function zagruzit(): Promise<void> {
  ochistitSostoyanie();

  if (props.mode === "repo" && !props.repoId) {
    oshibka.value = "Не указан репозиторий";
    return;
  }

  if (props.mode === "add") {
    if (!props.credentials || props.credentials.token.trim() === "") {
      oshibka.value = "Укажите токен репозитория";
      return;
    }
  }

  loader.value = true;

  const params: Schema<"PoluchitSpisokProektovRepi"> = props.mode === "repo"
      ? {id: props.repoId}
      : {
          repoType: props.credentials?.repoType,
          repoUrl: props.credentials?.repoUrl,
          token: props.credentials?.token,
        };

  try {
    const response = await HranilishaService.poluchitProektiHranilisha(params);

    if (response.status === "success") {
      spisok.value = response.data
          .filter((item) => item.value !== "")
          .map((item) => ({
            value: item.value,
            name: item.name,
            defaultBranch: item.defaultBranch ?? null,
          }));

      props.initialSelected.forEach((item) => {
        if (spisok.value.some((variant) => variant.value === item.value)) {
          vybrannie.add(item.value);
        }
      });
    } else if (response.status === "fail") {
      oshibka.value = response.data.message;
    } else {
      oshibka.value = response.message;
    }
  } catch (error) {
    oshibka.value = error instanceof Error ? error.message : String(error);
  } finally {
    loader.value = false;
    zagruzhen.value = true;
  }

  if (props.mode === "repo" && oshibka.value === null) {
    await zagruzitSushchestvuyushchie();
  }
}

async function zagruzitSushchestvuyushchie(): Promise<void> {
  try {
    const response = await ProektiService.list({repoId: props.repoId, limit: 1000});

    if (response.status === "success") {
      response.data.forEach((project) => sushchestvuyushchie.add(project.code));
      vybrannie.forEach((code) => {
        if (sushchestvuyushchie.has(code)) {
          vybrannie.delete(code);
        }
      });
    }
  } catch {
    // Список существующих проектов не критичен: сервер всё равно пропустит дубли.
  }
}

function vibrannieProekti(): VibranniyProektHranilisha[] {
  return spisok.value.filter((item) => vybrannie.has(item.value) && !sushchestvuyushchie.has(item.value));
}

async function podtverdit(): Promise<void> {
  const vybrannoe = vibrannieProekti();

  if (props.mode === "add") {
    emit("selected", vybrannoe);
    otkryt.value = false;
    return;
  }

  if (vybrannoe.length === 0) {
    return;
  }

  sozdanieLoader.value = true;
  oshibka.value = null;

  try {
    const zanyatie = new Set<string>();
    const payload = vybrannoe.map((item) => ({
      code: item.value,
      name: normalizovatImyaProekta(item.name, item.value, zanyatie),
      mainBranch: item.defaultBranch ?? "master",
    }));

    const response = await ProektiService.dobavitMnogo({
      repoId: props.repoId,
      projects: payload,
    });

    if (response.status === "success") {
      emit("created", response.data);
      otkryt.value = false;
    } else if (response.status === "fail") {
      oshibka.value = response.data.message;
    } else {
      oshibka.value = response.message;
    }
  } catch (error) {
    oshibka.value = error instanceof Error ? error.message : String(error);
  } finally {
    sozdanieLoader.value = false;
  }
}

watch(
    () => props.modelValue,
    (otkrit) => {
      if (otkrit) {
        void zagruzit();
      }
    },
);
</script>

<template>
  <GhDialog v-model="otkryt" :title="zagolovok" width="640px">
    <div class="vybor-proektov">
      <GhBanner v-if="oshibka" variant="danger">
        {{ oshibka }}
      </GhBanner>

      <template v-else>
        <GhInput
            v-model="poisk"
            :placeholder="$t('unit.vybor_proektov.search')"
            autocomplete="off"
        />

        <div class="vybor-proektov__toolbar">
          <span class="vybor-proektov__counter">
            {{ $t('unit.vybor_proektov.selected', {selected: kolichestvoVybrannih, total: dostupnie.length}) }}
          </span>

          <GhButton
              variant="invisible"
              size="sm"
              :disabled="loader || dostupnie.length === 0"
              :label="$t('unit.vybor_proektov.select_all')"
              @click="vybratVse(true)"
          />
          <GhButton
              variant="invisible"
              size="sm"
              :disabled="loader || kolichestvoVybrannih === 0"
              :label="$t('unit.vybor_proektov.clear')"
              @click="vybratVse(false)"
          />
        </div>

        <div v-if="loader" class="vybor-proektov__skeletons">
          <GhSkeleton v-for="n in 5" :key="`project-skeleton-${n}`" variant="text" height="20" />
        </div>

        <GhEmptyState
            v-else-if="zagruzhen && otfiltrovanniySpisok.length === 0"
            icon="repo"
            :title="$t('unit.vybor_proektov.empty_title')"
            :description="$t('unit.vybor_proektov.empty_description')"
        />

        <div v-else class="vybor-proektov__list" role="list">
          <label
              v-for="item in otfiltrovanniySpisok"
              :key="item.value"
              class="vybor-proektov__row"
              :class="{'vybor-proektov__row--disabled': sushchestvuyushchie.has(item.value)}"
          >
            <GhCheckbox
                :model-value="vybrannie.has(item.value)"
                :disabled="loader || sushchestvuyushchie.has(item.value)"
                @update:model-value="perekluchit(item, $event)"
            />

            <span class="vybor-proektov__text">
              <span class="vybor-proektov__name" :title="item.name">{{ item.name }}</span>
              <span class="vybor-proektov__code" :title="item.value">{{ item.value }}</span>
            </span>

            <span v-if="item.defaultBranch" class="vybor-proektov__branch">
              {{ item.defaultBranch }}
            </span>
            <span v-if="sushchestvuyushchie.has(item.value)" class="vybor-proektov__existing">
              {{ $t('unit.vybor_proektov.already_added') }}
            </span>
          </label>
        </div>
      </template>
    </div>

    <template #footer>
      <GhButton
          variant="default"
          :label="$t('unit.vybor_proektov.cancel')"
          :disabled="sozdanieLoader"
          @click="otkryt = false"
      />
      <GhButton
          variant="primary"
          icon="check"
          :loading="sozdanieLoader"
          :disabled="loader || oshibka !== null || kolichestvoVybrannih === 0"
          :label="mode === 'add'
            ? $t('unit.vybor_proektov.apply')
            : $t('unit.vybor_proektov.create', {count: kolichestvoVybrannih})"
          @click="podtverdit"
      />
    </template>
  </GhDialog>
</template>

<style scoped>
.vybor-proektov {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vybor-proektov__toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}

.vybor-proektov__counter {
  flex: 1 1 auto;
  color: var(--fgColor-muted);
  font-size: var(--fontSize-caption);
}

.vybor-proektov__skeletons {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vybor-proektov__list {
  display: flex;
  flex-direction: column;
  max-height: 360px;
  overflow-y: auto;
  border: 1px solid var(--borderColor-default);
  border-radius: var(--borderRadius-medium);
}

.vybor-proektov__row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 4px 12px;
  border-bottom: 1px solid var(--borderColor-muted);
  cursor: pointer;
}

.vybor-proektov__row:last-child {
  border-bottom: none;
}

.vybor-proektov__row:hover {
  background: var(--bgColor-muted);
}

.vybor-proektov__row--disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.vybor-proektov__text {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
}

.vybor-proektov__name,
.vybor-proektov__code {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vybor-proektov__name {
  color: var(--fgColor-default);
  font-size: var(--fontSize-body);
}

.vybor-proektov__code {
  color: var(--fgColor-muted);
  font-family: var(--fontStack-monospace);
  font-size: var(--fontSize-caption);
}

.vybor-proektov__branch,
.vybor-proektov__existing {
  flex: 0 0 auto;
  color: var(--fgColor-muted);
  font-size: var(--fontSize-caption);
}

.vybor-proektov__existing {
  color: var(--fgColor-warning, var(--fgColor-muted));
}
</style>
