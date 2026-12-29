// États de la scène vivante Cisco. START décrit le réseau au début de chaque leçon ; la suite est calculée par le simulateur
// (public/js/scene-cisco-*.js). PATCH : ce qui change sans qu'une commande soit tapée (un poste démarre, un câble tombe...).
// Les sorties des leçons viennent aussi du simulateur (`outputs`) : aucun équipement Cisco n'était disponible.
// Après une modification : `node tools/course-build.js cisco` (quelques secondes, sans bac à sable).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({ console });
['net', 'sim', 'show'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', `scene-cisco-${f}.js`), 'utf8'), ctx));
const Sim = vm.runInContext('CiscoSim', ctx), Net = vm.runInContext('CiscoNet', ctx);

// --- De quoi décrire un réseau en peu de mots ---
const ifs = (l, sw) => Object.fromEntries(l.map(([n, o]) => [n, { ...(sw && !/^Vl/.test(n) ? { sw: {} } : {}), ...(o || {}) }]));
const R = (n, l, o = {}) => ({ k: 'router', n, mac: { R1: '0011.2233.44', R2: '0011.2233.55', R3: '0011.2233.66', FAI: '0011.2233.77' }[n] || '0011.2233.88', ifs: ifs(l), ...o });
const W = (n, l, o = {}) => ({ k: 'switch', n, mac: { SW1: '00aa.bb01.1000', SW2: '00aa.bb02.2000', SW3: '00aa.bb03.3000', SW4: '00aa.bb00.4000' }[n] || '00aa.bb09.9000', ifs: ifs(l, true), ...o });
const PC = (n, last, ip, gw, o = {}) => ({ k: 'pc', n, mac: '0050.7966.68' + last, ...(ip ? { ip } : {}), ...(gw ? { gw } : {}), ifs: { e: {} }, ...o });
const SRV = (n, last, ip, gw, o = {}) => ({ k: 'srv', n, mac: '0050.7966.69' + last, ip, ...(gw ? { gw } : {}), ifs: { e: {} }, ...o });
const NET = (n, nx, ip, peers) => ({ k: 'net', n, peers, ifs: { [nx]: { ip } }, mac: '0011.2233.77' });
const acc = (v, o) => ({ sw: { m: 'access', ...(v > 1 ? { v } : {}) }, ...(o || {}) }), trk = (s, o) => ({ sw: { m: 'trunk', ...(s || {}) }, ...(o || {}) });
const con = (d, m, x) => ({ d, m, ...(x ? { x } : { x: {} }) });
const def = (via) => [{ net: '0.0.0.0', p: 0, via }];
const learned = (l) => l.map(([mac, v, p]) => ({ mac, v, p }));
const M = i => '0050.7966.68' + i;

// Le réseau le plus courant : LAN 192.168.1.0/24, R1, R2, puis 172.16.0.0/16
const wan = ({ r1 = {}, r2 = {}, c = con('R1', 'exec'), extra = {}, wires = [], g0 = {}, g1 = {}, more = [] } = {}) => ({
  con: c,
  devs: {
    PC1: PC('PC1', '00', '192.168.1.21/24', '192.168.1.1'), PC2: PC('PC2', '01', '192.168.1.50/24', '192.168.1.1'),
    SW1: W('SW1', [['Fa0/1'], ['Fa0/2'], ['Fa0/24']]),
    R1: R('R1', [['Gi0/0', { ip: '192.168.1.1/24', ...g0 }], ['Gi0/1', { ip: '10.0.0.1/30', ...g1 }], ...more], r1),
    R2: R('R2', [['Gi0/0', { ip: '172.16.0.1/16' }], ['Gi0/1', { ip: '10.0.0.2/30' }]], { rt: [{ net: '192.168.1.0', p: 24, via: '10.0.0.1' }], ...r2 }),
    SRV: SRV('SRV', '10', '172.16.0.10/16', '172.16.0.1', { web: 1 }), ...extra
  },
  wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['SW1', 'Fa0/24', 'R1', 'Gi0/0'], ['R1', 'Gi0/1', 'R2', 'Gi0/1'], ['R2', 'Gi0/0', 'SRV', 'e'], ...wires]
});
const ospf1 = { id: 1, rid: '1.1.1.1', nets: [{ net: '192.168.1.0', wild: '0.0.0.255', area: 0 }, { net: '10.0.0.0', wild: '0.0.0.3', area: 0 }], pas: ['Gi0/0'] };
const ospf2 = a => ({ id: 1, rid: '2.2.2.2', nets: [{ net: '10.0.0.0', wild: '0.0.0.3', area: 0 }, { net: '172.16.0.0', wild: '0.0.255.255', area: a }], pas: ['Gi0/0'] });
const alone = (n, o = {}, m = 'exec') => ({ con: con('R1', m), devs: { R1: { ...R('R1', [['Gi0/0', { off: 1 }], ['Gi0/1', { off: 1 }]]), n, ...o } }, wires: [] });
// Sortie vers Internet
const isp = (o = {}, g = [{}, {}], m = 'conf') => ({
  con: con('R1', m),
  devs: { PC1: PC('PC1', '00', '192.168.1.21/24', '192.168.1.1'), PC2: PC('PC2', '01', '192.168.1.22/24', '192.168.1.1'), SW1: W('SW1', [['Fa0/1'], ['Fa0/2'], ['Fa0/24']]), R1: R('R1', [['Gi0/0', { ip: '192.168.1.1/24', ...g[0] }], ['Gi0/1', { ip: '203.0.113.1/30', ...g[1] }]], o), NET: { ...NET('Internet', 'Gi0/0', '203.0.113.2/30', ['8.8.8.8', '93.184.216.34']), web: 1 } },
  wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['SW1', 'Fa0/24', 'R1', 'Gi0/0'], ['R1', 'Gi0/1', 'NET', 'Gi0/0']]
});
const VL = { 10: 'COMPTA', 20: 'SERVEURS' };
const ring = () => ({
  con: con('SW1', 'exec'),
  devs: { SW1: W('SW1', [['Gi0/2'], ['Gi0/3'], ['Gi1/0']]), SW2: W('SW2', [['Gi0/1'], ['Gi0/2']]), SW3: W('SW3', [['Gi0/1'], ['Gi0/2']]), SW4: W('SW4', [['Gi0/1'], ['Gi0/2']]), PC1: PC('PC1', '00', '192.168.1.21/24', '192.168.1.1') },
  wires: [['SW1', 'Gi0/3', 'SW2', 'Gi0/1'], ['SW1', 'Gi1/0', 'SW3', 'Gi0/1'], ['SW2', 'Gi0/2', 'SW4', 'Gi0/1'], ['SW3', 'Gi0/2', 'SW4', 'Gi0/2'], ['PC1', 'e', 'SW1', 'Gi0/2']]
});
const access = (o = {}, m = 'conf', d = 'SW1', ports = {}) => ({
  con: con(d, m),
  devs: {
    PC5: PC('PC5', '05', '192.168.10.21/24', '192.168.10.1'), PC7: PC('PC7', '07', '192.168.10.37/24', '192.168.10.1'),
    SW1: W('SW1', [['Fa0/5', acc(10, ports.a)], ['Fa0/7', acc(10, ports.b)], ['Gi0/1', acc(10)]], { vl: { 10: 'POSTES' }, ...o }),
    R1: R('R1', [['Gi0/0', { ip: '192.168.10.1/24' }], ['Gi0/1', { off: 1 }]])
  },
  wires: [['PC5', 'e', 'SW1', 'Fa0/5'], ['PC7', 'e', 'SW1', 'Fa0/7'], ['SW1', 'Gi0/1', 'R1', 'Gi0/0']]
});
const BIND = [{ mac: M('05'), ip: '192.168.10.21', t: 84012, v: 10, p: 'Fa0/5' }, { mac: M('07'), ip: '192.168.10.37', t: 85530, v: 10, p: 'Fa0/7' }];

