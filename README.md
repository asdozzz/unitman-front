  # Vue 3 + TypeScript + Vite

This template should help get you started developing with Vue 3 and TypeScript in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

## Docker: хосты внешних зависимостей

Образ универсальный: адреса API и Centrifugo задаются при **запуске** контейнера,
пересобирать образ под каждое окружение не нужно.

Как это работает:

1. На сборке Vite инлайнит `VITE_API_HOST` и `VITE_CENTRIFUGE_HOST` в бандл.
   Источник — `--build-arg`, иначе значения из `.env.dist` (`localhost`).
   Это запасной вариант.
2. При старте [`entry.sh`](entry.sh:1) генерирует `/env-config.js` из переменных
   окружения контейнера и заполняет `window._env_`.
3. [`src/utils/runtimeEnv.ts`](src/utils/runtimeEnv.ts:1) читает сначала
   `window._env_`, затем `import.meta.env`. Поэтому браузер использует хосты,
   переданные в `docker run` или compose.
4. [`index.html`](index.html:21) подключает `env-config.js` до приложения.

### Переменные

| Переменная | Когда задаётся | Назначение |
| --- | --- | --- |
| `VITE_API_HOST` | сборка (`ARG_API_HOST`) и запуск (`-e`) | базовый URL API, например `http://localhost:8082/api` |
| `VITE_CENTRIFUGE_HOST` | сборка (`ARG_CENTRIFUGE_HOST`) и запуск (`-e`) | WebSocket Centrifugo, например `ws://localhost:8000/connection/websocket` |
| `VITE_DEBUG_PROGRESS` | запуск (`-e`) | `false` выключает диагностический лог прогресса |
| `VITE_DEFAULT_LOCALE`, `VITE_FALLBACK_LOCALE` | только сборка | локали интерфейса (читаются из `import.meta.env`) |

### Сборка и запуск

```bash
# Образ с адресами по умолчанию (localhost)
docker build -t unitman-front .

# Образ с другими адресами по умолчанию (запекаются в бандл)
docker build \
  --build-arg ARG_API_HOST=https://unitman.example.com/api \
  --build-arg ARG_CENTRIFUGE_HOST=wss://unitman.example.com/connection/websocket \
  -t unitman-front .

# Один и тот же образ под разные окружения: адреса задаются при запуске
docker run -d -p 8033:80 \
  -e VITE_API_HOST=https://unitman.example.com/api \
  -e VITE_CENTRIFUGE_HOST=wss://unitman.example.com/connection/websocket \
  -e VITE_DEBUG_PROGRESS=false \
  unitman-front
```

То же через compose ([`docker-compose.yaml`](docker-compose.yaml:1)):

```yaml
services:
  app:
    image: unitman-front
    environment:
      VITE_API_HOST: https://unitman.example.com/api
      VITE_CENTRIFUGE_HOST: wss://unitman.example.com/connection/websocket
    ports:
      - "8033:80"
```

### Важно

- **Адреса читает браузер, а не контейнер.** `localhost` внутри контейнера
  пользователю недоступен: указывайте домен или адрес хоста, доступный из браузера.
- **CORS.** Бэкенд должен разрешать origin, с которого открыт интерфейс.
- **Смешанный контент.** Если страница открыта по HTTPS, API и WebSocket тоже
  должны быть `https://` и `wss://`.
- **Кэш.** `env-config.js` отдаётся с `Cache-Control: no-store`
  ([`nginx.conf`](.docker/nginx/nginx.conf:1)), иначе после перезапуска с новыми
  адресами браузер мог бы использовать старый конфиг.
