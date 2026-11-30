# AI-чат с инструментами из OpenAPI

Экран `/ai/chat` позволяет разговаривать с моделью, которая умеет **вызывать
реальные операции бэкенда Unitman**. Инструменты для LLM не пишутся руками:
они собираются из снимка OpenAPI [`openapi/unitman.json`](../openapi/unitman.json)
по расширениям `x-ai-*`. Любая бизнес-настройка — какие операции доступны,
каким ролям, что требует подтверждения и какие операции связаны — живёт
**только в спецификации**. В TypeScript и PHP нет захардкоженных списков
эндпоинтов.

План и обоснование решений — [`plans/ai-chat-openapi-tools.md`](../../plans/ai-chat-openapi-tools.md).
Сессии диалога — [`plans/ai-chat-sessions.md`](../../plans/ai-chat-sessions.md).

## 0. Сессии диалога

История AI-чата теперь хранится на бэкенде. Фронтенд — не источник истины:
он загружает историю при открытии сессии и отправляет только новый шаг.

### 0.1 Две разные сессии

- **Сессия чата** — запись в БД `ai_chat_session` + сообщения
  `ai_chat_message`. Принадлежит аккаунту, содержит провайдера, модель и
  историю.
- **Provider-сессия** — транспортный идентификатор для провайдера
  (`x-opencode-session` у `opencode`/`opencode-go`). История всегда передаётся
  сообщениями; provider-сессия лишь помогает маршрутизации и кешу.

TTL provider-сессии — **300 секунд**, после чего идентификатор ротируется.
История чата при этом сохраняется. TTL пользовательской сессии — **24 часа от
создания** (`AI_CHAT_SESSION_TTL`); по истечении сессия автоматически
архивируется, история остаётся доступной для чтения.

### 0.2 API

| Метод | Путь | Назначение |
|---|---|---|
| `GET` | `/api/ai/chat/sessions` | Список сессий: `includeArchived`, `search`, `limit`, `offset`; пустые сессии скрыты, у каждой ровно одно `preview` |
| `POST` | `/api/ai/chat/sessions` | Создать сессию (`credentialId?`, `model?`, `title?`) |
| `GET` | `/api/ai/chat/sessions/{id}` | Сессия и полная история сообщений |
| `POST` | `/api/ai/chat/sessions/{id}/archive` | Архивировать (идемпотентно) |
| `DELETE` | `/api/ai/chat/sessions/{id}` | Удалить вместе с историей; только архивную |
| `POST` | `/api/ai/chat/sessions/{id}/turns` | Один шаг: `message` **или** `toolResults` |

Ошибки: `401 account.not_authenticated`, `404 ai.chat.session_not_found`,
`409 ai.chat.session_archived` / `ai.chat.session_expired` /
`ai.chat.session_not_archived` / `ai.chat.credential_deleted`,
`422 ai.chat.invalid_payload` / `ai.chat.provider_not_supported` и другие.
Чужая сессия неотличима от несуществующей (404).

### 0.3 Provider policy

| Провайдер | Транспорт | Ключ | TTL |
|---|---|---|---|
| `opencode`, `opencode-go` | `header` | `x-opencode-session` | 300 |
| `openai`, `anthropic`, `google`, `openrouter`, `deepseek`, `mistral`, `groq`, `xai`, `together`, `ollama`, `custom` | `none` | — | 300 (у `google` 3600) |
| неизвестный провайдер | `unknown` | — | блокирует AI-чат |

Политика задаётся в `ProvayderOpenCode`, а применяется через
`SessionTransportApplier`; в `OpenCodeChatProxy` нет provider-specific
`if`-веток.

### 0.4 Frontend

AI-чат — **глобальный виджет**, а не страница. Он смонтирован в
[`App.vue`](../src/App.vue:1) и доступен на любом авторизованном экране:

- [`PlavayushchiyChat`](../src/modules/ai-chat/view/components/PlavayushchiyChat.vue:1)
  — плавающая кнопка в правом нижнем углу, окно 420×640 (на мобильном — на весь
  экран), `Esc`, управление фокусом и `Teleport to="body"`.
- [`PanelAiChata`](../src/modules/ai-chat/view/components/PanelAiChata.vue:1) —
  шапка, переключение «диалог / сессии», «Новый чат», архивация, инструменты,
  развернуть и закрыть.
- [`TeloChata`](../src/modules/ai-chat/view/components/TeloChata.vue:1) — лента,
  баннеры, подтверждение и композер.
- [`SpisokSessiyVPaneli`](../src/modules/ai-chat/view/components/SpisokSessiyVPaneli.vue:1)
  — список сессий с поиском, архивом и пагинацией внутри виджета.
- [`StorSessiyAiChata`](../src/modules/ai-chat/store/StorSessiyAiChata.ts:1) —
  список, пагинация, поиск, открытая сессия, archive/delete.
- [`StorPaneliAiChata`](../src/modules/ai-chat/store/StorPaneliAiChata.ts:1) —
  открыт ли виджет, режим, развёрнутость и последняя сессия.
- [`useEdiniyAiAgentChat`](../src/modules/ai-chat/composables/useEdiniyAiAgentChat.ts:1)
  — единственный на приложение экземпляр
  [`useAiAgentChat`](../src/modules/ai-chat/composables/useAiAgentChat.ts:1):
  серверные ходы `message`/`toolResults`, история через
  `loadSession`/`loadSessionById`.

Точки входа:

- плавающая кнопка `copilot` в правом нижнем углу;
- кнопка `copilot` в шапке приложения (рядом с темой и языком);
- горячая клавиша `g c`;
- legacy-маршруты `/ai/chat`, `/ai/chat/:id`, `/ai/chat/sessions` открывают
  виджет в нужном режиме и заменяют адрес на `/`.

