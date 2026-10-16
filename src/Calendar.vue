<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { api } from "./api";

type Status = "office" | "smart" | "off";
const props = defineProps<{ me: { id: number; name: string } }>();
defineEmits<{ logout: [] }>();

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = iso(new Date());

const month = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const selected = ref(today);
const users = ref<{ id: number; name: string }[]>([]);
const entries = ref<{ user_id: number; day: string; status: Status }[]>([]);
const error = ref("");

const monthLabel = computed(() => month.value.toLocaleDateString("it-IT", { month: "long", year: "numeric" }));
const weekdays = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

// Monday-first grid covering the whole month.
const days = computed(() => {
  const first = new Date(month.value);
  first.setDate(1 - ((first.getDay() + 6) % 7));
  const last = new Date(month.value.getFullYear(), month.value.getMonth() + 1, 0);
  const out: Date[] = [];
  for (const d = first; d <= last || out.length % 7; d.setDate(d.getDate() + 1)) out.push(new Date(d));
  return out;
});

async function load() {
  const from = iso(days.value[0]!), to = iso(days.value.at(-1)!);
  const r = await api(`presence?from=${from}&to=${to}`);
  users.value = r.users;
  entries.value = r.entries;
}
watch(month, load, { immediate: true });

const nameOf = (id: number) => users.value.find((u) => u.id === id)?.name ?? "?";
const isWeekend = (day: string) => [0, 6].includes(new Date(day + "T00:00").getDay());

function info(day: string) {
  const list = entries.value.filter((e) => e.day === day);
  const away = new Set(list.map((e) => e.user_id));
  const mine: Status = list.find((e) => e.user_id === props.me.id)?.status ?? "office";
  const office = users.value.filter((u) => !away.has(u.id));
  return {
    office,
    smart: list.filter((e) => e.status === "smart").map((e) => nameOf(e.user_id)),
    off: list.filter((e) => e.status === "off").map((e) => nameOf(e.user_id)),
    mine,
    // Smart is bookable if someone other than me stays in the office.
    canSmart: mine === "smart" || office.some((u) => u.id !== props.me.id),
  };
}
const sel = computed(() => info(selected.value));

async function setStatus(status: Status) {
  error.value = "";
  try {
    await api("presence", "PUT", { day: selected.value, status });
  } catch (e) {
    error.value = (e as Error).message;
  }
  await load();
}

function shift(n: number) {
  month.value = new Date(month.value.getFullYear(), month.value.getMonth() + n, 1);
}
function goToday() {
  month.value = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  selected.value = today;
}
function pick(d: Date) {
  selected.value = iso(d);
  if (d.getMonth() !== month.value.getMonth()) month.value = new Date(d.getFullYear(), d.getMonth(), 1);
}

const statusBtn: Record<Status, { label: string; cls: string }> = {
  office: { label: "Ufficio", cls: "bg-brand-600 text-white" },
  smart: { label: "Smart", cls: "bg-sky-600 text-white" },
  off: { label: "Assente", cls: "bg-gray-500 text-white" },
};
</script>

