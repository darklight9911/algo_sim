/* Memory management (OS Chapter 8) and virtual memory (OS Chapter 9). */
(function (ns) {
  'use strict';

  const PARENT = 'Operating Systems';
  const MM = 'Memory Management';
  const VM = 'Virtual Memory';
  const pcol = (k) => `var(--p${k % 8})`;

  /* =====================================================================
   *  Contiguous allocation: first-fit, best-fit, worst-fit
   * ===================================================================== */
  const SLIDE_BLOCKS = [50, 200, 70, 115, 15];
  const SLIDE_JOBS = [[100, 3], [10, 1], [35, 2], [15, 1], [23, 2], [6, 1], [25, 1], [55, 2], [88, 3], [100, 3]];
  const STRATS = {
    first: { name: 'First-fit', pick: (c) => c[0], text: 'the <b>first</b> hole (lowest block number) that is big enough' },
    best: { name: 'Best-fit', pick: (c, B) => c.reduce((a, b) => (B[b] < B[a] ? b : a)), text: 'the <b>smallest</b> hole that is big enough' },
    worst: { name: 'Worst-fit', pick: (c, B) => c.reduce((a, b) => (B[b] > B[a] ? b : a)), text: 'the <b>largest</b> hole' },
  };

  function fitSim(blocks, jobs, strat) {
    const S = STRATS[strat];
    const nb = blocks.length, big = Math.max(...blocks);
    const occ = Array(nb).fill(-1);
    const start = Array(jobs.length).fill(0);
    let waiting = jobs.map((_, i) => i);
    const running = [];
    const steps = [];
    const rejected = [];
    let turn = 0, failed = 0;
    const J = (j) => `J${j + 1}`, B = (b) => `B${b + 1}`;
    const snap = (o) => steps.push({ blocks, jobs, turn, occ: occ.slice(), waiting: waiting.slice(), rejected: rejected.slice(), cand: [], chosen: -1, job: -1, failed, ...o });
    snap({ kind: 'init', badge: 'Start', title: `${S.name}: ${blocks.length} blocks, ${jobs.length} jobs`, body: `<p>Memory is a row of fixed blocks. Each job needs one block that is <b>at least as big</b> as the job. ${S.name} chooses ${S.text}.</p><p>Time moves in <b>turns</b>. A job stays in memory for its turnaround time, then its block becomes free again. Jobs that find no block wait for the next turn.</p>` });
    while ((waiting.length || running.length) && turn < 100) {
      turn++;
      const out = running.filter((j) => start[j] + jobs[j].ta <= turn);
      out.forEach((j) => { occ[occ.indexOf(j)] = -1; running.splice(running.indexOf(j), 1); });
      if (!waiting.length && !running.length) { turn--; break; } // everything finished at the end of the previous turn
      snap({ kind: 'select', badge: `Turn ${turn}`, title: `Turn ${turn} begins`, body: out.length ? `<p>${out.map(J).join(', ')} finished, so ${out.length > 1 ? 'their blocks are' : 'its block is'} free again.</p>` : '<p>Nobody has finished yet. Waiting jobs are tried in order.</p>' });
      for (const j of waiting.slice()) {
        const sz = jobs[j].size;
        if (sz > big) {
          rejected.push(j); waiting = waiting.filter((x) => x !== j);
          snap({ kind: 'fail', badge: 'Too big', title: `${J(j)} (${sz}k) can never fit`, job: j, body: `<p>${J(j)} needs ${sz}k but the biggest block is only ${big}k. It will never fit, so it is rejected.</p>` });
          continue;
        }
        const cand = [];
        for (let b = 0; b < nb; b++) if (occ[b] < 0 && blocks[b] >= sz) cand.push(b);
        if (!cand.length) {
          failed++;
          const free = blocks.reduce((a, s, b) => a + (occ[b] < 0 ? s : 0), 0);
          snap({ kind: 'fail', badge: 'Waits', title: `${J(j)} (${sz}k) has to wait`, job: j, body: `<p>No free block is ${sz}k or bigger.</p>${free >= sz ? `<p><b>External fragmentation:</b> the free blocks add up to ${free}k, which is enough, but the space is split into separate pieces.</p>` : ''}` });
          continue;
        }
        const b = S.pick(cand, blocks);
        occ[b] = j; start[j] = turn; running.push(j); waiting = waiting.filter((x) => x !== j);
        snap({ kind: 'expand', badge: 'Place', title: `${J(j)} (${sz}k) → ${B(b)} (${blocks[b]}k)`, job: j, cand, chosen: b,
          body: `<p>Free blocks that are big enough: ${cand.map((c) => `${B(c)} (${blocks[c]}k)`).join(', ')}.</p><p>${S.name} takes ${S.text}: <b>${B(b)}</b>.</p><p>${J(j)} stays for ${jobs[j].ta} turn${jobs[j].ta > 1 ? 's' : ''}. Internal fragmentation: ${blocks[b]}k − ${sz}k = <b>${blocks[b] - sz}k</b> wasted inside the block.</p>` });
      }
    }
    snap({ kind: 'done', badge: 'Finished', title: `All jobs done after ${turn} turns`, body: `<p>The last job finished after <b>${turn}</b> turns. ${failed} time${failed === 1 ? '' : 's'} a job had to wait because no block fitted.</p>${rejected.length ? `<p>${rejected.map(J).join(', ')} never fitted.</p>` : ''}`, final: true });
    return { steps, turns: turn, failed };
  }

  function fitPage(strat) {
    const S = STRATS[strat];
    return ns.osPage({
      category: MM, name: `${S.name} Allocation`,
      lede: `Dynamic storage allocation: a job arrives and the OS must pick a free hole. ${S.name} picks ${S.text}.`,
      idea: [
        'First-fit: take the first hole that is big enough. It is the <b>fastest</b> search.',
        'Best-fit: take the smallest hole that is big enough. It leaves the smallest leftover hole but must search the whole list.',
        'Worst-fit: take the largest hole, hoping the leftover is big enough to be useful. It must also search the whole list.',
        'First-fit and best-fit are usually better than worst-fit in speed and in memory use.',
        '<b>Internal fragmentation</b> is wasted space inside a block. <b>External fragmentation</b> is free memory that is split into pieces too small to use. Compaction or paging fixes it.',
      ],
      props: [['Search', strat === 'first' ? 'Stops early' : 'Whole list'], ['Leftover hole', strat === 'best' ? 'Smallest' : strat === 'worst' ? 'Largest' : 'Any'], ['Fragmentation', 'External', 'also internal in fixed blocks'], ['Slide example', '10 jobs', '5 blocks: 50k 200k 70k 115k 15k']],
      foot: 'Job J: size in k and how many turns it stays in memory.',
      speed: 3,
      setup(ctx) {
        const $ = ctx.$;
        let blocks = SLIDE_BLOCKS.slice(), jobs = SLIDE_JOBS.map(([size, ta]) => ({ size, ta }));
        $('toolbar').innerHTML = `
          <label class="field"><span>Blocks (k)</span><input class="txt" data-ref="blocks" value="${blocks.join(', ')}" size="22" aria-label="Block sizes"></label>
          <label class="field"><span>Jobs (size:turns)</span><input class="txt" data-ref="jobs" value="${SLIDE_JOBS.map((j) => j.join(':')).join(', ')}" size="44" aria-label="Jobs"></label>
          <button class="btn" type="button" data-ref="reset">Slide example</button>`;
        const read = () => {
          const b = ns.parseNums($('blocks').value).filter((x) => x > 0);
          const j = $('jobs').value.split(/[,;]+/).map((t) => t.trim()).filter(Boolean).map((t) => { const [s, a] = t.split(':').map(Number); return { size: s, ta: a >= 1 ? Math.round(a) : 1 }; }).filter((x) => x.size > 0);
          if (b.length && j.length) { blocks = b; jobs = j; run(); }
        };
        $('blocks').onchange = read; $('jobs').onchange = read;
        $('reset').onclick = () => { $('blocks').value = SLIDE_BLOCKS.join(', '); $('jobs').value = SLIDE_JOBS.map((j) => j.join(':')).join(', '); read(); };
        function run() {
          ctx.setSteps(fitSim(blocks, jobs, strat).steps);
          const rows = Object.keys(STRATS).map((k) => ({ k, ...fitSim(blocks, jobs, k) }));
          const best = Math.min(...rows.map((r) => r.turns));
          $('below').innerHTML = `<section class="card"><header class="card-head"><h3>Same jobs, three strategies</h3><span class="count">fewer turns is better</span></header>
            <div class="table-scroll"><table class="ftable"><thead><tr><th>Strategy</th><th>Turns to finish</th><th>Times a job had to wait</th></tr></thead><tbody>
            ${rows.map((r) => `<tr class="${r.k === strat ? 'is-top' : ''}"><td><a class="name" href="#/${r.k}-fit">${STRATS[r.k].name}</a></td><td class="${r.turns === best ? 'f' : ''}">${r.turns}</td><td>${r.failed}</td></tr>`).join('')}
            </tbody></table></div></section>`;
        }
        run();
      },
      render(st, i, ctx) {
        const max = Math.max(...st.blocks);
        const rows = st.blocks.map((size, b) => {
          const j = st.occ[b];
          const cls = ['fit-row'];
          if (st.cand.includes(b)) cls.push('is-cand');
          if (st.chosen === b) cls.push('is-pick');
          const inner = j >= 0
            ? `<div class="fit-used" style="width:${(st.jobs[j].size / size) * 100}%;background:${pcol(j)}">J${j + 1} · ${st.jobs[j].size}k</div><div class="fit-frag">${size - st.jobs[j].size ? `${size - st.jobs[j].size}k wasted` : ''}</div>`
            : '<div class="fit-free">free</div>';
          return `<div class="${cls.join(' ')}"><div class="fit-name">B${b + 1}<small>${size}k</small></div><div class="fit-track"><div class="fit-bar" style="width:${(size / max) * 100}%">${inner}</div></div></div>`;
        }).join('');
        const usedJobs = st.occ.filter((x) => x >= 0);
        const waste = st.occ.reduce((a, j, b) => a + (j >= 0 ? st.blocks[b] - st.jobs[j].size : 0), 0);
        const free = st.occ.reduce((a, j, b) => a + (j < 0 ? st.blocks[b] : 0), 0);
        ctx.$('stage').innerHTML = `<div class="fit-turn mono">Turn <b>${st.turn}</b></div><div class="fit-rows">${rows}</div>`;
        ctx.$('side').innerHTML = `
          <section class="card"><header class="card-head"><h3>Waiting jobs</h3><span class="count">${st.waiting.length}</span></header>
            <div class="chips">${st.waiting.length ? st.waiting.map((j) => `<span class="chip${st.job === j ? ' is-last' : ''}"><i style="color:${pcol(j)}">J${j + 1}</i>${st.jobs[j].size}k</span>`).join('') : '<span class="empty">none</span>'}</div></section>
          <section class="card"><header class="card-head"><h3>Memory now</h3></header><div class="stats">
            <div class="stat"><div class="k">Jobs in memory</div><div class="v mono">${usedJobs.length}</div></div>
            <div class="stat"><div class="k">Free memory</div><div class="v mono">${free}k</div></div>
            <div class="stat"><div class="k">Internal waste</div><div class="v mono">${waste}k</div></div>
            <div class="stat"><div class="k">Waits so far</div><div class="v mono">${st.failed}</div></div></div></section>`;
        void i;
      },
    });
  }
  [['first', 'First-fit Allocation'], ['best', 'Best-fit Allocation'], ['worst', 'Worst-fit Allocation']].forEach(([k, name]) => {
    ns.register({ id: `${k}-fit`, name, parent: PARENT, category: MM, blurb: `Place each job in ${STRATS[k].text.replace(/<\/?b>/g, '')}.`, mount: fitPage(k) });
  });

  /* =====================================================================
   *  Segmentation: <segment, offset> to physical address
   * ===================================================================== */
  const SEG_TABLE = [[1000, 1400], [400, 6300], [400, 4300], [1100, 3200], [1000, 4700]]; // [limit, base]
  const SEG_NAMES = ['subroutine', 'sqrt', 'main program', 'stack', 'symbol table'];

  function segSteps(table, s, d) {
    const steps = [];
    const n = table.length;
    const mk = (o) => steps.push({ table, s, d, ...o });
    mk({ phase: 0, kind: 'init', badge: 'Start', title: `Logical address <${s}, ${d}>`, body: `<p>The CPU produces a two-part logical address: <b>segment number s = ${s}</b> and <b>offset d = ${d}</b>.</p><p>The segment table has ${n} entries, so the <b>STLR</b> (segment-table length register) is ${n}.</p>` });
    if (s >= n) {
      mk({ phase: 1, kind: 'fail', badge: 'Trap', title: `Segment ${s} does not exist`, body: `<p>Check: s &lt; STLR? ${s} &lt; ${n}? <b>No.</b></p><p>The program used a segment that is not in its table. The hardware traps to the OS: <b>addressing error</b>.</p>`, result: 'trap' });
      return steps;
    }
    mk({ phase: 1, kind: 'select', badge: 'Check s', title: `Segment ${s} is legal`, body: `<p>Check: s &lt; STLR? ${s} &lt; ${n}? <b>Yes.</b> Segment ${s} exists.</p>` });
    const [limit, base] = table[s];
    mk({ phase: 2, kind: 'expand', badge: 'Lookup', title: `Read entry ${s} of the segment table`, body: `<p>Segment table[${s}] says: <b>limit = ${limit}</b> (length of the segment) and <b>base = ${base}</b> (where it starts in physical memory).</p>` });
    if (d >= limit) {
      mk({ phase: 3, kind: 'fail', badge: 'Trap', title: `Offset ${d} is past the end`, body: `<p>Check: d &lt; limit? ${d} &lt; ${limit}? <b>No.</b></p><p>Segment ${s} is only ${limit} bytes long. The access would reach into someone else's memory, so the hardware traps: <b>addressing error</b>.</p>`, result: 'trap' });
      return steps;
    }
    mk({ phase: 3, kind: 'select', badge: 'Check d', title: 'Offset is inside the segment', body: `<p>Check: d &lt; limit? ${d} &lt; ${limit}? <b>Yes.</b> The byte is inside the segment.</p>` });
    mk({ phase: 4, kind: 'done', badge: 'Done', title: `Physical address = ${base + d}`, body: `<p>Physical address = base + d = ${base} + ${d} = <b>${base + d}</b>.</p>`, result: 'ok', phys: base + d });
    return steps;
  }

  ns.register({
    id: 'segmentation', name: 'Segmentation', parent: PARENT, category: MM,
    blurb: 'Translate <segment, offset> with a segment table (base + limit).',
    mount: ns.osPage({
      category: MM, name: 'Segmentation',
      lede: 'A program is a collection of <b>segments</b> (main program, stack, symbol table, ...). The logical address is a pair <span class="mono">&lt;segment, offset&gt;</span>, translated with a segment table.',
      idea: [
        'Each segment table entry has a <b>base</b> (start in physical memory) and a <b>limit</b> (length of the segment).',
        'The hardware first checks <b>s &lt; STLR</b>, then <b>d &lt; limit</b>. If either fails, it traps to the OS.',
        'Physical address = <b>base + d</b>.',
        'Segments have different lengths, so allocation is a dynamic storage-allocation problem (first-fit, best-fit, ...), and external fragmentation can occur.',
        'Entries also carry a validation bit and read / write / execute bits, so protection and sharing work per segment.',
      ],
      props: [['Address', '⟨s, d⟩', 'two parts'], ['Registers', 'STBR, STLR', 'table base and length'], ['Fragmentation', 'External'], ['Protection', 'Per segment', 'valid bit + rwx bits']],
      foot: 'Example: Figure 8.9 of the textbook (5 segments).',
      speed: 2,
      setup(ctx) {
        const $ = ctx.$;
        let table = SEG_TABLE.map((r) => r.slice());
        const EXAMPLES = [['2:53', 'Segment 2, byte 53'], ['3:852', 'Segment 3, byte 852'], ['0:1222', 'Segment 0, byte 1222 (too long)'], ['6:10', 'Segment 6 (does not exist)']];
        let s = 2, d = 53;
        $('toolbar').innerHTML = `
          <label class="field"><span>Example</span><select class="select" data-ref="ex">${EXAMPLES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}<option value="custom">Custom</option></select></label>
          <label class="field"><span>s</span><input type="number" class="num-in" min="0" max="9" value="${s}" data-ref="s" aria-label="Segment number"></label>
          <label class="field"><span>d</span><input type="number" class="num-in wide" min="0" max="99999" value="${d}" data-ref="d" aria-label="Offset"></label>`;
        $('ex').onchange = (e) => { if (e.target.value === 'custom') return; [s, d] = e.target.value.split(':').map(Number); $('s').value = s; $('d').value = d; run(); };
        $('s').oninput = () => { s = Math.max(0, Math.round(+$('s').value) || 0); $('ex').value = 'custom'; run(); };
        $('d').oninput = () => { d = Math.max(0, Math.round(+$('d').value) || 0); $('ex').value = 'custom'; run(); };
        $('below').innerHTML = '<section class="card os-edit"><header class="card-head"><h3>Segment table</h3><span class="count">edit limit and base</span></header><div data-ref="grid"></div></section>';
        ns.numGrid($('grid'), { title: '', rowLabels: table.map((_, k) => `${k}`), colLabels: ['limit', 'base'], data: table, max: 99999, onChange: () => run() });
        function run() { ctx.setSteps(segSteps(table.map((r) => r.slice()), s, d)); }
        run();
      },
      render(st, i, ctx) {
        const top = Math.max(...st.table.map(([l, b]) => b + l));
        const Hpx = 380, sc = Hpx / top;
        const segs = st.table.map(([l, b], k) => `<div class="seg-box${st.phase >= 2 && st.s === k ? ' is-hit' : ''}" style="top:${(b * sc).toFixed(1)}px;height:${Math.max(18, l * sc).toFixed(1)}px"><span>S${k}</span></div>`).join('');
        const ticks = [0, ...st.table.flatMap(([l, b]) => [b, b + l])].filter((v, k, a) => a.indexOf(v) === k).sort((a, b) => a - b);
        const tickHtml = ticks.map((v) => `<div class="seg-tick" style="top:${(v * sc).toFixed(1)}px"><span>${v}</span></div>`).join('');
        const mark = st.result === 'ok' ? `<div class="seg-mark" style="top:${(st.phys * sc).toFixed(1)}px"><span>${st.phys}</span></div>` : '';
        const rows = st.table.map(([l, b], k) => `<tr class="${st.phase >= 2 && st.s === k ? 'is-next' : ''}"><td class="pos">${k}</td><td>${SEG_NAMES[k] || ''}</td><td>${l}</td><td>${b}</td></tr>`).join('');
        const flag = (p, ok) => (st.phase >= p ? `<span class="st ${ok ? 'st-done' : 'st-wait'}">${ok ? '✓ pass' : '✗ trap'}</span>` : '');
        const sOk = st.s < st.table.length;
        const dOk = sOk && st.d < st.table[st.s][0];
        ctx.$('stage').innerHTML = `
          <div class="seg-layout">
            <div class="seg-left">
              <div class="seg-cpu"><div class="mx-lab">Logical address from CPU</div><div class="seg-addr"><span class="${st.phase === 0 || st.phase === 1 ? 'is-hot' : ''}"><em>s</em>${st.s}</span><span class="${st.phase === 3 ? 'is-hot' : ''}"><em>d</em>${st.d}</span></div></div>
              <div class="seg-checks"><div>1. s &lt; STLR (${st.table.length}) ${flag(1, sOk)}</div><div>2. d &lt; limit ${sOk && st.phase >= 2 ? `(${st.table[st.s][0]})` : ''} ${sOk ? flag(3, dOk) : ''}</div><div>3. base + d ${st.result === 'ok' ? `= ${st.table[st.s][1]} + ${st.d} = <b>${st.phys}</b>` : ''}</div></div>
              <table class="ftable seg-table"><thead><tr><th class="pos">s</th><th>segment</th><th>limit</th><th>base</th></tr></thead><tbody>${rows}</tbody></table>
              ${st.result === 'trap' ? '<div class="verdict bad">Trap: addressing error</div>' : st.result === 'ok' ? `<div class="verdict good">Physical address ${st.phys}</div>` : ''}
            </div>
            <div class="seg-phys"><div class="mx-lab">Physical memory</div><div class="seg-col" style="height:${Hpx}px">${tickHtml}${segs}${mark}</div></div>
          </div>`;
        void i;
      },
    }),
  });

  /* =====================================================================
   *  Page replacement: FIFO, Optimal, LRU
   * ===================================================================== */
  const REF_SLIDE = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
  const REF_BELADY = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];

  function replSim(algo, refs, nf) {
    const frames = Array(nf).fill(null), loaded = Array(nf).fill(-1), last = {};
    const cols = [];
    const steps = [];
    let faults = 0, hits = 0;
    const nextUse = (p, i) => { for (let j = i + 1; j < refs.length; j++) if (refs[j] === p) return j; return Infinity; };
    const NAME = { fifo: 'FIFO', opt: 'Optimal', lru: 'LRU' }[algo];
    const metric = (slot, i) => (algo === 'fifo' ? loaded[slot] : algo === 'lru' ? last[frames[slot]] : nextUse(frames[slot], i));
    const snap = (o) => steps.push({ algo, refs, nf, cols, upto: cols.length, frames: frames.slice(), faults, hits, ...o });
    snap({ kind: 'init', badge: 'Start', title: `${NAME} with ${nf} frame${nf > 1 ? 's' : ''}`, body: `<p>Reference string: ${refs.join(', ')}.</p><p>Every page that is not in a frame causes a <b>page fault</b>. When all frames are full, ${algo === 'fifo' ? 'FIFO replaces the page that has been in memory the <b>longest</b>' : algo === 'lru' ? 'LRU replaces the page that was <b>used least recently</b> (longest time since last use)' : 'Optimal replaces the page that will <b>not be used for the longest time</b> in the future'}.</p>` });
    refs.forEach((p, i) => {
      const at = frames.indexOf(p);
      if (at >= 0) {
        hits++; last[p] = i;
        cols.push({ p, frames: frames.slice(), fault: false });
        snap({ kind: 'done', badge: 'Hit', title: `Page ${p}: already in memory`, i, slot: at, hit: true,
          body: `<p>Reference #${i + 1} is page <b>${p}</b>. It is in a frame, so there is no page fault.</p>${algo === 'lru' ? `<p>LRU records that page ${p} was just used (time ${i + 1}).</p>` : algo === 'fifo' ? '<p>FIFO does not care about reuse: the page keeps its place in the queue.</p>' : ''}`, table: table(i) });
        return;
      }
      faults++;
      let slot = frames.indexOf(null), victim = null, why = '';
      const tb = table(i);
      if (slot < 0) {
        if (algo === 'fifo') slot = loaded.indexOf(Math.min(...loaded));
        else if (algo === 'lru') { const m = frames.map((_, k) => last[frames[k]]); slot = m.indexOf(Math.min(...m)); }
        else { const m = frames.map((_, k) => nextUse(frames[k], i)); slot = m.indexOf(Math.max(...m)); }
        victim = frames[slot];
        const v = metric(slot, i);
        why = algo === 'fifo' ? `Page ${victim} entered first (at reference #${v + 1}), so FIFO evicts it.` : algo === 'lru' ? `Page ${victim} was last used at reference #${v + 1}, the oldest use, so LRU evicts it.` : v === Infinity ? `Page ${victim} is never used again, so Optimal evicts it.` : `Page ${victim} is next needed at reference #${v + 1}, the furthest away, so Optimal evicts it.`;
      }
      frames[slot] = p; loaded[slot] = i; last[p] = i;
      cols.push({ p, frames: frames.slice(), fault: true, victim });
      snap({ kind: 'fail', badge: 'Fault', title: victim === null ? `Page ${p}: fault, free frame used` : `Page ${p}: fault, replace page ${victim}`, i, slot, victim, table: tb,
        body: `<p>Reference #${i + 1} is page <b>${p}</b>. It is not in memory: <b>page fault #${faults}</b>.</p><p>${victim === null ? `A frame is still empty, so page ${p} is loaded into it. No page is evicted.` : why}</p>` });
    });
    snap({ kind: 'done', badge: 'Finished', title: `${faults} page faults`, body: `<p>${faults} faults and ${hits} hits in ${refs.length} references. Hit ratio = ${hits}/${refs.length} = <b>${((hits / refs.length) * 100).toFixed(0)}%</b>.</p>`, final: true, table: [] });
    function table(i) {
      return frames.map((pg, k) => (pg === null ? null : { page: pg, v: metric(k, i) })).filter(Boolean);
    }
    return { steps, faults };
  }

  function replPage(algo) {
    const NAME = { fifo: 'First-In-First-Out (FIFO)', opt: 'Optimal (OPT)', lru: 'Least Recently Used (LRU)' }[algo];
    const COL = { fifo: 'Loaded at ref #', opt: 'Next used at ref #', lru: 'Last used at ref #' }[algo];
    return ns.osPage({
      category: VM, name: `${NAME} Page Replacement`,
      lede: {
        fifo: 'When memory is full, throw out the page that has been there the <b>longest</b>. Simple, but it can evict a page that is still busy.',
        opt: 'Throw out the page that will <b>not be used for the longest time</b>. It gives the fewest faults possible, but needs to know the future, so it is only a yardstick.',
        lru: 'Use the past to guess the future: throw out the page that has <b>not been used for the longest time</b>. Close to optimal in practice.',
      }[algo],
      idea: {
        fifo: ['Keep a queue of pages in the order they were loaded. The oldest page is the victim.', 'Easy to implement: just a FIFO queue.', '<b>Belady\'s anomaly:</b> with some reference strings, <i>more</i> frames give <i>more</i> faults. Try the Belady example: 3 frames give 9 faults, 4 frames give 10.', 'A heavily used page can be thrown out only because it is old.'],
        opt: ['At a fault, look ahead in the reference string: the page whose next use is furthest away (or never) is the victim.', 'It has the <b>lowest page-fault rate</b> of all algorithms and never suffers Belady\'s anomaly.', 'It cannot be built, because the OS cannot read the future. It is used to <b>measure</b> how good other algorithms are.', 'On the slide string with 3 frames it gives 9 faults.'],
        lru: ['Remember when each page was last used. The page with the oldest last use is the victim.', 'It looks backwards instead of forwards, so it can be built. Slide example: 12 faults (FIFO 15, OPT 9).', 'It never suffers Belady\'s anomaly.', 'Exact LRU needs hardware help (a counter or a stack of pages on every access), so real systems use approximations.'],
      }[algo],
      props: [['Slide string, 3 frames', { fifo: '15 faults', opt: '9 faults', lru: '12 faults' }[algo]], ['Looks at', { fifo: 'Load time', opt: 'The future', lru: 'The past' }[algo]], ["Belady's anomaly", algo === 'fifo' ? 'Yes' : 'No'], ['Practical?', algo === 'opt' ? 'No' : 'Yes', algo === 'opt' ? 'benchmark only' : '']],
      foot: 'Page-fault count depends on the reference string and the number of frames.',
      speed: 4,
      setup(ctx) {
        const $ = ctx.$;
        let refs = REF_SLIDE.slice(), nf = 3, ex = 'slide';
        $('toolbar').innerHTML = `
          <label class="field"><span>Example</span><select class="select" data-ref="ex"><option value="slide">Slide reference string</option><option value="belady">Belady's anomaly string</option><option value="custom">Custom</option></select></label>
          <label class="field"><span>Reference string</span><input class="txt" data-ref="refs" value="${refs.join(', ')}" size="42" aria-label="Reference string"></label>
          <div class="field"><span>Frames</span><div class="stepper"><button type="button" data-ref="fm" aria-label="Fewer frames">−</button><b data-ref="fv">${nf}</b><button type="button" data-ref="fp" aria-label="More frames">+</button></div></div>`;
        $('ex').onchange = (e) => { ex = e.target.value; if (ex === 'slide') refs = REF_SLIDE.slice(); if (ex === 'belady') refs = REF_BELADY.slice(); $('refs').value = refs.join(', '); run(); };
        $('refs').onchange = () => { const r = ns.parseNums($('refs').value).filter((x) => x >= 0).slice(0, 40); if (r.length) { refs = r; $('ex').value = 'custom'; run(); } };
        const setF = (v) => { nf = Math.max(1, Math.min(7, v)); $('fv').textContent = nf; run(); };
        $('fm').onclick = () => setF(nf - 1); $('fp').onclick = () => setF(nf + 1);
        function run() {
          ctx.setSteps(replSim(algo, refs, nf).steps);
          const pts = [1, 2, 3, 4, 5, 6, 7].map((f) => ({ f, n: replSim(algo, refs, f).faults }));
          const mx = Math.max(...pts.map((p) => p.n), 1);
          const anomaly = pts.some((p, k) => k && p.n > pts[k - 1].n);
          const bars = pts.map((p, k) => { const x = 18 + k * 62, h = (p.n / mx) * 96; return `<g class="${p.f === nf ? 'is-cur' : ''}"><rect x="${x}" y="${116 - h}" width="40" height="${h}" rx="4"/><text x="${x + 20}" y="${110 - h}" text-anchor="middle" class="v">${p.n}</text><text x="${x + 20}" y="132" text-anchor="middle" class="a">${p.f}</text></g>`; }).join('');
          $('below').innerHTML = `<section class="card"><header class="card-head"><h3>Page faults vs. number of frames</h3><span class="count">${anomaly ? "Belady's anomaly here!" : 'for this reference string'}</span></header>
            <svg class="fchart" viewBox="0 0 460 140" role="img" aria-label="Page faults for 1 to 7 frames">${bars}</svg>
            ${anomaly ? `<p class="card-hint" style="margin:6px 0 0">More frames gave <b>more</b> faults at least once: that is <b>Belady's anomaly</b>. It happens with FIFO but never with LRU or Optimal.</p>` : ''}</section>`;
        }
        run();
      },
      render(st, i, ctx) {
        if (st.cols === undefined) return;
        const L = st.refs.length;
        const head = st.refs.map((p, k) => `<th class="${k < st.upto ? '' : 'fut'}${k === st.i ? ' is-cur' : ''}">${p}</th>`).join('');
        const rowsF = Array.from({ length: st.nf }, (_, r) => `<tr><th class="rl">frame ${r + 1}</th>${st.refs.map((_, k) => { const c = st.cols[k]; if (k >= st.upto) return '<td class="fut"></td>'; const v = c.frames[r]; const rep = c.fault && v === c.p; return `<td class="${rep ? 'is-new' : ''}${k === st.i ? ' is-curc' : ''}">${v === null ? '' : v}</td>`; }).join('')}</tr>`).join('');
        const res = `<tr><th class="rl">result</th>${st.refs.map((_, k) => `<td class="${k >= st.upto ? 'fut' : st.cols[k].fault ? 'flt' : 'hit'}">${k >= st.upto ? '' : st.cols[k].fault ? 'F' : 'H'}</td>`).join('')}</tr>`;
        ctx.$('stage').innerHTML = `
          <div class="repl-stats"><span class="stat"><span class="k">Page faults</span> <b class="mono">${st.faults}</b></span><span class="stat"><span class="k">Hits</span> <b class="mono">${st.hits}</b></span><span class="stat"><span class="k">Reference</span> <b class="mono">${st.i === undefined ? '–' : '#' + (st.i + 1) + ' of ' + L}</b></span></div>
          <div class="table-scroll"><table class="repl"><thead><tr><th class="rl">reference</th>${head}</tr></thead><tbody>${rowsF}${res}</tbody></table></div>
          <p class="card-hint" style="margin:10px 0 0">F = page fault, H = hit. A highlighted cell is the page that was just loaded.</p>`;
        const tb = st.table || [];
        ctx.$('side').innerHTML = `<section class="card"><header class="card-head"><h3>Pages in memory</h3></header>
          ${tb.length ? `<table class="ftable"><thead><tr><th>Page</th><th>${COL}</th></tr></thead><tbody>${tb.map((r) => `<tr class="${st.victim === r.page ? 'is-next' : ''}"><td class="f">${r.page}${st.victim === r.page ? ' <span class="tag-victim">victim</span>' : ''}</td><td>${r.v === Infinity ? 'never' : r.v + 1}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">no pages loaded yet</div>'}
          ${algo === 'fifo' ? '' : ''}</section>`;
        void i;
      },
    });
  }
  [['fifo', 'FIFO Page Replacement', 'Evict the page that has been in memory the longest.'], ['opt', 'Optimal Page Replacement', 'Evict the page not needed for the longest time (needs the future).'], ['lru', 'LRU Page Replacement', 'Evict the page not used for the longest time.']].forEach(([k, name, blurb]) => {
    ns.register({ id: `page-${k}`, name, parent: PARENT, category: VM, blurb, mount: replPage(k) });
  });

  /* =====================================================================
   *  Demand paging: handling a page fault
   * ===================================================================== */
  function faultSteps() {
    const NP = 8;
    const pt = Array.from({ length: NP }, () => ({ f: null }));
    const fr = [{ page: 0, dirty: true }, { page: 1, dirty: false }, null];
    pt[0].f = 0; pt[1].f = 1;
    const steps = [];
    const snap = (o) => steps.push({ pt: pt.map((e) => ({ ...e })), fr: fr.map((e) => (e ? { ...e } : null)), hl: {}, ...o });
    snap({ kind: 'init', badge: 'Start', title: 'Demand paging: pages come in only when needed', body: '<p>A process has 8 logical pages but memory has only <b>3 frames</b>. Pages 0 and 1 are loaded (page 0 was modified, so it is <b>dirty</b>). The valid-invalid bit is <b>v</b> if the page is in memory and <b>i</b> if it is not.</p><p>Watch what happens when the CPU touches pages that are not in memory.</p>' });
    // reference 1: page 2, free frame
    snap({ kind: 'select', badge: 'Access', title: 'CPU references page 2', hl: { pt: 2 }, body: '<p>The MMU looks up page 2 in the page table. Its valid-invalid bit is <b>i</b>.</p>' });
    snap({ kind: 'fail', badge: 'Fault', title: 'Page fault: trap to the OS', hl: { pt: 2 }, body: '<p>An <b>i</b> bit makes the hardware <b>trap to the operating system</b>: a page fault. The instruction is paused.</p>' });
    snap({ kind: 'expand', badge: 'Check', title: 'Is the reference legal?', hl: { pt: 2 }, body: '<p>The OS looks at another table (kept in the PCB). Page 2 is part of the process\'s address space, so this is <b>not an invalid reference</b>. The page is just not in memory.</p>' });
    snap({ kind: 'expand', badge: 'Frame', title: 'Find a free frame', hl: { pt: 2, frame: 2 }, body: '<p>Frame 2 is free, so no page needs to be replaced.</p>' });
    snap({ kind: 'expand', badge: 'Disk', title: 'Read page 2 from disk', hl: { pt: 2, frame: 2, disk: 'read', diskPage: 2 }, body: '<p>The OS schedules a disk read that copies page 2 from the swap space into frame 2. The process waits during this slow I/O.</p>' });
    pt[2].f = 2; fr[2] = { page: 2, dirty: false };
    snap({ kind: 'select', badge: 'Update', title: 'Update the page table', hl: { pt: 2, frame: 2 }, body: '<p>Page 2 → frame 2, and the bit is set to <b>v</b>.</p>' });
    snap({ kind: 'done', badge: 'Restart', title: 'Restart the instruction', hl: { pt: 2, frame: 2 }, body: '<p>The OS restarts the instruction that faulted. This time page 2 is found and the program never notices.</p>' });
    // reference 2: page 5, no free frame, dirty victim
    snap({ kind: 'select', badge: 'Access', title: 'CPU references page 5', hl: { pt: 5 }, body: '<p>Page 5 has the bit <b>i</b> again: page fault. The OS checks that the reference is legal: it is.</p>' });
    snap({ kind: 'fail', badge: 'Full', title: 'No free frame: replace a page', hl: { pt: 5 }, body: '<p>All 3 frames are in use. The OS runs a <b>page-replacement algorithm</b>. With FIFO, the oldest page is the victim: <b>page 0</b> in frame 0.</p>' });
    snap({ kind: 'expand', badge: 'Dirty?', title: 'Victim is dirty: write it back', hl: { pt: 0, frame: 0, disk: 'write', diskPage: 0 }, body: '<p>Page 0 was modified (<b>dirty bit set</b>), so its new contents must be <b>written to disk</b> first. A clean victim could simply be dropped, which saves one I/O.</p>' });
    pt[0].f = null;
    snap({ kind: 'expand', badge: 'Invalid', title: 'Mark page 0 as not in memory', hl: { pt: 0, frame: 0 }, body: '<p>Page 0\'s entry gets the bit <b>i</b> again: its frame is about to be reused.</p>' });
    snap({ kind: 'expand', badge: 'Disk', title: 'Read page 5 into frame 0', hl: { pt: 5, frame: 0, disk: 'read', diskPage: 5 }, body: '<p>Page 5 is read from disk into the freed frame 0.</p>' });
    pt[5].f = 0; fr[0] = { page: 5, dirty: false };
    snap({ kind: 'done', badge: 'Restart', title: 'Update tables and restart', hl: { pt: 5, frame: 0 }, body: '<p>Page 5 → frame 0, bit <b>v</b>. The instruction is restarted. This fault cost <b>two disk transfers</b> (one write, one read), which is why a good replacement algorithm matters.</p>' });
    // reference 3: illegal
    snap({ kind: 'select', badge: 'Access', title: 'CPU references page 9', hl: {}, body: '<p>Page 9 is outside the process\'s 8 pages. There is no page-table entry for it at all.</p>' });
    snap({ kind: 'fail', badge: 'Abort', title: 'Invalid reference: abort the process', hl: {}, body: '<p>The OS checks its internal table and finds that page 9 is <b>not a legal address</b>. This is not a page fault to repair: the process is <b>terminated</b> (a "segmentation fault").</p>', final: true });
    return steps;
  }

  ns.register({
    id: 'page-fault', name: 'Page-Fault Handling', parent: PARENT, category: VM,
    blurb: 'Demand paging step by step: trap, find a frame, read the page, restart.',
    mount: ns.osPage({
      category: VM, name: 'Page-Fault Handling',
      lede: '<b>Demand paging</b> loads a page only when the program touches it. Follow a reference from the page-table trap to the restarted instruction, including a replacement with a dirty victim.',
      idea: [
        'The page-table entry has a <b>valid-invalid bit</b>: v = in memory, i = not in memory.',
        'Touching an <b>i</b> page makes the MMU <b>trap</b> to the OS (page fault).',
        'The OS checks the reference. Illegal means abort. Legal but not in memory means: find a free frame, read the page from disk, update the tables, <b>restart the instruction</b>.',
        'No free frame? A <b>page-replacement algorithm</b> picks a victim. If the victim is dirty it is written back first.',
        'Hardware needed: page table with valid bit, swap space on disk, and the ability to restart an instruction.',
      ],
      props: [['Bit', 'v / i', 'valid-invalid'], ['Trap', 'Page fault'], ['Disk I/O', '1 or 2', 'read (+ write if dirty)'], ['Lazy swapper', 'Pager', 'never loads unneeded pages']],
      speed: 2,
      setup(ctx) { ctx.setSteps(faultSteps()); },
      render(st, i, ctx) {
        const rows = st.pt.map((e, k) => `<tr class="${st.hl.pt === k ? 'is-next' : ''}"><td class="pos">${k}</td><td>${e.f === null ? '–' : e.f}</td><td><span class="vi ${e.f === null ? 'i' : 'v'}">${e.f === null ? 'i' : 'v'}</span></td></tr>`).join('');
        const frames = st.fr.map((f, k) => `<div class="pf-frame${st.hl.frame === k ? ' is-hl' : ''}${f ? '' : ' is-free'}"><small>frame ${k}</small>${f ? `<b>page ${f.page}</b>${f.dirty ? '<span class="tag-dirty">dirty</span>' : ''}` : '<em>free</em>'}</div>`).join('');
        const disk = st.hl.disk ? `<div class="pf-disk is-${st.hl.disk}"><b>${st.hl.disk === 'read' ? '↑ read' : '↓ write'}</b> page ${st.hl.diskPage}</div>` : '<div class="pf-disk idle">idle</div>';
        ctx.$('stage').innerHTML = `<div class="pf-layout">
          <div><div class="mx-lab">Page table</div><table class="ftable pf-pt"><thead><tr><th class="pos">page</th><th>frame</th><th>bit</th></tr></thead><tbody>${rows}</tbody></table></div>
          <div><div class="mx-lab">Physical memory</div><div class="pf-frames">${frames}</div></div>
          <div><div class="mx-lab">Backing store (disk)</div>${disk}</div></div>`;
        void i;
      },
    }),
  });
})(window.AlgoSim);
