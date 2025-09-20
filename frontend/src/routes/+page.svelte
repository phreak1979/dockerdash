<script lang="ts">
  import { onMount } from "svelte";
  import HostStatus from "$lib/components/HostStatus.svelte";
  import type { ContainerSummary, Port } from "$lib/api";
  import { listContainers, action, API_BASE } from "$lib/api";

  // ------------ containers table state ------------
  let containers: ContainerSummary[] = [];
  let filtered: ContainerSummary[] = [];
  let error = "";
  let showAll = false;
  let q = "";
  let actionBusy: Record<string, "start" | "stop" | "restart" | null> = {};

  onMount(() => {
    refresh();
    connectHost();
    return () => wsHost?.close();
  });

  async function refresh() {
    try {
      error = "";
      containers = await listContainers(showAll);
    } catch (e: any) {
      error = e.message || String(e);
    }
  }

  // search/filter
  const normalize = (s: unknown) => (typeof s === "string" ? s : String(s ?? "")).toLowerCase();
  function computeFiltered(data: ContainerSummary[], query: string) {
    const needle = query.trim().toLowerCase();
    if (!needle) return data;
    const terms = needle.split(/\s+/);
    return data.filter((c) => {
      const bag = [
        c.name,
        c.image,
        c.status,
        c.id.slice(0, 12),
        ...c.ports.map((p) => `${p.private}/${p.type}`),
        ...c.ports.map((p) => (p.public ? String(p.public) : "")),
      ].map(normalize);
      return terms.every((t) => bag.some((h) => h.includes(t)));
    });
  }
  $: filtered = computeFiltered(containers, q);

  // ports render helpers
  function dedupPorts(ports: Port[]) {
    const seen = new Set<string>();
    const result: Port[] = [];
    for (const p of ports) {
      const key = `${p.private}/${p.type}-${p.public ?? ""}`;
      if (!seen.has(key)) { seen.add(key); result.push(p); }
    }
    return result.sort((a, b) => (a.public ?? a.private) - (b.public ?? b.private));
  }
  function fixHref(href: string | null) {
    if (!href) return null;
    return href.replace("0.0.0.0", window.location.hostname);
  }

  // actions with spinner
  async function doAction(c: ContainerSummary, what: "start" | "stop" | "restart") {
    try {
      actionBusy[c.id] = what;
      await action(c.id, what);
      await refresh();
    } catch (e: any) {
      error = e?.message ?? String(e);
    } finally {
      actionBusy[c.id] = null;
    }
  }

  // ------------ host widgets (WS) ------------
  type HostSnap = {
    ts: number;
    cpu: number;
    mem: { used: number; total: number; pct: number };
    disk: { used: number; total: number; pct: number };
  };
  let host: HostSnap | null = null;
  let wsHost: WebSocket | null = null;

  const hist = {
    cpu: [] as number[],
    mem: [] as number[],
    disk: [] as number[],
    push(cpu: number, mem: number, disk: number) {
      const max = 60;
      this.cpu.push(cpu);  if (this.cpu.length  > max) this.cpu.shift();
      this.mem.push(mem);  if (this.mem.length  > max) this.mem.shift();
      this.disk.push(disk);if (this.disk.length > max) this.disk.shift();
    }
  };

  function connectHost() {
    wsHost?.close();
    const u = new URL(API_BASE);
    u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
    u.pathname = "/api/hostws";
    u.search = "";
    wsHost = new WebSocket(u.toString());
    wsHost.onmessage = (ev) => {
      try {
        const snap = JSON.parse(ev.data as string) as HostSnap;
        host = snap;
        hist.push(snap.cpu, snap.mem.pct, snap.disk.pct);
      } catch {}
    };
  }
</script>