Открытость виджета и id последней сессии сохраняются в `AppSettings`
(`aiChatOpen`, `aiChatSessionId`): после перезагрузки страницы открытый чат
восстанавливается на той же сессии. При выходе из аккаунта состояние
сбрасывается, чтобы диалог не перешёл другому пользователю.

Архивная, истёкшая сессия или сессия с удалёнными реквизитами — read-only:
композер и смена модели заблокированы.

Баннер «Реквизиты OpenCode не настроены» ведёт не просто в настройки аккаунта, а
сразу на нужный таб: `/account/settings?tab=opencode`. Так же поступают баннеры
списка unit-сессий и workspace в OpenCode.

## 1. Архитектура и поток данных

```mermaid
flowchart LR
    U[Пользователь] --> FAB[PlavayushchiyChat.vue]
    FAB --> PANEL[PanelAiChata.vue]
    PANEL --> UI[TeloChata.vue]
    UI --> AG[useEdiniyAiAgentChat]
    AG --> REG[OpenApiToolRegistry]
    SPEC[openapi/unitman.json] --> GEN[scripts/gen-ai-tools.mjs]
    GEN --> MAN[generated/openapi.tools.json]
    REG --> MAN
    AG --> EXE[ToolExecutor]
    EXE --> API[API Unitman с JWT]
    AG --> PROXY[AiChatService]
    PROXY --> CTRL[POST /api/ai/chat/sessions/{id}/turns]
    CTRL --> ACC[AccountApi: расшифровка ключа]
    CTRL --> OCP[OpenCodeChatProxy]
    OCP --> LLM[OpenCode: OpenAI-compatible API]
```

Поток одного хода:

1. [`OpenApiToolRegistry`](../src/modules/ai-chat/services/OpenApiToolRegistry.ts:1)
   импортирует манифест
   [`generated/openapi.tools.json`](../src/modules/ai-chat/generated/openapi.tools.json),
   который на этапе сборки подготовил
   [`scripts/gen-ai-tools.mjs`](../scripts/gen-ai-tools.mjs): `$ref` уже
   развёрнуты, а в манифесте оставлены только операции с `x-ai-enabled: true`.
   Реестр строит по нему метаданные инструментов; в браузере
   `@apidevtools/swagger-parser` **не вызывается**.
2. [`useEdiniyAiAgentChat`](../src/modules/ai-chat/composables/useEdiniyAiAgentChat.ts:1)
   ведёт ReAct-цикл единственным экземпляром
   [`useAiAgentChat`](../src/modules/ai-chat/composables/useAiAgentChat.ts:1). На
   каждом шаге модели отправляется `search_api_endpoints` плюс уже
   активированные инструменты сессии.
3. [`AiChatService`](../src/modules/ai-chat/services/AiChatService.ts:1)
   отправляет только новый шаг: `startTurn(sessionId, { message })`, затем
   `startTurn(sessionId, { toolResults })`. Полная история хранится на бэкенде
   и не передаётся клиентом.
4. Бэкенд [`SessiiAiChataController`](../../unitman/src/AiChat/Infra/Controller/SessiiAiChataController.php:1)
   проверяет владельца и расшифровывает ключ пользователя через
   [`AccountApi::poluchitRekvizityOpenCodeDlyaTekuschegoPolzovatelya()`](../../unitman/src/Account/Api/AccountApi.php:114)
   и ретранслирует запрос в [`OpenCodeChatProxy`](../../unitman/src/AiChat/Infra/Service/OpenCodeChatProxy.php:1).
5. Если модель вернула `tool_calls`, [`ToolExecutor`](../src/modules/ai-chat/services/ToolExecutor.ts:1)
   выполняет их через обычный `apiClient.requestRaw()` — с JWT пользователя и
   против настоящего API. Результаты отправляются следующим turn-запросом в
   `toolResults`, а бэкенд сохраняет их как сообщения `role: "tool"`.

Активация инструментов двухступенчатая: сначала модель вызывает
`search_api_endpoints`, реестр находит операции и активирует их вместе с
рекурсивными `x-ai-deps`, и только после этого определения инструментов
попадают в следующий запрос к модели.

## 2. Как открыть новый эндпоинт для AI

### Шаг 1. Разметить PHP-атрибут `OA\*`

Источник истины — атрибуты swagger-php. Расширения задаются картой `x:`; ключ
`ai-enabled` превращается в `x-ai-enabled`, `ai-roles` — в `x-ai-roles` и т.д.

```php
#[OA\Post(
    path: '/api/project/add',
    summary: 'Добавить проект',
    tags: ['Project'],
    x: [
        'ai-enabled' => true,
        'ai-roles' => [],
        'ai-confirm' => true,
        'ai-deps' => [
            'post_app_unitman_infra_repo_list',
            'post_app_unitman_infra_repo_typelist',
        ],
    ],
    // requestBody / responses ...
)]
#[Route('/add', methods: ['POST'])]
public function add(/* ... */): Response
{
    // ...
}
```

В сгенерированном JSON это выглядит так:

```json
{
  "operationId": "post_app_unitman_infra_project_add",
  "x-ai-enabled": true,
  "x-ai-roles": [],
  "x-ai-confirm": true,
  "x-ai-deps": [
    "post_app_unitman_infra_repo_list",
    "post_app_unitman_infra_repo_typelist"
  ]
}
```

Атрибуты обязательно должны стоять на операции, а не на всём контроллере.

### Шаг 2. Перегенерировать бэкенд-спецификацию

```bash
cd unitman
composer openapi-dump
```

Скрипт `openapi-dump` в [`composer.json`](../../unitman/composer.json:106)
выполняет `cache:clear --no-warmup` и
`nelmio:apidoc:dump --format=json > docs/openapi.json`, то есть обновляет
[`unitman/docs/openapi.json`](../../unitman/docs/openapi.json).

Проверить, что закоммиченный файл не отстал от атрибутов:

```bash
cd unitman
composer check-openapi
```

