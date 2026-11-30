import {describe, expect, it} from 'vitest';
import {
    MAX_SEARCH_TOKENS,
    OpenApiToolRegistry,
    tokenizeSearchQuery,
} from '@/modules/ai-chat/services/OpenApiToolRegistry';

/**
 * Регистрация с провайдером ролей без Pinia: реестр берёт роли из JWT только
 * через `defaultRolesProvider`, поэтому в тестах подставляем явный список.
 */
async function registryFor(roles: string[]): Promise<OpenApiToolRegistry> {
    const registry = new OpenApiToolRegistry(() => roles);
    await registry.initialize();

    return registry;
}

describe('tokenizeSearchQuery', () => {
    it('убирает email, UUID и служебные слова', () => {
        expect(tokenizeSearchQuery('Добавь в проект пользователей asd@asd.ru и test@test.ru'))
            .toEqual(['добавь', 'проект', 'пользователей']);
        expect(tokenizeSearchQuery('01a22851-cebc-7039-af11-e5f5394c2013 добавить пользователя'))
            .toEqual(['добавить', 'пользователя']);
    });

    it('ограничивает число токенов', () => {
        const query = Array.from({length: 20}, (_, index) => `слово${index}`).join(' ');

        expect(tokenizeSearchQuery(query)).toHaveLength(MAX_SEARCH_TOKENS);
    });

    it('возвращает пустой список, если в запросе только шум', () => {
        expect(tokenizeSearchQuery('asd@asd.ru 01a22851-cebc-7039-af11-e5f5394c2013 12345 и в на'))
            .toEqual([]);
    });
});

describe('OpenApiToolRegistry.search', () => {
    it('находит добавление пользователя в проект по фразе с email', async () => {
        const registry = await registryFor(['ROLE_ADMIN']);
        const results = registry.search('добавь пользователей asd@asd.ru и test@test.ru');

        expect(results[0]?.operationId).toBe('post_app_unitman_infra_project_adduser');
        // Та же формулировка должна находить и создание аккаунта: пользователь
        // мог иметь в виду «завести пользователей», а не добавить в проект.
        expect(results.map((result) => result.operationId))
            .toContain('post_app_account_infra_account_register');
    });

    it('находит регистрацию аккаунта по формулировке «зарегистрировать пользователя»', async () => {
        const registry = await registryFor(['ROLE_ADMIN']);
        const results = registry.search('зарегистрировать пользователя');

        expect(results[0]?.operationId).toBe('post_app_account_infra_account_register');
    });

    it('находит удаление пользователя из проекта', async () => {
        const registry = await registryFor(['ROLE_ADMIN']);
        const results = registry.search('удалить пользователя из проекта');

        expect(results[0]?.operationId).toBe('post_app_unitman_infra_project_removeuser');
    });

    it('не показывает админские операции пользователю без ROLE_ADMIN', async () => {
        const registry = await registryFor(['ROLE_USER']);
        const results = registry.search('добавь пользователей asd@asd.ru и test@test.ru');

        expect(results.map((result) => result.operationId))
            .not.toContain('post_app_unitman_infra_project_adduser');
    });

    it('повторная инициализация собирает реестр, если refreshRoles упал', async () => {
        let calls = 0;
        const registry = new OpenApiToolRegistry(() => {
            calls += 1;

            if (calls === 1) {
                // Имитируем неожидаемый тип ролей: первый refreshRoles падает.
                return undefined as unknown as string[];
            }

            return ['ROLE_ADMIN'];
        });

        await expect(registry.initialize()).rejects.toThrow();
        // Без сброса `ready` до refreshRoles второй вызов вернулся бы сразу,
        // оставив пустой Fuse и «навсегда пустой» поиск.
        await expect(registry.initialize()).resolves.toBeUndefined();
        expect(registry.search('добавь пользователей').length).toBeGreaterThan(0);
    });
});
