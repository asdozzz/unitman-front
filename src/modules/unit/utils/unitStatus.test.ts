import { describe, expect, it } from "vitest";
import { deriveUnitUiState, type UnitStatusSource } from "@/modules/unit/utils/unitStatus";

function source(patch: Partial<UnitStatusSource> = {}): UnitStatusSource {
    return {
        zapushen: false,
        error: false,
        zanyat: false,
        prozesAktiven: false,
        tekushayaZadacha: null,
        progress: null,
        commands: [],
        ...patch,
    };
}

describe("deriveUnitUiState", () => {
    it("показывает busy, а не error, если идёт активный процесс", () => {
        const state = deriveUnitUiState(source({
            error: true,
            prozesAktiven: true,
            tekushayaZadacha: "SBORKA",
            commands: ["nachatUdalenie", "nachatSborku"],
        }));

        expect(state.status).toBe("busy");
        // Кнопка сборки не показывается: домен всё равно откажет
        // с unit.wait_another_proccess.
        expect(state.primaryCommand).toBeNull();
        expect(state.busyText).toBe("SBORKA");
    });

    it("показывает busy, а не error, при внешнем захвате", () => {
        const state = deriveUnitUiState(source({
            error: true,
            zanyat: true,
            commands: ["nachatSborku"],
        }));

        expect(state.status).toBe("busy");
        expect(state.primaryCommand).toBeNull();
    });

    it("оставляет error, если активных процессов и захватов нет", () => {
        const state = deriveUnitUiState(source({
            error: true,
            commands: ["nachatUdalenie", "nachatSborku"],
        }));

        expect(state.status).toBe("error");
        expect(state.primaryCommand).toBe("nachatSborku");
    });

    it("показывает running для запущенного юнита", () => {
        const state = deriveUnitUiState(source({
            zapushen: true,
            commands: ["nachatOstanovku"],
        }));

        expect(state.status).toBe("running");
        expect(state.canOpenLinks).toBe(true);
    });

    it("показывает prepared, если доступен запуск", () => {
        const state = deriveUnitUiState(source({
            commands: ["nachatZapusk", "nachatSborku"],
        }));

        expect(state.status).toBe("prepared");
        expect(state.primaryCommand).toBe("nachatZapusk");
    });
});
