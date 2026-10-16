<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { api } from "./api";
import ThemeToggle from "./ThemeToggle.vue";

type Status = "office" | "smart" | "off";
type Color = "cyan" | "magenta" | "yellow";
type User = { id: number; name: string; color: Color; team: string };
const props = defineProps<{ me: { id: number; name: string } }>();
defineEmits<{ logout: [] }>();

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = iso(new Date());

const month = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const selected = ref(today);
const users = ref<User[]>([]);
const entries = ref<{ user_id: number; day: string; status: Status }[]>([]);
const error = ref("");
const maxSmart = ref(10); // overwritten by the server's limit on load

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
  maxSmart.value = r.maxSmart;
}
watch(month, load, { immediate: true });

const userOf = (id: number): User => users.value.find((u) => u.id === id) ?? { id, name: "?", color: "cyan", team: "" };
const isWeekend = (day: string) => [0, 6].includes(new Date(day + "T00:00").getDay());

// Teams match case-insensitively, like the server's COLLATE NOCASE.
const sameTeam = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const myTeam = computed(() => userOf(props.me.id).team);
const teams = computed(() => [...new Map(users.value.map((u) => [u.team.toLowerCase(), u.team])).values()]);
const teamLabel = (t: string) => t || "senza team";

function info(day: string) {
  const list = entries.value.filter((e) => e.day === day);
  const away = new Set(list.map((e) => e.user_id));
  const mine: Status = list.find((e) => e.user_id === props.me.id)?.status ?? "office";
  const office = users.value.filter((u) => !away.has(u.id));
  return {
    office,
    smart: list.filter((e) => e.status === "smart").map((e) => userOf(e.user_id)),
    off: list.filter((e) => e.status === "off").map((e) => userOf(e.user_id)),
    mine,
    // Teams with nobody in the office.
    uncovered: teams.value.filter((t) => !office.some((u) => sameTeam(u.team, t))),
    // Smart is bookable if someone else from my team stays in the office.
    canSmart: mine === "smart" || office.some((u) => u.id !== props.me.id && sameTeam(u.team, myTeam.value)),
  };
}
const sel = computed(() => info(selected.value));

// The loaded range always covers the whole viewed month, which contains the selected day.
const smartLeft = computed(() => {
  const ym = selected.value.slice(0, 7);
  const used = entries.value.filter((e) => e.user_id === props.me.id && e.status === "smart" && e.day.startsWith(ym)).length;
  return maxSmart.value - used;
});
const quotaReached = computed(() => smartLeft.value <= 0 && sel.value.mine !== "smart");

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

