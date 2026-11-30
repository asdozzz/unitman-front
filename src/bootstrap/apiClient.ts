import axios, {AxiosError, AxiosInstance, AxiosResponse} from "axios";
import {ApiResponse, ApiResponseFactory, FailApiResponse} from "@/bootstrap/apiClient/ApiResponse";
import type {ApiPath, ApiQueryArgs, ApiRequestArgs, ApiResponseData} from "@/api/types";
import {useAuthStore} from "@/modules/account/store/auth";
import {apiHost} from "@/utils/runtimeEnv";

/**
 * Запросы, для которых нельзя запускать обновление токена:
 * `/login` — сессии ещё нет, `/account/refreshToken` — обновление уже идёт
 * (иначе рекурсия и повторное использование одноразового refresh-токена).
 */
const REFRESH_EXCLUDED_URLS = [
    '/login',
    '/account/refreshToken',
    '/account/logout',
    '/account/verifyEmail',
    '/account/resendEmailVerification',
    '/oauth/providers',
    '/oauth/exchange',
];

/**
 * Публичные эндпоинты, которые не должны получать заголовок Authorization.
 */
const ANONYMOUS_URLS = [
    '/login',
    '/account/refreshToken',
    '/account/logout',
    '/account/verifyEmail',
    '/account/resendEmailVerification',
    '/oauth/providers',
    '/oauth/exchange',
];

type HttpMethod = 'get' | 'post' | 'put' | 'delete';

/** Методы, доступные «сырому» вызову (включая `patch`, которого нет в типизированных методах). */
type RawHttpMethod = HttpMethod | 'patch';

/**
 * Результат «сырого» HTTP-вызова: статус и тело ответа сохраняются как есть.
 *
 * В отличие от `ApiResponse`, ошибки `400/403/404/422` не сворачиваются в
 * `FailApiResponse` и не выбрасываются — вызывающий код (исполнитель
 * инструментов) должен сам решить, как их интерпретировать.
 */
export type RawHttpResult<T = unknown> = {
    /** `true` только для успешных HTTP-статусов (`2xx`). */
    ok: boolean;
    /** Точный HTTP-статус; `0`, если запрос не дошёл до сервера. */
    status: number;
    /** Разобранное тело ответа без конверта `ApiResponse`. */
    data: T | string | null;
    /** Текст ошибки для неуспешного ответа либо `null` при успехе. */
    error: string | null;
};

class ApiClient {

    /**
     * Глобальный `Content-type` здесь не задаётся намеренно.
     *
     * Значение по умолчанию из настроек инстанса доливается в каждый запрос и
     * перебивается только явно переданным заголовком, поэтому при
     * `Content-type: application/json` axios (`transformRequest`) превращает
     * `FormData` в JSON-строку (`JSON.stringify(formDataToJSON(data))`).
     * Файл при этом теряется (`File` сериализуется в `{}`), и бэкенд отвечает
     * `mediateka.upload.file_is_missing`. Тип содержимого задаётся на запрос
     * в `headersFor` — только для не-`FormData` тел.
     */
    private static readonly CLIENT: AxiosInstance = axios.create({
        // Refresh-токен живёт в HttpOnly cookie: браузер должен отправлять и
        // принимать cookie на cross-origin API. Никакого refresh-токена в JS.
        withCredentials: true,
        headers: {
            "Accept": "application/json",
            // `Pragma` намеренно не отправляется: он не входит в CORS-safelisted
            // заголовки и попадает в Access-Control-Request-Headers, из-за чего
            // preflight отклоняется, если сервер не разрешил его явно.
            // Cookie-эндпоинты требуют этот заголовок (CSRF, cross-site форма
            // не может его выставить). Безвреден для остальных запросов.
            "X-Requested-With": "XMLHttpRequest",
        },
    });

    /** Токен, актуальный на момент отправки запроса. */
    private static currentToken(): string | null {
        const raw = localStorage.getItem('tokenData');

        if (!raw) {
            return null;
        }

        try {
            const tokenData = JSON.parse(raw);

            return tokenData && tokenData.token ? tokenData.token : null;
        } catch {
            return null;
        }
    }

    /** Текст ошибки из тела ответа бэкенда. */
    private extractMessage(body: unknown): string {
        if (typeof body === "string") {
            return body;
        }

        if (!body || typeof body !== "object") {
            return "";
        }

        if ("message" in body && typeof body['message'] === "string") {
            return body['message'];
        }

        if ("data" in body && body['data'] && typeof body['data'] === "object" && "message" in body['data']) {
            const data = body['data'] as Record<"message", unknown>;

            return typeof data['message'] === "string" ? data['message'] : "";
        }

        return "";
    }