### Шаг 3. Скопировать снимок во фронтенд

Бэкенд и фронтенд — разные приложения, поэтому спецификация копируется в
[`unitman-front/openapi/unitman.json`](../openapi/unitman.json). Из корня
workspace:

```bash
cp unitman/docs/openapi.json unitman-front/openapi/unitman.json
```

Или из каталога `unitman-front`:

```bash
cd unitman-front
cp ../unitman/docs/openapi.json openapi/unitman.json
```

Снимок коммитится в репозиторий и **не редактируется вручную**. Именно из него
генерируется манифест AI-инструментов, из которого `OpenApiToolRegistry` читает
`x-ai-*` во время выполнения.

### Шаг 4. Сгенерировать манифест AI-инструментов

```bash
cd unitman-front
yarn gen:ai-tools
yarn gen:ai-tools:check
```

`yarn gen:ai-tools` запускает
[`scripts/gen-ai-tools.mjs`](../scripts/gen-ai-tools.mjs) и перезаписывает
[`src/modules/ai-chat/generated/openapi.tools.json`](../src/modules/ai-chat/generated/openapi.tools.json).
Скрипт:

* читает снимок [`openapi/unitman.json`](../openapi/unitman.json);
* разворачивает `$ref` через `@apidevtools/swagger-parser` **в Node**, с
  отключёнными `file`/`http`-резолверами (`dereference: {circular: 'ignore'}`);
* оставляет только операции с `x-ai-enabled: true` вместе с `x-ai-*`,
  `parameters`, `requestBody`, `operationId`, `summary`, `description` и
  `tags`, сохраняя шаблонные `parameters` уровня пути;
* пишет результат в формате `{openapi, paths}` детерминированно (2 пробела,
  стабильный порядок ключей, перевод строки в конце), чтобы `--check` не
  «мигал».

Манифест — это **build-time замена** вызова `SwaggerParser.dereference()` в
браузере. Раньше реестр разворачивал снимок во время выполнения, а
`@apidevtools/swagger-parser` и его `json-schema-ref-parser` обращаются к
Node-глобали `Buffer`; в браузере это давало ошибку
«Не удалось выполнить запрос к AI-чату. Buffer is not defined» ещё до запроса к
`/api/ai/chat`. Теперь парсер остаётся только в devDependency и в
Node-скрипте, а клиент импортирует обычный JSON.

`yarn gen:ai-tools:check` ничего не пишет: он генерирует строку в памяти и
сравнивает её с файлом, завершаясь с кодом 1 и сообщением
«[gen-ai-tools] src/modules/ai-chat/generated/openapi.tools.json устарел. Выполните `yarn gen:ai-tools` и закоммитьте обновлённый манифест.». Эта проверка
входит в `yarn build` и выполняется **до** `vue-tsc`, поэтому устаревший
манифест ломает сборку. Сгенерированный файл коммитится вместе со снимком и
**не** добавлен в `.gitignore`.

### Шаг 5. Перегенерировать типы и проверить

```bash
cd unitman-front
yarn gen:api --offline
yarn gen:api:check
yarn build
```

`yarn gen:api` обновляет [`src/api/generated/unitman.d.ts`](../src/api/generated/unitman.d.ts);
`--offline` заставляет генератор взять локальный снимок без сети.
`yarn gen:api:check` сравнивает **сгенерированные типы со снимком** и падает с
кодом возврата 1, если `.d.ts` устарел. Он не проверяет расхождение снимка с
живым бэкендом — за это отвечает `composer check-openapi` на бэкенде.

Порядок при обновлении снимка важен: сначала `yarn gen:ai-tools` (манифест
инструментов), затем `yarn gen:api` (типы API), затем `yarn build`.

## 3. Расширения `x-ai-*`

| Поле | Тип | Семантика |
|---|---|---|
| `x-ai-enabled` | boolean | В реестр попадают только операции со значением ровно `true`. Отсутствие поля или любое другое значение означает «не инструмент». |
| `x-ai-roles` | string[] | Семантика **any-of**: достаточно совпадения хотя бы одной роли. Пустой массив (или отсутствие поля) — доступно любому авторизованному пользователю. Регистр и пробелы нормализуются. |
| `x-ai-confirm` | boolean | При `true` цикл приостанавливается и ждёт подтверждения пользователя **до** HTTP-вызова. Исполнитель сам подтверждение не показывает и без флага `confirmed` возвращает `confirmation_required`. |
| `x-ai-deps` | string[] | Канонические `operationId` операций, которые нужно активировать вместе с этой. Активация рекурсивная, защищена от циклов и тоже фильтруется по ролям. Отсутствующая, выключенная или запрещённая зависимость пропускается с `console.warn`. |
| `x-ai-name` | string (необязательно) | Явное имя инструмента для LLM. Должно соответствовать `^[A-Za-z0-9_-]{1,64}$`. Если поля нет или оно невалидно, имя выводится из `operationId`. |

Правила именования инструмента:

1. Если `x-ai-name` — строка, прошедшая `^[A-Za-z0-9_-]{1,64}$`, используется
   она.
2. Иначе `operationId` нормализуется: всё вне `[A-Za-z0-9_]` заменяется на
   `_`, повторы `_` схлопываются, ведущие и хвостовые `_` удаляются.
3. Если результат длиннее 55 символов, он обрезается и дополняется `_` и
   стабильным 8-символьным FNV-1a-хешем от исходного `operationId`.
4. Если после нормализации строка пустая, операция пропускается с
   предупреждением в консоли.

Для текущих шести операций `operationId` уже состоят из допустимых символов и
короче лимита, поэтому имя инструмента совпадает с `operationId`.

### Политика разметки и текущий набор операций

