// ==========================================================================
// DEVARENA - SCÈNE VIVANTE CISCO : LES COMMANDES show, LES POSTES ET L'EXÉCUTION
// Complète CiscoSim : ce que l'équipement affiche (calculé à partir de l'état), l'aide « ? », les filtres (| include),
// les gestes (câble débranché), les commandes tapées sur un poste, et `run`, qui enchaîne le tout et met le réseau à jour.
// ==========================================================================

(() => {
  const C = CiscoSim, N = C.N, { TREES, HELP, def, help, parse, cut, ctxOf, prompt, NOW, DAY, X, ALL, size, learn, LEVELS, short6, isRouter, swOnly, rOnly, exists } = C;
  const { Unsure, unsure, copy, pad, lpad, num, isIp, maskOf, lenOf, netOf, bare, plen, inside, classful, six, six6, long, readIf, ifNames, up, farOf, macOf, isTrunk, conf, listOf } = N;
  const IOS = 'Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.7(3)M, RELEASE SOFTWARE (fc2)', IOSW = 'Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE11, RELEASE SOFTWARE (fc3)';
  const show = (pats, fn, o = {}) => def(o.priv ? 'exec' : X, [].concat(pats).map(p => 'show ' + p), (c, ...a) => { c.set({ k: 'show', what: c.canon.slice(5) }); fn(c, ...a); }, o);
  const say = (c, s) => c.say(...s.split('\n'));
  const uptime = D => D.up || '3 hours, 12 minutes';

  // ----- L'équipement -----
  show('running-config', c => c.say('Building configuration...', '', `Current configuration : ${size(c.D)} bytes`, '!', ...N.runText(c.D)), { priv: 1 });
  show('running-config interface IF', (c, n) => { if (!exists(c, n)) unsure('interface absente'); const b = N.blocks(c.D).find(x => x.h === 'interface ' + long(n)), L = b ? [b.h, ...b.l.map(l => ' ' + l), 'end'] : ['end']; c.say('Building configuration...', '', `Current configuration : ${L.join('\n').length} bytes`, '!', ...L); }, { priv: 1 });
  show('startup-config', c => { if (c.D.st === undefined) unsure('sauvegarde inconnue'); if (!c.D.st) return c.say('startup-config is not present'); c.say(`Using ${size(c.D.st)} out of 262136 bytes`, '!', ...N.runText(c.D.st)); }, { priv: 1 });
  show('version', c => {
    const r = isRouter(c.D), n = ifNames(c.D).filter(x => /^(Gi|Fa)[\d/]+$/.test(x));
    c.say(r ? IOS : IOSW, 'Technical Support: http://www.cisco.com/techsupport', '', `${c.D.n} uptime is ${uptime(c.D)}`, 'System returned to ROM by ' + (c.D.up ? 'reload' : 'power-on'), `System image file is "${r ? 'flash0:c2900-universalk9-mz.SPA.157-3.M.bin' : 'flash:/c2960-lanbasek9-mz.150-2.SE11.bin'}"`, '');
    if (r) c.say('Cisco CISCO2911/K9 (revision 1.0) with 491520K/32768K bytes of memory.', `${n.length} Gigabit Ethernet interfaces`, 'Configuration register is 0x2102'); else c.say('cisco WS-C2960-24TT-L (PowerPC405) processor with 65536K bytes of memory.', '24 FastEthernet interfaces', '2 Gigabit Ethernet interfaces', 'Configuration register is 0xF');
  });
  show('clock', c => c.say(`${synced(c) ? '' : '*'}${NOW} UTC ${DAY}`));
  const synced = c => (c.D.ntp || []).some(ip => N.talk(copy(c.S), c.d, { proto: 'udp', dst: ip, port: 123 }).ok);
  show('users', c => c.say('    Line       User       Host(s)              Idle       Location', '*  0 con 0                idle                 00:00:00   '));
  show('logging', c => {
    const D = c.D; c.say('Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', `    Console logging: level debugging, ${(D.logb || []).length + 12} messages logged, xml disabled,`, '                     filtering disabled', `    Buffer logging:  level debugging, ${(D.logb || []).length + 12} messages logged, xml disabled,`, '                    filtering disabled', `    Trap logging: level ${D.trap || 'informational'}, ${(D.logb || []).length + 12} message lines logged`);
    (D.syslog || []).forEach(h => c.say(`        Logging to ${h}  (udp port 514, audit disabled,`, '              link up),', '              4 message lines logged,', '              0 message lines rate-limited,', '              0 message lines dropped-by-MD'));
    c.say('', 'Log Buffer (8192 bytes):', '', ...(D.logb || []));
  }, { priv: 1 });
  show('ntp status', c => {
    const ip = (c.D.ntp || [])[0], ok = synced(c), hex = 'E8F2A1C4.4C5D6E7F';
    if (!ip) return c.say('Clock is unsynchronized, stratum 16, no reference clock', 'nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10');
    if (!ok) return c.say('Clock is unsynchronized, stratum 16, no reference clock', 'nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10', 'ntp uptime is 3200 (1/100 of seconds), resolution is 4000');
    c.say(`Clock is synchronized, stratum 3, reference is ${ip}`, 'nominal freq is 250.0000 Hz, actual freq is 249.9973 Hz, precision is 2**10', 'ntp uptime is 53200 (1/100 of seconds), resolution is 4000', `reference time is ${hex} (12:04:20.298 UTC ${DAY})`, 'clock offset is 0.4231 msec, root delay is 1.84 msec', 'root dispersion is 7.92 msec, peer dispersion is 1.02 msec');
  });
  show('ip ssh', c => { const D = c.D; if (!D.rsa) return c.say('SSH Disabled - version 1.99', '%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).', 'Authentication timeout: 120 secs; Authentication retries: 3'); c.say(`SSH Enabled - version ${D.ssh === 2 ? '2.0' : D.ssh === 1 || D.rsa < 768 ? '1.5' : '1.99'}`, 'Authentication timeout: 120 secs; Authentication retries: 3'); });

  // ----- Interfaces -----
  const line2 = (S, d, n) => { const s = N.statusOf(S, d, n); return s === 'up' ? 'up' : 'down'; };
  show('ip interface brief', c => { c.say('Interface                  IP-Address      OK? Method Status                Protocol'); ifNames(c.D).filter(n => !/^Po/.test(n) || c.D.ifs[n].ip).forEach(n => { const i = c.D.ifs[n]; c.say(pad(long(n), 27) + pad(i.ip ? bare(i.ip) : 'unassigned', 16) + 'YES ' + pad(i.ip ? (i.nv ? 'NVRAM' : 'manual') : 'unset', 7) + pad(N.statusOf(c.S, c.d, n), 22) + line2(c.S, c.d, n)); }); });
  const detail = (c, n) => {
    const i = c.D.ifs[n], s = i.err ? 'down' : N.statusOf(c.S, c.d, n), sw = c.D.k === 'switch', t = n.slice(0, 2), bw = { Gi: 1000000, Fa: 100000, Se: 1544, Vl: 1000000, Tu: 100, Lo: 8000000, Po: 2000000 }[t], dly = { Gi: 10, Fa: 100, Se: 20000, Vl: 10, Tu: 50000, Lo: 5000, Po: 10 }[t], mac = macOf(c.D, n.split('.')[0]), hw = { Gi: sw ? 'Gigabit Ethernet' : 'iGbE', Fa: 'Fast Ethernet', Vl: 'EtherSVI', Po: 'EtherChannel', Se: 'WIC MBRD Serial', Tu: 'Tunnel', Lo: 'Loopback' }[t];
    c.say(`${long(n)} is ${s}, line protocol is ${s === 'up' ? 'up' + (sw && !/^Vl/.test(n) ? ' (connected)' : '') : i.err ? 'down (err-disabled)' : 'down'}`, `  Hardware is ${hw}${/^(Se|Tu|Lo)/.test(n) ? '' : `, address is ${mac} (bia ${mac})`}`);
    if (i.desc) c.say('  Description: ' + i.desc); if (i.ip) c.say('  Internet address is ' + i.ip);
    c.say(`  MTU ${/^Tu/.test(n) ? 17916 : 1500} bytes, BW ${bw} Kbit/sec, DLY ${dly} usec,`, '     reliability 255/255, txload 1/255, rxload 1/255', i.vid ? `  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${i.vid}.` : `  Encapsulation ${/^Se/.test(n) ? 'HDLC' : /^Tu/.test(n) ? 'TUNNEL' : 'ARPA'}, loopback not set`);
    if (n.includes('.')) return;
    if (!/^(Lo|Vl|Tu)/.test(n)) { c.say('  Keepalive set (10 sec)'); if (/^(Gi|Fa)/.test(n)) c.say(s === 'up' ? `  Full Duplex, ${t === 'Gi' ? '1Gbps' : '100Mbps'}, media type is RJ45` : '  Auto Duplex, Auto Speed, media type is RJ45'); }
    const b = i.crc || 0, z = s !== 'up' && !i.seen;
    c.say(`  5 minute input rate ${z ? 0 : 1000} bits/sec, ${z ? 0 : 2} packets/sec`, `  5 minute output rate ${z ? 0 : 1000} bits/sec, ${z ? 0 : 2} packets/sec`, `     ${z ? 0 : 324} packets input, ${z ? 0 : 48614} bytes, 0 no buffer`, '     0 runts, 0 giants, 0 throttles', `     ${b} input errors, ${b} CRC, 0 frame, 0 overrun, 0 ignored`, `     ${z ? 0 : 703} packets output, ${z ? 0 : 62737} bytes, 0 underruns`, '     0 output errors, 0 collisions, 2 interface resets');
  };
  show('interfaces', c => ifNames(c.D).forEach(n => detail(c, n)));
  const need = (c, n) => { if (!exists(c, n)) { const at = c.toks.findIndex(t => /\d/.test(t.w)); c.bad = { at: c.toks[at].i }; c.act.bad = 1; return false; } return true; };
  show('interfaces IF', (c, n) => { if (need(c, n)) detail(c, n); });
  const vcol = (c, n) => (isTrunk(c.S, c.d, n) && up(c.S, c.d, n) ? 'trunk' : String(N.accessOf(conf(c.D, n))));
  const statusRow = (c, n) => { const i = c.D.ifs[n], u = up(c.S, c.d, n), s = i.err ? 'err-disabled' : i.off ? 'disabled' : u ? 'connected' : 'notconnect', gi = /^Gi/.test(n); c.say(pad(n, 10) + pad((i.desc || '').slice(0, 18), 19) + pad(s, 13) + pad(vcol(c, n), 11) + lpad(u ? 'a-full' : 'auto', 6) + lpad(/^Po/.test(n) ? 'a-1000' : u ? (gi ? 'a-1000' : 'a-100') : 'auto', 7) + ' ' + (/^Po/.test(n) ? '' : gi ? '10/100/1000BaseTX' : '10/100BaseTX')); };
  const STH = 'Port      Name               Status       Vlan       Duplex  Speed Type';
  show('interfaces status', c => { swOnly(c); c.say('', STH); ifNames(c.D).filter(n => !/^Vl/.test(n)).forEach(n => statusRow(c, n)); });
  show('interfaces IF status', (c, n) => { swOnly(c); if (need(c, n)) { c.say('', STH); statusRow(c, n); } });
  show('interfaces description', c => { c.say('Interface                      Status         Protocol Description'); ifNames(c.D).forEach(n => { const s = N.statusOf(c.S, c.d, n); c.say((pad(n.replace(/^Tu/, 'Tu'), 31) + pad(s === 'administratively down' ? 'admin down' : s, 15) + pad(line2(c.S, c.d, n), 9) + (c.D.ifs[n].desc || '')).trimEnd()); }); });
  const trunks = c => ifNames(c.D).filter(n => c.D.ifs[n].sw && !/^Vl/.test(n) && !(c.D.ifs[n].ch && c.D.ifs['Po' + c.D.ifs[n].ch.n]) && up(c.S, c.d, n) && isTrunk(c.S, c.d, n));
  show('interfaces trunk', c => {
    swOnly(c); const L = trunks(c), vl = [1, ...Object.keys(c.D.vl || {}).map(Number)].sort((a, b) => a - b); if (!L.length) return;
    const act = n => vl.filter(v => N.allows(conf(c.D, n), v)), fwd = n => act(n).filter(v => { const s = N.stp(c.S, v).sw[c.d], p = s && s.ports[n]; return p && p.st === 'FWD'; });
    c.say('', 'Port        Mode             Encapsulation  Status        Native vlan', ...L.map(n => pad(n, 12) + pad(conf(c.D, n).m === 'trunk' ? 'on' : 'auto', 17) + pad('802.1q', 15) + pad('trunking', 14) + N.nativeOf(conf(c.D, n))));
    c.say('', 'Port        Vlans allowed on trunk', ...L.map(n => pad(n, 12) + (conf(c.D, n).allow ? listOf(conf(c.D, n).allow) || 'none' : '1-4094')));
    c.say('', 'Port        Vlans allowed and active in management domain', ...L.map(n => pad(n, 12) + (listOf(act(n)) || 'none')));
    c.say('', 'Port        Vlans in spanning tree forwarding state and not pruned', ...L.map(n => pad(n, 12) + (listOf(fwd(n)) || 'none')));
  });

  // ----- Commutation -----
  const tab = c => (c.D.tab || []).filter(e => up(c.S, c.d, e.p) && N.hasVlan(c.D, e.v)).sort((a, b) => a.v - b.v || (a.mac < b.mac ? -1 : 1));
  const macT = c => { swOnly(c); const L = tab(c); c.say('          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----', ...L.map(e => `${lpad(e.v, 4)}    ${e.mac}    DYNAMIC     ${e.p}`), `Total Mac Addresses for this criterion: ${L.length}`); };
  show(['mac address-table', 'mac address-table dynamic'], macT);
  show('mac address-table count', c => { swOnly(c); const L = tab(c), vs = [...new Set([1, ...L.map(e => e.v)])].sort((a, b) => a - b); vs.forEach(v => { const n = L.filter(e => e.v === v).length; c.say('', `Mac Entries for Vlan ${v}:`, '---------------------------', `Dynamic Address Count  : ${n}`, 'Static  Address Count  : 0', `Total Mac Addresses    : ${n}`); }); c.say('', `Total Mac Address Space Available: ${8000 - L.length}`); });
  show(['vlan brief'], c => {
    swOnly(c); c.say('', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------');
    const ports = v => ifNames(c.D).filter(n => c.D.ifs[n].sw && !/^(Vl|Po)/.test(n) && !(c.D.ifs[n].ch && c.D.ifs['Po' + c.D.ifs[n].ch.n]) && !(isTrunk(c.S, c.d, n) && (up(c.S, c.d, n) || conf(c.D, n).m === 'trunk' && up(c.S, c.d, n))) && N.accessOf(conf(c.D, n)) === v);
    [[1, 'default'], ...Object.entries(c.D.vl || {}).map(([v, n]) => [Number(v), n || 'VLAN' + String(v).padStart(4, '0')])].sort((a, b) => a[0] - b[0]).forEach(([v, n]) => { const p = ports(v), rows = []; for (let i = 0; i < p.length; i += 4) rows.push(p.slice(i, i + 4).join(', ')); c.say(`${pad(v, 5)}${pad(n, 33)}active    ${rows[0] || ''}`.trimEnd(), ...rows.slice(1).map(r => ' '.repeat(48) + r)); });
    [['1002', 'fddi-default'], ['1003', 'token-ring-default'], ['1004', 'fddinet-default'], ['1005', 'trnet-default']].forEach(([v, n]) => c.say(`${v} ${pad(n, 33)}act/unsup`));
  });
  const stpText = (c, v) => {
    swOnly(c); const t = N.stp(c.S, v), me = t.sw[c.d], R = c.S.devs[t.root], root = t.root === c.d; if (!me) return c.say('', `Spanning tree instance(s) for vlan ${v} does not exist.`);
    const times = 'Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', pr = N.prioOf(c.D, v), rp = me.rp && me.ports[me.rp];
    c.say('', 'VLAN' + String(v).padStart(4, '0'), `  Spanning tree enabled protocol ${(c.D.stp || {}).m === 'rapid-pvst' ? 'rstp' : 'ieee'}`, `  Root ID    Priority    ${N.prioOf(R, v) + v}`, `             Address     ${macOf(R)}`);
    if (root) c.say('             This bridge is the root'); else c.say(`             Cost        ${me.cost}`, `             Port        ${rp.nbr} (${long(me.rp)})`);
    c.say('             ' + times, '', `  Bridge ID  Priority    ${pr + v}  (priority ${pr} sys-id-ext ${v})`, `             Address     ${macOf(c.D)}`, '             ' + times, '             Aging Time  300 sec', '', 'Interface           Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------');
    Object.keys(me.ports).sort(N.byIf).forEach(n => { const p = me.ports[n], i = c.D.ifs[n]; c.say(`${pad(n, 20)}${p.role} ${p.st} ${pad(p.cost, 10)}128.${pad(p.nbr, 5)}P2p${i.pf && !isTrunk(c.S, c.d, n) ? ' Edge' : ''}`.trimEnd()); });
    c.say('');
  };
  show('spanning-tree', c => { swOnly(c); [1, ...Object.keys(c.D.vl || {}).map(Number)].sort((a, b) => a - b).filter(v => Object.keys(N.stp(c.S, v).sw[c.d].ports).length).forEach(v => stpText(c, v)); });
  show('spanning-tree vlan NUM:1-4094', (c, v) => stpText(c, Number(v)));
  show('spanning-tree summary', c => {
    swOnly(c); const s = c.D.stp || {}, vs = [1, ...Object.keys(c.D.vl || {}).map(Number)].sort((a, b) => a - b).map(v => [v, N.stp(c.S, v)]).filter(([, t]) => Object.keys(t.sw[c.d].ports).length), nm = v => 'VLAN' + String(v).padStart(4, '0'), roots = vs.filter(([, t]) => t.root === c.d).map(([v]) => nm(v));
    c.say(`Switch is in ${s.m || 'pvst'} mode`, `Root bridge for: ${roots.join(', ') || 'none'}`, `Portfast Default             is ${s.pfd ? 'enabled' : 'disabled'}`, `PortFast BPDU Guard Default  is ${s.bgd ? 'enabled' : 'disabled'}`, '', 'Name                   Blocking Listening Learning Forwarding STP Active', '---------------------- -------- --------- -------- ---------- ----------');
    vs.forEach(([v, t]) => { const p = Object.values(t.sw[c.d].ports), b = p.filter(x => x.st === 'BLK').length; c.say(`${pad(nm(v), 23)}${lpad(b, 8)} ${lpad(0, 9)} ${lpad(0, 8)} ${lpad(p.length - b, 10)} ${lpad(p.length, 10)}`); });
  });
  const chOk = (a, b) => (a === 'on' ? b === 'on' : /active|passive/.test(a) ? /active|passive/.test(b) && (a === 'active' || b === 'active') : /desirable|auto/.test(b) && (a === 'desirable' || b === 'desirable'));
  const bundled = (S, d, n) => { const i = S.devs[d].ifs[n], o = farOf(S, d, n); if (!i.ch || !up(S, d, n) || !o) return false; const j = S.devs[o.d].ifs[o.n]; return !!j.ch && chOk(i.ch.m, j.ch.m); };
  show('etherchannel summary', c => {
    swOnly(c); const pos = ifNames(c.D).filter(n => /^Po/.test(n));
    say(c, 'Flags:  D - down        P - bundled in port-channel\n        I - stand-alone s - suspended\n        H - Hot-standby (LACP only)\n        R - Layer3      S - Layer2\n        U - in use      f - failed to allocate aggregator\n\n        M - not in use, minimum links not met\n        u - unsuitable for bundling\n        w - waiting to be aggregated\n        d - default port\n');
    c.say('', `Number of channel-groups in use: ${pos.length}`, `Number of aggregators:           ${pos.length}`, '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------');
    pos.forEach(p => { const m = N.members(c.D, p), md = m[0] ? c.D.ifs[m[0]].ch.m : 'on', ok = m.some(n => bundled(c.S, c.d, n)); c.say(`${pad(p.slice(2), 7)}${pad(`${p}(${ok ? 'SU' : 'SD'})`, 16)}${pad(/active|passive/.test(md) ? 'LACP' : /des|auto/.test(md) ? 'PAgP' : '-', 10)}${m.map(n => pad(`${n}(${bundled(c.S, c.d, n) ? 'P' : up(c.S, c.d, n) ? 'I' : 'D'})`, 12)).join('')}`.trimEnd()); });
  });
  const cap = D => (isRouter(D) ? 'R S I' : 'S I'), plat = D => (isRouter(D) ? 'CISCO2911' : 'WS-C2960-');
  const cdp = c => ifNames(c.D).filter(n => /^(Gi|Fa|Se)[\d/]+$/.test(n) && up(c.S, c.d, n) && !c.D.ifs[n].nocdp).map(n => ({ n, o: farOf(c.S, c.d, n) })).filter(x => x.o && /router|switch/.test(c.S.devs[x.o.d].k) && !c.S.devs[x.o.d].ifs[x.o.n].nocdp).map(({ n, o }) => ({ n, o: { ...o, D: c.S.devs[o.d] } }));
  show('cdp neighbors', c => {
    const L = cdp(c); say(c, 'Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge\n                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone,\n                  D - Remote, C - CVTA, M - Two-port Mac Relay \n\nDevice ID        Local Intrfce     Holdtme    Capability  Platform  Port ID');
    L.forEach(({ n, o }) => c.say(`${pad(o.D.n, 17)}${pad(short6(n), 18)}${pad(isRouter(o.D) ? 162 : 148, 11)}${lpad(cap(o.D), 9)}   ${pad(plat(o.D), 10)}${short6(o.n)}`)); c.say('', `Total cdp entries displayed : ${L.length}`);
  });
  show('cdp neighbors detail', c => { const L = cdp(c); L.forEach(({ n, o }) => { const ip = Object.values(o.D.ifs).map(i => i.ip).find((x, k) => x && (isRouter(o.D) ? o.D.ifs[o.n].ip === x : true)) || null; c.say('-------------------------', `Device ID: ${o.D.n}`, 'Entry address(es): ', ...(ip ? [`  IP address: ${bare(ip)}`] : []), isRouter(o.D) ? 'Platform: Cisco CISCO2911/K9,  Capabilities: Router Switch IGMP ' : 'Platform: cisco WS-C2960-24TT-L,  Capabilities: Switch IGMP ', `Interface: ${long(n)},  Port ID (outgoing port): ${long(o.n)}`, `Holdtime : ${isRouter(o.D) ? 162 : 148} sec`, '', 'Version :', isRouter(o.D) ? IOS : IOSW, '', 'advertisement version: 2', ''); }); c.say('', `Total cdp entries displayed : ${L.length}`); });
  show('lldp neighbors', c => {
    const L = cdp(c).filter(x => x.o.D.lldp); if (!c.D.lldp) return c.say('% LLDP is not enabled');
    say(c, 'Capability codes:\n    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device\n    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other\n\nDevice ID           Local Intf     Hold-time  Capability      Port ID');
    L.forEach(({ n, o }) => c.say(`${pad(o.D.n, 20)}${pad(n, 15)}${pad(120, 11)}${pad(isRouter(o.D) ? 'R' : 'B', 16)}${o.n}`)); c.say('', `Total entries displayed: ${L.length}`);
  });
  def('conf', 'lldp run', c => { c.set({ k: 'opt', key: 'lldp' }); c.D.lldp = 1; });
  show('port-security interface IF', (c, n) => {
    swOnly(c); if (!need(c, n)) return; const s = c.D.ifs[n].sec || {}, macs = s.macs || [], on = !!s.on, f = (k, v) => `${pad(k, 27)}: ${v}`, last = s.last;
    c.say(f('Port Security', on ? 'Enabled' : 'Disabled'), f('Port Status', c.D.ifs[n].err === 'psecure-violation' ? 'Secure-shutdown' : up(c.S, c.d, n) && on ? 'Secure-up' : 'Secure-down'), f('Violation Mode', { restrict: 'Restrict', protect: 'Protect' }[s.viol] || 'Shutdown'), f('Aging Time', '0 mins'), f('Aging Type', 'Absolute'), f('SecureStatic Address Aging', 'Disabled'), f('Maximum MAC Addresses', s.max || 1), f('Total MAC Addresses', on ? macs.length : 0), f('Configured MAC Addresses', 0), f('Sticky MAC Addresses', s.sticky && on ? macs.length : 0), f('Last Source Address:Vlan', on && last ? `${last}:${N.accessOf(c.D.ifs[n].sw || {})}` : '0000.0000.0000:0'), f('Security Violation Count', s.count || 0));
  });
  show('ip dhcp snooping', c => {
    swOnly(c); const s = c.D.snoop || {}, act = s.on ? (s.v || []).filter(v => N.hasVlan(c.D, v)) : [];
    c.say(`Switch DHCP snooping is ${s.on ? 'enabled' : 'disabled'}`, 'DHCP snooping is configured on following VLANs:', s.v ? listOf(s.v) : 'none', 'DHCP snooping is operational on following VLANs:', listOf(act) || 'none', '', 'Interface                  Trusted    Allow option    Rate limit (pps)', '-----------------------    -------    ------------    ----------------   ', ...ifNames(c.D).filter(n => c.D.ifs[n].tr).map(n => `${pad(long(n), 27)}yes        yes             unlimited`));
  });
  show('ip dhcp snooping binding', c => { swOnly(c); const L = c.D.bind || []; c.say('MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface', '------------------  ---------------  ----------  -------------  ----  --------------------', ...L.map(b => `${pad(b.mac.replace(/\./g, '').toUpperCase().match(/../g).join(':'), 20)}${pad(b.ip, 17)}${pad(b.t, 12)}${pad('dhcp-snooping', 15)}${lpad(b.v, 4)}  ${long(b.p)}`), `Total number of bindings: ${L.length}`); });
  const vf = (k, v) => `${pad(k, 34)}: ${v}`;
  show('vtp status', c => {
    swOnly(c); const v = c.D.vtp || { m: 'Server', rev: 0, dom: '' };
    c.say('VTP Version capable             : 1 to 3', 'VTP version running             : 1', `VTP Domain Name                 : ${v.dom}`, 'VTP Pruning Mode                : Disabled', 'VTP Traps Generation            : Disabled', `Device ID                       : ${macOf(c.D)}`, '', 'Feature VLAN:', '--------------', vf('VTP Operating Mode', v.m), vf('Maximum VLANs supported locally', 1005), vf('Number of existing VLANs', Object.keys(c.D.vl || {}).length + 5), vf('Configuration Revision', v.rev));
  });

  // ----- Routage -----
  const via = r => (r.via && !r.named ? ` via ${r.via}` : ' is directly connected') + (/^(O|R)/.test(r.c) ? `, ${r.age}, ${long(r.dev)}` : r.via && !r.named ? '' : `, ${long(r.dev)}`);
  function ribText(S, d, keep) {
    const all = N.rib(S, d), out = [], groups = new Map();
    const ln = (r, dent, mask) => { const code = r.c.length > 1 && !dent ? r.c : r.c; return `${pad(code, dent ? 9 : 6)}${r.net}${mask ? '/' + r.p : ''}${/^(C|L)$/.test(r.c) || r.named ? '' : ` [${r.ad}/${r.met}]`}${via(r)}`; };
    all.forEach(r => { const k = r.p === 0 ? 'def' : netOf(r.net, Math.min(classful(r.net), r.p)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    groups.forEach((L, k) => {
      const show1 = L.filter(keep || (() => true)); if (!show1.length) return;
      const cl = k === 'def' ? 0 : classful(k), masks = [...new Set(L.map(r => r.p))];
      if (L.length === 1 && L[0].p <= cl || k === 'def') out.push(...show1.map(r => ln(r, 0, true)));
      else if (masks.length === 1) { out.push(`      ${k}/${masks[0]} is subnetted, ${L.length} subnets`); show1.forEach(r => out.push(ln(r, 1, false))); }
      else { out.push(`      ${k}/${cl} is variably subnetted, ${L.length} subnets, ${masks.length} masks`); show1.forEach(r => out.push(ln(r, 1, true))); }
    });
    return out;
  }
  const LEG = ['Codes: L - local, C - connected, S - static, R - RIP, D - EIGRP', '       O - OSPF, IA - OSPF inter area, * - candidate default'];
  show('ip route', c => { rOnly(c); const g = N.rib(c.S, c.d).find(r => r.p === 0); c.say(...LEG, '', g ? `Gateway of last resort is ${g.via || '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', '', ...ribText(c.S, c.d)); });
  [['connected', /^[CL]$/], ['static', /^S/], ['ospf', /^O/], ['rip', /^R/]].forEach(([w, re]) => show('ip route ' + w, c => { rOnly(c); c.act.code = w; c.say(...ribText(c.S, c.d, r => re.test(r.c))); }));
  show('ip route IP', (c, ip) => {
    rOnly(c); c.set({ what: 'ip route IP', ip }); const L = N.rib(c.S, c.d).filter(r => r.p > 0), hit = L.filter(r => inside(ip, r.net, r.p)).sort((a, b) => b.p - a.p), r = ip === netOf(ip, classful(ip)) ? hit.find(x => x.net === ip) || hit[0] : hit[0]; c.act.r = r || null;
    if (!r) { if (ip === netOf(ip, classful(ip)) && L.some(x => inside(x.net, ip, classful(ip)))) unsure('résumé de réseau'); return c.say('% Network not in table'); }
    c.say(`Routing entry for ${r.net}/${r.p}`);
    if (/[CL]/.test(r.c)) c.say(`  Known via "connected", distance 0, metric 0 (connected${r.c === 'C' ? ', via interface' : ''})`); else if (/^S/.test(r.c)) c.say(`  Known via "static", distance ${r.ad}, metric 0${r.named ? ' (connected)' : ''}`); else c.say(`  Known via "${/^O/.test(r.c) ? 'ospf ' + c.D.ospf.id : 'rip'}", distance ${r.ad}, metric ${r.met}${r.c === 'O' ? ', type intra area' : r.c === 'O IA' ? ', type inter area' : ''}`, ...(r.c === 'R' ? ['  Redistributing via rip'] : []), `  Last update from ${r.via} on ${long(r.dev)}, ${r.age} ago`);
    c.say('  Routing Descriptor Blocks:', /[CL]/.test(r.c) || r.named ? `  * directly connected, via ${long(r.dev)}` : `  * ${r.via}${/^O/.test(r.c) ? `, from ${r.from}, ${r.age} ago, via ${long(r.dev)}` : r.c === 'R' ? `, from ${r.via}, ${r.age} ago, via ${long(r.dev)}` : ''}`, `      Route metric is ${r.met}, traffic share count is 1`);
  });
  show('ip protocols', c => {
    rOnly(c); const o = c.D.ospf, r = c.D.rip; c.say('*** IP Routing is NSF aware ***', '');
    if (o) {
      const areas = [...new Set((o.nets || []).map(n => n.area))], L = N.ospfNbrs(c.S, c.d);
      c.say(`Routing Protocol is "ospf ${o.id}"`, '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', `  Router ID ${N.ridOf(c.S, c.d)}`); if (areas.length > 1) c.say('  It is an area border router');
      c.say(`  Number of areas in this router is ${areas.length}. ${areas.length} normal 0 stub 0 nssa`, '  Maximum path: 4', '  Routing for Networks:', ...(o.nets || []).slice().sort((a, b) => num(a.net) - num(b.net)).map(n => `    ${n.net} ${n.wild} area ${n.area}`));
      if ((o.pas || []).length) c.say('  Passive Interface(s):', ...o.pas.map(n => '    ' + long(n)));
      c.say('  Routing Information Sources:', '    Gateway         Distance      Last Update', ...[...new Set(L.map(x => x.rid))].map(x => `    ${pad(x, 16)}     110      00:01:05`), '  Distance: (default is 110)', '');
    }
    if (r) {
      const src = [...new Set(N.rib(c.S, c.d).filter(x => x.c === 'R').map(x => x.via))];
      c.say('Routing Protocol is "rip"', '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', '  Sending updates every 30 seconds, next due in 12 seconds', '  Invalid after 180 seconds, hold down 180, flushed after 240', '  Redistributing: rip', `  Default version control: ${r.v ? `send version ${r.v}, receive version ${r.v}` : 'send version 1, receive any version'}`, ...N.l3(c.S, c.d).filter(i => N.ripOn(c.D, i)).flatMap((i, k) => [...(k ? [] : ['    Interface             Send  Recv  Triggered RIP  Key-chain']), `    ${pad(long(i.n), 22)}${pad(r.v || 1, 6)}${r.v || '1 2'}`]), `  Automatic network summarization is ${r.noauto ? 'not ' : ''}in effect`, '  Maximum path: 4', '  Routing for Networks:', ...r.nets.map(n => '    ' + n), '  Routing Information Sources:', '    Gateway         Distance      Last Update', ...src.map(x => `    ${pad(x, 16)}     120      00:00:12`), '  Distance: (default is 120)', '');
    }
  });
  const seg = (S, d, i) => [{ d, rid: N.ridOf(S, d), ip: i.ip }, ...N.ospfNbrs(S, d).filter(o => o.on === i.n)].sort((a, b) => num(b.rid) - num(a.rid));
  const roleIn = (L, d) => (L[0].d === d ? 'DR' : L[1] && L[1].d === d ? 'BDR' : 'DROTHER');
  const ospfOn = c => { rOnly(c); if (!c.D.ospf) unsure('OSPF absent'); };
  show('ip ospf neighbor', c => { ospfOn(c); const L = N.ospfNbrs(c.S, c.d); if (!L.length) return; c.say('', 'Neighbor ID     Pri   State           Dead Time   Address         Interface', ...L.map(o => { const i = N.l3(c.S, c.d).find(x => x.n === o.on), r = roleIn(seg(c.S, c.d, i), o.d); return `${pad(o.rid, 16)}${lpad(1, 3)}   ${pad('FULL/' + r, 16)}00:00:33    ${pad(o.ip, 16)}${long(o.on)}`; })); });
  show('ip ospf interface brief', c => { ospfOn(c); c.say('Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C', ...N.l3(c.S, c.d).filter(i => N.areaOf(c.D, i) !== null).sort((a, b) => N.byIf(b.n, a.n)).map(i => { const L = seg(c.S, c.d, i), n = L.length - 1; return `${pad(i.n, 13)}${pad(c.D.ospf.id, 6)}${pad(N.areaOf(c.D, i), 16)}${pad(i.ip + '/' + i.p, 19)}${pad(N.costOf(i), 6)}${pad(roleIn(L, c.d).replace('DROTHER', 'DROTH'), 6)}${n}/${n}`; })); });
  const sum = s => '0x00' + (([...s].reduce((h, x) => (h * 31 + x.charCodeAt(0)) % 65521, 7)).toString(16).toUpperCase().padStart(4, '0'));
  // La base OSPF, aire par aire : { area, rtr, net, sum }
  function lsdb(S, d) {
    const D = S.devs[d], areas = [...new Set(N.l3(S, d).map(i => N.areaOf(D, i)).filter(a => a !== null))].sort((a, b) => a - b), inArea = (x, a) => (S.devs[x].ospf ? N.l3(S, x).filter(i => N.areaOf(S.devs[x], i) === a) : []);
    const near = [d]; near.forEach(x => N.ospfNbrs(S, x).forEach(o => { if (!near.includes(o.d)) near.push(o.d); }));
    return areas.map(a => {
      const rs = near.filter(x => inArea(x, a).length), rtr = rs.map(x => ({ id: N.ridOf(S, x), n: inArea(x, a).length })), net = [], sm = [];
      rs.forEach(x => inArea(x, a).forEach(i => { const L = seg(S, x, i); if (L.length > 1 && L[0].d === x) net.push({ id: i.ip, by: L[0].rid }); }));
      rs.forEach(x => { const E = S.devs[x], mine = [...new Set(N.l3(S, x).map(i => N.areaOf(E, i)).filter(v => v !== null))]; if (mine.length < 2) return; mine.filter(b => b !== a).forEach(b => near.forEach(y => inArea(y, b).forEach(i => { let n = netOf(i.ip, i.p), p = i.p; (E.ospf.ranges || []).forEach(r => { if (r.area === b && p >= r.p && inside(n, r.net, r.p)) { n = r.net; p = r.p; } }); if (!sm.some(q => q.id === n)) sm.push({ id: n, p, by: N.ridOf(S, x) }); }))); });
      const by = (u, v) => num(u.id) - num(v.id); return { area: a, rtr: rtr.sort(by), net: net.sort(by), sum: sm.sort(by) };
    });
  }
  show('ip ospf database', c => {
    ospfOn(c); c.say('', `            OSPF Router with ID (${N.ridOf(c.S, c.d)}) (Process ID ${c.D.ospf.id})`);
    const H = 'Link ID         ADV Router      Age         Seq#       Checksum', row = (id, by, age, s) => `${pad(id, 16)}${pad(by, 16)}${pad(age, 12)}${s} ${sum(id + by + s)}`;
    lsdb(c.S, c.d).forEach(a => { c.say('', `                Router Link States (Area ${a.area})`, '', H + ' Link count', ...a.rtr.map((r, i) => `${row(r.id, r.id, 214 + i, '0x8000000' + (4 + i))} ${r.n}`)); if (a.net.length) c.say('', `                Net Link States (Area ${a.area})`, '', H, ...a.net.map(r => row(r.id, r.by, 215, '0x80000001'))); if (a.sum.length) c.say('', `                Summary Net Link States (Area ${a.area})`, '', H, ...a.sum.map(r => row(r.id, r.by, 198, '0x80000001'))); });
  });
  show('ipv6 interface brief', c => { rOnly(c); ifNames(c.D).forEach(n => { const i = c.D.ifs[n]; c.say(`${pad(long(n), 23)}[${N.statusOf(c.S, c.d, n)}/${line2(c.S, c.d, n)}]`); if ((i.v6 || []).length) c.say('    ' + linkLocal(c.D, n), ...i.v6.map(a => '    ' + six6(six(bare(a))))); else c.say('    unassigned'); }); });
  const linkLocal = (D, n) => { const h = macOf(D, n).replace(/\./g, ''), b = (parseInt(h.slice(0, 2), 16) ^ 2).toString(16).padStart(2, '0') + h.slice(2, 6) + 'fffe' + h.slice(6); return six6(six('fe80::' + b.match(/.{4}/g).join(':'))); };
  show('ipv6 route', c => { rOnly(c); const L = N.rib6(c.S, c.d); c.say(`IPv6 Routing Table - default - ${L.length} entries`, 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route', '       O - OSPF Intra, OI - OSPF Inter, B - BGP, R - RIP'); L.forEach(r => c.say(`${pad(r.c, 4)}${r.net}/${r.p} [${r.c === 'S' ? 1 : 0}/0]`, `     via ${r.via || (r.dev === 'Null0' ? 'Null0, receive' : long(r.dev) + (r.c === 'C' ? ', directly connected' : ', receive'))}`)); });

  // ----- Services, ACL, HSRP -----
  show('ip dhcp binding', c => { rOnly(c); const L = c.D.leases || []; c.say('Bindings from all pools not associated with VRF:', 'IP address          Client-ID/              Lease expiration        Type', '                    Hardware address/', '                    User name'); L.forEach(l => c.say(`${pad(l.ip, 20)}${pad(('01' + l.mac.replace(/\./g, '')).match(/.{1,4}/g).join('.'), 24)}${pad(l.t, 24)}Automatic`)); });
  show('ip nat translations', c => { rOnly(c); const L = c.D.xl || []; if (!L.length) return; const w = 23; c.say('Pro Inside global         Inside local          Outside local         Outside global'); L.forEach(x => c.say(`${x.pr} ${pad(x.g + ':' + x.gp, w - 1)}${pad(x.l + ':' + x.lp, w - 1)}${pad(x.o + ':' + x.op, w - 1)}${x.o}:${x.op}`)); });
  const aclText = (c, only) => { Object.entries(c.D.acl || {}).filter(([n]) => !only || n === only).forEach(([n, A]) => { c.say(`${A.t === 'standard' ? 'Standard' : 'Extended'} IP access list ${n}`); A.r.forEach(r => { let t = N.ruleText(r); if (A.t === 'standard') t = `${pad(r.a, 6)} ${r.src === 'any' ? 'any' : r.src + (r.sw && r.sw !== '0.0.0.0' ? ', wildcard bits ' + r.sw : '')}${r.log ? ' log' : ''}`; c.say(`    ${r.s} ${t}${r.n ? ` (${r.n} match${r.n > 1 ? 'es' : ''})` : ''}`); }); }); };
  show(['access-lists', 'ip access-lists'], c => { c.act.what = 'access-lists'; aclText(c); }, { priv: 1 }); show(['access-lists WORD', 'ip access-lists WORD'], (c, n) => { c.act.what = 'access-lists'; aclText(c, n); }, { priv: 1 });
  const hsAll = c => ifNames(c.D).flatMap(n => Object.entries(c.D.ifs[n].hs || {}).filter(([, h]) => h.ip).map(([g, h]) => ({ n, g, h, ...hsState(c.S, c.d, n, g) })));
  const hsState = (S, d, n, g) => { const act = (S.hs || {})[g], L = hsGroup(S, g), st = L.filter(x => x.d !== act).sort((a, b) => b.pr - a.pr || num(b.ip) - num(a.ip))[0]; const ipOf = x => x && (x.d === d ? 'local' : x.ip); return { state: !up(S, d, n) ? 'Init' : act === d ? 'Active' : st && st.d === d ? 'Standby' : 'Listen', act: ipOf(L.find(x => x.d === act)) || 'unknown', stb: ipOf(st) || 'unknown', A: L.find(x => x.d === act), B: st }; };
  const hsGroup = (S, g) => N.routers(S).flatMap(d => ifNames(S.devs[d]).filter(n => ((S.devs[d].ifs[n].hs || {})[g] || {}).ip && S.devs[d].ifs[n].ip && up(S, d, n)).map(n => ({ d, n, ip: bare(S.devs[d].ifs[n].ip), pr: S.devs[d].ifs[n].hs[g].pr ?? 100, pre: S.devs[d].ifs[n].hs[g].pre })));
  show('standby brief', c => { rOnly(c); const L = hsAll(c); if (!L.length) return; c.say('                     P indicates configured to preempt.', '                     |', 'Interface   Grp  Pri P State   Active          Standby         Virtual IP', ...L.map(x => `${pad(x.n, 12)}${pad(x.g, 5)}${pad(x.h.pr ?? 100, 4)}${x.h.pre ? 'P' : ' '} ${pad(x.state, 8)}${pad(x.act, 16)}${pad(x.stb, 16)}${x.h.ip}`)); });
  show('standby', c => {
    rOnly(c); hsAll(c).forEach(x => {
      const mac = '0000.0c07.ac' + Number(x.g).toString(16).padStart(2, '0'), pr = x.h.pr ?? 100;
      c.say(`${long(x.n)} - Group ${x.g}`, `  State is ${x.state}`, `    ${x.state === 'Active' ? 2 : 1} state changes, last state change 00:04:12`, `  Virtual IP address is ${x.h.ip}`, `  Active virtual MAC address is ${mac}${x.state === 'Active' ? ' (MAC In Use)' : ' (MAC Not In Use)'}`, `    Local virtual MAC address is ${mac} (v1 default)`, '  Hello time 3 sec, hold time 10 sec', '    Next hello sent in 0.344 secs', `  Preemption ${x.h.pre ? 'enabled' : 'disabled'}`, `  Active router is ${x.act === 'local' || !x.A ? x.act : `${x.act}, priority ${x.A.pr} (expires in 8.240 sec)`}`, `  Standby router is ${x.stb === 'local' || !x.B ? x.stb : `${x.stb}, priority ${x.B.pr} (expires in 8.240 sec)`}`, `  Priority ${pr} (${x.h.pr !== undefined && pr !== 100 ? 'configured ' : 'default '}${pr})`, `  Group name is "hsrp-${x.n}-${x.g}" (default)`);
    });
  });
  const arp = c => { const L = ifNames(c.D).filter(n => c.D.ifs[n].ip && up(c.S, c.d, n)); c.say('Protocol  Address          Age (min)  Hardware Addr   Type   Interface'); L.forEach(n => { c.say(`Internet  ${pad(bare(c.D.ifs[n].ip), 17)}${lpad('-', 9)}  ${macOf(c.D, n)}  ARPA   ${long(n)}`); (c.D.arp || []).filter(a => a.n === n).forEach(a => c.say(`Internet  ${pad(a.ip, 17)}${lpad(2, 9)}  ${a.mac}  ARPA   ${long(n)}`)); }); };
  show(['arp', 'ip arp'], arp);

  // ---------- Textes de l'aide ----------
  help(`show = Show running system information
    configure = Enter configuration mode
    configure terminal = Configure from the terminal
    copy = Copy from one file to another
    ping = Send echo messages
    traceroute = Trace route to destination
    clear = Reset functions
    debug = Debugging functions (see also 'undebug')
    undebug = Disable debugging functions (see also 'debug')
    enable = Turn on privileged commands
    disable = Turn off privileged commands
    exit = Exit from the EXEC
    logout = Exit from the EXEC
    erase = Erase a filesystem
    ssh = Open a secure shell client connection
    reload = Halt and perform a cold restart
    write = Write running configuration to memory, network, or terminal
    show access-lists = List access lists
    show arp = ARP table
    show cdp = CDP information
    show clock = Display the system clock
    show etherchannel = EtherChannel information
    show interfaces = Interface status and configuration
    show ip = IP information
    show ipv6 = IPv6 information
    show lldp = LLDP information
    show logging = Show the contents of logging buffers
    show mac = MAC configuration
    show ntp = Network time protocol
    show port-security = Show secure port information
    show running-config = Current operating configuration
    show spanning-tree = Spanning tree topology
    show standby = Hot Standby Router Protocol (HSRP) information
    show startup-config = Contents of startup configuration
    show users = Display information about terminal lines
    show version = System hardware and software status
    show vlan = VTP VLAN status
    show vtp = VTP information
    show ip access-lists = List IP access lists
    show ip arp = IP ARP table
    show ip dhcp = Show items in the DHCP database
    show ip interface = IP interface status and configuration
    show ip nat = IP NAT information
    show ip ospf = OSPF information
    show ip protocols = IP routing protocol process parameters and statistics
    show ip route = IP routing table
    show ip ssh = Information on SSH
    hostname = Set system's network name
    interface = Select an interface to configure
    interface range = interface range command
    ip = Interface Internet Protocol config commands
    no = Negate a command or set its defaults
    end = Exit from configure mode
    line = Configure a terminal line
    router = Enable a routing process
    vlan = Vlan commands
    username = Establish User Name Authentication
    banner = Define a login banner
    service = Modify use of network based services
    access-list = Add an access list entry
    logging = Modify message logging facilities
    crypto = Encryption module
    ntp = Configure NTP
    snmp-server = Modify SNMP engine parameters
    spanning-tree = Spanning Tree Subsystem
    vtp = Configure global VTP state
    lldp = Global LLDP configuration subcommands
    description = Interface specific description
    shutdown = Shutdown the selected interface
    standby = HSRP interface configuration commands
    switchport = Set switching mode characteristics
    channel-group = Etherchannel/port bundling configuration
    encapsulation = Set encapsulation type for an interface
    cdp = CDP interface subcommands
    ip address = Set the IP address of an interface
    ip access-group = Specify access control for packets
    ip helper-address = Specify a destination address for UDP broadcasts
    ip mtu = Set IP Maximum Transmission Unit
    ip nat = NAT interface commands
    ip ospf = OSPF interface commands
    ip tcp = TCP interface commands
    show ip route connected = Connected
    show ip route static = Static routes
    show ip route ospf = Open Shortest Path First (OSPF)
    show ip route rip = Routing Information Protocol (RIP)`);
  const ARG = { IP: 'IP address', MASK: 'IP subnet mask', WILD: 'Wildcard bits', WORD: 'Name', LINE: 'Text' };
  // « ? » : la liste des mots possibles à cet endroit, limitée à ce que ce simulateur connaît
  function ask(c, line) {
    const body = line.slice(0, -1), tight = /\S$/.test(body), toks = cut(body), last = tight ? toks.pop().w.toLowerCase() : '', t = trees(c.S.con.m), tryIn = m => { if (!toks.length) return TREES[m]; const r = parse(TREES[m], toks); return r.node; };
    c.set({ k: 'help', on: toks.map(x => x.w).join(' '), last });
    const n = t.map(tryIn).find(Boolean); if (!n) unsure('aide indisponible');
    const path = toks.length ? parse(t.map(m => TREES[m]).find(T => parse(T, toks).node) || TREES[t[0]], toks) : null, full = canonOf(n, t);
    const words = [...n.kw.keys()].filter(k => k.startsWith(last) && usable(c, k, full)).sort();
    if (tight) { if (!words.length) { c.say('% Unrecognized command'); c.act.bad = 1; } else { let l = ''; words.forEach(w => { l += pad(w, w.length + 2); }); c.say(l.trimEnd()); } c.act.words = words; return; }
    if (!toks.length) c.say(/^(user|exec)$/.test(c.S.con.m) ? 'Exec commands:' : c.S.con.m === 'conf' ? 'Configure commands:' : 'Interface configuration commands:');
    const rows = words.map(w => [w, HELP[(full ? full + ' ' : '') + w] || (full ? '' : HELP[w]) || '']), args = n.args.map(a => { const [k, r] = a.t.split(':'); return [k === 'NUM' ? `<${r}>` : k === 'IF' || k === 'IFS' ? 'GigabitEthernet' : { IP: 'A.B.C.D', MASK: 'A.B.C.D', WILD: 'A.B.C.D', V6: 'X:X:X:X::X', V6P: 'X:X:X:X::X/<0-128>', VLANS: 'WORD' }[k] || k, ARG[k] || (k === 'NUM' ? 'Number' : k === 'IF' ? 'GigabitEthernet IEEE 802.3z' : '')]; });
    if (n.end) rows.push(['<cr>', '']); const all = [...args, ...rows], w = Math.max(...all.map(r => r[0].length)) + 2;
    all.forEach(r => c.say(('  ' + pad(r[0], w) + r[1]).trimEnd())); c.act.words = words; void path;
  }
  const CANON = new WeakMap();
  const walkTree = (n, p) => { CANON.set(n, p); n.kw.forEach((x, k) => walkTree(x, p ? p + ' ' + k : k)); n.args.forEach(a => walkTree(a.node, p + ' ' + a.t)); };
  const canonOf = n => CANON.get(n) || '';
  // L'aide ne montre pas à un routeur les commandes d'un commutateur, et inversement
  const SW = /^(mac|vlan|vtp|etherchannel|port-security|spanning-tree|switchport|channel-group)$/, RT = /^(standby|router|ipv6|encapsulation)$/;
  const usable = (c, k) => !(isRouter(c.D) ? SW : RT).test(k);

  // ---------- Après chaque commande : le réseau réagit ----------
  const wireUp = (S, d, n) => /^(Fa|Gi|Se|Vl|Po|Tu)/.test(n) && !n.includes('.') && up(S, d, n);
  function settle(S, log) {
    // BPDU Guard : un commutateur branché sur un port gardé
    Object.keys(S.devs).forEach(d => { const D = S.devs[d]; if (D.k !== 'switch') return; ifNames(D).forEach(n => {
      const i = D.ifs[n], o = farOf(S, d, n); if (!o || !up(S, d, n)) return;
      const F = S.devs[o.d], put = (...l) => { D.logb = [...(D.logb || []), ...l]; if (log && d === S.con.d) log(...l); };
      if (F.k === 'switch' && (i.bg || i.pf && (D.stp || {}).bgd) && !conf(F, o.n).silent) { put(`%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${n} with BPDU Guard enabled. Disabling port.`, `%PM-4-ERR_DISABLE: bpduguard error detected on ${n}, putting ${n} in err-disable state`); i.err = 'bpduguard'; }
      const s = i.sec; if (s && s.on && F.mac && !/switch|router/.test(F.k)) {
        s.macs = s.macs || []; s.last = F.mac;
        if (!s.macs.includes(F.mac)) { if (s.macs.length < (s.max || 1)) s.macs.push(F.mac); else { s.count = (s.count || 0) + 1; if (s.viol !== 'protect') put(...(s.viol === 'restrict' ? [] : [`%PM-4-ERR_DISABLE: psecure-violation error detected on ${n}, putting ${n} in err-disable state`]), `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${F.mac} on port ${long(n)}.`); if (!s.viol || s.viol === 'shutdown') i.err = 'psecure-violation'; else i.drop = 1; } } else delete i.drop;
      }
    }); });
    // HSRP : qui porte l'adresse virtuelle
    const gs = new Set(N.routers(S).flatMap(d => Object.values(S.devs[d].ifs).flatMap(i => Object.keys(i.hs || {}))));
    gs.forEach(g => {
      S.hs = S.hs || {}; const L = hsGroup(S, g), was = S.hs[g], cur = L.find(x => x.d === was), best = L.slice().sort((a, b) => b.pr - a.pr || num(b.ip) - num(a.ip))[0], next = !cur ? best : best.d !== cur.d && best.pr > cur.pr && best.pre ? best : cur;
      if (next) S.hs[g] = next.d; else delete S.hs[g];
      const me0 = L.find(x => x.d === S.con.d && next && next.d !== x.d), stb = me0 && hsState(S, S.con.d, me0.n, g).state === 'Standby';
      if (me0) { S.hsb = S.hsb || {}; if (log && stb && S.hsb[g] !== S.con.d) log(`%HSRP-5-STATECHANGE: ${long(me0.n)} Grp ${g} state Speak -> Standby`); if (stb) S.hsb[g] = S.con.d; else delete S.hsb[g]; } else if (S.hsb) delete S.hsb[g];
      if (log && (next || {}).d !== was) { const me = S.con.d, mine = L.find(x => x.d === me); if (mine) { if (next.d === me) log(`%HSRP-5-STATECHANGE: ${long(mine.n)} Grp ${g} state Standby -> Active`); else if (was === me) log(`%HSRP-5-STATECHANGE: ${long(mine.n)} Grp ${g} state Active -> Speak`); } }
    });
    // Apprentissage d'un VLAN par VTP : la révision la plus haute gagne
    const sw = Object.keys(S.devs).filter(d => S.devs[d].vtp);
    for (let k = 0; k < sw.length; k++) S.wires.forEach(w => { const A = S.devs[w[0]], B = S.devs[w[2]]; if (!A.vtp || !B.vtp || !up(S, w[0], w[1]) || !isTrunk(S, w[0], w[1]) || !isTrunk(S, w[2], w[3])) return; [[A, B, w[2]], [B, A, w[0]]].forEach(([P, Q, q]) => { if (P.vtp.dom && P.vtp.dom === Q.vtp.dom && !/Transparent|Off/.test(P.vtp.m + Q.vtp.m) && P.vtp.rev > Q.vtp.rev) { Q.vl = copy(P.vl || {}); Q.vtp.rev = P.vtp.rev; S.synced = [...(S.synced || []), q]; } }); });
    return S;
  }
  // Un poste demande une adresse : diffusion, relais éventuel, et réponse du premier serveur
  function dora(S, d) {
    const P = S.devs[d], o = farOf(S, d, 'e'), SW1 = o && S.devs[o.d], v = SW1 && SW1.k === 'switch' ? N.accessOf(conf(SW1, o.n)) : 0, r = { pc: d, mac: P.mac, ok: false, blocked: [] };
    const seen = x => { const probe = Object.keys(S.devs[x].ifs).map(n => ({ n, a: S.devs[x].k === 'router' ? S.devs[x].ifs[n].ip : S.devs[x].ip })).find(q => q.a && N.reach(S, d, 'e', bare(q.a)).own); return probe; };
    const sw = SW1 && SW1.k === 'switch' ? SW1 : null, ports = x => sw && ifNames(sw).find(n => (farOf(S, o.d, n) || {}).d === x);
    const guard = x => sw && sw.snoop && sw.snoop.on && (sw.snoop.v || []).includes(v) && ports(x) && !sw.ifs[ports(x)].tr;
    const give = (x, pool, ip, extra) => { if (guard(x) || extra.port && guard(extra.port)) { r.blocked.push(x); return false; } Object.assign(r, { ok: true, by: x, ip, ...extra }); P.ip = ip + '/' + pool.p; P.gw = pool.gw; P.dns = pool.dns; if (sw && sw.snoop && sw.snoop.on) sw.bind = [...(sw.bind || []).filter(b => b.mac !== P.mac), { mac: P.mac, ip, t: 86400, v, p: o.n }]; return true; };
    const free = (R, pool, used) => { for (let k = 1; k < 2 ** (32 - pool.p) - 1; k++) { const ip = N.str(num(pool.net) + k); if ((R.excl || []).some(e => num(ip) >= num(e[0]) && num(ip) <= num(e[1] || e[0])) || used.includes(ip)) continue; return ip; } return null; };
    const taken = () => Object.keys(S.devs).filter(x => x !== d).flatMap(x => (S.devs[x].k === 'router' ? Object.values(S.devs[x].ifs).map(i => i.ip) : [S.devs[x].ip])).filter(Boolean).map(bare);
    delete P.ip; delete P.gw;
    for (const x of Object.keys(S.devs).filter(q => S.devs[q].rogue)) if (seen(x) && give(x, S.devs[x].rogue, S.devs[x].rogue.ip, { rogue: 1 })) return r;
    for (const x of N.routers(S)) {
      const R = S.devs[x], q = seen(x); if (!q) continue;
      const net = bare(q.a), pl = Object.values(R.pools || {}).find(p => p.net && inside(net, p.net, p.p)), old = (R.leases || []).find(l => l.mac === P.mac);
      if (pl) { const ip = old ? old.ip : free(R, pl, [...taken(), ...(R.leases || []).map(l => l.ip)]); if (ip && give(x, pl, ip, {})) { if (!old) R.leases = [...(R.leases || []), { ip, mac: P.mac, t: 'Dec 30 2026 12:0' + (4 + (R.leases || []).length * 2) + ' PM' }]; return r; } }
      const h = R.ifs[q.n].help, srv = h && Object.keys(S.devs).find(y => S.devs[y].ip && bare(S.devs[y].ip) === h && S.devs[y].serve);
      if (srv && N.talk(copy(S), x, { proto: 'udp', dst: h, port: 67 }).ok) { const p2 = S.devs[srv].serve; if (give(srv, p2, p2.ip, { relay: x, port: x })) return r; }
    }
    return r;
  }

  // ---------- Commandes tapées sur un poste ----------
  function pc(c, d, line) {
    const S = c.S, P = S.devs[d], t = line.split(/\s+/); let m;
    if (t[0] === 'ping' && isIp(t[1] || '')) {
      const q = learn(S, N.talk(S, d, { proto: 'icmp', dst: t[1] })); c.set({ k: 'pcping', d, ip: t[1], t: q });
      const ttl = (/router|switch/.test((S.devs[q.end] || {}).k) ? 255 : S.devs[q.end] && S.devs[q.end].k === 'net' ? 119 : 128) - N.hops(q) + 1, from = q.at !== d && /^(noroute|acl)$/.test(q.why) && S.devs[q.at].k === 'router' ? (N.l3(S, q.at).find(i => P.ip && inside(i.ip, bare(P.ip), plen(P.ip))) || {}).ip : null;
      c.say('', `Pinging ${t[1]} with 32 bytes of data:`, ...Array(4).fill(q.ok ? `Reply from ${t[1]}: bytes=32 time<1ms TTL=${ttl}` : q.why === 'nogw' || q.why === 'noip' ? 'PING: transmit failed. General failure.' : q.go.filter(e => e.k === 'route').length === 1 && !q.go.some(e => e.k === 'here') && /^(cut|vlan|none|err|stp)$/.test(q.why) && q.at !== q.end ? `Reply from ${bare(P.ip)}: Destination host unreachable.` : from ? `Reply from ${from}: Destination ${q.why === 'acl' ? 'net' : 'host'} unreachable.` : 'Request timed out.'));
      return;
    }
    if ((m = /^curl http(s?):\/\/([\d.]+)\/?$/.exec(line)) && isIp(m[2])) {
      const ip = m[2], port = m[1] ? 443 : 80, q = learn(S, N.talk(S, d, { proto: 'tcp', dst: ip, port })); c.set({ k: 'pccurl', d, ip, port, t: q });
      if (q.ok && !(S.devs[q.end] || {}).web) { c.act.closed = 1; c.say(`curl: (7) Failed to connect to ${ip} port ${port}: Connection refused`); return; }
      c.say(q.ok ? '<h1>Bienvenue</h1>' : `curl: (28) Failed to connect to ${ip} port ${port} after 21036 ms: Timed out`); return;
    }
    if ((m = /^(telnet|ssh)(?: (\w+)@)?\s*([\d.]+)$/.exec(line)) && isIp(m[3])) {
      const ssh = m[1] === 'ssh', ip = m[3], q = learn(S, N.talk(S, d, { proto: 'tcp', dst: ip, port: ssh ? 22 : 23 })), E = S.devs[q.end]; c.set({ k: 'pclogin', d, ip, ssh, t: q });
      if (!q.ok) { c.act.no = 'net'; c.say(ssh ? `ssh: connect to host ${ip} port 22: Connection timed out` : `Connecting To ${ip}...Could not open connection to the host, on port 23: Connect failed`); return; }
      if (ssh && E.k === 'srv' && E.web) { c.say(`${m[2]}@${ip}'s password: `, `${m[2]}@${E.n.toLowerCase()}:~$`); return; }
      const vty = (E.lines || {}).vty || {}, tr = vty.tr || 'all', allowed = tr === 'all' || tr === m[1];
      if (!/router|switch/.test(E.k) || !allowed || ssh && !E.rsa) { c.act.no = 'refused'; c.say(ssh ? `ssh: connect to host ${ip} port 22: Connection refused` : `Connecting To ${ip}...Could not open connection to the host, on port 23: Connect failed`); return; }
      if (ssh) { const ok = vty.login === 'local' && (E.users || []).includes(m[2]); c.act.no = ok ? '' : 'user'; c.say(`${m[2]}@${ip}'s password: `, ok ? `${E.n}>` : 'Permission denied, please try again.'); return; }
      c.say(`Trying ${ip} ...`, ...(vty.login === 'local' ? ['User Access Verification', '', 'Username: '] : vty.pw ? ['User Access Verification', '', 'Password: '] : ['Password required, but none set', 'Connection closed by foreign host.'])); if (vty.login !== 'local' && !vty.pw) c.act.no = 'nopw'; return;
    }
    if (line === 'ipconfig /renew') { const r = dora(S, d); c.set({ k: 'dora', r }); c.say('', 'Ethernet adapter Ethernet:', '', ...(r.ok ? [`   IPv4 Address. . . . . . . . . . . : ${bare(P.ip)}`, `   Subnet Mask . . . . . . . . . . . : ${maskOf(plen(P.ip))}`, `   Default Gateway . . . . . . . . . : ${P.gw || ''}`.trimEnd()] : ['An error occurred while renewing interface Ethernet : unable to contact your DHCP server. Request has timed out.'])); return; }
    unsure('commande de poste');
  }

  // ---------- Exécution ----------
  const trees = m => (/^(user|exec)$/.test(m) ? [m] : m === 'conf' ? ['conf'] : [m, 'conf']);
  const TINY = /^(running-config|startup-config|logging|access-lists)/;
  function lookupCmd(S, line) {
    const toks = cut(line), m = S.con.m; let best = null;
    for (const t of trees(m)) { const r = parse(TREES[t], toks); if (r.end) return { ...r, mode: t, toks }; if (!best || (r.at ?? 1e4) > (best.at ?? 1e4) || best.err === 'ambiguous' && r.err === 'incomplete') best = r; }
    if (m === 'user' && best.err !== 'ambiguous') { const r = parse(TREES.user, toks); best = r; }
    return { ...best, toks };
  }
  const strip = (S, line) => { let l = line.trim(), d = false; if (!/^(user|exec)$/.test(S.con.m) && /^do\s/i.test(l)) { l = l.replace(/^do\s+/i, ''); d = true; } return { l, d }; };
  // L'écriture complète d'une commande : deux abréviations de la même commande se valent
  function canon(S, line) {
    if (/^(\(geste\)|\w+[>#]\s)/.test(line) || /\?$/.test(line)) return line.replace(/\s+/g, ' ').trim();
    const { l, d } = strip(S, line), [h, ...f] = l.split(/\s+\|\s+/), T = d ? { ...S, con: { ...S.con, m: 'exec' } } : S, r = lookupCmd(T, h);
    if (!r.end) return null;
    const p = f.join('|'), w = /^(\S+)\s+(.*)$/.exec(p), k = w && ['include', 'exclude', 'section', 'begin'].find(x => x.startsWith(w[1].toLowerCase()));
    return (d ? 'do ' : '') + r.canon + (p ? ` | ${k || '?'} ${w ? w[2] : ''}` : '');
  }
  function filter(c, f) {
    const m = /^(\S+)\s+(.+)$/.exec(f.trim()), k = m && ['include', 'exclude', 'section', 'begin'].filter(x => x.startsWith(m[1].toLowerCase())); if (!k || k.length !== 1) unsure('filtre');
    let re; try { re = new RegExp(m[2]); } catch { unsure('filtre'); }
    const L = c.out, w = k[0]; c.act.filter = { w, re: m[2], from: L.length };
    if (w === 'include') c.out = L.filter(l => re.test(l)); else if (w === 'exclude') c.out = L.filter(l => !re.test(l)); else if (w === 'begin') { const i = L.findIndex(l => re.test(l)); c.out = i < 0 ? [] : L.slice(i); }
    else { const out = []; let on = false; L.forEach(l => { if (/^\S/.test(l)) on = re.test(l); else if (!l) on = false; if (on) out.push(l); }); c.out = out; }
  }
  const stamp = (D, l) => (D.ts && /^%[A-Z_]+-\d-/.test(l) ? `*Dec 29 ${NOW}: ${l}` : l);
  function exec(S0, line) {
    const S = copy(S0); delete S.synced;
    let c = ctxOf(S);
    const g = /^\(geste\) (débrancher|rebrancher) (\S+) (\S+)$/.exec(line), far = /^(\w[\w-]*)([>#]) (.+)$/.exec(line), before = snap(S);
    let m;
    const log = (...l) => { if (!c.quiet) c.out.push(...l.map(x => stamp(c.D, x))); };
    if (g) { const w = N.wireAt(S, g[2], g[3]); if (!w) unsure('câble inconnu'); const cutIt = g[1] === 'débrancher'; if (!!w[4] === cutIt) unsure('déjà fait'); if (cutIt) w[4] = 1; else w.length = 4; c.set({ k: 'cable', cut: cutIt, d: g[2], n: g[3], w: w.slice(0, 4) }); }
    else if ((m = /^\(geste\) brancher (\S+) sur (\S+) (\S+)$/.exec(line))) {
      const [, x, sw, p] = m, X1 = S.devs[x], port = X1 && (X1.k === 'switch' ? 'Fa0/1' : 'e');
      if (!X1 || !S.devs[sw] || !S.devs[sw].ifs[p] || S.wires.some(w => !w[4] && (w[0] === x || w[2] === x))) unsure('déjà branché');
      const was = N.wireAt(S, sw, p); S.wires = S.wires.filter(w => w !== was); S.wires.push([x, port, sw, p]); c.set({ k: 'cable', d: sw, n: p, plug: x, w: [x, port, sw, p] });
    } else if ((m = /^\(geste\) (\S+) prétend être ([\d.]+)$/.exec(line))) {
      const x = m[1], ip = m[2], P = S.devs[x], o = P && farOf(S, x, 'e'); if (!o || S.devs[o.d].k !== 'switch') unsure('pas de câble');
      const D = S.devs[o.d], v = N.accessOf(conf(D, o.n)), no = (D.dai || []).includes(v) && !D.ifs[o.n].at && !(D.bind || []).some(b => b.mac === P.mac && b.ip === ip), vic = Object.keys(S.devs).find(y => y !== x && S.devs[y].k === 'pc' && S.devs[y].ip);
      c.set({ k: 'spoof', d: x, sw: o.d, ip, no, vic });
      if (no) { const l = `%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (Res) on ${o.n}, vlan ${v}.([${P.mac}/${ip}/${S.devs[vic].mac}/${bare(S.devs[vic].ip)}/12:04:31 UTC ${C.DAY}])`; D.logb = [...(D.logb || []), l]; if (o.d === S.con.d) log(l); }
    } else if (far) {
      const d = Object.keys(S.devs).find(x => S.devs[x].n === far[1] || x === far[1]); if (!d) unsure('équipement inconnu');
      if (far[2] === '>' && /pc|srv/.test(S.devs[d].k)) pc(c, d, far[3]);
      else { const back = S.con; if (!/router|switch/.test(S.devs[d].k)) unsure('équipement'); S.con = { d, m: 'exec' }; c = ctxOf(S); body(c, S, far[3], true); if (!/^(show|ping|trace)/.test(c.act.k)) unsure('lecture seulement'); c.act.remote = d; S.con = back; }
    } else body(c, S, line);
    // Le lien d'abord, HSRP ensuite : le protocole ne réagit qu'une fois l'interface montée
    const late = []; settle(S, (...l) => l.forEach(x => (/^%HSRP/.test(x) ? late.push(x) : log(x)))); changes(before, S, log); log(...late);
    if (S.synced) { c.act.vtp = [...new Set(S.synced)]; delete S.synced; }
    return { state: S, out: c.out.map(l => l.replace(/\s+$/, '')).join('\n').replace(/^\n+/, '').replace(/\n+$/, ''), act: c.act };
  }
  const caret = (S, at) => ' '.repeat(prompt(S).length + at) + '^';
  function body(c, S, line, remote) {
    if (/\?$/.test(line)) { const { l, d } = strip(S, line); if (d) unsure('aide après do'); ask(c, l === '?' ? '?' : l); return; }
    const { l, d } = strip(S, line), [h, ...f] = l.split(/\s+\|\s+/), mode = S.con, off = line.length - line.trimStart().length + (d ? line.trimStart().length - l.length : 0);
    if (d) S.con = { ...mode, m: 'exec' };
    const r = lookupCmd(S, h), wrong = at => { c.out = []; c.say((remote ? ' '.repeat(at) + '^' : caret({ ...S, con: mode }, at + off)), "% Invalid input detected at '^' marker."); };
    if (!r.end) {
      c.set({ k: 'err', err: r.err, at: r.at, i: r.i, word: r.i === undefined ? '' : r.toks[r.i].w, elsewhere: r.err === 'invalid' ? whereElse(S, h) : null });
      if (r.err === 'incomplete') c.say('% Incomplete command.'); else if (r.err === 'ambiguous') c.say(`% Ambiguous command:  "${h}"`);
      else if (r.toks.length === 1 && /^(user|exec)$/.test(S.con.m) && r.i === 0) { c.act.dns = 1; c.say(`Translating "${h}"...domain server (255.255.255.255)`, '% Unknown command or computer name, or unable to find computer address'); }
      else wrong(r.at);
      if (d) S.con = mode; return;
    }
    if (!d && r.mode === 'conf' && S.con.m !== 'conf') { c.act.up = S.con.m; S.con = { d: S.con.d, m: 'conf', x: {} }; }
    c.canon = r.canon; c.toks = r.toks; r.end.fn(c, ...r.args);
    if (d) { S.con = mode; c.act.via = 'do'; }
    if (c.bad) { S.con = mode; wrong(c.bad.at); return; }
    if (f.length) filter(c, f.join('|'));
  }
  // La même commande serait-elle valable dans un autre mode ?
  const whereElse = (S, h) => ['exec', 'conf', 'if', 'line', 'vlan'].find(m => m !== S.con.m && parse(TREES[m], cut(h)).end) || null;
  const snap = S => { const o = { up: {}, adj: {} }; Object.keys(S.devs).forEach(d => { if (!/router|switch/.test(S.devs[d].k)) return; ifNames(S.devs[d]).forEach(n => { const i = S.devs[d].ifs[n]; o.up[d + '/' + n] = i.off ? 'off' : wireUp(S, d, n) || /^Lo/.test(n) ? 'up' : 'down'; }); if (S.devs[d].ospf) o.adj[d] = N.ospfNbrs(S, d).map(x => x.rid + '|' + x.on); }); return o; };
  function changes(a, S, log) {
    const b = snap(S), d = S.con.d, id = (S.devs[d].ospf || {}).id;
    Object.keys(b.up).filter(k => k.startsWith(d + '/') && !/\./.test(k)).forEach(k => {
      const n = k.slice(d.length + 1), x = a.up[k], y = b.up[k], L = long(n); if (x === y || !x && y !== 'up' || S.devs[d].ifs[n].err) return;
      if (y === 'off') log(`%LINK-5-CHANGED: Interface ${L}, changed state to administratively down`); else log(`%LINK-3-UPDOWN: Interface ${L}, changed state to ${y}`);
      if (y === 'up' || x === 'up') log(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${L}, changed state to ${y === 'up' ? 'up' : 'down'}`);
    });
    const p = a.adj[d] || [], q = b.adj[d] || [];
    q.filter(x => !p.includes(x)).forEach(x => { const [r, n] = x.split('|'); log(`%OSPF-5-ADJCHG: Process ${id}, Nbr ${r} on ${long(n)} from LOADING to FULL, Loading Done`); });
    if (id) p.filter(x => !q.includes(x)).forEach(x => { const [r, n] = x.split('|'); log(`%OSPF-5-ADJCHG: Process ${id}, Nbr ${r} on ${long(n)} from FULL to DOWN, Neighbor Down: ${up(S, d, n) ? 'Dead timer expired' : 'Interface down or detached'}`); });
  }
  function run(line, S) {
    try { const r = exec(S, line); return { ...r, sure: true, exact: true }; } catch (e) { if (e instanceof Unsure) return { state: copy(S), out: '', act: { k: 'unsure', why: e.message }, sure: false }; throw e; }
  }
  Object.values(TREES).forEach(t => walkTree(t, ''));
  Object.assign(C, { run, canon, settle, dora, lsdb, ribText, hsState, hsGroup, cdp: (S, d) => cdp(ctxOf({ ...S, con: { d, m: 'exec' } })), bundled, roleIn, seg, linkLocal, synced: (S, d) => synced(ctxOf({ ...S, con: { d, m: 'exec' } })) });
  void [TINY, ALL, LEVELS, lenOf, readIf];
})();
