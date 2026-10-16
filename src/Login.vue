<script setup lang="ts">
import { ref } from "vue";
import { api } from "./api";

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
  <main class="flex min-h-dvh items-center justify-center bg-gradient-to-br from-brand-600 to-brand-900 p-4">
    <form @submit.prevent="submit" class="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-xl">
      <div class="flex flex-col items-center gap-2 pb-2">
        <img src="/logo.svg" alt="Tecnocasa" class="h-12" />
        <h1 class="text-xl font-semibold text-brand-800">Presenze Ufficio</h1>
        <p class="text-sm text-gray-500">{{ mode === "login" ? "Accedi al tuo account" : "Crea un account" }}</p>
      </div>
      <label v-if="mode === 'register'" class="block">
        <span class="text-sm font-medium text-gray-700">Nome</span>
        <input v-model="form.name" required autocomplete="name" class="input" />
      </label>
      <label class="block">
        <span class="text-sm font-medium text-gray-700">Email</span>
        <input v-model="form.email" type="email" required autocomplete="email" class="input" />
      </label>
      <label class="block">
        <span class="text-sm font-medium text-gray-700">Password</span>
        <input v-model="form.password" type="password" required minlength="8"
          :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" class="input" />
      </label>
      <p v-if="error" role="alert" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
      <button :disabled="busy" class="w-full rounded-lg bg-brand-600 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-60">
        {{ mode === "login" ? "Accedi" : "Registrati" }}
      </button>
      <button type="button" @click="mode = mode === 'login' ? 'register' : 'login'; error = ''"
        class="w-full text-sm text-brand-700 hover:underline">
        {{ mode === "login" ? "Non hai un account? Registrati" : "Hai già un account? Accedi" }}
      </button>
    </form>
  </main>
</template>

<style scoped>
@reference "./style.css";
.input {
  @apply mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100;
}
</style>
