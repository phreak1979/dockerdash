<script lang="ts">
  // Props: last snapshot + a small rolling history
  export let cpu = 0;                             // 0–100
  export let memPct = 0;                          // 0–100
  export let memUsed = 0;                         // bytes
  export let memTotal = 0;                        // bytes
  export let diskPct = 0;                         // 0–100
  export let diskUsed = 0;                        // bytes
  export let diskTotal = 0;                       // bytes
  export let trendCpu: number[] = [];             // last N cpu values (0–100)
  export let trendMem: number[] = [];             // last N mem%
  export let trendDisk: number[] = [];            // last N disk%

    const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const safeClamp = (n: unknown) =>
    Number.isFinite(Number(n)) ? clamp(Number(n)) : 0;
  const pct = (n: number) => `${clamp(n)}%`;
  const fmt = (n: number) => {
    const u = ["B","KB","MB","GB","TB","PB"]; let i=0, v=n;
    while (v >= 1024 && i<u.length-1) { v/=1024; i++; }
    return `${v.toFixed(v>=10?0:1)} ${u[i]}`;
  };
  function tone(n: number) {
    if (n >= 85) return "from-rose-500 to-red-500";
    if (n >= 65) return "from-amber-500 to-orange-500";
    return "from-emerald-500 to-teal-500";
  }
    // Replace your spark() with this:
  const spark = (vals: number[]) => {
    const clean = (vals ?? []).map(safeClamp);
    const n = clean.length;

    if (n === 0) {
      // flat baseline
      return "0,100 100,100";
    }
    if (n === 1) {
      const y = 100 - clean[0];
      return `0,${y} 100,${y}`;
    }
    // n >= 2
    return clean
      .map((v, i) => `${(i / (n - 1)) * 100},${100 - v}`)
      .join(" ");
  };
</script>

<div class="grid gap-4 md:grid-cols-3">
  <!-- Card -->
  <div class="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
    <div class="flex items-center justify-between mb-3">
      <div class="flex items-center gap-2">
        <div class="size-8 rounded-xl bg-gradient-to-br from-slate-300 to-slate-100 text-slate-900 grid place-items-center">
          <!-- cpu icon -->
          <svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M9 3h2v2h2V3h2v2h2a2 2 0 0 1 2 2v2h2v2h-2v2h2v2h-2v2a2 2 0 0 1-2 2h-2v2h-2v-2h-2v2H9v-2H7a2 2 0 0 1-2-2v-2H3v-2h2v-2H3V9h2V7a2 2 0 0 1 2-2h2zM7 7v10h10V7z"/></svg>
        </div>
        <div class="text-sm text-slate-300">CPU</div>
      </div>
      <div class="text-2xl font-semibold">{clamp(cpu)}%</div>
    </div>

    <div class="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
      <div class={`h-full bg-gradient-to-r ${tone(cpu)} animate-[pulse_2.2s_ease-in-out_infinite]`} style={`width:${pct(cpu)}`}></div>
    </div>

    <svg class="mt-3 w-full h-8 text-emerald-400/70" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline fill="none" stroke="currentColor" stroke-width="2"
        points={spark(trendCpu.length ? trendCpu : [cpu])} />
    </svg>
  </div>

  <!-- Memory -->
  <div class="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
    <div class="flex items-center justify-between mb-3">
      <div class="flex items-center gap-2">
        <div class="size-8 rounded-xl bg-gradient-to-br from-slate-300 to-slate-100 text-slate-900 grid place-items-center">
          <svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M4 6h16v12H4zM2 4h20v2H2zm0 14h20v2H2z"/></svg>
        </div>
        <div class="text-sm text-slate-300">Memory</div>
      </div>
      <div class="text-2xl font-semibold">{clamp(memPct)}%</div>
    </div>

    <div class="flex items-center gap-3 text-xs text-slate-400 mb-2">
      <div class="px-2 py-0.5 rounded bg-slate-800/80">{fmt(memUsed)}</div>
      <div>/</div>
      <div>{fmt(memTotal)}</div>
    </div>

    <div class="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
      <div class={`h-full bg-gradient-to-r ${tone(memPct)}`} style={`width:${pct(memPct)}`}></div>
    </div>

    <svg class="mt-3 w-full h-8 text-amber-400/70" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline fill="none" stroke="currentColor" stroke-width="2"
        points={spark(trendMem.length ? trendMem : [memPct])} />
    </svg>
  </div>

  <!-- Disk -->
  <div class="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
    <div class="flex items-center justify-between mb-3">
      <div class="flex items-center gap-2">
        <div class="size-8 rounded-xl bg-gradient-to-br from-slate-300 to-slate-100 text-slate-900 grid place-items-center">
          <svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h16v6H4zM4 14h16v6H4z"/></svg>
        </div>
        <div class="text-sm text-slate-300">Disk</div>
      </div>
      <div class="text-2xl font-semibold">{clamp(diskPct)}%</div>
    </div>

    <div class="flex items-center gap-3 text-xs text-slate-400 mb-2">
      <div class="px-2 py-0.5 rounded bg-slate-800/80">{fmt(diskUsed)}</div>
      <div>/</div>
      <div>{fmt(diskTotal)}</div>
    </div>

    <div class="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
      <div class={`h-full bg-gradient-to-r ${tone(diskPct)}`} style={`width:${pct(diskPct)}`}></div>
    </div>

    <svg class="mt-3 w-full h-8 text-sky-400/70" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline fill="none" stroke="currentColor" stroke-width="2"
        points={spark(trendDisk.length ? trendDisk : [diskPct])} />
    </svg>
  </div>
</div>

<style>
  @keyframes pulse {
    0%,100% { filter: saturate(1); opacity:.95 }
    50%     { filter: saturate(1.3); opacity:1 }
  }
</style>
