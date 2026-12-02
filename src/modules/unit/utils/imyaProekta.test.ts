import {describe, expect, it} from "vitest";
import {normalizovatImyaProekta} from "./imyaProekta";

describe("normalizovatImyaProekta", () => {
    it("заменяет недопустимые символы и обрезает разделители", () => {
        expect(normalizovatImyaProekta("Group / API!", "group/api")).toBe("Group_API");
    });

    it("дополняет короткое имя", () => {
        expect(normalizovatImyaProekta("ui", "group/ui")).toBe("ui_p");
    });

    it("строит fallback для пустого результата", () => {
        expect(normalizovatImyaProekta("///", "///")).toMatch(/^proj_[0-9a-f]{8}$/);
    });

    it("обрезает имя до 60 символов", () => {
        const result = normalizovatImyaProekta("a".repeat(80), "code");

        expect(result).toHaveLength(60);
    });

    it("делает имена уникальными в пакете без учёта регистра", () => {
        const zanyatie = new Set<string>();

        expect(normalizovatImyaProekta("API", "group/api", zanyatie)).toBe("API");
        expect(normalizovatImyaProekta("api", "group/api-2", zanyatie)).toBe("api_2");
    });
});
