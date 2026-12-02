<script setup lang="ts">
import {storeToRefs} from "pinia";
import {useAddFormStore} from "@/modules/unit/store/SpisokHranilish/AddFormStore";
import {computed, onMounted, ref} from "vue";
import {Notify} from "quasar";
import {
  GhBanner,
  GhButton,
  GhFormField,
  GhInput,
  GhSelect,
} from "@/components/ui";
import VyborProektovHranilisha from "@/modules/unit/view/Hranilisha/VyborProektovHranilisha.vue";
import type {
  RezultatDobavleniyaProektov,
  VibranniyProektHranilisha,
} from "@/modules/unit/model/VibranniyProektHranilisha";

const addFormStore = useAddFormStore();
const {
  form,
  oshibkaOtBackenda,
  loader,
  tipiHranilisha,
  vybrannieProekti,
} = storeToRefs(addFormStore);

const pokazatVybor = ref(false);

/** Кнопка выбора проектов доступна только при непустом токене. */
const mozhnoVybrat = computed<boolean>(() => form.value.token.trim() !== "");

function primenitVybor(items: VibranniyProektHranilisha[]) {
  addFormStore.ustanovitVibrannieProekti(items);
}

function pokazatItog(
    projects: RezultatDobavleniyaProektov | null,
    projectsError: string | null,
): void {
  if (projectsError !== null) {
    Notify.create({
      type: "negative",
      message: `Репозиторий добавлен, но проекты не созданы: ${projectsError}`,
    });
    return;
  }

  if (projects === null) {
    return;
  }

  const propushcheno = projects.skipped.length;

  Notify.create({
    type: propushcheno > 0 ? "warning" : "positive",
    message: propushcheno > 0
        ? `Создано проектов: ${projects.created.length}, пропущено: ${propushcheno}`
        : `Создано проектов: ${projects.created.length}`,
  });
}

onMounted(async () => {
  await addFormStore.poluchitTipiHranilisha();
})

const emit = defineEmits<{
  formaBilaOtpravlena: []
}>()
async function otpravitFormu() {
  const {response, projects, projectsError} = await addFormStore.otpravitFormu();

  if (response.status === "success") {
    pokazatItog(projects, projectsError);
    emit('formaBilaOtpravlena');
    addFormStore.zakritFormu();
  }
}
</script>

<template>
  <form class="add-repo" @submit.prevent="otpravitFormu">
    <div class="add-repo__fields">
      <GhFormField :label="$t('unit.form_add_rep.fields.labels.type')">
        <GhSelect
            :model-value="form.repoType"
            :options="tipiHranilisha.spisok"
            :disabled="tipiHranilisha.loader"
            @update:model-value="form.repoType = $event === null ? '' : String($event)"
        />
      </GhFormField>

      <GhFormField :label="$t('unit.form_add_rep.fields.labels.name')">
        <GhInput v-model="form.repoName" />
      </GhFormField>

      <GhFormField :label="$t('unit.form_add_rep.fields.labels.token')">
        <GhInput v-model="form.token" type="password" autocomplete="new-password" />
      </GhFormField>

      <GhFormField :label="$t('unit.form_add_rep.fields.labels.url')">
        <GhInput v-model="form.repoUrl" type="url" />
      </GhFormField>
    </div>

    <div class="add-repo__projects">
      <GhButton
          v-if="mozhnoVybrat"
          variant="default"
          icon="repo"
          :label="$t('unit.form_add_rep.buttons.select_projects')"
          @click="pokazatVybor = true"
      />
      <p v-else class="add-repo__hint">
        {{ $t('unit.form_add_rep.hints.token_for_projects') }}
      </p>

      <div v-if="vybrannieProekti.length > 0" class="add-repo__selected">
        <span class="add-repo__selected-title">
          {{ $t('unit.form_add_rep.selected_projects', {count: vybrannieProekti.length}) }}
        </span>

        <div class="add-repo__chips">
          <span
              v-for="item in vybrannieProekti"
              :key="item.value"
              class="add-repo__chip"
          >
            <span class="add-repo__chip-name" :title="item.name">{{ item.name }}</span>
            <button
                type="button"
                class="add-repo__chip-remove"
                :aria-label="$t('unit.form_add_rep.remove_project')"
                @click="addFormStore.udalitVibranniyProekt(item.value)"
            >×</button>
          </span>
        </div>
      </div>
    </div>

    <GhBanner v-if="oshibkaOtBackenda" variant="danger" class="add-repo__error">
      {{ oshibkaOtBackenda }}
    </GhBanner>

    <VyborProektovHranilisha
        v-model="pokazatVybor"
        mode="add"
        :credentials="{repoType: form.repoType, repoUrl: form.repoUrl, token: form.token}"
        :initial-selected="vybrannieProekti"
        @selected="primenitVybor"
    />

    <div class="add-repo__actions">
      <GhButton
          variant="default"
          :label="$t('unit.form_add_rep.buttons.close')"
          :disabled="loader"
          @click="addFormStore.zakritFormu()"
      />
      <GhButton
          type="submit"
          variant="primary"
          icon="check"
          :label="$t('unit.form_add_rep.buttons.ok')"
          :loading="loader"
      />
    </div>
  </form>
</template>

<style scoped>
.add-repo {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.add-repo__fields {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.add-repo__projects {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
}

.add-repo__hint {
  margin: 0;
  color: var(--fgColor-muted);
  font-size: var(--fontSize-caption);
}

.add-repo__selected {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.add-repo__selected-title {
  color: var(--fgColor-muted);
  font-size: var(--fontSize-caption);
}

.add-repo__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.add-repo__chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px 6px 2px 8px;
  border: 1px solid var(--borderColor-default);
  border-radius: var(--borderRadius-medium);
  background: var(--bgColor-muted);
  font-size: var(--fontSize-caption);
}

.add-repo__chip-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.add-repo__chip-remove {
  padding: 0;
  border: none;
  background: transparent;
  color: var(--fgColor-muted);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.add-repo__chip-remove:hover {
  color: var(--fgColor-danger);
}

.add-repo__error {
  margin-top: 4px;
}

.add-repo__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--borderColor-default);
}
</style>
