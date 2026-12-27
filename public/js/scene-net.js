// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LE DÉCOR RÉSEAU
// Des machines posées côte à côte, leurs cartes réseau sur les bords, des câbles entre elles,
// et les paquets qui circulent. Au fond de chaque machine, le tableau qui compte dans la leçon
// (table de routage, voisins, règles, traductions...).
// Les leçons sur les adresses ont leur propre décor : 32 bits en relief, les plages d'adresses, les groupes d'IPv6.
// L'état d'une étape est décrit en tête de scene-net-sim.js. Les films sont dans scene-net-films.js.
// Dépend de scene3d.js et scene-net-sim.js.
// ==========================================================================

const NetWorld = (() => {
  const { iso, mix, tint, clamp, ease, along, slab, wall, quad, laptop } = Scene3d;
  const Sim = NetSim, { bare, v4 } = Sim;
  const CH = 0.187, RH = 0.38, near = (x, y) => x + y;
  const LOOK = { pc: '#3a4a6b', router: '#4f4a7d', switch: '#2f5f5a', server: '#3a5a4a', web: '#3a4a6b' };
  const TITLES = { routes: 'Table de routage', neigh: 'Voisins connus (ARP)', fw: 'Pare-feu, chaîne FORWARD', nft: 'Règles nftables', nat: 'Traductions NAT', names: '/etc/hosts', fdb: 'Machines apprises', files: 'Fichiers', addrs: 'Adresses de eth0', bgp: 'Chemins vers 203.0.113.0/24' };
  // Le tableau affiché par chaque machine, selon la leçon
  const PANELS = {
    1: { poste: 'routes' }, 2: { poste: 'routes' }, 7: { poste: 'routes' }, 8: { poste: 'routes' }, 9: { a: 'neigh', r: 'neigh' }, 10: { poste: 'routes' }, 11: { a: 'routes', b: 'routes' },
    13: { poste: 'files' }, 14: { poste: 'files' }, 19: { poste: 'files' }, 18: { poste: 'files' }, 20: { r: 'nat' }, 21: { r: 'fw' }, 23: { a: 'routes' }, 27: { a: 'routes' }, 28: { poste: 'names' }, 32: { poste: 'nft' },
    34: { br0: 'fdb' }, 35: { r1: 'bgp' }, 36: { poste: 'addrs' }
  };

  // --- Les lignes d'un tableau : [clé, texte] ---
  const short = m => m || '?';
  function rows(S, h, kind) {
    if (kind === 'routes') return Sim.routes(h).filter(r => r.dev !== 'wan').map(r => [`rt:${h.id}/${r.to}/${r.via || r.dev}`, `${r.to.padEnd(15)} ${r.via ? 'via ' + r.via : 'direct'}${r.via ? '' : ', par ' + r.dev}`, r]);
    if (kind === 'neigh') return Object.entries(h.neigh || {}).filter(([ip]) => v4(ip)).map(([ip, m]) => [`ne:${h.id}/${ip}`, `${ip} = ${short(m)}`]);
    if (kind === 'fw') return (h.fw || []).map(r => [`fw:${h.id}/${r.port}`, `port ${r.port} : jeter`, r]);
    if (kind === 'nft') return h.nft ? [[`nt:${h.id}`, 'table filtre'], ...(h.nft.chain ? [[`nc:${h.id}`, '  chaîne entree (input)']] : []), ...h.nft.rules.map(r => [`nf:${h.id}/${r.port}`, `    port ${r.port} : jeter`, r])] : [];
    if (kind === 'nat') return (h.track || []).map(t => [`tr:${h.id}/${t.inn}`, `${t.inn} devient ${t.out}`]);
    if (kind === 'names') return (h.names || []).map(n => [`nm:${h.id}/${n[1]}`, n.join('  ')]);
    if (kind === 'fdb') return (h.fdb || []).map(p => { const o = Sim.other(S, Sim.iface(h, p)); return [`fd:${h.id}/${p}`, `${o ? o.h.id : '?'} est derrière ${p}`]; });
    if (kind === 'files') return (S.files || []).flatMap(f => [[`fi:${f.p}`, f.p + (f.x ? (/\.pub$|c\.pem$/.test(f.p) ? '  (à partager)' : '  (secrète)') : '')], ...(f.t || '').split('\n').filter(Boolean).map((t, i) => [`ft:${f.p}/${i}`, '   ' + t])]);
    if (kind === 'addrs') { const i = Sim.iface(h, 'eth0'); return [[`mc:${h.id}`, `MAC  ${i.mac}`], ...i.ip.map(a => [`ad:${h.id}/${a}`, a])]; }
    return [];
  }

  // --- Tout ce qui peut apparaître ou disparaître : clé → { S, h, ... } ---
  function facts(S, L) {
    const F = new Map(), add = (k, d) => F.set(k, d || {});
    S.hosts.forEach(h => {
      add('h:' + h.id, { h });
      h.ifs.forEach(i => {
        const id = `${h.id}/${i.n}`;
        add('if:' + id, { h, i });
        if (i.up) add('up:' + id, { h, i });
        (i.ip || []).forEach(a => { if (i.kind !== 'lo') add(`ad:${h.id}/${a}`, { h, i, a }); });
        if (i.to && Sim.other(S, i)) add('wi:' + id, { h, i });
      });
      if (h.up) add('on:' + h.id);
      if (h.fwd) add('fwd:' + h.id);
      if (h.nat && h.nat !== 'wan') add('nat:' + h.id);
      if ((h.fw || []).length) add('fence:' + h.id);
      if (h.nft && h.nft.rules.length) add('fence:' + h.id);
      if (h.q) add(`q:${h.id}/${h.q.loss ? 'perte' : 'délai'}`, { h, q: h.q });
      (h.listen || []).forEach(d => add(`sv:${h.id}:${d.port}:${d.proto || 'tcp'}`, { h, d }));
      const kind = (PANELS[L.n] || {})[h.id];
      if (kind) rows(S, h, kind).forEach(([k, t, d]) => add(k, { h, t, d }));
    });
    if (S.temp) add('temp');
    if (S.bgp) S.bgp.paths.forEach(p => { add('bp:' + p.via, { p }); add(`wt:${p.via}/${p.weight}`, { p }); });
    if (S.bgp) add('best:' + S.bgp.best);
    (S.pins || []).forEach(p => add('pin:' + p));
    return F;
  }

  // --- Le plan de la leçon ---
  const ROW = { poste: ['poste', 'gw', 'web'], lab: ['a', 'r', 'b'], pair: ['poste', 'b'], lan: ['poste', 'dhcp'], ra: ['poste', 'routeur'], local: ['poste'], bridge: ['h1', 'br0', 'h2'], vlan: ['poste'], six: ['poste'], bgp: [], bits: [], map: [] };
  function plan(lesson) {
    const n = Number(lesson.id.split('-')[1]), states = lesson.steps.flatMap(s => [s.state.was, s.state]).filter(Boolean), topo = states[0].topo;
    const L = { id: lesson.id, n, topo, pos: {}, panels: PANELS[n] || {} };
    // Largeur d'une machine : celle de son tableau, ou de ses services
    let x = 0;
    ROW[topo].forEach(id => {
      const seen = states.map(S => ({ S, h: Sim.host(S, id) })).filter(q => q.h), kind = L.panels[id];
      const txt = kind ? Math.max(TITLES[kind].length, 18, ...seen.flatMap(q => rows(q.S, q.h, kind).map(r => r[1].length + (/^(fw|nf):/.test(r[0]) ? 8 : 0)))) * CH + 1 : 0;
      const doors = Math.max(0, ...seen.map(q => (q.h.listen || []).length)), web = seen[0] && seen[0].h.kind === 'web' ? 1.4 + 2.5 * Math.max(1, seen[0].h.peers.length) : 0;
      const w = Math.max(topo === 'local' ? 8.4 : id === 'gw' ? 4.4 : 5.4, txt, 3.4 + 1.6 * doors, web);
      L.pos[id] = { x, y: 0, w, l: 4.8 };
      x += w + (topo === 'pair' || topo === 'ra' || topo === 'lan' ? 4 : 2.8);
    });
    if (topo === 'six') L.pos.poste = { x: 4, y: -7.4, w: 5.4, l: 4.6 };
    if (topo === 'bgp') Object.assign(L.pos, { r1: { x: 0, y: 0, w: 8.6, l: 4.8 }, r2: { x: 12, y: -3.4, w: 3.6, l: 3.4 }, r3: { x: 12, y: 4, w: 3.6, l: 3.4 }, net: { x: 22, y: 0.2, w: 5, l: 4.2 } });
    if (topo === 'vlan') Object.assign(L.pos, { s1: { x: 9, y: -1, w: 4.6, l: 6.6 }, s2: { x: 17, y: -1, w: 4.6, l: 6.6 } });
    L.right = topo === 'six' ? 20 : topo === 'bgp' ? 27 : topo === 'vlan' ? 21.6 : /bits/.test(topo) ? 21.4 : topo === 'map' ? 20 : x - 2.8;
    return L;
  }

  // --- La géométrie d'un film ---
  const CELL = 0.62, bitX = i => i * CELL + Math.floor(i / 8) * 0.5;
  const TILES = [['10.0.0.0/8', 'privée', 0, 0, 5.6], ['172.16.0.0/12', 'privée', 6, 0, 3.6], ['192.168.0.0/16', 'privée', 10, 0, 3.6], ['127.0.0.0/8', 'bouclage', 0, 3.4, 3.2], ['169.254.0.0/16', 'lien local', 3.6, 3.4, 3.6], ['224.0.0.0/4', 'multicast', 7.6, 3.4, 3.2], ['publique', 'tout le reste', 14.2, 0, 5.8]];
  function geometry(L, S) {
    const G = { L, cli: L.topo === 'bits' || L.topo === 'map' ? [2, 6.4] : L.topo === 'six' ? [-0.4, -6.6] : L.topo === 'bgp' ? [-4.4, 1] : [-4.4, 1.1] }, P = id => L.pos[id] || { x: 0, y: 0, w: 5, l: 4 };
    G.P = P;
    G.core = id => { const p = P(id); return [p.x + p.w / 2, p.y + 2.35, 1.25]; };
    // Les cartes : à gauche ou à droite, du côté du câble ; les autres à droite, l'une derrière l'autre
    const slots = {};
    S.hosts.forEach(h => {
      const p = P(h.id), side = { l: [], r: [] };
      S.cards(h.id).forEach(i => { if (i.kind === 'lo') return; const to = i.to && i.to.split('/')[0]; (to && L.pos[to] && L.pos[to].x < p.x ? side.l : side.r).push(i.n); });
      Object.entries(side).forEach(([s, list]) => list.forEach((n, k) => { slots[`${h.id}/${n}`] = [s === 'l' ? p.x + 0.12 : p.x + p.w - 0.92, p.y + 1.9 + k * 1.35 - (list.length > 2 ? 0.7 : 0), s]; }));
      slots[`${h.id}/lo`] = [p.x + 0.7, p.y + (L.topo === 'local' ? 3.4 : 3.55), 'o'];
    });
    G.card = (id, n) => slots[`${id}/${n}`] || [P(id).x + P(id).w - 0.9, P(id).y + 2, 'r'];
    G.port = (id, n) => { const q = G.card(id, n), b = P(id); if (id === 'web') return [b.x, b.y + 2.35, 0.35]; return n === 'lo' ? [q[0] + 0.4, q[1] + 0.4, 0.6] : [q[2] === 'l' ? q[0] : q[0] + 0.8, q[1] + 0.45, 0.35]; };
    G.doors = id => (S.hosts.find(h => h.id === id) || {}).doors || [];
    G.door = (id, port, proto = 'tcp') => { const p = P(id), k = Math.max(0, G.doors(id).findIndex(d => d.port === port && (d.proto || 'tcp') === proto)); return L.topo === 'local' ? [p.x + p.w - 1.5, p.y + 0.95 + k * 1.75, 0] : [p.x + p.w / 2 - 0.6 + k * 1.6, p.y + 3.55, 0]; };
    G.peer = id => { const p = P('web'), k = Math.max(0, S.peers.findIndex(q => q.id === id)); return [p.x + 1 + k * 2.5, p.y + 1.5, 0]; };
    G.mid = (a, b) => { const p = P(a), q = P(b); return [(p.x + p.w + q.x) / 2, 2.35, 0.5]; };
    G.sheet = id => { const p = P(id); return [p.x + 0.3, p.y + 0.22, 1.25]; };
    G.tile = ip => TILES.find(t => t[0] !== 'publique' && Sim.inside(ip, t[0])) || TILES[6];
    G.all = [L.right / 2, 2, 0.6];
    G.spot = id => {
      const [k, ...r] = id.split(':'), n = r.join(':'), [h, i] = n.split('/');
      if (k === 'h' && L.pos[n]) { const p = P(n); return [p.x + p.w / 2, p.y + p.l / 2, 0.7]; }
      if (k === 'if') { const q = G.card(h, n.slice(h.length + 1)); return [q[0] + 0.4, q[1] + 0.4, 0.5]; }
      if (k === 'pn') { const q = G.sheet(n), p = P(n); return [q[0] + p.w / 2, q[1], 2]; }
      if (k === 'sv') { const q = G.door(r[0], Number(r[1]), r[2]); return [q[0] + 0.6, q[1] + 0.5, 0.6]; }
      if (k === 'pr') { const q = G.peer(n); return [q[0] + 0.7, q[1] + 0.6, 1]; }
      if (k === 'tile') { const t = TILES.find(x => x[0] === n) || TILES[0]; return [t[2] + t[4] / 2, t[3] + 1.3, 0.5]; }
      if (k === 'pin') { const t = G.tile(n); return [t[2] + t[4] / 2, t[3] + 1.2, 1]; }
      if (k === 'mid') return G.mid(h, i);
      if (k === 'br') { const p = P(n); return [p.x + p.w / 2, p.y + p.l / 2, 0.6]; }
      return { cli: [G.cli[0] + 1.3, G.cli[1] + 1.6, 1], all: G.all, bits: [bitX(16), 1.6, 0.5], bar: [10, -3, 0.4], hex: [9.6, 1.4, 0.5], tun: [G.all[0], 2.3, 3], trunk: [15.3, 2.3, 0.4] }[id] || [3, 2, 0.5];
    };
    return G;
  }

  // --- Dessin des machines ---
  function platform(g, G, S, h, v) {
    const o = v('h:' + h.id, h.base), p = G.P(h.id), id = 'h:' + h.id;
    if (o <= 0.01) return 0;
    slab(g, -300 + near(p.x, p.y), p.x, p.y, p.w, p.l, h.kind === 'web' ? 'Internet' : h.name, h.kind === 'web' ? '#1a2233' : '#171c29', id, o);
    return o;
  }
  function core(g, G, S, h, v, o) {
    if (h.kind === 'web') { S.peers.forEach(q => peer(g, G, q, o)); return; }
    const p = G.P(h.id), id = 'h:' + h.id, x = p.x + p.w / 2 - 0.9, y = p.y + 1.6, c = LOOK[h.kind] || LOOK.pc, dead = h.kind === 'switch' && v('on:' + h.id, h.up ? 1 : 0) < 0.5;
    g.box(near(x, y), x, y, 0, 1.8, 1.4, h.kind === 'pc' ? 1.05 : 0.7, dead ? '#3a4152' : c, { o, id });
    [0, 1, 2].forEach(i => { const q = iso(x + 0.35 + i * 0.35, y + 1.41, 0.32); g.raw(near(x, y) + 0.1, `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.7" fill="${dead ? '#55617f' : i ? '#8c94a8' : '#5ad1c0'}" fill-opacity="${o.toFixed(2)}"/>`); });
    const on = v('fwd:' + h.id, h.fwd ? 1 : 0), lab = h.kind === 'router' && /lab/.test(S.topo);
    if (lab && on < 0.99) { // la barrière : un Linux ordinaire ne transmet pas
      const a = (1 - on) * o, q = [x + 0.9, y - 0.25];
      g.box(near(x, y) - 1, q[0] - 1.5, q[1], 0.9 + on * 0.8, 3, 0.16, 0.18, '#ea6b6f', { o: a, id });
      [-1.5, 1.35].forEach(k => g.box(near(x, y) - 1.1, q[0] + k, q[1], 0, 0.15, 0.16, 1.1, '#7d4448', { o: a }));
    }
    const small = h.kind === 'switch' ? 'pont' : lab ? (on > 0.5 ? 'transmet' : 'ne transmet pas') : h.kind === 'router' ? 'routeur' : h.kind === 'server' ? 'serveur' : 'machine';
    g.tag(id, [x + 0.9, y + 0.7, h.kind === 'pc' ? 1.7 : 1.35], h.name, small, lab ? 1.2 : 2.6);
  }
  function peer(g, G, q, o) {
    const [x, y] = G.peer(q.id), id = 'pr:' + q.id;
    g.box(near(x, y), x, y, 0, 1.4, 1.2, 1.9, '#3a5a4a', { o, id });
    [0.5, 0.95, 1.4].forEach(z => g.line(near(x, y) + 0.1, [[x + 0.2, y + 1.21, z], [x + 1.2, y + 1.21, z]], '#8fb8a0', 1.6, 0.7 * o));
    g.tag(id, [x + 0.7, y + 0.6, 2.6], q.name, q.ip, 1.4);
  }
  function card(g, G, S, h, i, v) {
    const id = `if:${h.id}/${i.n}`, o = v(id, i.base) * v('h:' + h.id, h.base);
    if (o <= 0.01 || i.kind === 'gre') return;
    const [x, y] = G.card(h.id, i.n), up = v(`up:${h.id}/${i.n}`, i.up ? 1 : 0) > 0.5, z = (1 - o) * 1.2;
    const seen = (i.ip || []).filter(a => v(`ad:${h.id}/${a}`, i.now.includes(a) ? 1 : 0) > 0.5), ip = seen.find(v4) || seen[0] || '';
    if (i.kind === 'lo') {
      if (/bgp|bits|map/.test(S.topo)) return;
      const c = G.core(h.id), q = v(`q:${h.id}/perte`, S.q === 'perte' ? 1 : 0), slow = v(`q:${h.id}/délai`, S.q === 'délai' ? 1 : 0);
      g.cable(near(x, y) - 0.5, [[c[0] - 0.9, c[1], 0.2], [x + 0.4, c[1], 0.2], [x + 0.4, y + 0.1, 0.2]], up ? '#5b6b8c' : '#3a4152', 5, o, o);
      g.box(near(x, y), x, y, z, 0.8, 0.8, 0.42, q > 0.5 ? '#7d4448' : slow > 0.5 ? '#8a6d33' : up ? '#3d8f84' : '#3a4152', { o, id });
      if (Math.max(q, slow) > 0.02) { // netem : une boîte qui retient ou jette
        g.box(near(x, y) + 0.1, x - 0.15, y - 0.15, 0.5, 1.1, 1.1, 0.5, q > 0.5 ? '#ea6b6f' : '#e3b765', { o: Math.max(q, slow), id });
      }
      g.tag(id, [x + 0.4, y + 0.6, Math.max(q, slow) > 0.5 ? 1.5 : 0.9], 'lo', q > 0.5 ? 'perte 100 %' : slow > 0.5 ? `+${S.qms} ms` : S.topo === 'six' ? '::1' : S.L.six ? '' : '127.0.0.1', Math.max(q, slow) > 0.5 ? 0.8 : 3.2);
      return;
    }
    const parent = i.at && h.ifs.find(k => k.n === i.at);
    if (parent) { const q = G.card(h.id, i.at); g.cable(near(x, y) - 0.6, [[q[0] + 0.4, q[1] + 0.8, 0.2], [x + 0.4, y, 0.2]], '#e3b765', 5, o, o); }
    if (/^(dummy|vlan)$/.test(i.kind)) g.cable(near(x, y) - 0.5, [[G.core(h.id)[0] + 0.9, G.core(h.id)[1], 0.2], [x, y + 0.4, 0.2]], up ? '#5b6b8c' : '#3a4152', 4, i.kind === 'vlan' ? 0 : o, o);
    g.box(near(x, y), x, y, z, 0.8, 0.9, 0.5, up ? (i.kind === 'vlan' ? '#8a6d33' : '#3d8f84') : '#3a4152', { o, id });
    const q = iso(x + 0.62, y + 0.91, z + 0.28);
    g.raw(near(x, y) + 0.1, `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.6" fill="${up ? '#76d275' : '#ea6b6f'}" fill-opacity="${o.toFixed(2)}"/>`);
    const small = !up ? 'éteinte' : ip ? (S.topo === 'ra' ? bare(ip) : ip) : i.vid ? 'VLAN ' + i.vid : i.kind === 'port' ? 'port' : i.n === 'wan' ? 'adresse publique' : '';
    g.tag(id, [x + 0.4, y + 0.9, z + (i.kind === 'vlan' ? -0.35 : 1.05)], i.n, small, 1.6);
    if (S.L.n === 29 && i.mtu !== undefined) gauge(g, G, h, i, v);
  }
  // Le gabarit de la MTU : une arche plus ou moins haute au bord de la machine
  const mtuH = m => 0.35 + m / 1500 * 1.1;
  function gauge(g, G, h, i, v) {
    const [x, y] = G.port(h.id, i.n), m = v(`mtu:${h.id}/${i.n}`, i.mtu), H = mtuH(m), c = m < 1500 ? '#e3b765' : '#8fa3c8', d = near(x, y) + 6;
    [[0.35, y - 0.65], [0.35, y + 0.75]].forEach(([k, Y], n) => g.box(d - 4 + n * 5, x + k, Y, 0, 0.16, 0.14, 1.75, tint(c, 0.7), { id: 'gauge' }));
    g.box(d + 1.5, x + 0.35, y - 0.65, H, 0.16, 1.54, 0.18, c, { id: 'gauge' });
    g.tag('gauge', [x + 0.5, y, 2.35], 'MTU', `${Math.round(m)} octets`, 1);
  }
  function wires(g, G, S, v) {
    S.wires.forEach(([a, i, b, j]) => {
      const k = `wi:${a}/${i}`, t = v(k, S.has(k) ? 1 : 0), up = Math.min(v(`up:${a}/${i}`, S.has(`up:${a}/${i}`) ? 1 : 0), v(`up:${b}/${j}`, S.has(`up:${b}/${j}`) ? 1 : 0));
      const p = G.port(a, i), q = G.port(b, j), A = p[0] < q[0] ? p : q, B = A === p ? q : p, path = Math.abs(A[1] - B[1]) < 0.05 ? [A, B] : [A, [(A[0] + B[0]) / 2, A[1], A[2]], [(A[0] + B[0]) / 2, B[1], B[2]], B];
      g.cable(near(A[0], A[1]) + 0.5, path, up > 0.5 ? '#5b6b8c' : '#3a4152', 7, t, Math.min(1, t * 2));
      const lit = Math.max(v('hl:wire', 0));
      if (lit > 0.05) g.line(near(A[0], A[1]) + 0.7, path.map(w => [w[0], w[1], w[2] + 0.08]), '#5ad1c0', 2, lit);
    });
  }
  function doors(g, G, S, h, v) {
    h.doors.forEach(d => {
      const id = `sv:${h.id}:${d.port}:${d.proto || 'tcp'}`, o = v(id, d.base) * v('h:' + h.id, h.base), [x, y] = G.door(h.id, d.port, d.proto || 'tcp'), hot = v('open:' + id, 0);
      if (o <= 0.01) return;
      g.box(near(x, y), x, y, 0, 1.2, 0.95, 0.95, d.name === 'nc' ? '#4a5a7d' : '#8a5a3c', { o, id });
      g.raw(near(x, y) + 0.1, g.poly(quad(x + 0.35, y + 0.96, 0.06, 0.5, 0.62), hot > 0.3 ? '#8fe6da' : '#0e1118', 0.9 * o, 'stroke="#c9cfdd" stroke-width="0.8"'));
      g.tag(id, [x + 0.6, y + 0.9, 1.35], `port ${d.port}`, d.proto === 'udp' ? d.name + ', UDP' : d.name === 'python3' ? 'web' : d.name, 1.5);
    });
  }
  // Le tableau du fond
  function board(g, G, S, h, v) {
    const kind = S.L.panels[h.id], o = v('h:' + h.id, h.base);
    if (!kind || o <= 0.01) return;
    const list = S.rows[h.id] || [], p = G.P(h.id), [x, y, z] = G.sheet(h.id), n = Math.max(1, list.length), H = n * RH + 0.62, w = p.w - 0.6, id = 'pn:' + h.id, lit = g.lit(id), d = near(p.x, p.y) - 40;
    g.box(d - 1, x, y - 0.12, 0, w, 0.12, z, '#232a39', { o });
    g.raw(d, `<g ${g.attr(id)} opacity="${o.toFixed(2)}">${g.poly(quad(x, y, z, w, H), '#0f131c', 0.97, `stroke="${lit > 0.05 ? '#5ad1c0' : '#4d5872'}" stroke-width="${lit > 0.05 ? 2 : 1.3}" stroke-linejoin="round"`)}${g.poly(quad(x, y, z + H - 0.42, w, 0.42), '#4d5872', 0.2)}</g>`);
    wall(g, d + 0.1, x + 0.16, y, z + H - 0.31, TITLES[kind], '#c9cfdd', o, null, 10);
    let any = 0;
    list.forEach((r, i) => {
      const a = v(r.k, r.base), Z = z + H - 0.42 - 0.31 - i * RH, hot = v('hl:' + r.k, 0), bad = v('no:' + r.k, 0);
      any = Math.max(any, a);
      if (a <= 0.02) return;
      if (hot > 0.05 || bad > 0.05) g.raw(d + 0.05, g.poly(quad(x + 0.08, y, Z - 0.1, w - 0.16, RH - 0.03), bad > hot ? '#ea6b6f' : '#5ad1c0', 0.24 * Math.max(hot, bad)));
      const cnt = r.d && r.d.pk !== undefined ? `, ${Math.round(v('pk:' + r.k, r.pk))} vu${v('pk:' + r.k, r.pk) >= 1.5 ? 's' : ''}` : '', best = kind === 'bgp' ? (v('best:' + r.via, r.best) > 0.5 ? '> ' : '  ') : '';
      wall(g, d + 0.2, x + 0.18, y, Z, best + r.t + cnt, hot > 0.4 ? '#8fe6da' : r.gone ? '#a9b1c4' : '#dfe3ec', a);
      if (!r.base && r.was) g.line(d + 0.3, [[x + 0.18, y, Z + 0.11], [x + 0.18 + r.t.length * CH, y, Z + 0.11]], '#ea6b6f', 1.6, a);
    });
    if (any <= 0.02) wall(g, d + 0.2, x + 0.18, y, z + H - 0.42 - 0.31, kind === 'nft' ? 'aucune règle' : 'vide', '#8c94a8', o);
    g.tag(id, [x + w / 2, y, z + H + 0.3], TITLES[kind], '', 99);
  }
  // Une règle de filtrage : une vitre en travers de la machine
  function fence(g, G, S, h, v) {
    const o = v('fence:' + h.id, S.has('fence:' + h.id) ? 1 : 0);
    if (o <= 0.01) return;
    const p = G.P(h.id), x = S.topo === 'local' ? p.x + p.w - 2.3 : p.x + p.w / 2 - 1.35, hit = v('fence:hit', 0);
    g.glass(near(x, p.y) + 3.4, [[x, p.y + 0.5, 0.02], [x, p.y + p.l - 0.3, 0.02], [x, p.y + p.l - 0.3, 1.5], [x, p.y + 0.5, 1.5]], hit > 0.3 ? '#ea6b6f' : '#e3b765', 'fence', o * (0.7 + 0.3 * hit));
    g.tag('fence', [x, p.y + p.l - 0.6, 1.95], 'pare-feu', hit > 0.3 ? 'jeté' : `port ${S.blocked.join(', ')} filtré`, 1.1);
  }
  // Le tunnel : un tuyau qui passe au-dessus du routeur
  function tunnel(g, G, S, v) {
    const o = Math.min(v('up:a/tun0', S.has('up:a/tun0') ? 1 : 0), v('up:b/tun0', S.has('up:b/tun0') ? 1 : 0)), half = v('if:a/tun0', S.has('if:a/tun0') ? 1 : 0);
    if (half <= 0.01) return;
    const a = G.core('a'), b = G.core('b'), T = [[a[0], a[1], 1.1], [a[0], a[1], 3.1], [b[0], b[1], 3.1], [b[0], b[1], 1.1]];
    g.line(60, T, '#9d8df1', 15, 0.18 + 0.12 * o, '');
    g.line(60.1, T, '#9d8df1', 1.6, 0.5 + 0.5 * o, o > 0.5 ? '' : '5 6');
    const ip = v('ad:a/172.31.0.1/30', S.has('ad:a/172.31.0.1/30') ? 1 : 0) > 0.5;
    g.tag('tun', [(a[0] + b[0]) / 2, a[1], 3.5], 'tunnel tun0', o > 0.5 && ip ? '172.31.0.0/30' : 'éteint', 0.9);
  }
  // Un flux chiffré : une gaine autour du câble
  function sheath(g, G, S, v) {
    const o = v('tls', 0);
    if (o <= 0.01 || S.topo !== 'poste') return;
    const p = G.port('poste', 'eth0'), w = G.peer('web');
    const T = [p, [w[0] - 0.4, p[1], 0.35], [w[0] + 0.7, w[1] + 0.6, 0.6]], q = [];
    for (let i = 0; i <= 20; i++) q.push(along(T, o * i / 20));
    g.line(70, q, '#76d275', 15, 0.22); g.line(70.1, q, '#76d275', 1.4, 0.75);
  }

  // --- Les 32 bits ---
  const octets = n => Sim.str(n).split('.');
  function bitsOf(c) { return c.octet !== undefined ? c.octet.toString(2).padStart(8, '0').padEnd(32, '0') : Sim.bits(Sim.num(bare(c.a))); }
  function bitScene(g, G, S, v) {
    const t = v('calc', 1), a = S.wasCalc || S.calc, b = S.calc, A = bitsOf(a), B = bitsOf(b), one = (t < 0.5 ? a : b).octet !== undefined, now = t < 0.5 ? a : b, p0 = a.octet !== undefined ? 32 : Sim.calcOf(a.a).p, p1 = b.octet !== undefined ? 32 : Sim.calcOf(b.a).p, p = mix(p0, p1, t);
    slab(g, -300, -0.6, -0.4, 22.4, 4.2, '', '#171c29', 'bits');
    const mask = v('mask', S.L.n === 3 ? 0 : 1), net = v('hl:net', 0), hst = v('hl:hostpart', 0);
    for (let i = 0; i < 32; i++) {
      const h = mix(A[i] === '1' ? 1 : 0.14, B[i] === '1' ? 1 : 0.14, t), on = h > 0.55, x = bitX(i), isNet = i < p - 0.01 || !mask, o = one && i > 7 ? 0.16 : 1, hot = v('oct:' + (i >> 3), 0);
      const col = !isNet ? (on ? '#c08a3e' : '#6b4f2a') : on ? '#3d9f92' : '#2c4f4d';
      g.box(near(x, 1), x, 1, 0, CELL - 0.07, 0.8, h, hot > 0.3 || isNet && net > 0.3 || !isNet && hst > 0.3 ? tint(col, 1.35) : col, { o, id: isNet ? 'net' : 'hostpart' });
      wall(g, near(x, 1) + 0.5, x + 0.16, 1.81, Math.max(0.02, h - 0.5), on ? '1' : '0', '#eef0f5', o, null, 12, true);
      const w = v('weights', 0);
      if (w > 0.02 && i < 8) wall(g, near(x, 1) + 0.6, x + 0.05, 1, 1.25, String(128 >> i), on ? '#8fe6da' : '#8c94a8', w * o, null, 9.5);
    }
    for (let k = 0; k < 4; k++) {
      const o = one && k ? 0.16 : 1, val = one ? (k ? '' : String(now.octet)) : octets(Sim.num(bare(now.a)))[k];
      g.floor(-200, bitX(k * 8) + 1.7, 3.35, 0.02, val, 26, v('oct:' + k, 0) > 0.3 ? '#8fe6da' : '#dfe3ec', o);
      if (k < 3 && !one) g.floor(-200, bitX(k * 8 + 8) - 0.45, 3.35, 0.02, '.', 26, '#8c94a8', 1);
    }
    if (!one && mask > 0.05) {
      const x = p >= 32 ? bitX(31) + CELL : mix(bitX(Math.min(31, Math.floor(p))), bitX(Math.min(31, Math.floor(p) + 1)), p % 1) - 0.05;
      g.glass(400, [[x, 0.5, 0], [x, 2.6, 0], [x, 2.6, 1.7], [x, 0.5, 1.7]], '#eef0f5', 'mask', mask);
      g.tag('mask', [x, 0.5, 2.05], '/' + Math.round(p), 'le masque', 0.8);
      g.tag('net', [x / 2, 0.8, 1.5], 'réseau', Math.round(p) + ' bits', 1.4);
      if (p < 31.5) g.tag('hostpart', [Math.min(20.6, (x + 21) / 2 + 0.5), 2.4, 0.2], 'machine', 32 - Math.round(p) + ' bits', 1.5);
    }
    g.tag('bits', [bitX(4), 1, 1.75], one ? 'un octet' : '32 bits', '', 7);
    if (S.L.n > 3 && !one) range(g, G, S, now, Math.abs(t - 0.5) * 2, v);
  }
  // La plage d'adresses, posée derrière comme une règle graduée
  function range(g, G, S, c, o, v) {
    const k = Sim.calcOf(c.a), piece = c.split || k.p, base = Math.min(piece, S.L.n === 5 ? 24 : piece > 24 && piece < 30 ? 24 : piece), n = 2 ** (piece - base), start = Sim.netOf(k.ip, base), step = Sim.size(piece), W = 20.4, w = W / n;
    slab(g, -320, -0.6, -4.6, 22.4, 3, '', '#141925', 'bar');
    const mine = Math.floor((Sim.num(k.ip) - start) / step), hot = v('hl:bar', 0);
    for (let i = 0; i < n; i++) {
      const a = start + i * step, x = 0.2 + i * w, on = !c.split && i === mine, s = v('cut', 1) * (n > 1 ? 0.12 : 0);
      g.box(-250 + i, x + s, -4.1, 0, w - 2 * s, 1.1, on || n === 1 ? 0.5 : 0.28, on || n === 1 ? '#3d8f84' : c.split ? ['#3d8f84', '#4a5a7d', '#8a6d33', '#4f4a7d'][i % 4] : '#2b3448', { o, id: 'bar', line: 1.5 });
      const few = n > 4, name = few ? '.' + (a % 256) : Sim.str(a);
      if (!few || i % 2 === 0) g.floor(-240 + i, x + 0.12 + s, -2.35, 0.02, name, few ? 10 : 11.5, on || n === 1 ? '#dfe3ec' : '#a9b1c4', o);
      if (n <= 2 || on) { const e = Sim.str(a + step - 1); g.floor(-240 + i, x + w - s - e.length * 0.2 - 0.1, -2.35, 0.02, n === 1 ? e : '…' + e.split('.')[3], 11.5, '#a9b1c4', o); }
      if ((on || n === 1) && w > 3) { [[x + s, '#e3b765'], [x + w - s - 0.3, '#e3b765']].forEach(q => g.box(-249 + i + 0.5, q[0], -4.1, 0.5, 0.3, 1.1, 0.12, q[1], { o, id: 'bar' })); }
    }
    if (!c.split) { const f = (Sim.num(k.ip) - start) / (step * n), x = 0.35 + f * (W - 0.4); g.line(-200, [[x, -3.4, 0.4], [x, -3.4, 1.4]], '#5ad1c0', 2.4, o); g.tag('me', [x, -3.4, 1.65], k.ip, k.ip === Sim.str(k.net) ? 'le réseau' : 'cette adresse', 1); }
    g.tag('bar', [16.5, -4.1, 1], c.split ? `${n} sous-réseaux` : `${Sim.str(k.net)}/${k.p}`, `${(c.split ? step - 2 : k.hosts).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} machines`, hot > 0.05 ? 0.6 : 1.2);
  }

  // --- Les grandes plages d'adresses ---
  function mapScene(g, G, S, v) {
    slab(g, -300, -0.5, -0.5, 21, 7, '', '#171c29', 'all');
    TILES.forEach(([net, kind, x, y, w], i) => {
      const id = 'tile:' + net, hot = v('hl:' + id, 0), priv = kind === 'privée', pub = net === 'publique', l = pub ? 6 : 2.7;
      g.box(-200 + i, x, y, 0, w, l, 0.28 + hot * 0.25, priv ? '#2f6f68' : pub ? '#33415f' : '#6b4f2a', { id });
      g.tag(id, [x + w / 2, y + l - 0.4, 0.5], pub ? 'publiques' : net, pub ? 'tout le reste' : kind, 1.4);
    });
    S.pinList.forEach((p, i) => {
      const o = v('pin:' + p, S.has('pin:' + p) ? 1 : 0), t = G.tile(p), same = S.pinList.filter((q, j) => j < i && G.tile(q) === t).length, x = t[2] + t[4] / 2 + same * 1.4, y = t[3] + 0.9, z = 0.35 + (1 - o) * 3;
      if (o <= 0.02) return;
      g.line(50 + i, [[x, y, z], [x, y, z + 1.2]], '#eef0f5', 2.2, o);
      const s = iso(x, y, z + 1.25);
      g.raw(50.1 + i, `<circle cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="6" fill="${Sim.zone(p)[1] === 'publique' ? '#7fa3e8' : '#5ad1c0'}" fill-opacity="${o.toFixed(2)}" ${g.attr('pin:' + p)}/>`);
      g.tag('pin:' + p, [x, y, z + 1.75], p, '', 0.8);
    });
  }

  // --- Les 8 groupes d'IPv6 ---
  function hexScene(g, G, S, v) {
    const s = S.six || { a: '2001:0db8:0000:0000:0000:0000:0000:0001' }, w0 = S.wasSix || s, t = v('six', 1), cur = t < 0.5 ? w0 : s, parts = cur.a.split(':');
    slab(g, -100, -0.6, -0.4, 20.8, 4.2, '', '#171c29', 'hex');
    const fold = v('fold', cur.show === 'short' ? 1 : 0), p = cur.p || 0, dip = Math.abs(t - 0.5) * 2;
    let a0 = -1, len = 0;
    for (let i = 0; i < 8; i++) { let k = 0; while (i + k < 8 && parts[i + k] === '0000') k++; if (k > len) { a0 = i; len = k; } }
    let x = 0;
    parts.forEach((h, i) => {
      const zero = i >= a0 && i < a0 + len, w = 2.3 * (zero ? 1 - fold : 1), lead = h.replace(/^0+(?=.)/, ''), text = fold > 0.5 && !zero ? lead : h;
      if (zero && i === a0) g.floor(-20, x + 0.15, 3.3, 0.02, '::', 24, '#5ad1c0', fold);
      if (zero && i === a0) x += 0.9 * fold;
      if (w > 0.15) {
        const net = p && i < p / 16;
        g.box(near(x, 1), x, 1, 0, w - 0.25 * (w / 2.3), 1, zero ? 0.35 : 0.85, net ? '#3d8f84' : p ? '#8a6d33' : zero ? '#2b3448' : '#4f4a7d', { id: 'hex', o: Math.max(0.05, dip) * (zero ? 1 - fold * 0.9 : 1) });
        if (w > 1.6) wall(g, near(x, 1) + 0.5, x + 0.4, 2.01, zero ? 0.06 : 0.3, text, '#eef0f5', dip, null, 13, true);
        if (i < 7 && w > 1.6) g.floor(-20, x + w - 0.28, 3.3, 0.02, ':', 18, '#8c94a8', dip);
      }
      x += w;
    });
    g.tag('hex', [x / 2, 1, 1.6], s.show ? (cur.show === 'net' ? Sim.compress(cur.a) + '/' + p : fold > 0.5 ? Sim.compress(cur.a) : cur.a) : cur.a, p ? `${p} bits de réseau` : '128 bits', 1);
  }

  // --- BGP : ton routeur entre deux opérateurs ---
  const BR = [['r1', 'r1', 'AS 65001, toi', '#4f4a7d'], ['r2', 'r2', 'AS 65002', '#3a4a6b'], ['r3', 'r3', 'AS 65003', '#3a4a6b'], ['net', '203.0.113.0/24', 'le réseau à joindre', '#3a5a4a']];
  const LEG = { '192.0.2.2': 'r2', '192.0.2.6': 'r3' };
  function legs(G, id) { const a = G.P('r1'), b = G.P(id), c = G.P('net'), y = b.y + b.l / 2, m = a.x + a.w + 1.6, k = c.x - 1.6; return [[[a.x + a.w, 2.4, 0.35], [m, 2.4, 0.35], [m, y, 0.35], [b.x, y, 0.35]], [[b.x + b.w, y, 0.35], [k, y, 0.35], [k, 2.4, 0.35], [c.x, 2.4, 0.35]]]; }
  function bgpScene(g, G, S, v) {
    BR.forEach(([id, name, small, c]) => {
      const p = G.P(id), k = 'br:' + id;
      slab(g, -300 + near(p.x, p.y), p.x, p.y, p.w, p.l, '', '#171c29', k);
      if (id !== 'net') { const x = p.x + p.w / 2 - 0.9, y = p.y + (id === 'r1' ? 1.9 : 1.1); g.box(near(x, y), x, y, 0, 1.8, 1.4, 0.7, c, { id: k }); g.tag(k, [x + 0.9, y + 0.7, 1.35], name, small, 1.2); } else { [[0.7, 0.9], [2.6, 0.9], [1.7, 2.4]].forEach(q => g.box(near(p.x + q[0], p.y + q[1]), p.x + q[0], p.y + q[1], 0, 1.3, 1.1, 1.3, c, { id: k })); g.tag(k, [p.x + 2.5, p.y + 1.2, 2.2], name, small, 1.1); }
    });
    S.bgp.paths.forEach(q => {
      const id = LEG[q.via], [a, b] = legs(G, id), on = v('best:' + q.via, S.has('best:' + q.via) ? 1 : 0), c = on > 0.5 ? '#5ad1c0' : '#5b6b8c';
      g.cable(1 + near(a[0][0], a[0][1]), a, c, 6, 1, 1); g.cable(1 + near(b[0][0], b[0][1]), b, c, 6, 1, 1);
      // Un péage par numéro d'AS dans le chemin annoncé
      q.as.forEach((n, i) => { const P = G.P(id), x = P.x + P.w + 0.35 + i * 0.95, y = P.y + P.l / 2; g.box(near(x, y) + 2, x, y - 0.35, 0, 0.28, 0.7, 1.05, on > 0.5 ? '#3d8f84' : '#8a6d33', { id: 'as:' + id }); });
      const P = G.P(id), w = Number([...S.keys].filter(k => k.startsWith(`wt:${q.via}/`)).sort((x, y) => v(y, S.has(y) ? 1 : 0) - v(x, S.has(x) ? 1 : 0))[0].split('/')[1]);
      g.tag('as:' + id, [P.x + P.w + 1.4, P.y + P.l / 2, 1.6], q.as.join(' '), w ? 'poids ' + w : `${q.as.length} AS`, 1);
    });
    board(g, G, { ...S, L: S.L, rows: S.rows }, { id: 'r1', base: 1 }, v);
  }

  // --- Deux commutateurs et leurs VLAN ---
  const VL = [['s1', 0, 10], ['s1', 1, 10], ['s1', 2, 20], ['s2', 0, 10], ['s2', 1, 20], ['s2', 2, 20]];
  const vcol = n => (n === 10 ? '#e3b765' : '#7fa3e8');
  function vpos(G, s, k) { const p = G.P(s); return [p.x + 0.5, p.y + 0.7 + k * 1.95, 0]; }
  function vlanScene(g, G, S, v) {
    const cut = v('vlan', 1);
    ['s1', 's2'].forEach((s, i) => { const p = G.P(s); slab(g, -280 + near(p.x, p.y), p.x, p.y, p.w, p.l, '', '#171c29', s); g.box(near(p.x + 2.9, p.y + 2.6), p.x + 2.7, p.y + 0.6, 0, 1.1, 5.2, 0.55, '#2f5f5a', { id: s }); g.tag(s, [p.x + 3.2, p.y + 0.6, 1.1], 'commutateur ' + (i + 1), '', 2.4); });
    const a = G.P('s1'), b = G.P('s2');
    g.cable(30, [[a.x + 3.8, 2.3, 0.35], [b.x + 2.7, 2.3, 0.35]], '#8fa3c8', 9, 1, 1);
    g.tag('trunk', [15.5, 2.3, 0.95], 'trunk', 'tous les VLAN', 1.8);
    VL.forEach(([s, k, n]) => {
      const [x, y] = vpos(G, s, k), id = `pc:${s}${k}`, c = cut > 0.5 ? vcol(n) : '#8c94a8', hit = v('hl:' + id, 0);
      g.cable(near(x, y) - 0.4, [[x + 1, y + 0.5, 0.2], [x + 2.4, y + 0.5, 0.2]], c, 4, 1, 0.8);
      g.box(near(x, y), x, y, 0, 1, 1, 0.9, tint(c, hit > 0.3 ? 0.95 : 0.55), { id });
      g.tag(id, [x + 0.5, y + 0.5, 1.4], n === 10 ? 'compta' : 'invités', cut > 0.5 ? 'VLAN ' + n : '', 2);
    });
  }

  // --- Les paquets : une enveloppe et ce qui est écrit dessus ---
  const TONE = { ok: '#5ad1c0', bad: '#ea6b6f', warm: '#e3b765' };
  function packets(g, film, T) {
    film.pk.forEach(p => {
      if (T < p.t0 || T >= p.t1) return;
      const t = ease((T - p.t0) / (p.t1 - p.t0)), q = along(p.path, t), c = TONE[p.tone] || TONE.ok, s = p.size ? 0.7 + p.size / 1500 * 0.6 : 0.62, H = p.size ? mtuH(p.size) - 0.12 : 0.34;
      if (p.path.length > 1) { const tail = []; for (let i = 0; i <= 8; i++) tail.push(along(p.path, clamp(t - i * 0.025))); g.line(890, tail, c, 3, 0.35); }
      const z = p.size ? 0.02 : q[2];
      g.box(900, q[0] - s / 2, q[1] - 0.24, z, s, 0.48, H, tint(c, 0.8), { line: 1.6 });
      g.line(900.1, [[q[0] - s / 2, q[1] + 0.24, z + H], [q[0], q[1] + 0.24, z + H * 0.45], [q[0] + s / 2, q[1] + 0.24, z + H]], '#eef0f5', 1.4, 0.9);
      if (p.outer) g.box(901, q[0] - s / 2 - 0.22, q[1] - 0.42, z - 0.12, s + 0.44, 0.84, H + 0.3, '#9d8df1', { o: 0.42, line: 1.8 });
      if (p.tag) { const k = iso(q[0] - 0.1, q[1] + 0.26, z + H / 2); g.raw(902, `<circle cx="${k[0].toFixed(1)}" cy="${k[1].toFixed(1)}" r="5" fill="${p.tag}" stroke="#0b0d14" stroke-width="1"/>`); }
      if (p.label) g.msgs.push([[q[0], q[1], q[2] + (p.outer ? 0.75 : 0.45)], p.label, p.tone]);
    });
  }
  // La loupe de tcpdump
  function lens(g, G, S, v) {
    const o = v('spy', 0);
    if (o <= 0.02 || !S.spy) return;
    const p = G.port(...S.spy), s = iso(p[0], p[1], p[2] + 0.1), r = 24;
    g.raw(950, `<g opacity="${o.toFixed(2)}" ${g.attr('spy')}><circle cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="${r}" fill="#5ad1c0" fill-opacity="0.08" stroke="#c9cfdd" stroke-width="3"/><line x1="${(s[0] + r * 0.7).toFixed(1)}" y1="${(s[1] + r * 0.7).toFixed(1)}" x2="${(s[0] + r * 1.5).toFixed(1)}" y2="${(s[1] + r * 1.5).toFixed(1)}" stroke="#c9cfdd" stroke-width="5" stroke-linecap="round"/></g>`);
    g.tag('spy', [p[0], p[1], 1.6], 'tcpdump', 'écoute ' + S.spy[1], 0.9);
  }

  function draw(g, film, T) {
    const G = film.geo, S = film.world, v = (k, d) => film.val(k, T, d);
    laptop(g, ...G.cli, v);
    if (S.topo === 'bits') { bitScene(g, G, S, v); return; }
    if (S.topo === 'map') { mapScene(g, G, S, v); return; }
    if (S.topo === 'six') hexScene(g, G, S, v);
    if (S.topo === 'vlan') vlanScene(g, G, S, v);
    if (S.topo === 'bgp') bgpScene(g, G, S, v); else {
      S.hosts.forEach(h => {
        const o = platform(g, G, S, h, v);
        if (o <= 0.01) return;
        board(g, G, S, h, v); core(g, G, S, h, v, o); doors(g, G, S, h, v); fence(g, G, S, h, v);
        h.ifs.forEach(i => { if (h.kind !== 'web') card(g, G, S, h, i, v); });
      });
      wires(g, G, S, v);
      if (S.L.n === 25) tunnel(g, G, S, v);
      sheath(g, G, S, v);
    }
    packets(g, film, T);
    lens(g, G, S, v);
  }

  function view(film) {
    const G = film.geo, L = G.L, pts = [iso(G.cli[0] - 0.6, G.cli[1] + 3, 0), iso(G.cli[0], G.cli[1], 2.4)];
    Object.entries(L.pos).forEach(([id, p]) => {
      const k = L.panels[id], top = k ? 1.9 + RH * Math.max(1, (film.world.rows[id] || []).length) + 0.5 : 2.2;
      pts.push(iso(p.x, p.y + p.l, -0.5), iso(p.x + p.w, p.y + p.l, -0.5), iso(p.x + p.w, p.y, top), iso(p.x, p.y, top));
    });
    if (L.topo === 'bits') pts.push(iso(-0.6, 3.8, -0.5), iso(21.8, 3.8, -0.5), iso(21.8, 0, 2), iso(-0.6, L.n > 3 ? -4.6 : -0.4, 1.4), iso(21.8, L.n > 3 ? -4.6 : -0.4, 1.4));
    if (L.topo === 'map') pts.push(iso(-0.5, 6.5, -0.5), iso(20.5, 6.5, -0.5), iso(20.5, -0.5, 2.4), iso(-0.5, -0.5, 2.4));
    if (L.topo === 'six') pts.push(iso(-0.6, 3.8, -0.5), iso(20.2, 3.8, -0.5), iso(20.2, -0.4, 1.6));
    if (L.n === 25) pts.push(iso(L.right / 2, 2, 4));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 26, Math.min(...ys) - 20], max: [Math.max(...xs) + 26, Math.max(...ys) + 14] };
  }

  // --- Le monde d'un film : tout ce qui existe avant, pendant ou après ---
  function world(L, before, snaps, after) {
    const all = [before, ...snaps, after], S = { L, topo: L.topo, keys: new Set(), hosts: [], rows: {}, wires: [], peers: [] };
    const end = facts(after, L), start = facts(before, L);
    S.steps = all.map(s => facts(s, L)); S.now = end;
    S.has = k => end.has(k);
    S.had = k => start.has(k);
    S.steps.forEach(f => f.forEach((d, k) => S.keys.add(k)));
    all.forEach(s => s.hosts.forEach(h => {
      let q = S.hosts.find(x => x.id === h.id);
      const last = Sim.host(after, h.id);
      if (!q) { q = { ...h, ...(last || {}), base: last ? 1 : 0, ifs: [], doors: [] }; S.hosts.push(q); }
      h.ifs.forEach(i => {
        const f = last && Sim.iface(last, i.n), k = q.ifs.find(x => x.n === i.n);
        if (k) { k.ip = [...new Set([...k.ip, ...(i.ip || [])])]; k.to = k.to || i.to; } else q.ifs.push({ ...i, ...(f || {}), ip: [...new Set([...(f ? f.ip || [] : []), ...(i.ip || [])])], now: f ? f.ip || [] : [], base: f ? 1 : 0 });
      });
      (h.listen || []).forEach(d => { if (!q.doors.some(x => x.port === d.port && x.proto === d.proto)) q.doors.push({ ...d, base: last && (last.listen || []).some(x => x.port === d.port && x.proto === d.proto) ? 1 : 0 }); });
      if (h.kind === 'web') S.peers = h.peers;
      Object.entries(h.kind === 'web' ? {} : { x: 1 }).forEach(() => h.ifs.forEach(i => { const o = Sim.other(s, i); if (o && o.i && !S.wires.some(w => w[0] === o.h.id && w[1] === o.i.n || w[0] === h.id && w[1] === i.n)) S.wires.push([h.id, i.n, o.h.id, o.i.n]); }));
    }));
    S.cards = id => { const q = S.hosts.find(h => h.id === id); return q ? q.ifs : []; };
    Object.entries(L.panels).forEach(([id, kind]) => {
      const seen = new Map();
      all.forEach(s => {
        if (kind === 'bgp') { s.bgp.paths.forEach(p => seen.set('bp:' + p.via, { t: `${p.via}   ${p.as.join(' ')}`, via: p.via, d: { p } })); return; }
        const h = Sim.host(s, id); if (h) rows(s, h, kind).forEach(([k, t, d]) => seen.set(k, { t, d }));
      });
      const list = [...seen].map(([k, r]) => ({ k, ...r, base: end.has(k) ? 1 : 0, was: start.has(k), pk: r.d && r.d.pk, best: end.has('best:' + r.via) ? 1 : 0 }));
      S.rows[id] = kind === 'routes' ? list.sort((a, b) => /default/.test(b.k) - /default/.test(a.k)) : list;
    });
    const q = (Sim.host(after, 'poste') || {}).q;
    S.q = q ? (q.loss ? 'perte' : 'délai') : '';
    S.qms = Math.max(...all.map(s => Math.round(1000 * (((Sim.host(s, 'poste') || {}).q || {}).delay || 0))));
    S.blocked = [...new Set(all.flatMap(s => s.hosts.flatMap(h => [...(h.fw || []), ...((h.nft || {}).rules || [])].map(r => r.port))))];
    S.calc = after.calc; S.wasCalc = before.calc; S.six = after.six; S.wasSix = before.six; S.bgp = after.bgp;
    S.pinList = [...new Set([...(before.pins || []), ...(after.pins || [])])];
    return S;
  }

  return { plan, geometry, world, facts, draw, view, rows, legs, vpos, mtuH, TITLES, TILES, LEG, VL, vcol, RH };
})();