<template>
  <div class="flex h-dvh flex-col">
    <!-- Header -->
    <header class="flex items-center gap-2 border-b border-gray-200 bg-white px-3 py-2 sm:px-6">
      <img src="/logo.svg" alt="Tecnocasa" class="h-8" />
      <h1 class="mr-auto hidden font-semibold text-brand-800 sm:block">Presenze Ufficio</h1>
      <button @click="goToday" class="rounded-full border border-gray-300 px-3 py-1 text-sm hover:bg-gray-100">Oggi</button>
      <button @click="shift(-1)" aria-label="Mese precedente" class="rounded-full p-2 hover:bg-gray-100">‹</button>
      <button @click="shift(1)" aria-label="Mese successivo" class="rounded-full p-2 hover:bg-gray-100">›</button>
      <span class="min-w-32 text-lg capitalize sm:mr-4">{{ monthLabel }}</span>
      <span class="ml-auto hidden text-sm text-gray-600 sm:inline">{{ me.name }}</span>
      <button @click="$emit('logout')" class="rounded-full px-3 py-1 text-sm text-brand-700 hover:bg-brand-50">Esci</button>
    </header>

    <div class="flex min-h-0 flex-1 flex-col lg:flex-row">
      <!-- Month grid -->
      <section class="flex flex-col bg-white lg:flex-1">
        <div class="grid grid-cols-7 border-b border-gray-200 text-center text-xs font-medium text-gray-500">
          <div v-for="w in weekdays" :key="w" class="py-2">{{ w }}</div>
        </div>
        <div class="grid flex-1 grid-cols-7 auto-rows-fr">
          <button v-for="d in days" :key="iso(d)" @click="pick(d)"
            class="flex min-h-14 flex-col items-center gap-0.5 border-b border-r border-gray-100 p-1 text-left sm:items-stretch lg:min-h-24"
            :class="[
              d.getMonth() !== month.getMonth() && 'text-gray-400',
              isWeekend(iso(d)) && 'bg-gray-50',
              selected === iso(d) && 'bg-brand-50 ring-2 ring-inset ring-brand-600',
            ]">
            <span class="grid size-7 place-items-center rounded-full text-sm sm:self-start"
              :class="iso(d) === today && 'bg-brand-600 font-semibold text-white'">{{ d.getDate() }}</span>
            <template v-if="!isWeekend(iso(d)) && users.length">
              <!-- Mobile: Google-Calendar-style dots -->
              <div class="flex flex-wrap justify-center gap-0.5 sm:hidden">
                <span v-if="info(iso(d)).office.length === 0" class="size-1.5 rounded-full bg-red-500" />
                <span v-for="n in info(iso(d)).smart" :key="n" class="size-1.5 rounded-full bg-sky-500" />
                <span v-for="n in info(iso(d)).off" :key="n" class="size-1.5 rounded-full bg-gray-400" />
              </div>
              <!-- Desktop: chips -->
              <div class="hidden space-y-0.5 text-xs sm:block">
                <div class="truncate rounded px-1.5 py-0.5"
                  :class="info(iso(d)).office.length ? 'bg-brand-100 text-brand-800' : 'bg-red-100 text-red-700'">
                  🏢 {{ info(iso(d)).office.length }} in ufficio
                </div>
                <div v-for="n in info(iso(d)).smart" :key="n" class="truncate rounded bg-sky-100 px-1.5 py-0.5 text-sky-800">🏠 {{ n }}</div>
                <div v-for="n in info(iso(d)).off" :key="n" class="truncate rounded bg-gray-100 px-1.5 py-0.5 text-gray-600">✈️ {{ n }}</div>
              </div>
            </template>
          </button>
        </div>
      </section>

      <!-- Day detail: below on mobile, side panel on desktop -->
      <aside class="flex-1 overflow-y-auto border-t border-gray-200 bg-gray-50 p-4 lg:w-80 lg:flex-none lg:border-l lg:border-t-0">
        <h2 class="text-lg font-semibold capitalize">
          {{ new Date(selected + "T00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }) }}
        </h2>

        <p v-if="isWeekend(selected)" class="mt-2 text-sm text-gray-500">Weekend, ufficio chiuso.</p>
        <template v-else>
          <p class="mt-1 text-sm" :class="sel.canSmart ? 'text-brand-700' : 'text-red-600'">
            {{ sel.canSmart ? "✓ Prenotabile in smart" : "✗ Non prenotabile in smart: resteresti l'unico in ufficio" }}
          </p>

          <div class="mt-4 grid grid-cols-3 gap-2">
            <button v-for="(b, s) in statusBtn" :key="s" @click="setStatus(s)"
              :disabled="s === 'smart' && !sel.canSmart"
              class="rounded-lg border py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
              :class="sel.mine === s ? b.cls : 'border-gray-300 bg-white hover:bg-gray-100'">
              {{ b.label }}
            </button>
          </div>
          <p v-if="error" role="alert" class="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>

          <dl class="mt-6 space-y-4 text-sm">
            <div>
              <dt class="font-medium text-brand-700">🏢 In ufficio ({{ sel.office.length }})</dt>
              <dd v-for="u in sel.office" :key="u.id" class="ml-6">{{ u.name }}</dd>
              <dd v-if="!sel.office.length" class="ml-6 text-red-600">Nessuno!</dd>
            </div>
            <div v-if="sel.smart.length">
              <dt class="font-medium text-sky-700">🏠 Smart ({{ sel.smart.length }})</dt>
              <dd v-for="n in sel.smart" :key="n" class="ml-6">{{ n }}</dd>
            </div>
            <div v-if="sel.off.length">
              <dt class="font-medium text-gray-600">✈️ Assenti ({{ sel.off.length }})</dt>
              <dd v-for="n in sel.off" :key="n" class="ml-6">{{ n }}</dd>
            </div>
          </dl>
        </template>
      </aside>
    </div>
  </div>
</template>
