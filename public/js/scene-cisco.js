// ==========================================================================
// DEVARENA - SCÈNE VIVANTE CISCO : LE DÉCOR
// Des routeurs, des commutateurs et des postes reliés par de vrais câbles. Devant, ton terminal, branché par le câble console,
// et l'escalier des modes de l'IOS : on monte d'une marche à chaque mode, et l'invite est écrite dessus.
// Au fond, les tableaux de la leçon : ce qui est écrit dans la configuration, et ce que l'équipement en déduit (routes, VLAN...).
// Les états viennent de scene-cisco-sim.js, les films sont dans scene-cisco-films.js.
// Dépend de scene3d.js et des trois fichiers scene-cisco-net.js, -sim.js et -show.js.
// ==========================================================================

const CiscoWorld = (() => {
  const { iso, tint, clamp, ease, along, slab, wall, quad, laptop } = Scene3d;
  const N = CiscoNet, C = CiscoSim, { bare } = N;
  const CH = 0.187, RH = 0.38, near = (x, y) => x + y;
  const HUE = { 1: '#8fa3c8', 10: '#e3b765', 20: '#7fa3e8', 30: '#9d8df1', 99: '#c98bb0', 50: '#a9b1c4', 60: '#a9b1c4', 70: '#a9b1c4' };
  const hue = v => HUE[v] || '#a9b1c4';
  const LOOK = { router: '#4f4a7d', switch: '#2f5f5a', pc: '#3a4a6b', srv: '#3a5a4a', net: '#3a4a6b' };
  const KIND = { router: 'routeur', switch: 'commutateur', pc: 'poste', srv: 'serveur', net: 'les autres réseaux' };
  const SHOW = ['Gi', 'Fa', 'Se'], physical = n => SHOW.includes(n.slice(0, 2)) && !n.includes('.');

  // --- Le plan de chaque leçon : les colonnes d'équipements, de gauche à droite, et les tableaux du fond ---
  const WAN = [['PC1', 'PC2'], 'SW1', 'R1', 'R2', 'SRV'];
  const COLS = {
    5: WAN, 6: WAN, 7: [['PC1', 'PC2', 'PC3'], 'SW1'], 8: [['PC1', 'PC2', 'PC3'], 'SW1'], 9: [['PC1', 'PC2'], 'SW1', 'SW2', ['PC3', 'PC4']], 10: [['PC1', 'PC2'], 'SW1', 'R1'],
    11: ['PC1', 'SW1', ['SW2', 'SW3'], 'SW4'], 12: ['PC1', 'SW1', 'SW2', 'PC2'], 13: WAN, 14: WAN, 15: [['PC1', 'PC2'], 'SW1', 'R1', 'NET'], 16: [['PC1', 'PC2'], 'SW1', 'R1', ['', 'R3'], 'R2', 'SRV'],
    17: ['R1', 'R2', 'R3', 'SRV'], 18: WAN, 19: WAN, 20: [['PC1', 'PC2'], 'SW1', 'R1'], 21: [['PC1', 'PC2'], 'SW1', 'R1', 'NET'], 22: WAN, 23: [['PC1', 'PC2'], 'SW1', 'R1', 'SW2', ['WEB', 'DNS']],
    24: [['PC1', 'PC2'], 'SW1', 'R1'], 25: [['PC1', 'PC2', 'PIRATE'], 'SW1'], 26: WAN, 27: [['PC1', 'PC2'], 'SW1', 'R1', 'WEB'], 28: ['PC1', 'SW1', ['R1', 'R2'], 'SW2', 'SRV'], 29: [['PC1', 'FAUX'], 'SW1', 'R1', 'DHCP'],
    30: [['PC5', 'PETIT', 'PC7'], 'SW1', 'R1'], 31: ['R1', 'SW1', ['NTP', 'LOGS', 'SUP']], 32: ['PC1', 'SW1', 'R1', 'R2'], 33: ['ADMIN', 'SW1', 'R1', 'PC1'], 34: [['PC1', 'PC2'], 'SW1', 'SW2'], 35: [['PC5', 'PC7'], 'SW1', 'R1'],
    36: [['PC1', 'PC2'], 'SW1', 'R1', 'R2', ['SRV', 'SRV2']], 37: ['PC1', 'R1', 'NET', 'R2', 'WEB']
  };
  const BOARDS = {
    1: [['R1', 'mode']], 2: [['R1', 'mode']], 3: [['R1', 'conf']], 4: [['R1', 'run'], ['R1', 'start']], 5: [['R1', 'conf']], 6: [['R1', 'brief']], 7: [['SW1', 'mac']], 8: [['SW1', 'conf'], ['SW1', 'vlan']], 9: [['SW1', 'conf']],
    10: [['R1', 'conf'], ['R1', 'routes']], 11: [['SW1', 'conf'], ['SW1', 'stp']], 12: [['SW1', 'conf']], 13: [['R1', 'routes']], 14: [['R1', 'conf'], ['R1', 'routes']], 15: [['R1', 'conf'], ['R1', 'routes']], 16: [['R1', 'conf'], ['R1', 'routes']],
    17: [['R1', 'conf'], ['R1', 'routes']], 18: [['R1', 'conf'], ['R1', 'routes']], 19: [['R1', 'nbr'], ['R1', 'routes']], 20: [['R1', 'conf'], ['R1', 'leases']], 21: [['R1', 'conf'], ['R1', 'nat']], 22: [['R1', 'conf'], ['R1', 'acl']], 23: [['R1', 'conf'], ['R1', 'acl']],
    24: [['R1', 'conf']], 25: [['SW1', 'conf'], ['SW1', 'secure']], 26: [['R1', 'cdp'], ['R1', 'routes']], 27: [['R1', 'conf'], ['R1', 'acl']], 28: [['R1', 'conf'], ['R1', 'hsrp']], 29: [['SW1', 'conf'], ['R1', 'conf']], 30: [['SW1', 'conf'], ['SW1', 'log']],
    31: [['R1', 'conf']], 32: [['R1', 'conf'], ['R1', 'routes6']], 33: [['SW1', 'conf']], 34: [['SW1', 'vtp'], ['SW2', 'vtp']], 35: [['SW1', 'conf'], ['SW1', 'bind']], 36: [['R1', 'lsa'], ['R1', 'routes'], ['R2', 'conf']], 37: [['R1', 'conf'], ['R1', 'routes']]
  };
  const TITLES = {
    mode: 'dans ce mode', conf: 'configuration', run: 'running-config, en mémoire vive', start: 'startup-config, en mémoire flash', brief: 'interfaces', mac: 'table des adresses MAC', vlan: 'VLAN', stp: 'Spanning Tree', routes: 'table de routage', routes6: 'routes IPv6',
    nbr: 'voisins OSPF', leases: 'adresses prêtées', nat: 'traductions', acl: 'règles de filtrage', secure: 'sécurité de Fa0/1', cdp: 'voisins vus par CDP', hsrp: 'groupe HSRP 1', log: 'journal', vtp: 'VTP et VLAN', bind: 'associations du snooping', lsa: 'base OSPF'
  };
  // Ce qu'on peut taper dans chaque mode
  const MODES = {
    user: ['ping, traceroute', 'show (en partie)', 'enable'], exec: ['show (tout)', 'copy, reload, debug', 'configure terminal'], conf: ['hostname', 'interface ...', 'line ...', 'router ...'], if: ['ip address', 'description', 'shutdown'],
    sub: ['encapsulation dot1q', 'ip address'], range: ['les mêmes que (config-if)'], line: ['password', 'login', 'transport input'], vlan: ['name'], rip: ['version', 'network'], ospf: ['router-id', 'network'], dhcp: ['network', 'default-router'], ext: ['permit', 'deny'], std: ['permit', 'deny']
  };

  // --- La configuration, ligne par ligne : [clé, texte, emplacement] ---
  const ONE = /^(hostname|ip address|description|version|router-id|ip mtu|ip tcp|lease|default-router|dns-server|name|switchport (mode|access|trunk \w+)|spanning-tree mode|spanning-tree vlan \d+|vtp mode|banner|enable (secret|password)|password|login|transport|logging trap|ip ssh|standby \d+ \w+|encapsulation|ip domain|no ip address|ip dhcp snooping vlan)/;
  const slot = l => { const m = ONE.exec(l); return m ? m[0].replace('no ip address', 'ip address') : l; };
  function confLines(D, pre) {
    return N.blocks(D).flatMap(b => [{ k: `${pre}/${b.h}`, t: b.h, s: slot(b.h), h: 1, sec: b.h }, ...b.l.map(l => ({ k: `${pre}/${b.h}/${l}`, t: '  ' + l, s: b.h + '/' + slot(l), sec: b.h }))]);
  }
  const shorten = t => { const z = t.replace('GigabitEthernet', 'Gi').replace('FastEthernet', 'Fa').replace('Serial', 'Se'); const max = /^banner/.test(z) ? 40 : 54; return z.length > max ? z.slice(0, max - 1) + '…' : z; };
  const portText = p => (p ? ', port ' + p : '');
  const side = (a, w) => (a === 'any' || !a ? 'tous' : !w || w === '0.0.0.0' ? a : `${a}/${32 - Math.log2(N.num(w) + 1)}`);
  const ruleShort = r => `${r.pr && r.pr !== 'ip' ? r.pr + ' ' : ''}${side(r.src, r.sw)}${r.pr ? ` vers ${side(r.dst, r.dw)}${portText(r.dp)}` : ''}`;
  const ROLE = { Root: 'vers la racine', Desg: 'désigné', Altn: 'en réserve' };

  function rows(S, L, d, kind) {
    const D = S.devs[d], id = `${kind}:${d}`, out = [], add = (key, t, o = {}) => out.push({ k: `${id}/${key}`, t, s: key, ...o });
    if (!D) return out;
    if (kind === 'mode') { if (S.con.d === d) MODES[S.con.m].forEach((t, i) => add(S.con.m + i, t, { s: String(i) })); }
    if (kind === 'conf' || kind === 'run' || kind === 'start') {
      const E = kind === 'start' ? D.st : D; if (!E) return out;
      const base = kind === 'conf' ? L.hide[d] : null, all = confLines(E, id), keep = l => (base ? !base.has(l.k) : L.keep.test(l.sec));
      const heads = new Set(all.filter(l => !l.h && keep(l)).map(l => l.sec));
      all.forEach(l => { if (keep(l) || l.h && heads.has(l.sec)) out.push({ ...l, t: shorten(l.t) }); });
    }
    if (kind === 'brief') N.ifNames(D).forEach(n => { const s = N.statusOf(S, d, n), a = D.ifs[n].ip; add(`${n}|${a}|${s}`, `${n.padEnd(8)} ${(a ? bare(a) : 'sans adresse').padEnd(13)} ${s === 'up' ? 'active' : s === 'down' ? 'pas de lien' : 'éteinte'}`, { s: n, bad: s !== 'up' }); });
    if (kind === 'mac') (D.tab || []).forEach(m => add(m.mac + m.p, `${m.mac} : ${m.p}`, { m }));
    if (kind === 'vlan') { const vl = { 1: 'default', ...(D.vl || {}) }; Object.keys(vl).forEach(v => { const p = N.ifNames(D).filter(n => physical(n) && !N.isTrunk(S, d, n) && N.accessOf(N.conf(D, n)) === Number(v)); add(`${v}|${vl[v]}|${p}`, `${String(v).padEnd(3)} ${(vl[v] || `VLAN${String(v).padStart(4, '0')}`).padEnd(9)} ${p.join(' ')}`, { s: v, v }); }); }
    if (kind === 'stp') {
      const t = N.stp(S, 1), me = t.sw[d];
      add('root' + t.root, `racine : ${S.devs[t.root].n}${t.root === d ? ' (lui-même)' : ''}`, { s: 'root', v: 1 }); add('pr' + N.prioOf(D, 1), `priorité : ${N.prioOf(D, 1) + 1}`, { s: 'pr' });
      Object.entries(me.ports).forEach(([n, p]) => add(`${n}|${p.role}`, `${n.padEnd(6)} ${ROLE[p.role]}, ${p.st === 'BLK' ? 'bloqué' : 'transmet'}`, { s: n, bad: p.st === 'BLK' }));
    }
    if (kind === 'routes') N.rib(S, d).forEach(r => { if (r.c === 'L' && L.n !== 13) return; add(`${r.net}/${r.p}|${r.c}|${r.via || r.dev}|${r.ad}|${r.met}`, `${r.c.padEnd(4)} ${`${r.net}/${r.p}`.padEnd(16)} ${r.via ? `via ${r.via}${r.ad > 1 || L.n === 16 ? ` [${r.ad}/${r.met}]` : ''}` : `par ${r.dev}`}`, { s: `${r.net}/${r.p}`, r }); });
    if (kind === 'routes6') N.rib6(S, d).filter(r => r.dev !== 'Null0' && r.c !== 'L').forEach(r => add(`${r.net}/${r.p}|${r.c}`, `${r.c}  ${`${r.net}/${r.p}`.padEnd(18)} ${r.via ? 'via ' + r.via : 'par ' + r.dev}`, { r }));
    if (kind === 'nbr') N.ospfNbrs(S, d).forEach(o => add(o.rid + o.on, `${o.rid}  FULL, par ${o.on}`));
    if (kind === 'leases') (D.leases || []).forEach(l => add(l.ip, `${l.ip} : ${(Object.values(S.devs).find(x => x.mac === l.mac) || { n: l.mac }).n}`));
    if (kind === 'nat') (D.xl || []).forEach(x => add(`${x.l}:${x.lp}`, `${x.l}:${x.lp} = ${x.g}:${x.gp}`));
    if (kind === 'acl') Object.entries(D.acl || {}).forEach(([n, A]) => { A.r.forEach(r => add(`${n}/${r.s}/${N.ruleText(r)}`, `${r.a === 'permit' ? 'oui' : 'non'}  ${ruleShort(r)}`, { r, name: n, s: `${n}/${r.s}` })); add(n + '/fin', 'non  tout le reste', { dim: 1, name: n }); });
    if (kind === 'secure') { const i = D.ifs['Fa0/1'], s = i.sec || {}; if (s.on) { add('n' + (s.max || 1), `adresses autorisées : ${s.max || 1}`, { s: 'n' }); (s.macs || []).forEach(m => add('m' + m, `connue : ${m}`)); add('e' + (i.err || ''), i.err ? 'violation : port coupé' : 'aucune violation', { s: 'e', bad: !!i.err }); } }
    if (kind === 'cdp') C.cdp(S, d).forEach(x => add(x.n, `${x.n} : ${x.o.D.n}, ${x.o.n}`));
    if (kind === 'hsrp') C.hsGroup(S, 1).forEach(x => add(`${x.d}|${x.pr}|${(S.hs || {})[1] === x.d}`, `${x.d}  priorité ${x.pr}  ${(S.hs || {})[1] === x.d ? 'actif' : 'en attente'}`, { s: x.d }));
    if (kind === 'log') (D.logb || []).slice(-3).forEach((l, i) => add('l' + l, l.length > 46 ? l.slice(0, 45) + '…' : l, { s: 'l' + i }));
    if (kind === 'vtp') { const v = D.vtp; add('m' + v.m, 'mode ' + { Server: 'serveur', Client: 'client', Transparent: 'transparent', Off: 'coupé' }[v.m], { s: 'm' }); add('d' + v.dom, `domaine ${v.dom || '(aucun)'}`, { s: 'd' }); add('r' + v.rev, `révision ${v.rev}`, { s: 'r' }); Object.entries(D.vl || {}).forEach(([n, t]) => add(`${n}${t}`, `VLAN ${n} ${t}`, { v: n })); }
    if (kind === 'bind') (D.bind || []).forEach(b => add(b.mac + b.ip, `${b.ip} = ${b.mac}, ${b.p}`));
    if (kind === 'lsa') C.lsdb(S, d).forEach(a => { a.rtr.forEach(r => add(`1${a.area}${r.id}`, `aire ${a.area}  type 1  ${r.id}`)); a.net.forEach(r => add(`2${a.area}${r.id}`, `aire ${a.area}  type 2  ${r.id}`)); a.sum.forEach(r => add(`3${a.area}${r.id}`, `aire ${a.area}  type 3  ${r.id}/${r.p}`, { sum: 1 })); });
    return out;
  }

  // --- Tout ce qui peut apparaître ou disparaître ---
  const stepsOf = S => { const m = S.con.m, x = S.con.x || {}, what = x.if || (x.ifs && x.ifs.join(' ')) || (x.line && (x.line === 'con' ? 'console 0' : 'vty 0 4')) || (x.v && 'VLAN ' + x.v.join(',')) || x.pool || x.acl || ''; return m === 'user' ? [['user', '']] : m === 'exec' ? [['user', ''], ['exec', '']] : m === 'conf' ? [['user', ''], ['exec', ''], ['conf', '']] : [['user', ''], ['exec', ''], ['conf', ''], [m, what]]; };
  const wireKey = w => `${w[0]}/${w[1]}-${w[2]}/${w[3]}`;
  function vlansOn(S, w) {
    const A = S.devs[w[0]], B = S.devs[w[2]], end = (D, d, n) => (D.k === 'switch' ? [1, ...Object.keys(D.vl || {}).map(Number)].filter(v => N.carries(S, d, n, v)) : D.k === 'router' ? N.ifNames(D).filter(x => x.startsWith(n + '.') && D.ifs[x].vid).map(x => D.ifs[x].vid) : null);
    const a = end(A, w[0], w[1]), b = end(B, w[2], w[3]), tr = (D, d, n) => D.k === 'switch' && N.isTrunk(S, d, n);
    if (A.k === 'switch' && B.k === 'switch') return a.filter(v => b.includes(v));
    const s = A.k === 'switch' ? a : B.k === 'switch' ? b : [], r = A.k === 'router' ? a : B.k === 'router' ? b : null, t = A.k === 'switch' ? tr(A, w[0], w[1]) : tr(B, w[2], w[3]);
    return t && r && r.length ? s.filter(v => r.includes(v)) : t && r ? [] : s;
  }
  const MARK = [['lk', i => i.sec && i.sec.on], ['bg', i => i.bg], ['pf', i => i.pf], ['tr', i => i.tr || i.at]];
  function facts(S, L) {
    const F = new Map(), add = (k, d) => F.set(k, d || {});
    add('con:' + S.con.d);
    stepsOf(S).forEach(([m, w], i) => { if (i === 3) add(`md:${m}/${w}`, { m, w }); else if (i) add('on:' + m); });
    Object.entries(S.devs).forEach(([d, D]) => {
      add(`nm:${d}/${D.n}`, { n: D.n });
      if (D.ip) add(`pip:${d}/${D.ip}`, { ip: D.ip });
      Object.entries(D.ifs).forEach(([n, i]) => {
        if (n === 'e') return;
        add(`if:${d}/${n}`);
        if (N.up(S, d, n)) add(`up:${d}/${n}`);
        if (i.err) add(`er:${d}/${n}`);
        if (i.ip) add(`ip:${d}/${n}/${i.ip}`, { ip: i.ip });
        (i.v6 || []).forEach(a => add(`ip:${d}/${n}/${a}`, { ip: a }));
        ['in', 'out'].forEach(w => { if (i[w]) add(`fence:${d}/${n}/${w}/${i[w]}`, { d, n, w, a: i[w] }); });
        if (i.side) add(`ns:${d}/${n}/${i.side}`);
        MARK.forEach(([k, f]) => { if (f(i)) add(`${k}:${d}/${n}`); });
      });
      if (D.dbg) add('dbg:' + d);
    });
    S.wires.forEach(w => { if (w[4]) return; const k = wireKey(w); add('wi:' + k); if (L.vlans && N.up(S, w[0], w[1])) vlansOn(S, w).forEach(v => { if (v !== 1 || vlansOn(S, w).length > 1) add(`tv:${k}/${v}`); }); });
    if (L.stp) { const v = L.stp, t = N.stp(S, v); add('root:' + t.root); Object.entries(t.sw).forEach(([d, s]) => Object.entries(s.ports).forEach(([n, p]) => { if (p.st === 'BLK') add(`bk:${d}/${n}`); })); }
    Object.entries(S.devs).forEach(([d, D]) => { if (D.k === 'switch') N.ifNames(D).filter(n => /^Po/.test(n)).forEach(n => { const l = N.members(D, n).filter(p => C.bundled(S, d, p)); if (l.length > 1) add(`po:${d}/${n}`, { l }); }); });
    if (L.n === 28 || Object.keys(S.hs || {}).length) Object.entries(S.hs || {}).forEach(([g, d]) => { const m = C.hsGroup(S, g).find(x => x.d === d); if (!m) return; add(`vip:${g}/${S.devs[d].ifs[m.n].hs[g].ip}`, { ip: S.devs[d].ifs[m.n].hs[g].ip, g }); add(`act:${g}/${d}`, { d }); });
    N.routers(S).forEach(d => N.ospfNbrs(S, d).forEach(o => { if (d < o.d) add(`adj:${d}/${o.d}`, { a: d, b: o.d, area: o.area }); }));
    if (L.n === 36) N.routers(S).forEach(d => N.l3(S, d).forEach(i => { const a = N.areaOf(S.devs[d], i); if (a !== null) add(`ar:${d}/${i.n}/${a}`, { d, n: i.n, a }); }));
    if (['R1', 'R2'].every(d => S.devs[d] && S.devs[d].ifs.Tu0 && N.up(S, d, 'Tu0'))) add('tun');
    L.boards.forEach(([d, kind]) => rows(S, L, d, kind).forEach(r => add(r.k, r)));
    return F;
  }

  // --- Le plan ---
  const VLANS = new Set([8, 9, 10, 12, 33, 34]);
  const snapsOf = lesson => lesson.steps.flatMap(s => [s.state.was, s.state]).filter(Boolean);
  function plan(lesson) {
    const n = Number(lesson.id.split('-')[1]), states = snapsOf(lesson), S0 = states[0];
    const L = { id: lesson.id, n, pos: {}, boards: BOARDS[n] || [], hide: {}, keep: /^(hostname|enable|line con|interface|banner)/, vlans: VLANS.has(n), stp: n === 11 ? 1 : 0, common: {} };
    const cols = (COLS[n] || ['R1']).map(c => [].concat(c)), last = d => states[states.length - 1].devs[d];
    let x = 0;
    cols.forEach(col => {
      const many = col.length > 1;
      const size = d => {
        const D = last(d), front = Math.max(...states.map(S => N.ifNames(S.devs[d]).filter(p => p !== 'e' && !(physical(p) && S.wires.some(w => w[0] === d && w[1] === p || w[2] === d && w[3] === p))).length));
        return { front, w: D.k === 'pc' || D.k === 'srv' ? 2.7 : D.k === 'net' ? 4.4 : Math.max(D.k === 'switch' ? 4 : 4.4, 0.5 + 1.5 * front), l: D.k === 'pc' || D.k === 'srv' ? (many ? 2 : 2.4) : many ? (front ? 3.5 : 2.9) : 4.6 };
      };
      const sizes = col.map(d => (d ? size(d) : { w: 0, l: 3.4, front: 0 })), W = Math.max(...sizes.map(s => s.w)), H = sizes.reduce((a, s) => a + s.l, 0) + 0.55 * (col.length - 1);
      let y = col[0] === '' ? 1.1 : 2.3 - H / 2;
      col.forEach((d, i) => { const s = sizes[i]; if (d) L.pos[d] = { x, y, w: many ? W : s.w, l: s.l, front: s.front }; y += s.l + 0.55; });
      x += W + 1.9;
    });
    L.devs = x - 1.9;
    // Ce qui ne bouge jamais dans la configuration n'est pas affiché
    Object.keys(S0.devs).forEach(d => { if (!/router|switch/.test(S0.devs[d].k)) return; const sets = states.map(S => new Set(confLines(S.devs[d], 'conf:' + d).map(l => l.k))); L.common[d] = new Set([...sets[0]].filter(k => sets.every(s => s.has(k)))); });
    L.hide = L.common;
    // Les tableaux : largeur et hauteur fixes pour toute la leçon
    let bx = 0; const back = Math.min(...Object.values(L.pos).map(p => p.y).concat(0));
    L.back = back;
    L.place = L.boards.map(([d, kind]) => {
      const all = states.map(S => shown(L, kind, rows(S, L, d, kind))), title = `${last(d).n} : ${TITLES[kind]}`;
      const wide = Math.max(title.length * 0.93, 16, ...all.flat().map(r => r.t.length + (kind === 'acl' && r.r ? 11 : 0))) * CH + 0.62, tall = Math.max(1, ...all.map(r => new Set(r.map(q => q.s)).size));
      const p = L.pos[d], px = Math.max(bx, p.x + 0.1); bx = px + wide + 0.45;
      return { d, kind, x: px, w: wide, n: tall, y: Math.min(p.y, 0) + 0.1 };
    });
    L.right = Math.max(L.devs, bx - 0.45);
    const low = Math.max(...Object.values(L.pos).map(p => p.y + p.l));
    L.front = low + 1.5; L.sx = clamp(L.right - 15.5, L.devs < 6 ? 0 : 0.6, 4);
    return L;
  }
  // Les règles d'une ACL ont leur propre tableau : la configuration ne les répète pas
  const shown = (L, kind, list) => (kind === 'conf' && L.boards.some(b => b[1] === 'acl') ? list.filter(r => !/^(ip )?access-list/.test(r.sec)) : list);

  // --- La géométrie ---
  const STAIR_W = 5.1, STAIR_D = 0.9, SZ = i => 0.42 + i * 0.46;
  function geometry(L, S) {
    const G = { L }, P = id => L.pos[id] || { x: 0, y: 0, w: 4, l: 4 }, slots = {};
    G.P = P; G.cli = [L.sx - 0.6, L.front]; G.stair = i => [L.sx + 2.7, L.front - 0.35 + (3 - i) * STAIR_D];
    const all = d => S.union[d], far = (d, n) => { const w = S.wires.find(q => q[0] === d && q[1] === n || q[2] === d && q[3] === n); return w && (w[0] === d && w[1] === n ? [w[2], w[3]] : [w[0], w[1]]); };
    Object.keys(L.pos).forEach(d => {
      const p = P(d), si = { l: [], r: [] }, front = [];
      all(d).forEach(n => {
        if (n === 'e') return;
        const o = far(d, n);
        if (!physical(n) || !o || !L.pos[o[0]]) { front.push(n); return; }
        (P(o[0]).x < p.x ? si.l : P(o[0]).x > p.x ? si.r : front).push(n);
      });
      Object.entries(si).forEach(([s, list]) => {
        list.sort((a, b) => P(far(d, a)[0]).y - P(far(d, b)[0]).y || N.byIf(a, b));
        const mid = p.y + p.l / 2, gap = Math.min(1.25, (p.l - 0.8) / Math.max(1, list.length));
        list.forEach((n, k) => { slots[`${d}/${n}`] = [s === 'l' ? p.x + 0.1 : p.x + p.w - 0.85, mid - 0.35 + (k - (list.length - 1) / 2) * gap, s]; });
      });
      front.forEach((n, k) => { slots[`${d}/${n}`] = [p.x + 0.35 + k * 1.5, p.y + p.l - 0.95, 'f']; });
      slots[d + '/e'] = [p.x + p.w / 2 - 0.4, p.y + p.l / 2 - 0.35, 'e'];
    });
    G.card = (d, n) => slots[`${d}/${n}`] || slots[`${d}/${String(n).split('.')[0]}`] || [P(d).x + P(d).w / 2, P(d).y + P(d).l / 2, 'f'];
    G.port = (d, n) => { const q = G.card(d, n), p = P(d); if (n === 'e') { const o = far(d, n), left = o && L.pos[o[0]] && P(o[0]).x < p.x; return [left ? p.x : p.x + p.w, p.y + p.l / 2, 0.3]; } if (S.kind(d) === 'net') return [q[2] === 'l' ? p.x : p.x + p.w, p.y + p.l / 2, 0.3]; return q[2] === 'l' ? [q[0], q[1] + 0.35, 0.3] : q[2] === 'r' ? [q[0] + 0.75, q[1] + 0.35, 0.3] : [q[0] + 0.4, q[1] + 0.35, 0.55]; };
    G.core = d => { const p = P(d); return [p.x + p.w / 2, p.y + p.l / 2, 1.15]; };
    G.path = w => {
      const p = G.port(w[0], w[1]), q = G.port(w[2], w[3]), A = p[0] <= q[0] ? p : q, B = A === p ? q : p;
      if (Math.abs(A[1] - B[1]) < 0.06) return [A, B];
      const m = A[0] + (B[0] - A[0]) * 0.5; return [A, [m, A[1], 0.3], [m, B[1], 0.3], B];
    };
    G.board = i => { const b = L.place[i]; return [b.x, b.y, 1.35]; };
    G.vip = [(P('R1').x + P('R1').w / 2), (P('R1').y + P('R2').y + P('R2').l) / 2, 2.3];
    G.spot = id => {
      const [k, ...r] = id.split(':'), v = r.join(':'), [d, ...m] = v.split('/'), n = m.join('/');
      if (k === 'd' && L.pos[v]) { const p = P(v); return [p.x + p.w / 2, p.y + p.l / 2, 0.8]; }
      if (k === 'if' || k === 'fence') { const q = G.card(d, k === 'fence' ? n.split('/').slice(0, 2).join('/') : n); return [q[0] + 0.4, q[1] + 0.35, 0.6]; }
      if (k === 'pn') { const i = Math.max(0, L.place.findIndex(b => b.d + '/' + b.kind === v)), b = L.place[i]; return b ? [b.x + b.w / 2, b.y, 1.35 + (b.n * RH + 0.6) / 2] : [2, 0, 1]; }
      if (k === 'mid') { const p = P(d), q = P(n); return [(Math.min(p.x + p.w, q.x + q.w) + Math.max(p.x, q.x)) / 2, (p.y + p.l / 2 + q.y + q.l / 2) / 2, 0.6]; }
      if (k === 'st') { const q = G.stair(Number(v)); return [q[0] + STAIR_W / 2, q[1] + STAIR_D, SZ(Number(v))]; }
      const c = G.P('NET');
      return { cli: [G.cli[0] + 1.2, G.cli[1] + 1.5, 0.9], stairs: [L.sx + 2.7 + STAIR_W / 2, L.front + 1.6, 1], all: [L.right / 2, 2.4, 0.8], vip: G.vip, tun: [c.x + c.w / 2, c.y + c.l / 2, 3], arch: [P('R1').x + P('R1').w, P('R1').y + 2, 1], help: [L.right / 2, 0, 3] }[id] || [L.right / 2, 2.4, 0.6];
    };
    return G;
  }

  // --- Dessin des équipements ---
  function platform(g, G, S, d, v) {
    const p = G.P(d), D = S.devs[d], id = 'd:' + d, on = v('con:' + d, S.has('con:' + d) ? 1 : 0), x = p.x + p.w / 2, y = p.y + p.l / 2;
    slab(g, -300 + near(p.x, p.y), p.x, p.y, p.w, p.l, '', on > 0.5 ? '#1c2636' : '#171c29', id);
    const nm = S.names(d).find(q => v(q.k, q.on) > 0.5) || S.names(d)[0], name = nm ? nm.t : D.n, c = LOOK[D.k], top = { router: 0.7, switch: 0.5, pc: 1, srv: 1.35, net: 1.3 }[D.k];
    if (D.k === 'net') {
      [[-1.3, -0.9], [0.4, -0.7], [-0.6, 0.35]].forEach(([a, b]) => g.box(near(x + a, y + b), x + a, y + b, 0, 1.1, 1, top, c, { id }));
      g.tag(id, [x, y, 2.1], name, L37(S) ? 'opérateur' : 'tout le reste', 1.3); return;
    }
    const w = D.k === 'pc' || D.k === 'srv' ? 1.15 : D.k === 'switch' ? 1.7 : 1.7, l = D.k === 'pc' || D.k === 'srv' ? 1 : D.k === 'switch' ? Math.min(2.2, p.l - 1.2) : 1.4, bx = x - w / 2, by = y - l / 2 - (p.front && p.l < 4 ? 0.35 : p.front ? 0.45 : 0);
    if (D.k === 'pc') { // un écran sur son pied
      g.box(near(bx, by), bx + 0.1, by + 0.1, 0, 0.9, 0.8, 0.12, '#3a4152', { id });
      g.box(near(bx, by) + 0.1, bx + 0.45, by + 0.35, 0.12, 0.2, 0.3, 0.3, '#3a4152', { id });
      g.box(near(bx, by) + 0.2, bx, by + 0.42, 0.42, w, 0.16, 0.78, c, { id });
      g.raw(near(bx, by) + 0.3, g.poly(quad(bx + 0.1, by + 0.59, 0.52, w - 0.2, 0.58), D.n === 'Intrus' || D.rogue ? '#4a2a30' : '#0e1118', 1, 'stroke="#8c94a8" stroke-width="0.8"'));
    } else {
      g.box(near(bx, by), bx, by, 0, w, l, top, c, { id });
      if (D.k === 'srv') [0.35, 0.7, 1.05].forEach(z => g.line(near(bx, by) + 0.1, [[bx + 0.15, by + l + 0.01, z], [bx + w - 0.15, by + l + 0.01, z]], '#8fb8a0', 1.5, 0.7));
      else for (let i = 0; i < 4; i++) { const q = iso(bx + 0.3 + i * 0.34, by + l + 0.01, top * 0.5); g.raw(near(bx, by) + 0.1, `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.5" fill="${i ? '#8c94a8' : '#5ad1c0'}"/>`); }
    }
    if (L11(S) && D.k === 'switch') { // le drapeau du pont racine
      const o = v('root:' + d, S.has('root:' + d) ? 1 : 0), z = top + (1 - o) * 1.2;
      if (o > 0.02) { g.line(near(bx, by) + 1, [[bx + 0.3, by + 0.4, z], [bx + 0.3, by + 0.4, z + 1.25]], '#eef0f5', 2, o); g.raw(near(bx, by) + 1.1, g.poly([iso(bx + 0.3, by + 0.4, z + 1.25), iso(bx + 1.15, by + 0.4, z + 1.05), iso(bx + 0.3, by + 0.4, z + 0.8)], '#5ad1c0', o)); }
    }
    const ip = S.pips(d).find(q => v(q.k, q.on) > 0.5), root = L11(S) && v('root:' + d, S.has('root:' + d) ? 1 : 0) > 0.5;
    const small = D.k === 'pc' || D.k === 'srv' ? (ip ? bare(ip.t) : D.n === 'Petit switch' ? '' : D.v6 ? 'IPv6' : 'sans adresse') : root ? 'pont racine' : KIND[D.k];
    g.tag(id, [x, by + l / 2, D.k === 'pc' ? 1.65 : root ? 2.1 : top + 0.6], name, small, on > 0.5 ? 0.9 : 1.3);
  }
  const L37 = S => S.L.n === 37, L11 = S => S.L.n === 11;
  function card(g, G, S, d, n, v) {
    const key = `if:${d}/${n}`, o = v(key, S.has(key) ? 1 : 0);
    if (o <= 0.02 || S.kind(d) === 'net') return;
    const [x, y, s] = G.card(d, n), up = v(`up:${d}/${n}`, S.has(`up:${d}/${n}`) ? 1 : 0), er = v(`er:${d}/${n}`, S.has(`er:${d}/${n}`) ? 1 : 0), virt = !physical(n), z = (1 - o) * 1.2, w = 0.75, l = 0.7;
    const col = er > 0.5 ? '#8a3f46' : up > 0.5 ? (virt ? '#5d568f' : '#3d8f84') : '#3a4152';
    if (n.includes('.')) { const q = G.card(d, n.split('.')[0]); g.cable(near(x, y) - 0.8, [[q[0] + 0.4, q[1] + 0.6, 0.2], [q[0] + 0.4, y + 0.3, 0.2], [x + 0.4, y + 0.3, 0.2]], '#5d568f', 4, o, o); }
    g.box(near(x, y), x, y, z, w, l, virt ? 0.34 : 0.45, col, { o, id: key });
    const q = iso(x + 0.55, y + l + 0.01, z + 0.24);
    g.raw(near(x, y) + 0.1, `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.6" fill="${er > 0.5 ? '#ea6b6f' : up > 0.5 ? '#76d275' : '#8c94a8'}" fill-opacity="${o.toFixed(2)}"/>`);
    // Ce que le port sait faire de plus : verrou, bouclier, confiance
    const MK = { lk: ['#e3b765', 'verrou'], bg: ['#ea6b6f', 'BPDU Guard'], pf: ['#7fa3e8', 'PortFast'], tr: ['#76d275', 'fiable'] }, marks = [];
    Object.entries(MK).forEach(([k, [c, t]]) => { const m = v(`${k}:${d}/${n}`, S.has(`${k}:${d}/${n}`) ? 1 : 0); if (m > 0.02) { g.box(near(x, y) + 0.3 + marks.length * 0.1, x + 0.06 + marks.length * 0.24, y + 0.12, 0.46 + (1 - m) * 1, 0.2, 0.46, 0.3, c, { o: m, id: key }); if (m > 0.5) marks.push(t); } });
    const ip = S.ips(d, n).find(a => v(a.k, a.on) > 0.5), side1 = ['in', 'out'].find(w1 => v(`ns:${d}/${n}/${w1}`, S.has(`ns:${d}/${n}/${w1}`) ? 1 : 0) > 0.5);
    const small = er > 0.5 ? 'coupé (err-disabled)' : marks.length ? marks.join(', ') : side1 ? (side1 === 'in' ? 'inside' : 'outside') : ip ? (S.L.n === 32 ? ip.t : bare(ip.t)) : up > 0.5 ? '' : s === 'f' && physical(n) ? 'libre' : 'éteinte';
    g.tag(key, [x + 0.4, y + 0.6, z + (marks.length ? 1.25 : 0.95)], n, small, marks.length || side1 || er > 0.5 ? 1.25 : virt ? 1.4 : ip ? 1.7 : 2.4);
  }

  // --- Les câbles : gris, ou aux couleurs des VLAN qui y passent ---
  function wires(g, G, S, v) {
    S.wires.forEach(w => {
      const k = wireKey(w), t = v('wi:' + k, S.has('wi:' + k) ? 1 : 0), path = G.path(w), A = path[0], dep = near(A[0], A[1]) + 0.5;
      const live = (d, n) => (n === 'e' ? 1 : v(`up:${d}/${n}`, S.has(`up:${d}/${n}`) ? 1 : 0)), up = S.kind(w[0]) === 'net' ? live(w[2], w[3]) : S.kind(w[2]) === 'net' ? live(w[0], w[1]) : Math.min(live(w[0], w[1]), live(w[2], w[3]));
      if (t < 0.99) g.line(dep - 0.2, path, '#5b6b8c', 2, 0.5 * (1 - t), '3 7');
      if (t > 0.01) g.cable(dep, path, up > 0.5 ? '#5b6b8c' : '#333a4b', 6, t, Math.min(1, t * 2));
      const vs = S.vlansOf(k);
      vs.forEach((n, i) => { const o = v(`tv:${k}/${n}`, S.has(`tv:${k}/${n}`) ? 1 : 0); if (o < 0.02) return; const off = (i - (vs.length - 1) / 2) * 0.2; g.line(dep + 0.2 + i * 0.01, path.map(q => [q[0], q[1] + off, q[2] + 0.12]), hue(n), 3.2, o); });
      const lit = v('hl:' + k, 0); if (lit > 0.05) g.line(dep + 0.4, path.map(q => [q[0], q[1], q[2] + 0.1]), '#5ad1c0', 2.2, lit);
    });
    // Le port bloqué par Spanning Tree : une barrière en travers du câble
    S.list('bk:').forEach(k => { const o = v(k, S.has(k) ? 1 : 0); if (o < 0.02) return; const [d, ...m] = k.slice(3).split('/'), n = m.join('/'), q = G.port(d, n), dx = G.card(d, n)[2] === 'l' ? -0.75 : 0.75, x = q[0] + dx, y = q[1]; g.box(near(x, y) + 3, x - 0.08, y - 0.6, 0.35 + (1 - o) * 1, 0.16, 1.2, 0.2, '#ea6b6f', { o, id: 'if:' + d + '/' + n }); [-0.55, 0.43].forEach(e => g.box(near(x, y) + 2.9, x - 0.06, y + e, 0, 0.12, 0.12, 0.4, '#7d4448', { o })); g.tag('if:' + d + '/' + n + '#', [x, y, 1.05], 'bloqué', '', 0.95); });
    // Les liens réunis en un seul
    S.list('po:').forEach(k => { const o = v(k, S.has(k) ? 1 : 0), [d, n] = k.slice(3).split('/'); if (o < 0.02 || d !== 'SW1') return; const l = S.fact(k).l.map(p => G.port(d, p)), y = l.reduce((a, q) => a + q[1], 0) / l.length, x0 = l[0][0] + 0.1, o2 = S.wires.find(w => w[0] === d && w[1] === S.fact(k).l[0] || w[2] === d && w[3] === S.fact(k).l[0]), x1 = Math.max(G.port(o2[0], o2[1])[0], G.port(o2[2], o2[3])[0]) - 0.1; g.line(near(x0, y) + 4, [[x0, y, 0.35], [x0 + (x1 - x0) * o, y, 0.35]], '#9d8df1', 42, 0.24); g.tag('po:' + d + '/' + n, [(x0 + x1) / 2, y, 1.15], n, 'un seul lien', 0.9); });
  }

  // --- Les tableaux du fond ---
  function board(g, G, S, i, v) {
    const b = S.L.place[i], [x, y, z] = G.board(i), list = S.rows[i], used = [...new Set(list.map(r => r.s))], n = Math.max(b.n, used.length), H = n * RH + 0.62, id = `pn:${b.d}/${b.kind}`, lit = g.lit(id), d = -150 + i, w = Math.max(b.w, ...list.map(r => r.t.length * CH + 0.5));
    [0.2, w - 0.4].forEach(k => g.box(d - 2, x + k, y - 0.1, 0, 0.16, 0.12, z, '#2b3448', {}));
    g.raw(d, `<g ${g.attr(id)}>${g.poly(quad(x, y, z, w, H), '#0f131c', 0.97, `stroke="${lit > 0.05 ? '#5ad1c0' : '#4d5872'}" stroke-width="${lit > 0.05 ? 2 : 1.3}" stroke-linejoin="round"`)}${g.poly(quad(x, y, z + H - 0.42, w, 0.42), '#4d5872', 0.2)}</g>`);
    const nm = S.names(b.d).find(q => v(q.k, q.on) > 0.5), title = `${nm ? nm.t : S.devs[b.d].n} : ${TITLES[b.kind]}`;
    wall(g, d + 0.1, x + 0.16, y, z + H - 0.31, title, '#c9cfdd', 1, null, 10);
    let any = 0;
    list.forEach(r => {
      let a = v(r.k, S.has(r.k) ? 1 : 0); const Z = z + H - 0.42 - 0.31 - used.indexOf(r.s) * RH, hot = v('hl:' + r.k, 0), bad = v('no:' + r.k, 0), fresh = v('new:' + r.k, 0); any = Math.max(any, a);
      // Deux textes pour une même ligne : l'ancien s'efface avant que le nouveau n'arrive
      if (list.some(o => o !== r && o.s === r.s)) a = Math.max(0, a * 2 - 1);
      if (a <= 0.02) return;
      if (Math.max(hot, bad) > 0.05) g.raw(d + 0.05, g.poly(quad(x + 0.08, y, Z - 0.1, w - 0.16, RH - 0.03), bad > hot ? '#ea6b6f' : '#5ad1c0', 0.24 * Math.max(hot, bad)));
      let t = r.t;
      if (r.r && r.name) { const c = Math.round(v('pk:' + r.k, S.count(r.k))); if (c) t += `, ${c} vu${c > 1 ? 's' : ''}`; }
      const base = r.dim ? '#8c94a8' : r.bad ? '#f0a3a5' : r.h ? '#b9c2d6' : r.v && S.L.vlans && b.kind === 'vlan' ? hue(Number(r.v)) : '#dfe3ec';
      wall(g, d + 0.2, x + 0.18, y, Z, t, Math.max(hot, fresh) > 0.4 ? '#8fe6da' : base, a);
      if (!S.has(r.k) && S.had(r.k) && a < 0.98) g.line(d + 0.3, [[x + 0.18, y, Z + 0.11], [x + 0.18 + t.length * CH, y, Z + 0.11]], '#ea6b6f', 1.6, a);
    });
    if (any <= 0.02) wall(g, d + 0.2, x + 0.18, y, z + H - 0.42 - 0.31, { conf: 'rien d\'écrit', mac: 'vide', nat: 'aucune traduction', leases: 'aucune', acl: 'aucune règle', secure: 'désactivée', log: 'rien à signaler', nbr: 'aucun', cdp: 'aucun', start: 'vide' }[b.kind] || 'vide', '#8c94a8', 1);
    g.tag(id, [x + w / 2, y, z + H + 0.3], title, '', 99);
  }

  // --- Devant : le terminal, le câble console et l'escalier des modes ---
  function stairs(g, G, S, v) {
    const pos = v('tok', S.stepAt), con = Object.keys(S.L.pos).filter(d => v('con:' + d, S.has('con:' + d) ? 1 : 0) > 0.02);
    con.forEach(d => { const p = G.P(d), o = v('con:' + d, S.has('con:' + d) ? 1 : 0), a = [G.cli[0] + 1.6, G.cli[1] + 0.2, 0.1], x = clamp(p.x + p.w * 0.5, p.x + 0.5, p.x + p.w - 0.5), y = p.y + p.l; g.cable(near(a[0], a[1]) - 3, [a, [a[0], S.L.front - 0.55, 0.05], [x, S.L.front - 0.55, 0.05], [x, y, 0.05]], '#7fb2d9', 3.4, o, o); });
    const NAME = { user: 'mode utilisateur', exec: 'mode privilégié', conf: 'configuration' }, base = 'user exec conf'.split(' ');
    base.forEach((m, i) => step(g, G, i, C.PROMPT[m], NAME[m], 1, pos));
    if (S.steps3.length) step(g, G, 3, '', '', Math.max(...S.steps3.map(q => v(q.k, S.has(q.k) ? 1 : 0))), pos);
    S.steps3.forEach(q => { const o = v(q.k, S.has(q.k) ? 1 : 0); if (o > 0.02) label(g, G, 3, C.PROMPT[q.m], q.w, o, pos); });
    // Toi, sur ta marche
    const i0 = Math.floor(pos), i1 = Math.min(3, i0 + 1), f = pos - i0, A = G.stair(i0), B = G.stair(i1), x = A[0] + STAIR_W - 0.62, y = A[1] + (B[1] - A[1]) * f + 0.2, z = SZ(i0) + (SZ(i1) - SZ(i0)) * f + Math.sin(f * Math.PI) * 0.6;
    g.box(near(x, y) + 6, x, y, z, 0.48, 0.48, 0.5, '#5ad1c0', { id: 'stairs' });
    g.tag('stairs', [x + 0.24, y + 0.24, z + 1], 'toi', '', S.L.n < 4 ? 1 : 99);
  }
  function step(g, G, i, text, name, o, pos) {
    const [x, y] = G.stair(i), on = pos > i - 0.5, cur = Math.abs(pos - i) < 0.5;
    if (o < 0.02) return;
    g.box(near(x, y) + 4 - i, x, y, 0, STAIR_W, STAIR_D, Math.max(0.05, SZ(i) * o), cur ? '#2f6f68' : on ? '#2c3a52' : '#1d2433', { o: i === 3 ? o : 1, id: 'st:' + i });
    g.tag('st:' + i, [x + 1, y + 0.6, SZ(i) + 0.4], name || 'sous-mode', '', 99);
    if (text) label(g, G, i, text, name, o, pos);
  }
  function label(g, G, i, text, name, o, pos) {
    const [x, y] = G.stair(i), on = pos > i - 0.5, cur = Math.abs(pos - i) < 0.5, d = near(x, y) + 4.4 - i, z = SZ(i) - 0.34, w = name.length > 17 ? name.slice(0, 16) + '…' : name;
    wall(g, d, x + 0.14, y + STAIR_D + 0.01, z, text, cur ? '#eef0f5' : on ? '#b9c2d6' : '#7d869c', o, null, 11, cur);
    wall(g, d, x + 0.14 + (text.length + 1) * 0.206, y + STAIR_D + 0.01, z, w, cur ? '#8fe6da' : '#6f788e', o, null, 9.5);
  }

  // --- Ce qui filtre, ce qui relie, ce qui enveloppe ---
  function fences(g, G, S, v) {
    S.list('fence:').forEach(k => {
      const o = v(k, S.has(k) ? 1 : 0); if (o < 0.02) return;
      const { d, n, w, a } = S.fact(k), q = G.card(d, n), x = q[2] === 'l' ? q[0] + 0.98 : q[0] - 0.22, y0 = q[1] - 0.65, y1 = q[1] + 1.4, hit = v('hit:' + k, 0);
      g.glass(near(x, q[1]) + 2.4, [[x, y0, 0.02], [x, y1, 0.02], [x, y1, 0.1 + 1.45 * o], [x, y0, 0.1 + 1.45 * o]], hit > 0.3 ? '#ea6b6f' : '#e3b765', 'fence:' + d + '/' + n + '/' + w, o * (0.7 + 0.3 * hit));
      g.tag('fence:' + d + '/' + n + '/' + w, [x, y1 - 0.3, 1.95], `ACL ${a}`, w === 'in' ? 'en entrée' : 'en sortie', 1.05);
    });
    S.list('adj:').forEach(k => { const o = v(k, S.has(k) ? 1 : 0); if (o < 0.02) return; const f = S.fact(k), a = G.core(f.a), b = G.core(f.b), T = [[a[0], a[1], 0.8], [a[0], a[1], 1.9], [b[0], b[1], 1.9], [b[0], b[1], 0.8]]; g.line(55, T, '#76d275', 2, o, '6 5'); g.tag('adj', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2.2], 'voisins OSPF', 'aire ' + f.area, 1.1); });
    S.list('ar:').forEach(k => {
      const o = v(k, S.has(k) ? 1 : 0); if (o < 0.02) return; const { d, n, a } = S.fact(k), q = G.card(d, n), r = q[2] === 'r', x0 = r ? q[0] - 0.1 : q[0] - 1.35, w = 2.1, c = a ? '#e3b765' : '#5ad1c0';
      g.raw(-120, `<g opacity="${o.toFixed(2)}">${g.poly([iso(x0, q[1] - 0.35, 0.03), iso(x0 + w, q[1] - 0.35, 0.03), iso(x0 + w, q[1] + 1.15, 0.03), iso(x0, q[1] + 1.15, 0.03)], c, 0.2, `stroke="${c}" stroke-opacity="0.6" stroke-width="1.2"`)}</g>`);
      if (r || d === 'R2') g.floor(-119, x0 + 0.15, q[1] + 1.42, 0.04, 'aire ' + a, 11, c, o);
    });
    S.list('vip:').forEach(k => {
      const o = v(k, S.has(k) ? 1 : 0); if (o < 0.02 || !S.L.pos.R2) return; const [x, y, z] = G.vip, f = S.fact(k);
      g.box(70, x - 0.85, y - 0.7, z, 1.7, 1.4, 0.7, '#9d8df1', { o: 0.5 * o, id: 'vip', line: 1.6 });
      ['R1', 'R2'].forEach(d => { const a = v(`act:${f.g}/${d}`, S.has(`act:${f.g}/${d}`) ? 1 : 0), c = G.core(d); if (a > 0.02) g.line(69, [[x, y, z], [c[0], c[1], 0.9]], '#9d8df1', 3, a * o); });
      g.tag('vip', [x, y, z + 1.3], f.ip, 'passerelle virtuelle', 0.8);
    });
  }
  function tunnel(g, G, S, v) {
    if (S.L.n !== 37) return;
    const o = v('tun', S.has('tun') ? 1 : 0), a = G.core('R1'), b = G.core('R2'), T = [[a[0], a[1], 1.1], [a[0], a[1], 3.2], [b[0], b[1], 3.2], [b[0], b[1], 1.1]];
    if (o > 0.02) { g.line(60, T, '#9d8df1', 18, 0.2 * o, ''); g.line(60.1, T, '#9d8df1', 1.6, o); g.tag('tun', [(a[0] + b[0]) / 2 + 1.6, a[1], 3.75], 'tunnel', '10.255.0.0/30', 0.9); }
    arch(g, [a[0] + 1.9, a[1], 3.2], v('mtu', S.mtu), 'MTU annoncée', 'arch'); arch(g, [b[0] - 3.6, a[1], 3.2], S.path, 'ce qui passe', 'path');
  }
  // Un gabarit autour du tuyau : plus la MTU est petite, plus il est serré
  function arch(g, c, m, name, id) {
    const h = gauge(m), col = m > 1400 ? '#8fa3c8' : '#e3b765';
    const q = (k, z) => iso(c[0], c[1] + k * h, c[2] + z * h);
    g.raw(61, `<g ${g.attr(id)}><path d="M${[q(-1, -1), q(-1, 1), q(1, 1), q(1, -1)].map(p => p.map(n => n.toFixed(1)).join(' ')).join('L')}Z" fill="none" stroke="${col}" stroke-width="4" stroke-linejoin="round"/></g>`);
    g.tag(id, [c[0], c[1], c[2] + h + 0.45], `${Math.round(m)} octets`, name, 1);
  }
  const gauge = m => 0.3 + (m - 1300) / 200 * 0.42;

  // --- Les paquets ---
  const TONE = { ok: '#5ad1c0', bad: '#ea6b6f', warm: '#e3b765' };
  function packets(g, film, T) {
    film.pk.forEach(p => {
      if (T < p.t0 || T >= p.t1) return;
      const t = ease((T - p.t0) / (p.t1 - p.t0)), q = along(p.path, t), c = TONE[p.tone] || TONE.ok, big = p.size ? gauge(clamp(p.size, 1300, 1600)) * 1.7 : 0, s = big || 0.62, H = big ? big * 0.8 : 0.34;
      if (p.path.length > 1) { const tail = []; for (let i = 0; i <= 8; i++) tail.push(along(p.path, clamp(t - i * 0.025))); g.line(890, tail, c, 3, 0.35); }
      const z = big ? q[2] - H / 2 : q[2];
      g.box(900, q[0] - s / 2, q[1] - 0.24, z, s, big ? 0.6 : 0.48, H, tint(c, 0.8), { line: 1.6 });
      g.line(900.1, [[q[0] - s / 2, q[1] + (big ? 0.36 : 0.24), z + H], [q[0], q[1] + (big ? 0.36 : 0.24), z + H * 0.45], [q[0] + s / 2, q[1] + (big ? 0.36 : 0.24), z + H]], '#eef0f5', 1.4, 0.9);
      if (p.outer) g.box(901, q[0] - s / 2 - 0.2, q[1] - 0.4, z - 0.1, s + 0.4, 0.8, H + 0.28, '#9d8df1', { o: 0.42, line: 1.8 });
      if (p.v) { const k = iso(q[0] - 0.1, q[1] + 0.26, z + H / 2); g.raw(902, `<circle cx="${k[0].toFixed(1)}" cy="${k[1].toFixed(1)}" r="5.5" fill="${hue(p.v)}" stroke="#0b0d14" stroke-width="1"/>`); }
      if (p.label) g.msgs.push([[q[0], q[1], q[2] + 0.5], p.label, p.tone]);
    });
  }
  // Le tableau de passage : l'aide « ? », une fiche de rappel, une comparaison
  function extra(g, G, film, v) {
    film.boards.forEach((b, i) => {
      const o = v('bd:' + i, 0); if (o <= 0.02) return;
      const w = Math.max(b.title.length * 0.93, ...b.rows.map(r => r.t.length)) * CH + 0.62, H = b.rows.length * RH + 0.62, [x, y, z] = G.extra(w), id = 'bd';
      g.raw(300, `<g ${g.attr(id)} opacity="${o.toFixed(2)}">${g.poly(quad(x, y, z, w, H), '#121826', 0.98, 'stroke="#5ad1c0" stroke-width="1.5" stroke-linejoin="round"')}${g.poly(quad(x, y, z + H - 0.42, w, 0.42), '#5ad1c0', 0.12)}</g>`);
      wall(g, 301, x + 0.16, y, z + H - 0.31, b.title, '#8fe6da', o, null, 10);
      b.rows.forEach((r, k) => { const a = v(`bd:${i}/${k}`, 1) * o, Z = z + H - 0.73 - k * RH, hot = v(`bh:${i}/${k}`, 0); if (hot > 0.05) g.raw(300.5, g.poly(quad(x + 0.08, y, Z - 0.1, w - 0.16, RH - 0.03), r.tone === 'bad' ? '#ea6b6f' : '#5ad1c0', 0.24 * hot * o)); wall(g, 302, x + 0.18, y, Z, r.t, r.tone === 'bad' ? '#f0a3a5' : r.tone === 'ok' ? '#8fe6da' : r.tone === 'dim' ? '#8c94a8' : '#dfe3ec', a); });
      if (o > 0.5) g.tag(id, [x + w / 2, y, z + H + 0.3], b.title, '', 99);
    });
  }

  function draw(g, film, T) {
    const G = film.geo, S = film.world, v = (k, d) => film.val(k, T, d);
    laptop(g, G.cli[0], G.cli[1], v);
    stairs(g, G, S, v);
    S.L.place.forEach((b, i) => board(g, G, S, i, v));
    Object.keys(S.L.pos).forEach(d => { platform(g, G, S, d, v); S.union[d].forEach(n => { if (n !== 'e') card(g, G, S, d, n, v); }); });
    wires(g, G, S, v); fences(g, G, S, v); tunnel(g, G, S, v);
    S.list('dbg:').forEach(k => { const o = v(k, S.has(k) ? 1 : 0); if (o < 0.02) return; const c = G.core(k.slice(4)), s = iso(c[0], c[1], 1.3), r = 22; g.raw(950, `<g opacity="${o.toFixed(2)}" ${g.attr('dbg')}><circle cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="${r}" fill="#5ad1c0" fill-opacity="0.08" stroke="#c9cfdd" stroke-width="3"/><line x1="${(s[0] + r * 0.7).toFixed(1)}" y1="${(s[1] + r * 0.7).toFixed(1)}" x2="${(s[0] + r * 1.5).toFixed(1)}" y2="${(s[1] + r * 1.5).toFixed(1)}" stroke="#c9cfdd" stroke-width="5" stroke-linecap="round"/></g>`); g.tag('dbg', [c[0], c[1], 2.6], 'debug actif', '', 0.95); });
    packets(g, film, T);
    extra(g, G, film, v);
  }

  function view(film) {
    const G = film.geo, L = G.L, pts = [iso(G.cli[0] - 0.4, G.cli[1] + 3, 0), iso(G.cli[0] - 0.4, G.cli[1], 2.4), iso(G.stair(0)[0], G.stair(0)[1] + STAIR_D, -0.1), iso(G.stair(0)[0] + STAIR_W, G.stair(0)[1] + STAIR_D, -0.1)];
    Object.values(L.pos).forEach(p => pts.push(iso(p.x, p.y + p.l, -0.5), iso(p.x + p.w, p.y + p.l, -0.5), iso(p.x + p.w, p.y, 2), iso(p.x, p.y, 2)));
    L.place.forEach((b, i) => { const used = Math.max(b.n, new Set(film.world.rows[i].map(r => r.s)).size); pts.push(iso(b.x, b.y, 1.35 + used * RH + 0.9), iso(b.x + b.w, b.y, 1.35 + used * RH + 0.9), iso(b.x + b.w, b.y, 1.35)); });
    film.boards.forEach(b => { const w = Math.max(b.title.length * 0.93, ...b.rows.map(r => r.t.length)) * CH + 0.62, [x, y, z] = G.extra(w), H = b.rows.length * RH + 1; pts.push(iso(x, y, z), iso(x + w, y, z + H), iso(x, y, z + H), iso(x + w, y, z)); });
    if (L.n === 28) pts.push(iso(G.vip[0], G.vip[1], 4.4));
    if (L.n === 37) pts.push(iso(G.core('R1')[0], G.core('R1')[1], 4.8), iso(G.core('R2')[0], G.core('R2')[1], 4.4));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 24, Math.min(...ys) - 18], max: [Math.max(...xs) + 24, Math.max(...ys) + 14] };
  }

  // --- Le monde d'un film : tout ce qui existe avant, pendant ou après ---
  function world(L0, before, snaps, after) {
    const all = [before, ...snaps, after], L = { ...L0, hide: {} };
    Object.entries(L0.common).forEach(([d, set]) => { const s = all.map(S => new Set(confLines(S.devs[d], 'conf:' + d).map(l => l.k))); L.hide[d] = new Set([...set].filter(k => s.every(q => q.has(k)))); });
    const S = { L, keys: new Set(), devs: after.devs, con: after.con.d, union: {}, wires: [], rows: [] }, F = s => facts(s, L), end = F(after), start = F(before), data = new Map();
    S.at = [start, ...snaps.map(F), end];
    S.at.forEach(f => f.forEach((d, k) => { S.keys.add(k); data.set(k, d); }));
    S.facts = F; S.now = end; S.fact = k => data.get(k); S.has = k => end.has(k); S.had = k => start.has(k); S.start = start;
    const keys = [...S.keys], cache = {};
    S.list = p => cache[p] || (cache[p] = keys.filter(k => k.startsWith(p)));
    S.kind = d => after.devs[d].k;
    Object.keys(after.devs).forEach(d => { S.union[d] = [...new Set(all.flatMap(s => N.ifNames(s.devs[d])))]; });
    all.forEach(s => s.wires.forEach(w => { const i = S.wires.findIndex(q => wireKey(q) === wireKey(w)); if (i < 0) S.wires.push(w); }));
    const pick = p => S.list(p).map(k => ({ k, t: k.slice(p.length), on: end.has(k) ? 1 : 0 })).sort((a, b) => b.on - a.on), memo = {}, once = p => memo[p] || (memo[p] = pick(p));
    S.names = d => once(`nm:${d}/`); S.pips = d => once(`pip:${d}/`); S.ips = (d, n) => once(`ip:${d}/${n}/`); S.vlansOf = k => S.list(`tv:${k}/`).map(q => Number(q.slice(k.length + 4))).sort((a, b) => a - b);
    S.steps3 = S.list('md:').map(k => ({ k, ...data.get(k) }));
    S.stepAt = stepsOf(after).length - 1; S.stepWas = stepsOf(before).length - 1;
    S.rows = L.boards.map(([d, kind]) => { const seen = new Map(); all.slice().reverse().forEach(s => shown(L, kind, rows(s, L, d, kind)).forEach(r => { if (!seen.has(r.k)) seen.set(r.k, r); })); return order([...seen.values()], all.map(s => shown(L, kind, rows(s, L, d, kind)).map(r => r.k))); });
    const num = s => { const o = {}; L.boards.filter(b => b[1] === 'acl').forEach(([d]) => rows(s, L, d, 'acl').forEach(r => { if (r.r) o[r.k] = r.r.n || 0; })); return o; };
    S.counts = num; S.n1 = num(after); S.count = k => S.n1[k] || 0;
    S.mtu = mtuOf(after); S.path = after.path || 1500;
    return S;
  }
  const mtuOf = s => { const t = ((s.devs.R1 || {}).ifs || {}).Tu0; return t ? t.mtu || 1476 : 1500; };
  // Les lignes retirées restent à leur place dans le tableau, entre leurs anciennes voisines
  function order(list, seqs) {
    const out = seqs[seqs.length - 1].slice(); seqs.forEach(q => q.forEach((k, i) => { if (out.includes(k)) return; let at = -1; for (let j = i - 1; j >= 0 && at < 0; j--) at = out.indexOf(q[j]); out.splice(at + 1, 0, k); }));
    const pos = new Map(out.map((k, i) => [k, i])); return list.sort((a, b) => pos.get(a.k) - pos.get(b.k));
  }

  return { plan, geometry, world, facts, draw, view, rows, stepsOf, wireKey, mtuOf, hue, TITLES, MODES, KIND, ROLE, ruleShort, RH, CH, SZ, physical };
})();
