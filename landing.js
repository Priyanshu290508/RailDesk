(() => {
  const isStaticHost = location.hostname.endsWith('.github.io') || location.protocol === 'file:';
  const DEMO_KEY = 'raildesk_demo_v1';
  const DEMO_AUTH_KEY = 'raildesk_demo_auth';
  let staticMode = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  const state = {
    stations: [],
    tracks: [],
    stats: { stations: 0, tracks: 0, openTracks: 0, trains: 0, distanceKm: 0 },
    authenticated: false,
    heroRaf: 0,
    demoRaf: 0,
    algoTimer: 0,
    algoPlaying: !reducedMotion,
    algoIndex: 0
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const svgEl = (tag, attrs = {}) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  const stationById = id => state.stations.find(s => s[0] === Number(id));
  const formatMinutes = min => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;

  /* Mobile menu & smooth navigation */
  const menuBtn = $('.menu-toggle');
  const mobileNav = $('#mobileNav');
  if (menuBtn && mobileNav) {
    const setMenu = open => {
      mobileNav.hidden = !open;
      menuBtn.setAttribute('aria-expanded', String(open));
    };
    menuBtn.addEventListener('click', () => setMenu(mobileNav.hidden));
    $$('a', mobileNav).forEach(a => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  }
  $('#backTop')?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  });

  /* Scroll reveals */
  const revealEls = $$('.reveal');
  if (reducedMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach(el => el.classList.add('is-visible'));
  } else {
    const revObs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05, rootMargin: '0px 0px -20px 0px' });
    revealEls.forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.96) el.classList.add('is-visible');
      else revObs.observe(el);
    });
  }

  /* Active nav highlighting */
  const navMap = new Map($$('.nav-links a').map(a => [a.getAttribute('href')?.slice(1), a]));
  if ('IntersectionObserver' in window) {
    const secObs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        navMap.forEach(a => a.classList.remove('is-active'));
        navMap.get(entry.target.id)?.classList.add('is-active');
      });
    }, { rootMargin: '-38% 0px -52% 0px' });
    ['home', 'features', 'how-it-works', 'network', 'about'].forEach(id => {
      const sec = document.getElementById(id);
      if (sec) secObs.observe(sec);
    });
  }

  /* Statistics counter animation */
  let statsAnimated = false;
  function animateCounters() {
    if (statsAnimated || !state.stations.length) return;
    statsAnimated = true;
    $$('.stat-num[data-stat]').forEach(el => {
      const key = el.dataset.stat;
      const suffix = el.dataset.suffix || '';
      const target = Number(state.stats[key] ?? 0);
      if (reducedMotion) {
        el.textContent = target.toLocaleString('en-IN') + suffix;
        return;
      }
      const start = performance.now();
      const dur = 950;
      const tick = now => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = Math.round(target * eased).toLocaleString('en-IN') + suffix;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  const statsBand = $('.stats-band');
  if (statsBand && 'IntersectionObserver' in window && !reducedMotion) {
    const stObs = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        animateCounters();
        stObs.disconnect();
      }
    }, { threshold: 0.25 });
    stObs.observe(statsBand);
  }

  /* SVG Schematic Renderer shared between Hero and Live Route Demo */
  function project(st) {
    return [38 + st[3] * 5.64, 30 + st[4] * 2.95];
  }
  function edgeControl(a, b) {
    const [u, v] = a[0] < b[0] ? [a, b] : [b, a];
    const [x1, y1] = project(u), [x2, y2] = project(v);
    const dx = x2 - x1, dy = y2 - y1;
    return [(x1 + x2) / 2 - dy * 0.08, (y1 + y2) / 2 + dx * 0.08];
  }
  function curvedEdgeD(a, b) {
    const [x1, y1] = project(a), [x2, y2] = project(b);
    const [cx, cy] = edgeControl(a, b);
    return `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }

  function renderNetworkSvg(svg, options = {}) {
    const { activePath = [], interactiveHero = false, trainRoutes = [] } = options;
    svg.innerHTML = '';
    const activeEdges = new Set();
    for (let i = 1; i < activePath.length; i++) {
      const a = Math.min(activePath[i - 1], activePath[i]);
      const b = Math.max(activePath[i - 1], activePath[i]);
      activeEdges.add(`${a}-${b}`);
    }

    const trackGroup = svgEl('g');
    const activeGroup = svgEl('g');
    const animPaths = [];

    state.tracks.forEach(([a, b, km, min, closed]) => {
      const sa = stationById(a), sb = stationById(b);
      if (!sa || !sb) return;
      const d = curvedEdgeD(sa, sb);
      const isSelected = activeEdges.has(`${Math.min(a, b)}-${Math.max(a, b)}`);
      const cls = ['svg-track'];
      if (closed) cls.push('is-closed');
      else if (activePath.length && !isSelected) cls.push('is-dim');

      const p = svgEl('path', { d, class: cls.join(' ') });
      p.appendChild(svgEl('title')).textContent = `${sa[2]} – ${sb[2]} (${km} km · ${min} min${closed ? ' · Closed' : ''})`;
      trackGroup.appendChild(p);

      if (isSelected && !closed) {
        const hi = svgEl('path', { d, class: 'svg-track is-active svg-draw' });
        activeGroup.appendChild(hi);
        animPaths.push(hi);
      }
    });
    svg.append(trackGroup, activeGroup);

    requestAnimationFrame(() => {
      animPaths.forEach(p => {
        try { p.style.setProperty('--len', String(Math.ceil(p.getTotalLength()))); } catch {}
      });
    });

    /* Moving train / route markers */
    const trainLayer = svgEl('g');
    svg.appendChild(trainLayer);
    const movers = [];

    if (!reducedMotion) {
      const routesToAnimate = trainRoutes.length ? trainRoutes : (activePath.length >= 2 ? [activePath] : []);
      routesToAnimate.forEach((routeIds, idx) => {
        const pts = [];
        for (let i = 1; i < routeIds.length; i++) {
          const sa = stationById(routeIds[i - 1]), sb = stationById(routeIds[i]);
          if (sa && sb) pts.push(curvedEdgeD(sa, sb));
        }
        if (!pts.length) return;
        const fullD = pts.map((seg, i) => i === 0 ? seg : seg.replace(/^M[\d.]+ [\d.]+ /, '')).join(' ');
        const guide = svgEl('path', { d: fullD, fill: 'none', stroke: 'none' });
        trainLayer.appendChild(guide);
        const marker = svgEl('circle', {
          r: idx === 0 ? '4.8' : '3.8',
          fill: idx === 0 ? '#C96A48' : '#30302A',
          stroke: '#FAF9F5',
          'stroke-width': '1.8'
        });
        trainLayer.appendChild(marker);
        movers.push({ guide, marker, speed: idx === 0 ? 0.00018 : 0.00013, offset: idx * 0.42 });
      });
    }

    /* Station nodes & labels */
    const nodeGroup = svgEl('g');
    state.stations.forEach(st => {
      const [id, code, label] = st;
      const [cx, cy] = project(st);
      const onPath = activePath.includes(id);
      const g = svgEl('g', { class: 'svg-node', transform: `translate(${cx.toFixed(1)},${cy.toFixed(1)})`, tabindex: '0', role: 'button', 'aria-label': `${label} (${code})` });

      if (onPath && !reducedMotion && (id === activePath[0] || id === activePath[activePath.length - 1])) {
        g.appendChild(svgEl('circle', { r: '7', class: 'svg-pulse' }));
      }
      const dot = svgEl('circle', {
        r: onPath ? '7' : '5.5',
        fill: onPath ? '#C96A48' : '#FFFFFF',
        stroke: onPath ? '#FAF9F5' : '#30302A',
        'stroke-width': onPath ? '2.4' : '2'
      });
      const textY = code === 'BRC' ? 20 : (cy < 190 ? -13 : 20);
      const textX = code === 'BRC' ? -6 : 0;
      const txt = svgEl('text', {
        x: textX,
        y: textY,
        'text-anchor': 'middle',
        'font-family': "'Instrument Serif', Georgia, serif",
        'font-size': '15.5',
        'font-weight': '400',
        fill: '#30302A',
        stroke: '#FAF9F5',
        'stroke-width': '4.5',
        'paint-order': 'stroke'
      });
      txt.textContent = label.length > 14 ? code : label;
      g.append(dot, txt);

      if (interactiveHero) {
        const inspect = () => {
          const conns = state.tracks.filter(t => t[0] === id || t[1] === id);
          const openCount = conns.filter(t => !t[4]).length;
          const hint = $('#heroStationHint');
          if (hint) hint.textContent = `${label} (${code}) · ${openCount}/${conns.length} active track connections`;
        };
        g.addEventListener('mouseenter', inspect);
        g.addEventListener('focus', inspect);
        g.addEventListener('click', () => {
          inspect();
          const corr = $('#heroCorridor');
          const adj = state.tracks.find(t => !t[4] && (t[0] === id || t[1] === id));
          if (adj && corr) {
            const other = stationById(adj[0] === id ? adj[1] : adj[0]);
            if (other) corr.textContent = `${code} ↔ ${other[1]} · ${adj[2]} km`;
          }
        });
      }
      nodeGroup.appendChild(g);
    });
    svg.appendChild(nodeGroup);

    const rafKey = svg.id === 'heroSvg' ? 'heroRaf' : 'demoRaf';
    cancelAnimationFrame(state[rafKey]);
    if (movers.length) {
      const lengths = movers.map(m => m.guide.getTotalLength());
      const animate = now => {
        movers.forEach((m, i) => {
          const total = lengths[i];
          if (!total) return;
          const t = (now * m.speed + m.offset) % 1;
          const pt = m.guide.getPointAtLength(t * total);
          m.marker.setAttribute('cx', pt.x.toFixed(1));
          m.marker.setAttribute('cy', pt.y.toFixed(1));
        });
        state[rafKey] = requestAnimationFrame(animate);
      };
      state[rafKey] = requestAnimationFrame(animate);
    }
  }

  /* Interactive Route Demo (C backend GET /api/public/route) */
  function populateSelects() {
    const fromEl = $('#demoFrom');
    const toEl = $('#demoTo');
    if (!fromEl || !toEl) return;
    const opts = state.stations.map(([id, code, name]) => `<option value="${id}">${name} (${code})</option>`).join('');
    fromEl.innerHTML = opts;
    toEl.innerHTML = opts;
    if (state.stations.length >= 2) {
      fromEl.value = String(state.stations[0][0]);
      toEl.value = String(stationById(5) ? 5 : state.stations[state.stations.length - 1][0]);
    }
  }

  function staticSeed() {
    return {
      stations: [[1,'ADI','Ahmedabad',14,19],[2,'BRC','Vadodara',29,39],[3,'ST','Surat',29,67],[4,'BVI','Borivali',44,84],[5,'MMCT','Mumbai Central',65,84],[6,'RTM','Ratlam',56,19],[7,'DHD','Dahod',44,39],[8,'BSL','Bhusaval',75,51],[9,'NK','Nashik Road',75,70],[10,'INDB','Indore',86,19]],
      tracks: [[1,2,100,85,0],[2,3,130,100,0],[3,4,233,155,0],[4,5,30,40,0],[2,7,148,145,0],[6,7,114,100,0],[6,10,135,130,0],[8,10,330,310,0],[8,9,257,210,0],[5,9,171,165,0],[3,8,335,300,0],[1,6,390,245,0]],
      trains: [[12934,'Karnavati Express',365,[1,2,3,4,5]],[19019,'Western Express',435,[5,4,3,2,7,6]],[22944,'Malwa Link',495,[10,8,9,5]],[19045,'Tapti Express',570,[3,8,9]],[12931,'Gujarat Intercity',860,[5,4,3,2,1]],[19310,'Narmada Express',1090,[10,6,7,2]]]
    };
  }
  function staticPublicData() {
    let db;
    try { db = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null') || staticSeed(); } catch { db = staticSeed(); }
    let authed = false;
    try { authed = sessionStorage.getItem(DEMO_AUTH_KEY) === '1'; } catch {}
    return {
      authenticated: authed,
      stats: {
        stations: db.stations.length,
        tracks: db.tracks.length,
        openTracks: db.tracks.filter(t => !t[4]).length,
        trains: db.trains.length,
        distanceKm: db.tracks.reduce((s, t) => s + t[2], 0)
      },
      stations: db.stations,
      tracks: db.tracks
    };
  }
  function staticRoute(fromId, toId, fast) {
    const a = Number(fromId), b = Number(toId);
    if (!stationById(a) || !stationById(b) || a === b) throw new Error('Choose two different stations.');
    const cost = new Map(state.stations.map(s => [s[0], Infinity]));
    const parent = new Map();
    const used = new Set();
    cost.set(a, 0);
    for (;;) {
      let u = null, best = Infinity;
      for (const [id] of state.stations) if (!used.has(id) && cost.get(id) < best) { best = cost.get(id); u = id; }
      if (u === null) throw new Error('No open path between these stations.');
      if (u === b) break;
      used.add(u);
      for (const [x, y, km, min, closed] of state.tracks) {
        if (closed || (x !== u && y !== u)) continue;
        const v = x === u ? y : x;
        const next = best + (fast ? min : km);
        if (next < (cost.get(v) ?? Infinity)) { cost.set(v, next); parent.set(v, u); }
      }
    }
    const path = [];
    for (let v = b; v !== undefined; v = parent.get(v)) { path.push(v); if (v === a) break; }
    let km = 0, minutes = 0;
    path.reverse();
    for (let i = 1; i < path.length; i++) {
      const tr = state.tracks.find(t => (t[0] === path[i - 1] && t[1] === path[i]) || (t[0] === path[i] && t[1] === path[i - 1]));
      if (tr) { km += tr[2]; minutes += tr[3]; }
    }
    return { path, km, minutes };
  }

  async function runDemoRoute() {
    const from = $('#demoFrom')?.value;
    const to = $('#demoTo')?.value;
    const mode = $('input[name="demoMode"]:checked')?.value || $('input[name="mode"]:checked')?.value || '0';
    const kmEl = $('#resKm');
    const minEl = $('#resMin');
    const stopsEl = $('#resStops');
    const titleEl = $('#demoRouteTitle');
    const srcEl = $('#resSource');

    if (!from || !to) return;
    try {
      let data;
      if (staticMode) {
        data = staticRoute(from, to, mode === '1');
      } else {
        const res = await fetch(`/api/public/route?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&mode=${encodeURIComponent(mode)}`);
        const text = await res.text();
        if (!res.ok) throw new Error(text || 'Could not compute route.');
        data = JSON.parse(text);
      }
      const codes = data.path.map(id => stationById(id)?.[1] || id);
      const names = data.path.map(id => stationById(id)?.[2] || id);
      if (kmEl) kmEl.textContent = `${data.km} km`;
      if (minEl) minEl.textContent = formatMinutes(data.minutes);
      if (stopsEl) {
        stopsEl.classList.remove('is-error');
        stopsEl.textContent = names.join(' → ');
      }
      if (titleEl) titleEl.textContent = `${codes[0]} → ${codes[codes.length - 1]}`;
      if (srcEl) srcEl.textContent = staticMode
        ? `Calculated in browser preview (${mode === '1' ? 'fastest time' : 'shortest distance'})`
        : `Computed live by C Dijkstra (${mode === '1' ? 'fastest time' : 'shortest distance'})`;
      const demoSvg = $('#demoSvg');
      if (demoSvg) renderNetworkSvg(demoSvg, { activePath: data.path });
    } catch (err) {
      if (kmEl) kmEl.textContent = '—';
      if (minEl) minEl.textContent = '—';
      if (stopsEl) {
        stopsEl.classList.add('is-error');
        stopsEl.textContent = err.message;
      }
      if (titleEl) titleEl.textContent = 'No route';
      const demoSvg = $('#demoSvg');
      if (demoSvg) renderNetworkSvg(demoSvg, { activePath: [] });
    }
  }

  $('#demoForm')?.addEventListener('submit', e => {
    e.preventDefault();
    runDemoRoute();
  });
  $$('input[name="mode"]', $('#demoForm') || document).forEach(r => r.addEventListener('change', runDemoRoute));
  $('#demoSwap')?.addEventListener('click', () => {
    const a = $('#demoFrom'), b = $('#demoTo');
    if (!a || !b) return;
    [a.value, b.value] = [b.value, a.value];
    runDemoRoute();
  });

  /* How It Works scroll-driven rail progress */
  const howShell = $('#howShell');
  const howProgress = $('#howProgress');
  const stepCards = $$('.step-card', howShell || document);
  function updateHowProgress() {
    if (!howShell || !howProgress) return;
    const rect = howShell.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const ratio = Math.max(0, Math.min(1, (vh * 0.78 - rect.top) / Math.max(180, rect.height * 0.85)));
    howProgress.style.strokeDashoffset = String(Math.round(880 * (1 - ratio)));
    stepCards.forEach((card, i) => {
      card.classList.toggle('is-lit', ratio >= i * 0.34 + 0.08);
    });
  }
  if (howShell) {
    window.addEventListener('scroll', updateHowProgress, { passive: true });
    updateHowProgress();
  }

  /* Technology section: Animated Dijkstra Exploration Visualizer (ADI -> RTM) */
  const algoNodes = [
    { id: 'ADI', label: 'Ahmedabad', x: 64, y: 74 },
    { id: 'BRC', label: 'Vadodara', x: 185, y: 174 },
    { id: 'ST', label: 'Surat', x: 185, y: 228 },
    { id: 'DHD', label: 'Dahod', x: 315, y: 174 },
    { id: 'RTM', label: 'Ratlam', x: 446, y: 74 }
  ];
  const algoEdges = [
    ['ADI', 'BRC', 100],
    ['ADI', 'RTM', 390],
    ['BRC', 'ST', 130],
    ['BRC', 'DHD', 148],
    ['DHD', 'RTM', 114]
  ];
  const algoSteps = [
    {
      current: 'ADI',
      settled: [],
      relaxing: [],
      costs: { ADI: '0', BRC: '∞', ST: '∞', DHD: '∞', RTM: '∞' },
      finalPath: [],
      msg: 'Step 1: Initialize source ADI = 0 km; all other station costs = ∞.'
    },
    {
      current: 'ADI',
      settled: ['ADI'],
      relaxing: ['ADI-BRC', 'ADI-RTM'],
      costs: { ADI: '0', BRC: '100', ST: '∞', DHD: '∞', RTM: '390' },
      finalPath: [],
      msg: 'Step 2: Visit ADI (0 km) — relax Vadodara = 100 km and direct Ratlam = 390 km.'
    },
    {
      current: 'BRC',
      settled: ['ADI', 'BRC'],
      relaxing: ['BRC-ST', 'BRC-DHD'],
      costs: { ADI: '0', BRC: '100', ST: '230', DHD: '248', RTM: '390' },
      finalPath: [],
      msg: 'Step 3: Pick minimum unvisited Vadodara (100 km) — update Surat = 230, Dahod = 248.'
    },
    {
      current: 'ST',
      settled: ['ADI', 'BRC', 'ST'],
      relaxing: [],
      costs: { ADI: '0', BRC: '100', ST: '230', DHD: '248', RTM: '390' },
      finalPath: [],
      msg: 'Step 4: Settle Surat (230 km) — no shorter unvisited neighbor to Ratlam.'
    },
    {
      current: 'DHD',
      settled: ['ADI', 'BRC', 'ST', 'DHD'],
      relaxing: ['DHD-RTM'],
      costs: { ADI: '0', BRC: '100', ST: '230', DHD: '248', RTM: '362' },
      finalPath: [],
      msg: 'Step 5: Visit Dahod (248 km) — 248 + 114 = 362 km beats direct 390 km to Ratlam!'
    },
    {
      current: 'RTM',
      settled: ['ADI', 'BRC', 'ST', 'DHD', 'RTM'],
      relaxing: [],
      costs: { ADI: '0', BRC: '100', ST: '230', DHD: '248', RTM: '362' },
      finalPath: ['ADI-BRC', 'BRC-DHD', 'DHD-RTM'],
      msg: 'Step 6: Destination RTM settled at 362 km. Backtrack path: ADI → BRC → DHD → RTM.'
    }
  ];

  function renderAlgoStep() {
    const svg = $('#algoSvg');
    const log = $('#algoLog');
    if (!svg) return;
    const step = algoSteps[state.algoIndex];
    svg.innerHTML = '';
    const byId = id => algoNodes.find(n => n.id === id);

    algoEdges.forEach(([u, v, w]) => {
      const a = byId(u), b = byId(v);
      const key = `${u}-${v}`;
      const isFinal = step.finalPath.includes(key);
      const isRelax = step.relaxing.includes(key);
      const stroke = isFinal || isRelax ? '#C96A48' : '#C5C2B8';
      const line = svgEl('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke,
        'stroke-width': isFinal ? '4.5' : isRelax ? '3.5' : '2.2',
        'stroke-dasharray': isRelax ? '5 4' : 'none',
        'stroke-linecap': 'round'
      });
      svg.appendChild(line);

      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - (u === 'ADI' && v === 'RTM' ? 10 : 6);
      const wt = svgEl('text', {
        x: mx, y: my,
        'text-anchor': 'middle',
        'font-family': "'Instrument Serif', Georgia, serif",
        'font-size': '14',
        fill: isFinal || isRelax ? '#B85A3B' : '#77756C',
        'font-weight': '400',
        stroke: '#FAF9F5',
        'stroke-width': '4',
        'paint-order': 'stroke'
      });
      wt.textContent = `${w} km`;
      svg.appendChild(wt);
    });

    algoNodes.forEach(n => {
      const isCur = step.current === n.id;
      const isSettled = step.settled.includes(n.id);
      const inFinal = step.finalPath.length && ['ADI', 'BRC', 'DHD', 'RTM'].includes(n.id);
      const g = svgEl('g', { transform: `translate(${n.x},${n.y})` });
      if (isCur) {
        g.appendChild(svgEl('circle', { r: '21', fill: 'none', stroke: '#C96A48', 'stroke-width': '1.6', 'stroke-dasharray': '3 3' }));
      }
      g.appendChild(svgEl('circle', {
        r: '15',
        fill: inFinal ? '#C96A48' : isSettled ? '#F3F1EB' : '#FFFFFF',
        stroke: isCur || inFinal ? '#C96A48' : '#30302A',
        'stroke-width': isCur ? '2.4' : '1.8'
      }));
      const code = svgEl('text', {
        y: '4.5', 'text-anchor': 'middle', 'font-family': "'Instrument Serif', Georgia, serif", 'font-size': '13', 'font-weight': '400',
        fill: inFinal ? '#FFFFFF' : '#30302A'
      });
      code.textContent = n.id;
      const cost = svgEl('text', {
        y: '-23', 'text-anchor': 'middle', 'font-family': "'Instrument Serif', Georgia, serif", 'font-size': '14', 'font-weight': '400',
        fill: step.costs[n.id] === '∞' ? '#77756C' : '#B85A3B'
      });
      cost.textContent = step.costs[n.id] === '∞' ? '∞' : `${step.costs[n.id]} km`;
      g.append(code, cost);
      svg.appendChild(g);
    });

    if (log) log.textContent = step.msg;
  }

  function startAlgoLoop() {
    clearInterval(state.algoTimer);
    if (!state.algoPlaying) return;
    state.algoTimer = setInterval(() => {
      state.algoIndex = (state.algoIndex + 1) % algoSteps.length;
      renderAlgoStep();
    }, 1700);
  }
  const playBtn = $('#algoPlay');
  if (playBtn) {
    playBtn.textContent = state.algoPlaying ? 'Pause' : 'Play';
    playBtn.addEventListener('click', () => {
      state.algoPlaying = !state.algoPlaying;
      playBtn.textContent = state.algoPlaying ? 'Pause' : 'Play';
      if (state.algoPlaying) startAlgoLoop();
      else clearInterval(state.algoTimer);
    });
  }
  $('#algoStep')?.addEventListener('click', () => {
    state.algoPlaying = false;
    if (playBtn) playBtn.textContent = 'Play';
    clearInterval(state.algoTimer);
    state.algoIndex = (state.algoIndex + 1) % algoSteps.length;
    renderAlgoStep();
  });
  $('#algoReset')?.addEventListener('click', () => {
    state.algoIndex = 0;
    renderAlgoStep();
  });
  renderAlgoStep();
  startAlgoLoop();

  /* Editable academic metadata placeholders */
  const META_KEY = 'raildesk_academic_meta_v1';
  const metaInputs = $$('input[data-meta]');
  try {
    const saved = JSON.parse(localStorage.getItem(META_KEY) || '{}');
    metaInputs.forEach(inp => { if (saved[inp.dataset.meta]) inp.value = saved[inp.dataset.meta]; });
  } catch {}
  metaInputs.forEach(inp => {
    inp.addEventListener('input', () => {
      try {
        const next = {};
        metaInputs.forEach(i => { if (i.value.trim()) next[i.dataset.meta] = i.value; });
        localStorage.setItem(META_KEY, JSON.stringify(next));
      } catch {}
    });
  });
  $('#resetMeta')?.addEventListener('click', () => {
    metaInputs.forEach(i => { i.value = ''; });
    try { localStorage.removeItem(META_KEY); } catch {}
  });

  /* Hydrate from C Backend GET /api/public (with static preview fallback off-localhost) */
  function hydrate(data) {
    state.stations = data.stations || [];
    state.tracks = data.tracks || [];
    state.stats = data.stats || state.stats;
    state.authenticated = Boolean(data.authenticated);

    const appTarget = staticMode ? 'index.html?app=1' : '/dashboard';
    const loginTarget = staticMode ? 'index.html?app=1' : '/login';
    if (state.authenticated) {
      $$('.auth-link').forEach(a => { a.href = appTarget; a.textContent = 'Dashboard'; });
      $$('.auth-cta').forEach(a => { a.href = appTarget; });
    } else {
      $$('.auth-link').forEach(a => { a.href = loginTarget; a.textContent = 'Log In'; });
      $$('.auth-cta').forEach(a => { a.href = staticMode ? 'index.html?app=1' : (a.classList.contains('btn-sm') ? '/login' : '/dashboard'); });
    }

    const heroStatus = $('#heroStatus span:last-child');
    if (heroStatus) {
      heroStatus.textContent = `${staticMode ? 'Static preview' : 'Network operational'} · ${state.stats.openTracks} of ${state.stats.tracks} corridors open`;
    }

    const heroSvg = $('#heroSvg');
    if (heroSvg) {
      const defaultCorridor = [1, 2, 3, 4, 5].every(id => stationById(id)) ? [1, 2, 3, 4, 5] : state.stations.slice(0, 3).map(s => s[0]);
      const secondaryCorridor = [1, 6, 10, 8].every(id => stationById(id)) ? [1, 6, 10, 8] : [];
      renderNetworkSvg(heroSvg, {
        activePath: defaultCorridor,
        interactiveHero: true,
        trainRoutes: secondaryCorridor.length ? [defaultCorridor, secondaryCorridor] : [defaultCorridor]
      });
    }

    populateSelects();
    runDemoRoute();
    if (reducedMotion || (statsBand && statsBand.getBoundingClientRect().top < window.innerHeight)) {
      animateCounters();
    }
  }

  async function initPublicData() {
    try {
      const res = await fetch('/api/public');
      if (!res.ok) throw new Error('Public endpoint unavailable');
      hydrate(await res.json());
    } catch {
      if (isStaticHost) {
        staticMode = true;
        hydrate(staticPublicData());
      } else {
        const heroStatus = $('#heroStatus span:last-child');
        if (heroStatus) heroStatus.textContent = 'Connect to RailDesk server to view live topology';
        const stopsEl = $('#resStops');
        if (stopsEl) stopsEl.textContent = 'C backend unavailable — start RailDesk server to calculate live routes.';
      }
    }
  }

  initPublicData();
})();
