// ==========================================================================
// DEVARENA - LE PETIT RÉSEAU DES COURS
// Fait voyager un paquet de machine en machine, comme le ferait Linux : table de routage, ARP, TTL,
// transfert entre interfaces, NAT, pare-feu, port ouvert ou fermé. La trace sert à dessiner le film,
// et le même calcul répond aux essais libres. Rien ne sort de la page.
//
// État d'une étape :
//   { topo, hosts: [{ id, name, kind, ifs, routes, neigh, fwd, nat, fw, nft, listen, q }], files, dns, calc, bgp, ... }
//   ifs    : [{ n, ip: ['10.0.1.2/24'], mac, up, mtu, kind, to: 'r/ra' }]   to : l'autre bout du câble
//   routes : [{ to: 'default' | '10.0.2.0/24', via, dev }]   (les routes directes sont déduites des adresses)
//   listen : [{ port, proto, addr, name, app }]              q : { dev, delay, loss }
// ==========================================================================

const NetSim = (() => {
  const clone = x => JSON.parse(JSON.stringify(x));
  // --- Adresses ---
  const num = ip => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0);
  const str = n => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join('.');
  const size = p => 2 ** (32 - p);
  const netOf = (ip, p) => Math.floor(num(ip) / size(p)) * size(p);
  const bare = a => a.split('/')[0];
  const plen = a => (a === 'default' ? 0 : a.includes('/') ? Number(a.split('/')[1]) : 32);
  const v4 = a => /^\d+(\.\d+){3}(\/\d+)?$/.test(a) && a.split('/')[0].split('.').every(o => Number(o) < 256);
  const cidr = a => `${str(netOf(bare(a), plen(a)))}/${plen(a)}`;
  const inside = (ip, net) => net === 'default' || v4(ip) && v4(net) && netOf(ip, plen(net)) === netOf(bare(net), plen(net));
  const bits = n => str(n).split('.').map(o => Number(o).toString(2).padStart(8, '0')).join('');

  // --- Machines ---
  const host = (S, id) => S.hosts.find(h => h.id === id);
  const iface = (h, n) => h && h.ifs.find(i => i.n === n);
  const other = (S, i) => { if (!i || !i.to) return null; const [id, n] = i.to.split('/'), h = host(S, id); return h ? { h, i: iface(h, n) } : null; };
  const mine = (h, ip) => h.ifs.some(i => (i.ip || []).some(a => bare(a) === ip)) || /^127\./.test(ip) || ip === '::1';
  function routes(h) {
    const direct = h.ifs.filter(i => i.up && i.kind !== 'lo').flatMap(i => (i.ip || []).filter(v4).map(a => ({ to: cidr(a), dev: i.n, src: bare(a), direct: 1 })));
    const extra = (h.routes || []).filter(r => (iface(h, r.dev) || {}).up);
    return [...direct, ...extra].sort((a, b) => (a.to !== 'default') - (b.to !== 'default') || num(bare(a.to === 'default' ? '0.0.0.0' : a.to)) - num(bare(b.to === 'default' ? '0.0.0.0' : b.to)));
  }
  const lookup = (h, ip) => routes(h).filter(r => inside(ip, r.to)).sort((a, b) => plen(b.to) - plen(a.to))[0] || null;
  const source = (h, r) => r.src || ((((iface(h, r.dev) || {}).ip || []).filter(v4)[0]) || '').split('/')[0];

  // --- Le voyage d'un paquet, dans un sens ---
  // Chaque événement : { k, at, dev, to, todev, p } ; p : le paquet à cet instant
  function walk(S, from, p) {
    const ev = [];
    let h = host(S, from), first = true;
    p = { ttl: 64, ...p };
    const note = (k, more) => { ev.push({ k, at: h.id, p: { ...p }, ...more }); return ev; };
    for (let guard = 0; guard < 12; guard++) {
      // NAT au retour : le routeur se souvient de qui a demandé
      const back = !first && (h.track || []).find(t => t.out === p.dst && t.peer === p.src);
      if (back) { const was = p.dst; p.dst = back.inn; note('unnat', { was }); }
      if (mine(h, p.dst)) {
        const loop = first && iface(h, 'lo');
        if (loop) { p.src = p.src || p.dst; if (!loop.up) return note('noroute'); note('loop', { dev: 'lo', to: h.id, todev: 'lo' }); const q = h.q && h.q.dev === 'lo' ? h.q : null; if (q && q.loss) return note('loss', { dev: 'lo' }); }
        return note('here', { local: loop ? 1 : 0 });
      }
      const r = lookup(h, p.dst);
      if (!r) return note('noroute');
      if (!first) {
        if (!h.fwd) return note('nofwd');
        const rule = (h.fw || []).find(x => x.port === p.port && (x.proto || 'tcp') === p.proto);
        if (rule) { rule.pk = (rule.pk || 0) + (p.tries || 1); return note('drop', { rule }); }
        p.ttl--;
        if (p.ttl <= 0) return note('ttl0');
      }
      const out = iface(h, r.dev);
      if (first) p.src = p.src || source(h, r);
      note('route', { route: r, first });
      const mtu = out.mtu || 1500;
      if (p.size && p.size > mtu) return note('toobig', { dev: out.n, mtu });
      if (h.nat === out.n && !first) { const was = p.src, pub = source(h, { dev: out.n }) || 'adresse publique'; p.src = pub; h.track = (h.track || []).filter(t => t.inn !== was).concat({ inn: was, out: pub, peer: p.dst }); note('nat', { was }); }
      if (out.kind === 'gre') { // le tunnel met le paquet dans un autre paquet
        const far = S.hosts.find(q => mine(q, out.remote));
        note('wrap', { dev: out.n, outer: { src: out.local, dst: out.remote } });
        const trip = walk(S, h.id, { proto: 'gre', src: out.local, dst: out.remote, inner: { ...p } });
        ev.push(...trip);
        if (trip[trip.length - 1].k !== 'here' || !far) return ev;
        h = far; first = false;
        note('unwrap', { dev: (far.ifs.find(i => i.kind === 'gre') || {}).n });
        if (mine(h, p.dst)) return note('here');
        continue;
      }
      const near = r.via || p.dst;
      let end = other(S, out);
      if (end && end.h.kind === 'switch') { // un pont : la trame ressort par le port qui mène à la bonne machine
        const sw = end.h, hop = { dev: out.n, to: sw.id, todev: end.i.n }, t = end.i.up && sw.up && sw.ifs.filter(i => i.up).map(i => ({ i, o: other(S, i) })).find(x => x.o && x.o.i.up && mine(x.o.h, near));
        const ask = !(h.neigh || {})[near];
        if (ask) { note('arp', { ip: near, mac: t && t.o.i.mac, ...hop, sw: sw.id }); if (t) h.neigh = { ...h.neigh, [near]: t.o.i.mac || '?' }; }
        if (!t) return note('silent', { ip: near });
        note('hop', hop);
        const a = h; h = sw; note('hop', { dev: t.i.n, to: t.o.h.id, todev: t.o.i.n, learn: [end.i.n, t.i.n] });
        sw.fdb = [...new Set([...(sw.fdb || []), end.i.n, t.i.n])];
        t.o.h.neigh = { ...t.o.h.neigh, [p.src]: iface(a, out.n).mac || '?' };
        h = t.o.h; first = false;
        continue;
      }
      if (end && end.h.kind === 'web') { const peer = (end.h.peers || []).find(q => q.ip === p.dst || (q.also || []).includes(p.dst)); note('hop', { dev: out.n, to: end.h.id, todev: '', peer: peer && peer.id }); h = end.h; if (!peer) return note('silent', { ip: p.dst }); return note('here', { peer: peer.id }); }
      if (!end || !end.i || !end.i.up || !mine(end.h, near)) return note('silent', { ip: near, dev: out.n });
      if (!(h.neigh || {})[near]) {
        note('arp', { ip: near, mac: end.i.mac, dev: out.n, to: end.h.id, todev: end.i.n });
        h.neigh = { ...h.neigh, [near]: end.i.mac || '?' };
        const me = source(h, { dev: out.n });
        if (me) end.h.neigh = { ...end.h.neigh, [me]: out.mac || '?' };
      }
      note('hop', { dev: out.n, to: end.h.id, todev: end.i.n });
      h = end.h; first = false;
    }
    return ev;
  }

  // Une question et sa réponse. verdict : ok, noroute, timeout, refused, ttl, toobig
  function talk(S, from, dst, o = {}) {
    const p = { proto: o.proto || 'icmp', port: o.port, dst, ttl: o.ttl || 64, size: o.size, tries: o.tries }, go = walk(S, from, p), end = go[go.length - 1], me = host(S, from);
    const q = me.q && (go[0].k === 'loop' && me.q.dev === 'lo') ? me.q : null;
    const res = { from, dst, proto: p.proto, port: p.port, go, back: [], verdict: 'timeout', why: end.k, end, delay: q ? q.delay || 0 : 0 };
    if (end.k === 'noroute' && end.at === from) { res.verdict = 'noroute'; return res; }
    if (end.k === 'toobig') { res.verdict = 'toobig'; res.mtu = end.mtu; return res; }
    if (end.k === 'ttl0') { res.verdict = 'ttl'; res.by = source(host(S, end.at), { dev: go.filter(e => e.k === 'hop').pop().todev }); return res; }
    if (end.k !== 'here') return res;
    const h = host(S, end.at), peer = end.peer && h.peers.find(x => x.id === end.peer);
    if (p.proto !== 'icmp' && !peer) {
      const rule = (h.nft && h.nft.rules || []).find(x => x.port === p.port);
      if (rule) { rule.pk = (rule.pk || 0) + (o.tries || 1); res.why = 'nft'; return res; }
      const door = (h.listen || []).find(x => x.port === p.port && (x.proto || 'tcp') === p.proto);
      if (!door) res.verdict = 'refused'; else { res.verdict = 'ok'; res.door = door; }
    } else if (peer && p.proto !== 'icmp' && !(peer.ports || []).includes(p.port)) { res.why = 'silent'; return res; } else res.verdict = 'ok';
    if (end.local) return res;
    if (peer) { res.peer = peer; res.ttl = 63; return res; }
    // La réponse doit retrouver son chemin toute seule
    res.back = walk(S, end.at, { proto: p.proto, port: undefined, src: end.p.dst, dst: end.p.src });
    const b = res.back[res.back.length - 1];
    if (b.k !== 'here') { res.verdict = 'timeout'; res.why = 'back:' + b.k; res.end = b; } else res.ttl = b.p.ttl;
    return res;
  }

  // --- Lecture de la ligne ---
  function split(cmd) {
    const out = [];
    let cur = '', quote = '', had = false;
    for (let i = 0; i < cmd.length; i++) {
      const c = cmd[i];
      if (quote) { if (c === quote) quote = ''; else cur += c; continue; }
      if (c === '"' || c === '\'') { quote = c; had = true; continue; }
      const two = cmd.slice(i, i + 2), op = two === '&&' || two === '>>' ? two : /[|;&>]/.test(c) && !(c === '&' && /\d/.test(cmd[i + 1]) && cmd[i - 1] === '>') ? c : '';
      if (c === ' ' || op) {
        if (cur || had) out.push({ w: /^2$/.test(cur) && op === '>' ? '2' : cur });
        cur = ''; had = false;
        if (op) { out.push({ op }); i += op.length - 1; }
        continue;
      }
      cur += c;
    }
    if (cur || had) out.push({ w: cur });
    return out;
  }
  // → [{ argv, pipes: [argv...], join, to, add }]
  function parse(cmd) {
    const list = [];
    let cur = null, arg = null;
    const fresh = join => { cur = { argv: [], pipes: [], join, bg: false }; arg = cur.argv; list.push(cur); };
    fresh('');
    const T = split(cmd);
    for (let i = 0; i < T.length; i++) {
      const t = T[i];
      if (!t.op) { arg.push(t.w); continue; }
      if (t.op === '|') { arg = []; cur.pipes.push(arg); } else if (t.op === '>' || t.op === '>>') {
        const err = arg[arg.length - 1] === '2' && T[i - 1].w === '2';
        if (err) arg.pop();
        const f = T[++i];
        if (!f || f.op === '&') { i++; continue; } // 2>&1
        if (/^&\d$/.test(f.w || '')) continue;
        if (!err) { cur.to = f.w; cur.add = t.op === '>>'; }
      } else { if (t.op === '&') cur.bg = true; if (T[i + 1]) fresh(t.op); }
    }
    return list.filter(x => x.argv.length);
  }

  // --- Petites sorties ---
  const pad = (s, n) => String(s).padEnd(n);
  const spaced = s => String(s).trimEnd();
  const flags = i => (i.kind === 'lo' ? '<LOOPBACK,UP,LOWER_UP>' : i.kind === 'dummy' ? '<BROADCAST,NOARP' + (i.up ? ',UP,LOWER_UP>' : '>') : i.kind === 'bridge' || i.up ? '<BROADCAST,MULTICAST,UP,LOWER_UP>' : '<BROADCAST,MULTICAST>');
  const stateOf = i => (!i.up ? 'DOWN' : /^(lo|dummy|gre|bridge)$/.test(i.kind) ? 'UNKNOWN' : 'UP');
  const label = i => i.n + (i.at ? '@' + i.at : '');
  const brief = (i, link) => spaced(`${pad(label(i), 16)} ${pad(stateOf(i), 14)} ${link ? `${i.mac || '00:00:00:00:00:00'} ${flags(i)}` : (i.ip || []).join(' ')}`);
  const routeLine = (r, h) => spaced(r.direct ? `${r.to} dev ${r.dev} proto kernel scope link src ${r.src}` : `${r.to}${r.via ? ' via ' + r.via : ''} dev ${r.dev}`) + (h ? '' : '');
  const SERVICES = { 22: 'ssh', 53: 'domain', 80: 'http', 443: 'https', 3306: 'mysql', 5432: 'postgresql', 8000: 'http-alt', 8080: 'http-proxy', 9000: 'cslistener' };

  // Le calcul d'un sous-réseau, au format d'ipcalc
  function calcOf(a) {
    const ip = bare(a), p = a.includes('/') ? plen(a) : 24, net = netOf(ip, p), last = net + size(p) - 1;
    return { ip, p, net, last, min: net + 1, max: last - 1, hosts: size(p) - 2 };
  }
  function ipcalc(a) {
    const c = calcOf(a), b = n => { const s = bits(n); let r = ''; for (let i = 0; i < 32; i++) { if (i && i % 8 === 0) r += '.'; if (i === c.p) r += ' '; r += s[i]; } return r; };
    const mask = 2 ** 32 - size(c.p), row = (l, v, n) => spaced(pad(l, 11) + pad(v, 21) + b(n)), o = Number(c.ip.split('.')[0]);
    const priv = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'].some(x => inside(c.ip, x));
    return [row('Address:', c.ip, num(c.ip)), row('Netmask:', `${str(mask)} = ${c.p}`, mask), row('Wildcard:', str(size(c.p) - 1), size(c.p) - 1), '=>',
      row('Network:', `${str(c.net)}/${c.p}`, c.net), row('HostMin:', str(c.min), c.min), row('HostMax:', str(c.max), c.max), row('Broadcast:', str(c.last), c.last),
      pad('Hosts/Net:', 11) + pad(c.hosts, 22) + `Class ${o < 128 ? 'A' : o < 192 ? 'B' : o < 224 ? 'C' : 'D'}${priv ? ', Private Internet' : ''}`];
  }
  const ZONES = [['10.0.0.0/8', 'privée'], ['172.16.0.0/12', 'privée'], ['192.168.0.0/16', 'privée'], ['127.0.0.0/8', 'bouclage'], ['169.254.0.0/16', 'lien local'], ['224.0.0.0/4', 'multicast']];
  const zone = ip => (ZONES.find(z => inside(ip, z[0])) || ['', 'publique']);

  // --- Le web de la leçon : que répond le serveur ? ---
  function http(app, r) {
    if (app === 'api') {
      if (r.path === '/ancien') return { code: 301, why: 'Moved Permanently', to: '/nouveau', body: '' };
      if (r.path === '/prive' && r.auth !== 'Bearer secret') return { code: 401, why: 'Unauthorized', body: '{"erreur": "non authentifie"}' };
      if (r.method === 'POST') return { code: 200, why: 'OK', body: `{"methode": "POST", "recu": ${JSON.stringify(r.data || '')}, "type": "${r.type || 'application/x-www-form-urlencoded'}"}` };
      return { code: 200, why: 'OK', slow: r.path === '/lent' ? 3 : 0, body: `{"methode": "GET", "chemin": "${r.path}"}` };
    }
    return r.path === '/' ? { code: 200, why: 'OK', body: app === 'files' ? '<h1>Bonjour</h1>' : '<html>' } : { code: 404, why: 'File not found', body: '' };
  }

  // --- Les commandes. Chacune reçoit (S, id de la machine, arguments, act) et remplit act.out ---
  // act.exact : la sortie doit être celle du vrai outil (contrôlé par test_scenes.js). act.part : une partie seulement
  const opt = (a, n) => { const i = a.indexOf(n); return i < 0 ? undefined : a[i + 1]; };
  const CMD = {
    ip(S, id, a, act) {
      const f = [], w = [];
      let i = 0;
      for (; /^-/.test(a[i] || ''); i++) { if (a[i] === '-n') { id = a[++i]; act.host = id; } else f.push(a[i]); }
      w.push(...a.slice(i));
      const obj = { a: 'address', addr: 'address', l: 'link', r: 'route', n: 'neigh', neigh: 'neigh', neighbour: 'neigh' }[w[0]] || w[0], v = w[1] || 'show', h = host(S, id), dev = opt(w, 'dev');
      act.obj = obj; act.verb = v; act.six = f.includes('-6'); act.four = f.includes('-4');
      const ifOf = n => S.hosts.map(q => ({ q, i: iface(q, n) })).find(x => x.i && (x.q === h || x.q.kind === 'switch')) || {};
      if (obj === 'netns') { if (host(S, w[2])) { act.err = `Cannot create namespace file "/run/netns/${w[2]}": File exists`; return; } S.hosts.push({ id: w[2], name: w[2], kind: 'pc', ifs: [{ n: 'lo', kind: 'lo', ip: ['127.0.0.1/8'], up: 0 }] }); act.did = ['host', w[2]]; return; }
      if (obj === 'tunnel') { h.ifs.push({ n: w[2], kind: 'gre', local: opt(w, 'local'), remote: opt(w, 'remote'), up: 0, ip: [], mtu: 1476 }); act.did = ['if', id, w[2]]; return; }
      if (obj === 'link' && v === 'add') {
        const type = opt(w, 'type'), n = opt(w, 'name') && type !== 'veth' ? opt(w, 'name') : w[2];
        if (type === 'bridge') { S.hosts.push({ id: n, name: n, kind: 'switch', mac: 'aa:bb:cc:00:00:01', ifs: [], up: 0 }); act.did = ['host', n]; return; }
        if (type === 'veth') { S.veth = [...(S.veth || []), [n, w[w.indexOf('name') + 1]]]; act.did = ['veth', n, w[w.indexOf('name') + 1]]; return; }
        if (iface(h, n)) { act.err = 'RTNETLINK answers: File exists'; return; }
        h.ifs.push({ n, kind: type, up: 0, ip: [], ...(type === 'vlan' ? { vid: Number(opt(w, 'id')), at: opt(w.slice(2), 'link') } : {}) });
        act.did = ['if', id, n]; act.vid = opt(w, 'id');
        return;
      }
      if (obj === 'link' && v === 'set') {
        const n = w[2] === 'dev' ? w[3] : w[2], pair = (S.veth || []).find(p => p.includes(n)), br = host(S, n);
        if (w.includes('netns')) { const q = host(S, opt(w, 'netns')); q.ifs.push({ n, kind: 'veth', up: 0, ip: [], to: `?/${pair.find(x => x !== n)}` }); act.did = ['if', q.id, n]; return; }
        if (w.includes('master')) {
          const sw = host(S, opt(w, 'master')), peer = pair.find(x => x !== n), q = S.hosts.find(x => iface(x, peer));
          sw.ifs.push({ n, kind: 'port', up: w.includes('up') ? 1 : 0, to: `${q.id}/${peer}` }); iface(q, peer).to = `${sw.id}/${n}`;
          act.did = ['plug', sw.id, n, q.id]; return;
        }
        if (br && br.kind === 'switch') { br.up = w.includes('up') ? 1 : 0; act.did = ['up', n, '', br.up]; return; }
        const { q, i: x } = ifOf(n);
        if (!x) { act.err = `Cannot find device "${n}"`; return; }
        if (w.includes('mtu')) { x.mtu = Number(opt(w, 'mtu')); act.did = ['mtu', q.id, n, x.mtu]; return; }
        x.up = w.includes('up') ? 1 : 0;
        if (!x.up) h.routes = (h.routes || []).filter(r => r.dev !== n);
        act.did = ['up', q.id, n, x.up];
        return;
      }
      if (obj === 'address' && v === 'add') {
        const x = iface(h, dev);
        if (!x) { act.err = `Cannot find device "${dev}"`; return; }
        if ((x.ip || []).includes(w[2])) { act.err = 'RTNETLINK answers: File exists'; return; }
        x.ip = [...(x.ip || []), w[2]]; act.did = ['addr', id, dev, w[2]];
        return;
      }
      if (obj === 'route' && (v === 'add' || v === 'del')) {
        const to = w[2], via = opt(w, 'via'), all = h.routes || [], was = all.find(r => r.to === to);
        if (v === 'del') { if (!was) { act.err = 'RTNETLINK answers: No such process'; return; } h.routes = all.filter(r => r !== was); act.did = ['route', id, to, 0]; return; }
        if (was) { act.err = 'RTNETLINK answers: File exists'; return; }
        const r = lookup(h, via);
        if (!r || !r.direct) { act.err = 'Error: Nexthop has invalid gateway.'; return; }
        h.routes = [...all, { to, via, dev: r.dev }]; act.did = ['route', id, to, 1];
        return;
      }
      if (obj === 'route' && v === 'get') {
        const ip = w[2], r = mine(h, ip) ? { local: 1 } : lookup(h, ip);
        act.look = { ip, r }; act.exact = !(r && r.local);
        act.out = !r ? [] : r.local ? [`local ${ip} dev lo src ${ip} uid 0`, '    cache <local>'] : [`${ip}${r.via ? ' via ' + r.via : ''} dev ${r.dev} src ${source(h, r)} uid 0`, '    cache'];
        if (!r) act.err = 'RTNETLINK answers: Network is unreachable';
        return;
      }
      if (obj === 'route') { if (act.six) { act.opaque = 1; return; } act.exact = 1; act.out = routes(h).filter(r => !dev || r.dev === dev).map(r => (dev ? routeLine(r).replace(` dev ${dev}`, '') : routeLine(r))); return; }
      if (obj === 'neigh') { act.exact = 1; act.out = Object.entries(h.neigh || {}).filter(([ip]) => v4(ip)).map(([ip, mac]) => `${ip} dev ${(lookup(h, ip) || {}).dev} lladdr ${mac} REACHABLE`); return; }
      const one = dev || (v === 'show' && w[2] && !/^(type|dev|scope)$/.test(w[2]) ? w[2] : ''), br = f.some(x => /^-br/.test(x));
      if (v === 'show' && !br) { act.opaque = 1; act.one = one; return; }
      const pool = w.includes('type') ? S.hosts.filter(q => q.kind === opt(w, 'type').replace('bridge', 'switch')).map(q => ({ n: q.id, kind: 'bridge', up: q.up, mac: q.mac })) : h.ifs;
      const list = pool.filter(x => !one || x.n === one);
      if (one && !list.length) { act.err = `Device "${one}" does not exist.`; return; }
      act.part = 1; act.one = one;
      if (S.topo === 'map' && list[0]) { S.pins = (list[0].ip || []).map(bare); act.did = ['pins']; }
      act.out = list.map(x => brief(act.six ? { ...x, ip: (x.ip || []).filter(q => !v4(q)) } : x, obj === 'link')).filter(x => !act.six || /:/.test(x));
    },
    ping(S, id, a, act) {
      const n = Number(opt(a, '-c') || 1), dst = a.filter((x, i) => !/^-/.test(x) && !/^-[cWsMi]$/.test(a[i - 1] || ''))[0], data = Number(opt(a, '-s') || 56), h = host(S, id);
      const name = (h.names || []).find(x => x[1] === dst), ip = name ? name[0] : dst;
      if (!v4(ip) && ip !== '::1') { act.err = `ping: ${dst}: Name or service not known`; act.nameless = 1; return; }
      const t = act.talk = talk(S, id, ip, { size: opt(a, '-s') ? data + 28 : 0 }), ok = t.verdict === 'ok';
      act.count = n; act.size = data; act.exact = 1;
      if (t.verdict === 'noroute') { act.err = 'ping: connect: Network is unreachable'; return; }
      if (ok) for (let i = 1; i < n; i++) { const m = talk(S, id, ip, {}); act.again = m; }
      const ms = (0.06 + 2 * t.delay).toFixed(3), six = ip === '::1', big = t.verdict === 'toobig';
      act.out = [six ? 'PING ::1(::1) 56 data bytes' : `PING ${ip} (${ip}) ${data}(${data + 28}) bytes of data.`,
        ...(ok ? Array.from({ length: n }, (_, i) => `${data + 8} bytes from ${ip}: icmp_seq=${i + 1} ttl=${t.ttl || 64} time=${ms} ms`) : big ? [`ping: local error: message too long, mtu=${t.mtu}`] : []), '',
        `--- ${ip} ping statistics ---`, `${n} packets transmitted, ${ok ? n : 0} received, ${big ? `+${n} errors, ` : ''}${ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001}ms`, ok ? `rtt min/avg/max/mdev = ${ms}/${ms}/${ms}/0.000 ms` : ''];
      act.code = ok ? 0 : 1;
    },
    traceroute(S, id, a, act) {
      const dst = a[a.length - 1], m = Number(opt(a, '-m') || 30);
      act.talks = []; act.out = [`traceroute to ${dst} (${dst}), ${m} hops max, 60 byte packets`]; act.exact = 1;
      let quiet = 0;
      for (let k = 1; k <= m; k++) {
        const t = talk(S, id, dst, { ttl: k });
        act.talks.push(t);
        const by = t.verdict === 'ttl' ? t.by : t.verdict === 'ok' && !t.peer ? dst : '';
        act.out.push(by ? ` ${k}  ${by}  x.xx ms  x.xx ms  x.xx ms` : ` ${k}  * * *`);
        if (t.verdict === 'ok' && !t.peer) break;
        if (!by && ++quiet > 5) break;
      }
      if (act.talks.length === 1 && act.talks[0].verdict === 'noroute') { act.out = act.out.slice(0, 1); act.err = 'connect: Network is unreachable'; }
    },
    curl(S, id, a, act) {
      const url = a.find(x => /^https?:/.test(x)), m = /^(https?):\/\/([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url), port = Number(m[3] || (m[1] === 'https' ? 443 : 80)), short = a.filter(x => /^-[a-zA-Z]+$/.test(x)).join('');
      const has = c => short.replace(/-/g, '').includes(c), heads = a.map((x, i) => (x === '-H' ? a[i + 1] : '')).filter(Boolean);
      const req = { method: opt(a, '-X') || 'GET', path: m[4] || '/', data: opt(a, '-d'), type: (heads.find(x => /^Content-Type/.test(x)) || '').split(': ')[1], auth: (heads.find(x => /^Authorization/.test(x)) || '').split(': ')[1] };
      act.req = req; act.tls = m[1] === 'https'; act.wait = Number(opt(a, '-m') || opt(a, '-sm') || 0);
      const web = S.hosts.find(q => q.kind === 'web'), peer = web && web.peers.find(q => q.name === m[2]), ip = peer ? peer.ip : m[2];
      act.site = v4(m[2]) ? '' : m[2];
      const t = act.talk = talk(S, id, ip, { proto: 'tcp', port, tries: act.wait > 2 ? act.wait + 1 : act.wait || 1 }), code = opt(a, '-w'), quiet = opt(a, '-o') === '/dev/null';
      act.exact = !act.tls && !has('v') && !(t.door && t.door.app === 'files' && has('i'));
      if (t.verdict !== 'ok') { act.code = t.verdict === 'refused' || t.verdict === 'noroute' ? 7 : 28; act.out = code ? ['000'] : []; return; }
      if (act.tls) { act.opaque = 1; return; }
      let r = act.res = http(t.door.app, req);
      if (r.slow && act.wait && r.slow > act.wait) { act.code = 28; act.late = 1; act.out = code ? ['000'] : []; return; }
      if (has('L') && r.to) { act.first = r; act.next = r.to; r = act.res = http(t.door.app, { ...req, path: r.to }); }
      const top = [`HTTP/1.0 ${r.code} ${r.why}`, 'Server: BaseHTTP/0.6 Python/3.11.2', 'Date: Thu, 10 Dec 2026 10:00:00 GMT', ...(r.to ? ['Location: ' + r.to] : []), ''];
      act.out = [...(has('i') ? top : []), ...(quiet ? [] : r.body ? r.body.split('\n') : []), ...(code ? [String(r.code)] : [])];
    },
    nc(S, id, a, act) {
      const w = a.filter(x => !/^-/.test(x) && !(a[a.indexOf(x) - 1] === '-w')), ip = w[0], port = Number(w[1]), udp = a.some(x => /^-\w*u/.test(x)), z = a.some(x => /^-\w*z/.test(x)), loud = a.some(x => /^-\w*v/.test(x));
      const t = act.talk = talk(S, id, ip, { proto: udp ? 'udp' : 'tcp', port }), h = host(S, id);
      act.udp = udp; act.probe = z; act.exact = 1;
      act.code = t.verdict === 'ok' ? 0 : 1;
      if (z && !udp) {
        if (t.verdict === 'ok' && loud) act.out = [`Connection to ${ip} ${port} port [tcp/*] succeeded!`];
        else if (loud) act.out = [`nc: connect to ${ip} port ${port} (tcp) ${t.verdict === 'refused' ? 'failed: Connection refused' : 'failed: Connection timed out'}`];
        return;
      }
      if (act.text !== undefined && t.verdict === 'ok' && t.door.file) { const f = S.files.find(x => x.p === t.door.file); f.t = (f.t || '') + act.text + '\n'; act.did = ['file', f.p]; if (!udp) h.listen = h.listen.filter(x => x !== t.door); }
    },
    ss(S, id, a, act) {
      const h = host(S, id), k = a.join(''), all = (h.listen || []).filter(x => (k.includes('t') && (x.proto || 'tcp') === 'tcp') || (k.includes('u') && x.proto === 'udp')), both = k.includes('t') && k.includes('u');
      act.exact = 1; act.who = k.includes('p');
      act.out = [(both ? 'Netid ' : '') + 'State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess',
        ...all.map(x => (both ? pad(x.proto || 'tcp', 6) : '') + `LISTEN 0      ${pad(x.name === 'nc' ? 1 : 5, 6)} ${`${x.addr || '0.0.0.0'}:${x.port}`.padStart(17)}      0.0.0.0:*` + (act.who ? `    users:(("${x.name}",pid=1234,fd=3))` : ''))];
    },
    nmap(S, id, a, act) {
      const ip = a[a.length - 1], fast = a.includes('-F'), ports = fast ? [22, 80, 443, 3306, 5432, 8000, 8080] : opt(a, '-p').split(',').map(Number);
      act.scan = ports.map(p => { const t = talk(S, id, ip, { proto: 'tcp', port: p }); return { p, s: t.verdict === 'ok' ? 'open' : t.verdict === 'refused' ? 'closed' : 'filtered', t }; });
      act.fast = fast; act.ver = a.includes('-sV'); act.grepable = a.includes('-oG');
      if (act.ver) { act.opaque = 1; return; }
      const list = fast ? act.scan.filter(x => x.s === 'open') : act.scan;
      act.exact = !act.grepable || 1;
      if (act.grepable) { act.out = [`Host: ${ip} (localhost)\tPorts: ${list.map(x => `${x.p}/${x.s}/tcp//${SERVICES[x.p] || 'unknown'}///`).join(', ')}`]; return; }
      act.out = ['Starting Nmap 7.93 ( https://nmap.org ) at 2026-12-12 10:00 UTC', `Nmap scan report for localhost (${ip})`, 'Host is up (0.00010s latency).', ...(fast ? [`Not shown: ${100 - list.length - 1} closed tcp ports (conn-refused)`] : ['']),
        'PORT     STATE  SERVICE', ...list.map(x => `${pad(x.p + '/tcp', 8)} ${pad(x.s, 6)} ${SERVICES[x.p] || 'unknown'}`), '', 'Nmap done: 1 IP address (1 host up) scanned in 0.05 seconds'];
    },
    dig(S, id, a, act) {
      const at = (a.find(x => /^@/.test(x)) || '').slice(1), x = a.indexOf('-x'), name = x >= 0 ? a[x + 1] : a.find(q => !/^[@+-]/.test(q)), type = x >= 0 ? 'PTR' : a.filter(q => /^(A|AAAA|MX|NS|TXT|CNAME)$/.test(q))[0] || 'A';
      const h = host(S, id), server = at || h.dns, web = S.hosts.find(q => q.kind === 'web'), peer = web.peers.find(q => q.ip === server);
      act.ask = { name, type, server, at: !!at, peer: peer && peer.id };
      act.talk = talk(S, id, server, { proto: 'udp', port: 53 });
      const r = ((S.dns || {})[name] || {})[type] || [];
      act.ans = r; act.exact = 1;
      act.out = a.includes('+short') ? r.slice() : r.map(q => `${name}.\t\t280\tIN\t${type}\t${q}`);
    },
    getent(S, id, a, act) { const h = host(S, id), n = (h.names || []).find(x => x[1] === a[1]), r = n ? n[0] : ((S.dns || {})[a[1]] || {}).A; act.found = n; act.query = a[1]; act.exact = 1; act.out = r ? [`${pad(Array.isArray(r) ? r[0] : r, 15)} ${a[1]}`] : []; act.code = r ? 0 : 2; },
    sysctl(S, id, a, act) {
      const [k, val] = a[a.length - 1].split('='), h = host(S, id);
      act.out = [`${k} = ${val}`]; act.exact = 1;
      if (/ip_forward/.test(k)) { h.fwd = Number(val); act.did = ['fwd', id, h.fwd]; }
      if (/use_tempaddr/.test(k)) { S.temp = Number(val); act.did = ['temp', id]; }
    },
    iptables(S, id, a, act) {
      const h = host(S, id), nat = opt(a, '-t') === 'nat', chain = opt(a, '-A') || opt(a, '-D') || opt(a, '-L'), port = Number(opt(a, '--dport'));
      act.chain = chain; act.exact = a.includes('-L') ? 0 : 1;
      if (nat) { h.nat = a.includes('-A') ? opt(a, '-o') : null; if (!h.nat) h.track = []; act.did = ['nat', id, h.nat ? 1 : 0]; return; }
      if (a.includes('-A')) { h.fw = [...(h.fw || []), { port, proto: opt(a, '-p') || 'tcp', pk: 0 }]; act.did = ['fw', id, port, 1]; return; }
      if (a.includes('-D')) { if (!(h.fw || []).some(x => x.port === port)) { act.err = 'iptables: Bad rule (does a matching rule exist in that chain?).'; return; } h.fw = h.fw.filter(x => x.port !== port); act.did = ['fw', id, port, 0]; return; }
      act.table = 1;
      act.out = ['Chain FORWARD (policy ACCEPT 0 packets, 0 bytes)', 'num   pkts bytes target     prot opt in     out     source               destination',
        ...(h.fw || []).map((x, i) => `${pad(i + 1, 5)} ${String(x.pk || 0).padStart(4)} ${String((x.pk || 0) * 60).padStart(5)} DROP       6    --  *      *       0.0.0.0/0            0.0.0.0/0            tcp dpt:${x.port}`)];
    },
    nft(S, id, a, act) {
      const h = host(S, id), [v, what] = a;
      act.exact = 1; act.verb = v;
      if (v === 'flush') { h.nft = null; act.did = ['nft', id, 'flush']; return; }
      if (v === 'add' && what === 'table') { h.nft = { rules: [], chain: 0 }; act.did = ['nft', id, 'table']; return; }
      if (v === 'add' && what === 'chain') { h.nft.chain = 1; act.did = ['nft', id, 'chain']; return; }
      if (v === 'add') { if (!h.nft) { act.err = 'Error: No such file or directory'; return; } h.nft.rules.push({ port: Number(opt(a, 'dport')), pk: 0 }); act.did = ['nft', id, 'rule']; return; }
      act.part = 1; act.exact = 0;
      act.out = h.nft ? ['table inet filtre {', '\tchain entree {', '\t\ttype filter hook input priority filter; policy accept;', ...h.nft.rules.map(r => `\t\ttcp dport ${r.port} counter packets ${r.pk} bytes ${r.pk * 60} drop`), '\t}', '}'] : [];
    },
    tc(S, id, a, act) {
      const h = host(S, id), v = a[1], dev = opt(a, 'dev');
      act.verb = v; act.exact = 1;
      if (v === 'show') { const q = h.q; act.exact = 0; act.part = 1; act.out = [!q ? 'qdisc noqueue 0: root refcnt 2' : `qdisc netem 8004: root refcnt 2 limit 1000 ${q.loss ? `loss ${q.loss}%` : `delay ${q.delay * 1000}ms`}`]; return; }
      if (v === 'del') { if (!h.q) { act.err = 'Error: Cannot delete qdisc with handle of zero.'; return; } h.q = null; act.did = ['tc', id, 0]; return; }
      const d = opt(a, 'delay'), l = opt(a, 'loss');
      if (v === 'add' && h.q) { act.err = 'Error: Exclusivity flag on, cannot modify.'; return; }
      h.q = { dev, delay: d ? parseFloat(d) / 1000 : 0, loss: l ? parseFloat(l) : 0 }; act.did = ['tc', id, 1];
    },
    bridge(S, id, a, act) {
      const sw = S.hosts.find(q => q.kind === 'switch');
      act.verb = a[0];
      if (a[0] === 'fdb') { act.exact = 1; act.out = (sw.fdb || []).map(p => `xx:xx:xx:xx:xx:xx dev ${p} master ${sw.id} `); return; }
      act.part = 1;
      act.out = sw.ifs.map(i => { const at = { v1: 'if7', v2: 'if9' }[i.n]; return `7: ${i.n}@${at}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 master ${sw.id} state forwarding priority 32 cost 2`; });
    },
    cat(S, id, a, act) {
      const h = host(S, id), f = (S.files || []).find(x => x.p === a[0]);
      act.file = a[0];
      if (!f) { act.err = `cat: ${a[0]}: No such file or directory`; return; }
      act.exact = !f.x;
      if (f.x) { act.opaque = 1; return; }
      act.out = a[0] === '/etc/hosts' ? h.names.map(x => x.join('\t')) : (f.t || '').split('\n').slice(0, -1);
    },
    grep(S, id, a, act) { act.file = a[a.length - 1]; const f = (S.files || []).find(x => x.p === act.file), re = new RegExp(a[a.length - 2]); act.exact = 1; act.out = f && !f.x ? f.t.split('\n').filter(x => x && re.test(x)) : []; act.code = act.out.length ? 0 : 1; },
    ls(S, id, a, act) { const re = new RegExp('^' + (a[0] || '').replace(/[.]/g, '\\.').replace(/\*/g, '.*') + '$'); act.exact = 1; act.out = [(S.files || []).map(f => f.p).filter(p => re.test(p)).sort().join('  ')]; },
    ipcalc(S, id, a, act) { act.exact = 1; act.out = ipcalc(a[0]); S.calc = { a: a[0] }; act.did = ['calc']; },
    sipcalc(S, id, a, act) {
      const c = calcOf(a[0]), s = opt(a, '-s');
      S.calc = { a: a[0], split: s ? Number(s) : undefined }; act.did = ['calc'];
      if (s) { const n = 2 ** (s - c.p), step = size(Number(s)); act.exact = 1; act.out = [`-[ipv4 : ${a[0]}] - 0`, '', '[Split network]', ...Array.from({ length: n }, (_, i) => `Network\t\t\t- ${pad(str(c.net + i * step), 15)} - ${str(c.net + (i + 1) * step - 1)}`), '', '-']; return; }
      act.exact = 1;
      act.out = [`Network address\t\t- ${str(c.net)}`, `Broadcast address\t- ${str(c.last)}`, `Usable range\t\t- ${str(c.min)} - ${str(c.max)}`];
    },
    python3(S, id, a, act) {
      const code = a[1] || '';
      let m = [...code.matchAll(/format\((\d+), '08b'\)/g)].map(x => Number(x[1]));
      act.exact = 1;
      if (m.length) { act.out = [m.map(n => n.toString(2).padStart(8, '0')).join(' ')]; S.calc = m.length === 4 ? { a: m.join('.') + '/24' } : { octet: m[0] }; act.did = ['calc']; return; }
      if ((m = /^print\(int\('([01]+)', 2\)\)$/.exec(code))) { act.out = [String(parseInt(m[1], 2))]; S.calc = { octet: parseInt(m[1], 2) }; act.did = ['calc']; return; }
      if (/is_loopback|is_private/.test(code)) {
        const list = [...code.matchAll(/'(\d+\.\d+\.\d+\.\d+)'/g)].map(x => x[1]), priv = !/is_loopback/.test(code);
        act.out = list.map(x => { const z = zone(x)[1]; return `${x} ${priv ? (z === 'publique' ? 'False' : 'True') : z === 'publique' || z === 'privée' ? '-' : z}`; });
        S.pins = list; act.did = ['pins'];
        return;
      }
      if ((m = /ip_address\('([\da-f:]+)'\)/.exec(code))) {
        const full = expand(m[1]);
        S.six = { a: full, show: 'short' }; act.out = [compress(full), full]; act.did = ['six'];
        return;
      }
      if ((m = /ip_network\('([\da-f:]+)\/(\d+)'\)/.exec(code))) { S.six = { a: expand(m[1]), p: Number(m[2]), show: 'net' }; act.out = [(2n ** BigInt(128 - m[2])).toString()]; act.did = ['six']; return; }
      act.exact = 0; act.opaque = 1;
    },
    tcpdump(S, id, a, act) { act.dev = a[a.indexOf('-ni') + 1] || opt(a, '-i'); act.max = Number(opt(a, '-c')); act.filter = a.slice(-1)[0]; act.sniff = 1; },
    vtysh(S, id, a, act) {
      const list = a.filter((x, i) => a[i - 1] === '-c'), B = S.bgp, set = /neighbor (\S+) weight (\d+)/.exec(list[list.length - 1]);
      act.vty = list; act.exact = 1;
      if (set) { const p = B.paths.find(x => x.via === set[1]); p.weight = Number(set[2]); const was = B.best; B.best = best(B).via; if (was !== B.best) B.ver++; act.did = ['weight', set[1], p.weight]; act.moved = was !== B.best; return; }
      if (/show ip bgp$/.test(list[0])) { act.show = 'table'; act.out = [`BGP table version is ${B.ver}, local router ID is 1.1.1.1, vrf id 0`, '', '   Network          Next Hop            Metric LocPrf Weight Path', ...B.paths.map((p, i) => `${pad(p.via === B.best ? '*>' : '*', 3)}${pad(i ? '' : '203.0.113.0/24', 17)}${pad(p.via, 25)}0        ${String(p.weight).padStart(6)} ${p.as.join(' ')} i`), '', 'Displayed  1 routes and 2 total paths']; return; }
      act.exact = 0; act.opaque = 1; act.show = /summary/.test(list[0]) ? 'summary' : 'why';
    },
    sleep(S, id, a, act) { act.silent = 1; }, wait(S, id, a, act) { act.silent = 1; },
    echo(S, id, a, act) { act.exact = 1; act.out = [a.join(' ')]; }
  };
  ['ssh-keygen', 'ssh', 'openssl'].forEach(n => { CMD[n] = (S, id, a, act) => { act.opaque = 1; act.args = a; if (n === 'ssh') act.talk = talk(S, id, (a.find(x => /@/.test(x)) || '@').split('@')[1], { proto: 'tcp', port: 22 }); const out = opt(a, '-f') || opt(a, '-out'); if (n === 'ssh-keygen' && a.includes('-t')) { S.files.push({ p: out, x: 1 }, { p: out + '.pub', x: 1 }); act.did = ['keys', out]; } if (n === 'openssl' && a[0] === 'req') { S.files.push({ p: opt(a, '-keyout'), x: 1 }, { p: out, x: 1 }); act.did = ['keys', out]; } }; });
  const best = B => [...B.paths].sort((x, y) => y.weight - x.weight || x.as.length - y.as.length)[0];

  // --- IPv6 ---
  function expand(a) {
    const [l, r] = a.split('::'), L = l ? l.split(':') : [], R = r ? r.split(':') : [];
    return [...L, ...Array(a.includes('::') ? 8 - L.length - R.length : 0).fill('0'), ...R].map(x => x.padStart(4, '0')).join(':');
  }
  function compress(full) {
    const g = full.split(':').map(x => x.replace(/^0+(?=.)/, ''));
    let at = -1, len = 1;
    for (let i = 0; i < 8; i++) { let k = 0; while (i + k < 8 && g[i + k] === '0') k++; if (k > len) { at = i; len = k; } }
    return at < 0 ? g.join(':') : g.slice(0, at).join(':') + '::' + g.slice(at + len).join(':');
  }

  // --- Les filtres après un tube ---
  function filter(lines, a) {
    const [n, ...r] = a, k = Number(opt(r, '-n') || 10);
    if (n === 'head') return lines.slice(0, k);
    if (n === 'tail') return lines.slice(-k);
    if (n === 'wc') return [String(lines.length)];
    if (n === 'grep') { const re = new RegExp(r[r.length - 1], 'g'); if (r.includes('-o')) return lines.flatMap(l => l.match(re) || []); return lines.filter(l => new RegExp(r[r.length - 1]).test(l) !== r.includes('-v')); }
    return lines;
  }
  // Une ligne de tcpdump pour chaque passage du paquet sur l'interface écoutée
  function sniffed(d, S, t) {
    const out = [], when = '10:00:00.000000 IP';
    [t.go, t.back].forEach((list, k) => list.filter(e => e.k === 'hop' && (e.at === d.host && e.dev === d.dev || e.to === d.host && e.todev === d.dev)).forEach(({ p }) => {
      const icmp = q => `ICMP echo ${k ? 'reply' : 'request'}, id 34, seq 1, length 64`;
      if (p.proto === 'gre') out.push(`${when} ${p.src} > ${p.dst}: GREv0, length 88: IP ${p.inner.src} > ${p.inner.dst}: ${icmp()}`);
      else if (p.proto === 'icmp') out.push(`${when} ${p.src} > ${p.dst}: ${icmp()}`);
    }));
    return out;
  }

  // --- Joue une ligne ---
  function run(cmd, state) {
    const S = clone(state), acts = [], out = [];
    delete S.was;
    // L'état après chaque commande de la ligne : le film montre les changements un par un
    const snap = act => { act.after = clone(S); acts.push(act); };
    let code = 0, spy = null;
    parse(cmd).forEach(part => {
      if (part.join === '&&' && code || part.join === '||' && !code) { snap({ skipped: true, raw: part.argv.join(' '), argv: part.argv.slice(1), name: part.argv[0], out: [] }); return; }
      let a = part.argv.slice(), id = S.here;
      const act = { raw: part.argv.join(' '), host: id, out: [], code: 0, join: part.join };
      if (a[0] === 'ip' && a[1] === 'netns' && a[2] === 'exec') { id = act.host = a[3]; a = a.slice(4); act.inside = 1; }
      if (a[0] === 'timeout') { act.limit = a[1]; a = a.slice(2); }
      // echo "..." | commande : le texte devient l'entrée de la commande
      if (a[0] === 'echo' && part.pipes.length) { act.text = a.slice(1).join(' '); a = part.pipes.shift(); }
      act.name = a[0]; act.argv = a.slice(1); act.pipes = part.pipes;
      const h = host(S, id), fn = CMD[a[0]];
      a = a.map(x => x.replace(/\$\?/g, code));
      if (!fn) { act.unknown = 1; act.code = 127; act.err = `bash: ${a[0]}: command not found`; } else if (!h && !S.calc && !S.pins && !S.six && !S.bgp && !/^(ip|bridge|sleep|wait|echo)$/.test(a[0])) { act.code = 1; act.err = `Cannot open network namespace "${id}": No such file or directory`; } else fn(S, id, a.slice(1), act);
      if (part.to && act.name === 'echo') {
        if (part.to === '/etc/hosts') { const [ip, n] = act.out[0].split(/\s+/); host(S, id).names.push([ip, n]); act.did = ['names', n]; }
        act.saved = part.to; act.out = [];
      }
      if (act.err) { act.code = act.code || 1; act.out = act.out.concat(act.err); }
      if (part.to === '/dev/null') act.out = [];
      if (act.opaque || act.part) act.exact = 0; else if (act.did || act.err) act.exact = 1;
      act.full = act.out;
      part.pipes.forEach(p => { act.out = filter(act.out, p); });
      if (act.sniff) { spy = act; act.got = []; act.out = []; act.silent = 0; } else if (spy && act.talk) spy.got.push(...sniffed(spy, S, act.talk));
      if (!act.silent) code = act.code;
      snap(act);
      if (!act.sniff) out.push(...act.out);
    });
    if (spy) { // tcpdump rend sa sortie à la fin, une fois les paquets attrapés
      const n = Math.min(spy.max || 9, spy.got.length), tcp = /tcp/.test(spy.filter);
      spy.out = ['tcpdump: verbose output suppressed, use -v[v]... for full protocol decode', `listening on ${spy.dev}, link-type EN10MB (Ethernet), snapshot length 262144 bytes`, ...spy.got.slice(0, n), `${n} packets captured`, `${n} packets received by filter`, '0 packets dropped by kernel'];
      spy.exact = !tcp; spy.opaque = tcp ? 1 : 0;
      out.unshift(...spy.out);
      snap({ name: 'caught', spy, host: spy.host, argv: [], out: [], silent: 1, exact: 1 });
    }
    S.hosts.forEach(h => { ['fw', 'track', 'routes', 'fdb'].forEach(k => { if (h[k] && !h[k].length) delete h[k]; }); ['nat', 'q', 'nft'].forEach(k => { if (!h[k]) delete h[k]; }); });
    const real = acts.filter(x => !x.silent && !x.skipped);
    return { state: S, acts, out, code, exact: real.every(x => x.exact), part: real.every(x => x.exact || x.part), sure: real.every(x => x.exact || x.part) && !real.some(x => x.unknown) };
  }

  return { run, talk, walk, routes, lookup, source, routeLine, host, iface, other, mine, clone, split, num, str, size, netOf, bare, plen, v4, cidr, inside, bits, calcOf, zone, ZONES, expand, compress, stateOf, SERVICES, best, http };
})();
