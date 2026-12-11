/* Process synchronization: race condition, producer-consumer, lost wake-up, dining philosophers. */
(function (ns) {
  'use strict';

  const PARENT = 'Operating Systems';
  const CAT = 'Process Synchronization';
  const pc = (k) => `var(--p${k % 8})`;

  /* ---------- shared drawing: code listing with a pointer, process state ---------- */
  function codeCard(proc, ops, st, idx, color) {
    const p = st.procs[idx];
    const lines = ops.map((o, k) => {
      const cls = [];
      if (st.who === idx && st.line === k) cls.push('is-last');
      if (k === p.pc && p.state !== 'done') cls.push('is-next');
      return `<div class="cl ${cls.join(' ')}"><span class="ln">${k + 1}</span><code>${ns.esc(o.src)}</code></div>`;
    }).join('');
    const stl = { ready: ['ready', 'st-ready'], blocked: [`blocked on ${p.blocked}`, 'st-wait'], sleeping: ['asleep', 'st-wait'], done: ['finished', 'st-done'] }[p.state];
    return `<div class="proc-card"><div class="proc-head"><b style="color:${color}">${ns.esc(proc)}</b><span class="st ${stl[1]}">${stl[0]}</span></div><div class="code">${lines}</div></div>`;
  }
  function semCard(st, names) {
    return `<div class="sem-row">${names.map((n) => {
      const s = st.sems[n];
      return `<div class="sem${s.v === 0 ? ' is-zero' : ''}"><span class="sn">${n}</span><b class="mono">${s.v}</b>${s.q.length ? `<small>waiting: ${s.q.map((i) => st.procs[i].name).join(', ')}</small>` : ''}</div>`;
    }).join('')}</div>`;
  }

  /* =====================================================================
   *  Race condition and the critical section (print spooler)
   * ===================================================================== */
  function raceSteps(locked) {
    const mk = (name, file) => {
      const ops = [];
      if (locked) ops.push({ src: 'down(&mutex);   // enter critical region', down: 'mutex' });
      ops.push({ src: 'slot = in;', run: (e, p) => { p.local.slot = e.vars.in; return `reads the shared variable <span class="mono">in</span> = ${e.vars.in} and remembers it: slot = ${p.local.slot}.`; } });
      ops.push({ src: `spool[slot] = "${file}";`, run: (e, p) => { const old = e.vars.spool[p.local.slot]; e.vars.spool[p.local.slot] = file; return old ? `writes "${file}" into slot ${p.local.slot}. <b>It overwrites "${old}"!</b>` : `writes "${file}" into slot ${p.local.slot}.`; } });
      ops.push({ src: 'in = slot + 1;', run: (e, p) => { e.vars.in = p.local.slot + 1; return `sets <span class="mono">in</span> = ${e.vars.in}.`; } });
      if (locked) ops.push({ src: 'up(&mutex);     // leave critical region', up: 'mutex' });
      return { name, ops, loop: false };
    };
    const procs = [mk('A', 'fileA'), mk('B', 'fileB')];
    const steps = ns.conc({
      procs, sems: locked ? { mutex: 1 } : {}, vars: { in: 7, spool: { 4: 'abc', 5: 'prog.c', 6: 'prog.n' } },
      schedule: locked ? [0, 1, 0, 0, 0, 0, 1, 1, 1, 1] : [0, 1, 1, 1, 0, 0],
      startTitle: 'Two processes want to print',
      startBody: locked ? 'Process A and process B both add a file to the print spooler. This time the code is wrapped in <b>down(mutex) ... up(mutex)</b>, a critical region.' : 'Process A and process B both add a file to the print spooler. They share the variable <b>in</b> (the next free slot). There is <b>no lock</b>. Watch what a badly timed context switch does.',
    });
    const last = steps[steps.length - 1];
    const v = last.vars.spool;
    const lost = !Object.values(v).includes('fileA') || !Object.values(v).includes('fileB');
    steps[steps.length - 1] = { ...last, kind: lost ? 'fail' : 'done', badge: lost ? 'Race!' : 'Correct', title: lost ? 'Race condition: a file was lost' : 'Both files are in the spooler',
      body: lost ? '<p>Both processes read <b>in = 7</b> before either updated it. B wrote its file to slot 7, then A overwrote it. <b>fileB will never be printed.</b></p><p>The result depended on <b>exactly when</b> the context switch happened: that is a race condition.</p>' : '<p>The mutex let only one process be in the critical region at a time. A used slot 7, B waited, then B used slot 8. <b>No file was lost.</b></p>' };
    return { steps, procs };
  }

  ns.register({
    id: 'race-condition', name: 'Race Condition & Mutex', parent: PARENT, category: CAT,
    blurb: 'Two processes update shared data: the result depends on timing.',
    mount: ns.osPage({
      category: CAT, name: 'Race Condition & Critical Section',
      lede: 'A <b>race condition</b> happens when two processes read or write shared data and the result depends on <b>who runs precisely when</b>. A mutex around the <b>critical region</b> removes it.',
      idea: [
        'The print spooler has a shared pointer <b>in</b> to the next free slot. Process A and B each read it, write their file there and increase it.',
        'If a context switch comes <b>between reading and updating</b> in, both use the same slot and one file is lost.',
        'The part of the program that touches shared data is the <b>critical region</b>. The fix is <b>mutual exclusion</b>: only one process inside at a time.',
        'A <b>mutex</b> (a semaphore that starts at 1) does this: down() before the region, up() after it. The second process is blocked until the first leaves.',
      ],
      props: [['Problem', 'Race condition'], ['Fix', 'Mutual exclusion'], ['Tool', 'Mutex / semaphore'], ['Goal', '1 process', 'in the critical region']],
      speed: 2,
      setup(ctx) {
        const $ = ctx.$;
        let locked = false;
        $('toolbar').innerHTML = `<div class="seg" role="group" aria-label="Locking"><button type="button" data-l="0">No lock</button><button type="button" data-l="1">With mutex</button></div>`;
        const run = () => {
          $('toolbar').querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('is-active', (b.dataset.l === '1') === locked));
          const r = raceSteps(locked);
          ctx.procs = r.procs;
          ctx.setSteps(r.steps);
        };
        $('toolbar').querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => { locked = b.dataset.l === '1'; run(); }; });
        run();
      },
      render(st, i, ctx) {
        const slots = [4, 5, 6, 7, 8, 9];
        const rows = slots.map((s) => {
          const f = st.vars.spool[s];
          return `<div class="sp-slot${f ? ' filled' : ''}${s === st.vars.in ? ' is-in' : ''}"><span class="sn">${s}</span><b>${f || ''}</b>${s === st.vars.in ? '<em>in →</em>' : ''}</div>`;
        }).join('');
        ctx.$('stage').innerHTML = `<div class="race-layout"><div><div class="mx-lab">Spooler directory (shared)</div><div class="sp-col">${rows}</div></div>
          <div class="race-procs">${ctx.procs.map((p, k) => codeCard(p.name, p.ops, st, k, pc(k))).join('')}</div></div>
          ${st.sems.mutex ? `<div class="mx-lab" style="margin-top:12px">Semaphore</div>${semCard(st, ['mutex'])}` : ''}
          <div class="race-locals">${st.procs.map((p, k) => `<span class="stat"><span class="k">${p.name}.slot</span> <b class="mono">${p.local.slot === undefined ? '–' : p.local.slot}</b></span>`).join('')}</div>
          ${st.kind === 'fail' && st.badge === 'Race!' ? '<div class="verdict bad">fileB was overwritten and lost</div>' : st.badge === 'Correct' ? '<div class="verdict good">Both files safely queued</div>' : ''}`;
        void i;
      },
    }),
  });

  /* =====================================================================
   *  Producer-consumer with semaphores
   * ===================================================================== */
  function pcSteps(N, swap, sched, seed) {
    const producer = {
      name: 'Producer',
      ops: [
        { src: 'item = produce_item();', run: (e, p) => { p.local.item = ++e.vars.next; return `makes item <b>#${p.local.item}</b>.`; } },
        ...(swap
          ? [{ src: 'down(&mutex);   // swapped: mutex first!', down: 'mutex' }, { src: 'down(&empty);   // then empty', down: 'empty' }]
          : [{ src: 'down(&empty);   // a free slot?', down: 'empty' }, { src: 'down(&mutex);   // enter critical region', down: 'mutex' }]),
        { src: 'insert_item(item);', run: (e, p) => { e.vars.buf[e.vars.in] = p.local.item; const at = e.vars.in; e.vars.in = (e.vars.in + 1) % N; return `puts item #${p.local.item} into slot ${at}.`; } },
        { src: 'up(&mutex);     // leave critical region', up: 'mutex' },
        { src: 'up(&full);      // one more full slot', up: 'full' },
      ],
    };
    const consumer = {
      name: 'Consumer',
      ops: [
        { src: 'down(&full);    // an item to take?', down: 'full' },
        { src: 'down(&mutex);   // enter critical region', down: 'mutex' },
        { src: 'item = remove_item();', run: (e, p) => { const at = e.vars.out; p.local.item = e.vars.buf[at]; e.vars.buf[at] = null; e.vars.out = (e.vars.out + 1) % N; return `takes item <b>#${p.local.item}</b> out of slot ${at}.`; } },
        { src: 'up(&mutex);     // leave critical region', up: 'mutex' },
        { src: 'up(&empty);     // one more empty slot', up: 'empty' },
        { src: 'consume_item(item);', run: (e, p) => `uses item #${p.local.item}.` },
      ],
    };
    return { procs: [producer, consumer], steps: ns.conc({
      procs: [producer, consumer], sems: { mutex: 1, empty: N, full: 0 }, vars: { buf: Array(N).fill(null), in: 0, out: 0, next: 0 },
      mode: sched === 'alt' ? 'rr' : 'rand', weights: sched === 'prod' ? [4, 1] : sched === 'cons' ? [1, 4] : [1, 1], seed, max: 70,
      startTitle: `Bounded buffer with ${N} slots`,
      startBody: `The producer puts items into a buffer of ${N} slots, the consumer takes them out. Three semaphores guard it: <b>empty</b> counts free slots (starts at ${N}), <b>full</b> counts filled slots (starts at 0), <b>mutex</b> protects the buffer itself (starts at 1).`,
      deadlockTitle: swap ? 'Deadlock caused by swapping the two down() calls' : 'Deadlock', deadlockBody: swap ? '<p>The buffer is full. The producer already holds <b>mutex</b> and is blocked on <b>empty</b>. The consumer needs <b>mutex</b> to free a slot, but the producer holds it.</p><p>Each waits for the other forever. <b>The order of down() calls matters.</b></p>' : undefined,
    }) };
  }

  ns.register({
    id: 'producer-consumer', name: 'Producer-Consumer (Semaphores)', parent: PARENT, category: CAT,
    blurb: 'Bounded buffer solved with empty, full and mutex semaphores.',
    mount: ns.osPage({
      category: CAT, name: 'Producer-Consumer with Semaphores',
      lede: 'The <b>bounded-buffer problem</b>: a producer fills a buffer, a consumer empties it. Two counting semaphores and one mutex make them wait exactly when they must.',
      idea: [
        '<b>empty</b> counts free slots (starts at N). The producer must <b>down(empty)</b> before inserting, so it sleeps when the buffer is full.',
        '<b>full</b> counts filled slots (starts at 0). The consumer must <b>down(full)</b> before removing, so it sleeps when the buffer is empty.',
        '<b>mutex</b> (starts at 1) makes sure only one process touches the buffer at a time.',
        'Each <b>up()</b> wakes a sleeping process if there is one, otherwise it just increments.',
        '<b>Trap:</b> swap the two down() calls in the producer and the system can deadlock. Tick the box and let the producer run faster.',
      ],
      props: [['Semaphores', '3', 'empty, full, mutex'], ['Buffer', 'N slots'], ['Waits when', 'Full / empty'], ['Danger', 'Wrong order', 'can deadlock']],
      speed: 4,
      setup(ctx) {
        const $ = ctx.$;
        let N = 3, swap = false, sched = 'alt', seed = 7;
        $('toolbar').innerHTML = `
          <label class="field"><span>Scheduling</span><select class="select" data-ref="sch"><option value="alt">Take turns</option><option value="prod">Producer runs faster</option><option value="cons">Consumer runs faster</option><option value="rand">Random</option></select></label>
          <div class="field"><span>Slots</span><div class="stepper"><button type="button" data-ref="nm" aria-label="Fewer slots">−</button><b data-ref="nv">${N}</b><button type="button" data-ref="np" aria-label="More slots">+</button></div></div>
          <label class="switch" title="Put down(mutex) before down(empty) in the producer"><input type="checkbox" data-ref="sw"><span class="switch-track"></span>Swap the producer's two down()</label>
          <button class="btn" type="button" data-ref="rr">Another run</button>`;
        const run = () => { const r = pcSteps(N, swap, sched, seed); ctx.procs = r.procs; ctx.setSteps(r.steps); };
        $('sch').onchange = (e) => { sched = e.target.value; run(); };
        $('sw').onchange = (e) => { swap = e.target.checked; if (swap && sched === 'alt') { sched = 'prod'; $('sch').value = 'prod'; } run(); };
        const setN = (v) => { N = Math.max(2, Math.min(6, v)); $('nv').textContent = N; run(); };
        $('nm').onclick = () => setN(N - 1); $('np').onclick = () => setN(N + 1);
        $('rr').onclick = () => { seed = (seed * 31 + 11) % 9973; run(); };
        run();
      },
      render(st, i, ctx) {
        const N = st.vars.buf.length;
        const slots = st.vars.buf.map((v, k) => `<div class="bf-slot${v !== null ? ' filled' : ''}"><b>${v !== null ? '#' + v : ''}</b><small>${k}</small>${k === st.vars.in ? '<span class="ptr in">in</span>' : ''}${k === st.vars.out ? '<span class="ptr out">out</span>' : ''}</div>`).join('');
        ctx.$('stage').innerHTML = `
          <div class="mx-lab">Buffer (${N} slots)</div><div class="bf-row">${slots}</div>
          <div class="mx-lab" style="margin-top:12px">Semaphores</div>${semCard(st, ['empty', 'full', 'mutex'])}
          <div class="pc-pair">${ctx.procs.map((p, k) => codeCard(p.name, p.ops, st, k, pc(k === 0 ? 1 : 0))).join('')}</div>
          ${st.badge === 'Deadlock' ? '<div class="verdict bad">Deadlock: both processes are blocked</div>' : ''}`;
        void i;
      },
    }),
  });

  /* =====================================================================
   *  Sleep / wakeup and the lost wake-up
   * ===================================================================== */
  function lostSteps(N) {
    const check = (what, test) => ({ src: what, run: (e, p) => { p.local.flag = test(e.vars.count); return `checks the condition: <span class="mono">${what.replace('if ', '')}</span> is <b>${p.local.flag}</b>.`; } });
    const producer = {
      name: 'Producer',
      ops: [
        { src: 'item = produce_item();', run: (e, p) => { p.local.item = ++e.vars.next; return `makes item #${p.local.item}.`; } },
        check(`if (count == ${N})`, (c) => c === N),
        { src: '    sleep();', sleepif: true },
        { src: 'insert_item(item);', run: (e) => { e.vars.buf[e.vars.in] = ++e.vars.ins; e.vars.in = (e.vars.in + 1) % N; return 'puts the item into the buffer.'; } },
        { src: 'count = count + 1;', run: (e) => { e.vars.count++; return `count is now <b>${e.vars.count}</b>.`; } },
        { src: 'if (count == 1) wakeup(consumer);', run: (e) => {
          if (e.vars.count !== 1) return 'count is not 1, so no wakeup is sent.';
          if (e.wake(1)) return 'count is 1: sends <b>wakeup</b> to the consumer, which was asleep. It wakes up.';
          e.kind = 'fail'; e.badge = 'Lost';
          return 'count is 1: sends <b>wakeup</b> to the consumer, but the consumer is <b>not asleep yet</b> (it only checked the count). The wakeup is <b>lost</b>.';
        } },
      ],
    };
    const consumer = {
      name: 'Consumer',
      ops: [
        check('if (count == 0)', (c) => c === 0),
        { src: '    sleep();', sleepif: true },
        { src: 'item = remove_item();', run: (e) => { e.vars.buf[e.vars.out] = null; e.vars.out = (e.vars.out + 1) % N; return 'takes an item out of the buffer.'; } },
        { src: 'count = count - 1;', run: (e) => { e.vars.count--; return `count is now <b>${e.vars.count}</b>.`; } },
        { src: `if (count == ${N - 1}) wakeup(producer);`, run: (e) => { if (e.vars.count !== N - 1) return `count is not ${N - 1}, so no wakeup is sent.`; e.wake(0); return 'sends a wakeup to the producer.'; } },
        { src: 'consume_item(item);', run: () => 'uses the item.' },
      ],
    };
    return { procs: [producer, consumer], steps: ns.conc({
      procs: [producer, consumer], sems: {}, vars: { buf: Array(N).fill(null), in: 0, out: 0, count: 0, next: 0, ins: 0 },
      schedule: [1, 0, 0, 0, 0, 0, 0], mode: 'rr', max: 60,
      startTitle: 'Producer-consumer with sleep() and wakeup()',
      startBody: `The buffer is empty (count = 0). Instead of semaphores, the processes use <b>sleep()</b> and <b>wakeup()</b> and a shared <b>count</b>. The scheduler is about to make an unlucky context switch.`,
      deadlockTitle: 'Both processes sleep forever', deadlockBody: '<p>The consumer is asleep because its wakeup was lost. The producer filled the whole buffer and went to sleep too.</p><p>Nobody is left to send a wakeup. <b>The problem is the lost wake-up call.</b> Semaphores fix it because a semaphore remembers an up() that arrives early.</p>',
    }) };
  }

  ns.register({
    id: 'lost-wakeup', name: 'Sleep / Wakeup: Lost Wake-up', parent: PARENT, category: CAT,
    blurb: 'Why sleep() and wakeup() with a shared count are not enough.',
    mount: ns.osPage({
      category: CAT, name: 'The Lost Wake-up Problem',
      lede: 'The first attempt at producer-consumer uses <b>sleep()</b> and <b>wakeup()</b>. It looks right, but one badly timed context switch makes a wakeup <b>disappear</b> and both processes sleep forever.',
      idea: [
        'The consumer checks <span class="mono">if (count == 0)</span> and is switched out <b>before</b> it calls sleep().',
        'The producer adds an item and sends <b>wakeup(consumer)</b>. The consumer is not asleep, so the signal is <b>lost</b>.',
        'The consumer resumes, still believes count == 0, and goes to sleep. The producer fills the buffer and sleeps too.',
        'Both sleep forever. The checking and the sleeping must be <b>one indivisible action</b>: that is what a <b>semaphore</b> gives us.',
      ],
      props: [['Tools', 'sleep / wakeup'], ['Flaw', 'Lost wakeup'], ['Result', 'Deadlock'], ['Fix', 'Semaphores', 'remember the up()']],
      speed: 3,
      setup(ctx) { const r = lostSteps(3); ctx.procs = r.procs; ctx.setSteps(r.steps); },
      render(st, i, ctx) {
        const N = st.vars.buf.length;
        const slots = st.vars.buf.map((v, k) => `<div class="bf-slot${v !== null ? ' filled' : ''}"><b>${v !== null ? '■' : ''}</b><small>${k}</small></div>`).join('');
        ctx.$('stage').innerHTML = `
          <div class="mx-lab">Buffer (${N} slots) · shared variable <span class="mono">count</span> = <b class="mono">${st.vars.count}</b></div><div class="bf-row">${slots}</div>
          <div class="pc-pair">${ctx.procs.map((p, k) => codeCard(p.name, p.ops, st, k, pc(k === 0 ? 1 : 0))).join('')}</div>
          ${st.badge === 'Deadlock' ? '<div class="verdict bad">Both asleep: nobody can wake them</div>' : ''}`;
        void i;
      },
    }),
  });

  /* =====================================================================
   *  Dining philosophers
   * ===================================================================== */
  const NP = 5;
  const LEFT = (i) => (i + NP - 1) % NP, RIGHT = (i) => (i + 1) % NP;

  function philSteps(solution, sched, seed) {
    const procs = [];
    for (let i = 0; i < NP; i++) {
      let ops;
      if (!solution) {
        ops = [
          { src: 'think();', run: (e) => { e.vars.state[i] = 'thinking'; return 'is thinking.'; } },
          { src: '/* gets hungry */', run: (e) => { e.vars.state[i] = 'hungry'; return 'gets hungry.'; } },
          { src: `take_fork(${i});            // left fork`, down: `f${i}` },
          { src: `take_fork(${RIGHT(i)});            // right fork`, down: `f${RIGHT(i)}` },
          { src: 'eat();', run: (e) => { e.vars.state[i] = 'eating'; return 'has both forks and <b>eats</b>.'; } },
          { src: `put_fork(${i});`, up: `f${i}` },
          { src: `put_fork(${RIGHT(i)});`, up: `f${RIGHT(i)}` },
        ];
      } else {
        const test = (k, who) => (e) => {
          const s = e.vars.state;
          if (s[k] === 'hungry' && s[LEFT(k)] !== 'eating' && s[RIGHT(k)] !== 'eating') {
            s[k] = 'eating';
            const w = e.up(`s${k}`);
            return `test(${k}): P${k} is hungry and both neighbours are not eating, so it <b>may eat</b>: state = EATING, up(s[${k}])${w ? `, which wakes P${k}` : ''}.`;
          }
          return `test(${k}): P${k} ${s[k] !== 'hungry' ? 'is not hungry' : 'has a neighbour that is eating'}, so nothing changes.`;
        };
        ops = [
          { src: 'think();', run: (e) => { e.vars.state[i] = 'thinking'; return 'is thinking.'; } },
          { src: 'down(&mutex);          // take_forks', down: 'mutex' },
          { src: 'state[i] = HUNGRY;', run: (e) => { e.vars.state[i] = 'hungry'; return `records that P${i} is <b>hungry</b>.`; } },
          { src: 'test(i);               // try for 2 forks', run: test(i) },
          { src: 'up(&mutex);', up: 'mutex' },
          { src: 'down(&s[i]);            // block if no forks', down: `s${i}` },
          { src: 'eat();', run: () => 'is <b>eating</b> with both forks.' },
          { src: 'down(&mutex);          // put_forks', down: 'mutex' },
          { src: 'state[i] = THINKING;', run: (e) => { e.vars.state[i] = 'thinking'; return `P${i} is done eating: THINKING.`; } },
          { src: 'test(LEFT);', run: (e) => test(LEFT(i))(e) },
          { src: 'test(RIGHT);', run: (e) => test(RIGHT(i))(e) },
          { src: 'up(&mutex);', up: 'mutex' },
        ];
      }
      procs.push({ name: `P${i}`, ops });
    }
    const sems = {};
    if (solution) { sems.mutex = 1; for (let i = 0; i < NP; i++) sems[`s${i}`] = 0; } else for (let i = 0; i < NP; i++) sems[`f${i}`] = 1;
    const steps = ns.conc({
      procs, sems, vars: { state: Array(NP).fill('thinking') }, mode: sched === 'rr' ? 'rr' : 'rand', seed, max: solution ? 90 : 60,
      startTitle: solution ? 'Five philosophers, one state array' : 'Five philosophers, five forks',
      startBody: solution ? 'Each philosopher needs <b>two</b> forks. They only eat when <b>neither neighbour is eating</b>. A shared <b>state[]</b> array, one <b>mutex</b> and one semaphore <b>s[i]</b> per philosopher make this safe.' : 'Five philosophers sit at a round table with five forks. To eat, a philosopher takes the <b>left fork, then the right fork</b>. This is the slide\'s "non-solution".',
      deadlockTitle: 'Deadlock: everybody holds one fork', deadlockBody: '<p>Every philosopher picked up the <b>left fork</b> at about the same time. Each one now waits for the right fork, which is held by the neighbour.</p><p>This is a <b>circular wait</b>, so nobody can ever eat. This approach is a <b>non-solution</b>.</p>',
    });
    return { procs, steps };
  }

  ns.register({
    id: 'dining-philosophers', name: 'Dining Philosophers', parent: PARENT, category: CAT,
    blurb: 'Five philosophers, five forks: deadlock, and the semaphore solution.',
    mount: ns.osPage({
      category: CAT, name: 'Dining Philosophers',
      lede: 'Five philosophers share five forks and each needs <b>two</b> to eat. The obvious "left fork, then right fork" code can deadlock. A state array plus semaphores avoids it.',
      idea: [
        '<b>Naive version:</b> every philosopher does take_fork(left), take_fork(right). If all grab their left fork together, everyone waits for the right fork: <b>circular wait = deadlock</b>.',
        '<b>Slide solution:</b> keep <b>state[i]</b> = THINKING, HUNGRY or EATING. A philosopher may eat only if it is hungry and <b>neither neighbour is eating</b> (the test() function).',
        'A mutex protects state[]. Each philosopher has a semaphore <b>s[i]</b> so it can sleep until test() lets it eat.',
        'When a philosopher finishes, it tests its left and right neighbours: they may now be able to eat.',
        'The solution has no deadlock, but a philosopher can still <b>starve</b> if its neighbours keep taking turns.',
      ],
      props: [['Philosophers', '5'], ['Naive code', 'Deadlocks', 'circular wait'], ['Fix', 'state[] + test()'], ['Semaphores', 'mutex + s[i]']],
      speed: 4,
      setup(ctx) {
        const $ = ctx.$;
        let solution = false, sched = 'rr', seed = 3;
        $('toolbar').innerHTML = `
          <div class="seg" role="group" aria-label="Version"><button type="button" data-v="0">Naive (non-solution)</button><button type="button" data-v="1">Slide solution</button></div>
          <label class="field"><span>Scheduling</span><select class="select" data-ref="sch"><option value="rr">Take turns</option><option value="rand">Random</option></select></label>
          <button class="btn" type="button" data-ref="rr2">Another run</button>`;
        const run = () => {
          $('toolbar').querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('is-active', (b.dataset.v === '1') === solution));
          const r = philSteps(solution, sched, seed); ctx.procs = r.procs; ctx.solution = solution; ctx.setSteps(r.steps);
        };
        $('toolbar').querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { solution = b.dataset.v === '1'; run(); }; });
        $('sch').onchange = (e) => { sched = e.target.value; run(); };
        $('rr2').onclick = () => { seed = (seed * 31 + 11) % 9973; run(); };
        run();
      },
      render(st, i, ctx) {
        const sol = ctx.solution;
        const W = 360, H = 330, cx = W / 2, cy = H / 2, R = 108;
        const ang = (k) => -Math.PI / 2 + (k * 2 * Math.PI) / NP;
        const at = (a, r) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
        const owner = Array(NP).fill(-1);
        st.procs.forEach((p, k) => {
          if (!sol) { if (p.pc >= 3 && p.pc <= 5) owner[k] = k; if (p.pc >= 4 && p.pc <= 6) owner[RIGHT(k)] = k; }
          else if (st.vars.state[k] === 'eating') { owner[k] = k; owner[RIGHT(k)] = k; }
        });
        const forks = Array.from({ length: NP }, (_, f) => {
          const a = ang(f) - Math.PI / NP;
          const [x1, y1] = at(a, 44), [x2, y2] = at(a, owner[f] >= 0 ? 92 : 70);
          let ox = 0, oy = 0;
          if (owner[f] >= 0) { const [px, py] = at(ang(owner[f]), R); const [mx, my] = at(a, 92); ox = (px - mx) * 0.1; oy = (py - my) * 0.1; }
          return `<g class="fork${owner[f] >= 0 ? ' taken' : ''}"><line x1="${(x1 + ox).toFixed(1)}" y1="${(y1 + oy).toFixed(1)}" x2="${(x2 + ox).toFixed(1)}" y2="${(y2 + oy).toFixed(1)}"/><text x="${at(a, 36)[0].toFixed(1)}" y="${(at(a, 36)[1] + 4).toFixed(1)}" text-anchor="middle">f${f}</text></g>`;
        }).join('');
        const phils = Array.from({ length: NP }, (_, k) => {
          const [x, y] = at(ang(k), R);
          const s = st.vars.state[k];
          const blocked = st.procs[k].state === 'blocked';
          return `<g class="phil ${s}${blocked ? ' blocked' : ''}${st.who === k ? ' act' : ''}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="26"/><text x="${x.toFixed(1)}" y="${(y - 2).toFixed(1)}" text-anchor="middle" class="pn">P${k}</text><text x="${x.toFixed(1)}" y="${(y + 12).toFixed(1)}" text-anchor="middle" class="ps">${blocked ? 'waiting' : s}</text></g>`;
        }).join('');
        const semNames = sol ? ['mutex', ...Array.from({ length: NP }, (_, k) => `s${k}`)] : Array.from({ length: NP }, (_, k) => `f${k}`);
        const who = st.who >= 0 ? ctx.procs[st.who] : null;
        ctx.$('stage').innerHTML = `<div class="dp-layout"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Dining table"><circle cx="${cx}" cy="${cy}" r="62" class="dp-table"/>${forks}${phils}</svg>
          <div class="dp-side"><div class="mx-lab">${sol ? 'Semaphores' : 'Fork semaphores (1 = free)'}</div>${semCard(st, semNames)}
          ${who ? `<div class="mx-lab" style="margin-top:12px">Code run by ${who.name}</div>${codeCard(who.name, who.ops, st, st.who, pc(st.who))}` : '<p class="muted" style="margin-top:12px">Step forward to see the code each philosopher runs.</p>'}</div></div>
          ${st.badge === 'Deadlock' ? '<div class="verdict bad">Deadlock: circular wait for forks</div>' : ''}`;
        void i;
      },
    }),
  });
})(window.AlgoSim);
