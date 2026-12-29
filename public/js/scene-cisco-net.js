// ==========================================================================
// DEVARENA - SCÈNE VIVANTE CISCO : LE PETIT RÉSEAU SIMULÉ
// Des équipements reliés par des câbles, et tout ce qui se calcule à partir de leur configuration : VLAN, trunks, Spanning Tree, EtherChannel, routes (statiques, RIP, OSPF), DHCP, NAT, ACL, HSRP, sécurité des ports.
// Aucun équipement Cisco n'a servi : la forme des sorties suit de vrais relevés (projet public ntc-templates) et la documentation.
// L'interpréteur de commandes est dans scene-cisco-sim.js.
//
// État : { con: { d: équipement piloté, m: mode, x: contexte }, devs: { id: {...} }, wires: [[dev, port, dev, port, coupé?]] }
//   Équipement : k (router, switch, pc, srv, net), n (nom), ifs { 'Gi0/0': {...} }, et les réglages : vl (VLAN), rt (routes statiques), rip, ospf,
//   acl, pat, xl (traductions), dh (DHCP), mac, stp, log, saved (configuration sauvegardée)...
//   Interface : ip 'adresse/préfixe', off (shutdown), sw { m, v, allow, nat }, vid (802.1Q), side (NAT), in / out (ACL), err (err-disabled)...
// talk(état, de, paquet) : le récit d'un échange.
// ==========================================================================

