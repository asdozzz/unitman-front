import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const mocks = vi.hoisted(() => ({
    updateData: vi.fn(),
    poluchitVetkiProekta: vi.fn(),
}));

vi.mock("@/modules/unit/services/ProektiService", () => ({
    default: {
        updateData: mocks.updateData,
        poluchitVetkiProekta: mocks.poluchitVetkiProekta,
    },
}));

vi.mock("quasar", () => ({
    Notify: { create: vi.fn() },
}));

vi.mock("@/bootstrap/translator", () => ({
    default: {
        global: {
            t: (key: string) => key,
        },
    },
}));

import {
    EditProjectForm,
    useEditProjectFormStore,
} from "@/modules/unit/store/SpisokProektov/EditProjectFormStore";

function otlozhenniy<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => {
        resolve = r;
    });

    return { promise, resolve };
}

describe("EditProjectFormStore: основная ветка", () => {
    beforeEach(() => {
        setActivePinia(createPinia());
        vi.clearAllMocks();
    });

    it("включает mainBranch в тело updateData", async () => {
        mocks.updateData.mockResolvedValue({ status: "success", data: null });

        const store = useEditProjectFormStore();
        store.otkritFormu(new EditProjectForm("p1", "Проект", 1024, "develop"));

        await store.otpravitFormu();

        expect(mocks.updateData).toHaveBeenCalledTimes(1);
        expect(mocks.updateData).toHaveBeenCalledWith(
            expect.objectContaining({
                id: "p1",
                newProjectName: "Проект",
                memoryLimit: 1024,
                mainBranch: "develop",
            }),
        );
    });

    it("poluchitVetki наполняет подсказки и передаёт id проекта", async () => {
        mocks.poluchitVetkiProekta.mockResolvedValue({
            status: "success",
            data: [{ name: "main" }, { name: "develop" }],
        });

        const store = useEditProjectFormStore();
        store.otkritFormu(new EditProjectForm("p1"));

        await store.poluchitVetki();

        expect(mocks.poluchitVetkiProekta).toHaveBeenCalledWith({ id: "p1", query: null });
        expect(store.vetki.spisok).toEqual(["main", "develop"]);
        expect(store.vetki.loader).toBe(false);
    });

    it("отбрасывает устаревший ответ, пришедший позже актуального", async () => {
        const perviy = otlozhenniy<{ status: "success"; data: { name: string }[] }>();
        const vtoroy = otlozhenniy<{ status: "success"; data: { name: string }[] }>();

        mocks.poluchitVetkiProekta
            .mockReturnValueOnce(perviy.promise)
            .mockReturnValueOnce(vtoroy.promise);

        const store = useEditProjectFormStore();
        store.otkritFormu(new EditProjectForm("p1"));

        const perviyZapros = store.poluchitVetki("a");
        const vtoroyZapros = store.poluchitVetki("b");

        // Актуальный (второй) запрос завершается первым.
        vtoroy.resolve({ status: "success", data: [{ name: "b-branch" }] });
        await vtoroyZapros;

        // Устаревший (первый) запрос завершается позже и не должен перезаписать список.
        perviy.resolve({ status: "success", data: [{ name: "a-branch" }] });
        await perviyZapros;

        expect(store.vetki.spisok).toEqual(["b-branch"]);
    });

    it("игнорирует ответ, если id проекта успел измениться", async () => {
        const otvet = otlozhenniy<{ status: "success"; data: { name: string }[] }>();
        mocks.poluchitVetkiProekta.mockReturnValueOnce(otvet.promise);

        const store = useEditProjectFormStore();
        store.otkritFormu(new EditProjectForm("p1"));

        const zapros = store.poluchitVetki();

        store.otkritFormu(new EditProjectForm("p2"));

        otvet.resolve({ status: "success", data: [{ name: "main" }] });
        await zapros;

        expect(store.vetki.spisok).toEqual([]);
    });
});