// Full class strings so Tailwind can see them. Filled = smart, outlined = absent.
const palette: Record<Color, { label: string; dot: string; ring: string; chip: string }> = {
  cyan: { label: "Ciano", dot: "bg-cyan-500", ring: "ring-cyan-500", chip: "bg-cyan-100 dark:bg-cyan-500/25 text-cyan-900 dark:text-cyan-100" },
  magenta: { label: "Magenta", dot: "bg-fuchsia-500", ring: "ring-fuchsia-500", chip: "bg-fuchsia-100 dark:bg-fuchsia-500/25 text-fuchsia-900 dark:text-fuchsia-100" },
  yellow: { label: "Giallo", dot: "bg-yellow-400", ring: "ring-yellow-400", chip: "bg-yellow-100 dark:bg-yellow-500/25 text-yellow-900 dark:text-yellow-100" },
};
const myColor = computed(() => userOf(props.me.id).color);
async function updateMe(patch: { color?: Color; team?: string }) {
  error.value = "";
  await api("me", "PUT", patch).catch((e) => (error.value = e.message));
  await load();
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
    <header class="flex items-center gap-1 sm:gap-2 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-3 py-2 sm:px-6">
      <img src="/logo.svg" alt="Tecnocasa" class="h-8 dark:rounded-full dark:bg-white dark:p-1" />
      <h1 class="mr-auto hidden font-semibold text-brand-800 dark:text-brand-200 sm:block">Presenze Ufficio</h1>
      <button @click="goToday" class="rounded-full border border-gray-300 dark:border-gray-700 px-3 py-1 text-sm hover:bg-gray-100 dark:hover:bg-gray-800">Oggi</button>
      <button @click="shift(-1)" aria-label="Mese precedente" class="rounded-full p-2 hover:bg-gray-100 dark:hover:bg-gray-800">‹</button>
      <button @click="shift(1)" aria-label="Mese successivo" class="rounded-full p-2 hover:bg-gray-100 dark:hover:bg-gray-800">›</button>
      <span class="text-lg capitalize sm:mr-4 sm:min-w-32">{{ monthLabel }}</span>
      <span class="ml-auto hidden text-sm text-gray-600 dark:text-gray-400 sm:inline">{{ me.name }}</span>
      <ThemeToggle />
      <button @click="$emit('logout')" class="rounded-full px-3 py-1 text-sm text-brand-700 dark:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-950">Esci</button>
    </header>

    <div class="flex min-h-0 flex-1 flex-col lg:flex-row">
      <!-- Month grid -->
      <section class="flex flex-col bg-white dark:bg-gray-900 lg:flex-1">
        <div class="grid grid-cols-7 border-b border-gray-200 dark:border-gray-800 text-center text-xs font-medium text-gray-500 dark:text-gray-400">
          <div v-for="w in weekdays" :key="w" class="py-2">{{ w }}</div>
        </div>
        <div class="grid flex-1 grid-cols-7 auto-rows-fr">
          <button v-for="d in days" :key="iso(d)" @click="pick(d)"
            class="flex min-h-14 flex-col items-center gap-0.5 border-b border-r border-gray-100 dark:border-gray-800 p-1 text-left sm:items-stretch lg:min-h-24"
            :class="[
              d.getMonth() !== month.getMonth() && 'text-gray-400 dark:text-gray-500',
              isWeekend(iso(d)) && 'bg-gray-50 dark:bg-gray-950',
              selected === iso(d) && 'bg-brand-50 dark:bg-brand-950 ring-2 ring-inset ring-brand-600',
            ]">
            <span class="grid size-7 place-items-center rounded-full text-sm sm:self-start"
              :class="iso(d) === today && 'bg-brand-600 font-semibold text-white'">{{ d.getDate() }}</span>
            <template v-if="!isWeekend(iso(d)) && users.length">
              <!-- Mobile: Google-Calendar-style dots -->
              <div class="flex flex-wrap justify-center gap-0.5 sm:hidden">
                <span v-if="info(iso(d)).uncovered.length" class="size-1.5 rounded-full bg-red-500" />
                <span v-for="u in info(iso(d)).smart" :key="u.id" class="size-1.5 rounded-full" :class="palette[u.color].dot" />
                <span v-for="u in info(iso(d)).off" :key="u.id" class="size-1.5 rounded-full ring-1 ring-inset" :class="palette[u.color].ring" />
              </div>
              <!-- Desktop: chips -->
              <div class="hidden space-y-0.5 text-xs sm:block">
                <div class="truncate rounded px-1.5 py-0.5"
                  :class="!info(iso(d)).uncovered.length ? 'bg-brand-100 dark:bg-brand-900 text-brand-800 dark:text-brand-200' : 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300'">
                  🏢 {{ info(iso(d)).office.length }} in ufficio
                </div>
                <div v-for="u in info(iso(d)).smart" :key="u.id" class="truncate rounded px-1.5 py-0.5" :class="palette[u.color].chip">🏠 {{ u.name }}</div>
                <div v-for="u in info(iso(d)).off" :key="u.id" class="truncate rounded bg-white dark:bg-gray-900 px-1.5 py-0.5 text-gray-700 dark:text-gray-300 ring-1 ring-inset" :class="palette[u.color].ring">✈️ {{ u.name }}</div>
              </div>
            </template>
          </button>
        </div>
      </section>

      <!-- Day detail: below on mobile, side panel on desktop -->
      <aside class="flex-1 overflow-y-auto border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 p-4 lg:w-80 lg:flex-none lg:border-l lg:border-t-0">
        <!-- Monthly smart quota -->
        <div class="mb-4 rounded-lg border px-3 py-2 text-sm" :class="
          smartLeft <= 0 ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950 text-red-800 dark:text-red-200'
          : smartLeft <= 2 ? 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-200'
          : 'border-brand-100 dark:border-brand-900 bg-white dark:bg-gray-900 text-brand-800 dark:text-brand-200'">
          <div class="flex items-baseline justify-between">
            <span>Smart rimasti a <span class="capitalize">{{ new Date(selected + "T00:00").toLocaleDateString("it-IT", { month: "long" }) }}</span></span>
            <strong class="text-lg">{{ Math.max(smartLeft, 0) }}/{{ maxSmart }}</strong>
          </div>
          <p v-if="smartLeft === 2" role="status">⚠️ Attenzione: ti restano solo 2 giorni di smart.</p>
          <p v-else-if="smartLeft === 1" role="status">⚠️ Attenzione: ti resta un solo giorno di smart!</p>
          <p v-else-if="smartLeft <= 0" role="status">Hai esaurito i giorni di smart del mese.</p>
        </div>

        <!-- Own color -->
        <div class="mb-4 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300" role="radiogroup" aria-label="Il tuo colore">
          <span class="mr-auto">Il tuo colore</span>
          <button v-for="(c, key) in palette" :key="key" @click="updateMe({ color: key })" role="radio" :aria-checked="myColor === key"
            :title="c.label" :aria-label="c.label"
            class="size-7 rounded-full ring-offset-2 ring-offset-gray-50 dark:ring-offset-gray-950" :class="[c.dot, myColor === key ? 'ring-2 ring-gray-800 dark:ring-gray-100' : 'opacity-60 hover:opacity-100']" />
        </div>

        <!-- Own team: pick an existing one or type a new name -->
        <label class="mb-1 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <span class="mr-auto">Il tuo team</span>
          <input list="teams" :value="myTeam" maxlength="40" placeholder="Scegli o crea"
            @change="updateMe({ team: ($event.target as HTMLInputElement).value })"
            class="w-40 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1 outline-none focus:border-brand-600" />
          <datalist id="teams"><option v-for="t in teams.filter(Boolean)" :key="t" :value="t" /></datalist>
        </label>
        <p v-if="!myTeam" class="mb-4 text-xs text-amber-700 dark:text-amber-300">Indica il tuo team: la regola "almeno uno in ufficio" vale per ogni team.</p>
        <div v-else class="mb-4" />

        <h2 class="text-lg font-semibold capitalize">
          {{ new Date(selected + "T00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }) }}
        </h2>

        <p v-if="isWeekend(selected)" class="mt-2 text-sm text-gray-500 dark:text-gray-400">Weekend, ufficio chiuso.</p>
        <template v-else>
          <p class="mt-1 text-sm" :class="sel.canSmart && !quotaReached ? 'text-brand-700 dark:text-brand-300' : 'text-red-600 dark:text-red-400'">
            {{ !sel.canSmart ? "✗ Non prenotabile in smart: resteresti l'unico del tuo team in ufficio"
              : quotaReached ? "✗ Non prenotabile in smart: giorni del mese esauriti"
              : "✓ Prenotabile in smart" }}
          </p>

          <div class="mt-4 grid grid-cols-3 gap-2">
            <button v-for="(b, s) in statusBtn" :key="s" @click="setStatus(s)"
              :disabled="s === 'smart' && (!sel.canSmart || quotaReached)"
              class="rounded-lg border py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
              :class="sel.mine === s ? b.cls : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800'">
              {{ b.label }}
            </button>
          </div>
          <p v-if="error" role="alert" class="mt-2 rounded-lg bg-red-50 dark:bg-red-950 px-3 py-2 text-sm text-red-700 dark:text-red-300">{{ error }}</p>

          <dl class="mt-6 space-y-4 text-sm">
            <div>
              <dt class="font-medium text-brand-700 dark:text-brand-300">🏢 In ufficio ({{ sel.office.length }})</dt>
              <dd v-for="u in sel.office" :key="u.id" class="ml-6 flex items-center gap-2"><span class="size-2 rounded-full" :class="palette[u.color].dot" />{{ u.name }}<span v-if="teams.length > 1" class="text-xs text-gray-500 dark:text-gray-400">· {{ teamLabel(u.team) }}</span></dd>
              <dd v-for="t in sel.uncovered" :key="t" class="ml-6 text-red-600 dark:text-red-400">Nessuno del team {{ teamLabel(t) }}!</dd>
            </div>
            <div v-if="sel.smart.length">
              <dt class="font-medium text-gray-700 dark:text-gray-300">🏠 Smart ({{ sel.smart.length }})</dt>
              <dd v-for="u in sel.smart" :key="u.id" class="ml-6 flex items-center gap-2"><span class="size-2 rounded-full" :class="palette[u.color].dot" />{{ u.name }}</dd>
            </div>
            <div v-if="sel.off.length">
              <dt class="font-medium text-gray-600 dark:text-gray-400">✈️ Assenti ({{ sel.off.length }})</dt>
              <dd v-for="u in sel.off" :key="u.id" class="ml-6 flex items-center gap-2"><span class="size-2 rounded-full ring-1 ring-inset" :class="palette[u.color].ring" />{{ u.name }}</dd>
            </div>
          </dl>
        </template>
      </aside>
    </div>
  </div>
</template>
