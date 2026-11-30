<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import {
    GhBanner,
    GhBox,
    GhButton,
    GhCheckbox,
    GhFormField,
    GhInput,
    GhLabel,
    GhPageHeader,
    GhSelect,
    GhSkeleton,
    GhSwitch,
} from "@/components/ui";
import type { GhBannerVariant, GhSelectOption } from "@/components/ui";
import {
    formaIzNastroek,
    klyuchOshibkiPochty,
    type FormaNastroekPochty,
    type SohranitNastroikiPochtyPayload,
} from "@/modules/settings/model/NastroikiPochti";
import { useStorNastroekPochty } from "@/modules/settings/store/StorNastroekPochty";

const { t, te } = useI18n();
const store = useStorNastroekPochty();

const {
    settings,
    loading,
    saving,
    testing,
    oshibkaZagruzki,
    oshibkaSohraneniya,
    uspehSohraneniya,
    oshibkaTesta,
    uspehTesta,
} = storeToRefs(store);

const forma = reactive<FormaNastroekPochty>({
    enabled: true,
    host: "",
    port: 587,
    encryption: "tls",
    username: "",
    password: "",
    clearPassword: false,
    fromAddress: "",
    fromName: "",
});

const pokazatOshibki = ref<boolean>(false);

/** Заполняет форму при загрузке и после успешного сохранения. */
watch(
    settings,
    (znachenie) => {
        if (znachenie === null) {
            return;
        }

        Object.assign(forma, formaIzNastroek(znachenie));
    },
    { immediate: true },
);

const variantyShifrovaniya = computed<GhSelectOption[]>(() => [
    { value: "none", label: t("mail.encryption.none") },
    { value: "tls", label: t("mail.encryption.tls") },
    { value: "ssl", label: t("mail.encryption.ssl") },
]);

const variantStatusa = computed<GhBannerVariant>(() => {
    if (store.status === null) {
        return "accent";
    }

    if (!store.status.configured) {
        return "attention";
    }

    return store.status.source === "db" ? "success" : "accent";
});

const zagolovokStatusa = computed<string>(() => {
    if (store.status === null) {
        return "mail.status.loading_title";
    }

    if (!store.status.configured) {
        return "mail.status.not_configured_title";
    }

    return store.status.source === "db"
        ? "mail.status.db_active_title"
        : "mail.status.env_title";
});

const tekstStatusa = computed<string>(() => {
    if (store.status === null) {
        return "mail.status.loading_text";
    }

    if (!store.status.configured) {
        return "mail.status.not_configured_text";
    }

    return store.status.source === "db"
        ? "mail.status.db_active_text"
        : "mail.status.env_text";
});

const oshibkaHost = computed<string>(
    () => (forma.host.trim() === "" ? "mail.validation.host_required" : ""),
);

const oshibkaPort = computed<string>(() => {
    const port = forma.port;

    return Number.isInteger(port) && port >= 1 && port <= 65535
        ? ""
        : "mail.validation.port_range";
});

const oshibkaFromAddress = computed<string>(() => {
    const adres = forma.fromAddress.trim();

    if (adres === "") {
        return "mail.validation.from_address_required";
    }

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adres)
        ? ""
        : "mail.validation.from_address_invalid";
});

/** Пароль нужен, если задан пользователь и сохранённого пароля нет. */
const trebuetsyaParol = computed<boolean>(
    () =>
        forma.username.trim() !== ""
        && (forma.clearPassword || !store.hasPassword)
        && forma.password.trim() === "",
);

const oshibkaParol = computed<string>(
    () => (trebuetsyaParol.value ? "mail.validation.password_required" : ""),
);

const formaValidna = computed<boolean>(
    () =>
        oshibkaHost.value === ""
        && oshibkaPort.value === ""
        && oshibkaFromAddress.value === ""
        && oshibkaParol.value === "",
);

const podskazkaParolya = computed<string>(
    () =>
        store.hasPassword
            ? t("mail.fields.password_stored")
            : t("mail.fields.password_absent"),
);

const KLYUCHI_POLEJ: Record<string, string> = {
    enabled: "mail.missing.enabled",
    host: "mail.missing.host",
    port: "mail.missing.port",
    encryption: "mail.missing.encryption",
    username: "mail.missing.username",
    password: "mail.missing.password",
    fromAddress: "mail.missing.from_address",
    fromName: "mail.missing.from_name",
};

function poleNazvanie(pole: string): string {
    const klyuch = KLYUCHI_POLEJ[pole];

    return klyuch !== undefined && te(klyuch) ? t(klyuch) : pole;
}

function soobshchenieOshibki(code: string | null): string {
    if (code === null || code === "") {
        return "";
    }

    const klyuch = klyuchOshibkiPochty(code);

    return klyuch !== null && te(klyuch) ? t(klyuch) : code;
}

function tekstOshibkiPole(klyuch: string): string {
    return pokazatOshibki.value && klyuch !== "" ? t(klyuch) : "";
}

function kakStroka(znachenie: string | number | null): string {
    return znachenie === null ? "" : String(znachenie);
}

