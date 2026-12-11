/* Deadlock (OS Chapter 7): Banker's algorithm, deadlock detection, wait-for graph. */
(function (ns) {
  'use strict';

  const PARENT = 'Operating Systems';
  const CAT = 'Deadlock';
  const add = (a, b) => a.map((x, i) => x + b[i]);
  const le = (a, b) => a.every((x, i) => x <= b[i]);
  const pv = (v) => `(${v.join(', ')})`;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const RES = ['A', 'B', 'C', 'D'];

  /* ---------- presets ---------- */
  const SAFE_PRESETS = [
    { id: 'slide', name: 'Slide: 5 processes, A/B/C', res: ['A', 'B', 'C'],
      alloc: [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]],
      mx: [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]], avail: [3, 3, 2], req: { p: 1, v: [1, 0, 2] } },
    { id: 'safe1', name: 'Slide: one resource, safe', res: ['R'],
      alloc: [[2], [5], [3]], mx: [[6], [11], [5]], avail: [2], req: { p: 2, v: [1] } },
    { id: 'unsafe1', name: 'Slide: one resource, unsafe', res: ['R'],
      alloc: [[2], [5], [3]], mx: [[9], [11], [5]], avail: [2], req: { p: 2, v: [1] } },
  ];
  const DETECT_PRESETS = [
    { id: 'ok', name: 'Slide: no deadlock', res: ['A', 'B', 'C'],
      alloc: [[0, 1, 0], [2, 0, 0], [3, 0, 3], [2, 1, 1], [0, 0, 2]],
      mx: [[0, 0, 0], [2, 0, 2], [0, 0, 0], [1, 0, 0], [0, 0, 2]], avail: [0, 0, 0] },
    { id: 'dead', name: 'Slide: P2 asks for one more C', res: ['A', 'B', 'C'],
      alloc: [[0, 1, 0], [2, 0, 0], [3, 0, 3], [2, 1, 1], [0, 0, 2]],
      mx: [[0, 0, 0], [2, 0, 2], [0, 0, 1], [1, 0, 0], [0, 0, 2]], avail: [0, 0, 0] },
  ];

  /* ---------- the scan shared by the safety and detection algorithms ---------- */
  function scan(S, mode, push) {
    const n = S.alloc.length;
    const safe = mode === 'safe';
    const need = safe ? S.mx.map((r, i) => r.map((x, j) => x - S.alloc[i][j])) : S.mx;
    const nm = safe ? 'Need' : 'Request';
    let work = S.avail.slice();
    const finish = S.alloc.map((r) => (!safe && r.every((x) => x === 0)));
    const seq = [];
    const pName = (i) => `P${i}`;
    const frame = (o) => push({ mode, alloc: S.alloc, mx: S.mx, need, avail: S.avail, work: work.slice(), finish: finish.slice(), seq: seq.slice(), cur: -1, st: '', ...o });

    const idle = finish.map((f, i) => (f ? pName(i) : null)).filter(Boolean);
    frame({
      kind: 'init', badge: 'Start', title: safe ? 'Work = Available, Finish = false' : 'Work = Available, mark idle processes finished',
      body: safe
        ? `<p>Safety algorithm, step 1. <b>Work</b> starts as <b>Available</b> ${pv(S.avail)}. Every process starts with <b>Finish = false</b>.</p><p>Then we look for a process whose <b>Need ≤ Work</b>. If it can finish, it returns its Allocation to Work.</p>`
        : `<p>Detection algorithm, step 1. <b>Work</b> starts as <b>Available</b> ${pv(S.avail)}. Finish[i] is <b>false</b> if the process holds something, otherwise <b>true</b>.</p>${idle.length ? `<p>${idle.join(', ')} hold nothing (Allocation = 0), so they are marked finished at once. They cannot be part of a deadlock.</p>` : ''}<p>Then we look for a process whose <b>Request ≤ Work</b>.</p>`,
    });

    let progress = true;
    while (progress) {
      progress = false;
      for (let i = 0; i < n; i++) {
        if (finish[i]) continue;
        const bad = need[i].findIndex((x, j) => x > work[j]);
        if (bad < 0) {
          const before = work.slice();
          work = add(work, S.alloc[i]);
          finish[i] = true; seq.push(i); progress = true;
          frame({
            cur: i, st: 'ok', kind: 'expand', badge: 'Run', title: `${pName(i)} can finish`,
            body: `<p>${nm}<sub>${i}</sub> ${pv(need[i])} ≤ Work ${pv(before)}? <b>Yes.</b></p><p>${pName(i)} gets what it needs, finishes and gives back its Allocation ${pv(S.alloc[i])}.</p><p>Work = ${pv(before)} + ${pv(S.alloc[i])} = <b>${pv(work)}</b>. Finish[${i}] = true.</p>`,
          });
        } else {
          frame({
            cur: i, st: 'wait', kind: 'select', badge: 'Wait', title: `${pName(i)} has to wait`,
            body: `<p>${nm}<sub>${i}</sub> ${pv(need[i])} ≤ Work ${pv(work)}? <b>No</b>: resource ${S.res[bad]} needs ${need[i][bad]} but only ${work[bad]} is free.</p><p>${pName(i)} is skipped for now. We try it again after other processes have returned their resources.</p>`,
          });
        }
      }
    }

    const stuck = finish.map((f, i) => (f ? null : i)).filter((x) => x !== null);
    if (safe) {
      if (!stuck.length) frame({ kind: 'done', badge: 'Safe', title: 'Safe state', body: `<p>Finish[i] = true for every process, so the system is in a <b>safe state</b>.</p><p>Safe sequence: <b>&lt;${seq.map(pName).join(', ')}&gt;</b>. Running the processes in this order can never deadlock.</p>`, result: 'safe' });
      else frame({ kind: 'fail', badge: 'Unsafe', title: 'Unsafe state', body: `<p>No unfinished process has Need ≤ Work any more. ${stuck.map(pName).join(', ')} cannot be guaranteed to finish.</p><p>The state is <b>unsafe</b>. It is not yet a deadlock, but the system might reach one.</p>`, result: 'unsafe' });
    } else if (!stuck.length) {
      frame({ kind: 'done', badge: 'No deadlock', title: 'No deadlock', body: `<p>Finish[i] = true for every process. Order that worked: <b>&lt;${seq.map(pName).join(', ')}&gt;</b>.</p><p>So the system is <b>not deadlocked</b>.</p>`, result: 'ok' });
    } else {
      frame({ kind: 'fail', badge: 'Deadlock', title: 'Deadlock detected', body: `<p>${stuck.map(pName).join(', ')} still have Finish = false and none can proceed.</p><p>These processes are <b>deadlocked</b>: each one waits for resources held by another one in the group.</p>${seq.length ? `<p>${seq.map(pName).join(', ')} could finish and were reclaimed.</p>` : ''}`, result: 'deadlock', stuck });
    }
  }

  /* Resource-request algorithm for process p (Banker's) */
  function requestSteps(S, p, rq, push) {
    const need = S.mx.map((r, i) => r.map((x, j) => x - S.alloc[i][j]));
    const base = { mode: 'safe', alloc: S.alloc, mx: S.mx, need, avail: S.avail, work: S.avail.slice(), finish: S.alloc.map(() => false), seq: [], cur: p, st: 'req' };
    push({ ...base, kind: 'init', badge: 'Request', title: `P${p} requests ${pv(rq)}`, body: `<p>Resource-request algorithm. Should the system grant <b>Request<sub>${p}</sub> = ${pv(rq)}</b> to P${p}?</p><p>It is only granted if the state stays <b>safe</b> afterwards.</p>` });
    if (!le(rq, need[p])) {
      push({ ...base, kind: 'fail', badge: 'Error', title: 'Request exceeds the maximum claim', body: `<p>Step 1: Request ${pv(rq)} ≤ Need<sub>${p}</sub> ${pv(need[p])}? <b>No.</b></p><p>P${p} asks for more than it declared in Max. This is an error: the request is refused.</p>`, result: 'error' });
      return;
    }
    if (!le(rq, S.avail)) {
      push({ ...base, kind: 'fail', badge: 'Wait', title: 'Not enough available: P' + p + ' must wait', body: `<p>Step 1: Request ≤ Need? <b>Yes.</b></p><p>Step 2: Request ${pv(rq)} ≤ Available ${pv(S.avail)}? <b>No.</b></p><p>The resources are not free right now, so P${p} must wait.</p>`, result: 'wait' });
      return;
    }
    const S2 = clone(S);
    S2.avail = S.avail.map((x, j) => x - rq[j]);
    S2.alloc[p] = add(S.alloc[p], rq);
    const need2 = S2.mx.map((r, i) => r.map((x, j) => x - S2.alloc[i][j]));
    push({ ...base, alloc: S2.alloc, need: need2, avail: S2.avail, work: S2.avail.slice(), kind: 'expand', badge: 'Pretend', title: 'Pretend to allocate',
      body: `<p>Steps 1 and 2 pass: ${pv(rq)} ≤ Need ${pv(need[p])} and ≤ Available ${pv(S.avail)}.</p><p>Step 3: pretend to give the resources to P${p}:</p><p>Available = ${pv(S.avail)} − ${pv(rq)} = <b>${pv(S2.avail)}</b><br>Allocation<sub>${p}</sub> = ${pv(S.alloc[p])} + ${pv(rq)} = <b>${pv(S2.alloc[p])}</b><br>Need<sub>${p}</sub> = ${pv(need[p])} − ${pv(rq)} = <b>${pv(need2[p])}</b></p><p>Now run the safety algorithm on this new state.</p>` });
    const inner = [];
    scan(S2, 'safe', (o) => inner.push(o));
    inner.shift();
    inner.forEach((o) => push({ ...o, cur: o.cur }));
    const safe = inner[inner.length - 1].result === 'safe';
    push({ ...inner[inner.length - 1], alloc: safe ? S2.alloc : S.alloc, need: safe ? need2 : need, avail: safe ? S2.avail : S.avail, work: safe ? S2.avail : S.avail, finish: safe ? inner[inner.length - 1].finish : S.alloc.map(() => false), seq: [], cur: p, st: 'req',
      kind: safe ? 'done' : 'fail', badge: safe ? 'Granted' : 'Denied',
      title: safe ? `Grant the request: P${p} gets ${pv(rq)}` : `Refuse for now: P${p} must wait`,
      body: safe ? `<p>The pretend state is <b>safe</b>, so the resources are really allocated to P${p}.</p>` : `<p>The pretend state is <b>unsafe</b>, so the old state is <b>restored</b> and P${p} must wait.</p><p>Granting the request now could lead to a deadlock.</p>`, result: safe ? 'granted' : 'denied' });
  }

  /* ---------- the matrix page (Banker's safety / request, detection) ---------- */
  function matrixPage(cfg) {
    const detect = cfg.mode === 'detect';
    const presets = detect ? DETECT_PRESETS : SAFE_PRESETS;
    return ns.osPage({
      category: CAT, name: cfg.name, lede: cfg.lede, idea: cfg.idea, props: cfg.props, foot: cfg.foot, speed: 2,
      setup(ctx) {
        let S = clone(presets[0]);
        let mode = 'safety'; // safety | request  (banker only)
        let req = { p: 1, v: [1, 0, 2] };
        const $ = ctx.$;
        const warn = () => {
          if (detect) return '';
          const bad = [];
          S.mx.forEach((r, i) => { if (r.some((x, j) => x < S.alloc[i][j])) bad.push('P' + i); });
          return bad.length ? `<p class="os-warn">Max is smaller than Allocation for ${bad.join(', ')}. Max must be at least the current allocation.</p>` : '';
        };

        function toolbar() {
          $('toolbar').innerHTML = `
            <label class="field"><span>Example</span><select class="select" data-ref="preset">${presets.map((p) => `<option value="${p.id}"${p.id === S.id ? ' selected' : ''}>${p.name}</option>`).join('')}</select></label>
            <button class="btn" type="button" data-ref="random">Randomize</button>
            ${detect ? '' : `<span class="sep"></span><div class="seg" role="group" aria-label="What to run"><button type="button" data-m="safety" class="${mode === 'safety' ? 'is-active' : ''}">Safety check</button><button type="button" data-m="request" class="${mode === 'request' ? 'is-active' : ''}">Resource request</button></div>`}
            <span data-ref="reqbox"></span>`;
          $('preset').onchange = (e) => { S = clone(presets.find((p) => p.id === e.target.value)); if (S.req) req = clone(S.req); toolbar(); editors(); run(); };
          $('random').onclick = randomize;
          if (!detect) $('toolbar').querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { mode = b.dataset.m; toolbar(); run(); }; });
          reqBox();
        }
        function reqBox() {
          const box = $('reqbox');
          if (detect || mode !== 'request') { box.innerHTML = ''; return; }
          box.innerHTML = `<span class="field"><span>Process</span><select class="select" data-ref="rp">${S.alloc.map((_, i) => `<option value="${i}"${i === req.p ? ' selected' : ''}>P${i}</option>`).join('')}</select></span>
            <span class="field"><span>Request</span>${S.res.map((r, j) => `<label class="inl">${r}<input type="number" class="num-in" min="0" max="99" value="${req.v[j] || 0}" data-rj="${j}"></label>`).join('')}</span>`;
          $('rp').onchange = (e) => { req.p = +e.target.value; run(); };
          box.querySelectorAll('[data-rj]').forEach((inp) => { inp.oninput = () => { req.v[+inp.dataset.rj] = Math.max(0, Math.round(+inp.value) || 0); run(); }; });
        }
        function editors() {
          const rows = S.alloc.map((_, i) => 'P' + i);
          $('below').innerHTML = `<section class="card os-edit"><header class="card-head"><h3>Edit the snapshot</h3><span class="count">numbers are live: change one and the run restarts</span></header>
            <div class="ngrids"><div data-ref="gA"></div><div data-ref="gM"></div><div data-ref="gV"></div></div><div data-ref="warn"></div></section>`;
          ns.numGrid($('gA'), { title: 'Allocation', rowLabels: rows, colLabels: S.res, data: S.alloc, onChange: changed });
          ns.numGrid($('gM'), { title: detect ? 'Request' : 'Max', rowLabels: rows, colLabels: S.res, data: S.mx, onChange: changed });
          ns.numGrid($('gV'), { title: 'Available', rowLabels: [''], colLabels: S.res, data: [S.avail], onChange: (d) => { S.avail = d[0]; changed(); } });
          $('warn').innerHTML = warn();
        }
        function changed() { S.id = 'custom'; const sel = $('preset'); if (!sel.querySelector('[value="custom"]')) sel.insertAdjacentHTML('beforeend', '<option value="custom">Custom / random</option>'); sel.value = 'custom'; $('warn').innerHTML = warn(); run(); }
        function randomize() {
          const m = S.res.length, n = S.alloc.length;
          const r = (k) => Math.floor(Math.random() * k);
          S.id = 'custom';
          S.alloc = Array.from({ length: n }, () => Array.from({ length: m }, () => r(4)));
          if (detect) S.mx = Array.from({ length: n }, () => Array.from({ length: m }, () => (Math.random() < 0.55 ? 0 : r(3))));
          else S.mx = S.alloc.map((row) => row.map((a) => a + r(5)));
          S.avail = Array.from({ length: m }, () => r(4));
          toolbar(); editors(); run();
        }

        function run() {
          const steps = [];
          const push = (o) => steps.push({ res: S.res, ...o });
          if (detect) scan(S, 'detect', push);
          else if (mode === 'request') {
            const v = S.res.map((_, j) => req.v[j] || 0);
            if (req.p >= S.alloc.length) req.p = 0;
            requestSteps(S, req.p, v, push);
          } else scan(S, 'safe', push);
          ctx.setSteps(steps);
        }
        if (S.req) req = clone(S.req);
        toolbar(); editors(); run();
      },
      render(st, i, ctx) {
        const n = st.alloc.length;
        const lab = st.res;
        const head = (t) => `<th colspan="${lab.length}" class="grp">${t}</th>`;
        const cells = (v) => v.map((x) => `<td>${x}</td>`).join('');
        const detectMode = st.mode === 'detect';
        const rows = st.alloc.map((a, p) => {
          const cls = ['pr'];
          if (st.finish[p]) cls.push('is-done');
          if (p === st.cur) cls.push(st.st === 'ok' ? 'is-ok' : st.st === 'wait' ? 'is-wait' : 'is-cur');
          const stat = st.finish[p] ? '<span class="st st-done">finished</span>' : p === st.cur && st.st === 'wait' ? '<span class="st st-wait">waits</span>' : '<span class="st st-new">not finished</span>';
          return `<tr class="${cls.join(' ')}"><th>P${p}</th>${cells(a)}${detectMode ? '' : cells(st.mx[p])}${cells(st.need[p])}<td class="stc">${stat}</td></tr>`;
        }).join('');
        const finalBad = st.result === 'unsafe' || st.result === 'deadlock' || st.result === 'denied' || st.result === 'error' || st.result === 'wait';
        ctx.$('stage').innerHTML = `
          <div class="mx-top">
            <div class="mx-work"><span class="mx-lab">Work</span>${ns.vecBox(st.work, lab, 'big')}</div>
            <div class="mx-seq"><span class="mx-lab">${detectMode ? 'Order found' : 'Safe sequence'}</span>
              <span class="seqrow">${st.seq.length ? st.seq.map((p, k) => `${k ? '<b class="arrow">→</b>' : ''}<span class="seqchip">P${p}</span>`).join('') : '<em class="muted">none yet</em>'}</span></div>
          </div>
          <div class="table-scroll"><table class="ftable mx">
            <thead><tr><th rowspan="2">Process</th>${head('Allocation')}${detectMode ? '' : head('Max')}${head(detectMode ? 'Request' : 'Need')}<th rowspan="2">Status</th></tr>
            <tr>${Array(detectMode ? 2 : 3).fill(lab.map((r) => `<th class="rl">${r}</th>`).join('')).join('')}</tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          ${st.result ? `<div class="verdict ${finalBad ? 'bad' : 'good'}">${{ safe: 'Safe state', unsafe: 'Unsafe state', ok: 'No deadlock', deadlock: `Deadlock: ${(st.stuck || []).map((p) => 'P' + p).join(', ')}`, granted: 'Request granted', denied: 'Request denied (unsafe)', error: 'Error: exceeds Max claim', wait: 'Must wait: not available' }[st.result]}</div>` : ''}`;
        void n; void i;
      },
    });
  }

  ns.register({
    id: 'bankers', name: "Banker's Algorithm", parent: PARENT, category: CAT,
    blurb: 'Deadlock avoidance: grant a request only if the state stays safe.',
    mount: matrixPage({
      name: "Banker's Algorithm",
      lede: 'Deadlock <b>avoidance</b> for resources with several instances. Check whether a state is <b>safe</b>, and whether a request can be granted without leaving the safe zone.',
      mode: 'safe',
      idea: [
        'Each process declares its <b>Max</b> claim in advance. <b>Need = Max − Allocation</b>.',
        '<b>Safety algorithm:</b> start with Work = Available. Find an unfinished process with Need ≤ Work, let it finish, add its Allocation to Work, repeat.',
        'If every process can finish, the order found is a <b>safe sequence</b> and the state is <b>safe</b>.',
        '<b>Request algorithm:</b> check Request ≤ Need, then Request ≤ Available, then <i>pretend</i> to allocate and run the safety algorithm. Safe means grant. Unsafe means undo and wait.',
        'An unsafe state is not yet a deadlock; it only means a deadlock <i>might</i> happen.',
      ],
      props: [['Used for', 'Avoidance'], ['Instances', 'Multiple', 'one or many per type'], ['Needs', 'Max claims', 'declared in advance'], ['Cost', 'O(m × n²)', 'per safety check']],
      foot: 'n = processes, m = resource types · Need = Max − Allocation',
    }),
  });

  ns.register({
    id: 'deadlock-detect', name: 'Deadlock Detection', parent: PARENT, category: CAT,
    blurb: 'Find deadlocked processes when resources have several instances.',
    mount: matrixPage({
      name: 'Deadlock Detection',
      lede: 'Let the system enter a deadlock, then <b>detect</b> it. This is the Banker-style algorithm that uses the current <b>Request</b> matrix instead of Max.',
      mode: 'detect',
      idea: [
        'Work = Available. Finish[i] is false if Pi holds anything, true if its Allocation is all zeros.',
        'Find an unfinished Pi whose <b>Request ≤ Work</b>. Assume it finishes and returns its Allocation: Work = Work + Allocation.',
        'When no such process is left, every process with <b>Finish = false</b> is <b>deadlocked</b>.',
        'It is optimistic: a process that can run now is assumed to give its resources back soon.',
        'After detection the OS must <b>recover</b>: abort processes or preempt resources.',
      ],
      props: [['Used for', 'Detection'], ['Instances', 'Multiple'], ['Needs', 'Request matrix', 'what each process waits for now'], ['Cost', 'O(m × n²)']],
      foot: 'Compare with the wait-for graph, which only works for single-instance resources.',
    }),
  });

  /* ---------- wait-for graph ---------- */
  const WF_PRESETS = [
    { id: 'slide', name: 'Slide: wait-for graph (cycle)', n: 5, edges: [[1, 2], [2, 5], [2, 3], [2, 4], [3, 4], [4, 1]] },
    { id: 'nocycle', name: 'Same graph without P4 → P1', n: 5, edges: [[1, 2], [2, 5], [2, 3], [2, 4], [3, 4]] },
    { id: 'rag', name: 'Slide: RAG with a deadlock', n: 3, edges: [[1, 2], [2, 3], [3, 1], [3, 2]] },
  ];

  function wfSteps(n, edges) {
    const adj = Array.from({ length: n }, () => []);
    edges.forEach(([a, b]) => adj[a - 1].push(b - 1));
    adj.forEach((l) => l.sort((x, y) => x - y));
    const color = Array(n).fill(0); // 0 white, 1 gray (on the stack), 2 black
    const stack = [];
    const steps = [];
    let cycle = null;
    const snap = (o) => steps.push({ n, edges, color: color.slice(), stack: stack.slice(), cycle, edge: null, ...o });
    const P = (i) => `P${i + 1}`;
    snap({ kind: 'init', badge: 'Start', title: 'Search the wait-for graph for a cycle', body: '<p>Nodes are processes. An edge <b>Pi → Pj</b> means Pi is waiting for a resource held by Pj.</p><p>With one instance per resource, <b>a cycle means deadlock</b>. We look for one with depth-first search. White = unvisited, blue = on the DFS stack, green = fully explored.</p>' });
    function dfs(u) {
      color[u] = 1; stack.push(u);
      snap({ kind: 'select', badge: 'Visit', title: `Visit ${P(u)}`, body: `<p>Visit <b>${P(u)}</b> and push it on the stack. It waits for: ${adj[u].length ? adj[u].map(P).join(', ') : 'nobody'}.</p>`, cur: u });
      for (const v of adj[u]) {
        if (cycle) return;
        if (color[v] === 1) {
          cycle = stack.slice(stack.indexOf(v));
          snap({ kind: 'fail', badge: 'Cycle', title: 'Cycle found: deadlock!', edge: [u, v], cur: u,
            body: `<p>${P(u)} → ${P(v)} leads back to <b>${P(v)}</b>, which is still on the stack.</p><p>Cycle: <b>${cycle.concat(v).map(P).join(' → ')}</b>.</p><p>These processes wait for each other in a circle, so they are <b>deadlocked</b>.</p>` });
          return;
        }
        if (color[v] === 2) { snap({ kind: 'expand', badge: 'Skip', title: `${P(u)} → ${P(v)} already explored`, edge: [u, v], cur: u, body: `<p>${P(v)} was fully explored before and no cycle went through it. Skip this edge.</p>` }); continue; }
        snap({ kind: 'expand', badge: 'Edge', title: `Follow ${P(u)} → ${P(v)}`, edge: [u, v], cur: u, body: `<p>${P(v)} has not been visited yet. Go there.</p>` });
        dfs(v);
      }
      if (cycle) return;
      color[u] = 2; stack.pop();
      snap({ kind: 'done', badge: 'Done', title: `${P(u)} fully explored`, cur: u, body: `<p>All the edges of ${P(u)} are done and none closed a cycle. Pop it from the stack and mark it green.</p>` });
    }
    for (let s = 0; s < n && !cycle; s++) if (color[s] === 0) dfs(s);
    if (!cycle) snap({ kind: 'done', badge: 'No cycle', title: 'No cycle: no deadlock', body: '<p>The search finished without finding a back edge. The graph has <b>no cycle</b>, so there is <b>no deadlock</b>.</p>', final: true });
    return steps;
  }

  ns.register({
    id: 'wait-for-graph', name: 'Wait-for Graph', parent: PARENT, category: CAT,
    blurb: 'Single-instance detection: a cycle in the graph means deadlock.',
    mount: ns.osPage({
      category: CAT, name: 'Wait-for Graph',
      lede: 'When every resource has a <b>single instance</b>, deadlock detection is cycle detection. Collapse the resource-allocation graph into a graph of processes and run depth-first search.',
      idea: [
        'Remove the resource nodes from the resource-allocation graph. <b>Pi → Pj</b> if Pi waits for a resource that Pj holds.',
        'Periodically run a cycle-detection algorithm. A cycle means a <b>deadlock</b>.',
        'Cycle detection takes <b>O(n²)</b> operations, n = number of vertices.',
        'With <i>several</i> instances per resource a cycle only means a deadlock is <i>possible</i> (see the slide graph with a cycle but no deadlock). Use the detection algorithm instead.',
      ],
      props: [['Used for', 'Detection'], ['Instances', 'Single only'], ['Method', 'DFS cycle search'], ['Cost', 'O(n²)']],
      foot: 'Tick a box to add an edge: row waits for column.',
      setup(ctx) {
        let cur = clone(WF_PRESETS[0]);
        const $ = ctx.$;
        function toolbar() {
          $('toolbar').innerHTML = `<label class="field"><span>Example</span><select class="select" data-ref="preset">${WF_PRESETS.map((p) => `<option value="${p.id}"${p.id === cur.id ? ' selected' : ''}>${p.name}</option>`).join('')}${cur.id === 'custom' ? '<option value="custom" selected>Custom</option>' : ''}</select></label>`;
          $('preset').onchange = (e) => { cur = clone(WF_PRESETS.find((p) => p.id === e.target.value)); toolbar(); matrix(); run(); };
        }
        function matrix() {
          const has = (a, b) => cur.edges.some(([x, y]) => x === a && y === b);
          let h = '<section class="card os-edit"><header class="card-head"><h3>Edit the graph</h3><span class="count">row waits for column</span></header><table class="ngrid-table wf-grid"><thead><tr><th></th>';
          for (let j = 1; j <= cur.n; j++) h += `<th>P${j}</th>`;
          h += '</tr></thead><tbody>';
          for (let i = 1; i <= cur.n; i++) {
            h += `<tr><th>P${i}</th>`;
            for (let j = 1; j <= cur.n; j++) h += i === j ? '<td class="dim">–</td>' : `<td><input type="checkbox" data-a="${i}" data-b="${j}" aria-label="P${i} waits for P${j}"${has(i, j) ? ' checked' : ''}></td>`;
            h += '</tr>';
          }
          $('below').innerHTML = h + '</tbody></table></section>';
          $('below').onchange = (e) => {
            const t = e.target; if (!t.dataset.a) return;
            const a = +t.dataset.a, b = +t.dataset.b;
            cur.edges = cur.edges.filter(([x, y]) => !(x === a && y === b));
            if (t.checked) cur.edges.push([a, b]);
            cur.id = 'custom'; toolbar(); run();
          };
        }
        function run() { ctx.setSteps(wfSteps(cur.n, cur.edges)); }
        toolbar(); matrix(); run();
      },
      render(st, i, ctx) {
        const W = 560, H = 330, cx = W / 2, cy = H / 2 + 6, R = 118, r = 22;
        const pos = Array.from({ length: st.n }, (_, k) => { const a = -Math.PI / 2 + (k * 2 * Math.PI) / st.n; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
        const isCyc = (a, b) => st.cycle && st.cycle.some((u, k) => u === a - 1 && (st.cycle[(k + 1) % st.cycle.length] === b - 1));
        const cycClose = (a, b) => st.cycle && st.edge && a - 1 === st.edge[0] && b - 1 === st.edge[1];
        const has = (a, b) => st.edges.some(([x, y]) => x === a && y === b);
        const edges = st.edges.map(([a, b]) => {
          let [x1, y1] = pos[a - 1], [x2, y2] = pos[b - 1];
          const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
          const ux = dx / len, uy = dy / len;
          const off = has(b, a) ? 7 : 0, px = -uy * off, py = ux * off;
          x1 += ux * r + px; y1 += uy * r + py; x2 -= ux * (r + 4) - px; y2 -= uy * (r + 4) - py;
          const cur = st.edge && st.edge[0] === a - 1 && st.edge[1] === b - 1;
          const cls = isCyc(a, b) || cycClose(a, b) ? 'cyc' : cur ? 'cur' : '';
          return `<line class="wf-edge ${cls}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" marker-end="url(#wf-arrow${cls ? '-' + cls : ''})"/>`;
        }).join('');
        const nodes = pos.map(([x, y], k) => {
          const c = st.color[k];
          const cls = (st.cycle && st.cycle.includes(k) ? 'cyc ' : '') + (c === 1 ? 'gray' : c === 2 ? 'black' : '') + (st.cur === k ? ' cur' : '');
          return `<g class="wf-node ${cls}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/><text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}" text-anchor="middle">P${k + 1}</text></g>`;
        }).join('');
        const mk = (id, cl) => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="${cl}"/></marker>`;
        ctx.$('stage').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Wait-for graph"><defs>${mk('wf-arrow', 'wf-ah')}${mk('wf-arrow-cur', 'wf-ah cur')}${mk('wf-arrow-cyc', 'wf-ah cyc')}</defs>${edges}${nodes}</svg>
          <div class="os-strip"><span class="mx-lab">DFS stack</span><span class="seqrow">${st.stack.length ? st.stack.map((p, k) => `${k ? '<b class="arrow">→</b>' : ''}<span class="seqchip">P${p + 1}</span>`).join('') : '<em class="muted">empty</em>'}</span></div>
          ${st.cycle ? '<div class="verdict bad">Cycle = deadlock</div>' : st.final ? '<div class="verdict good">No cycle = no deadlock</div>' : ''}`;
        void i;
      },
    }),
  });
})(window.AlgoSim);
