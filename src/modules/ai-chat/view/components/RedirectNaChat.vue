<script setup lang="ts">
/**
 * Компонент legacy-маршрутов `/ai/chat*`.
 *
 * Отдельных страниц чата больше нет: всё живёт в глобальном виджете. Старые
 * ссылки продолжают работать — компонент открывает виджет в нужном режиме и
 * заменяет адрес на главную, чтобы пользователь остался на обычной странице.
 */
import { onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useEdiniyAiAgentChat } from "@/modules/ai-chat/composables/useEdiniyAiAgentChat";
import { useStorPaneliAiChata } from "@/modules/ai-chat/store/StorPaneliAiChata";

const route = useRoute();
const router = useRouter();

const chat = useEdiniyAiAgentChat();
const panel = useStorPaneliAiChata();

onMounted(async () => {
  const id = route.params.id;

  if (typeof id === "string" && id !== "") {
    panel.otkryt("chat");

    const uspeh = await chat.loadSessionById(id);

    if (!uspeh) {
      panel.zapomnitSessiyu(null);
    }
  } else if (route.path === "/ai/chat/sessions") {
    panel.pokazatSpisok();
  } else {
    panel.otkryt("chat");
  }

  await router.replace("/");
});
</script>

<template>
  <div aria-hidden="true" />
</template>
