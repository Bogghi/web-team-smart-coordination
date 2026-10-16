<script setup lang="ts">
import { ref } from "vue";
import { api } from "./api";
import ThemeToggle from "./ThemeToggle.vue";

const emit = defineEmits<{ done: [] }>();
const mode = ref<"login" | "register">("login");
const form = ref({ name: "", email: "", password: "" });
const error = ref("");
const busy = ref(false);

async function submit() {
  error.value = "";
  busy.value = true;
  try {
    await api(mode.value, "POST", form.value);
    emit("done");
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-gradient-to-br from-brand-600 dark:from-brand-950 to-brand-900 dark:to-gray-950 p-4">
    <ThemeToggle class="absolute right-4 top-4 text-white" />
    <form @submit.prevent="submit" class="w-full max-w-sm space-y-4 rounded-2xl bg-white dark:bg-gray-900 p-8 shadow-xl">
      <div class="flex flex-col items-center gap-2 pb-2">
        <img src="/logo.svg" alt="Tecnocasa" class="h-12 dark:rounded-full dark:bg-white dark:p-1" />
        <h1 class="text-xl font-semibold text-brand-800 dark:text-brand-200">Presenze Ufficio</h1>
        <p class="text-sm text-gray-500 dark:text-gray-400">{{ mode === "login" ? "Accedi al tuo account" : "Crea un account" }}</p>
      </div>
      <label v-if="mode === 'register'" class="block">
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">Nome</span>
        <input v-model="form.name" required autocomplete="name" class="input" />
      </label>
      <label class="block">
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">Email</span>
        <input v-model="form.email" type="email" required autocomplete="email" class="input" />
      </label>
      <label class="block">
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">Password</span>
        <input v-model="form.password" type="password" required minlength="8"
          :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" class="input" />
      </label>
      <p v-if="error" role="alert" class="rounded-lg bg-red-50 dark:bg-red-950 px-3 py-2 text-sm text-red-700 dark:text-red-300">{{ error }}</p>
      <button :disabled="busy" class="w-full rounded-lg bg-brand-600 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-60">
        {{ mode === "login" ? "Accedi" : "Registrati" }}
      </button>
      <button type="button" @click="mode = mode === 'login' ? 'register' : 'login'; error = ''"
        class="w-full text-sm text-brand-700 dark:text-brand-300 hover:underline">
        {{ mode === "login" ? "Non hai un account? Registrati" : "Hai già un account? Accedi" }}
      </button>
    </form>
  </main>
</template>

<style scoped>
@reference "./style.css";
.input {
  @apply mt-1 block w-full rounded-lg border border-gray-300 dark:border-gray-700 dark:bg-gray-800 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 dark:focus:ring-brand-900;
}
</style>
