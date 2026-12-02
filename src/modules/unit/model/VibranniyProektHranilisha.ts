/**
 * Проект хранилища, выбранный администратором для создания проекта Unitman.
 */
export type VibranniyProektHranilisha = {
    /** Путь/код проекта в хранилище. */
    value: string;
    /** Отображаемое имя проекта в хранилище. */
    name: string;
    /** Ветка по умолчанию из провайдера; `null`, если провайдер её не вернул. */
    defaultBranch: string | null;
};

/** Результат массового создания проектов Unitman. */
export type RezultatDobavleniyaProektov = {
    created: string[];
    skipped: {code: string; reason: string}[];
};
