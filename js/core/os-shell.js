/*
 * Shared pieces for the Operating Systems simulators (deadlock, memory, disk, synchronization):
 *   AlgoSim.osPage(cfg)   page frame: toolbar, stage, player, step card, "how it works" card
 *   AlgoSim.numGrid(...)  small editable matrix of numbers
 *   AlgoSim.conc(spec)    tiny interpreter for concurrent programs (semaphores, sleep/wakeup)
 */
(function (ns) {
  'use strict';

  ns.parseNums = (s) => String(s).split(/[\s,;]+/).filter(Boolean).map(Number).filter((x) => Number.isFinite(x));
  ns.sum = (a) => a.reduce((x, y) => x + y, 0);

  /* ---------- page frame ----------
   * cfg: { category, name, lede, idea:[html], props:[[k,v,note]], player:false?, speed?,
   *        setup(ctx) -> builds toolbar, calls ctx.setSteps(steps),
   *        render(step, i, ctx) -> draws stage / side }
   * ctx: { host, $(ref), player, steps, setSteps(steps, index?) }                          */
  ns.osPage = (cfg) => function mount(container) {
    container.innerHTML = ns.localFrame(cfg);
    const host = container.querySelector('[data-ref="body"]');
    host.innerHTML = `
      <div class="sim-grid">
        <div class="stage-col">
          <div class="toolbar" data-ref="toolbar"></div>
          <div class="card stage os-stage" data-ref="stage"></div>
          ${cfg.player === false ? '' : '<div data-ref="player"></div>'}
          <div class="os-below" data-ref="below"></div>
          <section class="card about">
            <div class="about-idea"><h3>How it works</h3><ul>${cfg.idea.map((x) => `<li>${x}</li>`).join('')}</ul></div>
            <div class="about-props"><h3>Properties</h3><div class="props">${cfg.props.map(([k, v, n]) => `<div class="prop"><div class="k">${k}</div><div class="v">${v}</div>${n ? `<div class="n">${n}</div>` : ''}</div>`).join('')}</div>
              ${cfg.foot ? `<div class="props-foot">${cfg.foot}</div>` : ''}</div>
          </section>
        </div>
        <aside class="inspector">
          ${cfg.player === false ? '' : '<section class="card step-card" data-ref="step" aria-live="polite"></section>'}
          <div class="os-side" data-ref="side"></div>
        </aside>
      </div>`;
    const ctx = { host, steps: [], player: null, $: (r) => host.querySelector(`[data-ref="${r}"]`) };
    if (cfg.player !== false) {
      ctx.player = new ns.Player(ctx.$('player'), {
        speed: cfg.speed || 3,
        onRender: (i) => {
          const st = ctx.steps[i];
          if (!st) return;
          ctx.$('step').innerHTML = ns.stepCard(st.kind, st.badge, i, ctx.steps.length, st.title, st.body);
          cfg.render(st, i, ctx);
        },
      });
      ctx.setSteps = (steps, index = 0) => {
        ctx.steps = steps;
        ctx.player.pause();
        ctx.player.load(steps.length, Math.min(index, steps.length - 1));
      };
    }
    cfg.setup(ctx);
    return () => { if (ctx.player) ctx.player.destroy(); if (ctx.cleanup) ctx.cleanup(); };
  };

  /* ---------- editable number matrix ---------- */
  ns.numGrid = (host, o) => {
    host.innerHTML = `<div class="ngrid"><div class="ngrid-t">${o.title}</div>
      <table class="ngrid-table"><thead><tr><th></th>${o.colLabels.map((c) => `<th>${c}</th>`).join('')}</tr></thead>
      <tbody>${o.data.map((row, i) => `<tr><th>${o.rowLabels[i]}</th>${row.map((v, j) => `<td><input type="number" class="num-in" min="0" max="${o.max || 999}" value="${v}" data-i="${i}" data-j="${j}" aria-label="${o.title} ${o.rowLabels[i]} ${o.colLabels[j]}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    host.oninput = (e) => {
      const t = e.target;
      if (!t.classList.contains('num-in')) return;
      const v = Math.max(0, Math.min(o.max || 999, Math.round(+t.value) || 0));
      o.data[+t.dataset.i][+t.dataset.j] = v;
      o.onChange(o.data);
    };
  };

  ns.vecBox = (vec, labels, cls) => `<span class="vbox ${cls || ''}">${vec.map((v, i) => `<span><em>${labels[i]}</em>${v}</span>`).join('')}</span>`;

  /* ---------- concurrent-program interpreter ----------
   * spec: { procs:[{name, ops:[op], loop, maxIter}], sems:{name:initial}, vars:{}, schedule:[procIndex],
   *         mode:'rr'|'rand', weights:[], seed, max }
   * ops:  {src, down:'sem'} {src, up:'sem'} {src, run:(env, p) => 'text'} {src, sleepif:true} {src, wakeup:procIndex}
   * Returns a list of snapshots (one per executed line) ready for the Player.                  */
  ns.conc = (spec) => {
    const P = spec.procs.map((d, i) => ({ i, name: d.name, ops: d.ops, pc: 0, state: 'ready', blocked: null, loop: d.loop !== false, local: {}, iter: 0, maxIter: d.maxIter || Infinity }));
    const sems = {};
    Object.keys(spec.sems || {}).forEach((k) => { sems[k] = { v: spec.sems[k], q: [] }; });
    const vars = JSON.parse(JSON.stringify(spec.vars || {}));
    const env = { P, sems, vars, kind: null, badge: null };
    const steps = [];
    const copySems = () => Object.fromEntries(Object.entries(sems).map(([k, s]) => [k, { v: s.v, q: s.q.slice() }]));
    const snap = (kind, badge, title, body, who, line) => steps.push({
      kind, badge, title, body: `<p>${body}</p>`, who, line,
      procs: P.map((p) => ({ name: p.name, pc: p.pc, state: p.state, blocked: p.blocked, local: { ...p.local }, iter: p.iter })),
      sems: copySems(), vars: JSON.parse(JSON.stringify(vars)),
    });
    const advance = (p) => {
      p.pc++;
      if (p.pc >= p.ops.length) {
        p.iter++;
        if (p.iter >= p.maxIter || !p.loop) { p.state = 'done'; p.pc = p.ops.length - 1; } else p.pc = 0;
      }
    };
    // helpers for `run` ops: perform a semaphore up() or a sleep/wakeup wakeup() from inside a line of code
    env.up = (name) => {
      const s = sems[name];
      if (s.q.length) { const w = P[s.q.shift()]; w.state = 'ready'; w.blocked = null; advance(w); return w.name; }
      s.v++; return null;
    };
    env.wake = (i) => { const w = P[i]; if (w.state === 'sleeping') { w.state = 'ready'; advance(w); return true; } return false; };
    let seed = spec.seed || 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    let last = -1;
    const pick = (run, t) => {
      if (spec.schedule && t < spec.schedule.length && run.some((p) => p.i === spec.schedule[t])) return P[spec.schedule[t]];
      if (spec.mode === 'rand') {
        const w = run.map((p) => (spec.weights ? spec.weights[p.i] : 1));
        let r = rnd() * ns.sum(w);
        for (let k = 0; k < run.length; k++) { r -= w[k]; if (r <= 0) return run[k]; }
        return run[run.length - 1];
      }
      for (let d = 1; d <= P.length; d++) { const c = P[(last + d) % P.length]; if (run.includes(c)) return c; }
      return run[0];
    };

    snap('init', 'Start', spec.startTitle || 'Initial state', spec.startBody || 'Nothing has run yet. Press play or step with →.', -1, -1);
    const max = spec.max || 60;
    for (let t = 0; t < max; t++) {
      const run = P.filter((p) => p.state === 'ready');
      if (!run.length) {
        if (P.every((p) => p.state === 'done')) { snap('done', 'Finished', 'All processes finished', 'Every process has completed its work.', -1, -1); }
        else snap('fail', 'Deadlock', spec.deadlockTitle || 'Deadlock: nobody can run', spec.deadlockBody || 'Every process is blocked, waiting for something only another blocked process can provide. Nothing will ever wake them up.', -1, -1);
        return steps;
      }
      const p = pick(run, t);
      last = p.i;
      const op = p.ops[p.pc];
      const line = p.pc;
      const tag = `<b>${p.name}</b>`;
      if (op.down) {
        const s = sems[op.down];
        if (s.v > 0) { s.v--; advance(p); snap('expand', 'Run', `${p.name}: ${op.src}`, `${tag} calls <span class="mono">down(${op.down})</span>. The value was ${s.v + 1}, so it becomes <b>${s.v}</b> and ${p.name} carries on.`, p.i, line); }
        else { p.state = 'blocked'; p.blocked = op.down; s.q.push(p.i); snap('fail', 'Blocked', `${p.name}: ${op.src}`, `${tag} calls <span class="mono">down(${op.down})</span> but ${op.down} is <b>0</b>, so ${p.name} <b>blocks</b> (goes to sleep) in the queue of ${op.down}.`, p.i, line); }
      } else if (op.up) {
        const s = sems[op.up];
        if (s.q.length) {
          const w = P[s.q.shift()];
          w.state = 'ready'; w.blocked = null; advance(w); advance(p);
          snap('select', 'Wake', `${p.name}: ${op.src}`, `${tag} calls <span class="mono">up(${op.up})</span>. <b>${w.name}</b> was sleeping on ${op.up}, so it is woken and its <span class="mono">down</span> now completes (the value stays ${s.v}).`, p.i, line);
        } else { s.v++; advance(p); snap('expand', 'Run', `${p.name}: ${op.src}`, `${tag} calls <span class="mono">up(${op.up})</span>. Nobody is waiting, so ${op.up} goes from ${s.v - 1} to <b>${s.v}</b>.`, p.i, line); }
      } else if (op.sleepif) {
        if (p.local.flag) { p.state = 'sleeping'; snap('fail', 'Sleep', `${p.name}: ${op.src}`, `${tag} decided earlier that it must wait, so it calls <span class="mono">sleep()</span> and goes to sleep. Only a wakeup can start it again.`, p.i, line); }
        else { advance(p); snap('expand', 'Run', `${p.name}: ${op.src}`, `${tag} does not need to sleep, so it continues.`, p.i, line); }
      } else if (op.wakeup != null) {
        const w = P[op.wakeup];
        if (w.state === 'sleeping') { w.state = 'ready'; advance(w); advance(p); snap('select', 'Wake', `${p.name}: ${op.src}`, `${tag} sends a wakeup to <b>${w.name}</b>, which was asleep, so it wakes up.`, p.i, line); }
        else { advance(p); snap('fail', 'Lost', `${p.name}: ${op.src}`, `${tag} sends a wakeup to <b>${w.name}</b>, but ${w.name} is <b>not asleep yet</b>. The wakeup signal is <b>lost</b>: nothing remembers it.`, p.i, line); }
      } else {
        env.kind = null; env.badge = null;
        const text = op.run(env, p);
        advance(p);
        snap(env.kind || op.kind || 'expand', env.badge || op.badge || 'Run', `${p.name}: ${op.src}`, `${tag}: ${text}`, p.i, line);
      }
    }
    snap('done', 'Stopped', 'Stopped after a while', `The simulation was stopped after ${max} steps. No deadlock happened in this run.`, -1, -1);
    return steps;
  };
})(window.AlgoSim);