const START = {
  1: () => alone('R1', {}, 'user'),
  2: () => alone('R1'),
  3: () => alone('Router', {}, 'conf'),
  4: () => { const s = alone('R1', { sec: 1, lines: { con: { pw: 'Console-2026', login: 'login' } } }); s.devs.R1.st = { ...R('R1', [['Gi0/0', { off: 1 }], ['Gi0/1', { off: 1 }]]) }; return s; },
  5: () => { const s = wan({ c: con('R1', 'conf') }); s.devs.R1.ifs = { 'Gi0/0': { off: 1 }, 'Gi0/1': { off: 1 } }; return s; },
  6: () => { const s = wan({ more: [['Se0/0/0', { off: 1 }]] }); s.wires[3][4] = 1; return s; },
  7: () => ({ con: con('SW1', 'exec'), devs: { SW1: W('SW1', [['Fa0/1'], ['Fa0/2'], ['Fa0/3'], ['Fa0/4']], { tab: learned([[M('00'), 1, 'Fa0/1'], [M('01'), 1, 'Fa0/2']]) }), PC1: PC('PC1', '00', '192.168.1.21/24'), PC2: PC('PC2', '01', '192.168.1.22/24'), PC3: PC('PC3', '02', '192.168.1.23/24') }, wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['PC3', 'e', 'SW1', 'Fa0/3']] }),
  8: () => ({ con: con('SW1', 'conf'), devs: { SW1: W('SW1', [['Fa0/1'], ['Fa0/2'], ['Fa0/3'], ['Fa0/4'], ['Gi0/1']]), PC1: PC('PC1', '00', '192.168.1.21/24'), PC2: PC('PC2', '01', '192.168.1.22/24'), PC3: PC('PC3', '02', '192.168.1.23/24') }, wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['PC3', 'e', 'SW1', 'Fa0/3']] }),
  9: () => ({
    con: con('SW1', 'conf'),
    devs: {
      PC1: PC('PC1', '00', '192.168.10.11/24'), PC2: PC('PC2', '01', '192.168.20.11/24'), PC3: PC('PC3', '02', '192.168.10.12/24'), PC4: PC('PC4', '03', '192.168.20.12/24'),
      SW1: W('SW1', [['Fa0/1', acc(10)], ['Fa0/2', acc(20)], ['Gi0/1', { sw: { m: 'access' } }]], { vl: { ...VL, 30: 'INVITES', 99: 'NATIF' } }), SW2: W('SW2', [['Fa0/1', acc(10)], ['Fa0/2', acc(20)], ['Gi0/1', trk({ allow: [10, 20], nat: 99 })]], { vl: { ...VL, 30: 'INVITES', 99: 'NATIF' } })
    },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['SW1', 'Gi0/1', 'SW2', 'Gi0/1'], ['SW2', 'Fa0/1', 'PC3', 'e'], ['SW2', 'Fa0/2', 'PC4', 'e']]
  }),
  10: () => ({
    con: con('R1', 'conf'),
    devs: { PC1: PC('PC1', '00', '192.168.10.21/24', '192.168.10.1'), PC2: PC('PC2', '01', '192.168.20.21/24', '192.168.20.1'), SW1: W('SW1', [['Fa0/1', acc(10)], ['Fa0/2', acc(20)], ['Gi0/1', trk()]], { vl: VL }), R1: R('R1', [['Gi0/0'], ['Gi0/1', { off: 1 }]]) },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['SW1', 'Gi0/1', 'R1', 'Gi0/0']]
  }),
  11: ring,
  12: () => ({
    con: con('SW1', 'conf'), devs: { SW1: W('SW1', [['Fa0/1'], ['Gi0/1'], ['Gi0/2']], { vl: VL }), SW2: W('SW2', [['Fa0/1'], ['Gi0/1', { ch: { n: 1, m: 'active' }, sw: { m: 'trunk' } }], ['Gi0/2', { ch: { n: 1, m: 'active' }, sw: { m: 'trunk' } }], ['Po1', trk()]], { vl: VL }), PC1: PC('PC1', '00', '192.168.1.21/24'), PC2: PC('PC2', '01', '192.168.1.22/24') },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['SW1', 'Gi0/1', 'SW2', 'Gi0/1'], ['SW1', 'Gi0/2', 'SW2', 'Gi0/2'], ['SW2', 'Fa0/1', 'PC2', 'e']]
  }),
  13: () => wan(),
  14: () => wan({ c: con('R1', 'conf'), more: [['Se0/0/0', { off: 1 }]] }),
  15: () => isp({ pat: { list: '1', dev: 'Gi0/1' }, acl: { 1: { t: 'standard', r: [{ a: 'permit', src: '192.168.1.0', sw: '0.0.0.255', s: 10 }] } } }, [{ side: 'in' }, { side: 'out' }]),
  16: () => {
    const s = wan({ r1: { rt: [{ net: '172.16.0.0', p: 16, via: '10.0.0.2' }], ospf: { id: 1, rid: '1.1.1.1', nets: [{ net: '10.0.0.0', wild: '0.255.255.255', area: 0 }] } }, r2: { ospf: ospf2(0), rt: [{ net: '192.168.1.0', p: 24, via: '10.0.0.1' }] }, more: [['Gi0/2', { ip: '10.1.0.1/30' }]] });
    s.devs.R2.ifs['Gi0/2'] = { ip: '10.2.0.2/30' }; s.devs.R3 = R('R3', [['Gi0/0', { ip: '10.2.0.1/30' }], ['Gi0/1', { ip: '10.1.0.2/30' }]], { rt: [{ net: '192.168.1.0', p: 24, via: '10.1.0.1' }, { net: '172.16.0.0', p: 16, via: '10.2.0.2' }] });
    s.devs.R2.rt.push({ net: '192.168.1.0', p: 24, via: '10.2.0.1', ad: 200 });
    s.wires.push(['R1', 'Gi0/2', 'R3', 'Gi0/1'], ['R3', 'Gi0/0', 'R2', 'Gi0/2']); return s;
  },
  17: () => ({
    con: con('R1', 'conf'),
    devs: { R1: R('R1', [['Gi0/0', { ip: '192.168.1.1/24' }], ['Gi0/1', { off: 1 }]]), R2: R('R2', [['Gi0/0', { ip: '192.168.1.2/24' }], ['Gi0/1', { ip: '10.0.0.1/30' }]], { rip: { v: 2, noauto: 1, nets: ['192.168.1.0', '10.0.0.0'] } }), R3: R('R3', [['Gi0/0', { ip: '172.16.0.1/16' }], ['Gi0/1', { ip: '10.0.0.2/30' }]], { rip: { v: 2, noauto: 1, nets: ['10.0.0.0', '172.16.0.0'] } }), SRV: SRV('SRV', '10', '172.16.0.10/16', '172.16.0.1', { web: 1 }) },
    wires: [['R1', 'Gi0/0', 'R2', 'Gi0/0'], ['R2', 'Gi0/1', 'R3', 'Gi0/1'], ['R3', 'Gi0/0', 'SRV', 'e']]
  }),
  18: () => { const s = wan({ c: con('R1', 'conf'), r2: { ospf: { ...ospf2(0), nets: [...ospf2(0).nets, { net: '10.1.0.0', wild: '0.0.0.3', area: 0 }] }, rt: [] } }); s.devs.R2.ifs['Lo0'] = { ip: '10.1.0.1/30' }; return s; },
  19: () => wan({ r1: { ospf: ospf1 }, r2: { ospf: ospf2(0), rt: [] } }),
  20: () => { const s = wan({ c: con('R1', 'conf') }); ['PC1', 'PC2'].forEach(p => { delete s.devs[p].ip; delete s.devs[p].gw; }); return { con: s.con, devs: { PC1: s.devs.PC1, PC2: s.devs.PC2, SW1: s.devs.SW1, R1: R('R1', [['Gi0/0', { ip: '192.168.1.1/24' }], ['Gi0/1', { off: 1 }]]) }, wires: s.wires.slice(0, 3) }; },
  21: () => isp({ rt: def('203.0.113.2') }),
  22: () => wan({ c: con('R1', 'conf'), r1: { rt: [{ net: '172.16.0.0', p: 16, via: '10.0.0.2' }] } }),
  23: () => ({
    con: con('R1', 'conf'),
    devs: { PC1: PC('PC1', '00', '192.168.1.21/24', '192.168.1.1'), PC2: PC('PC2', '01', '192.168.1.50/24', '192.168.1.1'), SW1: W('SW1', [['Fa0/1'], ['Fa0/2'], ['Fa0/24']]), R1: R('R1', [['Gi0/0', { ip: '192.168.1.1/24' }], ['Gi0/1', { ip: '10.0.0.1/24' }]]), SW2: W('SW2', [['Fa0/1'], ['Fa0/2'], ['Fa0/24']]), WEB: SRV('WEB', '10', '10.0.0.10/24', '10.0.0.1', { web: 1 }), DNS: SRV('DNS', '20', '10.0.0.20/24', '10.0.0.1') },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['SW1', 'Fa0/24', 'R1', 'Gi0/0'], ['R1', 'Gi0/1', 'SW2', 'Fa0/24'], ['SW2', 'Fa0/1', 'WEB', 'e'], ['SW2', 'Fa0/2', 'DNS', 'e']]
  }),
  24: () => { const s = START[20](); s.con = con('R1', 'conf'); s.devs.PC1 = PC('PC1', '00', '192.168.1.21/24', '192.168.1.1'); s.devs.PC2 = PC('PC2', '01', '192.168.1.50/24', '192.168.1.1'); s.devs.R1.sec = 1; s.devs.R1.lines = { vty: { pw: 'Vty-2026', login: 'login' } }; return s; },
  25: () => ({ con: con('SW1', 'conf'), devs: { SW1: W('SW1', [['Fa0/1'], ['Fa0/2'], ['Fa0/3']]), PC1: PC('PC1', '00', '192.168.1.21/24'), PC2: PC('PC2', '01', '192.168.1.22/24'), PIRATE: PC('Intrus', '66', '192.168.1.66/24') }, wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2']] }),
  26: () => { const s = wan({ r1: { rt: [{ net: '172.16.0.0', p: 16, via: '10.0.0.2' }], lldp: 1 } }); s.devs.SW1.lldp = 1; s.devs.SW1.ifs.Vl1 = { ip: '192.168.1.2/24' }; return s; },
  27: () => ({
    con: con('R1', 'conf'),
    devs: { PC1: PC('PC1', '00', '192.168.10.21/24', '192.168.10.1'), PC2: PC('PC2', '01', '192.168.10.22/24', '192.168.10.1'), SW1: W('SW1', [['Fa0/1'], ['Fa0/2'], ['Fa0/24']]), R1: R('R1', [['Gi0/0', { ip: '10.0.0.1/24' }], ['Gi0/1', { ip: '192.168.10.1/24' }]]), WEB: SRV('WEB', '10', '10.0.0.10/24', '10.0.0.1', { web: 1 }) },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['SW1', 'Fa0/24', 'R1', 'Gi0/1'], ['R1', 'Gi0/0', 'WEB', 'e']]
  }),
  28: () => ({
    con: con('R1', 'if', { if: 'Gi0/1' }), hs: { 1: 'R2' },
    devs: { PC1: PC('PC1', '00', '192.168.10.21/24', '192.168.10.1'), SW1: W('SW1', [['Fa0/1'], ['Gi0/1'], ['Gi0/2']]), R1: R('R1', [['Gi0/0', { ip: '10.0.0.2/24' }], ['Gi0/1', { ip: '192.168.10.2/24' }]]), R2: R('R2', [['Gi0/0', { ip: '10.0.0.3/24' }], ['Gi0/1', { ip: '192.168.10.3/24', hs: { 1: { ip: '192.168.10.1' } } }]]), SW2: W('SW2', [['Fa0/1'], ['Gi0/1'], ['Gi0/2']]), SRV: SRV('SRV', '10', '10.0.0.10/24', '10.0.0.2') },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['SW1', 'Gi0/1', 'R1', 'Gi0/1'], ['SW1', 'Gi0/2', 'R2', 'Gi0/1'], ['R1', 'Gi0/0', 'SW2', 'Gi0/1'], ['R2', 'Gi0/0', 'SW2', 'Gi0/2'], ['SW2', 'Fa0/1', 'SRV', 'e']]
  }),
  29: () => ({
    con: con('R1', 'conf'),
    devs: {
      PC1: PC('PC1', '00'), FAUX: PC('Faux DHCP', '66', '192.168.10.66/24', null, { rogue: { ip: '192.168.10.99', p: 24, gw: '192.168.10.66' } }),
      SW1: W('SW1', [['Fa0/1', acc(10)], ['Fa0/2', acc(10)], ['Gi0/24', acc(10)]], { vl: { 10: 'POSTES' } }), R1: R('R1', [['Gi0/0', { ip: '10.0.0.1/24' }], ['Gi0/1', { ip: '192.168.10.1/24' }]]),
      DHCP: SRV('DHCP', '10', '10.0.0.10/24', '10.0.0.1', { serve: { ip: '192.168.10.21', p: 24, gw: '192.168.10.1' } })
    },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['SW1', 'Gi0/24', 'R1', 'Gi0/1'], ['R1', 'Gi0/0', 'DHCP', 'e']]
  }),
  30: () => { const s = access({}); s.devs.PETIT = W('Petit switch', [['Fa0/1'], ['Fa0/2']]); return s; },
  31: () => ({
    con: con('R1', 'conf'),
    devs: { R1: R('R1', [['Gi0/0', { ip: '10.0.0.1/24' }], ['Gi0/1', { off: 1 }]]), SW1: W('SW1', [['Fa0/1'], ['Fa0/2'], ['Fa0/3'], ['Gi0/1']]), NTP: SRV('NTP', '05', '10.0.0.5/24', '10.0.0.1'), LOGS: SRV('Syslog', '06', '10.0.0.6/24', '10.0.0.1'), SUP: SRV('Supervision', '07', '10.0.0.7/24', '10.0.0.1') },
    wires: [['R1', 'Gi0/0', 'SW1', 'Gi0/1'], ['SW1', 'Fa0/1', 'NTP', 'e'], ['SW1', 'Fa0/2', 'LOGS', 'e'], ['SW1', 'Fa0/3', 'SUP', 'e']]
  }),
  32: () => ({
    con: con('R1', 'conf'),
    devs: { PC1: PC('PC1', '00', null, null, { v6: 1 }), SW1: W('SW1', [['Fa0/1'], ['Fa0/24']]), R1: R('R1', [['Gi0/0', { v6: ['2001:db8:ff::1/64'] }], ['Gi0/1', { off: 1 }]]), R2: R('R2', [['Gi0/0', { v6: ['2001:db8:ff::2/64'] }], ['Gi0/1', { off: 1 }]], { v6on: 1 }) },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['SW1', 'Fa0/24', 'R1', 'Gi0/1'], ['R1', 'Gi0/0', 'R2', 'Gi0/0']]
  }),
  33: () => ({
    con: con('SW1', 'conf'),
    devs: { ADMIN: PC('Admin', '09', '192.168.99.10/24', '192.168.99.254'), PC1: PC('PC1', '00', '192.168.10.21/24', '192.168.10.1'), SW1: W('SW1', [['Fa0/1', acc(99)], ['Gi0/1', trk()], ['Vl1', { off: 1 }]], { vl: {} }), R1: R('R1', [['Gi0/0', { ip: '192.168.10.1/24' }], ['Gi0/1'], ['Gi0/1.99', { vid: 99, ip: '192.168.99.254/24' }]]) },
    wires: [['ADMIN', 'e', 'SW1', 'Fa0/1'], ['SW1', 'Gi0/1', 'R1', 'Gi0/1'], ['R1', 'Gi0/0', 'PC1', 'e']]
  }),
  34: () => ({
    con: con('SW1', 'exec'),
    devs: {
      PC1: PC('PC1', '00', '192.168.10.11/24'), PC2: PC('PC2', '01', '192.168.20.11/24'),
      SW1: W('SW1', [['Fa0/1', acc(10)], ['Fa0/2', acc(20)], ['Gi0/1', trk()]], { vl: { ...VL, 30: 'INVITES' }, vtp: { m: 'Server', dom: 'PROD', rev: 38 } }),
      SW2: W('SW-OCCASION', [['Fa0/1'], ['Fa0/2'], ['Gi0/1', trk()]], { vl: { 50: 'ANCIEN', 60: 'LABO', 70: 'ESSAI' }, vtp: { m: 'Server', dom: 'PROD', rev: 52 } })
    },
    wires: [['PC1', 'e', 'SW1', 'Fa0/1'], ['PC2', 'e', 'SW1', 'Fa0/2'], ['SW1', 'Gi0/1', 'SW2', 'Gi0/1', 1]]
  }),
  35: () => access({ snoop: { on: 1, v: [10] }, bind: BIND }, 'exec'),
  36: () => { const s = wan({ r1: { ospf: ospf1 }, r2: { ospf: ospf2(1), rt: [] } }); s.devs.R2.ifs['Gi0/0'] = { ip: '172.16.0.1/24' }; s.devs.R2.ifs['Gi0/2'] = { ip: '172.16.1.1/24' }; s.devs.SRV.ip = '172.16.0.10/24'; s.devs.SRV2 = SRV('SRV2', '11', '172.16.1.10/24', '172.16.1.1'); s.wires.push(['R2', 'Gi0/2', 'SRV2', 'e']); return s; },
  37: () => ({
    con: con('R1', 'exec'), path: 1400,
    devs: { PC1: PC('PC1', '00', '192.168.1.21/24', '192.168.1.1'), R1: R('R1', [['Gi0/0', { ip: '192.168.1.1/24' }], ['Gi0/1', { ip: '203.0.113.1/30' }], ['Tu0', { ip: '10.255.0.1/30' }]], { rt: [{ net: '198.51.100.0', p: 30, via: '203.0.113.2' }, { net: '172.16.0.0', p: 16, via: '10.255.0.2' }] }), NET: { ...NET('Internet', 'Gi0/0', '203.0.113.2/30', []), ifs: { 'Gi0/0': { ip: '203.0.113.2/30' }, 'Gi0/1': { ip: '198.51.100.2/30' } } }, R2: R('R2', [['Gi0/0', { ip: '172.16.0.1/16' }], ['Gi0/1', { ip: '198.51.100.1/30' }], ['Tu0', { ip: '10.255.0.2/30' }]], { rt: [{ net: '192.168.1.0', p: 24, via: '10.255.0.1' }] }), WEB: SRV('WEB', '10', '172.16.0.10/16', '172.16.0.1', { web: 1 }) },
    wires: [['PC1', 'e', 'R1', 'Gi0/0'], ['R1', 'Gi0/1', 'NET', 'Gi0/0'], ['NET', 'Gi0/1', 'R2', 'Gi0/1'], ['R2', 'Gi0/0', 'WEB', 'e']]
  })
};

