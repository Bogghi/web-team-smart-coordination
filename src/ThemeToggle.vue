<script setup lang="ts">
import { ref } from "vue";

// index.html applies the saved theme before first paint; this just flips and saves it.
const dark = ref(document.documentElement.classList.contains("dark"));
function toggle() {
  dark.value = !dark.value;
  document.documentElement.classList.toggle("dark", dark.value);
  try { localStorage.setItem("theme", dark.value ? "dark" : "light"); } catch {}
}
</script>

<template>
  <button @click="toggle" :aria-pressed="dark" :title="dark ? 'Tema chiaro' : 'Tema scuro'" aria-label="Tema scuro"
    class="grid size-9 place-items-center rounded-full text-lg hover:bg-gray-100 dark:hover:bg-gray-800">
    {{ dark ? "☀️" : "🌙" }}
  </button>
</template>
