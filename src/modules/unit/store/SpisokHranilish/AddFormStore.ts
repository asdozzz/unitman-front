import {defineStore} from "pinia";
import HranilishaService from "@/modules/unit/services/HranilishaService";
import ProektiService from "@/modules/unit/services/ProektiService";
import type {Schema} from "@/api/types";
import type {
    RezultatDobavleniyaProektov,
    VibranniyProektHranilisha,
} from "@/modules/unit/model/VibranniyProektHranilisha";
import {normalizovatImyaProekta} from "@/modules/unit/utils/imyaProekta";

export class AddForm {
    repoType: string;
    repoName: string;
    token: string;
    repoUrl: string;

    constructor(repoType: string = "", repoName: string = "", token: string = "", repoUrl: string = "") {
        this.repoType = repoType;
        this.repoName = repoName;
        this.token = token;
        this.repoUrl = repoUrl;
    }
}

class TipHranilsiha {
    value: string;
    label: string;

    constructor(value: string, label: string) {
        this.value = value;
        this.label = label;
    }
}

type AddFormState = {
    enable: boolean;
    form:AddForm;
    loader: boolean;
    oshibkaOtBackenda: string | null;
    /** Выбранные проекты хранилища, которые будут созданы после добавления репозитория. */
    vybrannieProekti: VibranniyProektHranilisha[];
    tipiHranilisha: {
        spisok: TipHranilsiha[];
        loader: boolean;
    }
}


export const useAddFormStore = defineStore('AddFormState', {
    state: (): AddFormState => {
        return {
            enable: false,
            form: new AddForm(),
            loader: false,
            oshibkaOtBackenda: null,
            vybrannieProekti: [],
            tipiHranilisha: {
                spisok: [],
                loader: false
            }
        }
    },
    actions: {
        otkritFormu() {
            this.form = new AddForm();
            this.enable = true;
            this.oshibkaOtBackenda = null;
            this.loader = false;
            this.vybrannieProekti = [];
        },
        zakritFormu() {
            this.form = new AddForm();
            this.enable = false;
            this.vybrannieProekti = [];
        },
        ustanovitVibrannieProekti(proekti: VibranniyProektHranilisha[]) {
            this.vybrannieProekti = [...proekti];
        },
        udalitVibranniyProekt(code: string) {
            this.vybrannieProekti = this.vybrannieProekti.filter((item) => item.value !== code);
        },
        async poluchitTipiHranilisha() {
            this.tipiHranilisha.loader = true;
            this.tipiHranilisha.spisok = [];
            const response = await HranilishaService.typeList();

            this.tipiHranilisha.loader = false;
            if (response.status === "success") {
                this.tipiHranilisha.spisok = response.data.map((item: Schema<"RepoType">) => new TipHranilsiha(item.code, item.name));
            } else if (response.status === "fail") {
                this.oshibkaOtBackenda = response.data.message;
            } else if (response.status === "error") {
                this.oshibkaOtBackenda = response.message;
            }
        },
        async otpravitFormu(): Promise<{
            response: Awaited<ReturnType<typeof HranilishaService.add>>;
            projects: RezultatDobavleniyaProektov | null;
            projectsError: string | null;
        }> {
            this.loader = true;
            const response = await HranilishaService.add(this.form);

            let projects: RezultatDobavleniyaProektov | null = null;
            let projectsError: string | null = null;

            if (response.status === "success") {
                this.oshibkaOtBackenda = null;

                const repoId = response.data?.id ?? "";
                const vybrannoe = [...this.vybrannieProekti];

                if (repoId !== "" && vybrannoe.length > 0) {
                    const zanyatie = new Set<string>();
                    const payload = vybrannoe.map((item) => ({
                        code: item.value,
                        name: normalizovatImyaProekta(item.name, item.value, zanyatie),
                        mainBranch: item.defaultBranch ?? "master",
                    }));

                    const bulkResponse = await ProektiService.dobavitMnogo({
                        repoId,
                        projects: payload,
                    });

                    if (bulkResponse.status === "success") {
                        projects = bulkResponse.data;
                    } else if (bulkResponse.status === "fail") {
                        projectsError = bulkResponse.data.message;
                    } else {
                        projectsError = bulkResponse.message;
                    }
                }
            } else if (response.status === "fail") {
                this.oshibkaOtBackenda = response.data.message;
            } else if (response.status === "error") {
                this.oshibkaOtBackenda = response.message;
            }

            this.loader = false;

            return {response, projects, projectsError};
        },
    }
})