Разметка `x-ai-*` больше не пишется по одной операции вручную. После
`nelmio:apidoc:dump` запускается
[`scripts/apply-ai-tools-policy.php`](../../unitman/scripts/apply-ai-tools-policy.php:1),
который применяет единую декларативную политику ко всему снимку. Скрипт
входит в composer-скрипт `openapi-dump`, поэтому `composer openapi-dump`
всегда даёт согласованный результат. Проверка — `php
scripts/apply-ai-tools-policy.php --check`.

Политика работает по принципу fail-closed:

* **Исключаются полностью:** внутренние и раннерные операции
  (`/api/internal/**`, `/api/runner/**` кроме `/api/runner/list`), публичный
  auth (`/api/login`, OAuth, refresh/logout, регистрация по email,
  `myStatus`), управление AI-чатом (`/api/ai/**`), административные настройки
  почты, личные токены и все OpenCode-реквизиты. Причина — секреты в теле или
  ответе либо служебная авторизация раннера.
* **Включаются как инструменты** все остальные бизнес-операции: проекты,
  репозитории, юниты, медиатека, уведомления, OpenCode-сессии/workspace,
  навыки, типы томов и администрирование аккаунтов.
* **`x-ai-roles: ["ROLE_ADMIN"]`** получают админские операции (управление
  аккаунтами, репозиториями и проектами, списки пользователей, webhook'и,
  статистика, отметка юнита сломанным, список раннеров).
* **`x-ai-confirm: true`** автоматически ставится мутациям: `PUT`/`PATCH`/
  `DELETE` и `POST` с глаголом изменения в `operationId` (`add`, `sozdat`,
  `update`, `izmenit`, `delete`, `udalit`, `block`, `obnovit`, `zapustit` и
  т.п.). Read-only `POST`-запросы (`list`, `spisok`, `poluchit`, `read`,
  `sostoyanie`, `byId`) подтверждения не требуют.
* **`x-ai-deps`** сохраняет явные связки, например создание проекта
  подтягивает `post_app_unitman_infra_repo_list` и
  `post_app_unitman_infra_repo_typelist`, чтобы модель знала реальные `id`.
* Любая операция, в параметрах или теле которой встречается имя свойства из
  запрещённого набора (`password`, `token`, `secret`, `apiKey`,
  `credential(s)`, `authorization` и т.п.), исключается автоматически — это
  защищает `check-no-credentials-in-contracts.php`.

Актуальный размер манифеста задаёт скрипт: при последней разметке —
**169 инструментов, 51 операция исключена**. Число не хардкодится в
документации; источник истины — `docs/openapi.json` и
`generated/openapi.tools.json`.

`x-ai-roles` — это видимость, а не граница безопасности. Окончательное решение
принимает сервер: админские use case бросают
`Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException`, поэтому
не-админ получает **403** с переводимым ключом `security.access_denied`, а не
**500**, как было для `\Exception`/`\RuntimeException`.

### Не-админ вызвал админский инструмент

Поведение по слоям:

1. **Штатный AI-путь.** [`OpenApiToolRegistry`](../src/modules/ai-chat/services/OpenApiToolRegistry.ts:1)
   не показывает админские операции в `search_api_endpoints` и `getTools()`.
2. **Модель всё же прислала имя админского инструмента** (роль сменилась в
   середине сессии). `ToolExecutor` отличает «инструмента нет» от «инструмент
   запрещён»: [`resolveToolIgnoringRoles()`](../src/modules/ai-chat/services/OpenApiToolRegistry.ts:1)
   находит метаданные, исполнитель возвращает `errorKind: 'forbidden'` и
   просит модель не повторять запрос.
3. **Прямой HTTP-вызов с JWT обычного пользователя.** Сервер отвечает `403
   security.access_denied`; `ToolExecutor` маппит `401/403` в
   `errorKind: 'forbidden'` и добавляет в tool-сообщение запрет на повтор.
4. **UI.** [`StrokaInstrumenta`](../src/modules/ai-chat/view/components/StrokaInstrumenta.vue:1)
   для статуса `401/403` показывает локализованное «Недостаточно прав для
   этого действия» вместо технического текста.

### Как строится JSON Schema инструмента

Для каждой операции реестр автоматически собирает аргументы:

* Объединяются `parameters` уровня пути и уровня операции (по паре
  `in:name`, побеждает операция).
* Поддерживаются только `path` и `query`; прочие расположения игнорируются.
* `application/json` (или первый доступный media type) тела разворачивается в
  отдельные аргументы по свойствам объекта; `required` берётся из схемы тела.
* Не-объектное тело (массив, строка, число) представляется одним аргументом с
  именем `body` (при коллизии — `body_body` и далее); для него в маппинге
  `sourceName` пустой, и исполнитель передаёт значение как всё тело целиком.
* Коллизии имён разрешаются суффиксами: обычные аргументы получают `_2`,
  `_3`, body-аргументы — `_body`, `_body2`.
* Схемы санитизируются: остаются только `type`, `description`, `enum`,
  `properties`, `items`, `required`; `nullable`, `example`, `x-*`, `$ref`
  и прочие расширения отбрасываются. Глубина ограничена 4, циклы
  отслеживаются через `WeakSet`.
* `oneOf`/`anyOf` сворачиваются в первый **непустой** санитизированный
  вариант, `allOf` объединяется. `type: ["string", "null"]` сводится к
  `string`.
* Описание инструмента — это `summary`, затем `description` (если отличается),
  затем `Tags: ...` и строка `HTTP <METHOD> <path>`.

`search_api_endpoints` — единственный инструмент, который доступен модели
всегда. Он описан константой `META_SEARCH_TOOL` в реестре и имеет один
аргумент `query`. Запрос разбивается на значимые токены
[`tokenizeSearchQuery()`](../src/modules/ai-chat/services/OpenApiToolRegistry.ts:224):
email, URL, UUID и чистые числа отбрасываются, служебные слова игнорируются,
а частые словоформы расширяются словарём («зарегистрировать» → «регистрация»,
«пользователей» → «пользователя»). Каждый токен ищется отдельно по `summary`
(вес 0.5), `tags` (0.3) и `description` (0.2) с `threshold: 0.4`,
`ignoreLocation: true`, `minMatchCharLength: 2`; операции ранжируются по числу
совпавших токенов и лучшему score, по умолчанию возвращается топ-5. Это
позволяет находить операции по естественной фразе («добавь пользователей
asd@asd.ru и test@test.ru» → `project/addUser`), а не только по короткому
термину. Найденные операции и все их зависимости активируются.

