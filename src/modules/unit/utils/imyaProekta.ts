/**
 * Нормализация имени проекта хранилища под доменные ограничения Unitman.
 *
 * `ProjectName` допускает только `[a-zA-Z0-9_-]` длиной 3–60 символов.
 * Пути вроде `group/sub/api` и короткие имена (`ui`) не проходят валидацию,
 * поэтому имя приводится к допустимому виду, а при необходимости дополняется.
 */
export function normalizovatImyaProekta(
    istochnik: string | null | undefined,
    kod: string,
    zanyatie: Set<string> = new Set<string>(),
): string {
    const bazovoe = (istochnik ?? "").trim() || kod;
    let imya = bazovoe.replace(/[^a-zA-Z0-9_-]+/gu, "_").replace(/^[_-]+|[_-]+$/gu, "");

    if (imya.length < 3) {
        imya = `${imya}_p`.replace(/^[_-]+|[_-]+$/gu, "");
    }

    if (imya.length < 3) {
        imya = `proj_${korotkiyHash(kod)}`;
    }

    if (imya.length > 60) {
        imya = imya.slice(0, 60).replace(/[_-]+$/gu, "");
    }

    let unikalnoe = imya;
    let nomer = 2;

    while (zanyatie.has(unikalnoe.toLowerCase())) {
        const suffix = `_${nomer}`;
        unikalnoe = `${imya.slice(0, Math.max(3, 60 - suffix.length))}${suffix}`;
        nomer += 1;
    }

    zanyatie.add(unikalnoe.toLowerCase());

    return unikalnoe;
}

/** Короткий детерминированный хеш для fallback-имени. */
function korotkiyHash(value: string): string {
    let hash = 0;

    for (let index = 0; index < value.length; index += 1) {
        hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
    }

    return hash.toString(16).padStart(8, "0").slice(0, 8);
}
