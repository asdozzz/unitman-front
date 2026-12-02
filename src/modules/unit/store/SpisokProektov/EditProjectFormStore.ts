import {defineStore} from "pinia";
import ProektiService from "@/modules/unit/services/ProektiService";
import {Notify} from "quasar";
import i18n from '@/bootstrap/translator';
import type {Schema} from "@/api/types";

export class EditProjectForm {
    id: string;
    newProjectName: string;
    memoryLimit: number;
    mainBranch: string;
    constructor(
        id: string = "",
        newProjectName: string = "",
        memoryLimit: number | null = null,
        mainBranch: string = "",
    ) {
        this.id = id;
        this.newProjectName = newProjectName;
        this.memoryLimit = memoryLimit ?? 0;
        this.mainBranch = mainBranch;
    }
}

type VetkiState = {
    /** Подсказки: ветки проекта в хранилище (загружаются с сервера). */
    spisok: string[];
    loader: boolean;
    query: string;
};

type EditProjectFormState = {
    enable: boolean;
    form: EditProjectForm;
    loader: boolean;
    oshibkaOtBackenda: string | null;
    /** Подсказки веток для поля «Основная ветка» (независимо от защищённых веток). */
    vetki: VetkiState;
    /**
     * Монотонный номер последнего запроса подсказок веток.
     *
     * Поздний ответ на устаревший запрос (другой поисковый запрос или другой
     * проект) не должен перезаписывать актуальный список. Счётчик живёт в
     * состоянии стора и никогда не сбрасывается, чтобы ответы прошлой сессии
     * не могли совпасть с номером нового запроса.
     */
    nomerZaprosaVetok: number;
};

/** Начальное состояние блока подсказок веток. */
function nachalnoeSostoyanieVetok(): VetkiState {
    return {
        spisok: [],
        loader: false,
        query: "",
    };
}

export const useEditProjectFormStore = defineStore('EditProjectFormStore', {
    state: (): EditProjectFormState => {
        return {
            enable: false,
            form: new EditProjectForm(),
            loader: false,
            oshibkaOtBackenda: null,
            vetki: nachalnoeSostoyanieVetok(),
            nomerZaprosaVetok: 0,
        }
    },
    actions: {
        otkritFormu(form: EditProjectForm) {
            this.form = form;
            this.enable = true;
            this.oshibkaOtBackenda = null;
            this.loader = false;
            this.vetki = nachalnoeSostoyanieVetok();
        },
        zakritFormu() {
            this.form = new EditProjectForm();
            this.enable = false;
            this.vetki = nachalnoeSostoyanieVetok();
        },
        /**
         * Загрузить подсказки веток проекта для поля «Основная ветка».
         *
         * `query` необязателен: при первом открытии формы запрос пустой и
         * сервер возвращает начальный список. Ответ на устаревший запрос
         * (после смены поиска или проекта) игнорируется.
         */
        async poluchitVetki(query?: string) {
            if (query !== undefined) {
                this.vetki.query = query;
            }

            const id = this.form.id;
            if (!id) {
                this.vetki.spisok = [];
                this.vetki.loader = false;
                return;
            }

            const nomerZaprosa = ++this.nomerZaprosaVetok;
            const idZaprosa = id;
            this.vetki.loader = true;

            try {
                const response = await ProektiService.poluchitVetkiProekta({
                    id: idZaprosa,
                    query: this.vetki.query || null,
                });

                if (nomerZaprosa !== this.nomerZaprosaVetok || this.form.id !== idZaprosa) {
                    return;
                }

                if (response.status === "success") {
                    this.vetki.spisok = response.data.map((item: Schema<"ProjectBranch">) => item.name);
                } else if (response.status === "fail") {
                    this.oshibkaOtBackenda = response.data.message;
                } else if (response.status === "error") {
                    this.oshibkaOtBackenda = response.message;
                }
            } catch (oshibka) {
                if (nomerZaprosa === this.nomerZaprosaVetok && this.form.id === idZaprosa) {
                    this.oshibkaOtBackenda = oshibka instanceof Error ? oshibka.message : String(oshibka);
                }
            } finally {
                if (nomerZaprosa === this.nomerZaprosaVetok && this.form.id === idZaprosa) {
                    this.vetki.loader = false;
                }
            }
        },
        async otpravitFormu() {
            this.loader = true;
            const response = await ProektiService.updateData(this.form);

            this.loader = false;
            if (response.status === "success") {
                Notify.create({ message: i18n.global.t('common.notifications.success'), type: 'positive', timeout: 100 });
                this.oshibkaOtBackenda = null;
            } else if (response.status === "fail") {
                this.oshibkaOtBackenda = response.data.message;
            } else if (response.status === "error") {
                this.oshibkaOtBackenda = response.message;
            }

            return response;
        },
    }
})
