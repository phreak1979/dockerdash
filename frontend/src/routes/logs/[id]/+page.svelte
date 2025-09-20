<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/stores";
  import { API_BASE, logsWS, action } from "$lib/api";

  // route param
  let id = "";
  $: id = $page.params.id;

  // container header info
  let name = "";
  let running = false;

  // ws/logs
  let ws: WebSocket | null = null;
  let lines: string[] = [];
  let connected = false;
  let paused = false;
  let autoscroll = true;
  let tail = 400;

  // UI busy state for actions
  let busy: "start" | "stop" | "restart" | null = null;
  let errorMsg: string | null = null;

  async function fetchInspect() {
    try {
      const r = await fetch(`${API_BASE}/api/containers/${id}`);
      if (!r.ok) throw new Error(`inspect ${r.status}`);
      const data = await r.json();
      name = (data?.Name || "").replace(/^\//, "") || id.slice(0, 12);
      running = !!data?.State?.Running;
    } catch (e: any) {
      errorMsg = e?.message ?? String(e);
      name = name || id.slice(0, 12);
    }
  }

  function connect() {
    ws?.close();
    connected = false;
    lines = ["[connecting…]\n"];

    ws = logsWS(id, tail);
    ws.onopen = () => { connected = true; lines = ["[live] connected\n"]; };
    ws.onmessage = (ev) => {
      if (paused) return;
      lines = [...lines, String(ev.data)];
      if (lines.length > 5000) lines.splice(0, lines.length - 5000);
      if (autoscroll) {
        queueMicrotask(() => {
          const el = document.getElementById("log-bottom");
          el && el.scrollIntoView({ behavior: "auto", block: "end" });
        });
      }
    };
    ws.onerror = () => { lines = [...lines, "[ws error]\n"]; };
    ws.onclose = () => { connected = false; lines = [...lines, "[closed]\n"]; };
  }

  async function doAction(what: "start" | "stop" | "restart") {
    try {
      errorMsg = null;
      busy = what;
      await action(id, what);
      await fetchInspect();
      if (what !== "start") connect(); // resume stream
    } catch (e: any) {
      errorMsg = e?.message ?? String(e);
    } finally {
      busy = null;
    }
  }

  onMount(() => {
    fetchInspect();
    connect();
    return () => ws?.close();
  });

  function clear() { lines = []; }
  function togglePause() { paused = !paused; }
</script>

<div class="min-h-screen bg-slate-950 text-slate-100">
  <!-- Header bar -->
  <header class="sticky top-0 z-10 backdrop-blur bg-slate-950/80 border-b border-slate-800">
    <div class="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
      <!-- Left: back + title + badges -->
      <div class="flex items-center gap-3 min-w-0">
        <a href="/" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700">&larr; Back</a>
        <h1 class="text-lg md:text-xl font-semibold truncate">
          Logs: <span class="text-sky-300">{name}</span>
        </h1>

        <!-- badges (use ternaries for classes containing '/') -->
        <span
          class={`text-xs px-2 py-1 rounded border ${
            connected
              ? "bg-emerald-900/40 border-emerald-700 text-emerald-200"
              : "bg-slate-800 border-slate-700 text-slate-300"
          }`}
        >
          {connected ? "connected" : "disconnected"}
        </span>

        <span
          class={`text-xs px-2 py-1 rounded border ${
            running
              ? "bg-emerald-900/40 border-emerald-700 text-emerald-200"
              : "bg-slate-800 border-slate-700 text-slate-300"
          }`}
        >
          {running ? "running" : "stopped"}
        </span>
      </div>

      <!-- Right: aligned controls -->
      <div class="flex items-center gap-2 shrink-0">
        {#if !running}
          <button
            class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-60"
            disabled={busy === 'start'}
            on:click={() => doAction('start')}
            aria-busy={busy === 'start'}>
            {#if busy === 'start'}
              <svg class="inline mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-opacity="0.25" stroke-width="4" fill="none"/>
                <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>
              </svg>
            {/if}
            Start
          </button>
        {:else}
          <button
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-60"
            disabled={busy === 'stop'}
            on:click={() => doAction('stop')}
            aria-busy={busy === 'stop'}>
            {#if busy === 'stop'}
              <svg class="inline mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-opacity="0.25" stroke-width="4" fill="none"/>
                <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>
              </svg>
            {/if}
            Stop
          </button>

          <button
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-60"
            disabled={busy === 'restart'}
            on:click={() => doAction('restart')}
            aria-busy={busy === 'restart'}>
            {#if busy === 'restart'}
              <svg class="inline mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-opacity="0.25" stroke-width="4" fill="none"/>
                <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>
              </svg>
            {/if}
            Restart
          </button>
        {/if}

        <label class="text-sm text-slate-300 inline-flex items-center gap-2 ml-2">
          Tail
          <input
            type="number" min="0"
            class="w-24 px-2 py-1 rounded bg-slate-900 border border-slate-700"
            bind:value={tail}
            on:change={connect}
          />
        </label>

        <label class="text-sm text-slate-300 inline-flex items-center gap-2">
          <input type="checkbox" class="size-4 rounded border-slate-600 bg-slate-900" bind:checked={autoscroll}/>
          Autoscroll
        </label>

        <button class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700" on:click={togglePause}>
          {paused ? "Resume" : "Pause"}
        </button>
        <button class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700" on:click={clear}>
          Clear
        </button>
        <button class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700" on:click={connect}>
          Reconnect
        </button>
      </div>
    </div>
  </header>

  <main class="max-w-7xl mx-auto px-4 py-4">
    {#if errorMsg}
      <div class="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-200">{errorMsg}</div>
    {/if}

    <div class="rounded-2xl border border-slate-800 bg-black/90 h-[76vh] p-3 overflow-auto">
      <pre class="text-xs md:text-sm font-mono text-emerald-100 whitespace-pre-wrap leading-5">
{lines.join("")}
      </pre>
      <div id="log-bottom"></div>
    </div>
  </main>
</div>
