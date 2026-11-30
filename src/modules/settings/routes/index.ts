/**
 * Административные настройки почты.
 *
 * Раздел доступен только `ROLE_ADMIN`; гард маршрутизатора проверяет
 * `meta.requiredRoles` так же, как у остальных административных разделов.
 */
export default [
    {
        path: "/admin/mail",
        component: () => import("@/modules/settings/view/NastroikiPochti.vue"),
        name: "admin-mail",
        meta: {
            requiredRoles: ["ROLE_ADMIN"],
            titleKey: "mail.title",
        },
    },
];