// Des échanges entre les postes, pour remplir une table ou un compteur
const play = (s, ...l) => l.reduce((q, line) => { const r = Sim.run(line, q); if (!r.sure) throw new Error(line + ' : ' + r.act.why); return r.state; }, s);
const count = (s, d, acl, ns) => { s.devs[d].acl[acl].r.forEach((r, i) => { r.n = ns[i]; }); return s; };
const PATCH = {
  '7-5': s => { s.devs.SW1.tab = learned([[M('00'), 1, 'Fa0/1'], [M('01'), 1, 'Fa0/2']]); return s; },
  '16-7': s => play(s, '(geste) débrancher R1 Gi0/1'),
  '20-8': s => play(s, 'PC1> ipconfig /renew', 'PC2> ipconfig /renew'),
  '21-8': s => { s = play(s, 'PC1> curl http://93.184.216.34', 'PC2> curl https://93.184.216.34'); s.devs.R1.xl[1].gp = s.devs.R1.xl[1].lp = 50235; return s; },
  '22-7': s => count(s, 'R1', 10, [12, 4, 30]),
  '23-8': s => count(s, 'R1', 110, [58, 31, 3, 204]),
  '27-8': s => count(s, 'R1', 'WEB-ONLY', [128, 52, 7]),
  '29-4': s => { s.con = con('SW1', 'conf'); s.wires.push(['FAUX', 'e', 'SW1', 'Fa0/2']); return s; },
  '30-5': s => { s.wires = s.wires.filter(w => w[0] !== 'PC5'); s.wires.push(['PETIT', 'Fa0/1', 'SW1', 'Fa0/5']); return Sim.settle(s); },
  '30-7': s => { s.wires = s.wires.filter(w => w[0] !== 'PETIT'); s.wires.push(['PC5', 'e', 'SW1', 'Fa0/5']); s.con = con('SW1', 'if', { if: 'Fa0/5' }); return s; },
  '35-7': s => { s.devs.SW1.logb = ['%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (Res) on Fa0/7, vlan 10.([0050.7966.6807/192.168.10.1/0050.7966.6805/192.168.10.21/12:04:31 UTC Tue Dec 29 2026])']; return s; },
  '34-4': s => { s.con = con('SW2', 'exec'); return s; },
  '36-6': s => { s.con = con('R2', 'ospf'); return s; }
};

const num = id => Number(id.split('-')[1]);
function walk(id, steps) {
  const n = num(id); let s = Sim.settle(START[n]()); const out = [];
  steps.forEach((step, i) => {
    let was = null; const p = PATCH[`${n}-${i + 1}`];
    if (p) { s = p(JSON.parse(JSON.stringify(s))); was = s; }
    if (!step.cmd) { out.push({ state: was ? { ...s, was } : s }); return; }
    const r = Sim.run(step.cmd, s);
    if (!r.sure) throw new Error(`${id} étape ${i + 1} : ${step.cmd} : ${r.act.why}`);
    s = r.state; out.push({ state: was ? { ...s, was } : s, out: r.out, act: r.act });
  });
  return out;
}
module.exports = { states: (id, steps) => walk(id, steps).map(x => x.state), outputs: (id, steps) => walk(id, steps).map(x => x.out), walk, Sim, Net, START };