До активации модель **не видит** инструмент: `getTools()` возвращает только
`search_api_endpoints` и операции текущей сессии.

## 4. Поведение во время выполнения

### ReAct-цикл и лимит шагов

[`useAiAgentChat`](../src/modules/ai-chat/composables/useAiAgentChat.ts:1)
выполняет до **10** вызовов модели на один ход пользователя
(`export const MAX_STEPS = 10`). Лимит проверяется **до** очередного запроса,
поэтому 11-й вызов не уходит ни при каких условиях. При достижении лимита в
ленту добавляется служебное уведомление `step_limit_reached`. То же значение
продублировано в бэкенд-DTO
[`AiChatRequest::MAX_STEPS`](../../unitman/src/AiChat/Infra/Command/AiChatRequest.php:42)
как единая точка правды, но из тела запроса оно не принимается.

На каждом шаге:

1. `AiChatService.chat()` получает `messages`, `tools = getTools()`, а также
   необязательные `model` и `credentialId`.
2. Ответ модели добавляется в `llmMessages`; текст — в ленту UI.
3. `tool_calls` выполняются строго последовательно.
4. Для инструмента с `x-ai-confirm` цикл ждёт Promise, который разрешают
   `confirmToolCall()` или `cancelToolCall()`; HTTP-вызова в это время ещё нет.
5. Результат каждого вызова добавляется как `role: "tool"` с тем же
   `tool_call_id`, после чего цикл повторяется.

### Служебный поиск не попадает в ленту

`search_api_endpoints` — внутренний шаг: модель без него не найдёт инструменты,
но пользователю строка `search_api_endpoints` с результатом
`{"ok":true,"results":[]}` ничего не даёт. Поэтому записи этого мета-инструмента
не добавляются в `messages` (ленту UI) — ни во время живого цикла, ни при
загрузке сохранённой сессии. Сами сообщения `role: "tool"` остаются в
`llmMessages` и серверной истории, иначе следующий запрос к модели нарушил бы
протокол OpenAI.

### Дедупликация и лимит поиска

Чтобы модель не тратила весь ход на повторение одного и того же поиска, цикл
запоминает нормализованные запросы текущего хода и считает реальные вызовы
`search_api_endpoints` (`MAX_SEARCH_CALLS = 3`). Повторный или сверхлимитный
вызов не обращается к реестру: модель получает tool-результат с
`repeated: true` и подсказкой использовать уже активированные инструменты.
Пустой результат поиска также сопровождается `hint`: это означает, что
возможность не размечена `x-ai-enabled`, а не что API недоступен.

### Обрезка результатов

[`ToolExecutor`](../src/modules/ai-chat/services/ToolExecutor.ts:1) ограничивает
то, что увидит модель:

| Константа | Значение | Назначение |
|---|---|---|
| `MAX_TOOL_RESULT_CHARS` | `20_000` символов (~20 КБ) | Верхняя граница содержимого одного tool-сообщения. |
| `MAX_TOOL_RESULT_ARRAY_ITEMS` | `50` | Массивы длиннее сворачиваются в конверт `{truncated, notice, totalItems, items}`. |
| `MAX_FOLD_DEPTH` | `6` | Глубина рекурсивного сворачивания вложенных массивов. |
| `TRUNCATION_ENVELOPE_RESERVE` | `512` | Запас под служебный конверт при обрезке по размеру. |

Если сериализованный JSON всё равно длиннее лимита, вместо структуры
возвращается валидный JSON-конверт с `notice`, `originalLength` и `preview`.
Модель понимает, что данные неполные, и может сузить запрос. В UI результат
обрезается отдельно до `MAX_UI_TOOL_RESULT_CHARS = 600`.

### Маппинг аргументов

* `path`-аргументы подставляются во все вхождения `{sourceName}` с
  `encodeURIComponent`; массивы склеиваются через запятую, объекты
  сериализуются в JSON. Оставшиеся неразвёрнутые плейсхолдеры удаляются.
* `query`-аргументы собираются в `URLSearchParams`; массивы разворачиваются в
  повторяющиеся ключи.
* `body`-аргументы собираются в объект по исходным именам (`sourceName`), а не
  по именам аргументов, которые видит LLM. Если у операции единственный
  аргумент с пустым `sourceName`, значение передаётся как всё тело.
* Для `GET` тело не отправляется.
* Ведущий `/api` из пути снимка снимается, потому что `VITE_API_HOST` уже
  содержит `/api`; иначе получился бы `/api/api/...`.

### Контракт `POST /api/ai/chat`

Запрос:

```json
{
  "messages": [
    {"role": "user", "content": "Создай проект..."}
  ],
  "tools": [
    {"type": "function", "function": {"name": "search_api_endpoints", "parameters": {}}}
  ],
  "model": "gpt-4o-mini",
  "credentialId": "optional-id",
  "sessionId": "0f8fad5b-d9cb-469f-a165-70867728950e"
}
```

Ограничения [`AiChatRequest`](../../unitman/src/AiChat/Infra/Command/AiChatRequest.php:16):

