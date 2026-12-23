/* Abirutolândia: desenha o mapa a partir de landscape.json.
   Sem bibliotecas. O desenho é um diagrama em camadas (esquerda → direita):
   apps · porta de entrada · o que roda · onde os dados ficam · mundo afora. */
(async function () {
  'use strict';

  const SVG = 'http://www.w3.org/2000/svg';
  const LAYERS = ['app', 'door', 'run', 'store', 'world'];
  const COLS = [
    { x: 176, w: 0 },
    { x: 270, w: 176 },
    { x: 544, w: 172 },
    { x: 814, w: 212 },
    { x: 1124, w: 0 },
  ];
  const W = 1316;
  const TOP = 46;
  const BOTTOM = 22;
  const H_NODE = 22;
  const H_DUMMY = 4;
  const APP_PITCH = 28;
  const GROUP_HEAD = 24;
  const GROUP_GAP = 16;

  const UI = {
    pt: {
      lede: 'Tudo o que está no ar em abiru.to e arredores. À esquerda, os apps que as pessoas abrem; para a direita, o que atende por eles, o que roda, onde os dados ficam e de quem dependem lá fora.',
      legend: 'Convenções',
      lgApp: 'app ou site',
      lgBox: 'serviço ou depósito de dados',
      lgWorld: 'serviço de terceiros',
      lgRun: 'usado a cada visita',
      lgBuild: 'usado de vez em quando (geração de dados, tarefa agendada)',
      lgTrunk: 'várias ligações para o mesmo destino',
      lgPaused: 'pausado ou só por encomenda',
      lgWhere: 'onde roda',
      hint: 'Passe o mouse ou toque em qualquer item para ver o que o sustenta e quem depende dele.',
      scrollHint: 'Arraste o mapa para os lados.',
      cols: ['apps', 'porta de entrada', 'o que roda', 'onde os dados ficam', 'mundo afora'],
      mapLabel: 'Diagrama em cinco colunas: cada app, à esquerda, liga-se à direita ao que atende por ele, ao que roda, a onde os dados ficam e aos serviços de terceiros de que depende.',
      caption: 'Uma linha liga cada coisa àquilo de que ela precisa para funcionar. Quem está mais à direita sustenta quem está à esquerda.',
      needs: 'precisa de',
      neededBy: 'quem precisa disto',
      nothing: 'nada neste mapa',
      open: 'abrir',
      code: 'código',
      privateRepo: 'código fechado',
      clear: 'limpar seleção',
      listTitle: 'Os apps, um por um',
      listLede: 'A mesma informação em texto: cada app e tudo o que entra em cena quando alguém o usa.',
      stack: 'por trás',
      surveyed: 'Levantamento de',
      dataFile: 'dados do mapa',
      source: 'código desta página',
      counts: (a, s, d, w) => `${a} apps e sites · ${s} serviços · ${d} depósitos de dados · ${w} dependências externas`,
      toggle: 'EN',
      toggleLabel: 'Read in English',
      loadError: 'Não consegui carregar os dados do mapa (landscape.json).',
    },
    en: {
      lede: 'Everything that is live on abiru.to and around it. On the left, the apps people open; to the right, what answers for them, what runs, where the data lives and who they depend on outside.',
      legend: 'Legend',
      lgApp: 'app or site',
      lgBox: 'service or data store',
      lgWorld: 'third-party service',
      lgRun: 'used on every visit',
      lgBuild: 'used now and then (data build, scheduled job)',
      lgTrunk: 'several links to the same target',
      lgPaused: 'paused or on demand only',
      lgWhere: 'where it runs',
      hint: 'Hover or tap any item to see what holds it up and who depends on it.',
      scrollHint: 'Drag the map sideways.',
      cols: ['apps', 'front door', 'what runs', 'where data lives', 'outside world'],
      mapLabel: 'Five-column diagram: each app, on the left, links rightwards to what answers for it, what runs, where its data lives and the third-party services it depends on.',
      caption: 'A line links each thing to what it needs in order to work. Whatever sits further right holds up what sits to its left.',
      needs: 'needs',
      neededBy: 'needed by',
      nothing: 'nothing on this map',
      open: 'open',
      code: 'code',
      privateRepo: 'closed source',
      clear: 'clear selection',
      listTitle: 'The apps, one by one',
      listLede: 'The same information as text: each app and everything that comes into play when someone uses it.',
      stack: 'behind it',
      surveyed: 'Surveyed on',
      dataFile: 'map data',
      source: 'source of this page',
      counts: (a, s, d, w) => `${a} apps and sites · ${s} services · ${d} data stores · ${w} outside dependencies`,
      toggle: 'PT',
      toggleLabel: 'Ler em português',
      loadError: 'Could not load the map data (landscape.json).',
    },
  };

  // ---------- language ----------
  const params = new URLSearchParams(location.search);
  let lang = params.get('lang') || safeGet('landia-lang') ||
    ((navigator.language || 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en');
  if (!UI[lang]) lang = 'pt';
  const t = (k) => UI[lang][k];
  const tx = (o) => (o && (o[lang] || o.pt)) || '';
  const nm = (n) => (typeof n.name === 'string' ? n.name : tx(n.name));

  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } }

  // ---------- data ----------
  let data;
  try {
    const res = await fetch('landscape.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch (err) {
    const p = document.getElementById('map-error');
    p.hidden = false;
    p.textContent = t('loadError');
    return;
  }

  const nodes = new Map();
  for (const n of data.nodes) {
    nodes.set(n.id, Object.assign({}, n, { L: LAYERS.indexOf(n.layer), out: [], inn: [] }));
  }
  // Uma ligação é "da casa" quando parte de um serviço, ou quando é o caminho
  // do app até a sua própria porta. As demais são usos de coisas partilhadas.
  const OWN = new Set(['door', 'host']);
  const edges = [];
  data.edges.forEach((e, i) => {
    const [from, to, verb, extra] = e;
    const opt = typeof extra === 'string' ? { when: extra } : (extra || {});
    const u = nodes.get(from), v = nodes.get(to);
    if (!u || !v || u.L >= v.L) { console.warn('ligação ignorada', e); return; }
    const edge = {
      i, from, to, verb,
      when: opt.when || 'run',
      own: !!opt.own,
      spine: u.L > 0 || OWN.has(verb),
    };
    edges.push(edge);
    u.out.push(edge);
    v.inn.push(edge);
  });

  // Do que um nó precisa (down) e quem precisa dele (up), seguindo as ligações.
  // Uma ligação marcada "own" só vale para o app dono do serviço: quem usa o
  // contador de atenção não depende, por isso, do Mercado Pago.
  function closure(id) {
    const down = new Set(), up = new Set(), E = new Set();
    const seenF = new Set(), seenB = new Set();
    (function fwd(u, purpose) {
      const node = nodes.get(u);
      for (const e of node.out) {
        const p = purpose === undefined ? (node.L === 0 ? e.verb : null) : purpose;
        if (e.own && p !== null && !OWN.has(p)) continue;
        const key = e.i + '|' + p;
        if (seenF.has(key)) continue;
        seenF.add(key);
        E.add(e.i);
        down.add(e.to);
        fwd(e.to, p);
      }
    })(id, undefined);
    (function back(v, needOwn) {
      for (const e of nodes.get(v).inn) {
        const need = needOwn || e.own;
        if (nodes.get(e.from).L === 0 && need && !OWN.has(e.verb)) continue;
        const key = e.i + '|' + need;
        if (seenB.has(key)) continue;
        seenB.add(key);
        E.add(e.i);
        up.add(e.from);
        back(e.from, need);
      }
    })(id, false);
    return { down, up, E };
  }

  // ---------- layout ----------
  // Uma ligação que salta colunas ganha pontos de passagem nas colunas do meio.
  // Ligações para o mesmo destino dividem os mesmos pontos: formam um tronco.
  const pts = new Map();
  const segs = new Map();
  for (const n of nodes.values()) {
    pts.set(n.id, { id: n.id, L: n.L, dummy: false, h: H_NODE, node: n, left: [], right: [], edges: new Set() });
  }
  function seg(a, b, e) {
    const key = a + '>' + b;
    let s = segs.get(key);
    if (!s) {
      s = { key, a: pts.get(a), b: pts.get(b), edges: [], w: 1 };
      segs.set(key, s);
      s.a.right.push(s);
      s.b.left.push(s);
    }
    s.edges.push(e);
    if (e.spine && !s.a.dummy && !s.b.dummy) s.w = Math.max(s.w, s.a.L === 0 ? 30 : 6);
  }
  for (const e of edges) {
    const u = nodes.get(e.from), v = nodes.get(e.to);
    let prev = u.id;
    for (let l = u.L + 1; l < v.L; l++) {
      const id = '~' + v.id + '@' + l;
      if (!pts.has(id)) pts.set(id, { id, L: l, dummy: true, h: H_DUMMY, left: [], right: [], edges: new Set() });
      pts.get(id).edges.add(e.i);
      seg(prev, id, e);
      prev = id;
    }
    seg(prev, v.id, e);
  }

  const layers = LAYERS.map(() => []);
  for (const p of pts.values()) layers[p.L].push(p);

  // coluna dos apps: ordem fixa, por território
  const groupMarks = [];
  let y = TOP + 8;
  for (const g of data.groups) {
    const members = layers[0].filter((p) => p.node.group === g.id);
    if (!members.length) continue;
    groupMarks.push({ g, y: y + 12 });
    y += GROUP_HEAD;
    for (const p of members) { p.cy = y + APP_PITCH / 2; y += APP_PITCH; }
    y += GROUP_GAP;
  }
  let H = y - GROUP_GAP + BOTTOM;

  const gap = (a, b) => (!b ? 0 : (a.dummy && b.dummy ? 3 : (a.dummy || b.dummy ? 5 : 7)));
  for (let l = 1; l < layers.length; l++) {
    const L = layers[l];
    let need = TOP + 8 + BOTTOM;
    L.forEach((p) => { need += p.h + 7; });
    H = Math.max(H, need);
  }
  const lo = TOP + 8, hi = H - BOTTOM;
  for (let l = 1; l < layers.length; l++) layers[l].forEach((p, i) => { p.cy = (lo + hi) / 2; p.ord = i; });

  // Cada serviço fica na altura de quem o usa pela ligação "da casa"; os
  // troncos (pontos de passagem) alinham-se entre a origem e o destino.
  const pull = (list, side) => {
    let sum = 0, w = 0;
    for (const s of list) {
      // quem não tem ninguém à esquerda (agendadores, redirecionamentos) acompanha
      // o serviço que aciona, em vez de puxá-lo para si
      const orphan = side === 'a' && s.a.L > 0 && !s.a.left.length;
      const k = orphan ? 0.2 : s.w;
      sum += s[side].cy * k;
      w += k;
    }
    return w ? sum / w : null;
  };
  function resolve(L) {
    L.sort((a, b) => a.cy - b.cy || a.ord - b.ord);
    L.forEach((p, i) => { p.ord = i; });
    let y0 = lo;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      const d = y0 - (p.cy - p.h / 2);
      if (d > 0) p.cy += d;
      y0 = p.cy + p.h / 2 + gap(p, L[i + 1]);
    }
    const last = L[L.length - 1];
    const over = last ? last.cy + last.h / 2 - hi : 0;
    if (over > 0) {
      last.cy -= over;
      for (let i = L.length - 2; i >= 0; i--) {
        const p = L[i], q = L[i + 1];
        const d = p.cy + p.h / 2 + gap(p, q) - (q.cy - q.h / 2);
        if (d > 0) p.cy -= d;
      }
    }
  }
  for (let it = 0, alpha = 1; it < 90; it++, alpha *= 0.97) {
    for (let l = 1; l < layers.length; l++) {
      for (const p of layers[l]) {
        let t;
        if (p.dummy) {
          const a = pull(p.left, 'a'), b = pull(p.right, 'b');
          t = (a + 2 * b) / 3;
        } else {
          t = pull(p.left, 'a');
          if (t === null) t = pull(p.right, 'b');
        }
        if (t !== null) p.cy += (t - p.cy) * alpha;
      }
      resolve(layers[l]);
    }
    for (let l = layers.length - 2; l >= 1; l--) {
      for (const p of layers[l]) {
        let t = null;
        if (p.dummy) {
          const a = pull(p.left, 'a'), b = pull(p.right, 'b');
          t = (a + 2 * b) / 3;
        } else if (!p.left.length) {
          t = pull(p.right, 'b');
        }
        if (t !== null) p.cy += (t - p.cy) * alpha;
      }
      resolve(layers[l]);
    }
  }
  for (const p of pts.values()) p.cy = Math.round(p.cy * 2) / 2;

  // ---------- drawing ----------
  const svg = document.getElementById('map');
  const el = (name, attrs, parent) => {
    const n = document.createElementNS(SVG, name);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const xl = (p) => COLS[p.L].x;
  const xr = (p) => COLS[p.L].x + COLS[p.L].w;

  if (document.fonts && document.fonts.load) {
    try {
      await Promise.race([
        Promise.all([document.fonts.load('600 12px Archivo'), document.fonts.load('italic 600 12px Archivo')]),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    } catch (e) { /* segue com a fonte que houver */ }
  }

  let selected = null;
  let hovered = null;
  const nodeEls = new Map();
  const segEls = [];
  let gLabels, gHeads;

  function draw() {
    svg.textContent = '';
    nodeEls.clear();
    segEls.length = 0;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('aria-label', t('mapLabel'));

    // moldura de folha, com marcas a cada 100 unidades
    const frame = el('g', { class: 'frame', 'aria-hidden': 'true' }, svg);
    el('rect', { x: 0.5, y: 0.5, width: W - 1, height: H - 1 }, frame);
    for (let x = 100; x < W; x += 100) {
      el('line', { x1: x, y1: 0, x2: x, y2: 5 }, frame);
      el('line', { x1: x, y1: H - 5, x2: x, y2: H }, frame);
    }
    for (let yy = 100; yy < H; yy += 100) {
      el('line', { x1: 0, y1: yy, x2: 5, y2: yy }, frame);
      el('line', { x1: W - 5, y1: yy, x2: W, y2: yy }, frame);
    }

    gHeads = el('g', { class: 'heads' }, svg);
    t('cols').forEach((label, i) => {
      const c = COLS[i];
      const attrs = { y: 26, class: 'col-head' };
      if (i === 0) { attrs.x = c.x + 5; attrs['text-anchor'] = 'end'; }
      else if (i === COLS.length - 1) { attrs.x = c.x - 5; attrs['text-anchor'] = 'start'; }
      else { attrs.x = c.x + c.w / 2; attrs['text-anchor'] = 'middle'; }
      el('text', attrs, gHeads).textContent = label;
    });
    el('line', { x1: 14, y1: 36, x2: W - 14, y2: 36, class: 'head-rule' }, gHeads);
    for (const m of groupMarks) {
      el('text', { x: COLS[0].x + 5, y: m.y, 'text-anchor': 'end', class: 'group-head' }, gHeads).textContent = tx(m.g);
    }

    // ligações
    const gSeg = el('g', { class: 'segs' }, svg);
    const width = (n) => (1.15 + 0.42 * Math.min(n - 1, 7)).toFixed(2);
    for (const s of segs.values()) {
      const x1 = xr(s.a), x2 = xl(s.b), mx = (x1 + x2) / 2;
      const build = s.edges.every((e) => e.when === 'build');
      const path = el('path', {
        d: `M${x1} ${s.a.cy}C${mx} ${s.a.cy} ${mx} ${s.b.cy} ${x2} ${s.b.cy}`,
        class: 'seg' + (build ? ' build' : '') + (s.edges.some((e) => e.spine) ? ' spine' : ''),
        'stroke-width': width(s.edges.length),
      }, gSeg);
      segEls.push({ path, ids: s.edges.map((e) => e.i), n: s.edges.length });
    }
    for (const p of pts.values()) {
      if (!p.dummy) continue;
      const through = edges.filter((e) => p.edges.has(e.i));
      const build = through.every((e) => e.when === 'build');
      const path = el('path', {
        d: `M${xl(p)} ${p.cy}H${xr(p)}`,
        class: 'seg' + (build ? ' build' : '') + (through.some((e) => e.spine) ? ' spine' : ''),
        'stroke-width': width(through.length),
      }, gSeg);
      segEls.push({ path, ids: through.map((e) => e.i), n: through.length });
    }

    // nós
    const gNodes = el('g', { class: 'nodes' }, svg);
    for (const p of pts.values()) {
      if (p.dummy) continue;
      const n = p.node;
      const g = el('g', {
        class: `node ${n.layer} prov-${n.provider || 'none'}` + (n.status ? ' paused' : ''),
        tabindex: 0, role: 'button', 'data-id': n.id,
        'aria-label': `${nm(n)}${n.kind ? ', ' + n.kind : ''}. ${tx(n)}`,
      }, gNodes);
      if (n.layer === 'app') {
        el('rect', { x: 8, y: p.cy - APP_PITCH / 2, width: xl(p) + 4, height: APP_PITCH, class: 'hit' }, g);
        el('circle', { cx: xl(p), cy: p.cy, r: 4.2, class: 'dot' }, g);
        el('text', { x: xl(p) - 11, y: p.cy + 4.4, 'text-anchor': 'end', class: 'name' }, g).textContent = nm(n);
      } else if (n.layer === 'world') {
        el('rect', { x: xl(p) - 10, y: p.cy - H_NODE / 2, width: W - xl(p) - 2, height: H_NODE, class: 'hit' }, g);
        el('circle', { cx: xl(p), cy: p.cy, r: 4.2, class: 'ring' }, g);
        el('text', { x: xl(p) + 11, y: p.cy + 4.2, class: 'name' }, g).textContent = nm(n);
      } else {
        const x = xl(p), w = COLS[p.L].w, top = p.cy - H_NODE / 2;
        el('rect', { x, y: top, width: w, height: H_NODE, rx: 2.5, class: 'box' }, g);
        el('rect', { x, y: top, width: 4.5, height: H_NODE, rx: 1, class: 'stripe' }, g);
        const name = el('text', { x: x + 11, y: p.cy + 4.2, class: 'name' }, g);
        name.textContent = nm(n);
        const kind = el('text', { x: x + w - 7, y: p.cy + 3.6, 'text-anchor': 'end', class: 'kind' }, g);
        kind.textContent = n.kind || '';
        // cabe? senão, tira o tipo; se ainda não couber, aperta o nome
        const nameW = name.getComputedTextLength();
        const kindW = kind.getComputedTextLength();
        if (nameW + kindW > w - 26) {
          kind.remove();
          if (nameW > w - 18) {
            name.setAttribute('textLength', w - 18);
            name.setAttribute('lengthAdjust', 'spacingAndGlyphs');
          }
        }
      }
      el('title', null, g).textContent = tx(n);
      nodeEls.set(n.id, g);
    }
    gLabels = el('g', { class: 'elabels', 'aria-hidden': 'true' }, svg);
    paint();
  }

  // ---------- highlight ----------
  function paint() {
    const id = hovered || selected;
    svg.classList.toggle('has-sel', !!id);
    gLabels.textContent = '';
    if (!id) {
      for (const g of nodeEls.values()) g.classList.remove('hi', 'sel');
      for (const s of segEls) s.path.classList.remove('hi');
      return;
    }
    const c = closure(id);
    for (const [nid, g] of nodeEls) {
      g.classList.toggle('hi', nid === id || c.down.has(nid) || c.up.has(nid));
      g.classList.toggle('sel', nid === id);
    }
    for (const s of segEls) s.path.classList.toggle('hi', s.ids.some((i) => c.E.has(i)));
    // rótulo de cada ligação destacada, junto ao destino
    const byTarget = new Map();
    for (const e of edges) {
      if (!c.E.has(e.i) || !e.verb) continue;
      if (!byTarget.has(e.to)) byTarget.set(e.to, new Set());
      byTarget.get(e.to).add(tx(data.verbs[e.verb]) || e.verb);
    }
    for (const [to, set] of byTarget) {
      if (set.size > 2) continue;
      const p = pts.get(to);
      el('text', { x: xl(p) - 9, y: p.cy - 5.5, 'text-anchor': 'end', class: 'elabel' }, gLabels)
        .textContent = Array.from(set).join(' · ');
    }
  }

  // ---------- dock ----------
  const dock = document.getElementById('dock');
  const provName = (n) => (n.provider && data.providers[n.provider] ? tx(data.providers[n.provider]) : '');

  function chip(n, verb) {
    const a = document.createElement('a');
    a.href = '#' + n.id;
    a.className = 'chip prov-' + (n.provider || 'none') + ' l-' + n.layer;
    a.textContent = nm(n);
    if (verb) {
      const s = document.createElement('span');
      s.textContent = verb;
      a.appendChild(s);
    }
    return a;
  }

  function fillDock() {
    if (!selected) { dock.hidden = true; return; }
    const n = nodes.get(selected);
    dock.hidden = false;
    dock.querySelector('.dock-kind').textContent =
      [n.layer === 'app' ? tx((data.groups.find((g) => g.id === n.group)) || {}) : n.kind, provName(n), tx(n.status)]
        .filter(Boolean).join(' · ');
    dock.querySelector('h2').textContent = nm(n);
    dock.querySelector('.dock-desc').textContent = tx(n);
    const links = dock.querySelector('.dock-links');
    links.textContent = '';
    if (n.url) {
      const a = document.createElement('a');
      a.href = n.url; a.rel = 'noopener';
      a.textContent = n.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
      links.appendChild(a);
    }
    if (n.repo) {
      const a = document.createElement('a');
      a.href = 'https://github.com/' + n.repo; a.rel = 'noopener';
      a.textContent = t('code') + ': ' + n.repo;
      links.appendChild(a);
    } else if (n.private) {
      const s = document.createElement('span');
      s.textContent = t('privateRepo');
      links.appendChild(s);
    }
    const fill = (sel, title, list, key) => {
      const box = dock.querySelector(sel);
      box.textContent = '';
      const h = document.createElement('h3');
      h.textContent = title;
      box.appendChild(h);
      if (!list.length) {
        const p = document.createElement('p');
        p.className = 'none';
        p.textContent = t('nothing');
        box.appendChild(p);
        return;
      }
      const ul = document.createElement('div');
      ul.className = 'chips';
      const seen = new Map();
      for (const e of list) {
        const other = nodes.get(e[key]);
        const verb = tx(data.verbs[e.verb]) || '';
        if (seen.has(other.id)) {
          const s = seen.get(other.id).querySelector('span');
          if (s && verb && !s.textContent.includes(verb)) s.textContent += ', ' + verb;
          continue;
        }
        const c = chip(other, verb);
        seen.set(other.id, c);
        ul.appendChild(c);
      }
      box.appendChild(ul);
    };
    fill('.dock-needs', t('needs'), n.out, 'to');
    fill('.dock-needed', t('neededBy'), n.inn, 'from');
    dock.querySelector('.dock-close').setAttribute('aria-label', t('clear'));
  }

  function select(id, opts) {
    selected = id && nodes.has(id) ? id : null;
    hovered = null;
    paint();
    fillDock();
    const hash = selected ? '#' + selected : location.pathname + location.search;
    if (!opts || !opts.keepHash) history.replaceState(null, '', hash);
    const g = selected && nodeEls.get(selected);
    if (g && opts && opts.scroll) {
      g.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    } else if (g) {
      // a ficha não pode ficar por cima do item escolhido
      const hidden = g.getBoundingClientRect().bottom - dock.getBoundingClientRect().top + 20;
      if (hidden > 0) window.scrollBy({ top: hidden, behavior: 'smooth' });
    }
  }

  svg.addEventListener('click', (ev) => {
    const g = ev.target.closest('.node');
    select(g ? (g.dataset.id === selected ? null : g.dataset.id) : null);
  });
  svg.addEventListener('keydown', (ev) => {
    const g = ev.target.closest('.node');
    if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); select(g.dataset.id === selected ? null : g.dataset.id); }
  });
  svg.addEventListener('pointerover', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const g = ev.target.closest('.node');
    const id = g ? g.dataset.id : null;
    if (id !== hovered) { hovered = id; paint(); }
  });
  svg.addEventListener('pointerleave', () => { if (hovered) { hovered = null; paint(); } });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && selected) select(null); });
  dock.querySelector('.dock-close').addEventListener('click', () => select(null));
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a.chip');
    if (!a) return;
    ev.preventDefault();
    select(a.getAttribute('href').slice(1), { scroll: true });
  });
  window.addEventListener('hashchange', () => select(decodeURIComponent(location.hash.slice(1)), { keepHash: true, scroll: true }));

  // ---------- text around the map ----------
  function fillText() {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
    const btn = document.getElementById('lang');
    btn.textContent = t('toggle');
    btn.setAttribute('aria-label', t('toggleLabel'));

    const count = (l) => data.nodes.filter((n) => l.includes(n.layer)).length;
    document.getElementById('counts').textContent =
      t('counts')(count(['app']), count(['door', 'run']), count(['store']), count(['world']));
    document.getElementById('surveyed').textContent = t('surveyed') + ' ' +
      new Date(data.updated + 'T12:00:00').toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

    const prov = document.getElementById('legend-prov');
    prov.textContent = '';
    for (const id of Object.keys(data.providers)) {
      const li = document.createElement('li');
      li.className = 'prov-' + id;
      const sw = document.createElement('i');
      sw.className = 'sw';
      li.appendChild(sw);
      li.appendChild(document.createTextNode(tx(data.providers[id])));
      prov.appendChild(li);
    }

    // lista em texto
    const list = document.getElementById('list');
    list.textContent = '';
    for (const g of data.groups) {
      const apps = data.nodes.filter((n) => n.layer === 'app' && n.group === g.id);
      if (!apps.length) continue;
      const sec = document.createElement('section');
      const h = document.createElement('h3');
      h.textContent = tx(g);
      sec.appendChild(h);
      if (g.domain) {
        const d = document.createElement('p');
        d.className = 'domain';
        d.textContent = g.domain;
        sec.appendChild(d);
      }
      const dl = document.createElement('div');
      dl.className = 'apps';
      for (const n of apps) {
        const art = document.createElement('article');
        const hh = document.createElement('h4');
        if (n.url) {
          const a = document.createElement('a');
          a.href = n.url; a.rel = 'noopener'; a.textContent = nm(n);
          hh.appendChild(a);
        } else hh.textContent = nm(n);
        art.appendChild(hh);
        const p = document.createElement('p');
        p.textContent = tx(n);
        art.appendChild(p);
        const c = closure(n.id);
        const behind = data.nodes.filter((m) => c.down.has(m.id));
        if (behind.length) {
          const row = document.createElement('div');
          row.className = 'chips';
          const lab = document.createElement('b');
          lab.textContent = t('stack');
          row.appendChild(lab);
          behind.sort((a, b) => LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer));
          for (const m of behind) row.appendChild(chip(m, m.layer === 'world' ? '' : m.kind));
          art.appendChild(row);
        }
        dl.appendChild(art);
      }
      sec.appendChild(dl);
      list.appendChild(sec);
    }
  }

  document.getElementById('lang').addEventListener('click', () => {
    lang = lang === 'pt' ? 'en' : 'pt';
    safeSet('landia-lang', lang);
    fillText();
    draw();
    fillDock();
  });

  fillText();
  draw();
  document.body.classList.add('ready');
  if (location.hash.length > 1) select(decodeURIComponent(location.hash.slice(1)), { keepHash: true });
})();
