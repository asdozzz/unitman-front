import RedirectNaChat from "@/modules/ai-chat/view/components/RedirectNaChat.vue";

/**
 * Legacy-маршруты AI-чата.
 *
 * Отдельных страниц больше нет: чат и список сессий живут в глобальном виджете.
 * Маршруты сохранены только для старых ссылок и закладок — они открывают виджет
 * в нужном режиме и уводят пользователя на главную.
 */
export default [
    {
        path: '/ai/chat',
        component: RedirectNaChat,
        name: 'ai_chat',
        meta: {
            titleKey: 'app.tabs.ai_assistant',
        },
    },
    {
        path: '/ai/chat/sessions',
        component: RedirectNaChat,
        name: 'ai_chat_sessions',
        meta: {
            titleKey: 'app.tabs.ai_assistant',
        },
    },
    {
        path: '/ai/chat/:id',
        component: RedirectNaChat,
        name: 'ai_chat_session',
        meta: {
            titleKey: 'app.tabs.ai_assistant',
        },
    },
];
