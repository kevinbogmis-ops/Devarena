// États de scène du module Réseau. On décrit les machines au début de chaque leçon ; la suite est calculée
// en jouant les commandes avec le petit réseau de la page (public/js/scene-net-sim.js).
// Usage : node tools/course-states.js reseau
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const box = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../public/js/scene-net-sim.js'), 'utf8'), box);
const Sim = vm.runInContext('NetSim', box);

const lo = (six = 1) => ({ n: 'lo', kind: 'lo', up: 1, ip: ['127.0.0.1/8', ...(six ? ['::1/128'] : [])] });
const veth = (n, ip, to, more) => ({ n, kind: 'veth', up: 1, ip: ip ? [ip] : [], to, ...more });

// Ta machine, sa passerelle, Internet
const PEERS = {
  dns: { id: 'dns', name: 'résolveur', ip: '192.168.65.7', ports: [53] },
  one: { id: 'one', name: 'one.one.one.one', ip: '1.1.1.1', ports: [53] },
  web: { id: 'web', name: 'example.com', ip: '104.20.23.154', also: ['172.66.147.243'], ports: [80, 443] }
};
const DNS = {
  'example.com': { A: ['104.20.23.154', '172.66.147.243'], AAAA: ['2606:4700:10::ac42:93f3', '2606:4700:10::6814:179a'], NS: ['hera.ns.cloudflare.com.', 'elliott.ns.cloudflare.com.'] },
  'gmail.com': { MX: ['30 alt3.gmail-smtp-in.l.google.com.', '10 alt1.gmail-smtp-in.l.google.com.', '5 gmail-smtp-in.l.google.com.', '20 alt2.gmail-smtp-in.l.google.com.', '40 alt4.gmail-smtp-in.l.google.com.'], TXT: ['"yahoo-verification-key=dKYwfVbaxatmcXiXy6LDAxMRirqpOq5tj98iJv9qWVk="', '"yahoo-verification-key=+eZwIPSgRxkAUzDtqT8Qhk+j4A1JF6V/wtGoyGTkELY="', '"_n365txknyxaxmmyyn7czzugzuiap479"'] },
  '1.1.1.1': { PTR: ['one.one.one.one.'] }
};
const poste = (peers = ['one', 'web'], at = 'if910', more = {}, mac = undefined) => ({
  topo: 'poste', here: 'poste', dns: DNS, files: [],
  hosts: [
    { id: 'poste', name: 'ta machine', kind: 'pc', dns: '192.168.65.7', names: [['127.0.0.1', 'localhost']], ifs: [lo(), veth('eth0', '172.17.0.3/16', 'gw/docker0', { at, mac })], routes: [{ to: 'default', via: '172.17.0.1', dev: 'eth0' }], ...more },
    { id: 'gw', name: 'passerelle', kind: 'router', fwd: 1, nat: 'wan', ifs: [veth('docker0', '172.17.0.1/16', 'poste/eth0'), { n: 'wan', kind: 'veth', up: 1, ip: [], to: 'web/in' }], routes: [{ to: 'default', dev: 'wan' }] },
    { id: 'web', name: 'Internet', kind: 'web', ifs: [{ n: 'in', up: 1, ip: [], to: 'gw/wan' }], peers: peers.map(p => PEERS[p]) }
  ]
});
// Une seule machine : un client, des ports, des serveurs
const local = (listen, more = {}, files = []) => ({ topo: 'local', here: 'poste', files, hosts: [{ id: 'poste', name: 'ta machine', kind: 'pc', ifs: [lo()], routes: [], listen, ...more }] });
// Le laboratoire : a - routeur r - b
const LAB = { va: 'fa:3b:ed:55:22:f6', ra: '2a:5e:10:93:c4:7b', rb: '4e:11:7d:20:9a:35', vb: '6a:c8:02:4f:e1:58' };
const lab = ({ def = 1, fwd = 1, mac = {}, ...more } = {}) => {
  const M = { ...LAB, ...mac }, { a = {}, r = {}, b = {} } = more;
  return {
    topo: 'lab', here: 'poste', files: [],
    hosts: [
      { id: 'a', name: 'a', kind: 'pc', ifs: [lo(0), veth('va', '10.0.1.2/24', 'r/ra', { mac: M.va, at: 'if6' })], routes: def ? [{ to: 'default', via: '10.0.1.1', dev: 'va' }] : [], ...a },
      { id: 'r', name: 'routeur r', kind: 'router', fwd, ifs: [lo(), veth('ra', '10.0.1.1/24', 'a/va', { mac: M.ra, at: 'if7' }), veth('rb', '10.0.2.1/24', 'b/vb', { mac: M.rb, at: 'if9' })], ...r },
      { id: 'b', name: 'b', kind: 'pc', ifs: [lo(0), veth('vb', '10.0.2.2/24', 'r/rb', { mac: M.vb, at: 'if8' })], routes: def ? [{ to: 'default', via: '10.0.2.1', dev: 'vb' }] : [], ...b }
    ]
  };
};
const web = { listen: [{ port: 8080, name: 'python3', addr: '10.0.2.2', app: 'files' }] };
const calc = a => ({ topo: 'bits', here: 'poste', files: [], hosts: [], calc: a });

