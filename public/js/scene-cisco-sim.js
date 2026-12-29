// ==========================================================================
// DEVARENA - SCÈNE VIVANTE CISCO : UN PETIT IOS SIMULÉ
// L'interpréteur : les modes, les abréviations non ambiguës, l'aide « ? », les messages d'erreur avec le repère ^, et ce que
// chaque commande change sur l'équipement. Le réseau (VLAN, routes, STP...) est calculé par scene-cisco-net.js.
// Ce qui n'est pas simulé lève `Unsure` : la page garde alors la sortie de la leçon et ne propose pas l'essai.
//
// Une commande se déclare par `def(modes, motifs, action)`. Un motif est une suite de mots-clés et d'arguments typés :
//   IP MASK WILD V6 V6P NUM:min-max WORD LINE IF IFS VLANS. Le même arbre sert à lire, à compléter et à répondre à « ? ».
// run(cmd, état) → { state, out, act, sure }. act : ce que la commande a fait, pour les films.
// Écritures de la scène, hors IOS : `PC1> ping ...` (tapé sur un poste), `R2# show ...` (tapé sur un autre équipement),
// `(geste) débrancher SW1 Gi0/3`, `(geste) rebrancher SW1 Gi0/3`, `(geste) brancher PETIT sur SW1 Fa0/5` et `(geste) PC7 prétend être 192.168.10.1`.
// ==========================================================================