| Поле | Правило |
|---|---|
| `messages` | Обязательный непустой список, не более `MAX_MESSAGES = 100`. |
| `messages[].role` | Одно из `system`, `user`, `assistant`, `tool`. |
| `messages[].content` | `string` или `null`, не длиннее `MAX_MESSAGE_LENGTH = 100_000` символов. |
| `tools` | Необязательный список, не более `MAX_TOOLS = 64`. |
| `tools[].type` | Непустая строка; для `type = "function"` имя обязано соответствовать `^[A-Za-z0-9_-]{1,64}$`. |
| `model` | Необязательная строка до `MAX_MODEL_LENGTH = 128`. |
| `credentialId` | Необязательная строка до `MAX_CREDENTIAL_ID_LENGTH = 128`. |
| `sessionId` | Необязательная строка, соответствующая `^[A-Za-z0-9._:-]{1,128}$`; пересылается как `x-opencode-session` только для `opencode-go`. |

Пустые строки `model`/`credentialId` нормализуются в `null`. Число шагов
цикла в запросе не передаётся.

Ответ при успехе — JSON OpenAI-совместимого API (`choices`, `usage` и т.д.) со
статусом upstream. Если upstream вернул прикладную ошибку, её статус и тело
ретранслируются как есть. Ошибки самого прокси:

| Ситуация | Статус | Устойчивый ключ (`code`) |
|---|---|---|
| Нет аутентифицированного пользователя | `401` | `account.not_authenticated` |
| Некорректное тело или превышение лимитов | `422` | `ai.chat.invalid_payload` |
| У пользователя нет реквизитов OpenCode | `422` | `ai.chat.credential_required` |
| Запрошенная модель недоступна в реквизитах | `422` | `account.opencode_credential.model_not_available` |
| Не настроен ни URL реквизитов, ни `OPENCODE_API_URL` | `422` | `ai.chat.upstream_not_configured` |
| Транспортная ошибка до upstream | `502` | `ai.chat.upstream_unavailable` |
| Upstream вернул не-JSON или тело больше 10 МиБ | `502` | `ai.chat.upstream_invalid_response` |

Приоритет базового URL: `url` выбранных реквизитов, если он непустой; иначе
`OPENCODE_API_URL` из окружения. Таймаут задаётся `AI_CHAT_TIMEOUT` (в
`.env.dist` — `60` секунд) и связывается в
[`di.php`](../../unitman/src/AiChat/di.php:9) как `%env(float:AI_CHAT_TIMEOUT)%`.

### Ошибки upstream и `errorDetails`

[`OpenCodeChatProxy`](../../unitman/src/AiChat/Infra/Service/OpenCodeChatProxy.php:67)
ретранслирует статус и тело прикладной ошибки провайдера без изменений: если
upstream ответил `400`, клиент получит `400`, а не переупакованный статус.
Контроллер сам возвращает только `401`, `422` и `502` (см. таблицу выше).

Чтобы пользователь видел причину, [`AiChatService`](../src/modules/ai-chat/services/AiChatService.ts:198)
извлекает текст провайдера через
[`normalizovatOshibkuChat()`](../src/modules/ai-chat/services/AiChatErrorNormalizer.ts:120)
в [`AiChatResult.errorDetails`](../src/modules/ai-chat/model/types.ts:223).
Приоритет полей: `error.message` → `message` → `data.message` →
`data.error.message`; пустые строки и не-строковые значения игнорируются. В
[`SoobshenieChata.vue`](../src/modules/ai-chat/view/components/SoobshenieChata.vue:1)
этот `details` рендерится как обычный текст рядом с локализованным ключом
ошибки и `HTTP {status}`. Для нераспознанных `4xx/5xx` используется ключ
`ai.chat.upstream_error` («Провайдер AI вернул ошибку. Текст ошибки приведён
ниже.» / «The AI provider returned an error. See the provider message below.»).

Для разбора инцидента прокси пишет `warning` `AI chat upstream request failed.`
с полями `status`, `provider`, `error.message` и `error.code`. API-ключи,
заголовки, тела запросов и ответов и содержимое сообщений в лог **не
попадают** — это осознанное требование stateless-воркеров RoadRunner.

### Провайдер и заголовки авторизации

`provider` реквизитов передаётся в
[`OpenCodeChatProxy::otpravit()`](../../unitman/src/AiChat/Infra/Service/OpenCodeChatProxy.php:67)
и определяет заголовок авторизации:

| `provider` | Авторизация |
|---|---|
| `anthropic` | `x-api-key: <key>` и `anthropic-version: 2023-06-01`, без `Authorization` |
| `ollama`, `custom` | без заголовка авторизации |
| остальные (`openai`, `opencode` и т.д.) | `Authorization: Bearer <key>` |

URL всегда собирается как `rtrim($baseUrl, '/') . '/chat/completions'`. Для
`opencode` в
[`ProvayderOpenCode::baseUrl()`](../../unitman/src/Account/Business/Model/OpenCode/ProvayderOpenCode.php:71)
задан `https://opencode.ai/zen/v1`, поэтому запрос уходит на
`https://opencode.ai/zen/v1/chat/completions`. Прежний адрес
`https://api.opencode.ai[/v1]` не является API OpenCode и отвечает
plain-text `404`, из-за чего прокси возвращал `502 ai.chat.upstream_invalid_response`.

### Сессия `opencode-go` и `x-opencode-session`

`opencode-go` — session-scoped шлюз (`https://opencode.ai/inference/go/openai/v1`):
для `chat/completions` ему нужен идентификатор сессии, иначе он отвечает
`400 Request is missing x-opencode-session and cannot be routed efficiently`.

Теперь `opencode-go` поддержан на уровне диалога:

* [`useAiAgentChat`](../src/modules/ai-chat/composables/useAiAgentChat.ts:1)
  заводит один `sessionId` на диалог через `crypto.randomUUID()` (fallback —
  `ai-<timestamp>-<random>`) и включает его в **каждое** обращение к
  [`AiChatService.chat()`](../src/modules/ai-chat/services/AiChatService.ts:140).
  `reset()` генерирует новый id, поэтому следующий диалог получает новую
  сессию.