const START = {
  1: poste(), 2: poste(['web'], 'if912', {}, 'ce:9c:dc:f5:3f:93'), 3: calc({ a: '192.168.1.10/24' }), 4: calc({ a: '192.168.1.10/24' }), 5: calc({ a: '192.168.10.0/24' }),
  6: { ...poste([], 'if920'), topo: 'map', pins: [] },
  7: poste(['one']), 8: poste(['one']),
  9: lab(), 10: { ...poste([]), dum: 1 }, 11: lab({ def: 0, fwd: 0 }),
  12: local([{ port: 8000, name: 'python3', app: 'files' }, { port: 9000, name: 'nc' }]),
  13: local([{ port: 9000, name: 'nc', file: '/tmp/tcp.txt' }, { port: 9001, proto: 'udp', name: 'nc', file: '/tmp/udp.txt' }], {}, [{ p: '/tmp/tcp.txt', t: '' }, { p: '/tmp/udp.txt', t: '' }]),
  14: { ...poste(['dns', 'one']), files: [{ p: '/etc/resolv.conf', t: 'nameserver 192.168.65.7\n' }] }, 15: poste(['dns', 'one']),
  16: {
    topo: 'lan', here: 'poste', files: [{ p: '/etc/services', t: 'bootps\t\t67/udp\nbootpc\t\t68/udp\n' }],
    hosts: [{ id: 'poste', name: 'ta machine', kind: 'pc', ifs: [lo(), veth('eth0', '172.17.0.3/16', 'dhcp/lan')] }, { id: 'dhcp', name: 'serveur DHCP', kind: 'server', ifs: [veth('lan', '', 'poste/eth0')], listen: [{ port: 67, proto: 'udp', name: 'dhcpd' }] }]
  },
  17: local([{ port: 8080, name: 'python3', addr: '127.0.0.1', app: 'files' }]),
  18: { ...poste(['web']), files: [] }, 19: local([]),
  20: lab(), 21: lab({ b: web }), 22: lab({ b: web }), 23: lab({ mac: { va: '4a:6b:64:ef:b3:a8' }, a: { routes: [] }, b: web }),
  24: { topo: 'vlan', here: 'poste', files: [], hosts: [{ id: 'poste', name: 'ta machine', kind: 'pc', ifs: [lo()], routes: [] }] },
  25: lab(), 26: { ...local([]), topo: 'six', six: null }, 27: lab(),
  28: { ...poste(['dns'], 'if910', { names: [['127.0.0.1', 'localhost'], ['::1', 'localhost ip6-localhost ip6-loopback'], ['fe00::', 'ip6-localnet'], ['ff00::', 'ip6-mcastprefix']] }), files: [{ p: '/etc/hosts', names: 1 }, { p: '/etc/nsswitch.conf', t: 'hosts:          files dns\n' }] },
  29: {
    topo: 'pair', here: 'poste', files: [],
    hosts: [{ id: 'poste', name: 'ta machine', kind: 'pc', ifs: [lo(), veth('va', '10.9.0.1/24', 'b/vb', { mtu: 1500, mac: LAB.va })] }, { id: 'b', name: 'b', kind: 'pc', ifs: [lo(), veth('vb', '10.9.0.2/24', 'poste/va', { mac: LAB.vb })] }]
  },
  30: local([{ port: 8080, name: 'python3', addr: '127.0.0.1', app: 'api' }]),
  31: local([{ port: 8080, name: 'python3', addr: '127.0.0.1', app: 'test' }, { port: 9000, name: 'python3', addr: '127.0.0.1', app: 'test' }]),
  32: local([{ port: 8080, name: 'python3', addr: '127.0.0.1', app: 'test' }]), 33: local([]),
  34: { topo: 'bridge', here: 'poste', files: [], hosts: [] },
  35: { topo: 'bgp', here: 'poste', files: [], hosts: [], bgp: { ver: 1, best: '192.0.2.2', paths: [{ via: '192.0.2.6', as: [65003, 65003, 65003], weight: 0 }, { via: '192.0.2.2', as: [65002], weight: 0 }] } },
  36: {
    topo: 'ra', here: 'poste', files: [], temp: 0,
    hosts: [{ id: 'poste', name: 'ta machine', kind: 'pc', ifs: [lo(), veth('eth0', 'fe80::211:22ff:fe33:4455/64', 'routeur/lan', { mac: '00:11:22:33:44:55' })] }, { id: 'routeur', name: 'routeur', kind: 'router', fwd: 1, ifs: [veth('lan', '2001:db8:10::1/64', 'poste/eth0')] }]
  }
};
START[36].hosts[0].ifs[1].ip.push('2001:db8:10:0:211:22ff:fe33:4455/64');

// Ce qui change sans commande tapée : les passerelles données à a et à b
const PATCH = {
  11: { 4: S => { S.hosts[0].routes = [{ to: 'default', via: '10.0.1.1', dev: 'va' }]; S.hosts[2].routes = [{ to: 'default', via: '10.0.2.1', dev: 'vb' }]; } },
  // Leçon DHCP : la machine n'a pas d'adresse avant la fin de l'échange
  16: { 0: S => { const h = S.hosts.find(q => q.id === 'poste'), c = h.ifs.find(q => q.n === 'eth0'); LEASE.ip = c.ip; LEASE.routes = h.routes; c.ip = []; h.routes = []; }, 2: S => { const h = S.hosts.find(q => q.id === 'poste'); h.ifs.find(q => q.n === 'eth0').ip = LEASE.ip; h.routes = LEASE.routes; } }
};
const LEASE = {};

module.exports = (id, steps) => {
  const n = Number(id.split('-')[1]);
  let S = Sim.clone(START[n]);
  if ((PATCH[n] || {})[0]) PATCH[n][0](S);
  return steps.map((s, i) => {
    const was = S;
    if (n === 36 && i === 6) { S = Sim.clone(S); S.hosts[0].ifs[1].ip.push('2001:db8:10:0:fa5e:5f20:583:d2/64'); } // après reconnexion
    if (s.cmd) S = Sim.run(s.cmd, S).state;
    else if ((PATCH[n] || {})[i + 1]) { S = Sim.clone(S); PATCH[n][i + 1](S); }
    return i ? S : { ...S, was };
  });
};
