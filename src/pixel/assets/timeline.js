/* Timeline adapted from Xinrui Zhou under the MIT license. See xinrui-template-LICENSE.txt. */
(() => {
  'use strict';
  // 24 × 34 silhouette, drawn at 1 px for the glasses and handheld. Travel still snaps to 2 px.
  const head = [
    '........####.###........',
    '.....##############.....',
    '...#################....',
    '..###################...',
    '..###o################..',
    '.###ooo########o#######.',
    '.#ooo#ooo#####oo#######.',
    '####ooo#####ooooo#######',
    '#####o####ooo#ooooo#####',
    '#########oo###ooo###o###',
    '#########o#ooo#o#ooo####',
    '.########o#o#o###o#o###.',
    '.#######oo#o#o#o#o#o###.',
    '########ooo###ooo###o##.',
    '#########ooooooooooo###.',
    '.#########ooooooooo####.',
    '.###########ooooo#####..',
  ];
  const sprite = { frames: [
    [...head,
      '.#####################..',
      '.##########ooooooooooo#.',
      '.##########oo#######oo#.',
      '###########oo##o#o##o##.',
      '###########oo#ooooo#oo#.',
      '.##########oo##ooo##o##.',
      '..#######oo#o###o###o#o#',
      '.########ooo#########oo#',
      '##########oo#########o#.',
      '.###########ooooo####...',
      '...#################....',
      '.......###....###.......',
      '......###......###......',
      '.....###........###.....',
      '....###..........###....',
      '....####.........####...',
      '.....###.........#####..',
    ],
    [...head,
      '.#####################..',
      '..#########ooooooooooo#.',
      '..#########oo#######oo#.',
      '.##########oo##o#o##o##.',
      '###########oo#ooooo#oo#.',
      '###########oo##ooo##o##.',
      '.########oo#o###o###o#o#',
      '..#######ooo#########oo#',
      '..########oo#########o#.',
      '...#########ooooo####...',
      '....################....',
      '........###..###........',
      '.........######.........',
      '.........#####..........',
      '........###.###.........',
      '............####........',
      '............#####.......',
    ],
    [...head,
      '.#####################..',
      '.##########ooooooooooo#.',
      '.##########oo#######oo#.',
      '###########oo##o#o##o##.',
      '###########oo#ooooo#oo#.',
      '.##########oo##ooo##o##.',
      '..#######oo#o###o###o#o#',
      '.########ooo#########oo#',
      '##########oo#########o#.',
      '.###########ooooo####...',
      '...#################....',
      '........###..###........',
      '.......###....###.......',
      '......###......###......',
      '.....###........###.....',
      '.....####.......####....',
      '.....#####......#####...',
    ],
    [...head,
      '.#####################..',
      '..#########ooooooooooo#.',
      '..#########oo#######oo#.',
      '.##########oo##o#o##o##.',
      '###########oo#ooooo#oo#.',
      '###########oo##ooo##o##.',
      '.########oo#o###o###o#o#',
      '..#######ooo#########oo#',
      '..########oo#########o#.',
      '...#########ooooo####...',
      '....################....',
      '........###..###........',
      '........###..###........',
      '.........##..###........',
      '.........##..###........',
      '.........###.####.......',
      '.........###.#####......',
    ],
  ] };
  const lifeData = JSON.parse(document.getElementById('timeline-data').textContent);
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ───────── helpers ───────── */

  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const utc = iso => new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
  const fmtDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  const svgEl = (tag, attrs = {}, text) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  };
  const PATTERNS = [
    ['tl-p0', 4, [[0, 0, 4, 4]]],
    ['tl-p1', 4, [[0, 0, 2, 2], [2, 2, 2, 2]]],
    ['tl-p2', 4, [[0, 0, 4, 2]]],
    ['tl-p3', 8, [[0, 0, 2, 2], [2, 2, 2, 2], [4, 4, 2, 2], [6, 6, 2, 2]]],
    ['tl-p4', 4, [[0, 0, 2, 2]]],
    ['tl-p5', 4, [[0, 0, 2, 4]]],
  ];
  // Past chapters in time order: checker, stripes, diagonal, sparse dots (the pause), then around again.
  // The open-ended chapter (now) is always solid.
  const CHAPTER_FILL = ['tl-p1', 'tl-p2', 'tl-p3', 'tl-p4', 'tl-p5'];
  const HABIT_DASH = ['6 2', '2 2', '8 2 2 2', '4 4'];
  const FADE_MS = 450;

  // Drawn at the SVG's real width, so text is always its CSS size (no scaling).
  function geometry(width) {
    const W = Math.max(280, width);
    return W < 600
      ? { compact: true, W, X0: 14, X1: W - 14, TOP: 64, LANE: 52, AXIS_GAP: 46, V_GAP: 54, V_STEP: 30 }
      : { compact: false, W, X0: 204, X1: W - 34, TOP: 52, LANE: 46, AXIS_GAP: 34, V_GAP: 42, V_STEP: 26 };
  }

  /* The little me (SITE.walker) who walks the axis from the start of the timeline to "now" each time
   * it plays, then stands by the cursor. Drawn in 2 px pixels like the rest; the position snaps to them.
   * With reduced motion it is simply standing there. Survives rebuilds: a resize mid-walk carries on. */
  const WALK_PX = 1;
  const TRAVEL_STEP = 2;
  const STEP_MS = 160;                 // one frame of the walk
  function createWalker(sprite) {
    const frames = (sprite && Array.isArray(sprite.frames) ? sprite.frames : []).filter(f => Array.isArray(f) && f.length);
    const w = frames.length ? Math.max(...frames.flat().map(r => r.length)) * WALK_PX : 0;
    const h = frames.length ? Math.max(...frames.map(f => f.length)) * WALK_PX : 0;
    let node = null, poses = [], from = 0, to = 0, feet = 0;
    let shown = false, p = 1, walked = 0, ms = 0, raf = 0, last = 0;

    // One frame as runs of ink and paper pixels.
    function pose(rows) {
      const g = svgEl('g');
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const c = row[x];
          if (c !== '#' && c !== 'o') continue;
          let end = x;
          while (row[end + 1] === c) end++;
          g.append(svgEl('rect', { class: c === '#' ? 'tl-me-ink' : 'tl-me-paper', x: x * WALK_PX, y: y * WALK_PX, width: (end - x + 1) * WALK_PX, height: WALK_PX }));
          x = end;
        }
      });
      return g;
    }
    function place() {
      if (!node) return;
      const x = from + Math.round(p * Math.max(0, to - from) / TRAVEL_STEP) * TRAVEL_STEP;
      node.setAttribute('transform', `translate(${x} ${feet - h})`);
      node.setAttribute('visibility', shown ? 'visible' : 'hidden');
      const f = p < 1 ? Math.floor(walked / STEP_MS) % poses.length : poses.length - 1;
      poses.forEach((g, i) => g.setAttribute('visibility', i === f ? 'inherit' : 'hidden'));
    }
    function tick(now) {
      const dt = last ? Math.min(100, now - last) : 0;
      last = now;
      walked += dt;
      p = Math.min(1, p + dt / ms);
      place();
      raf = p < 1 ? requestAnimationFrame(tick) : 0;
    }
    return {
      height: h,
      // Called by each build: where the axis runs and where its feet go, in the SVG's units.
      mount(layer, x0, x1, y) {
        if (!frames.length) return;
        from = x0; to = x1 - w; feet = y;
        node = svgEl('g', { class: 'tl-me', 'aria-hidden': 'true', 'shape-rendering': 'crispEdges' });
        poses = frames.map(pose);
        node.append(...poses);
        layer.append(node);
        place();
      },
      walk() {
        if (!frames.length) return;
        shown = true;
        cancelAnimationFrame(raf);
        raf = 0;
        if (reduceMotion.matches) { p = 1; place(); return; }
        // Faster across a wide timeline, but never a sprint or a crawl.
        ms = clamp(Math.max(0, to - from) / 160, 2.5, 5) * 1000;
        p = 0; walked = 0; last = 0;
        place();
        raf = requestAnimationFrame(tick);
      },
    };
  }

  function createTimeline(svg, lens) {
    let items = [];          // animated nodes: { node, key, delay }
    let started = null;      // when the first reveal began (performance.now())
    let wantShow = false;    // the home view is visible, so reveal as soon as there is something to show
    let life = null;
    let lastW = 0;
    let stripTimer = 0;
    const seen = new Set();  // keys already revealed once
    const walker = createWalker(sprite);

    const lensK = lens.querySelector('.lens-kicker');
    const lensT = lens.querySelector('.lens-title');
    const lensM = lens.querySelector('.lens-meta');
    const lensMore = lens.querySelector('.lens-more');
    function setLens(kicker, title, meta, more, on = true) {
      lensK.textContent = kicker; lensT.textContent = title; lensM.textContent = meta;
      lensMore.hidden = !more;
      if (more) { lensMore.href = more; lensMore.textContent = `More on this →`; }
      lens.classList.toggle('on', on);
    }
    function resetLens() {
      setLens('Up close', 'Hover over or tap the timeline.',
        'Each bar is a chapter. The dashed lines show long-running habits.', null, false);
    }
    function clear() {
      svg.classList.remove('dim');
      svg.querySelectorAll('.on, .lit').forEach(n => n.classList.remove('on', 'lit'));
      resetLens();
    }
    function highlight(lit, on, kicker, title, meta, more) {
      clear();
      svg.classList.add('dim');
      for (const n of lit) n.classList.add('lit');
      on.classList.add('on');
      setLens(kicker, title, meta, more);
    }
    function examine(node, show, label) {
      node.setAttribute('tabindex', '0');
      node.setAttribute('role', 'button');
      if (label) node.setAttribute('aria-label', label);
      node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
      node.addEventListener('focus', show);
      node.addEventListener('blur', e => { if (!lens.contains(e.relatedTarget)) clear(); });
      node.addEventListener('click', show);
    }

    /* Reveal */
    function prep(list) {
      for (const { node } of list) { node.classList.remove('tl-in'); node.classList.add('tl-pre'); }
    }
    function run(list) {
      if (!list.length) return;
      if (reduceMotion.matches) { for (const { node } of list) node.classList.remove('tl-pre'); return; }
      void svg.getBoundingClientRect(); // commit the hidden state so the fade has a start
      let longest = 0;
      for (const { node, delay } of list) {
        node.style.setProperty('--d', `${Math.round(delay)}ms`);
        node.classList.add('tl-in');
        node.classList.remove('tl-pre');
        longest = Math.max(longest, delay);
      }
      clearTimeout(stripTimer);
      stripTimer = setTimeout(() => svg.querySelectorAll('.tl-in').forEach(n => n.classList.remove('tl-in')), longest + FADE_MS + 60);
    }
    function start() {
      started = performance.now();
      for (const it of items) seen.add(it.key);
      run(items);
      walker.walk();
    }

    function build(data) {
      life = data;
      const width = Math.round(svg.getBoundingClientRect().width);
      if (!width) return; // hidden; the resize observer builds it once it shows
      lastW = width;
      const G = geometry(width);
      const { X0, X1, TOP, LANE, W } = G;
      svg.replaceChildren();
      clear();
      items = [];
      const r = seeded(20200101);
      const tStart = utc(life.start).getTime();
      const tEnd = Date.now();
      const xOf = d => Math.round(X0 + clamp((d.getTime() - tStart) / (tEnd - tStart), 0, 1) * (X1 - X0));
      const track = (node, key, delay) => items.push({ node, key, delay });

      const chapters = (life.limbs || [])
        .map(l => ({ ...l, start: utc(l.start), end: l.end === 'now' ? null : utc(l.end) }))
        .sort((a, b) => a.start - b.start);
      const vines = life.vines || [];
      const marks = life.marks || [];
      // Room above the axis for the walker: clear of the last bar, and on narrow screens of the names under it.
      const walkRoom = walker.height ? walker.height + 1 + (G.compact ? 30 : 10) : 0;
      const axisY = TOP + (chapters.length - 1) * LANE + 16 + Math.max(G.AXIS_GAP, walkRoom);
      const vTop = axisY + G.V_GAP;
      const height = vTop + Math.max(0, vines.length - 1) * G.V_STEP + 22;
      svg.setAttribute('viewBox', `0 0 ${W} ${height}`);

      // Pattern tiles
      const defs = svgEl('defs');
      for (const [id, size, rects] of PATTERNS) {
        const p = svgEl('pattern', { id, width: size, height: size, patternUnits: 'userSpaceOnUse' });
        p.append(svgEl('rect', { class: 'pp', width: size, height: size }));
        for (const [x, y, w, h] of rects) p.append(svgEl('rect', { class: 'pk', x, y, width: w, height: h }));
        defs.append(p);
      }
      svg.append(defs);

      const layers = {};
      for (const name of ['grid', 'rows', 'leaves', 'vines', 'marks', 'walker', 'now']) {
        layers[name] = svgEl('g', { class: `layer-${name}` });
        svg.append(layers[name]);
      }

      /* Year gridlines and labels. On narrow screens, every other year. */
      const lastYear = new Date(tEnd).getUTCFullYear();
      for (let yr = new Date(tStart).getUTCFullYear(); yr <= lastYear; yr++) {
        const d = new Date(Date.UTC(yr, 0, 1));
        if (d.getTime() < tStart) continue;
        const x = xOf(d);
        layers.grid.append(svgEl('line', { class: 'tl-grid', x1: x, y1: TOP - 26, x2: x, y2: axisY }));
        if (!G.compact || yr % 2 === 0) {
          layers.grid.append(svgEl('text', { class: 'tl-year', x, y: axisY + 22, 'text-anchor': 'middle' }, String(yr)));
        }
      }
      layers.grid.append(svgEl('line', { class: 'tl-axis', x1: X0, y1: axisY, x2: X1, y2: axisY }));

      /* Chapter rows */
      chapters.forEach((ch, i) => {
        const cy = TOP + i * LANE + 16;
        const xs = xOf(ch.start);
        const xe = ch.end ? xOf(ch.end) : X1;
        const leaves = ch.leaves || [];
        const span = ch.span || '';
        const g = svgEl('g', { class: 'ch' });
        const [nameAt, spanAt] = G.compact
          ? [{ x: X0, y: cy + 21 }, { x: X1, y: cy + 21, 'text-anchor': 'end' }]
          : [{ x: X0 - 26, y: cy - 1, 'text-anchor': 'end' }, { x: X0 - 26, y: cy + 15, 'text-anchor': 'end' }];
        const fill = ch.end ? CHAPTER_FILL[i % CHAPTER_FILL.length] : 'tl-p0';
        g.append(
          svgEl('rect', { class: 'tl-hit', x: 0, y: cy - 20, width: W, height: G.compact ? 46 : 42 }),
          svgEl('text', { class: 'ch-name', ...nameAt }, ch.name),
          svgEl('text', { class: 'ch-span', ...spanAt }, span),
          svgEl('rect', { class: 'ch-bar', x: xs, y: cy - 4, width: Math.max(8, xe - xs), height: 8, fill: `url(#${fill})` }));
        layers.rows.append(g);
        track(g, `ch:${ch.key}`, 60 + i * 80);

        const lit = [g];
        const count = leaves.length > 1 ? ' The ticks above the bar have more.' : '';
        examine(g, () => highlight(lit, g, `Chapter · ${span}`, ch.name, `${ch.blurb || ''}${count}`.trim(), ch.more),
          `${ch.name}, ${span}. ${ch.blurb || ''}${leaves.length > 1 ? ` Includes ${leaves.map(l => l.title).join(', ')}.` : ''}`);

        // Details are small ticks above the bar. Pointer users can poke them; keyboard and
        // screen-reader users get the same list from the chapter itself, so they are not tab stops.
        const gap = leaves.length ? (xe - xs) / leaves.length : 0;
        leaves.forEach((leaf, j) => {
          const lx = Math.round(xs + gap * (j + 0.5));
          const len = 8 + Math.round(r() * 2) * 2;
          const top = cy - 4 - len;
          const hitW = Math.max(8, Math.min(16, gap));
          const node = svgEl('g', { class: 'ch-leaf' });
          node.append(
            svgEl('rect', { class: 'tl-hit', x: Math.round(lx - hitW / 2), y: top - 6, width: Math.round(hitW), height: len + 8 }),
            svgEl('rect', { class: 'leaf-stem', x: lx - 1, y: top, width: 2, height: len }),
            svgEl('rect', { class: 'leaf-tip', x: lx - 2, y: top - 4, width: 4, height: 4 }));
          layers.leaves.append(node);
          lit.push(node);
          track(node, `leaf:${ch.key}:${leaf.title}`, 220 + i * 80 + j * 30);
          const show = () => highlight(lit, node, leaf.year || span, leaf.title, leaf.text || '', ch.more);
          node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
          node.addEventListener('click', e => { e.stopPropagation(); show(); });
        });
      });

      /* Habits: dashed threads that started before the timeline does */
      const vineAt = Object.create(null);
      vines.forEach((vine, i) => {
        const y = vTop + i * G.V_STEP;
        const g = svgEl('g', { class: 'tl-vine-g' });
        g.append(
          svgEl('rect', { class: 'tl-hit', x: 0, y: y - (G.compact ? 22 : 12), width: W, height: G.compact ? 28 : 24 }),
          svgEl('line', { class: 'tl-vine-line', x1: X0, y1: y, x2: X1, y2: y, 'stroke-dasharray': HABIT_DASH[i % HABIT_DASH.length] }),
          // A small arrowhead at the left: the habit extends beyond the axis.
          svgEl('path', { class: 'tl-vine-tail', d: `M${X0 - 6} ${y}l5 -4v8z` }),
          svgEl('text', G.compact ? { class: 'tl-vine-label', x: X0, y: y - 8 }
            : { class: 'tl-vine-label', x: X0 - 26, y: y + 4, 'text-anchor': 'end' }, vine.label));
        layers.vines.append(g);
        vineAt[vine.label] = { y, g };
        track(g, `vine:${vine.label}`, 300 + i * 60);
        examine(g, () => highlight([g, ...(g._marks || [])], g, 'Habit', vine.title, vine.text, vine.more),
          `Habit: ${vine.title}. ${vine.text}`);
      });

      /* Personal bests, pinned to their habit on the day */
      marks.forEach((mark, i) => {
        const vine = vineAt[mark.vine];
        if (!vine) return;
        const date = utc(mark.date);
        const x = xOf(date), y = vine.y;
        const g = svgEl('g', { class: 'tl-mark-g' });
        g.append(
          svgEl('rect', { class: 'tl-hit', x: x - 12, y: y - 12, width: 24, height: 24 }),
          svgEl('rect', { class: 'tl-mark', x: x - 5, y: y - 5, width: 10, height: 10 }),
          svgEl('rect', { class: 'tl-mark-dot', x: x - 1, y: y - 1, width: 2, height: 2 }));
        layers.marks.append(g);
        (vine.g._marks ||= []).push(g);
        track(g, `mark:${mark.vine}:${mark.date}`, 520 + i * 60);
        const when = fmtDate.format(date);
        examine(g, () => highlight([vine.g, g], g, `Personal best · ${when}`, mark.title, mark.text || ''),
          `Personal best, ${when}: ${mark.title}. ${mark.text || ''}`);
      });

      /* "Now" at the end of the axis: a blinking cursor */
      const nowG = svgEl('g', { class: 'tl-now', 'aria-hidden': 'true' });
      nowG.append(
        svgEl('line', { class: 'tl-today-line', x1: X1, y1: TOP - 26, x2: X1, y2: axisY }),
        svgEl('rect', { class: 'tl-now-cur', x: X1 - 3, y: axisY - 12, width: 6, height: 11 }),
        svgEl('text', { class: 'tl-now-label', x: X1, y: TOP - 32, 'text-anchor': 'end' }, 'now'));
      layers.now.append(nowG);
      track(nowG, 'now', 600);

      // The walker's feet on the axis (2 px thick, centred on axisY); it stops a step short of the cursor.
      walker.mount(layers.walker, X0, X1 - 3 - 4, axisY - 1);

      // Before the first reveal everything waits hidden. After it, only what is new
      // (or still mid-fade) animates; a rebuild never replays what is already on screen.
      if (started === null) { prep(items); if (wantShow) start(); return; }
      const t = performance.now();
      const fresh = items
        .filter(it => !seen.has(it.key) || started + it.delay + FADE_MS > t)
        .map(it => ({ ...it, delay: Math.max(0, started + it.delay - t) }));
      for (const it of items) seen.add(it.key);
      prep(fresh);
      run(fresh);
    }

    /* Wiring that survives rebuilds */
    const offTimeline = n => !svg.contains(n) && !lens.contains(n);
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && offTimeline(e.relatedTarget)) clear(); });
    lens.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && offTimeline(e.relatedTarget)) clear(); });
    lensMore.addEventListener('blur', e => { if (offTimeline(e.relatedTarget)) clear(); });
    svg.addEventListener('keydown', e => {
      if (e.key === 'Escape') { clear(); document.activeElement?.blur?.(); }
    });
    lens.querySelector('.lens-close')?.addEventListener('click', clear);
    document.addEventListener('pointerdown', e => {
      if (lens.classList.contains('on') && offTimeline(e.target)) clear();
    });
    let pending = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        const w = Math.round(svg.getBoundingClientRect().width);
        if (life && w && Math.abs(w - lastW) >= 2) build(life);
      });
    }).observe(svg);

    return {
      build,
      reset: clear,
      show() {
        wantShow = true;
        if (started === null && items.length) start();
      },
      replay() {
        if (!items.length) return;
        clear();
        started = performance.now();
        prep(items);
        run(items);
        walker.walk();
      },
    };
  }


  const timeline = createTimeline(document.getElementById('timeline'), document.getElementById('lens'));
  timeline.build(lifeData);
  timeline.show();
  document.getElementById('replay').addEventListener('click', timeline.replay);
})();