* [`AiChatService`](../src/modules/ai-chat/services/AiChatService.ts:140)
  отправляет `sessionId` в JSON-теле запроса `POST /api/ai/chat`; собственный
  HTTP-заголовок фронтенд не добавляет.
* Бэкенд [`OpenCodeChatProxy`](../../unitman/src/AiChat/Infra/Service/OpenCodeChatProxy.php:67)
  пересылает значение как `x-opencode-session` **только** для
  `provider === 'opencode-go'`; остальные провайдеры этот заголовок не получают.

Допустимый формат `sessionId`: `^[A-Za-z0-9._:-]{1,128}$` (защита от header
injection), не длиннее 128 символов. Невалидное значение даёт
`422 ai.chat.invalid_payload`.

Если `opencode-go` всё равно требует официальную сессию OpenCode и отвечает
`MissingSessionID`, это не ошибка ключа и не ошибка модели — для AI-чата
выберите обычные OpenAI-совместимые реквизиты (`openai`, `openrouter`,
`deepseek`, `groq`, `xai`, `together`, `google`, `anthropic`, `ollama` или
`custom`-URL).

Выбранная модель **обязана поддерживать `tools`/function calling**: иначе
провайдер отклонит запрос (часто `400`) или проигнорирует инструменты.

### Stateless-требование RoadRunner

Воркеры RoadRunner долго живут и переиспользуются между запросами разных
пользователей, поэтому:

* у контроллера, DTO и прокси нет изменяемых свойств с per-request данными;
* ключ, заголовки `Authorization`, сообщения, инструменты, модель и базовый URL
  существуют только как локальные переменные и параметры;
* текущий пользователь приходит через `#[CurrentUser]`, а ключ расшифровывается
  в `AccountApi` на время запроса;
* заголовки и содержимое сообщений не логируются.

Это покрыто тестом
[`test_dva_zaprosa_s_raznimi_rekvizitami_ne_teku_drug_v_druga()`](../../unitman/src/AiChat/Tests/Infra/Controller/AiChatControllerTest.php:206):
два последовательных запроса с разными пользователями, реквизитами и моделями
не должны обменяться ключами, URL, заголовками или телами.

## 5. Ограничения

* Достижимы только операции с `x-ai-enabled: true`; остальные не существуют
  для модели.
* Инструмент становится виден модели только после активации через
  `search_api_endpoints` (или через `x-ai-deps` уже активированной операции).
* Вызовы `search_api_endpoints` не отображаются в ленте чата и ограничены
  тремя реальными запросами на ход; повторы получают подсказку без обращения
  к реестру.
* Не более 10 шагов модели на один ход пользователя.
* Содержимое одного результата инструмента ограничено ~20 КБ; длинные массивы
  сворачиваются.
* Не-объектное тело запроса описывается одним аргументом `body`, а не набором
  полей.
* Стриминга нет: прокси получает ответ целиком и ретранслирует его.
* Модель не видит инструменты, которые ещё не активированы, и не может
  угадать их имена.
* Глубокие и рекурсивные схемы упрощаются санитизацией: глубина ограничена,
  циклы отбрасываются, неподдерживаемые ключи удаляются.
* `oneOf`/`anyOf` сводятся к первому непустому варианту, поэтому модель видит
  только одну ветку.
* Отказ пользователя или остановка хода передаются модели как результат с
  `ok: false`, `cancelled: true`; модель не должна повторять действие
  автоматически.

## 6. Безопасность

* **JWT пользователя прикладывается к каждому вызову инструмента.**
  `ToolExecutor` использует `apiClient.requestRaw()`, который подставляет
  `Authorization: Bearer <token>` и обновляет токен так же, как остальное
  приложение. Модель может сделать только то, что разрешено пользователю;
  серверная авторизация остаётся единственным источником истины.
* **`x-ai-roles` — это фильтр видимости, а не граница безопасности.** Он
  убирает инструмент из контекста LLM и индекс поиска, но не заменяет проверки
  прав на бэкенде. Любой пользователь, обошедший UI, всё равно упрётся в
  серверные политики.
* **`x-ai-confirm` защищает разрушающие операции.** Подтверждение проверяется в
  цикле до HTTP-вызова и повторно в исполнителе: без `confirmed: true`
  инструмент вернёт `confirmation_required`. Хук подтверждения нельзя
  обходить или выполнять вызов «в обход карточки».
* **Ключ OpenCode не покидает бэкенд.** Он расшифровывается только в
  `AccountApi` на время запроса, не отдаётся браузеру и не хранится в свойствах
  сервисов; в прокси он живёт локальной переменной.
* **Вывод модели и результаты инструментов рендерятся как обычный текст.**
  `SoobshenieChata.vue` и `StrokaInstrumenta.vue` используют интерполяцию
  `{{ }}` и принципиально не применяют `v-html`, поэтому HTML/скрипты из
  ответа провайдера или API не исполняются.
* **Ревьюируйте каждый новый включённый эндпоинт.** Особенно мутирующие:
  для них следует требовать `x-ai-confirm: true` и убедиться, что серверные
  права ограничивают действие.

## 7. Диагностика

### Разбор `HTTP 400`

`400` — это ответ провайдера, ретранслированный прокси, а не ошибка
контроллера Unitman (тот возвращает только `401`, `422` и `502`). Обычно он
означает:

* некорректную форму запроса (неподдерживаемое поле, лишний параметр);
* несуществующую у провайдера или недоступную ключу модель, неподдерживаемые
  параметры;
* модель **без поддержки `tools`/function calling** — самая частая причина,
  когда в запросе есть `tools`;
* неподходящий способ авторизации для выбранного `provider`;
* отсутствие `/v1` в базовом URL `opencode`;
* session-scoped шлюз `opencode-go` (`MissingSessionID`).

Где смотреть:

1. **UI.** Баннер ошибки показывает локализованный ключ, `HTTP {status}` и
   дословный текст провайдера (`details`, см. `errorDetails`). Если `details`
   пуст, провайдер не вернул текстового `message`.