    private handleError(error: AxiosError | {data?: unknown; message?: string}): FailApiResponse {
        const body = "response" in error ? error.response?.data : (error as {data?: unknown}).data;
        const message = this.extractMessage(body);

        if (message) {
            return ApiResponseFactory.makeFail(message);
        }

        return ApiResponseFactory.makeFail(error.message || "Unknown error");
    }

    /** Признак того, что сервер отклонил запрос из-за невалидного/просроченного токена. */
    private isUnauthorized(error: AxiosError): boolean {
        return this.isUnauthorizedResponse(error.response?.status, error.response?.data);
    }

    /** Та же проверка, но по уже полученным статусу и телу (для `requestRaw`). */
    private isUnauthorizedResponse(status: number | undefined, body: unknown): boolean {
        if (status === 401) {
            return true;
        }

        const data = body as {code?: string | number} | undefined;

        return data?.code === 401 || data?.code === "401";
    }

    /**
     * Приводит тело ответа к конверту `ApiResponse`.
     *
     * Бэкенд отвечает либо `{status, data}`, либо `{status, message, code}`,
     * либо «плоским» телом без конверта — в этом случае оно отдаётся как есть.
     */
    private toApiResponse<T>(body: any): ApiResponse<T> {
        if (!body || typeof body !== "object") {
            return ApiResponseFactory.makeSuccess(body);
        }

        if ("status" in body && body.status != "success") {
            return this.handleError(body);
        }

        if ("data" in body) {
            return ApiResponseFactory.makeSuccess(body.data);
        }

        return ApiResponseFactory.makeSuccess(body);
    }

    /**
     * Низкоуровневый вызов с автоматическим обновлением токена.
     *
     * Сценарии:
     * 1. Access-токен уже истёк (по `exp`) — обновляется до отправки запроса,
     *    чтобы не тратить запрос на заведомо 401.
     * 2. Сервер ответил 401 — токены обновляются и запрос повторяется один раз
     *    (бэкенд мог отозвать токен раньше `exp`).
     *
     * Если обновить токен не удалось, сессия сбрасывается и возвращается
     * исходная ошибка авторизации.
     */
    /**
     * Хранилище авторизации или `null`, если Pinia ещё не инициализирована
     * (например, запрос ушёл до `app.use(pinia)`).
     */
    private authStoreOrNull(): ReturnType<typeof useAuthStore> | null {
        try {
            return useAuthStore();
        } catch {
            return null;
        }
    }

    private async request<T>(
        method: HttpMethod,
        url: string,
        data?: unknown,
        params?: Record<string, unknown>,
    ): Promise<ApiResponse<T>> {
        const canRefresh = !REFRESH_EXCLUDED_URLS.includes(url);
        const authStore = this.authStoreOrNull();

        if (canRefresh && authStore?.getToken) {
            await authStore.obespechitAktualniyToken();
        }

        const send = () => ApiClient.CLIENT.request({
            method,
            url,
            data,
            params,
            baseURL: apiHost(),
            headers: this.headersFor(url, data),
        });

        try {
            return this.toApiResponse<T>((await send()).data);
        } catch (error) {
            const axiosError = error as AxiosError;

            if (!canRefresh || !this.isUnauthorized(axiosError)) {
                return this.handleError(axiosError);
            }

            if (!authStore) {
                return this.handleError(axiosError);
            }

            const obnovleno = await authStore.obnovitToken();

            if (!obnovleno) {
                return this.handleError(axiosError);
            }

            try {
                return this.toApiResponse<T>((await send()).data);
            } catch (retryError) {
                return this.handleError(retryError as AxiosError);
            }
        }
    }

    /**
     * «Сырой» HTTP-вызов для инструментов, сгенерированных из OpenAPI.
     *
     * Поведение авторизации повторяет `request`: токен обновляется до отправки,
     * а на `401` выполняется одна повторная попытка после обновления пары
     * токенов. При этом HTTP-ошибки `400/403/404/422` (и любые другие) не
     * выбрасываются: возвращается точный статус и исходное тело ответа.
     *
     * `validateStatus: () => true` обязателен: без него axios выбросит
     * `AxiosError`, и статус можно будет получить только из исключения, что
     * противоречит контракту результата инструмента.
     */
    async requestRaw<T = unknown>(
        method: RawHttpMethod,
        url: string,
        data?: unknown,
        params?: Record<string, unknown>,
    ): Promise<RawHttpResult<T>> {
        const canRefresh = !REFRESH_EXCLUDED_URLS.includes(url);
        const authStore = this.authStoreOrNull();

        if (canRefresh && authStore?.getToken) {
            await authStore.obespechitAktualniyToken();
        }

        const send = () => ApiClient.CLIENT.request<T>({
            method,
            url,
            data,
            params,
            baseURL: apiHost(),
            headers: this.headersFor(url, data),
            validateStatus: () => true,
        });

        try {
            let response = await send();

            if (
                canRefresh
                && authStore
                && this.isUnauthorizedResponse(response.status, response.data)
            ) {
                const obnovleno = await authStore.obnovitToken();

                if (obnovleno) {
                    response = await send();
                }
            }

            return this.toRawResult<T>(response);
        } catch (error) {
            const axiosError = error as AxiosError;

            return {
                ok: false,
                status: axiosError.response?.status ?? 0,
                data: (axiosError.response?.data as T | string | null) ?? null,
                error: this.extractMessage(axiosError.response?.data)
                    || axiosError.message
                    || "Unknown error",
            };
        }
    }