- **Обратный прокси.** Если API проксируется тем же nginx, задайте относительный
  `VITE_API_HOST=/api` и добавьте `location /api` с `proxy_pass`; тогда CORS не нужен.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur) + [TypeScript Vue Plugin (Volar)](https://marketplace.visualstudio.com/items?itemName=Vue.vscode-typescript-vue-plugin).

## Type Support For `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [TypeScript Vue Plugin (Volar)](https://marketplace.visualstudio.com/items?itemName=Vue.vscode-typescript-vue-plugin) to make the TypeScript language service aware of `.vue` types.

If the standalone TypeScript plugin doesn't feel fast enough to you, Volar has also implemented a [Take Over Mode](https://github.com/johnsoncodehk/volar/discussions/471#discussioncomment-1361669) that is more performant. You can enable it by the following steps:

1. Disable the built-in TypeScript Extension
   1. Run `Extensions: Show Built-in Extensions` from VSCode's command palette
   2. Find `TypeScript and JavaScript Language Features`, right click and select `Disable (Workspace)`
2. Reload the VSCode window by running `Developer: Reload Window` from the command palette.

## Типы API из OpenAPI

Типы запросов/ответов бэкенда Unitman не пишутся руками — они генерируются из OpenAPI-спецификации
(NelmioApiDocBundle, `GET /api/doc.json`).

### Что где лежит

| Путь | Назначение |
| --- | --- |
| [`openapi/unitman.json`](openapi/unitman.json) | снимок спецификации (коммитится, нужен для офлайн-сборки) |
| [`src/api/generated/unitman.d.ts`](src/api/generated/unitman.d.ts) | сгенерированные типы. **Не редактировать вручную** |
| [`src/api/types.ts`](src/api/types.ts) | хелперы поверх сгенерированной схемы |
| [`scripts/gen-api-types.mjs`](scripts/gen-api-types.mjs) | сам генератор |

### Команды

```bash
yarn gen:api                 # скачать спецификацию и перегенерировать типы
yarn gen:api --offline       # перегенерировать по снимку openapi/unitman.json (без сети)
yarn gen:api --file <path>   # из локального файла спецификации (json/yaml)
yarn gen:api --url <url>     # из явного URL
yarn gen:api:check           # проверить, что файл актуален (exit code 1 при расхождении)
```

### Источник спецификации

Определяется в порядке приоритета:

1. `--file <path>`
2. `--url <url>`
3. `--offline` — снимок `openapi/unitman.json`
4. переменная окружения `OPENAPI_URL`
5. `${VITE_API_HOST}/doc.json`
6. снимок `openapi/unitman.json` (последний резерв)

Переменная задаётся в `.env` / `.env.local` (шаблон — в [`.env.dist`](.env.dist)):

```dotenv
OPENAPI_URL=http://localhost:8082/api/doc.json
VITE_API_HOST=http://localhost:8082/api
```

### Неразрешимые `$ref` в спецификации

`openapi-typescript` проверяет спеку правилом Redocly `no-unresolved-refs` со степенью `error`, поэтому
одна ссылка на отсутствующую схему обрывает генерацию целиком. Генератор ищет такие ссылки заранее:

- если нужная схема уже есть в снимке [`openapi/unitman.json`](openapi/unitman.json), она подставляется,
  и в консоли появляется предупреждение `Схема "..." отсутствует в источнике — подставлена из снимка`;
- если схемы нет и в снимке, команда завершается с кодом 1 и списком `#/components/schemas/...`,
  которых не хватает.

Так генерация не падает из-за недополненной спецификации бэкенда, но пробел всё равно виден в логах —
схемы стоит добавить в бэкенд и повторить `yarn gen:api`.

### Префикс путей

В спецификации пути идут с префиксом `/api` (`/api/unit/list`), а `baseURL` в
[`src/bootstrap/apiClient.ts`](src/bootstrap/apiClient.ts) уже содержит `/api`. Генератор сам определяет
общий префикс всех путей и срезает его, поэтому в типах ключи выглядят как `/unit/list` — ровно то, что
передаётся в `apiClient`. Если префикс в спеке изменится, менять ничего не нужно; при необходимости его
можно задать явно через `--strip-prefix`.

### Как пользоваться в коде

Сгенерированные схемы доступны через хелпер `Schema`, а пути/тела запросов — через `ApiPath`,
`ApiRequestBody`, `ApiQuery`, `ApiPathParams`, `ApiResponseData`:

```ts
import apiClient from "@/bootstrap/apiClient";
import type { Schema } from "@/api/types";

// тело запроса берётся из спецификации — опечатка в поле станет ошибкой компиляции
const params: Schema<"SozdatUnit"> = {
    projectId,
    unitName,
    branch,
};

await apiClient.post("/unit/create", params);
```

`apiClient.post/put/get` перегружены: если первым аргументом передан литерал пути из спецификации,
тело запроса проверяется автоматически.

### OpenCode: реквизиты, сессии и ходы

Модуль OpenCode состоит из двух частей с разными владельцами данных:

| Часть | Эндпоинты в типах | Где код |
| --- | --- | --- |
| реквизиты (API-ключ, URL, модель) | `/account/opencode/*` | [`src/modules/account/services/OpenCodeCredentialService.ts`](src/modules/account/services/OpenCodeCredentialService.ts) |
| сессии и ходы (чат) | `/opencode/*` | [`src/modules/opencode/services/OpenCodeService.ts`](src/modules/opencode/services/OpenCodeService.ts) |

Особенности контракта:

- **API-ключ не возвращается.** В списке реквизитов (`OpenCodeCredential`) есть только маска
  `apiKeyHint`. При изменении пустой `apiKey` означает «оставить прежний ключ».
- **`izmenitRekvizity` и `udalitRekvizity` отвечают `data: null`**, поэтому после них список реквизитов
  перезапрашивается, а не правится на клиенте по ответу.
- **Архивация сессии.** Полного удаления на бэкенде нет: кнопка «архивировать» в списке вызывает
  `arhivirovatSessiyu` (ответ `data: null`), после чего список перезапрашивается. Сессия остаётся в
  `spisokSessiy` с `archived: true` и `archiveReason`, история сохраняется, новые ходы запрещены.
  Устаревший алиас `udalitSessiyu` помечен `deprecated` и не используется.
- **`spisokSessiy` отдаёт и архивные сессии.** Фильтр `onlyActive=true` оставляет только активные,
  `search` — подстрока названия. Список скрывает архивные на клиенте и включает обратно по
  переключателю, а чат блокирует отправку при `sessiya.archived`.
- **`poluchitResultatHoda` возвращает сам ход (`OpenCodeTurn`)** — это и есть поллинг терминального
  статуса; отдельного «результата» в ответе нет, он лежит в `turn.result`.
- **`poluchitProgressHoda` может вернуть `data: null`** (снапшот шагов ещё не опубликован) — это
  нормальное состояние ожидания, а не ошибка.

#### Прогресс хода и Centrifugo

`sozdatSessiyu` не запускает работу, а `prompt`/`otvetit` возвращают `OpenCodeTurnLaunch` с готовым
именем канала.

- Фронт **не собирает имя канала сам** и использует `progressChannel` из ответа (`OpenCodeTurnLaunch`
  либо `OpenCodeTurn`) как есть: префикс канала принадлежит бэкенду (в примерах спеки —
  `unit_progress#<workflowId>`).
- Клиент сразу подписывается на канал ([`useCentrifugo()`](src/bootstrap/centrifugeClient.ts:1)) и
  параллельно опрашивает `poluchitResultatHoda`, пока `status` не станет `ANSWERED`, `AWAITING_INPUT`
  или `FAILED`. Подписка даёт живые шаги, поллинг — терминальный статус: события могут теряться.
- `AWAITING_INPUT` — не ошибка: `result.Questions` заполняется, ответы отправляются в `otvetit`,
  который **запускает новый ход** с новым `progressChannel`.
- После перезагрузки страницы наблюдение восстанавливается по истории: у последнего хода в
  `istoriyaSessii` есть `progressChannel`, поэтому подписка и дозагрузка снапшота возможны и для
  уже завершённых ходов.

### Авторизация и обновление токена

Пара токенов выдаётся в [`POST /login`](openapi/unitman.json:9) (`token` + одноразовый `refreshToken`)
и хранится в `localStorage` под ключом `tokenData`. Когда access-токен истекает, он обновляется через
`POST /account/refreshToken` ([`AccountService.obnovitToken()`](src/modules/account/services/AccountService.ts:30)).

Обновление выполняется автоматически в двух случаях:

| Ситуация | Где обрабатывается |
| --- | --- |
| токен уже истёк по `exp` (с запасом 30 с) | [`ApiClient.request()`](src/bootstrap/apiClient.ts:139) до отправки запроса |
| сервер ответил `401` | [`ApiClient.request()`](src/bootstrap/apiClient.ts:163) — обновление и один повтор запроса |
| переход по маршруту при сохранённой сессии | [`router.beforeEach`](src/bootstrap/router.ts:25) |

Особенности:

- refresh-токен **одноразовый** и отзывается при обновлении, поэтому новый сохраняется сразу, а
  параллельные запросы делят одно обновление ([`obnovlenieTokenaPromise`](src/modules/account/store/auth.ts:47));
- `401` не приводит к разлогину, если refresh-токен ещё есть; сессия сбрасывается только когда
  обновить её нечем или бэкенд отказал;
- `/login` и `/account/refreshToken` исключены из автообновления и не отправляют `Authorization`
  (см. `ANONYMOUS_URLS` / `REFRESH_EXCLUDED_URLS` в [`apiClient`](src/bootstrap/apiClient.ts:18));
- разбор `exp` — в [`src/utils/jwt.ts`](src/utils/jwt.ts): подпись не проверяется, токены без `exp`
  считаются валидными, и тогда срабатывает ветка с `401`.

### Ограничения контракта

- `SuccessEnvelope.data` в спецификации описан как `object | null`, поэтому тип ответа из спеки не
  выводится (`ApiResponseData` даёт `unknown`). Пока тип ответа указывается явно:
  `apiClient.post<ModelDlySpiskaUnitov[]>("/unit/list", params)`. Чтобы это исправить, нужен
  точный `data` в ответах на стороне бэкенда.
- Спецификация ожидает `values: ZnacheniePeremenoi[]` в запросах заполнения переменных и выполнения
  действий, а фронт отправляет `Record<string, string>`. Места помечены комментариями
  «ВНИМАНИЕ: расхождение с контрактом» в [`src/modules/unit/services/UnitiService.ts`](src/modules/unit/services/UnitiService.ts).
- У OpenCode **разный регистр полей в запросе и ответе**: ответы на вопросы отправляются в `answers`
  схемой `OpenCodeAnswer` (`questionId` / `optionId` / `text`), а приходят обратно в `turn.answers` и
  в `turn.result` с заглавной буквы (`QuestionId` / `OptionId` / `Text`, `Kind` / `Questions` /
  `Answer` / `ErrorKey` / `Success`). Это части `result` из контракта раннера, отданные как есть.
  Приведение к единому виду выполняется только при отображении, типы не переписываются:
  [`normalizovatOtvet()`](src/modules/opencode/model/ChatOpenCode.ts:1).

### Обновление типов после изменений бэкенда

1. Поднять бэкенд (или получить актуальный `doc.json`).
2. `yarn gen:api` — обновятся и `openapi/unitman.json`, и `src/api/generated/unitman.d.ts`.
3. `npx vue-tsc --noEmit` — компилятор покажет места, где фронт разошёлся с новым контрактом.
4. Закоммитить оба файла (`openapi/unitman.json` + `src/api/generated/unitman.d.ts`).

Так как сгенерированный файл и снимок лежат в репозитории, сборка в Docker и CI не требуют доступа к
бэкенду. Для CI можно добавить шаг `yarn gen:api --file openapi/unitman.json --check`, чтобы поймать
рассинхронизацию снимка и сгенерированных типов.

## E2E-тесты интерфейса

Сквозные UI-тесты живут в [`e2e/`](e2e) и разделены на два контура.

**Mock** — быстрый контур без инфраструктуры: `/api/**` заменён моками. Нужен для
негативных состояний, ошибок и внешних систем (AI, OpenCode, OAuth).

**Live** — реальный браузер против собранного фронта и настоящего API с PostgreSQL,
Temporal, RoadRunner и Mailpit. Здесь проверяются CORS, preflight, JWT, refresh-cookie,
CSRF-guard и настоящие данные.

- Тест-кейсы и матрица покрытия: [`docs/e2e-test-cases.md`](docs/e2e-test-cases.md)
- Mock-прогон: `yarn test:e2e`
- Live-прогон: `yarn test:e2e:live` (нужен поднятый e2e-стенд, см. ниже)
- Поднять стенд: `cd ../unitman && ./scripts/e2e/up.sh`
- Локальный Vite для live: `yarn dev --mode e2e --port 5174` и
  `E2E_BASE_URL=http://127.0.0.1:5174`
- Интерактивный UI-режим: `yarn test:e2e:ui`
- HTML-отчёт: `yarn test:e2e:report`
- Запуск в официальном образе Playwright (если на хосте нет системных библиотек Chromium):
  `yarn test:e2e:docker`

Конфигурация — [`playwright.config.cjs`](playwright.config.cjs), моки и фабрики данных —
[`e2e/support/`](e2e/support), сами сценарии — [`e2e/tests/`](e2e/tests).