2. **Логи бэкенда.** Ищите `warning` `AI chat upstream request failed.` с
   полями `status`, `provider`, `error.message`, `error.code`. Заголовков,
   ключей и тел там нет намеренно.

| Симптом | Что проверить |
|---|---|
| Эндпоинт помечен, но инструмента нет | `x-ai-enabled` должно быть ровно `true`; операция должна иметь непустой `operationId`; проверьте роли в `x-ai-roles` и роли из JWT; перегенерируйте `docs/openapi.json`, скопируйте снимок, выполните `yarn gen:ai-tools` и `yarn gen:api --offline`. |
| Просьба «добавь пользователя», но поиск пуст | Операция регистрации не размечена `x-ai-enabled`; проверьте `post_app_account_infra_account_register` в `openapi/unitman.json` и манифесте. Это не означает, что API недоступен. |
| Инструмент есть в поиске, но модель его не вызывает | Убедитесь, что модель сначала вызвала `search_api_endpoints`; до активации инструмент не отправляется в запросе. Также проверьте, не истёк ли лимит шагов. |
| `422 ai.chat.credential_required` | У пользователя нет реквизитов OpenCode: создайте их в настройках аккаунта или передайте корректный `credentialId`. |
| `422 account.opencode_credential.model_not_available` | Выбранная модель отсутствует в `models` реквизитов; выберите модель из списка или измените реквизиты. |
| `422 ai.chat.upstream_not_configured` | Пусты и `url` реквизитов, и `OPENCODE_API_URL`; задайте хотя бы одно значение. |
| `502 ai.chat.upstream_unavailable` | Проверьте `OPENCODE_API_URL` / URL реквизитов, доступность провайдера и `AI_CHAT_TIMEOUT`. |
| `502 ai.chat.upstream_invalid_response` | Upstream вернул не-JSON или тело больше 10 МиБ; проверьте URL (нужен базовый URL OpenAI-совместимого API, без `/chat/completions`) и ответ провайдера. В логе теперь есть `warning` `AI chat upstream returned a non-JSON response.` с полями `status`, `provider`, `content.type`, `endpoint`, `reason` и усечённым `body.prefix` для HTTP-ошибок. |
| В UI показан `HTTP 400` с текстом провайдера | `400` пришёл от провайдера и ретранслирован как есть; подробности — в `details` ошибки и в `warning` `AI chat upstream request failed.` (`status`, `provider`, `error.message`, `error.code`). См. «Разбор `HTTP 400`» выше. |
| Upstream вернул `400` с `MissingSessionID` (или другой ошибкой сессии) | Реквизиты указывают на session-scoped шлюз — `opencode-go` (`https://opencode.ai/inference/go/openai/v1`). Фронтенд уже передаёт per-dialog `sessionId`, а прокси отправляет его как `x-opencode-session`; если шлюз всё равно требует официальную сессию OpenCode, это не ошибка ключа/модели — выберите обычные OpenAI-совместимые реквизиты (`openai`, `openrouter`, `deepseek`, `groq`, `xai`, `together`, `google`, `anthropic`, `ollama` или `custom`-URL) либо задайте `OPENCODE_API_URL`. Помните: `url` реквизитов имеет приоритет над `OPENCODE_API_URL`. |
| Провайдер ждёт `x-api-key` или не требует авторизации | Прокси выбирает заголовок по `provider`: `anthropic` → `x-api-key` + `anthropic-version: 2023-06-01` (без `Authorization`); `ollama`/`custom` → без авторизации; остальные → `Authorization: Bearer`. Если провайдер не принимает такой способ, используйте `custom` с URL, понимающим Bearer, или смените провайдера. Не добавляйте произвольный проброс заголовков без ревью дизайна и никогда не логируйте заголовки и ключи. |
| В UI показан `MissingSessionID` | Это дословная ретрансляция ответа upstream: статус и тело прикладной ошибки передаются как есть по дизайну. Текст `MissingSessionID` — сообщение upstream/провайдера, а не баг фронтенда или прокси. |
| `Buffer is not defined` при отправке сообщения | В клиентский бандл попал runtime-вызов `SwaggerParser.dereference()`. Реестр должен импортировать `generated/openapi.tools.json`, а `@apidevtools/swagger-parser` — оставаться только в `scripts/gen-ai-tools.mjs`. Удалите импорт парсера из `src/`, выполните `yarn gen:ai-tools` и проверьте `grep -rn "swagger-parser" dist`. |
| `yarn gen:ai-tools:check` падает | Манифест `src/modules/ai-chat/generated/openapi.tools.json` устарел относительно `openapi/unitman.json`: выполните `yarn gen:ai-tools` и закоммитьте файл. |
| `yarn gen:api:check` падает | Снимок и сгенерированные типы разошлись: выполните `yarn gen:api --offline` и закоммитьте `src/api/generated/unitman.d.ts` вместе с `openapi/unitman.json`. |
| `composer check-openapi` падает | `docs/openapi.json` устарел: выполните `composer openapi-dump` и закоммитьте результат. |
| Имя инструмента отклонено или операция пропущена | `operationId`/`x-ai-name` должен соответствовать `^[A-Za-z0-9_-]{1,64}$`; при невалидном `x-ai-name` имя выводится из `operationId`, а полностью пустое имя приводит к пропуску операции с предупреждением в консоли. |

## 8. Проверки перед коммитом

```bash
# бэкенд
cd unitman
composer openapi-dump
composer check-openapi
composer check-phpunit

# снимок во фронтенд
cd ..
cp unitman/docs/openapi.json unitman-front/openapi/unitman.json

# фронтенд
cd unitman-front
yarn gen:ai-tools
yarn gen:ai-tools:check
yarn gen:api --offline
yarn gen:api:check
yarn check:i18n
yarn build
```