<div class="min-h-screen bg-slate-950 text-slate-100">
  <!-- Top bar -->
  <header class="sticky top-0 z-10 backdrop-blur bg-slate-950/80 border-b border-slate-800">
    <div class="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center gap-3">
      <div class="flex items-center gap-3 mr-2">
        <div class="h-8 w-8 rounded-2xl bg-brand-600"></div>
        <h1 class="text-xl md:text-2xl font-semibold">Docker Dashboard</h1>
      </div>

      <label class="inline-flex items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" class="size-4 rounded border-slate-600 bg-slate-900"
               bind:checked={showAll} on:change={refresh} />
        Show all
      </label>

      <div class="flex items-center gap-2 ml-auto">
        <div class="relative">
          <input
            placeholder="Search containers… (name, image, id, port)"
            bind:value={q}
            class="pl-9 pr-3 py-2 text-sm rounded-lg bg-slate-900/70 border border-slate-700 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600"
          />
          <svg width="16" height="16" viewBox="0 0 24 24" class="absolute left-2.5 top-2.5 text-slate-400">
            <path fill="currentColor"
              d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5A6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79L20 21.49L21.49 20zM9.5 14A4.5 4.5 0 1 1 14 9.5A4.5 4.5 0 0 1 9.5 14" />
          </svg>
        </div>

        <button class="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700" on:click={refresh}>
          Refresh
        </button>
      </div>
    </div>
  </header>

  <main class="max-w-7xl mx-auto px-4 py-6">
    <!-- Live widgets via HostStatus component -->
    {#if host}
      <div class="mb-5">
        <HostStatus
          cpu={host.cpu}
          memPct={host.mem.pct}
          memUsed={host.mem.used}
          memTotal={host.mem.total}
          diskPct={host.disk.pct}
          diskUsed={host.disk.used}
          diskTotal={host.disk.total}
          trendCpu={hist.cpu}
          trendMem={hist.mem}
          trendDisk={hist.disk}
        />
      </div>
    {:else}
      <div class="mb-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-slate-400">
        Connecting to host metrics…
      </div>
    {/if}

    {#if error}
      <div class="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-200">{error}</div>
    {/if}

    <!-- Table -->
    <div class="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/40">
      <table class="min-w-full text-sm">
        <thead class="bg-slate-900/70">
          <tr class="text-left text-slate-300">
            <th class="px-4 py-3 w-12">St</th>
            <th class="px-4 py-3">Name</th>
            <th class="px-4 py-3">Image</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3">Ports</th>
            <th class="px-4 py-3 text-right w-60">Actions</th>
          </tr>
        </thead>

        <tbody class="[&_tr:nth-child(even)]:bg-slate-900/30">
          {#if filtered.length === 0}
            <tr>
              <td colspan="6" class="px-4 py-8 text-center text-slate-400">
                {q ? "No containers match your search." : "No containers to show."}
              </td>
            </tr>
          {:else}
            {#each filtered as c}
              <tr class="border-t border-slate-800/60 hover:bg-slate-800/30">
                <td class="px-4 py-3">
                  <span class="inline-block size-2 rounded-full {c.state === 'running' ? 'bg-emerald-400' : 'bg-slate-500'}"></span>
                </td>

                <td class="px-4 py-3 font-medium">
                  {c.name}
                  <div class="text-xs text-slate-400 font-normal">#{c.id.slice(0, 12)}</div>
                </td>

                <td class="px-4 py-3 text-slate-300">
                  <div class="truncate max-w-[28ch]" title={c.image}>{c.image}</div>
                </td>

                <td class="px-4 py-3">
                  <span class="text-slate-300">{c.status}</span>
                </td>

                <td class="px-4 py-3">
                  {#if c.ports.length}
                    <div class="flex flex-wrap gap-2">
                      {#each dedupPorts(c.ports) as p}
                          {#if p.public}
                        <div class="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-slate-800/50 px-2 py-1">
                            <span class="font-mono text-[12px]">{p.public}</span>
                          
                          <span class="text-slate-500">→</span>
                            <span class="font-mono text-[12px]">{p.private}/{p.type}</span>
                            {#if p.href}
                              <a class="inline-flex items-center gap-1 text-brand-400 hover:text-brand-300 underline underline-offset-2"
                                 href={fixHref(p.href)} target="_blank" rel="noreferrer">
                                <svg width="14" height="14" viewBox="0 0 24 24" class="inline-block align-[-2px]">
                                  <path fill="currentColor" d="M14 3h7v7h-2V6.41l-9.29 9.3l-1.42-1.42l9.3-9.29H14z"/>
                                  <path fill="currentColor" d="M5 5h5V3H3v7h2z"/>
                                  <path fill="currentColor" d="M19 19H5V5H3v16h16z"/>
                                </svg>
                              </a>
                            {/if}
                          </div>
                          {/if}
                      {/each}
                    </div>
                  {:else}
                    <span class="text-slate-500">—</span>
                  {/if}
                </td>

                <td class="px-4 py-3">
                  <div class="flex items-center gap-2 justify-end">
                    {#if c.state !== 'running'}
                      <button
                        class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-50 disabled:opacity-60 disabled:cursor-not-allowed"
                        disabled={actionBusy[c.id] === 'start'}
                        on:click={() => doAction(c, 'start')}
                        aria-busy={actionBusy[c.id] === 'start'}
                      >
                        {#if actionBusy[c.id] === 'start'}
                          <svg class="inline mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-opacity="0.25" stroke-width="4" fill="none"/>
                            <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>
                          </svg>
                        {/if}
                        Start
                      </button>
                    {:else}
                      <button
                        class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-60 disabled:cursor-not-allowed"
                        disabled={actionBusy[c.id] === 'stop'}
                        on:click={() => doAction(c, 'stop')}
                        aria-busy={actionBusy[c.id] === 'stop'}
                      >
                        {#if actionBusy[c.id] === 'stop'}
                          <svg class="inline mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-opacity="0.25" stroke-width="4" fill="none"/>
                            <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>
                          </svg>
                        {/if}
                        Stop
                      </button>

                      <button
                        class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-60 disabled:cursor-not-allowed"
                        disabled={actionBusy[c.id] === 'restart'}
                        on:click={() => doAction(c, 'restart')}
                        aria-busy={actionBusy[c.id] === 'restart'}
                      >
                        {#if actionBusy[c.id] === 'restart'}
                          <svg class="inline mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-opacity="0.25" stroke-width="4" fill="none"/>
                            <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>
                          </svg>
                        {/if}
                        Restart
                      </button>
                    {/if}

                    <a class="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white"
                       href={"/logs/" + c.id + "?tail=400"}>
                      Logs
                    </a>
                  </div>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </main>
</div>
