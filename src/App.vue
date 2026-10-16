<script setup lang="ts">
import { ref, onMounted } from "vue";
import { api } from "./api";
import Login from "./Login.vue";
import Calendar from "./Calendar.vue";

const me = ref<{ id: number; name: string; email: string } | null>(null);
const loading = ref(true);

const loadMe = async () => {
  me.value = await api("me").catch(() => null);
  loading.value = false;
};
const logout = async () => {
  await api("logout", "POST");
  me.value = null;
};
onMounted(loadMe);
</script>

<template>
  <div v-if="loading" class="grid h-dvh place-items-center text-brand-600">Caricamento…</div>
  <Login v-else-if="!me" @done="loadMe" />
  <Calendar v-else :me="me" @logout="logout" />
</template>