const CiscoNet = (() => {
  class Unsure extends Error {}
  const unsure = w => { throw new Unsure(w); };
  const copy = v => JSON.parse(JSON.stringify(v));
  const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);

  // --- Adresses ---
  const num = a => a.split('.').reduce((n, b) => n * 256 + Number(b), 0);
  const str = n => [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join('.');
  const isIp = a => /^\d{1,3}(\.\d{1,3}){3}$/.test(a) && a.split('.').every(b => b <= 255);
  const maskOf = p => str(2 ** 32 - 2 ** (32 - p)), wildOf = p => str(2 ** (32 - p) - 1);
  const lenOf = m => { for (let p = 0; p <= 32; p++) if (maskOf(p) === m) return p; return -1; };
  const netOf = (ip, p) => str(Math.floor(num(ip) / 2 ** (32 - p)) * 2 ** (32 - p));
  const bare = c => c.split('/')[0], plen = c => Number(c.split('/')[1]);
  const inside = (ip, net, p) => netOf(ip, p) === netOf(net, p);
  const wildHit = (ip, net, wild) => { const a = ip.split('.'), b = net.split('.'), w = wild.split('.'); return a.every((v, i) => (v & (255 - w[i])) === (b[i] & (255 - w[i]))); };
  const classful = ip => { const a = Number(ip.split('.')[0]); return a < 128 ? 8 : a < 192 ? 16 : 24; };
  // IPv6 : forme courte, en majuscules comme l'IOS
  const six = a => { const [h, t] = a.toLowerCase().split('::'), L = h ? h.split(':') : [], R = t ? t.split(':') : []; const all = a.includes('::') ? [...L, ...Array(8 - L.length - R.length).fill('0'), ...R] : L; return all.map(x => parseInt(x, 16)); };
  const six6 = g => { let a = -1, n = 0; for (let i = 0; i < 8; i++) { let k = 0; while (i + k < 8 && !g[i + k]) k++; if (k > n) { a = i; n = k; } } const h = g.map(x => x.toString(16).toUpperCase()); return n > 1 ? h.slice(0, a).join(':') + '::' + h.slice(a + n).join(':') : h.join(':'); };
  const isSix = a => /^[0-9a-f:]+$/i.test(a) && a.includes(':');
  const net6 = (a, p) => six6(six(a).map((g, i) => (p >= (i + 1) * 16 ? g : p <= i * 16 ? 0 : g & (0xffff << (16 - p % 16)) & 0xffff)));

  // --- Interfaces ---
  const TYPES = { Gi: 'GigabitEthernet', Fa: 'FastEthernet', Se: 'Serial', Vl: 'Vlan', Po: 'Port-channel', Tu: 'Tunnel', Lo: 'Loopback' };
  const long = n => TYPES[n.slice(0, 2)] + n.slice(2);
  const readIf = t => { const m = /^([a-z-]+?)(\d[\d/.]*)$/i.exec(t); if (!m) return null; const k = Object.keys(TYPES).find(x => TYPES[x].toLowerCase().startsWith(m[1].toLowerCase())); return k ? k + m[2] : null; };
  const ORDER = ['Vl', 'Fa', 'Gi', 'Se', 'Po', 'Tu', 'Lo'];
  const parts = n => n.slice(2).split(/[/.]/).map(Number);
  const byIf = (a, b) => ORDER.indexOf(a.slice(0, 2)) - ORDER.indexOf(b.slice(0, 2)) || parts(a).reduce((r, v, i) => r || v - (parts(b)[i] || 0), 0) || a.length - b.length;
  const ifNames = D => Object.keys(D.ifs).sort(byIf);
  const wireAt = (S, d, n) => S.wires.find(w => w[0] === d && w[1] === n || w[2] === d && w[3] === n);
  const farOf = (S, d, n) => { const w = wireAt(S, d, n); return !w ? null : w[0] === d && w[1] === n ? { d: w[2], n: w[3], w } : { d: w[0], n: w[1], w }; };
  const isL3 = D => D.k !== 'switch';
  const macOf = (D, n) => { const base = D.mac || '0011.2233.44', p = parts(n || 'Gi0/0'); return base.length > 12 ? base : base + lpad(((p[0] * 4 + (p[1] || 0) + 1) % 256).toString(16), 2).replace(' ', '0'); };
  // L'interface laisse-t-elle passer le trafic ?
  function up(S, d, n) {
    const D = S.devs[d], I = D && D.ifs[n];
    if (!I || I.off || I.err) return false;
    const t = n.slice(0, 2);
    if (t === 'Lo' || t === 'Tu') return true;
    if (n.includes('.')) return up(S, d, n.split('.')[0]) && !!I.vid;
    if (t === 'Vl') { const v = Number(n.slice(2)); return hasVlan(D, v) && Object.keys(D.ifs).some(p => D.ifs[p].sw && up(S, d, p) && carries(S, d, p, v)); }
    if (t === 'Po') return members(D, n).some(p => up(S, d, p));
    const o = farOf(S, d, n);
    if (!o || o.w[4]) return false;
    const J = S.devs[o.d].ifs[o.n];
    return !(J.off || J.err);
  }
  const members = (D, po) => Object.keys(D.ifs).filter(n => D.ifs[n].ch && 'Po' + D.ifs[n].ch.n === po);
  const statusOf = (S, d, n) => { const I = S.devs[d].ifs[n]; return I.off ? 'administratively down' : up(S, d, n) ? 'up' : 'down'; };

  // --- VLAN et trunks ---
  const hasVlan = (D, v) => v === 1 || v in (D.vl || {});
  const conf = (D, n) => { const I = D.ifs[n]; return I.ch && D.ifs['Po' + I.ch.n] ? D.ifs['Po' + I.ch.n].sw || {} : I.sw || {}; };
  // Un port laissé en négociation suit son voisin ; un port vers un poste reste un port d'accès
  function isTrunk(S, d, n) {
    const D = S.devs[d], c = conf(D, n);
    if (c.m === 'trunk') return true;
    if (c.m === 'access' || D.k !== 'switch') return false;
    const o = farOf(S, d, n);
    return !!o && S.devs[o.d].k === 'switch' && conf(S.devs[o.d], o.n).m === 'trunk';
  }
  const accessOf = c => c.v || 1, nativeOf = c => c.nat || 1;
  const allows = (c, v) => !c.allow || c.allow.includes(v);
  const carries = (S, d, n, v) => { const c = conf(S.devs[d], n); return isTrunk(S, d, n) ? allows(c, v) && hasVlan(S.devs[d], v) : accessOf(c) === v && hasVlan(S.devs[d], v); };

  // --- Spanning Tree : la racine, puis le rôle de chaque port ---
  const portCost = n => ({ Gi: 4, Fa: 19, Po: 3 }[n.slice(0, 2)] || 4);
  const portNbr = (n, D) => (D && D.ifs['Fa0/1'] && n.startsWith('Gi') ? 24 + parts(n)[1] : n.startsWith('Po') ? 64 + Number(n.slice(2)) : n.startsWith('Fa') ? parts(n)[1] : parts(n)[0] * 4 + parts(n)[1] + 1);
  const prioOf = (D, v) => ((D.stp || {}).pr || {})[v] || 32768;
  function stp(S, v = 1) {
    const sw = Object.keys(S.devs).filter(d => S.devs[d].k === 'switch' && hasVlan(S.devs[d], v)), logical = (d, n) => { const c = S.devs[d].ifs[n].ch; return c && S.devs[d].ifs['Po' + c.n] ? 'Po' + c.n : n; };
    const bid = d => prioOf(S.devs[d], v) + v, cmp = (a, b) => bid(a) - bid(b) || (macOf(S.devs[a]) < macOf(S.devs[b]) ? -1 : macOf(S.devs[a]) > macOf(S.devs[b]) ? 1 : 0);
    const links = [], seen = new Set();
    S.wires.forEach(w => {
      if (!sw.includes(w[0]) || !sw.includes(w[2]) || !up(S, w[0], w[1]) || !carries(S, w[0], w[1], v) || !carries(S, w[2], w[3], v)) return;
      const a = [w[0], logical(w[0], w[1])], b = [w[2], logical(w[2], w[3])], k = a.join() + b.join();
      if (!seen.has(k)) { seen.add(k); links.push([a, b]); }
    });
    const root = sw.slice().sort(cmp)[0], dist = { [root]: 0 };
    for (let i = 0; i < sw.length; i++) links.forEach(([a, b]) => [[a, b], [b, a]].forEach(([p, q]) => { if (dist[q[0]] !== undefined && (dist[p[0]] === undefined || dist[q[0]] + portCost(p[1]) < dist[p[0]])) dist[p[0]] = dist[q[0]] + portCost(p[1]); }));
    const out = { root, v, dist, sw: {} };
    sw.forEach(d => { out.sw[d] = { cost: dist[d] || 0, rp: null, ports: {} }; });
    sw.forEach(d => {
      if (d === root) return;
      const c = links.flatMap(([a, b]) => (a[0] === d ? [[a, b]] : b[0] === d ? [[b, a]] : [])).filter(([, q]) => dist[q[0]] !== undefined);
      c.sort((x, y) => dist[x[1][0]] + portCost(x[0][1]) - dist[y[1][0]] - portCost(y[0][1]) || cmp(x[1][0], y[1][0]) || portNbr(x[1][1], S.devs[x[1][0]]) - portNbr(y[1][1], S.devs[y[1][0]]));
      if (c[0]) out.sw[d].rp = c[0][0][1];
    });
    const put = (d, n, role) => { out.sw[d].ports[n] = { role, st: role === 'Altn' ? 'BLK' : 'FWD', cost: portCost(n), nbr: portNbr(n, S.devs[d]) }; };
    links.forEach(([a, b]) => {
      const first = (dist[a[0]] || 0) - (dist[b[0]] || 0) || cmp(a[0], b[0]) || portNbr(a[1], S.devs[a[0]]) - portNbr(b[1], S.devs[b[0]]), des = first <= 0 ? a : b;
      [a, b].forEach(p => put(p[0], p[1], out.sw[p[0]].rp === p[1] ? 'Root' : p === des ? 'Desg' : 'Altn'));
    });
    sw.forEach(d => Object.keys(S.devs[d].ifs).forEach(n => { const o = farOf(S, d, n); if (S.devs[d].ifs[n].sw && !/^(Po|Vl)/.test(n) && o && S.devs[o.d].k !== 'switch' && up(S, d, n) && carries(S, d, n, v)) put(d, n, 'Desg'); }));
    return out;
  }
  const blocked = (S, d, n, v) => { const D = S.devs[d], c = D.ifs[n].ch, k = c && D.ifs['Po' + c.n] ? 'Po' + c.n : n, s = stp(S, v).sw[d], p = s && s.ports[k]; return !!p && p.st === 'BLK'; };

  // --- Du port d'une machine jusqu'à une adresse, à travers les commutateurs ---
  const ownsIp = (S, d, ip) => {
    const D = S.devs[d];
    if (D.k === 'net') return (D.peers || []).includes(ip) ? 'e' : Object.keys(D.ifs).find(n => bare(D.ifs[n].ip || '') === ip);
    if (!isL3(D) || D.k === 'router') { const n = Object.keys(D.ifs).find(x => bare(D.ifs[x].ip || '') === ip && up(S, d, x)); if (n) return n; const g = Object.keys(D.ifs).find(x => D.ifs[x].hs && Object.keys(D.ifs[x].hs).some(k => D.ifs[x].hs[k].ip === ip && (S.hs || {})[k] === d)); return g; }
    return D.ip && bare(D.ip) === ip ? 'e' : undefined;
  };
  function reach(S, d, n, ip, vid) {
    // vid : l'étiquette posée par une sous-interface
    const phys = n.split('.')[0];
    if (/^Tu/.test(n)) { const o = Object.keys(S.devs).find(x => x !== d && ownsIp(S, x, ip)); return o ? { path: [{ a: [d, n], b: [o, ownsIp(S, o, ip)], tun: true }], own: ownsIp(S, o, ip) } : { why: 'none', path: [] }; }
    const start = D => (/^Vl/.test(n) ? Object.keys(D.ifs).filter(p => D.ifs[p].sw && up(S, d, p) && carries(S, d, p, Number(n.slice(2))) && !/^Po/.test(p)).map(p => [p, Number(n.slice(2))]) : [[phys, vid || 0]]);
    const queue = start(S.devs[d]).map(([p, v]) => ({ d, p, v, path: [], local: /^Vl/.test(n) })), seen = new Set();
    let why = 'none', last = [];
    while (queue.length) {
      const q = queue.shift(), o = farOf(S, q.d, q.p);
      if (!o || !up(S, q.d, q.p)) { if (!q.path.length) why = 'cut'; continue; }
      const T = S.devs[o.d], from = S.devs[q.d], tag = from.k === 'switch' ? (isTrunk(S, q.d, q.p) && q.v !== nativeOf(conf(from, q.p)) ? q.v : 0) : q.v, hop = { a: [q.d, q.p], b: [o.d, o.n], tag }, path = [...q.path, hop];
      if (seen.has(o.d + '/' + o.n + '/' + tag)) continue;
      seen.add(o.d + '/' + o.n + '/' + tag);
      if (path.length > last.length) last = path;
      if (T.k !== 'switch') {
        const own = ownsIp(S, o.d, ip);
        if (own === undefined) continue;
        if (T.k === 'router') { const base = own.split('.')[0], want = T.ifs[own].vid || 0; if (base !== o.n || want !== tag) continue; }
        else if (tag) continue;
        return { path, own };
      }
      const J = T.ifs[o.n], c = conf(T, o.n), trunk = isTrunk(S, o.d, o.n), v = trunk ? tag || nativeOf(c) : tag ? -1 : accessOf(c);
      if (J.err) { why = 'err'; continue; }
      if (v < 0 || !hasVlan(T, v) || trunk && !allows(c, v)) { why = 'vlan'; continue; }
      if (blocked(S, o.d, o.n, v)) { why = 'stp'; continue; }
      hop.v = v;
      const svi = 'Vl' + v;
      if (T.ifs[svi] && bare(T.ifs[svi].ip || '') === ip && up(S, o.d, svi)) return { path, own: svi };
      ifNames(T).forEach(p => { if (p === o.n || !T.ifs[p].sw || /^Po/.test(p) || !up(S, o.d, p) || !carries(S, o.d, p, v) || blocked(S, o.d, p, v) || (T.ifs[p].ch && T.ifs[o.n].ch && T.ifs[p].ch.n === T.ifs[o.n].ch.n)) return; queue.push({ d: o.d, p, v, path }); });
    }
    return { why, path: last };
  }

  // --- La table de routage ---
  const l3 = (S, d) => ifNames(S.devs[d]).filter(n => S.devs[d].ifs[n].ip && up(S, d, n)).map(n => ({ n, ip: bare(S.devs[d].ifs[n].ip), p: plen(S.devs[d].ifs[n].ip), I: S.devs[d].ifs[n] }));
  const routers = S => Object.keys(S.devs).filter(d => S.devs[d].k === 'router');
  // Routeurs voisins sur un même réseau : [{ d, n, ip }]
  const nextTo = (S, d, i) => routers(S).filter(x => x !== d).flatMap(x => l3(S, x).filter(j => j.p === i.p && inside(j.ip, i.ip, i.p) && reach(S, d, i.n, j.ip, i.I.vid).own).map(j => ({ d: x, n: j.n, ip: j.ip, p: j.p })));
  const areaOf = (D, i) => { if (!D.ospf) return null; const m = (D.ospf.nets || []).filter(w => wildHit(i.ip, w.net, w.wild)).sort((a, b) => num(a.wild) - num(b.wild))[0]; return m ? m.area : null; };
  const passive = (D, n) => !!(D.ospf && (D.ospf.pas || []).includes(n));
  const ridOf = (S, d) => S.devs[d].ospf.rid || l3(S, d).map(i => i.ip).sort((a, b) => num(b) - num(a))[0] || '0.0.0.0';
  const costOf = i => i.I.cost || (/^Se/.test(i.n) ? 64 : /^Tu/.test(i.n) ? 1000 : 1);
  function ospfNbrs(S, d) {
    const D = S.devs[d];
    if (!D.ospf) return [];
    return l3(S, d).flatMap(i => { const a = areaOf(D, i); return a === null || passive(D, i.n) ? [] : nextTo(S, d, i).filter(o => { const E = S.devs[o.d], j = l3(S, o.d).find(x => x.n === o.n); return E.ospf && areaOf(E, j) === a && !passive(E, o.n); }).map(o => ({ ...o, on: i.n, area: a, rid: ridOf(S, o.d), cost: costOf(i) })); });
  }
  function learnOspf(S, d) {
    const D = S.devs[d];
    if (!D.ospf) return [];
    const best = { [d]: { c: 0 } }, todo = [d], mine = new Set(l3(S, d).map(i => areaOf(D, i)).filter(a => a !== null)), got = [];
    while (todo.length) {
      const x = todo.sort((a, b) => best[a].c - best[b].c).shift();
      ospfNbrs(S, x).forEach(o => { const c = best[x].c + o.cost; if (!best[o.d] || c < best[o.d].c) { best[o.d] = { c, via: best[x].via || o.ip, dev: best[x].dev || o.on, from: o.rid }; if (!todo.includes(o.d)) todo.push(o.d); } });
    }
    Object.keys(best).forEach(x => {
      if (x === d) return;
      const E = S.devs[x];
      l3(S, x).forEach(i => {
        const a = areaOf(E, i);
        if (a === null) return;
        let net = netOf(i.ip, i.p), p = i.p;
        const ia = !mine.has(a);
        if (ia) routers(S).forEach(y => ((S.devs[y].ospf || {}).ranges || []).forEach(r => { if (String(r.area) === String(a) && p >= r.p && inside(net, r.net, r.p)) { net = r.net; p = r.p; } }));
        got.push({ c: ia ? 'O IA' : 'O', net, p, via: best[x].via, dev: best[x].dev, ad: 110, met: best[x].c + costOf(i), from: best[x].from, age: '00:01:05' });
      });
      if (E.ospf && E.ospf.def) got.push({ c: 'O*E2', net: '0.0.0.0', p: 0, via: best[x].via, dev: best[x].dev, ad: 110, met: 1, age: '00:01:05' });
    });
    return got;
  }
  const ripOn = (D, i) => !!D.rip && (D.rip.nets || []).some(n => inside(i.ip, n, classful(n)));
  function learnRip(S, d) {
    if (!S.devs[d].rip) return [];
    const seen = { [d]: 0 }, got = [], todo = [{ d, hops: 0 }];
    while (todo.length) {
      const q = todo.shift();
      l3(S, q.d).filter(i => ripOn(S.devs[q.d], i)).forEach(i => nextTo(S, q.d, i).forEach(o => {
        const E = S.devs[o.d], j = l3(S, o.d).find(x => x.n === o.n);
        if (seen[o.d] !== undefined || !ripOn(E, j)) return;
        seen[o.d] = q.hops + 1;
        const via = q.via || o.ip, dev = q.dev || i.n;
        l3(S, o.d).filter(x => ripOn(E, x)).forEach(x => got.push({ c: 'R', net: netOf(x.ip, x.p), p: x.p, via, dev, ad: 120, met: seen[o.d], age: '00:00:12' }));
        todo.push({ d: o.d, hops: seen[o.d], via, dev });
      }));
    }
    return got;
  }
  function rib(S, d) {
    const D = S.devs[d], own = l3(S, d), list = own.flatMap(i => [{ c: 'C', net: netOf(i.ip, i.p), p: i.p, dev: i.n, ad: 0, met: 0 }, { c: 'L', net: i.ip, p: 32, dev: i.n, ad: 0, met: 0 }]);
    const conn = ip => own.find(i => inside(ip, i.ip, i.p));
    (D.rt || []).forEach(r => { if (r.dev ? up(S, d, r.dev) : conn(r.via)) list.push({ c: r.p ? 'S' : 'S*', net: r.net, p: r.p, via: r.via, dev: r.dev || (conn(r.via) || {}).n, named: !!r.dev, ad: r.ad || 1, met: 0 }); });
    list.push(...learnOspf(S, d), ...learnRip(S, d));
    const best = new Map();
    list.forEach(r => { const k = r.net + '/' + r.p, b = best.get(k); if (!b || r.ad < b.ad || r.ad === b.ad && r.met < b.met) best.set(k, r); });
    return [...best.values()].sort((a, b) => num(a.net) - num(b.net) || a.p - b.p);
  }
  const lookup = (S, d, ip) => rib(S, d).filter(r => inside(ip, r.net, r.p)).sort((a, b) => b.p - a.p)[0];
  // IPv6 : connectées, locales, statiques
  function rib6(S, d) {
    const D = S.devs[d], list = [];
    ifNames(D).forEach(n => (D.ifs[n].v6 || []).forEach(a => { if (!up(S, d, n)) return; const p = plen(a), x = bare(a); list.push({ c: 'C', net: net6(x, p), p, dev: n }, { c: 'L', net: six6(six(x)), p: 128, dev: n }); }));
    (D.rt6 || []).forEach(r => { if (list.some(q => q.c === 'C' && net6(r.via, q.p) === q.net)) list.push({ c: 'S', net: net6(r.net, r.p), p: r.p, via: six6(six(r.via)) }); });
    if (list.length) list.push({ c: 'L', net: 'FF00::', p: 8, dev: 'Null0' });
    const key = r => six(r.net.toLowerCase()).map(g => g.toString(16).padStart(4, '0')).join('') + lpad(r.p, 3);
    return list.sort((a, b) => (key(a) < key(b) ? -1 : 1));
  }

  // --- ACL ---
  const PORTS = { 80: 'www', 23: 'telnet', 25: 'smtp', 53: 'domain', 21: 'ftp' }, PNUM = { www: 80, telnet: 23, smtp: 25, domain: 53, ftp: 21 };
  function hitRule(r, p) {
    const src = r.src === 'any' || wildHit(p.src, r.src, r.sw || '0.0.0.0'), dst = !r.dst || r.dst === 'any' || wildHit(p.dst, r.dst, r.dw || '0.0.0.0');
    return src && dst && (!r.pr || r.pr === 'ip' || r.pr === p.proto) && (!r.dp || r.dp === p.port) && (!r.sp || r.sp === p.sport) && !(r.est && !p.est);
  }
  function judge(D, name, p) {
    const A = (D.acl || {})[name];
    if (!A) return { ok: true, none: true };
    const r = A.r.find(x => hitRule(x, p));
    if (r) r.n = (r.n || 0) + 1;
    return r ? { ok: r.a === 'permit', seq: r.s, r } : { ok: false, seq: 'fin' };
  }

  // --- Un échange, raconté : aller, puis retour ---
  function walk(S, from, pkt) {
    const ev = [], F = S.devs[from];
    let at = from, p = { proto: 'icmp', ...pkt }, inIf = null;
    const push = (k, o) => { ev.push({ k, at, p: { ...p }, ...o }); };
    const drop = (why, o) => { push('drop', { why, ...o }); return { ev, ok: false, why, at }; };
    if (!p.src && F.k !== 'router' && F.k !== 'switch') p.src = F.ip && bare(F.ip);
    for (let guard = 0; guard < 12; guard++) {
      const D = S.devs[at];
      if (inIf && D.k === 'router' && D.ifs[inIf].in) { const j = judge(D, D.ifs[inIf].in, p); push('acl', { dir: 'in', on: inIf, name: D.ifs[inIf].in, ...j }); if (!j.ok) return drop('acl', { on: inIf }); }
      // Retour d'une connexion traduite
      if (inIf && D.pat && D.ifs[inIf].side === 'out') { const x = (D.xl || []).find(t => t.g === p.dst && t.gp === p.port && t.o === p.src); if (x) { const was = p.dst; p = { ...p, dst: x.l, port: x.lp }; push('unnat', { was, now: x.l }); } }
      const mine = ownsIp(S, at, p.dst);
      if (mine !== undefined && (at !== from || inIf)) { push('here', {}); return { ev, ok: true, at, p }; }
      let out, next;
      if (D.k === 'pc' || D.k === 'srv') {
        if (at !== from) return drop('foreign', {});
        if (!D.ip) return drop('noip', {});
        out = 'e';
        next = inside(p.dst, bare(D.ip), plen(D.ip)) ? p.dst : D.gw;
        if (!next) return drop('nogw', {});
        push('route', { direct: next === p.dst, via: next });
      } else if (D.k === 'net') {
        if (/^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(p.dst)) return drop('private', {});
        out = Object.keys(D.ifs).find(n => inside(p.dst, bare(D.ifs[n].ip), plen(D.ifs[n].ip))); next = p.dst;
        if (!out) return drop('noroute', {});
      } else if (D.k === 'switch') {
        const svi = ifNames(D).find(n => /^Vl/.test(n) && D.ifs[n].ip && up(S, at, n));
        if (!svi) return drop('noip', {});
        p.src = p.src || bare(D.ifs[svi].ip);
        out = svi; next = inside(p.dst, bare(D.ifs[svi].ip), plen(D.ifs[svi].ip)) ? p.dst : D.gw;
        if (!next) return drop('nogw', {});
        push('route', { direct: next === p.dst, via: next });
      } else {
        const r = lookup(S, at, p.dst);
        if (!r) return drop('noroute', {});
        out = r.dev; next = r.via || p.dst;
        if (!p.src) p.src = bare(D.ifs[out].ip);
        push('route', { r, via: next, direct: !r.via, out });
        if (D.ifs[out].out && at !== from) { const j = judge(D, D.ifs[out].out, p); push('acl', { dir: 'out', on: out, name: D.ifs[out].out, ...j }); if (!j.ok) return drop('acl', { on: out }); }
        const mtu = D.ifs[out].mtu || (/^Tu/.test(out) ? 1476 : 1500);
        if (p.size && p.size > mtu && p.df) return drop('mtu', { on: out, mtu });
        if (/^Tu/.test(out) && p.size && p.df && p.size > (S.path || 1500)) { return drop('mtu', { on: out, mtu: S.path, far: true }); }
        if (D.pat && inIf && D.ifs[inIf].side === 'in' && D.ifs[out].side === 'out' && judge({ acl: copy(D.acl || {}) }, D.pat.list, p).ok && (D.acl || {})[D.pat.list]) {
          const g = bare(D.ifs[D.pat.dev].ip), was = p.src, gp = p.sport || 50234;
          D.xl = D.xl || [];
          if (!D.xl.some(x => x.l === was && x.lp === gp && x.o === p.dst)) D.xl.push({ pr: p.proto, g, gp, l: was, lp: gp, o: p.dst, op: p.port || gp });
          p = { ...p, src: g }; push('nat', { was, now: g });
        }
      }
      const vid = D.ifs[out] && D.ifs[out].vid, t = reach(S, at, out, next, vid);
      t.path.forEach(h => { ev.push({ k: h.tun ? 'tun' : 'wire', a: h.a, b: h.b, tag: h.tag, v: h.v, p: { ...p } }); });
      if (!t.own) { const h = t.path[t.path.length - 1]; if (h) at = h.b[0]; return drop(t.why, { ip: next, wire: h }); }
      const h = t.path[t.path.length - 1];
      at = h.b[0];
      inIf = t.own === 'e' ? 'e' : t.own;
      if (S.devs[at].k === 'net') inIf = null;
    }
    return drop('loop', {});
  }
  function talk(S, from, pkt) {
    const go = walk(S, from, pkt);
    if (!go.ok) return { from, dst: pkt.dst, go: go.ev, back: [], ok: false, why: go.why, at: go.at };
    const q = go.p, sport = q.sport || 50234, back = walk(S, go.at, { proto: q.proto, src: q.dst, dst: q.src, port: sport, sport: q.port, est: true, size: q.size, df: q.df });
    return { from, dst: pkt.dst, go: go.ev, back: back.ev, ok: back.ok, why: back.ok ? '' : 'back:' + back.why, at: back.ok ? go.at : back.at, end: go.at };
  }
  const hops = t => t.go.filter(e => e.k === 'route' && !e.direct).length + 1;

  // --- La configuration, telle que l'IOS l'écrit ---
  const listOf = a => { const s = a.slice().sort((x, y) => x - y), out = []; for (let i = 0; i < s.length; i++) { let j = i; while (s[j + 1] === s[j] + 1) j++; out.push(j > i + 1 ? `${s[i]}-${s[j]}` : s[i]); if (j > i + 1) i = j; } return out.join(','); };
  const addr = (a, w) => (a === 'any' ? 'any' : !w || w === '0.0.0.0' ? 'host ' + a : a + ' ' + w);
  const ruleText = r => [r.a, r.pr, r.pr ? addr(r.src, r.sw) : r.src === 'any' ? 'any' : r.src + (r.sw && r.sw !== '0.0.0.0' ? ' ' + r.sw : ''), r.sp && 'eq ' + (PORTS[r.sp] || r.sp), r.dst && addr(r.dst, r.dw), r.dp && 'eq ' + (PORTS[r.dp] || r.dp), r.est && 'established', r.log && 'log'].filter(Boolean).join(' ');
  function ifLines(D, n) {
    const I = D.ifs[n], L = [], s = I.sw;
    if (I.desc) L.push('description ' + I.desc);
    if (I.vid) L.push('encapsulation dot1Q ' + I.vid);
    if (I.ip) L.push(`ip address ${bare(I.ip)} ${maskOf(plen(I.ip))}`); else if (!s && !(I.v6 || []).length && !n.includes('.')) L.push('no ip address');
    if (I.in) L.push(`ip access-group ${I.in} in`);
    if (I.out) L.push(`ip access-group ${I.out} out`);
    if (I.help) L.push('ip helper-address ' + I.help);
    if (I.mtu) L.push('ip mtu ' + I.mtu);
    if (I.side) L.push('ip nat ' + (I.side === 'in' ? 'inside' : 'outside'));
    if (I.mss) L.push('ip tcp adjust-mss ' + I.mss);
    if (I.cost) L.push('ip ospf cost ' + I.cost);
    (I.v6 || []).forEach(a => L.push('ipv6 address ' + six6(six(bare(a))) + '/' + plen(a)));
    if (s) {
      if (s.v && s.v !== 1) L.push('switchport access vlan ' + s.v);
      if (s.nat && s.nat !== 1) L.push('switchport trunk native vlan ' + s.nat);
      if (s.allow) L.push('switchport trunk allowed vlan ' + listOf(s.allow));
      if (s.m) L.push('switchport mode ' + s.m);
    }
    if (I.sec) { const c = I.sec; if (c.max > 1) L.push('switchport port-security maximum ' + c.max); if (c.viol && c.viol !== 'shutdown') L.push('switchport port-security violation ' + c.viol); if (c.sticky) { L.push('switchport port-security mac-address sticky'); (c.macs || []).forEach(m => L.push('switchport port-security mac-address sticky ' + m)); } if (c.on) L.push('switchport port-security'); }
    if (I.at) L.push('ip arp inspection trust');
    Object.entries(I.hs || {}).forEach(([g, h]) => { if (h.ip) L.push(`standby ${g} ip ${h.ip}`); if (h.pr && h.pr !== 100) L.push(`standby ${g} priority ${h.pr}`); if (h.pre) L.push(`standby ${g} preempt`); });
    if (I.nocdp) L.push('no cdp enable');
    if (I.pf) L.push('spanning-tree portfast');
    if (I.bg) L.push('spanning-tree bpduguard enable');
    if (I.tr) L.push('ip dhcp snooping trust');
    if (I.ch) L.push(`channel-group ${I.ch.n} mode ${I.ch.m}`);
    if (I.off) L.push('shutdown');
    return L;
  }
  // Blocs de la configuration : { h: titre, l: lignes }
  function blocks(D) {
    const B = [], one = h => B.push({ h, l: [] }), sec = (h, l) => B.push({ h, l });
    if (D.ts) one('service timestamps log ' + D.ts);
    if (D.enc) one('service password-encryption');
    one('hostname ' + D.n);
    if (D.log && D.log.no) one('no logging console');
    if (D.sec) one('enable secret 9 $9$x7eJ…');
    if (D.pw) one('enable password ' + D.pw);
    (D.users || []).forEach(u => one(`username ${u} secret 9 $9$k2Qf…`));
    (D.excl || []).forEach(e => one(`ip dhcp excluded-address ${e.join(' ')}`));
    Object.entries(D.pools || {}).forEach(([n, p]) => sec('ip dhcp pool ' + n, [p.net && `network ${p.net} ${maskOf(p.p)}`, p.gw && 'default-router ' + p.gw, p.dns && 'dns-server ' + p.dns, p.lease && 'lease ' + p.lease].filter(Boolean)));
    if (D.snoop) { if (D.snoop.v) one('ip dhcp snooping vlan ' + listOf(D.snoop.v)); if (D.snoop.on) one('ip dhcp snooping'); }
    if (D.dai) one('ip arp inspection vlan ' + listOf(D.dai));
    if (D.dom) one('ip domain name ' + D.dom);
    if (D.vtp && D.vtp.m !== 'Server') one('vtp mode ' + D.vtp.m.toLowerCase());
    if (D.v6on) one('ipv6 unicast-routing');
    if (D.k === 'switch') one('spanning-tree mode ' + ((D.stp || {}).m || 'pvst'));
    Object.entries((D.stp || {}).pr || {}).forEach(([v, p]) => one(`spanning-tree vlan ${v} priority ${p}`));
    if ((D.stp || {}).pfd) one('spanning-tree portfast default');
    if ((D.stp || {}).bgd) one('spanning-tree portfast bpduguard default');
    if (D.vtp && D.vtp.m === 'Transparent') Object.entries(D.vl || {}).filter(([v]) => v !== '1').forEach(([v, n]) => sec('vlan ' + v, n ? ['name ' + n] : []));
    ifNames(D).filter(n => !/^Vl1$/.test(n) || D.ifs[n].ip).forEach(n => sec('interface ' + long(n), ifLines(D, n)));
    if (D.ospf) sec('router ospf ' + D.ospf.id, [D.ospf.rid && 'router-id ' + D.ospf.rid, ...(D.ospf.ranges || []).map(r => `area ${r.area} range ${r.net} ${maskOf(r.p)}`), ...(D.ospf.pas || []).map(n => 'passive-interface ' + long(n)), ...(D.ospf.nets || []).slice().sort((a, b) => num(a.net) - num(b.net)).map(n => `network ${n.net} ${n.wild} area ${n.area}`), D.ospf.def && 'default-information originate'].filter(Boolean));
    if (D.rip) sec('router rip', [D.rip.v && 'version ' + D.rip.v, ...(D.rip.nets || []).map(n => 'network ' + n), D.rip.noauto && 'no auto-summary'].filter(Boolean));
    if (D.gw) one('ip default-gateway ' + D.gw);
    if (D.pat) one(`ip nat inside source list ${D.pat.list} interface ${long(D.pat.dev)} overload`);
    (D.rt || []).forEach(r => one(`ip route ${r.net} ${maskOf(r.p)} ${r.dev ? long(r.dev) : r.via}${r.ad && r.ad !== 1 ? ' ' + r.ad : ''}`));
    if (D.ssh) one('ip ssh version ' + D.ssh);
    Object.entries(D.acl || {}).forEach(([n, A]) => { if (A.named) sec(`ip access-list ${A.t} ${n}`, A.r.map(ruleText)); else A.r.forEach(r => one(`access-list ${n} ${ruleText(r)}`)); });
    if (D.trap) one('logging trap ' + D.trap);
    (D.syslog || []).forEach(h => one('logging host ' + h));
    (D.rt6 || []).forEach(r => one(`ipv6 route ${net6(r.net, r.p)}/${r.p} ${six6(six(r.via))}`));
    (D.snmp || []).forEach(c => one(`snmp-server community ${c[0]} ${c[1].toUpperCase()}`));
    if (D.ban) one(`banner motd ^C${D.ban}^C`);
    const con = (D.lines || {}).con || {}, vty = (D.lines || {}).vty || {}, ln = l => [l.pw && 'password ' + l.pw, l.login && (l.login === 'local' ? 'login local' : 'login'), l.tr && 'transport input ' + l.tr].filter(Boolean);
    sec('line con 0', ln(con)); sec('line vty 0 4', ln({ login: 'login', ...vty }));
    (D.ntp || []).forEach(h => one('ntp server ' + h));
    return B;
  }
  function runText(D) {
    const L = [];
    blocks(D).forEach((b, i, A) => { if (b.l.length || /^(interface|line|router|vlan)/.test(b.h)) { L.push(b.h, ...b.l.map(l => ' ' + l)); if (!(/^line/.test(b.h) && /^line/.test((A[i + 1] || {}).h || ''))) L.push('!'); } else { L.push(b.h); const n = A[i + 1]; if (!n || n.l.length || /^(interface|line|router)/.test(n.h) || n.h.split(' ')[0] !== b.h.split(' ')[0] || /^hostname/.test(b.h)) L.push('!'); } });
    if (L[L.length - 1] !== '!') L.push('!');
    return L.concat('end');
  }

  return { Unsure, unsure, copy, pad, lpad, num, str, isIp, maskOf, wildOf, lenOf, netOf, bare, plen, inside, wildHit, classful, six, six6, isSix, net6, TYPES, long, readIf, byIf, ifNames, wireAt, farOf, macOf, up, members, statusOf, hasVlan, conf, isTrunk, accessOf, nativeOf, allows, carries, stp, blocked, prioOf, portNbr, ownsIp, reach, l3, routers, nextTo, areaOf, passive, ridOf, costOf, ospfNbrs, ripOn, rib, rib6, lookup, PORTS, PNUM, hitRule, judge, walk, talk, hops, listOf, addr, ruleText, blocks, runText, ORDER };
})();
