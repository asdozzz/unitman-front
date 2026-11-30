/**
 * Единственный на приложение экземпляр агентного цикла AI-чата.
 *
 * Виджет чата смонтирован в `App.vue` и живёт всё время авторизованной сессии,
 * поэтому ему нужен один и тот же экземпляр [`useAiAgentChat`](useAiAgentChat.ts).
 * Страницы больше не создают собственные экземпляры: два независимых цикла
 * боролись бы за общий Pinia-стор сессий.
 *
 * Экземпляр создаётся лениво при первом вызове внутри `setup`: композабл
 * использует `ref`/`computed`, но не регистрирует хуки жизненного цикла,
 * поэтому модульное хранение безопасно. При выходе из аккаунта виджет
 * размонтируется, а `sbrositEdiniyAiAgentChat()` очищает ссылку — следующий
 * вход создаёт свежий экземпляр.
 */

import { useAiAgentChat } from "./useAiAgentChat";
import type { UseAiAgentChatReturn } from "./useAiAgentChat";

let ediniyEkzemplyar: UseAiAgentChatReturn | null = null;

/**
 * Возвращает общий экземпляр агента, создавая его при первом обращении.
 *
 * Вызывать только внутри `setup` компонента, который живёт всё время
 * авторизованной сессии.
 */
export function useEdiniyAiAgentChat(): UseAiAgentChatReturn {
  if (ediniyEkzemplyar === null) {
    ediniyEkzemplyar = useAiAgentChat();
  }

  return ediniyEkzemplyar;
}

/**
 * Сбрасывает диалог и забывает экземпляр.
 *
 * Нужен при выходе из аккаунта и при смене пользователя: состояние чата одного
 * аккаунта не должно переезжать в другой.
 */
export function sbrositEdiniyAiAgentChat(): void {
  ediniyEkzemplyar?.reset();
  ediniyEkzemplyar = null;
}

export default useEdiniyAiAgentChat;