function izmenitPort(znachenie: string | number | null): void {
    forma.port = typeof znachenie === "number" ? znachenie : Number(znachenie ?? 0);
}

function izmenitShifrovanie(znachenie: string | number | null): void {
    if (znachenie === "none" || znachenie === "tls" || znachenie === "ssl") {
        forma.encryption = znachenie;
    }
}

function pereklyuchitUdalenieParolya(znachenie: boolean): void {
    forma.clearPassword = znachenie;

    if (znachenie) {
        forma.password = "";
    }
}

function povtorit(): void {
    void store.zagruzit();
}

async function sohranit(): Promise<void> {
    pokazatOshibki.value = true;

    if (!formaValidna.value) {
        return;
    }

    const payload: SohranitNastroikiPochtyPayload = {
        enabled: forma.enabled,
        host: forma.host.trim(),
        port: forma.port,
        encryption: forma.encryption,
        username: forma.username.trim(),
        password: forma.password === "" ? undefined : forma.password,
        clearPassword: forma.clearPassword,
        fromAddress: forma.fromAddress.trim(),
        fromName: forma.fromName.trim(),
    };

    await store.sohranit(payload);
}

async function otpravitTest(): Promise<void> {
    await store.otpravitTest();
}

onMounted(() => {
    void store.zagruzit();
});
</script>