    /** Преобразует ответ axios в `RawHttpResult`, сохраняя статус и тело. */
    private toRawResult<T>(response: AxiosResponse<T>): RawHttpResult<T> {
        const status = response.status;
        const ok = status >= 200 && status < 300;
        const data = (response.data as T | string | null) ?? null;

        return {
            ok,
            status,
            data,
            error: ok ? null : (this.extractMessage(data) || `HTTP ${status}`),
        };
    }

    /**
     * Заголовки запроса.
     *
     * Для `FormData` (загрузка файлов) `Content-Type` явно обнуляется
     * (`false`): браузер сам проставит `multipart/form-data` с корректным
     * `boundary`. Одного «не выставлять» здесь мало — axios в
     * `dispatchRequest` добавляет `application/x-www-form-urlencoded`, а при
     * наличии `application/json` (`transformRequest`) сериализует `FormData`
     * в JSON, из-за чего файл до бэкенда не доезжает и тот отвечает
     * `mediateka.upload.file_is_missing`. Значение `false` axios-заголовки
     * трактуют как «не отправлять» и не перетирают.
     */
    private headersFor(url: string, data?: unknown): Record<string, string | false> {
        const headers: Record<string, string | false> = {
            "Accept": "application/json",
            // `Pragma` не отправляем: это не safelisted-заголовок, он попадает
            // в Access-Control-Request-Headers и без явного разрешения на
            // сервере ломает preflight (400). Кэш управляется серверными
            // заголовками Cache-Control.
            "Content-type": data instanceof FormData ? false : "application/json",
        };

        if (!ANONYMOUS_URLS.includes(url)) {
            const token = ApiClient.currentToken();

            if (token) {
                headers.Authorization = `Bearer ${token}`;
            }
        }

        return headers;
    }

    /**
     * Типизированный вызов по сгенерированной OpenAPI-схеме.
     * Путь проверяется по ключам `paths`, тело — по `requestBody` операции.
     * Если у операции нет `requestBody`, тело не передаётся.
     */
    post<P extends ApiPath<"post">>(
        url: P,
        ...args: ApiRequestArgs<P, "post">
    ): Promise<ApiResponse<ApiResponseData<P, "post">>>;
    /** Нетипизированный вызов (совместимость с существующим кодом). */
    post<T>(url: string, data?: unknown): Promise<ApiResponse<T>>;
    post<T>(url: string, data?: unknown): Promise<ApiResponse<T>> {
        return this.request<T>('post', url, data);
    }

    /** Типизированный вызов по сгенерированной OpenAPI-схеме. */
    put<P extends ApiPath<"put">>(
        url: P,
        ...args: ApiRequestArgs<P, "put">
    ): Promise<ApiResponse<ApiResponseData<P, "put">>>;
    /** Нетипизированный вызов (совместимость с существующим кодом). */
    put<T>(url: string, data?: unknown): Promise<ApiResponse<T>>;
    put<T>(url: string, data?: unknown): Promise<ApiResponse<T>> {
        return this.request<T>('put', url, data);
    }

    /** Типизированный вызов по сгенерированной OpenAPI-схеме. */
    get<P extends ApiPath<"get">>(
        url: P,
        ...args: ApiQueryArgs<P, "get">
    ): Promise<ApiResponse<ApiResponseData<P, "get">>>;
    /** Нетипизированный вызов (совместимость с существующим кодом). */
    get<T>(url: string, params?: Record<string, unknown>): Promise<ApiResponse<T>>;
    get<T>(url: string, params?: Record<string, unknown>): Promise<ApiResponse<T>> {
        return this.request<T>('get', url, undefined, params);
    }

    /** Типизированный вызов по сгенерированной OpenAPI-схеме. */
    delete<P extends ApiPath<"delete">>(
        url: P,
        ...args: ApiRequestArgs<P, "delete">
    ): Promise<ApiResponse<ApiResponseData<P, "delete">>>;
    /** Нетипизированный вызов (совместимость с существующим кодом). */
    delete<T>(url: string, data?: unknown): Promise<ApiResponse<T>>;
    delete<T>(url: string, data?: unknown): Promise<ApiResponse<T>> {
        return this.request<T>('delete', url, data);
    }
}

const apiClient = new ApiClient();
export default apiClient;
