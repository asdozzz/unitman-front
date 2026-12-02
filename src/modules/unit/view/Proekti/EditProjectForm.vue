<script setup lang="ts">
import {storeToRefs} from "pinia";
import {EditProjectForm, useEditProjectFormStore} from "@/modules/unit/store/SpisokProektov/EditProjectFormStore";
import {computed, onBeforeUnmount, onMounted} from "vue";
import type {GhSelectOption} from "@/components/ui";
import {useRoute} from "vue-router";
import {storePolucheniyaProekta} from "@/modules/unit/store/SpisokProektov/StorPolucheniyaProekta";
import ZashishennieVetkiProekta from "@/modules/unit/view/Proekti/ZashishennieVetkiProekta.vue";
import {
  GhBanner,
  GhBox,
  GhButton,
  GhFormField,
  GhInput,
  GhSelect,
  GhSkeleton,
} from "@/components/ui";

/** Задержка склейки ввода поиска веток, мс. */
const ZADERZHKA_POISKA_VETOK_MS = 300;

const storeProekta = storePolucheniyaProekta();
const {loader: loaderProekta, proekt, oshibkaOtBeka } = storeToRefs(storeProekta);

const editFormStore = useEditProjectFormStore();
const { form, oshibkaOtBackenda, loader, vetki } = storeToRefs(editFormStore);

const route = useRoute();

/** Опции селекта веток: сервер отдаёт плоский список имён. */
const opciiVetok = computed<GhSelectOption[]>(() =>
  vetki.value.spisok.map((vetka) => ({ value: vetka, label: vetka })),
);

/** Пустая или состоящая из пробелов ветка недопустима. */
const oshibkaVetki = computed<boolean>(() => form.value.mainBranch.trim() === "");

let tajmerPoiskVetok: ReturnType<typeof setTimeout> | null = null;

function otmenitOtlozhenniyPoisk(): void {
  if (tajmerPoiskVetok !== null) {
    clearTimeout(tajmerPoiskVetok);
    tajmerPoiskVetok = null;
  }
}

/**
 * Серверный поиск веток: `GhSelect` не отдаёт наружу debounce, поэтому
 * склеиваем ввод локально, как в других формах проекта.
 */
function filterVetok(
  inputValue: string,
  update: (callback: () => void) => void,
): void {
  update(() => {});
  otmenitOtlozhenniyPoisk();

  const zapros = inputValue.trim();
  tajmerPoiskVetok = setTimeout(() => {
    tajmerPoiskVetok = null;
    void editFormStore.poluchitVetki(zapros);
  }, ZADERZHKA_POISKA_VETOK_MS);
}

async function zagruzitProekt(): Promise<void> {
  await storeProekta.poluchitProekt(route.params.id as string);
  if (proekt.value) {
    await editFormStore.otkritFormu(new EditProjectForm(
      proekt.value.id,
      proekt.value.name,
      proekt.value.memoryLimit,
      proekt.value.mainBranch,
    ));
    // Подсказки веток нужны сразу при открытии формы, до ввода поиска.
    await editFormStore.poluchitVetki();
  }
}

onMounted(zagruzitProekt);
onBeforeUnmount(otmenitOtlozhenniyPoisk);

async function otpravitFormu() {
  form.value.mainBranch = form.value.mainBranch.trim();
  if (oshibkaVetki.value) {
    return;
  }

  await editFormStore.otpravitFormu();
}
</script>

<template>
  <div class="edit-project">
    <GhBox v-if="loaderProekta" padding="md" aria-busy="true">
      <div class="edit-project__skeleton">
        <GhSkeleton variant="text" width="30%" height="14" />
        <GhSkeleton variant="rect" width="100%" height="32" />
        <GhSkeleton variant="text" width="30%" height="14" />
        <GhSkeleton variant="rect" width="100%" height="32" />
        <GhSkeleton variant="rect" width="120px" height="32" />
      </div>
    </GhBox>

    <GhBanner
        v-else-if="oshibkaOtBeka"
        variant="danger"
        :title="$t('common.states.error')"
    >
      {{ oshibkaOtBeka }}
      <template #actions>
        <GhButton
            variant="default"
            icon="sync"
            :label="$t('common.buttons.retry')"
            @click="zagruzitProekt"
        />
      </template>
    </GhBanner>

    <form v-else class="edit-project__form" @submit.prevent="otpravitFormu">
      <GhBox padding="md">
        <template #header>
          {{ $t('unit.proekt.tabs.project_data') }}
        </template>

        <div class="edit-project__fields">
          <GhFormField :label="$t('unit.form_edit_project.fields.labels.projectName')">
            <GhInput v-model="form.newProjectName" />
          </GhFormField>

          <GhFormField
              :label="$t('unit.form_edit_project.fields.labels.mainBranch')"
              :caption="$t('unit.form_edit_project.hints.mainBranch')"
              :error="oshibkaVetki ? $t('common.validation.branch_required') : ''"
          >
            <template #default="{ controlId, ariaDescribedby, ariaInvalid }">
              <!--
                hide-selected обязателен вместе с use-input: без него QSelect
                рендерит выбранное значение рядом с input, а fill-input
                (GhSelect включает его сам для одиночного выбора) дублирует
                то же значение в поле ввода.
              -->
              <GhSelect
                  :id="controlId"
                  :aria-describedby="ariaDescribedby"
                  :aria-invalid="ariaInvalid"
                  v-model="form.mainBranch"
                  :options="opciiVetok"
                  :loading="vetki.loader"
                  use-input
                  hide-selected
                  new-value-mode="add-unique"
                  @filter="filterVetok"
              />
            </template>
          </GhFormField>

          <GhFormField :label="$t('unit.form_edit_project.fields.labels.unitContainerMemory')">
            <GhInput
                :model-value="form.memoryLimit"
                type="number"
                @update:model-value="form.memoryLimit = $event === null || $event === '' ? 0 : Number($event)"
            />
          </GhFormField>
        </div>

        <GhBanner v-if="oshibkaOtBackenda" variant="danger" class="edit-project__error">
          {{ oshibkaOtBackenda }}
        </GhBanner>

        <template #footer>
          <GhButton
              type="submit"
              variant="primary"
              icon="check"
              :label="$t('unit.form_edit_project.buttons.save')"
              :loading="loader"
          />
        </template>
      </GhBox>
    </form>

    <ZashishennieVetkiProekta v-if="proekt && !loaderProekta" />
  </div>
</template>

<style scoped>
.edit-project {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 560px;
}

.edit-project__form {
  display: contents;
}

.edit-project__fields,
.edit-project__skeleton {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.edit-project__error {
  margin-top: 12px;
}
</style>