<template>
    <div class="pochta">
        <GhPageHeader
            :title="t('mail.title')"
            :description="t('mail.description')"
        />

        <GhBanner
            v-if="oshibkaZagruzki"
            variant="danger"
            :title="t('common.states.error')"
            class="pochta__banner"
        >
            {{ soobshchenieOshibki(oshibkaZagruzki) }}
            <template #actions>
                <GhButton
                    variant="default"
                    icon="sync"
                    :label="t('mail.buttons.retry')"
                    @click="povtorit"
                />
            </template>
        </GhBanner>

        <div v-if="loading && settings === null" class="pochta__skeleton" aria-busy="true">
            <GhSkeleton variant="rect" width="100%" height="72" />
            <GhSkeleton variant="rect" width="100%" height="240" />
        </div>

        <template v-else>
            <GhBanner
                :variant="variantStatusa"
                :title="t(zagolovokStatusa)"
                class="pochta__banner"
            >
                <p class="pochta__text">{{ t(tekstStatusa) }}</p>

                <div
                    v-if="!store.configured && store.missingFields.length > 0"
                    class="pochta__missing"
                >
                    <span class="pochta__missing-label">
                        {{ t("mail.status.missing_title") }}
                    </span>
                    <GhLabel
                        v-for="pole in store.missingFields"
                        :key="pole"
                        variant="attention"
                    >
                        {{ poleNazvanie(pole) }}
                    </GhLabel>
                </div>
            </GhBanner>

            <GhBanner
                variant="accent"
                :title="t('mail.status.priority_title')"
                class="pochta__banner"
            >
                {{ t("mail.status.priority_text") }}
            </GhBanner>

            <GhBanner
                v-if="uspehSohraneniya"
                variant="success"
                :title="t('mail.messages.saved_title')"
                class="pochta__banner"
            >
                {{ t(uspehSohraneniya) }}
            </GhBanner>

            <GhBanner
                v-if="oshibkaSohraneniya"
                variant="danger"
                :title="t('common.states.error')"
                class="pochta__banner"
            >
                {{ soobshchenieOshibki(oshibkaSohraneniya) }}
            </GhBanner>

            <GhBanner
                v-if="uspehTesta"
                variant="success"
                :title="t('mail.messages.test_sent_title')"
                class="pochta__banner"
            >
                {{ t(uspehTesta) }}
            </GhBanner>

            <GhBanner
                v-if="oshibkaTesta"
                variant="danger"
                :title="t('common.states.error')"
                class="pochta__banner"
            >
                {{ soobshchenieOshibki(oshibkaTesta) }}
            </GhBanner>

            <GhBox>
                <template #header>
                    <span>{{ t("mail.form_title") }}</span>
                </template>

                <div class="pochta__form">
                    <GhSwitch
                        :model-value="forma.enabled"
                        :label="t('mail.fields.enabled')"
                        :description="t('mail.hints.enabled')"
                        @update:model-value="(value) => (forma.enabled = value)"
                    />

                    <div class="pochta__grid">
                        <GhFormField
                            :label="t('mail.fields.host')"
                            required
                            :error="tekstOshibkiPole(oshibkaHost)"
                        >
                            <template #default="{ controlId, ariaDescribedby, ariaInvalid }">
                                <GhInput
                                    :id="controlId"
                                    :model-value="forma.host"
                                    type="text"
                                    :placeholder="t('mail.placeholders.host')"
                                    :aria-describedby="ariaDescribedby"
                                    :aria-invalid="ariaInvalid"
                                    @update:model-value="(value) => (forma.host = kakStroka(value))"
                                />
                            </template>
                        </GhFormField>

                        <GhFormField
                            :label="t('mail.fields.port')"
                            required
                            :error="tekstOshibkiPole(oshibkaPort)"
                        >
                            <template #default="{ controlId, ariaDescribedby, ariaInvalid }">
                                <GhInput
                                    :id="controlId"
                                    :model-value="forma.port"
                                    type="number"
                                    :placeholder="t('mail.placeholders.port')"
                                    :aria-describedby="ariaDescribedby"
                                    :aria-invalid="ariaInvalid"
                                    @update:model-value="izmenitPort"
                                />
                            </template>
                        </GhFormField>

                        <GhFormField
                            :label="t('mail.fields.encryption')"
                            :caption="t('mail.hints.encryption')"
                        >
                            <template #default="{ controlId, ariaDescribedby, ariaInvalid }">
                                <GhSelect
                                    :id="controlId"
                                    :model-value="forma.encryption"
                                    :options="variantyShifrovaniya"
                                    :aria-describedby="ariaDescribedby"
                                    :aria-invalid="ariaInvalid"
                                    @update:model-value="izmenitShifrovanie"
                                />
                            </template>
                        </GhFormField>

                        <GhFormField :label="t('mail.fields.username')">
                            <template #default="{ controlId, ariaDescribedby, ariaInvalid }">
                                <GhInput
                                    :id="controlId"
                                    :model-value="forma.username"
                                    type="text"
                                    autocomplete="username"
                                    :placeholder="t('mail.placeholders.username')"
                                    :aria-describedby="ariaDescribedby"
                                    :aria-invalid="ariaInvalid"
                                    @update:model-value="(value) => (forma.username = kakStroka(value))"
                                />
                            </template>
                        </GhFormField>

                        <GhFormField
                            :label="t('mail.fields.password')"
                            :caption="podskazkaParolya"
                            :error="tekstOshibkiPole(oshibkaParol)"
                        >
                            <template #default="{ controlId, ariaDescribedby, ariaInvalid }">
                                <GhInput
                                    :id="controlId"
                                    :model-value="forma.password"
                                    type="password"
                                    autocomplete="new-password"
                                    :disabled="forma.clearPassword"
                                    :placeholder="t('mail.placeholders.password_keep')"
                                    :aria-describedby="ariaDescribedby"
                                    :aria-invalid="ariaInvalid"
                                    @update:model-value="(value) => (forma.password = kakStroka(value))"
                                />
                            </template>
                        </GhFormField>

                        <GhFormField
                            :label="t('mail.fields.from_address')"
                            required
                            :error="tekstOshibkiPole(oshibkaFromAddress)"
                        >
                            <template #default="{ controlId, ariaDescribedby, ariaInvalid }">
                                <GhInput
                                    :id="controlId"
                                    :model-value="forma.fromAddress"
                                    type="email"
                                    autocomplete="email"
                                    :placeholder="t('mail.placeholders.from_address')"
                                    :aria-describedby="ariaDescribedby"
                                    :aria-invalid="ariaInvalid"
                                    @update:model-value="(value) => (forma.fromAddress = kakStroka(value))"
                                />
                            </template>
                        </GhFormField>

                        <GhFormField
                            :label="t('mail.fields.from_name')"
                            :caption="t('mail.hints.from_name')"
                        >
                            <template #default="{ controlId, ariaDescribedby, ariaInvalid }">
                                <GhInput
                                    :id="controlId"
                                    :model-value="forma.fromName"
                                    type="text"
                                    :placeholder="t('mail.placeholders.from_name')"
                                    :aria-describedby="ariaDescribedby"
                                    :aria-invalid="ariaInvalid"
                                    @update:model-value="(value) => (forma.fromName = kakStroka(value))"
                                />
                            </template>
                        </GhFormField>
                    </div>

                    <GhCheckbox
                        :model-value="forma.clearPassword"
                        :label="t('mail.fields.clear_password')"
                        :description="t('mail.hints.clear_password')"
                        :disabled="!store.hasPassword"
                        @update:model-value="pereklyuchitUdalenieParolya"
                    />

                    <p class="pochta__hint">{{ t("mail.test.hint") }}</p>
                </div>

                <template #footer>
                    <GhButton
                        variant="default"
                        icon="paper-airplane"
                        :label="t('mail.buttons.test')"
                        :loading="testing"
                        :disabled="!store.configured"
                        @click="otpravitTest"
                    />
                    <GhButton
                        variant="primary"
                        icon="check"
                        :label="t('mail.buttons.save')"
                        :loading="saving"
                        @click="sohranit"
                    />
                </template>
            </GhBox>
        </template>
    </div>
</template>

<style scoped>
.pochta {
    display: flex;
    flex-direction: column;
    gap: 16px;
    color: var(--fgColor-default);
}

.pochta__banner {
    margin: 0;
}

.pochta__text {
    margin: 0;
}

.pochta__missing {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
}

.pochta__missing-label {
    color: inherit;
    font-size: var(--fontSize-caption);
    font-weight: var(--fontWeight-semibold);
}

.pochta__skeleton {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.pochta__form {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.pochta__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
}

.pochta__hint {
    margin: 0;
    color: var(--fgColor-muted);
    font-size: var(--fontSize-caption);
    line-height: var(--lineHeight-normal);
}

@media (max-width: 720px) {
    .pochta__grid {
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>
