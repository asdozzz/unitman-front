import { Centrifuge } from 'centrifuge';
import apiClient from '@/bootstrap/apiClient';
import {
    logProgressa,
    logProgressaOshibka,
    logProgressaPreduprezhdenie,
} from '@/modules/unit/model/websocket/LogProgressaZadachi';
import { centrifugeHost } from '@/utils/runtimeEnv';

/**
 * Получить connection-токен Centrifugo для текущей сессии.
 *
 * Centrifugo запущен с `allow_anonymous_connect_without_token: false`, поэтому
 * без токена соединение отклоняется (`3501 bad request`). Бэкенд выдаёт
 * короткоживущий HS256-JWT, привязанный к id аккаунта. Клиент `centrifuge`
 * вызывает эту функцию при каждом подключении и при истечении токена.
 */
async function poluchitTokenPodklyucheniya(): Promise<string> {
    const url: string = '/account/centrifugoToken';
    const otvet = await apiClient.post<{ token: string }>(url);

    if (otvet.status === 'success' && otvet.data && typeof otvet.data.token === 'string') {
        return otvet.data.token;
    }

    const prichina = otvet.status === 'error'
        ? otvet.message
        : otvet.status === 'fail'
            ? otvet.data.message
            : 'пустой ответ';

    throw new Error(`Centrifugo: не удалось получить токен (${prichina})`);
}

/**
 * Единственный экземпляр клиента Centrifugo на всё приложение.
 *
 * Клиент хранит реестр подписок и транспортное соединение, поэтому создавать
 * его повторно на каждый вызов нельзя: иначе на один канал появлялось бы
 * несколько подписок, а `connect()`/`disconnect()` конкурировали бы между
 * собой. Соединение устанавливается лениво — при первом обращении.
 */
let instance: Centrifuge | null = null;

/** Подписаться на транспортные события клиента: без них «нет событий» неотличимо от «нет связи». */
function podklyuchitLogirovanie(klient: Centrifuge): void {
    klient.on('connecting', (ctx) => {
        logProgressa('Centrifugo: подключение', {kod: ctx.code, prichina: ctx.reason});
    });

    klient.on('connected', (ctx) => {
        logProgressa('Centrifugo: соединение установлено', {
            klient: ctx.client,
            transport: ctx.transport,
        });
    });

    klient.on('disconnected', (ctx) => {
        logProgressaPreduprezhdenie('Centrifugo: соединение потеряно', {
            kod: ctx.code,
            prichina: ctx.reason,
        });
    });

    klient.on('error', (ctx) => {
        // Частая причина: не удалось получить connection-токен (истекла сессия
        // или эндпоинт ответил ошибкой) либо сервер отклонил подключение.
        logProgressaOshibka('Centrifugo: ошибка клиента', {
            tip: ctx.type,
            kod: ctx.error?.code,
            soobshenie: ctx.error?.message,
        });
    });
}

export function useCentrifugo(): Centrifuge {
    if (instance === null) {
        const adres = centrifugeHost();

        logProgressa('Centrifugo: создаю клиент', {adres, estToken: true});

        instance = new Centrifuge(adres, {
            // Токен запрашивается лениво при connect()/переподключении: к
            // этому моменту сессия уже восстановлена из localStorage.
            getToken: poluchitTokenPodklyucheniya,
        });
        podklyuchitLogirovanie(instance);
    }

    return instance;
}