const CiscoSim = (() => {
  const N = CiscoNet, { unsure, copy, lpad, num, isIp, lenOf, netOf, bare, plen, inside, classful, six, six6, long, readIf, ifNames, macOf, isTrunk } = N;
  const NOW = '12:04:31.512', DAY = 'Tue Dec 29 2026';
  const PROMPT = { user: '>', exec: '#', conf: '(config)#', if: '(config-if)#', sub: '(config-subif)#', range: '(config-if-range)#', line: '(config-line)#', vlan: '(config-vlan)#', rip: '(config-router)#', ospf: '(config-router)#', dhcp: '(dhcp-config)#', ext: '(config-ext-nacl)#', std: '(config-std-nacl)#' };
  const prompt = S => S.devs[S.con.d].n + PROMPT[S.con.m];
  const short6 = n => ({ Gi: 'Gig ', Fa: 'Fas ', Se: 'Ser ' }[n.slice(0, 2)] || '') + n.slice(2);

  // ---------- Grammaire ----------
  const node = () => ({ kw: new Map(), args: [], end: null });
  const TREES = {}, HELP = {};
  const TYPE = {
    IP: { ok: t => isIp(t), help: 'A.B.C.D' }, MASK: { ok: t => isIp(t), help: 'A.B.C.D' }, WILD: { ok: t => isIp(t), help: 'A.B.C.D' },
    V6: { ok: t => N.isSix(t), help: 'X:X:X:X::X' }, V6P: { ok: t => /\/\d+$/.test(t) && N.isSix(bare(t)) && plen(t) <= 128, help: 'X:X:X:X::X/<0-128>' },
    WORD: { ok: () => true, help: 'WORD' }, LINE: { ok: () => true, help: 'LINE' }, VLANS: { ok: t => /^\d+([-,]\d+)*$/.test(t), help: 'WORD' }
  };
  const typeOf = t => { const [k, r] = t.split(':'); if (k !== 'NUM') return TYPE[k]; const [a, b] = r.split('-').map(Number); return { ok: x => /^\d+$/.test(x) && Number(x) >= a && Number(x) <= b, help: `<${a}-${b}>` }; };
  function def(modes, pats, fn, o = {}) {
    [].concat(pats).forEach(p => modes.split(' ').forEach(m => {
      let n = TREES[m] = TREES[m] || node();
      p.split(' ').forEach(w => {
        if (/^[A-Z]/.test(w) && /^(IP|MASK|WILD|V6|V6P|NUM|WORD|LINE|IF|IFS|VLANS)(:|$)/.test(w)) { let a = n.args.find(x => x.t === w); if (!a) n.args.push(a = { t: w, node: node() }); n = a.node; }
        else { if (!n.kw.has(w)) n.kw.set(w, node()); n = n.kw.get(w); }
      });
      n.end = { fn, ...o };
    }));
  }
  // Textes de l'aide, comme l'IOS les écrit : « mot » ou « parent mot »
  const help = t => t.trim().split('\n').forEach(l => { const [k, v] = l.split(' = '); HELP[k.trim()] = v; });

  // Les noms d'interface : « gigabitethernet 0/0 », « g0/0 », et les plages
  function readIfs(rest) {
    const m = /^([a-z-]+?)\s*([\d/]+?)(\d+)\s*(?:-\s*(\d+))?$/i.exec(rest.trim());
    if (!m) return null;
    const a = readIf(m[1] + m[2] + m[3]);
    if (!a || !m[2].endsWith('/')) return null;
    const out = [];
    for (let i = Number(m[3]); i <= Number(m[4] || m[3]); i++) out.push(a.slice(0, 2) + m[2] + i);
    return out;
  }
  // Lit une ligne : { fn, args, canon } ou { err, at, word }
  function parse(tree, toks) {
    let n = tree;
    const args = [], canon = [];
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i].w, lw = w.toLowerCase(), rest = () => toks.slice(i);
      const exact = n.kw.get(lw), cand = exact ? [lw] : [...n.kw.keys()].filter(k => k.startsWith(lw));
      if (cand.length === 1) { canon.push(cand[0]); n = n.kw.get(cand[0]); continue; }
      const line = n.args.find(a => a.t === 'LINE' || a.t === 'IFS'), intf = n.args.find(a => a.t === 'IF'), a = n.args.find(x => !/^(LINE|IFS?)$/.test(x.t) && typeOf(x.t).ok(w));
      if (line) {
        const s = rest().map(t => t.w).join(' '), v = line.t === 'IFS' ? readIfs(s) : s;
        if (!v) return { err: 'invalid', at: toks[i].i, i };
        args.push(v); canon.push(String(v)); n = line.node; break;
      }
      if (intf) {
        let v = readIf(w), used = 0;
        if (!v && /^[a-z-]+$/i.test(w)) { if (!toks[i + 1]) { if (Object.values(N.TYPES).some(t => t.toLowerCase().startsWith(lw))) return { err: 'incomplete' }; } else { v = readIf(w + toks[i + 1].w); used = 1; } }
        if (v) { args.push(v); canon.push(v); n = intf.node; i += used; continue; }
      }
      if (a) { args.push(w); canon.push(/^V6/.test(a.t) ? w.toLowerCase() : w); n = a.node; continue; }
      if (cand.length > 1) return { err: 'ambiguous', i, at: toks[i].i };
      // Le repère ^ se place sous la première lettre qui ne correspond plus à aucun mot-clé
      let k = 0;
      n.kw.forEach((_, x) => { let j = 0; while (j < lw.length && x[j] === lw[j]) j++; k = Math.max(k, j); });
      return { err: 'invalid', i, at: toks[i].i + Math.min(k, w.length - 1) };
    }
    if (!n.end) return { err: 'incomplete', node: n };
    return { end: n.end, args, canon: canon.join(' '), node: n };
  }
  const cut = s => { const out = [], re = /\S+/g; let m; while ((m = re.exec(s))) out.push({ w: m[0], i: m.index }); return out; };

  // ---------- Contexte d'exécution ----------
  function ctxOf(S) {
    const c = { S, d: S.con.d, D: S.devs[S.con.d], out: [], act: {} };
    c.say = (...l) => c.out.push(...l);
    c.go = (m, x) => { S.con.m = m; S.con.x = x || {}; };
    c.ifs = () => S.con.x.ifs || [S.con.x.if];
    c.each = f => c.ifs().forEach(n => f(c.D.ifs[n], n));
    c.set = o => Object.assign(c.act, o);
    return c;
  }
  const isRouter = D => D.k === 'router';

  // ----- Se déplacer -----
  const X = 'user exec', SUBS = 'if sub range line vlan rip ospf dhcp ext std', ALL = 'conf ' + SUBS;
  def(X, 'enable', c => { c.set({ k: 'mode', from: c.S.con.m }); if (c.S.con.m === 'user') { if (c.D.sec || c.D.pw) c.say('Password: '); c.go('exec'); c.act.asked = !!(c.D.sec || c.D.pw); } });
  def(X, 'disable', c => { c.set({ k: 'mode', from: c.S.con.m }); c.go('user'); });
  def(X, ['exit', 'logout'], c => { c.set({ k: 'mode', from: c.S.con.m, bye: true }); c.go('user'); });
  def(X, 'ssh LINE', () => unsure('client SSH'));
  def('exec', 'configure terminal', c => { c.set({ k: 'mode', from: 'exec' }); c.say('Enter configuration commands, one per line.  End with CNTL/Z.'); c.go('conf'); });
  def(ALL, 'end', c => { c.set({ k: 'mode', from: c.S.con.m }); c.go('exec'); });
  def('conf', 'exit', c => { c.set({ k: 'mode', from: 'conf' }); c.go('exec'); });
  def(SUBS, 'exit', c => { c.set({ k: 'mode', from: c.S.con.m }); c.go('conf'); });

  // ----- Configuration globale -----
  const flag = (key, val) => c => { c.set({ k: 'opt', key }); if (val === undefined) delete c.D[key]; else c.D[key] = val; };
  def('conf', 'hostname WORD', (c, n) => { c.set({ k: 'name', was: c.D.n }); c.D.n = n; });
  def('conf', 'no hostname', c => { c.set({ k: 'name', was: c.D.n }); c.D.n = isRouter(c.D) ? 'Router' : 'Switch'; });
  def('conf', 'enable secret WORD', (c, w) => { c.set({ k: 'secret', w }); c.D.sec = true; });
  def('conf', 'enable password WORD', (c, w) => { c.set({ k: 'clear', w }); c.D.pw = w; });
  def('conf', 'no enable secret', c => { c.set({ k: 'opt', key: 'sec', no: 1 }); delete c.D.sec; });
  def('conf', 'no enable password', c => { c.set({ k: 'opt', key: 'pw', no: 1 }); delete c.D.pw; });
  def('conf', 'banner motd LINE', (c, l) => { const q = l[0], e = l.indexOf(q, 1); if (e < 2) unsure('bannière sur plusieurs lignes'); c.D.ban = l.slice(1, e); c.set({ k: 'banner' }); });
  def('conf', 'no banner motd', flag('ban'));
  def('conf', 'service timestamps log datetime msec', flag('ts', 'datetime msec'));
  def('conf', 'no service timestamps log', flag('ts'));
  def('conf', 'username WORD secret WORD', (c, u, w) => { c.D.users = [...new Set([...(c.D.users || []), u])]; c.set({ k: 'user', u, w }); });
  def('conf', 'no username WORD', (c, u) => { c.D.users = (c.D.users || []).filter(x => x !== u); c.set({ k: 'user', u, no: 1 }); });
  def('conf', ['ip domain-name WORD', 'ip domain name WORD'], (c, w) => { c.D.dom = w; c.set({ k: 'domain', w }); });
  const keys = (c, bits = '2048') => {
    c.set({ k: 'rsa', bits });
    if (/^(Router|Switch)$/.test(c.D.n)) { c.act.bad = 'name'; c.say(`% Please define a hostname other than ${c.D.n}.`); return; }
    if (!c.D.dom) { c.act.bad = 'dom'; c.say('% Please define a domain-name first.'); return; }
    if (c.D.rsa) unsure('clés déjà présentes');
    c.D.rsa = Number(bits); if (!c.D.ssh) c.D.sshOn = 1;
    c.say(`The name for the keys will be: ${c.D.n}.${c.D.dom}`, '', `% The key modulus size is ${bits} bits`, `% Generating ${bits} bit RSA keys, keys will be non-exportable...`, '[OK] (elapsed time was 2 seconds)', `%SSH-5-ENABLED: SSH ${bits < 768 ? '1.5' : '1.99'} has been enabled`);
  };
  def('conf', 'crypto key generate rsa modulus NUM:360-4096', keys);
  def('conf', 'ip ssh version NUM:1-2', (c, v) => { c.set({ k: 'sshv', v }); if (!c.D.rsa || v === '2' && c.D.rsa < 768) { c.act.bad = 1; c.say('Please create RSA keys (of at least 768 bits size) to enable SSH v2.'); } c.D.ssh = Number(v); });
  def('conf', ['line console NUM:0-0', 'line vty NUM:0-15 NUM:0-15', 'line vty NUM:0-15'], (c, a, b) => { const vty = /vty/.test(c.canon); c.set({ k: 'line', vty, a, b }); c.go('line', { line: vty ? 'vty' : 'con' }); });
  const theLine = c => { c.D.lines = c.D.lines || {}; return c.D.lines[c.S.con.x.line] = c.D.lines[c.S.con.x.line] || {}; };
  def('line', 'password WORD', (c, w) => { theLine(c).pw = w; c.set({ k: 'lpw', w, on: c.S.con.x.line }); });
  def('line', 'no password', c => { delete theLine(c).pw; c.set({ k: 'lpw', no: 1, on: c.S.con.x.line }); });
  def('line', 'login', c => { const l = theLine(c); l.login = 'login'; c.set({ k: 'login', on: c.S.con.x.line, bare: !l.pw }); if (!l.pw) c.say(...(c.S.con.x.line === 'con' ? ["% Login disabled on line 0, until 'password' is set"] : [2, 3, 4, 5, 6].map(i => `% Login disabled on line ${i}, until 'password' is set`))); });
  def('line', 'login local', c => { theLine(c).login = 'local'; c.set({ k: 'login', on: c.S.con.x.line, local: 1, none: !(c.D.users || []).length }); });
  def('line', 'no login', c => { delete theLine(c).login; c.set({ k: 'login', on: c.S.con.x.line, no: 1 }); });
  ['ssh', 'telnet', 'all', 'none'].forEach(t => def('line', 'transport input ' + t, c => { theLine(c).tr = t; c.set({ k: 'transport', t }); }));

  // ----- Interfaces -----
  const blank = (D, n) => (/^(Fa|Gi)/.test(n) && D.k === 'switch' ? { sw: {} } : {});
  const exists = (c, n) => !!c.D.ifs[n];
  const noIf = c => { c.act.bad = 1; const at = c.toks.findIndex(t => /\d/.test(t.w)); c.bad = { at: c.toks[at < 0 ? c.toks.length - 1 : at].i }; };
  def('conf', 'interface IF', (c, n) => {
    c.set({ k: 'iface', n });
    if (!exists(c, n)) {
      if (/^(Vl|Po|Tu|Lo)/.test(n) || n.includes('.') && exists(c, n.split('.')[0]) && isRouter(c.D)) { c.D.ifs[n] = /^Po/.test(n) && c.D.k === 'switch' ? { sw: {} } : {}; c.act.made = true; if (/^Vl/.test(n) && isRouter(c.D)) unsure('SVI sur un routeur'); }
      else return noIf(c);
    }
    c.go(n.includes('.') ? 'sub' : 'if', { if: n });
  });
  def('conf', 'interface range IFS', (c, l) => { c.set({ k: 'iface', l }); if (!l.every(n => exists(c, n))) return noIf(c); c.go('range', { ifs: l }); });
  def('conf', 'no interface IF', (c, n) => { c.set({ k: 'noif', n }); if (!exists(c, n)) return noIf(c); if (!/^(Vl|Po|Tu|Lo)|\./.test(n)) { c.act.bad = 1; c.say('% Removal of physical interfaces is not permitted'); return; } delete c.D.ifs[n]; N.ifNames(c.D).forEach(p => { if (c.D.ifs[p].ch && 'Po' + c.D.ifs[p].ch.n === n) { delete c.D.ifs[p].ch; c.D.ifs[p].off = 1; } }); });
  const I = 'if sub', IR = 'if sub range';
  const ifSet = (key, val, k) => c => { c.set({ k: k || 'ifopt', key, no: val === undefined }); c.each(i => { if (val === undefined) delete i[key]; else i[key] = val; }); };
  def(IR, 'shutdown', c => { c.set({ k: 'shut', l: c.ifs() }); c.each(i => { i.off = 1; delete i.err; }); });
  def(IR, 'no shutdown', c => { c.set({ k: 'noshut', l: c.ifs(), err: c.ifs().some(n => c.D.ifs[n].err) }); c.each(i => { delete i.off; }); });
  def(IR, 'description LINE', (c, l) => { c.set({ k: 'desc', l }); c.each(i => { i.desc = l; }); });
  def(IR, 'no description', ifSet('desc'));
  def(I, 'ip address IP MASK', (c, ip, m) => {
    const n = c.S.con.x.if, i = c.D.ifs[n], p = lenOf(m);
    c.set({ k: 'ip', n, ip, p, was: i.ip });
    if (p < 0) { c.act.bad = 'mask'; c.say(`Bad mask 0x${m.split('.').map(b => Number(b).toString(16).toUpperCase().padStart(2, '0')).join('')} for address ${ip}`); return; }
    if (i.sw && !/^Vl/.test(n)) { c.act.bad = 'l2'; c.bad = { at: 3 }; return; }
    if (n.includes('.') && !i.vid) { c.act.bad = 'vid'; c.say('% Configuring IP routing on a LAN subinterface is only allowed if that', 'subinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,', 'or ISL vLAN.'); return; }
    if (p < 31 && (ip === netOf(ip, p) || num(ip) === num(netOf(ip, p)) + 2 ** (32 - p) - 1)) { c.act.bad = 'net'; c.say(`Bad mask /${p} for address ${ip}`); return; }
    const o = ifNames(c.D).find(x => x !== n && c.D.ifs[x].ip && !c.D.ifs[x].off && (inside(ip, bare(c.D.ifs[x].ip), plen(c.D.ifs[x].ip)) || inside(bare(c.D.ifs[x].ip), ip, p)));
    if (o) { c.act.bad = 'overlap'; c.act.o = o; c.say(`% ${netOf(ip, p)} overlaps with ${long(o)}`); return; }
    i.ip = ip + '/' + p; delete i.nv;
  });
  def(I, 'no ip address', c => { const i = c.D.ifs[c.S.con.x.if]; c.set({ k: 'noip', n: c.S.con.x.if, was: i.ip }); delete i.ip; });
  def('sub', 'encapsulation dot1q NUM:1-4094', (c, v) => { const n = c.S.con.x.if, o = ifNames(c.D).find(x => x !== n && x.split('.')[0] === n.split('.')[0] && c.D.ifs[x].vid === Number(v)); c.set({ k: 'dot1q', n, v: Number(v) }); if (o) { c.act.bad = 1; c.say(`%Configuration of multiple subinterfaces of the same main`, `interface with the same VID (${v}) is not permitted.`, `This VID is already configured on ${long(o)}.`); return; } c.D.ifs[n].vid = Number(v); });
  def(I, 'ip nat inside', ifSet('side', 'in', 'natside')); def(I, 'ip nat outside', ifSet('side', 'out', 'natside'));
  def(I, ['no ip nat inside', 'no ip nat outside'], ifSet('side', undefined, 'natside'));
  ['in', 'out'].forEach(w => { def(I, `ip access-group WORD ${w}`, (c, a) => { c.set({ k: 'group', n: c.S.con.x.if, a, w, none: !(c.D.acl || {})[a] }); c.D.ifs[c.S.con.x.if][w] = a; }); def(I, [`no ip access-group WORD ${w}`], c => { c.set({ k: 'group', n: c.S.con.x.if, w, no: 1 }); delete c.D.ifs[c.S.con.x.if][w]; }); });
  def(I, 'ip helper-address IP', (c, ip) => { c.set({ k: 'helper', n: c.S.con.x.if, ip }); c.D.ifs[c.S.con.x.if].help = ip; });
  def(I, 'no ip helper-address', ifSet('help', undefined));
  def(I, 'ip mtu NUM:68-1500', (c, v) => { c.set({ k: 'mtu', v }); c.D.ifs[c.S.con.x.if].mtu = Number(v); }); def(I, 'no ip mtu', ifSet('mtu'));
  def(I, 'ip tcp adjust-mss NUM:500-1460', (c, v) => { c.set({ k: 'mss', v }); c.D.ifs[c.S.con.x.if].mss = Number(v); }); def(I, 'no ip tcp adjust-mss', ifSet('mss'));
  def(I, 'ip ospf cost NUM:1-65535', (c, v) => { c.set({ k: 'cost', v, n: c.S.con.x.if }); c.D.ifs[c.S.con.x.if].cost = Number(v); }); def(I, 'no ip ospf cost', ifSet('cost'));
  def(I, 'ipv6 address V6P', (c, a) => { const n = c.S.con.x.if, i = c.D.ifs[n]; c.set({ k: 'ip6', n, a: six6(six(bare(a))) + '/' + plen(a) }); i.v6 = [...new Set([...(i.v6 || []), a.toLowerCase()])]; });
  def(I, 'no ipv6 address V6P', (c, a) => { const i = c.D.ifs[c.S.con.x.if]; c.set({ k: 'ip6', no: 1, n: c.S.con.x.if }); i.v6 = (i.v6 || []).filter(x => x !== a.toLowerCase()); });
  def(I, 'cdp enable', ifSet('nocdp')); def(I, 'no cdp enable', ifSet('nocdp', 1));
  // HSRP
  const hs = (c, g) => { const i = c.D.ifs[c.S.con.x.if]; i.hs = i.hs || {}; return i.hs[g] = i.hs[g] || {}; };
  def(I, 'standby NUM:0-255 ip IP', (c, g, ip) => { const i = c.D.ifs[c.S.con.x.if]; c.set({ k: 'hsrp', what: 'ip', g, ip, n: c.S.con.x.if }); if (!i.ip || !inside(ip, bare(i.ip), plen(i.ip))) { c.act.bad = 1; c.say('% Warning: address is not within a subnet on this interface'); } hs(c, g).ip = ip; });
  def(I, 'standby NUM:0-255 priority NUM:0-255', (c, g, p) => { c.set({ k: 'hsrp', what: 'priority', g, p: Number(p) }); hs(c, g).pr = Number(p); });
  def(I, 'standby NUM:0-255 preempt', (c, g) => { c.set({ k: 'hsrp', what: 'preempt', g }); hs(c, g).pre = 1; });
  def(I, 'no standby NUM:0-255 preempt', (c, g) => { c.set({ k: 'hsrp', what: 'preempt', g, no: 1 }); delete hs(c, g).pre; });
  def(I, 'no standby NUM:0-255 priority', (c, g) => { c.set({ k: 'hsrp', what: 'priority', g, no: 1, p: 100 }); delete hs(c, g).pr; });

  // ----- Commutation -----
  const vlOf = c => c.D.vl = c.D.vl || {};
  const vlans = s => s.split(',').flatMap(p => { const [a, b] = p.split('-').map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); });
  const swOnly = c => { if (c.D.k !== 'switch') unsure('commande de commutateur'); };
  const vtpNo = c => c.D.vtp && c.D.vtp.m === 'Client';
  const bump = c => { if (c.D.vtp && c.D.vtp.m !== 'Transparent' && c.D.vtp.m !== 'Off') c.D.vtp.rev++; };
  def('conf vlan', 'vlan VLANS', (c, s) => {
    swOnly(c); const l = vlans(s); c.set({ k: 'vlan', l, made: l.filter(v => !N.hasVlan(c.D, v)) });
    if (l.some(v => v < 1 || v > 4094)) { c.act.bad = 1; c.say('Command rejected: Bad VLAN list'); return; }
    if (vtpNo(c)) { c.act.bad = 'client'; c.say('VTP VLAN configuration not allowed when device is in CLIENT mode.'); return; }
    l.forEach(v => { if (v !== 1 && !(v in vlOf(c))) { vlOf(c)[v] = ''; bump(c); } }); c.go('vlan', { v: l });
  });
  def('conf vlan', 'no vlan VLANS', (c, s) => { swOnly(c); const l = vlans(s); c.set({ k: 'novlan', l }); if (l.includes(1)) { c.act.bad = 1; c.say('%Default VLAN 1 may not be deleted.'); return; } if (vtpNo(c)) { c.act.bad = 'client'; c.say('VTP VLAN configuration not allowed when device is in CLIENT mode.'); return; } l.forEach(v => { if (v in vlOf(c)) bump(c); delete vlOf(c)[v]; }); if (c.S.con.m === 'vlan') c.go('conf'); });
  def('vlan', 'name WORD', (c, n) => { const v = c.S.con.x.v[0]; c.set({ k: 'vname', v, n }); const o = Object.keys(vlOf(c)).find(x => vlOf(c)[x] === n && Number(x) !== v); if (o) { c.act.bad = 1; c.say(`%VLAN #${v} and #${o} have an identical name: ${n}`); return; } vlOf(c)[v] = n; bump(c); });
  const R2 = 'if range';
  ['access', 'trunk'].forEach(m => def(R2, 'switchport mode ' + m, c => { swOnly(c); c.set({ k: 'swmode', m, l: c.ifs() }); c.each(i => { i.sw = { ...(i.sw || {}), m }; }); }));
  def(R2, 'switchport access vlan NUM:1-4094', (c, v) => { swOnly(c); v = Number(v); c.set({ k: 'access', v, l: c.ifs(), made: !N.hasVlan(c.D, v) }); if (!N.hasVlan(c.D, v)) { if (vtpNo(c)) { c.say(`% Access VLAN does not exist. Creating vlan ${v}`, 'VTP VLAN configuration not allowed when device is in CLIENT mode.'); } else { c.say(`% Access VLAN does not exist. Creating vlan ${v}`); vlOf(c)[v] = ''; bump(c); } } c.each(i => { i.sw = { ...(i.sw || {}), v }; }); });
  def(R2, 'no switchport access vlan', c => { swOnly(c); c.set({ k: 'access', v: 1, l: c.ifs(), no: 1 }); c.each(i => { if (i.sw) delete i.sw.v; }); });
  const allow = f => (c, s) => { swOnly(c); const l = s ? vlans(s) : []; c.set({ k: 'allow', l: c.ifs(), v: l }); c.each(i => { const w = i.sw = i.sw || {}, r = f(w.allow, l); if (r) w.allow = r; else delete w.allow; }); };
  def(R2, 'switchport trunk allowed vlan VLANS', allow((a, l) => l));
  def(R2, 'switchport trunk allowed vlan add VLANS', allow((a, l) => a && [...new Set([...a, ...l])].sort((x, y) => x - y)));
  def(R2, 'switchport trunk allowed vlan remove VLANS', allow((a, l) => (a || Array.from({ length: 4094 }, (_, i) => i + 1)).filter(v => !l.includes(v))));
  def(R2, ['switchport trunk allowed vlan all', 'no switchport trunk allowed vlan'], allow(() => null));
  def(R2, 'switchport trunk native vlan NUM:1-4094', (c, v) => { swOnly(c); c.set({ k: 'native', v: Number(v), l: c.ifs() }); c.each(i => { i.sw = { ...(i.sw || {}), nat: Number(v) }; }); });
  def(R2, 'no switchport trunk native vlan', c => { swOnly(c); c.set({ k: 'native', v: 1, l: c.ifs() }); c.each(i => { if (i.sw) delete i.sw.nat; }); });
  ['active', 'passive', 'on', 'desirable', 'auto'].forEach(m => def(R2, `channel-group NUM:1-48 mode ${m}`, (c, g) => {
    swOnly(c); const po = 'Po' + g; c.set({ k: 'channel', po, m, l: c.ifs(), made: !c.D.ifs[po] });
    if (!c.D.ifs[po]) { c.say(`Creating a port-channel interface Port-channel ${g}`); c.D.ifs[po] = { sw: copy(c.D.ifs[c.ifs()[0]].sw || {}) }; }
    c.each(i => { i.ch = { n: Number(g), m }; });
  }));
  def(R2, 'no channel-group', c => { swOnly(c); c.set({ k: 'channel', no: 1, l: c.ifs() }); c.each(i => { delete i.ch; }); });
  const sec = i => i.sec = i.sec || {};
  def(R2, 'switchport port-security', c => { swOnly(c); c.set({ k: 'psec', l: c.ifs() }); const n = c.ifs().find(x => (c.D.ifs[x].sw || {}).m !== 'access'); if (n) { c.act.bad = 1; c.say(`Command rejected: ${long(n)} is a dynamic port.`); return; } c.each(i => { sec(i).on = 1; }); });
  def(R2, 'no switchport port-security', c => { swOnly(c); c.set({ k: 'psec', l: c.ifs(), no: 1 }); c.each(i => { delete sec(i).on; }); });
  def(R2, 'switchport port-security maximum NUM:1-3072', (c, n) => { swOnly(c); c.set({ k: 'pmax', v: Number(n), l: c.ifs() }); c.each(i => { sec(i).max = Number(n); }); });
  def(R2, 'switchport port-security mac-address sticky', c => { swOnly(c); c.set({ k: 'sticky', l: c.ifs() }); c.each(i => { sec(i).sticky = 1; }); });
  ['shutdown', 'restrict', 'protect'].forEach(v => def(R2, 'switchport port-security violation ' + v, c => { swOnly(c); c.set({ k: 'viol', v, l: c.ifs() }); c.each(i => { sec(i).viol = v; }); }));
  def(R2, 'spanning-tree portfast', c => {
    swOnly(c); const n = c.ifs()[0]; c.set({ k: 'portfast', l: c.ifs(), trunk: isTrunk(c.S, c.d, n) });
    c.say('%Warning: portfast should only be enabled on ports connected to a single', ' host. Connecting hubs, concentrators, switches, bridges, etc... to this', ' interface  when portfast is enabled, can cause temporary bridging loops.', ' Use with CAUTION', '');
    c.ifs().forEach(x => c.say(...((c.D.ifs[x].sw || {}).m === 'access' ? [`%Portfast has been configured on ${long(x)}`] : [`%Portfast has been configured on ${long(x)} but will only`, ' have effect when the interface is in a non-trunking mode.'])));
    c.each(i => { i.pf = 1; });
  });
  def(R2, 'no spanning-tree portfast', ifSet('pf'));
  def(R2, 'spanning-tree bpduguard enable', c => { swOnly(c); c.set({ k: 'bpdu', l: c.ifs() }); c.each(i => { i.bg = 1; }); });
  def(R2, ['spanning-tree bpduguard disable', 'no spanning-tree bpduguard'], c => { c.set({ k: 'bpdu', l: c.ifs(), no: 1 }); c.each(i => { delete i.bg; }); });
  def(R2, 'ip dhcp snooping trust', c => { swOnly(c); c.set({ k: 'trust', l: c.ifs() }); c.each(i => { i.tr = 1; }); });
  def(R2, 'no ip dhcp snooping trust', c => { c.set({ k: 'trust', l: c.ifs(), no: 1 }); c.each(i => { delete i.tr; }); });
  def(R2, 'ip arp inspection trust', c => { swOnly(c); c.set({ k: 'atrust', l: c.ifs() }); c.each(i => { i.at = 1; }); });
  def(R2, 'no ip arp inspection trust', c => { c.set({ k: 'atrust', l: c.ifs(), no: 1 }); c.each(i => { delete i.at; }); });
  const stpOf = c => { swOnly(c); return c.D.stp = c.D.stp || {}; };
  def('conf', ['spanning-tree vlan VLANS priority NUM:0-61440'], (c, v, p) => { c.set({ k: 'stpprio', v: Number(v), p: Number(p) }); if (p % 4096) { c.act.bad = 1; c.say('% Bridge Priority must be in increments of 4096.', '% Allowed values are:', '  0     4096  8192  12288 16384 20480 24576 28672', '  32768 36864 40960 45056 49152 53248 57344 61440'); return; } const s = stpOf(c); s.pr = { ...(s.pr || {}), [v]: Number(p) }; });
  ['primary', 'secondary'].forEach(w => def('conf', `spanning-tree vlan VLANS root ${w}`, (c, v) => {
    const s = stpOf(c), t = N.stp(c.S, Number(v)), best = N.prioOf(c.S.devs[t.root], Number(v));
    const p = w === 'secondary' ? 28672 : t.root === c.d && best < 32768 ? best : best > 24576 ? 24576 : best === 24576 ? 20480 : Math.max(0, best - 4096);
    c.set({ k: 'stpprio', v: Number(v), p, macro: w }); s.pr = { ...(s.pr || {}), [v]: p };
  }));
  def('conf', 'no spanning-tree vlan VLANS priority', (c, v) => { const s = stpOf(c); c.set({ k: 'stpprio', v: Number(v), p: 32768, no: 1 }); if (s.pr) delete s.pr[v]; });
  ['pvst', 'rapid-pvst'].forEach(m => def('conf', 'spanning-tree mode ' + m, c => { c.set({ k: 'stpmode', m, was: stpOf(c).m || 'pvst' }); stpOf(c).m = m; }));
  def('conf', 'spanning-tree portfast default', c => { c.set({ k: 'opt', key: 'pfd' }); stpOf(c).pfd = 1; });
  def('conf', 'spanning-tree portfast bpduguard default', c => { c.set({ k: 'opt', key: 'bgd' }); stpOf(c).bgd = 1; });
  const snoop = c => { swOnly(c); return c.D.snoop = c.D.snoop || {}; };
  def('conf', 'ip dhcp snooping', c => { c.set({ k: 'snoop' }); snoop(c).on = 1; }); def('conf', 'no ip dhcp snooping', c => { c.set({ k: 'snoop', no: 1 }); delete snoop(c).on; });
  def('conf', 'ip dhcp snooping vlan VLANS', (c, v) => { const s = snoop(c); c.set({ k: 'snoopv', v: vlans(v) }); s.v = [...new Set([...(s.v || []), ...vlans(v)])]; });
  def('conf', 'ip arp inspection vlan VLANS', (c, v) => { swOnly(c); c.set({ k: 'dai', v: vlans(v) }); c.D.dai = vlans(v); }); def('conf', 'no ip arp inspection vlan VLANS', c => { c.set({ k: 'dai', no: 1 }); delete c.D.dai; });
  def('conf', 'ip default-gateway IP', (c, ip) => { c.set({ k: 'gw', ip }); c.D.gw = ip; }); def('conf', ['no ip default-gateway', 'no ip default-gateway IP'], c => { c.set({ k: 'gw', no: 1 }); delete c.D.gw; });
  ['server', 'client', 'transparent', 'off'].forEach(m => def('conf', 'vtp mode ' + m, c => { swOnly(c); const M = m[0].toUpperCase() + m.slice(1), v = c.D.vtp = c.D.vtp || { m: 'Server', rev: 0, dom: '' }; c.set({ k: 'vtp', m: M, was: v.m, rev: v.rev }); if (v.m === M) { c.say(`Device mode already VTP ${M.toUpperCase()} for VLANS.`); return; } if (M === 'Transparent' || M === 'Off') v.rev = 0; v.m = M; c.say(`Setting device to VTP ${M} mode for VLANS.`); }));
  def('conf', 'vtp domain WORD', (c, w) => { swOnly(c); const v = c.D.vtp = c.D.vtp || { m: 'Server', rev: 0, dom: '' }; c.set({ k: 'vtpdom', w, was: v.dom, rev: v.rev }); if (v.dom === w) { c.say(`Domain name already set to ${w}.`); return; } c.say(`Changing VTP domain name from ${v.dom || 'NULL'} to ${w}`); v.dom = w; v.rev = 0; });

  // ----- Routage -----
  const rOnly = c => { if (!isRouter(c.D)) unsure('commande de routeur'); };
  const addRoute = (c, net, m, via, dev, ad) => {
    rOnly(c); const p = lenOf(m); c.set({ k: 'route', net, p, via, dev, ad: Number(ad || 1) });
    if (p < 0 || netOf(net, p) !== net) { c.act.bad = 'mask'; c.say('%Inconsistent address and mask'); return; }
    if (via && Object.values(c.D.ifs).some(i => i.ip && bare(i.ip) === via)) { c.act.bad = 'self'; c.say('%Invalid next hop address (it\'s this router)'); return; }
    if (dev && !exists(c, dev)) return noIf(c);
    c.D.rt = (c.D.rt || []).filter(r => !(r.net === net && r.p === p && r.via === via && r.dev === dev)); c.D.rt.push({ net, p, ...(via ? { via } : {}), ...(dev ? { dev } : {}), ...(Number(ad || 1) !== 1 ? { ad: Number(ad) } : {}) });
    c.act.used = N.rib(c.S, c.d).some(r => r.net === net && r.p === p && r.via === via && /^S/.test(r.c));
  };
  def('conf', ['ip route IP MASK IP', 'ip route IP MASK IP NUM:1-255'], (c, a, m, v, ad) => addRoute(c, a, m, v, null, ad));
  def('conf', ['ip route IP MASK IF', 'ip route IP MASK IF NUM:1-255'], (c, a, m, v, ad) => { addRoute(c, a, m, null, v, ad); if (!c.act.bad && !c.bad && !/^(Se|Tu)/.test(v)) c.say('%Default route without gateway, if not a point-to-point interface, may impact performance'); });
  const dropRoute = (c, net, m, v) => { rOnly(c); const p = lenOf(m), hit = r => r.net === net && r.p === p && (!v || r.via === v || r.dev === v); c.set({ k: 'noroute', net, p, v }); if (!(c.D.rt || []).some(hit)) { c.act.bad = 1; c.say('%No matching route to delete'); return; } c.D.rt = c.D.rt.filter(r => !hit(r)); };
  def('conf', ['no ip route IP MASK', 'no ip route IP MASK IP', 'no ip route IP MASK IF'], dropRoute);
  def('conf', 'router rip', c => { rOnly(c); c.set({ k: 'rip', made: !c.D.rip }); c.D.rip = c.D.rip || { nets: [] }; c.go('rip'); }); def('conf', 'no router rip', c => { c.set({ k: 'norip' }); delete c.D.rip; });
  def('rip', 'version NUM:1-2', (c, v) => { c.set({ k: 'ripv', v: Number(v) }); c.D.rip.v = Number(v); });
  def('rip', 'network IP', (c, ip) => { const n = netOf(ip, classful(ip)); c.set({ k: 'ripnet', n, typed: ip, hit: N.l3(c.S, c.d).filter(i => inside(i.ip, n, classful(n))).map(i => i.n) }); c.D.rip.nets = [...new Set([...c.D.rip.nets, n])]; });
  def('rip', 'no network IP', (c, ip) => { c.set({ k: 'ripnet', n: ip, no: 1, hit: [] }); c.D.rip.nets = c.D.rip.nets.filter(n => n !== netOf(ip, classful(ip))); });
  def('rip', 'no auto-summary', c => { c.set({ k: 'autosum', no: 1 }); c.D.rip.noauto = 1; }); def('rip', 'auto-summary', c => { c.set({ k: 'autosum' }); delete c.D.rip.noauto; });
  def('conf', 'router ospf NUM:1-65535', (c, id) => { rOnly(c); c.set({ k: 'ospf', id, made: !c.D.ospf }); if (c.D.ospf && String(c.D.ospf.id) !== id) unsure('second processus OSPF'); c.D.ospf = c.D.ospf || { id: Number(id), nets: [] }; c.go('ospf'); });
  def('conf', 'no router ospf NUM:1-65535', c => { c.set({ k: 'noospf' }); delete c.D.ospf; });
  def('ospf', 'router-id IP', (c, ip) => { c.set({ k: 'rid', ip, was: N.ridOf(c.S, c.d) }); if (N.ospfNbrs(c.S, c.d).length && c.D.ospf.rid !== ip) unsure('router-id après voisinage'); c.D.ospf.rid = ip; });
  def('ospf', 'network IP WILD area NUM:0-4294967295', (c, net, wild, a) => { c.set({ k: 'onet', net, wild, area: Number(a) }); if (lenOf(wild) > 0 && wild !== '255.255.255.255') { c.act.mask = 1; wild = N.wildOf(lenOf(wild)); c.act.wild = wild; } c.D.ospf.nets = c.D.ospf.nets.filter(n => n.net !== net || n.wild !== wild); c.D.ospf.nets.push({ net, wild, area: Number(a) }); c.act.hit = N.l3(c.S, c.d).filter(i => N.wildHit(i.ip, net, wild)).map(i => i.n); });
  def('ospf', 'no network IP WILD area NUM:0-4294967295', (c, net, wild) => { c.set({ k: 'onet', net, wild, no: 1, hit: [] }); c.D.ospf.nets = c.D.ospf.nets.filter(n => n.net !== net || n.wild !== wild); });
  def('ospf', 'passive-interface IF', (c, n) => { c.set({ k: 'passive', n }); if (!exists(c, n)) return noIf(c); c.D.ospf.pas = [...new Set([...(c.D.ospf.pas || []), n])]; });
  def('ospf', 'no passive-interface IF', (c, n) => { c.set({ k: 'passive', n, no: 1 }); c.D.ospf.pas = (c.D.ospf.pas || []).filter(x => x !== n); });
  def('ospf', 'area NUM:0-4294967295 range IP MASK', (c, a, net, m) => { c.set({ k: 'range', area: Number(a), net, p: lenOf(m) }); c.D.ospf.ranges = [...(c.D.ospf.ranges || []).filter(r => r.net !== net), { area: Number(a), net, p: lenOf(m) }]; });
  def('ospf', 'no area NUM:0-4294967295 range IP MASK', (c, a, net) => { c.set({ k: 'range', area: Number(a), net, no: 1 }); c.D.ospf.ranges = (c.D.ospf.ranges || []).filter(r => r.net !== net); });
  def('ospf', 'default-information originate', c => { c.set({ k: 'odef' }); c.D.ospf.def = 1; });
  def('conf', 'ipv6 unicast-routing', c => { rOnly(c); c.set({ k: 'v6on' }); c.D.v6on = 1; }); def('conf', 'no ipv6 unicast-routing', c => { c.set({ k: 'v6on', no: 1 }); delete c.D.v6on; });
  def('conf', 'ipv6 route V6P V6', (c, net, via) => { rOnly(c); c.set({ k: 'route6', net: N.net6(bare(net), plen(net)), p: plen(net), via: six6(six(via)) }); c.D.rt6 = [...(c.D.rt6 || []), { net: bare(net), p: plen(net), via }]; c.act.used = N.rib6(c.S, c.d).some(r => r.c === 'S' && r.p === plen(net)); });
  def('conf', 'no ipv6 route V6P V6', (c, net) => { c.set({ k: 'route6', no: 1, net: N.net6(bare(net), plen(net)), p: plen(net) }); const n = (c.D.rt6 || []).length; c.D.rt6 = (c.D.rt6 || []).filter(r => N.net6(r.net, r.p) !== N.net6(bare(net), plen(net)) || r.p !== plen(net)); if (c.D.rt6.length === n) { c.act.bad = 1; c.say('%No matching route to delete'); } });

  // ----- Services -----
  def('conf', ['ip dhcp excluded-address IP', 'ip dhcp excluded-address IP IP'], (c, a, b) => { rOnly(c); c.set({ k: 'excl', a, b }); c.D.excl = [...(c.D.excl || []), b ? [a, b] : [a]]; });
  def('conf', ['no ip dhcp excluded-address IP', 'no ip dhcp excluded-address IP IP'], (c, a, b) => { c.set({ k: 'excl', a, b, no: 1 }); c.D.excl = (c.D.excl || []).filter(e => e[0] !== a); });
  def('conf', 'ip dhcp pool WORD', (c, n) => { rOnly(c); c.D.pools = c.D.pools || {}; c.set({ k: 'pool', n, made: !c.D.pools[n] }); c.D.pools[n] = c.D.pools[n] || {}; c.go('dhcp', { pool: n }); }); def('conf', 'no ip dhcp pool WORD', (c, n) => { c.set({ k: 'pool', n, no: 1 }); delete (c.D.pools || {})[n]; });
  const pool = c => c.D.pools[c.S.con.x.pool];
  def('dhcp', 'network IP MASK', (c, net, m) => { c.set({ k: 'pnet', net, p: lenOf(m) }); if (lenOf(m) < 0) { c.act.bad = 1; c.say(`% ${m} is an invalid network mask.`); return; } Object.assign(pool(c), { net: netOf(net, lenOf(m)), p: lenOf(m) }); });
  def('dhcp', 'default-router IP', (c, ip) => { c.set({ k: 'pgw', ip }); pool(c).gw = ip; }); def('dhcp', 'dns-server IP', (c, ip) => { c.set({ k: 'pdns', ip }); pool(c).dns = ip; });
  def('dhcp', 'lease NUM:0-365', (c, d) => { c.set({ k: 'lease', d }); pool(c).lease = Number(d); });
  def('conf', ['ip nat inside source list WORD interface IF overload'], (c, l, n) => { rOnly(c); c.set({ k: 'pat', l, n }); if (!exists(c, n)) return noIf(c); c.D.pat = { list: l, dev: n }; }); def('conf', 'no ip nat inside source list WORD interface IF overload', c => { c.set({ k: 'pat', no: 1 }); delete c.D.pat; delete c.D.xl; });
  def('conf', 'ntp server IP', (c, ip) => { c.set({ k: 'ntp', ip }); c.D.ntp = [...new Set([...(c.D.ntp || []), ip])]; }); def('conf', 'no ntp server IP', (c, ip) => { c.set({ k: 'ntp', ip, no: 1 }); c.D.ntp = (c.D.ntp || []).filter(x => x !== ip); });
  def('conf', 'logging host IP', (c, ip) => { c.set({ k: 'syslog', ip }); c.D.syslog = [...new Set([...(c.D.syslog || []), ip])]; }); def('conf', 'no logging host IP', (c, ip) => { c.set({ k: 'syslog', ip, no: 1 }); c.D.syslog = (c.D.syslog || []).filter(x => x !== ip); });
  const LEVELS = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];
  LEVELS.forEach(l => def('conf', 'logging trap ' + l, c => { c.set({ k: 'trap', l, n: LEVELS.indexOf(l) }); c.D.trap = l; }));
  ['ro', 'rw'].forEach(r => def('conf', `snmp-server community WORD ${r}`, (c, w) => { c.set({ k: 'snmp', w, r }); c.D.snmp = [...(c.D.snmp || []).filter(x => x[0] !== w), [w, r]]; })); def('conf', 'no snmp-server community WORD', (c, w) => { c.set({ k: 'snmp', w, no: 1 }); c.D.snmp = (c.D.snmp || []).filter(x => x[0] !== w); });

  // ----- ACL -----
  const PROTO = ['ip', 'tcp', 'udp', 'icmp'];
  const addRule = (c, name, r, seq) => { const A = c.D.acl[name], last = A.r.reduce((m, x) => Math.max(m, x.s), 0); r.s = seq ? Number(seq) : last + 10; const i = A.r.findIndex(x => x.s === r.s); if (i >= 0) { c.act.bad = 'dup'; c.say('% Duplicate sequence number'); return; } A.r.push(r); A.r.sort((x, y) => x.s - y.s); c.set({ k: 'rule', name, s: r.s }); };
  const side = { 'any': () => ['any'], 'host IP': a => [a.shift(), '0.0.0.0'], 'IP WILD': a => [a.shift(), a.shift()] };
  const ruleOf = (a, pr, sk, dk, tail) => args => {
    const r = { a }; [r.src, r.sw] = side[sk](args); if (!r.sw) delete r.sw;
    if (pr) { r.pr = pr; [r.dst, r.dw] = side[dk](args); if (!r.dw) delete r.dw; if (/eq/.test(tail)) { const w = /NUM/.test(tail) ? Number(args.shift()) : N.PNUM[tail.split(' ')[1]]; r.dp = w; } }
    if (/log/.test(tail)) r.log = 1; if (/established/.test(tail)) r.est = 1;
    return r;
  };
  const SIDES = Object.keys(side), TAILS = p => (/tcp|udp/.test(p) ? ['', ' eq NUM:0-65535', ' eq NUM:0-65535 log', ' eq www', ' eq telnet', ' eq domain', ' log', ' established'] : ['', ' log']);
  ['permit', 'deny'].forEach(a => {
    [...SIDES, 'IP'].forEach(s => { const mk = args => (s === 'IP' ? { a, src: args[0], sw: '0.0.0.0' } : ruleOf(a, null, s, null, '')(args)); ['', ' log'].forEach(l => { const m = args => ({ ...mk(args), ...(l ? { log: 1 } : {}) });
      def('conf', `access-list NUM:1-99 ${a} ${s}${l}`, (c, n, ...r) => { c.D.acl = c.D.acl || {}; c.act.made = !c.D.acl[n]; c.D.acl[n] = c.D.acl[n] || { t: 'standard', r: [] }; addRule(c, n, m(r)); });
      def('std', `${a} ${s}${l}`, (c, ...r) => addRule(c, c.S.con.x.acl, m(r))); def('std', `NUM:1-99999 ${a} ${s}${l}`, (c, q, ...r) => addRule(c, c.S.con.x.acl, m(r), q)); }); });
    PROTO.forEach(p => SIDES.forEach(s => SIDES.forEach(d => TAILS(p).forEach(t => { const mk = ruleOf(a, p, s, d, t), pat = `${a} ${p} ${s} ${d}${t}`;
      def('conf', `access-list NUM:100-199 ${pat}`, (c, n, ...r) => { c.D.acl = c.D.acl || {}; c.act.made = !c.D.acl[n]; c.D.acl[n] = c.D.acl[n] || { t: 'extended', r: [] }; addRule(c, n, mk(r)); });
      def('ext', pat, (c, ...r) => addRule(c, c.S.con.x.acl, mk(r))); def('ext', `NUM:1-99999 ${pat}`, (c, q, ...r) => addRule(c, c.S.con.x.acl, mk(r), q)); }))));
  });
  def('ext std', 'no NUM:1-99999', (c, q) => { const A = c.D.acl[c.S.con.x.acl]; c.set({ k: 'norule', name: c.S.con.x.acl, s: Number(q) }); if (!A.r.some(r => r.s === Number(q))) unsure('règle absente'); A.r = A.r.filter(r => r.s !== Number(q)); });
  def('conf', 'no access-list NUM:1-199', (c, n) => { c.set({ k: 'noacl', name: n }); delete (c.D.acl || {})[n]; });
  ['standard', 'extended'].forEach(t => { def('conf', `ip access-list ${t} WORD`, (c, n) => { c.D.acl = c.D.acl || {}; c.set({ k: 'acl', name: n, t, made: !c.D.acl[n] }); if (c.D.acl[n] && c.D.acl[n].t !== t) { c.act.bad = 1; c.say('A named list with the same name but another type already exists.'); unsure('type de liste'); } c.D.acl[n] = c.D.acl[n] || { t, r: [], ...(/^\d+$/.test(n) ? {} : { named: 1 }) }; c.go(t === 'standard' ? 'std' : 'ext', { acl: n }); }); def('conf', `no ip access-list ${t} WORD`, (c, n) => { c.set({ k: 'noacl', name: n }); delete (c.D.acl || {})[n]; }); });

  // ---------- Mode privilégié : actions ----------
  const size = D => N.runText(D).join('\n').length;
  const save = c => { const s = copy(c.D); ['st', 'xl', 'logb', 'tab', 'leases', 'up'].forEach(k => delete s[k]); c.D.st = s; c.set({ k: 'save' }); };
  def('exec', 'copy running-config startup-config', c => { save(c); c.say('Destination filename [startup-config]? ', 'Building configuration...', '[OK]'); });
  def('exec', ['write', 'write memory'], c => { save(c); c.say('Building configuration...', '[OK]'); });
  def('exec', ['erase startup-config', 'write erase'], c => { c.set({ k: 'erase' }); c.D.st = null; c.say('Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]', '[OK]', 'Erase of nvram: complete', '%SYS-7-NV_BLOCK_INIT: Initialized the geometry of nvram'); });
  def('exec', 'reload', c => {
    if (c.D.st === undefined) unsure('pas de configuration sauvegardée connue');
    const st = c.D.st, was = c.D.n; c.set({ k: 'reload', was, empty: !st });
    if (!st || size(st) !== size(c.D)) c.say('', 'System configuration has been modified. Save? [yes/no]: no');
    c.say('Proceed with reload? [confirm]', '', '%SYS-5-RELOAD: Reload requested by console. Reload Reason: Reload Command.');
    const hw = c.D, D = st ? copy(st) : { k: hw.k, n: isRouter(hw) ? 'Router' : 'Switch', mac: hw.mac, ifs: {} };
    ifNames(hw).forEach(n => { if (!D.ifs[n] && !/^(Vl|Po|Tu|Lo)|\./.test(n)) D.ifs[n] = isRouter(hw) ? { off: 1 } : blank(hw, n); });
    ifNames(D).forEach(n => { if (D.ifs[n].ip) D.ifs[n].nv = 1; });
    if (!st) { D.vl = hw.vl; if (hw.vtp) D.vtp = hw.vtp; }
    D.st = st; D.up = '0 minutes'; c.S.devs[c.d] = c.D = D; c.quiet = 1; c.go('user');
  });
  def('exec', ['clear mac address-table dynamic'], c => { swOnly(c); c.set({ k: 'clearmac', n: (c.D.tab || []).length }); c.D.tab = []; });
  def('exec', 'clear ip nat translation LINE', (c, l) => { if (l !== '*') unsure('effacement ciblé'); c.set({ k: 'clearnat' }); delete c.D.xl; });
  def('exec', ['clear access-list counters', 'clear ip access-list counters'], c => { c.set({ k: 'clearacl' }); Object.values(c.D.acl || {}).forEach(A => A.r.forEach(r => { delete r.n; })); });
  def('exec', 'undebug all', c => { c.set({ k: 'undebug' }); delete c.D.dbg; c.say('All possible debugging has been turned off'); });
  def('exec', 'debug ip ospf adj', c => {
    rOnly(c); c.set({ k: 'debug' }); c.D.dbg = 1; c.say('OSPF adjacency debugging is on');
    N.ospfNbrs(c.S, c.d).forEach(o => { const p = `OSPF-${c.D.ospf.id} ADJ   ${o.on}: `; c.say(p + `2 Way Communication to ${o.rid}, state 2WAY`, p + `Nbr ${o.rid}: Prepare dbase exchange`, p + `Exchange Done with ${o.rid}`, p + `Synchronized with ${o.rid}, state FULL`); });
  });
  const pingOut = (c, t, ip, n, df) => {
    c.say('Type escape sequence to abort.', `Sending 5, ${n}-byte ICMP Echos to ${ip}, timeout is 2 seconds:`); if (df) c.say('Packet sent with the DF bit set');
    const far = t.at !== c.d, told = !t.ok && far && /^(noroute|acl)$/.test(t.why) && N.walk(copy(c.S), t.at, { src: ownAddr(c.S, t.at, c.d), dst: srcOf(t) }).ok, rt = Math.max(1, N.hops(t)), r = { 1: '1/1/2', 2: '1/2/4' }[rt] || `${4 * rt}/${4 * rt + 1}/${4 * rt + 4}`;
    c.act.told = told; c.say(t.ok ? '!!!!!' : told ? 'U.U.U' : '.....', t.ok ? `Success rate is 100 percent (5/5), round-trip min/avg/max = ${r} ms` : 'Success rate is 0 percent (0/5)');
  };
  const srcOf = t => (t.go.find(e => e.p.src) || { p: {} }).p.src;
  const ownAddr = (S, at) => (N.l3(S, at)[0] || {}).ip;
  // Les commutateurs apprennent les adresses MAC des trames qu'ils voient passer
  function learn(S, t) {
    [t.go, t.back].forEach(ev => { let src = null; ev.forEach(e => { if (e.k !== 'wire') return; const A = S.devs[e.a[0]], B = S.devs[e.b[0]]; if (A.k !== 'switch') src = macOf(A, e.a[1]); else if (!src) src = macOf(A, 'Vl1'); if (B.k === 'switch') note(B, src, e.v || 1, e.b[1]); }); });
    return t;
  }
  const note = (B, mac, v, p) => { const q = B.ifs[p].ch && B.ifs['Po' + B.ifs[p].ch.n] ? 'Po' + B.ifs[p].ch.n : p; B.tab = (B.tab || []).filter(x => !(x.mac === mac && x.v === v)); B.tab.push({ mac, v, p: q }); };
  const doPing = (c, ip, o = {}) => { const t = learn(c.S, N.talk(c.S, c.d, { proto: 'icmp', dst: ip, size: o.size, df: o.df, src: o.src })); c.set({ k: 'ping', ip, t, ...o }); pingOut(c, t, ip, o.size || 100, o.df); };
  def(X, 'ping IP', (c, ip) => doPing(c, ip));
  def('exec', 'ping IP size NUM:36-18024', (c, ip, s) => doPing(c, ip, { size: Number(s) }));
  def('exec', 'ping IP size NUM:36-18024 df-bit', (c, ip, s) => doPing(c, ip, { size: Number(s), df: true }));
  def('exec', 'ping IP source IF', (c, ip, n) => { if (!exists(c, n) || !c.D.ifs[n].ip) unsure('source sans adresse'); doPing(c, ip, { src: bare(c.D.ifs[n].ip), from: n }); });
  def(X, 'traceroute IP', (c, ip) => {
    const t = learn(c.S, N.talk(c.S, c.d, { proto: 'udp', dst: ip, port: 33434 })); c.set({ k: 'trace', ip, t });
    c.say('Type escape sequence to abort.', 'Tracing the route to ' + ip, 'VRF info: (vrf in name/id, vrf out name/id)');
    const hop = []; t.go.forEach((e, i) => { if ((e.k === 'wire' || e.k === 'tun') && !['switch'].includes(c.S.devs[e.b[0]].k)) { const D = c.S.devs[e.b[0]]; hop.push(D.k === 'router' || D.k === 'net' ? bare((D.ifs[e.b[1]] || {}).ip || Object.values(D.ifs).map(x => x.ip).find(x => x && inside(bare(x), t.go[i].p.via || bare(x), 1)) || '') : ip); } });
    if (t.ok) hop[hop.length - 1] = ip;
    const ms = [[4, 1, 1], [4, 4, 3], [8, 7, 8], [12, 11, 12]];
    c.act.hops = hop; if (!t.ok && !(t.why === 'noroute' && t.at !== c.d)) unsure('trace interrompue');
    hop.forEach((h, i) => c.say(`${lpad(i + 1, 3)} ${h}${!t.ok && i === hop.length - 1 ? ' !H  *  !H' : ms[i % 4].map(m => ` ${m} msec`).join('')}`));
  });

  return { N, TREES, HELP, def, help, parse, cut, ctxOf, prompt, PROMPT, NOW, DAY, X, ALL, size, note, learn, LEVELS, vlans, short6, isRouter, swOnly, rOnly, exists };
})();
