/* Disk scheduling (OS Chapter 10): FCFS, SSTF, SCAN, LOOK, C-SCAN, C-LOOK, and disk access time. */
(function (ns) {
  'use strict';

  const PARENT = 'Operating Systems';
  const CAT = 'Disk Scheduling';

  const EXAMPLES = [
    { id: 'slide', name: 'Slide: 88 150 44 172 30 15 195', q: [88, 150, 44, 172, 30, 15, 195], head: 50, tracks: 200, dir: 1 },
    { id: 'book', name: 'Textbook: 98 183 37 122 14 124 65 67', q: [98, 183, 37, 122, 14, 124, 65, 67], head: 53, tracks: 200, dir: -1 },
  ];
  const ALGOS = {
    fcfs: { name: 'FCFS', long: 'First Come First Serve', scan: false },
    sstf: { name: 'SSTF', long: 'Shortest Seek Time First', scan: false },
    scan: { name: 'SCAN', long: 'SCAN (elevator)', scan: true },
    look: { name: 'LOOK', long: 'LOOK', scan: true },
    cscan: { name: 'C-SCAN', long: 'Circular SCAN', scan: true },
    clook: { name: 'C-LOOK', long: 'Circular LOOK', scan: true },
  };

  /* A path is a list of legs { to, type: 'req' | 'end' | 'jump' }; the head starts at `head`. */
  function incPath(algo, reqs, head, maxT) {
    const up = reqs.filter((r) => r >= head).sort((a, b) => a - b);
    const down = reqs.filter((r) => r < head).sort((a, b) => a - b); // ascending
    const legs = [];
    const serve = (xs) => xs.forEach((x) => legs.push({ to: x, type: 'req' }));
    serve(up);
    if (algo === 'look') serve(down.slice().reverse());
    else if (algo === 'scan') {
      if (!legs.length || legs[legs.length - 1].to !== maxT) legs.push({ to: maxT, type: 'end' });
      serve(down.slice().reverse());
    } else if (algo === 'cscan') {
      if (!legs.length || legs[legs.length - 1].to !== maxT) legs.push({ to: maxT, type: 'end' });
      if (down.length) { legs.push({ to: 0, type: 'jump' }); serve(down); }
    } else if (algo === 'clook') {
      if (down.length) { legs.push({ to: down[0], type: 'jump' }); serve(down.slice(1)); }
    }
    return legs;
  }

  function diskPath(algo, reqs, head, maxT, dir) {
    if (algo === 'fcfs') return reqs.map((r) => ({ to: r, type: 'req' }));
    if (algo === 'sstf') {
      const left = reqs.slice(); const legs = []; let pos = head;
      while (left.length) {
        let bi = 0;
        left.forEach((r, k) => { if (Math.abs(r - pos) < Math.abs(left[bi] - pos)) bi = k; });
        pos = left.splice(bi, 1)[0]; legs.push({ to: pos, type: 'req' });
      }
      return legs;
    }
    if (dir > 0) return incPath(algo, reqs, head, maxT);
    const flip = (x) => maxT - x; // mirror the disk, run the increasing version, mirror back
    return incPath(algo, reqs.map(flip), flip(head), maxT).map((l) => ({ ...l, to: flip(l.to) }));
  }
  const totalOf = (legs, head) => { let p = head, t = 0; legs.forEach((l) => { t += Math.abs(l.to - p); p = l.to; }); return t; };

  function diskSteps(algo, reqs, head, maxT, dir, unit) {
    const A = ALGOS[algo];
    const legs = diskPath(algo, reqs, head, maxT, dir);
    const steps = [];
    const left = reqs.slice();
    let pos = head, total = 0;
    const parts = [];
    const dirText = dir > 0 ? 'toward higher tracks' : 'toward lower tracks';
    const base = (o) => steps.push({ algo, reqs, head, maxT, legs, k: 0, pos, total, left: left.slice(), ...o });
    base({ kind: 'init', badge: 'Start', title: `${A.name}: head at track ${head}`, body: `<p>The head starts at track <b>${head}</b> (tracks 0–${maxT}). Pending requests: <b>${reqs.join(', ')}</b>.</p><p>${{
      fcfs: 'FCFS serves requests in the <b>order they arrived</b>.',
      sstf: 'SSTF always serves the request <b>closest to the head</b>. Think of it as shortest-job-first for the disk.',
      scan: `SCAN (elevator) moves ${dirText}, serving requests on the way, goes <b>all the way to the end of the disk</b>, then reverses.`,
      look: `LOOK moves ${dirText}, serving requests, but turns around at the <b>last request</b> instead of going to the end of the disk.`,
      cscan: `C-SCAN moves ${dirText} to the end serving requests, then <b>jumps back</b> to the other end without serving anything, and sweeps the same way again. Waiting times are more uniform.`,
      clook: `C-LOOK is like C-SCAN, but the arm only goes as far as the <b>last request</b> before jumping back to the <b>first request</b> at the other side.`,
    }[algo]}</p>` });
    legs.forEach((l, idx) => {
      const d = Math.abs(l.to - pos);
      total += d; parts.push(d);
      const from = pos;
      pos = l.to;
      if (l.type === 'req') left.splice(left.indexOf(l.to), 1);
      const sstfNote = algo === 'sstf' ? `<p>Distances from ${from}: ${[...left, l.to].map((r) => `${r} → ${Math.abs(r - from)}`).join(', ')}. The smallest is <b>${l.to}</b>.</p>` : '';
      const what = l.type === 'req' ? `Serve the request at track <b>${l.to}</b>.` : l.type === 'end' ? `Track ${l.to} is the <b>end of the disk</b>. There is no request here, but ${A.name} still goes all the way before turning.` : `<b>Jump</b> to track ${l.to} without serving anything. The slides count this movement too.`;
      base({ k: idx + 1, pos, total, left: left.slice(), leg: l, from,
        kind: l.type === 'req' ? 'expand' : l.type === 'end' ? 'select' : 'fail', badge: l.type === 'req' ? 'Serve' : l.type === 'end' ? 'End' : 'Jump',
        title: `${from} → ${l.to}  (${d} tracks)`,
        body: `${sstfNote}<p>Move from ${from} to ${l.to}: |${l.to} − ${from}| = <b>${d}</b>. ${what}</p><p>Total so far: ${parts.join(' + ')}${parts.length > 1 ? ' = ' : ''}<b>${parts.length > 1 ? total : ''}</b></p>` });
    });
    const avg = reqs.length ? total / reqs.length : 0;
    base({ k: legs.length, pos, total, left: [], kind: 'done', badge: 'Total', final: true, title: `Total head movement = ${total} tracks`,
      body: `<p>${parts.join(' + ') || '0'} = <b>${total}</b> tracks.</p><p>Average per request: ${total} / ${reqs.length} = <b>${avg.toFixed(1)}</b>. If one track move takes ${unit} ms, the total seek time is ${total} × ${unit} = <b>${(total * unit).toFixed(total * unit % 1 ? 1 : 0)} ms</b>.</p>` });
    return steps;
  }

  const INFO = {
    fcfs: { lede: 'The fairest and simplest policy: serve the requests <b>in arrival order</b>. No starvation, but the head can swing wildly across the disk.', idea: ['Keep requests in a FIFO queue and serve them one by one.', 'No reordering at all, so total head movement is often large.', 'Slide example: 88, 150, 44, 172, 30, 15, 195 from track 50 gives <b>671</b> tracks.'], props: [['Order', 'Arrival'], ['Starvation?', 'No'], ['Seek time', 'Long', 'zig-zags across the disk'], ['Good for', 'Light load']] },
    sstf: { lede: 'Always pick the pending request <b>closest to the current head position</b>. Like SJF, it gives short seeks but may starve far-away requests.', idea: ['At each step compute the distance to every pending request and go to the nearest.', 'It is a form of <b>SJF</b> scheduling and cuts head movement a lot (the slide figure: 640 → 236).', 'Requests far from the busy area can <b>starve</b> if new nearby requests keep arriving.', 'Slide example from 50: 44, 30, 15, then 88, 150, 172, 195 gives <b>215</b>.'], props: [['Order', 'Nearest first'], ['Starvation?', 'Yes'], ['Seek time', 'Short'], ['Common?', 'Yes', 'natural appeal, good default']] },
    scan: { lede: 'The arm sweeps from one end of the disk to the other like an <b>elevator</b>, serving requests on the way, then reverses. It always goes to the very end.', idea: ['Pick a direction. Serve every request on the way.', 'At the <b>end of the disk</b> (track 0 or the last track) reverse and serve the requests on the way back.', 'Less starvation than SSTF. But requests just behind the arm wait for a full sweep, and the far end gets the longest waits when requests are dense there.', 'Slide example (increasing): (199 − 50) + (199 − 15) = <b>333</b>. The slide prints 354, which is a different sum (see the correction note).'], props: [['Order', 'Sweep'], ['Starvation?', 'No'], ['Goes to the end?', 'Yes'], ['Also called', 'Elevator']] },
    look: { lede: 'SCAN with common sense: the arm only goes as far as the <b>last request</b> in each direction, then reverses immediately.', idea: ['Same sweeping idea as SCAN.', 'Instead of travelling to the end of the disk, reverse at the <b>furthest request</b>.', 'Saves the useless trip to the end, so it always moves less than SCAN.', 'Slide example (increasing): (195 − 50) + (195 − 15) = <b>325</b>.'], props: [['Order', 'Sweep'], ['Starvation?', 'No'], ['Goes to the end?', 'No', 'turns at the last request'], ['Common?', 'Yes', 'SSTF or LOOK are good defaults']] },
    cscan: { lede: 'Circular SCAN: serve requests only while moving in <b>one direction</b>. At the end, jump back to the start without serving, then sweep again. Gives more <b>uniform waiting times</b>.', idea: ['The cylinders are treated as a <b>circular list</b> that wraps from the last cylinder to the first.', 'Serve on the way to the end, then return immediately to the other end <b>without serving</b>.', 'Every request waits about the same, unlike SCAN where the middle is favoured.', 'The slide counts the return jump: (199 − 50) + (199 − 0) + (44 − 0) = <b>392</b>.'], props: [['Order', 'One-way sweep'], ['Starvation?', 'No'], ['Goes to the end?', 'Yes'], ['Waiting time', 'More uniform']] },
    clook: { lede: 'The C-SCAN idea with the LOOK shortcut: go only as far as the <b>last request</b>, jump to the <b>first request</b> at the other side, and keep sweeping the same way.', idea: ['Serve upward to the largest request.', 'Jump to the smallest pending request (nothing is served during the jump).', 'Continue upward until all requests are done.', 'Slide example: (195 − 50) + (195 − 15) + (44 − 15) = <b>354</b>.'], props: [['Order', 'One-way sweep'], ['Starvation?', 'No'], ['Goes to the end?', 'No'], ['Waiting time', 'Uniform']] },
  };

  function diskPage(algo) {
    const A = ALGOS[algo], I = INFO[algo];
    return ns.osPage({
      category: CAT, name: `${A.long}`, lede: I.lede, idea: I.idea, props: I.props,
      foot: 'Total head movement is the sum of the distances between consecutive stops.', speed: 3,
      setup(ctx) {
        const $ = ctx.$;
        let ex = EXAMPLES[0];
        let q = ex.q.slice(), head = ex.head, tracks = ex.tracks, dir = ex.dir, unit = 1;
        $('toolbar').innerHTML = `
          <label class="field"><span>Example</span><select class="select" data-ref="ex">${EXAMPLES.map((e) => `<option value="${e.id}">${e.name}</option>`).join('')}<option value="custom">Custom</option></select></label>
          <label class="field"><span>Requests</span><input class="txt" data-ref="q" value="${q.join(', ')}" size="30" aria-label="Request queue"></label>
          <label class="field"><span>Head</span><input type="number" class="num-in" data-ref="h" min="0" value="${head}" aria-label="Head position"></label>
          <label class="field"><span>Tracks</span><input type="number" class="num-in wide" data-ref="t" min="2" max="1000" value="${tracks}" aria-label="Number of tracks"></label>
          ${A.scan ? `<div class="seg" role="group" aria-label="Direction"><button type="button" data-d="1">Increasing ↗</button><button type="button" data-d="-1">Decreasing ↙</button></div>` : ''}
          <label class="field"><span>ms per track</span><input type="number" class="num-in" data-ref="u" min="0" step="0.5" value="${unit}" aria-label="Time per track move"></label>`;
        const syncDir = () => $('toolbar').querySelectorAll('[data-d]').forEach((b) => b.classList.toggle('is-active', +b.dataset.d === dir));
        const custom = () => { $('ex').value = 'custom'; };
        $('ex').onchange = (e) => { const f = EXAMPLES.find((x) => x.id === e.target.value); if (!f) return; ex = f; q = f.q.slice(); head = f.head; tracks = f.tracks; dir = f.dir; $('q').value = q.join(', '); $('h').value = head; $('t').value = tracks; syncDir(); run(); };
        $('q').onchange = () => { const r = ns.parseNums($('q').value).filter((x) => x >= 0).slice(0, 20); if (r.length) { q = r; custom(); run(); } };
        $('h').oninput = () => { head = Math.max(0, Math.round(+$('h').value) || 0); custom(); run(); };
        $('t').oninput = () => { tracks = Math.max(2, Math.round(+$('t').value) || 2); custom(); run(); };
        $('u').oninput = () => { unit = Math.max(0, +$('u').value || 0); run(); };
        $('toolbar').querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { dir = +b.dataset.d; syncDir(); custom(); run(); }; });
        syncDir();
        function run() {
          const maxT = tracks - 1;
          const rq = q.map((x) => Math.min(maxT, x)), hd = Math.min(maxT, head);
          ctx.setSteps(diskSteps(algo, rq, hd, maxT, dir, unit));
          const rows = Object.keys(ALGOS).map((k) => ({ k, total: totalOf(diskPath(k, rq, hd, maxT, dir), hd) }));
          const best = Math.min(...rows.map((r) => r.total)), worst = Math.max(...rows.map((r) => r.total), 1);
          const note = ex.id === 'book' ? '<p class="os-warn">Correction: the slides print 208 under SCAN for this queue. 208 is the <b>LOOK</b> value (53 − 14 + 183 − 14). True SCAN goes down to track 0 first: 53 + 183 = <b>236</b>.</p>' : ex.id === 'slide' ? '<p class="os-warn">Correction: the slide shows SCAN = 354 for this queue, but (199 − 50) + (199 − 15) = <b>333</b>. 354 is the C-LOOK total.</p>' : '';
          $('below').innerHTML = `<section class="card"><header class="card-head"><h3>All six algorithms on this queue</h3><span class="count">${A.scan ? (dir > 0 ? 'moving up first' : 'moving down first') : 'direction does not matter'}</span></header>
            <div class="table-scroll"><table class="ftable cmp"><thead><tr><th>Algorithm</th><th>Total head movement</th><th></th></tr></thead><tbody>
            ${rows.map((r) => `<tr class="${r.k === algo ? 'is-top' : ''}"><td><a class="name" href="#/disk-${r.k}">${ALGOS[r.k].name}</a></td><td class="${r.total === best ? 'f' : ''}">${r.total}</td><td class="barcell"><div class="bar"><span style="width:${(r.total / worst) * 100}%"></span></div></td></tr>`).join('')}
            </tbody></table></div>${note}</section>`;
        }
        run();
      },
      render(st, i, ctx) {
        const W = 660, padL = 28, padR = 28, top = 64, rowH = 30;
        const x = (t) => padL + (t / st.maxT) * (W - padL - padR);
        const pts = [st.head, ...st.legs.map((l) => l.to)];
        const H = top + pts.length * rowH + 14;
        const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((s) => st.maxT / s <= 10) || 500;
        let ticks = '';
        for (let t = 0; t <= st.maxT; t += step) ticks += `<line x1="${x(t)}" y1="${top - 14}" x2="${x(t)}" y2="${H - 8}" class="dk-grid"/><text x="${x(t)}" y="${top - 20}" text-anchor="middle" class="dk-tick">${t}</text>`;
        if (st.maxT % step) ticks += `<text x="${x(st.maxT)}" y="${top - 20}" text-anchor="middle" class="dk-tick">${st.maxT}</text>`;
        const reqDots = st.reqs.map((r) => `<circle cx="${x(r)}" cy="${top - 36}" r="3.5" class="dk-req${st.left.includes(r) ? '' : ' served'}"/>`).join('');
        let path = '';
        for (let k = 0; k < st.k; k++) {
          const a = pts[k], b = pts[k + 1], y1 = top + k * rowH, y2 = top + (k + 1) * rowH;
          const l = st.legs[k];
          path += `<line x1="${x(a)}" y1="${y1}" x2="${x(b)}" y2="${y2}" class="dk-seg${l.type === 'jump' ? ' jump' : ''}"/>`;
        }
        let dots = `<circle cx="${x(pts[0])}" cy="${top}" r="4" class="dk-start"/><text x="${x(pts[0]) + 7}" y="${top + 4}" class="dk-lab">${pts[0]}</text>`;
        for (let k = 1; k <= st.k; k++) {
          const l = st.legs[k - 1], y = top + k * rowH;
          dots += `<circle cx="${x(pts[k])}" cy="${y}" r="${k === st.k ? 6 : 4}" class="dk-dot ${l.type}${k === st.k ? ' cur' : ''}"/><text x="${x(pts[k]) + 8}" y="${y + 4}" class="dk-lab${k === st.k ? ' cur' : ''}">${pts[k]}</text>`;
        }
        ctx.$('stage').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Head movement over time" style="max-height:none">${ticks}<text x="${padL - 4}" y="${top - 38}" text-anchor="end" class="dk-tick">requests</text>${reqDots}${path}${dots}</svg>
          <div class="dk-legend"><span><i class="lg-start"></i>start</span><span><i class="lg-req"></i>request served</span><span><i class="lg-end"></i>end of disk</span><span><i class="lg-jump"></i>jump (no service)</span></div>`;
        ctx.$('side').innerHTML = `<section class="card"><header class="card-head"><h3>Pending requests</h3><span class="count">${st.left.length}</span></header>
          <div class="chips">${st.left.length ? st.left.map((r) => `<span class="chip"><i>${r}</i></span>`).join('') : '<span class="empty">all served</span>'}</div></section>
          <section class="card"><div class="stats"><div class="stat"><div class="k">Head at</div><div class="v mono">${st.pos}</div></div><div class="stat"><div class="k">Head movement</div><div class="v mono">${st.total}</div></div></div></section>`;
        void i;
      },
    });
  }
  Object.keys(ALGOS).forEach((k) => {
    ns.register({ id: `disk-${k}`, name: `${ALGOS[k].name}${k === 'fcfs' ? '' : ''}`, parent: PARENT, category: CAT, blurb: INFO[k].lede.replace(/<\/?b>/g, '').split('. ')[0] + '.', mount: diskPage(k) });
  });

  /* ---------- disk access time calculator ---------- */
  const DAT_EX = [
    { id: 'e1', name: 'Slide example 1', seek: 12, rpm: 7200, bytes: 512, rate: 4096, mode: 'rate', ctrl: 2 },
    { id: 'e2', name: 'Slide example 2', seek: 4, rpm: 6000, bytes: 512, rate: 40, mode: 'rate', ctrl: 0.3 },
    { id: 'e3', name: 'Slide example 3 (500 tracks)', seek: 250, rpm: 600, bytes: 250, rate: 50000, mode: 'track', ctrl: 0 },
  ];
  ns.register({
    id: 'disk-access-time', name: 'Disk Access Time', parent: PARENT, category: CAT,
    blurb: 'Seek + rotational latency + transfer + controller time.',
    mount: ns.osPage({
      category: CAT, name: 'Disk Access Time',
      lede: 'How long does one disk read take? Add up the time to <b>move the head</b>, <b>wait for the sector to rotate under it</b>, and <b>transfer the data</b>.',
      player: false,
      idea: ['<b>Seek time:</b> move the read/write head to the right track.', '<b>Rotational latency:</b> wait for the right sector to arrive under the head. On average, <b>half of one rotation</b> = ½ × 60 / RPM seconds.', '<b>Transfer time</b> = data size / transfer rate. If you know the track capacity: the rate is one track per rotation.', '<b>Disk access time = seek + rotational latency + transfer + controller overhead</b> (controller and queuing time are zero when not given).'],
      props: [['Seek', 'Head move'], ['Latency', '½ rotation', '30 / RPM s'], ['Transfer', 'size / rate'], ['Total', 'Sum of all']],
      setup(ctx) {
        const $ = ctx.$;
        let v = { ...DAT_EX[0] };
        $('toolbar').innerHTML = `<label class="field"><span>Example</span><select class="select" data-ref="ex">${DAT_EX.map((e) => `<option value="${e.id}">${e.name}</option>`).join('')}<option value="custom">Custom</option></select></label>`;
        $('stage').innerHTML = `<div class="dat-form">
          <label>Average seek time (ms)<input type="number" step="any" min="0" class="num-in wide" data-k="seek"></label>
          <label>Rotation speed (RPM)<input type="number" step="any" min="1" class="num-in wide" data-k="rpm"></label>
          <label>Data to read (bytes)<input type="number" step="any" min="0" class="num-in wide" data-k="bytes"></label>
          <label>Transfer rate is given as<select class="select" data-k="mode"><option value="rate">KB per second</option><option value="track">bytes per track</option></select></label>
          <label>Value<input type="number" step="any" min="1" class="num-in wide" data-k="rate"></label>
          <label>Controller overhead (ms)<input type="number" step="any" min="0" class="num-in wide" data-k="ctrl"></label></div><div data-ref="calc"></div>`;
        const inputs = [...$('stage').querySelectorAll('[data-k]')];
        function fill() { inputs.forEach((el) => { el.value = v[el.dataset.k]; }); }
        function calc() {
          const rot = 60000 / v.rpm; // ms per rotation
          const lat = rot / 2;
          let tr, how;
          if (v.mode === 'rate') { tr = (v.bytes / 1024 / v.rate) * 1000; how = `${(v.bytes / 1024).toFixed(2)} KB / ${v.rate} KB/s = ${(tr / 1000).toPrecision(3)} s`; }
          else { tr = (v.bytes / v.rate) * rot; how = `${v.bytes} bytes / ${v.rate} bytes per track × ${rot.toFixed(2)} ms per rotation`; }
          const tot = v.seek + lat + tr + v.ctrl;
          const f = (x) => (+x.toFixed(3)).toString();
          $('calc').innerHTML = `<table class="ftable dat"><tbody>
            <tr><td>Seek time</td><td>${f(v.seek)} ms</td><td class="how">given</td></tr>
            <tr><td>One rotation</td><td>${f(rot)} ms</td><td class="how">60 / ${v.rpm} RPM = ${(60 / v.rpm).toPrecision(4)} s</td></tr>
            <tr><td>Rotational latency</td><td>${f(lat)} ms</td><td class="how">half of one rotation</td></tr>
            <tr><td>Transfer time</td><td>${f(tr)} ms</td><td class="how">${how}</td></tr>
            <tr><td>Controller overhead</td><td>${f(v.ctrl)} ms</td><td class="how">given</td></tr>
            <tr class="is-top"><td><b>Disk access time</b></td><td class="f">${f(tot)} ms</td><td class="how">${f(v.seek)} + ${f(lat)} + ${f(tr)} + ${f(v.ctrl)}</td></tr></tbody></table>
            ${v.id === 'e1' ? '<p class="os-warn">The slide first prints 18.30 ms. Exact sum: 12 + 4.17 + 0.12 + 2 = 18.29 ms, which the slide itself corrects.</p>' : ''}`;
        }
        inputs.forEach((el) => { el.oninput = el.onchange = () => { v[el.dataset.k] = el.tagName === 'SELECT' ? el.value : Math.max(0, +el.value || 0); v.id = 'custom'; $('ex').value = 'custom'; calc(); }; });
        $('ex').onchange = (e) => { const f = DAT_EX.find((x) => x.id === e.target.value); if (f) { v = { ...f }; fill(); calc(); } };
        fill(); calc();
      },
      render() {},
    }),
  });
})(window.AlgoSim);
