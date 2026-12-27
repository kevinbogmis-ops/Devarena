// ==========================================================================
// DEVARENA - SCÈNE VIVANTE RÉSEAU : UN FILM PAR COMMANDE
// La commande est rejouée par le petit réseau de la page (scene-net-sim.js). Son récit (« route choisie »,
// « question ARP », « jeté par la règle »...) devient les chapitres du film : rien n'est inventé ici.
// PLAY : un récit par commande. SAY : les textes propres à une étape. TOURS : les étapes sans commande.
// Dépend de scene3d.js, scene-net-sim.js et scene-net.js.
// ==========================================================================

const NetFilms = (() => {
  const Sim = NetSim, W = NetWorld;
  const q = s => '`' + s + '`';
  const nameOf = (X, id) => (id === 'poste' ? 'ta machine' : id === 'gw' ? 'la passerelle' : id === 'r' ? 'le routeur' : id === 'web' ? 'Internet' : q(id));
  const deOf = (X, id) => ('de ' + nameOf(X, id)).replace(/^de le /, 'du ');
  const Cap = s => (s[0] === '`' ? s : s[0].toUpperCase() + s.slice(1));

  // --- Outils de récit ---
  const ch = (X, d, title, text, focus) => X.F.chapter(d, title, text, focus === undefined ? null : focus);
  const HOST = (X, id, w = 400) => ['h:' + id, w];
  const PANEL = (X, id) => (X.L.panels[id] ? ['pn:' + id, 430] : HOST(X, id));
  // Un paquet se déplace (ou attend) entre les fractions a et b du chapitre
  function move(X, c, path, label, a = 0, b = 1, tone = 'ok', more = {}) {
    X.F.pk.push({ t0: c.s + a * c.d, t1: c.s + b * c.d, path, label, tone, ...more });
    if (path.length > 1) { c.cue(more.quiet ? 'start' : 'send', a); if (!more.quiet) c.cue(tone === 'bad' ? 'deny' : 'arrive', b); }
    return c;
  }
  const hold = (X, c, at, label, a, b, tone, more) => move(X, c, [at], label, a, b, tone, more);
  // Les changements d'état dus à la commande : chacun apparaît (ou s'efface) dans ce chapitre
  function settle(X, c, state, a = 0.2, b = 0.7, only = null) {
    const next = W.facts(state, X.L), list = [];
    const all = new Set([...X.cur.keys(), ...next.keys()]);
    all.forEach(k => { if (X.cur.has(k) !== next.has(k) && (!only || only(k))) list.push([k, next.has(k) ? 1 : 0]); });
    list.forEach(([k, on], i) => { const s = a + (b - a) * 0.4 * i / Math.max(1, list.length); c.set(k, 1 - on, on, s, s + (b - a) * 0.6); if (on) X.cur.set(k, next.get(k)); else X.cur.delete(k); });
    if (list.length) c.cue(list.some(l => l[1]) ? 'land' : 'drop', b);
    // Les compteurs et la MTU
    state.hosts.forEach(h => {
      const was = Sim.host(X.state, h.id);
      h.ifs.forEach(i => { const w = was && Sim.iface(was, i.n); if (w && w.mtu !== i.mtu) c.set(`mtu:${h.id}/${i.n}`, w.mtu || 1500, i.mtu || 1500, a, b); });
      const rules = (o, k) => ((k === 'fw' ? o.fw : (o.nft || {}).rules) || []).map(r => [`${k === 'fw' ? 'fw' : 'nf'}:${h.id}/${r.port}`, r.pk || 0]);
      ['fw', 'nf'].forEach(k => rules(h, k).forEach(([id, n]) => { const old = was && rules(was, k).find(x => x[0] === id); if (old && old[1] !== n) c.set('pk:' + id, old[1], n, a, b); }));
    });
    X.state = state;
    return list.length;
  }
  const ask = (X, c, host, label, a = 0, b = 0.45) => { const G = X.G; c.send([G.spot('cli'), [G.spot('cli')[0], G.spot('cli')[1], 2], G.core(host)], label, a, b, 'warm'); return c.set('typed', 0, 1, 0, 0.25).cue('key', 0.05).glow('h:' + host, b, 1); };
  const row = (X, h, r) => `rt:${h}/${r.to}/${r.via || r.dev}`;

  // --- Le voyage d'un paquet ---
  const label = (X, p) => `${p.src || '?'} → ${p.dst}${p.port ? ' : ' + p.port : ''}${/^(7|8|11|27)$/.test(X.L.n) && p.proto === 'icmp' ? ', TTL ' + p.ttl : ''}`;
  const target = (X, e) => (e.peer ? peerAt(X, e.peer) : X.G.port(e.to, e.todev));
  const peerAt = (X, id) => { const p = X.G.peer(id); return [p[0] + 0.7, p[1] + 1.4, 0.7]; };
  const doorAt = (X, h, d) => { const p = X.G.door(h, d.port, d.proto || 'tcp'); return [p[0] + 0.6, p[1] + 1.1, 0.5]; };
  const loopPath = (X, h) => { const a = X.G.core(h), b = X.G.port(h, 'lo'); return [a, [b[0], b[1], 1.3], b, [b[0], b[1] + 0.2, 1.3], a]; };
  // Le chemin complet d'un aller, d'un bloc
  function full(X, ev) {
    const out = [X.G.core(ev[0].at)];
    ev.forEach(e => {
      if (e.k === 'loop') out.push(...loopPath(X, e.at).slice(1));
      if (e.k === 'hop') { out.push(X.G.port(e.at, e.dev), target(X, e)); if (!e.peer && e.to !== 'web') out.push(X.G.core(e.to)); }
    });
    return out;
  }
  const flat = a => a.filter((p, i) => !i || p.some((v, k) => v !== a[i - 1][k]));
  function goPath(X, t) { const p = full(X, t.go); if (t.door) p.push(doorAt(X, t.end.at, t.door)); return flat(p); }
  function backPath(X, t) { return flat(t.back.length ? [...(t.door ? [doorAt(X, t.end.at, t.door)] : []), ...full(X, t.back)] : goPath(X, t).slice().reverse()); }

  const inNet = (X, h, ip) => { const r = Sim.lookup(h, ip); return r && r.direct; };
  // Le voyage, saut par saut. Rend true si le paquet est arrivé
  function trip(X, act, t, o = {}) {
    const G = X.G, ev = t.go, S0 = act.after, neighOn = X.L.n === 9;
    if (o.brief) return true;
    const hop = [];
    let cur = { hop: null, ev: [] };
    ev.forEach(e => { if (e.k === 'hop' && !(e.at === 'br0')) { hop.push(cur); cur = { hop: e, ev: [] }; } else if (e.k === 'hop') cur.over = e; else cur.ev.push(e); });
    hop.push(cur);
    const wrapped = ev.some(e => e.k === 'wrap'), more = () => (wrapped ? { outer: true } : {});
    hop.forEach((s, i) => {
      const at = s.over ? s.over.to : s.hop ? (s.hop.to) : t.from, has = k => s.ev.find(e => e.k === k), next = hop[i + 1] && hop[i + 1].hop, me = nameOf(X, at);
      if (!i) { // au départ
        const r = has('route'), first = s.ev[0];
        if (first.k === 'loop') {
          const lost = has('loss'), slow = t.delay > 0, name = t.proto === 'icmp' ? 'Un tour sur place' : 'La demande ne sort pas de la machine';
          const c = ch(X, slow ? 3 : 1.9, slow ? 'Le paquet attend dans la file' : name, slow ? `\`netem\` le retient ${t.delay * 1000} ms avant de le laisser passer. Dans les deux sens, cela fait ${t.delay * 2000} ms.` : lost ? 'Il part vers `lo`, comme d\'habitude.' : `${q(ev[0].p.dst)} désigne la machine elle-même : le paquet part par ${q('lo')} et revient aussitôt au noyau.`, ['if:' + at + '/lo', 380]);
          const p = loopPath(X, at);
          if (lost) { move(X, c, p.slice(0, 3), label(X, ev[0].p), 0.05, 0.95, 'ok'); const c2 = ch(X, 1.8, 'Jeté', `La règle demande 100 % de perte : aucun paquet ne ressort de ${q('lo')}.`, ['if:' + at + '/lo', 380]); hold(X, c2, p[2], 'perdu', 0, 0.8, 'bad'); c2.cue('deny', 0.1); return; }
          move(X, c, slow ? p.slice(0, 3) : p, label(X, ev[0].p), 0.05, slow ? 0.35 : 0.95);
          if (slow) { hold(X, c, p[2], '100 ms', 0.35, 0.7, 'warm'); move(X, c, p.slice(2), '', 0.7, 0.98); }
          return;
        }
        if (first.k === 'noroute') {
          ask(X, ch(X, 1.6, 'Le noyau reçoit la demande', `Destination : ${q(ev[0].p.dst)}. Avant d'envoyer quoi que ce soit, il lui faut une route.`, HOST(X, at)), at, act.name);
          const c = ch(X, 2.6, 'Aucune route', `${Cap(me)} compare ${q(ev[0].p.dst)} à chaque ligne de sa table. Rien ne correspond, et il n'y a pas de ligne \`default\`.`, PANEL(X, at));
          hold(X, c, G.core(at), 'vers ' + ev[0].p.dst, 0.05, 0.95, 'bad');
          (X.S.rows[at] || []).filter(x => X.cur.has(x.k)).forEach((x, k, l) => c.set('no:' + x.k, 0, 1, 0.15 + 0.5 * k / l.length, 0.3 + 0.5 * k / l.length).set('no:' + x.k, 1, 0, 0.85, 1));
          c.cue('read', 0.2).cue('deny', 0.8);
          return;
        }
        const R = r.route, dst = r.p.dst, tun = has('wrap'), big = has('toobig');
        let c = ch(X, 2.1, 'Par où partir ?', tun ? `${q(dst)} appartient au réseau du tunnel : la sortie est \`tun0\`.` : inNet(X, Sim.host(S0, at), dst) ? `${q(dst)} est sur le même réseau que ${me} : livraison directe, sans passerelle.` : R.to === 'default' ? `${q(dst)} n'est pas dans son réseau. La ligne \`default\` répond : confier le paquet à ${q(R.via)}.` : `La ligne ${q(R.to)} correspond : confier le paquet à ${q(R.via)}.`, PANEL(X, at));
        hold(X, c, G.core(at), label(X, r.p), 0.1, 0.62);
        if (X.L.panels[at] === 'routes') c.glow(row(X, at, R), 0.15, 1);
        c.cue('read', 0.2);
        if (tun) {
          hold(X, c, G.core(at), '', 0.62, 1);
          const w = tun.outer; c = ch(X, 2.4, 'Un paquet dans un paquet', `Le ping (${r.p.src} → ${dst}) est glissé dans une autre enveloppe, adressée de ${q(w.src)} à ${q(w.dst)}. Le routeur ne lira que celle-ci.`, HOST(X, at));
          hold(X, c, G.core(at), `${w.src} → ${w.dst}`, 0, 0.55, 'ok', { outer: true }); c.cue('wall', 0.05); move(X, c, [G.core(at), G.port(at, 'va')], '', 0.55, 1, 'ok', { outer: true, quiet: 1 });
          return;
        }
        const size = big || r.p.size ? { size: r.p.size } : {};
        if (big) {
          const c2 = ch(X, 2.6, 'Il ne passe pas sous l\'arche', `${r.p.size} octets avec les en-têtes, pour une MTU de ${big.mtu}. Avec \`-M do\`, le découper est interdit : le noyau refuse de l'envoyer.`, ['if:' + at + '/' + big.dev, 420]);
          const p = G.port(at, big.dev); move(X, c, [G.core(at), [p[0] - 0.9, p[1], 0.4]], '', 0.62, 1, 'ok', { ...size, quiet: 1 });
          hold(X, c2, [p[0] - 0.75, p[1], 0.4], `${r.p.size} octets`, 0, 0.95, 'bad', size); c2.cue('wall', 0.1).cue('deny', 0.3).glow('gauge', 0.05, 0.8);
          return;
        }
        move(X, c, [G.core(at), G.port(at, r.route.dev)], '', 0.62, 1, 'ok', { ...size, quiet: 1 });
        arp(X, s, t, at, neighOn, size);
        if (has('silent')) nobody(X, has('silent'), at, s.hop, t);
        return;
      }
      // Un saut : le câble, puis ce que fait la machine d'en face
      const e = s.hop, A = G.port(e.at, e.dev), B = target(X, e), size = e.p.size ? { size: e.p.size } : {}, R = has('route'), nat = has('nat'), back = has('unnat'), inC = e.peer || at === 'web' ? [] : [G.core(at)];
      let title, text, tone = 'ok';
      if (has('drop')) { title = 'Une règle correspond'; text = `Port ${e.p.port}, en traversée : la règle dit \`DROP\`. Le paquet est jeté, et ${nameOf(X, t.from)} n'en saura rien.`; tone = 'bad'; } else if (has('nofwd')) { title = 'Le routeur s\'arrête là'; text = `Ce paquet n'est pas pour lui, et \`ip_forward\` vaut 0 : Linux ne transmet pas ce qui ne lui est pas destiné. Il le jette, sans prévenir.`; tone = 'bad'; } else if (has('ttl0')) { title = 'TTL à zéro'; text = `${Cap(me)} retire 1 au TTL. Arrivé à zéro, le paquet est jeté.`; tone = 'warm'; } else if (has('noroute')) { title = 'Le routeur ne sait pas où l\'envoyer'; text = `Aucune ligne de sa table ne couvre ${q(e.p.dst)}.`; tone = 'bad'; } else if (R || nat) {
        title = nat && at === 'r' ? 'Le routeur change l\'expéditeur' : `${Cap(me)} fait suivre`;
        text = nat && at === 'r' ? `En sortant par ${q(nat.p.src && R ? R.route.dev : '')}, ${q(nat.was)} devient ${q(nat.p.src)}. Il note la correspondance pour la réponse.` : at === 'gw' ? `Elle remplace l'adresse privée ${q(e.p.src)} par son adresse publique, puis envoie le paquet sur Internet.` : `Il lit la destination ${q(e.p.dst)}, retire 1 au TTL et choisit la sortie ${q(R.route.dev)}.${wrapped ? ' Il ne voit pas ce qu\'il y a dedans.' : ''}`;
      } else if (has('silent')) { title = 'Personne à cette adresse'; text = `Le paquet part sur Internet, mais aucune machine ne répond pour ${q(e.p.dst)}.`; tone = 'bad'; } else if (e.peer) { const p = X.S.peers.find(x => x.id === e.peer); title = `Arrivé chez ${q(p.name)}`; text = o.arrive || `${q(p.ip)} reçoit le paquet.`; } else {
        title = `Arrivé chez ${me}`; text = o.arrive || (wrapped ? `${Cap(me)} ouvre l'enveloppe extérieure et trouve le ping d'origine.` : `L'adresse ${q(e.p.dst)} est la sienne : ${at === 'r' ? 'il' : 'elle'} garde le paquet.`);
      }
      const c = ch(X, R || nat || has('drop') ? 2.4 : 2, title, text, [G.mid(e.at, s.over ? s.over.to : at), 620]);
      const sw = s.over ? [G.core('br0'), G.port('br0', s.over.dev), G.port(s.over.to, s.over.todev)] : [];
      const lab0 = wrapped && ev.find(x => x.k === 'wrap') ? `${ev.find(x => x.k === 'wrap').outer.src} → ${ev.find(x => x.k === 'wrap').outer.dst}` : label(X, e.p);
      const stop = has('drop') ? [[G.P(at).x + G.P(at).w / 2 - 1.55, 2.35, 0.7]] : has('nofwd') ? [[G.P(at).x + G.P(at).w / 2 - 1.3, 2.2, 1]] : inC;
      move(X, c, flat([A, B, ...sw, ...stop]), lab0, 0, R || nat ? 0.5 : 0.7, 'ok', { ...size, ...more() });
      if (s.over) { X.L.panels.br0 && settle(X, c, S0, 0.35, 0.8); }
      if (tone !== 'ok') { hold(X, c, (stop[0] || B), has('ttl0') ? 'TTL 0' : has('silent') ? '?' : 'jeté', 0.7, 1, tone); if (has('drop')) { c.set('fence:hit', 0, 1, 0.55, 0.7).set('fence:hit', 1, 0, 0.9, 1).glow(`fw:${at}/${e.p.port}`, 0.4, 1).cue('wall', 0.7); } c.cue('deny', 0.72); }
      if (R || nat) {
        const p2 = (nat && nat.p) || R.p; hold(X, c, G.core(at), nat && at === 'gw' ? 'adresse publique → ' + p2.dst : wrapped ? lab0 : label(X, p2), 0.5, 0.78, nat ? 'warm' : 'ok', more()); c.cue('read', 0.55);
        if (R && X.L.panels[at] === 'routes') c.glow(row(X, at, R.route), 0.5, 0.95);
        if (next) move(X, c, [G.core(at), G.port(at, R.route.dev)], '', 0.78, 1, 'ok', { quiet: 1, ...more() });
        if (nat && at === 'r') settle(X, c, S0, 0.5, 0.8, k => /^tr:/.test(k));
      }
      if (back) c.cue('read', 0.6);
      if (has('unwrap') && !wrapped) c.cue('land', 0.7);
      arp(X, s, t, at, neighOn, size);
    });
    return t.go[t.go.length - 1].k === 'here';
  }
  // La question ARP, avant le premier envoi à un voisin
  function arp(X, s, t, at, loud, size) {
    const e = s.ev.find(x => x.k === 'arp');
    if (!e) return;
    const G = X.G, A = G.port(at, e.dev);
    if (!loud) return;
    const c = ch(X, 3, `Qui a ${q(e.ip)} ?`, `Sur le câble, il faut une adresse MAC. ${Cap(nameOf(X, at))} crie la question à tout le réseau local ; seul le propriétaire de l'adresse répond.`, [G.mid(at, e.to), 620]), B = G.port(e.to, e.todev);
    move(X, c, [A, B, G.core(e.to)], `Qui a ${e.ip} ?`, 0.05, 0.42, 'warm');
    move(X, c, [G.core(e.to), B, A, G.core(at)], `C'est moi : ${e.mac}`, 0.5, 0.92, 'ok', size);
    const c2 = ch(X, 1.8, 'La réponse est notée', `${Cap(nameOf(X, at))} garde la correspondance dans sa table des voisins. ${Cap(nameOf(X, e.to))} a fait pareil. La question ne sera plus posée pour les paquets suivants.`, PANEL(X, at));
    settle(X, c2, X.lastState, 0.1, 0.7, k => /^ne:/.test(k));
    hold(X, c2, A, '', 0, 1);
  }
  function nobody(X, e, at, _hop, t) {
    const G = X.G, dev = e.dev || (t.go.find(x => x.k === 'route') || { route: {} }).route.dev, A = G.port(at, dev);
    const c = ch(X, 2.6, `Qui a ${q(e.ip)} ?`, 'La question ARP part sur le réseau local, et personne ne répond : sans adresse MAC, le paquet ne peut pas être livré.', HOST(X, at));
    move(X, c, [A, [A[0] + 1.6, A[1], A[2]]], `Qui a ${e.ip} ?`, 0.05, 0.5, 'warm'); hold(X, c, A, 'personne', 0.55, 1, 'bad'); c.cue('deny', 0.6);
  }
  // La réponse
  function reply(X, act, t, lab, title, text, o = {}) {
    const un = t.back.find(e => e.k === 'unnat'), last = t.back[t.back.length - 1], fail = t.back.length && last.k !== 'here';
    const c = ch(X, o.d || 2.2, fail ? 'La réponse se perd' : title, fail ? `${Cap(nameOf(X, t.end.at))} a bien reçu le paquet, mais ne sait pas comment répondre à ${q(t.go[t.go.length - 1].p.src)}.` : text + (un && !/table|noté/.test(text) ? ` Au retour, le routeur retrouve ${q(un.p.dst)} dans sa table et lui rend sa réponse.` : ''), o.focus || (t.go[0].k === 'loop' ? HOST(X, t.from, 520) : null));
    if (fail) { hold(X, c, X.G.core(last.at), 'aucune route', 0.1, 1, 'bad'); c.cue('deny', 0.3); return c; }
    move(X, c, t.go[0].k === 'loop' ? flat([...(t.door ? [doorAt(X, t.from, t.door)] : []), ...loopPath(X, t.from)]) : backPath(X, t), lab, 0.05, 0.85, o.tone || 'ok', t.go.some(e => e.k === 'wrap') ? { outer: true } : {});
    if (un) c.glow(`tr:r/${un.p.dst}`, 0.35, 0.8);
    return c;
  }
  const spare = (X, c, a = 0.35, b = 0.95) => { c.print(X.ctx.out.length, a, b); X.printed = true; return c; };
  const WAIT = (X, sec, from, code) => { const c = ch(X, 2.2, 'Rien ne revient', `${Cap(nameOf(X, from))} attend${sec ? ` ${sec} seconde${sec > 1 ? 's' : ''}` : ''}, puis abandonne. ${code || ''}`, HOST(X, from)); hold(X, c, X.G.core(from), '…', 0.05, 0.9, 'warm'); c.cue('read', 0.2).cue('read', 0.5).cue('deny', 0.92); return c; };

  // --- Un récit par commande ---
  const PLAY = {
    ping(X, act) {
      const t = act.talk;
      if (act.nameless) { const c = ch(X, 2, 'Un nom à traduire', 'Avant d\'envoyer quoi que ce soit, il faut l\'adresse qui correspond à ce nom. Personne ne la connaît ici.', HOST(X, act.host)); ask(X, c, act.host, 'ping'); return; }
      X.done(`${t.verdict === 'ok' ? 'Ça répond' : t.verdict === 'noroute' ? 'Injoignable : pas de route' : t.verdict === 'toobig' ? 'Trop gros pour ce lien' : 'Pas de réponse'}`,
        t.verdict === 'ok' ? `L'aller et le retour fonctionnent entre ${nameOf(X, t.from)} et ${q(t.dst)}. Cela ne dit rien des services : ils se testent port par port.` : t.verdict === 'noroute' ? 'Le noyau refuse tout de suite : rien n\'est sorti de la machine.' : t.verdict === 'toobig' ? 'L\'erreur est locale : le paquet n\'a jamais quitté la machine.' : 'Machine éteinte, pare-feu, route manquante : le silence ne dit pas lequel.');
      trip(X, act, t);
      if (t.verdict === 'ok') { const n = act.count; reply(X, act, t, 'réponse' + (/^(7|8|11|27)$/.test(X.L.n) && t.ttl ? `, TTL ${t.ttl}` : ''), n > 1 ? `Et on recommence, ${n} fois` : 'La réponse revient', n > 1 ? `Un essai par seconde. ${q('ping')} chronomètre chaque aller-retour et fait le compte à la fin.` : `${Cap(t.end.peer ? q(t.dst) : nameOf(X, t.end.at))} renvoie le même contenu. \`ping\` a chronométré l'aller-retour.`); } else if (t.verdict === 'timeout') { if (t.why.startsWith('back:')) reply(X, act, t, '', '', ''); else if (t.why !== 'loss') WAIT(X, 0, t.from, 'Résultat : 100 % de perte.'); }
    },
    traceroute(X, act) {
      const list = act.talks, dst = act.argv[act.argv.length - 1];
      X.done('Le premier routeur s\'est montré', 'Les étoiles ne disent pas que la route est coupée : ces routeurs transmettent, mais ne répondent pas à ce genre de question.');
      if (list[0].verdict === 'noroute') { trip(X, act, list[0]); return; }
      list.slice(0, 3).forEach((t, k) => {
        const dead = t.verdict === 'ttl', far = t.verdict === 'ok' && !t.peer, c = ch(X, 2.7, dead ? `TTL ${k + 1} : il meurt au routeur` : far ? 'Arrivé à destination' : `TTL ${k + 1} : plus loin, sans réponse`,
          dead ? `Le premier paquet n'a droit qu'à un saut. Le routeur le jette et prévient : « temps dépassé ». Son adresse est dans le message : ${q(t.by)}.` : far ? `Avec un saut de plus, ${q(dst)} répond elle-même. La liste est finie.` : k > 1 ? 'Un routeur de plus sur le chemin, et toujours aucun message en retour : `* * *`.' : 'Il passe la passerelle et meurt un peu plus loin. Ce routeur-là ne prévient pas : `* * *`.');
        const p = full(X, t.go);
        move(X, c, dead || far ? flat(p) : flat([...p.slice(0, -1), [p[p.length - 1][0] - 0.6, p[p.length - 1][1], 0.5]]), 'TTL ' + (k + 1), 0.05, 0.5);
        if (dead || far) move(X, c, flat(p).reverse(), dead ? 'temps dépassé' : 'arrivé', 0.55, 0.95, dead ? 'warm' : 'ok'); else { hold(X, c, [p[p.length - 1][0] - 0.6, p[p.length - 1][1], 0.5], '?', 0.5, 0.95, 'bad'); c.cue('deny', 0.55); }
      });
      if (list.length > 3) ch(X, 1.6, 'Et ainsi de suite', `Un saut de plus à chaque fois, jusqu'à ${q(dst)} ou jusqu'à la limite donnée par \`-m\`.`).cue('read', 0.3);
    },
    ip(X, act) {
      const { obj, verb } = act, h = act.host;
      if (act.did && !(act.did[0] === 'pins')) { change(X, act); return; }
      if (act.err && verb !== 'get') { refuse(X, act); return; }
      if (obj === 'route' && verb === 'get') {
        const { ip, r } = act.look;
        const c = ch(X, 2, 'Une question, pas un envoi', `Quel chemin prendrait un paquet pour ${q(ip)} ? Le noyau consulte sa table ; rien ne sort de la machine.`, PANEL(X, h));
        ask(X, c, h, 'vers ' + ip + ' ?');
        const c2 = ch(X, 2.2, !r ? 'Aucune ligne ne convient' : r.local ? 'C\'est moi' : 'La ligne la plus précise gagne', !r ? `Ni réseau correspondant, ni ligne \`default\` : ${q(ip)} est injoignable d'ici.` : r.local ? `${q(ip)} est une adresse de la machine : tout reste sur place.` : r.direct ? `${q(ip)} appartient à ${q(r.to)} : sortie directe par ${q(r.dev)}, sans routeur.` : `${r.to === 'default' ? 'Rien de plus précis que `default`' : `${q(r.to)} contient cette adresse`} : le paquet irait chez ${q(r.via)}, par ${q(r.dev)}.`, PANEL(X, h));
        (X.S.rows[h] || []).filter(x => X.cur.has(x.k)).forEach(x => { if (r && !r.local && x.k === row(X, h, r)) c2.glow(x.k, 0.2, 1); else c2.set('no:' + x.k, 0, 0.7, 0.05, 0.25).set('no:' + x.k, 0.7, 0, 0.5, 0.7); });
        if (r && !r.local) c2.glow(`if:${h}/${r.dev}`, 0.4, 1);
        c2.cue('read', 0.1).cue(r ? 'pick' : 'deny', 0.6);
        X.done(r ? 'Le chemin est connu' : 'Injoignable d\'ici', r ? 'Aucun paquet envoyé : c\'est la décision du noyau, pas la preuve que ça répond.' : 'Il manque une route. Tu sais maintenant où chercher.');
        return;
      }
      const what = { address: 'adresses', link: 'cartes', route: 'routes', neigh: 'voisins' }[obj] || 'interfaces', cards = X.S.cards(h).filter(i => (!act.one || i.n === act.one) && X.cur.has(`if:${h}/${i.n}`));
      const list = obj === 'route' ? (X.S.rows[h] || []).map(r => r.k).filter(k => X.cur.has(k)) : obj === 'neigh' ? (X.S.rows[h] || []).map(r => r.k).filter(k => X.cur.has(k)) : cards.map(i => `if:${h}/${i.n}`);
      if (X.L.topo === 'map') { drop(X, act, 'Où tombe l\'adresse du conteneur ?', 'Docker a choisi une adresse dans la plage `172.16.0.0/12` : privée, donc invisible depuis Internet.'); return; }
      const c = X.say('a', 1.9, `${q('ip')} demande au noyau`, `La liste des ${what} est tenue par le noyau de ${h === 'poste' ? 'ta machine' : nameOf(X, h)}. ${q('ip')} la lit, sans rien changer.`, PANEL(X, h));
      ask(X, c, h, 'ip ' + (obj === 'address' ? 'address' : obj));
      const c2 = X.say('b', 2.2, list.length ? `${list.length} ${list.length > 1 ? what : what.replace(/s$/, '')}` : 'Rien pour l\'instant', list.length ? 'Une ligne de la réponse pour chacune.' : 'La liste existe, mais elle est vide.', obj === 'route' || obj === 'neigh' || X.L.panels[h] === 'addrs' ? PANEL(X, h) : HOST(X, h));
      list.forEach((k, i) => c2.glow(k, 0.1 + 0.6 * i / list.length, 0.4 + 0.6 * i / list.length).cue('read', 0.12 + 0.6 * i / list.length, i));
      if (!list.length) c2.glow('pn:' + h, 0.1, 0.9);
      if (!X.F.done) X.done(...(X.sayOf('z') || [c2.title, c2.text]));
    },
    ss(X, act) {
      const list = X.S.hosts.find(x => x.id === act.host).doors.filter(d => (d.proto || 'tcp') === 'tcp' || /u/.test(act.argv.join('')));
      const c = X.say('a', 1.9, '`ss` lit la liste des sockets', 'Chaque programme qui veut recevoir des connexions demande un port au noyau. `ss -l` montre ces demandes.', HOST(X, act.host));
      ask(X, c, act.host, 'ss');
      const c2 = X.say('b', 2.2, list.length ? `${list.length} port${list.length > 1 ? 's' : ''} en écoute` : 'Aucun port en écoute', list.length ? list.map(d => `${q(d.port)} : ${d.name}`).join(', ') + '. Une porte par service.' : 'Aucun programme n\'attend de connexion sur cette machine : il n\'y a pas de porte où frapper.', HOST(X, act.host, 430));
      list.forEach((d, i) => { const id = `sv:${act.host}:${d.port}:${d.proto || 'tcp'}`; c2.glow(id, 0.1 + i * 0.3, 0.5 + i * 0.3).cue('read', 0.15 + i * 0.3, i); });
      if (!list.length) c2.glow('h:' + act.host, 0.1, 0.8);
      X.done(...(X.sayOf('z') || [c2.title, c2.text]));
    },
    nc(X, act) {
      const t = act.talk, port = t.port, h = act.host, open = t.verdict === 'ok';
      if (act.text !== undefined && !act.udp) {
        shake(X, act, t);
        if (open) { const c = ch(X, 2.2, 'Le message suit', `« ${act.text} » voyage dans la connexion ouverte. L'écouteur l'écrit dans ${q(t.door.file)}, et confirme la réception.`); move(X, c, goPath(X, t), act.text, 0.05, 0.6); settle(X, c, act.after, 0.6, 0.95); X.done('Livré, et confirmé', 'TCP numérote et fait confirmer chaque morceau : l\'expéditeur sait que le message est arrivé.'); } else X.done('Personne au bout', 'Sans connexion, le message n\'est même pas envoyé.');
        return;
      }
      if (act.udp && act.text !== undefined) {
        const c = ch(X, 1.8, 'Pas de poignée de main', 'UDP n\'ouvre pas de connexion : le premier paquet contient déjà le message.', HOST(X, h, 520)); ask(X, c, h, 'nc -u');
        const c2 = ch(X, 2.2, open ? 'Un seul paquet' : 'Parti dans le vide', open ? `« ${act.text} » est lancé vers le port ${port}. L'écouteur l'écrit dans ${q(t.door.file)}. Personne ne confirme.` : `Rien n'écoute sur le port ${port}. L'expéditeur n'est pas prévenu.`); move(X, c2, open ? goPath(X, t) : loopPath(X, h), act.text, 0.05, 0.6, open ? 'ok' : 'warm'); settle(X, c2, act.after, 0.6, 0.95);
        X.done(open ? 'Arrivé, mais personne ne l\'a dit' : 'Envoyé, mais à personne', 'Ton terminal n\'affiche rien : avec UDP, l\'expéditeur ne sait pas si le message est reçu.');
        return;
      }
      if (act.udp) {
        const c = ch(X, 1.9, 'Un datagramme d\'essai', `\`-z\` envoie un tout petit paquet vers le port UDP ${port}. Pas de connexion à ouvrir : il part, c'est tout.`, HOST(X, h, 520)); move(X, c, loopPath(X, h), `UDP → ${port}`, 0.1, 0.9);
        const c2 = ch(X, 2, 'Aucune porte à ce numéro', 'Sur la même machine, le noyau le sait et le signale : code 1. À travers un vrai réseau, l\'avertissement se perd souvent.', HOST(X, h, 520)); hold(X, c2, X.G.core(h), 'port fermé', 0.1, 0.9, 'bad'); c2.cue('deny', 0.15);
        X.done('Un code, pas un message', '`nc` n\'affiche rien. Seul le code 1 dit que ça n\'a pas marché.');
        return;
      }
      if (t.go[0].k === 'loop') { const c = ch(X, 1.7, 'Frapper à la porte', `\`-z\` : ouvrir la connexion, la refermer, sans rien envoyer. C'est le test le plus simple d'un port.`, HOST(X, h, 520)); ask(X, c, h, 'nc ' + port); }
      knock(X, act, t, port);
      X.done(open ? `Le port ${port} est ouvert` : t.verdict === 'refused' ? `Le port ${port} est fermé` : `Le port ${port} ne répond pas`, open ? 'Un programme écoute et accepte la connexion. `nc -z` la referme sans rien envoyer.' : t.verdict === 'refused' ? 'Refus immédiat : la machine est là, mais aucun programme n\'attend sur ce port.' : 'Ni oui ni non : le signe d\'un pare-feu qui jette.');
    },
    curl(X, act) { http(X, act); },
    dig(X, act) {
      const { name, type, server, peer } = act.ask, t = act.talk, got = act.ans, p = X.S.peers.find(x => x.id === peer), TY = { A: 'l\'adresse IPv4', AAAA: 'l\'adresse IPv6', MX: 'les serveurs de courrier', NS: 'les serveurs de référence', TXT: 'les textes', PTR: 'le nom', CNAME: 'l\'alias' };
      const c = X.say('a', 2.1, 'À qui poser la question ?', act.ask.at ? `\`@${server}\` désigne le serveur à interroger. Sans lui, \`dig\` prendrait celui de \`/etc/resolv.conf\`.` : `\`dig\` lit \`/etc/resolv.conf\` : la question ira à ${q(server)}, le résolveur de la machine.`, PANEL(X, act.host));
      ask(X, c, act.host, 'dig'); if (!act.ask.at && X.L.panels.poste === 'files') c.glow('ft:/etc/resolv.conf/0', 0.4, 1);
      const c2 = ch(X, 2.4, 'La question part', `Un petit paquet UDP vers le port 53 : quel${type === 'A' || type === 'AAAA' ? 'le est' : type === 'PTR' || type === 'CNAME' ? ' est' : 's sont'} ${TY[type]} de ${q(name)} ?`);
      move(X, c2, goPath(X, t), `${name}, ${type} ?`, 0.05, 0.85);
      if (p) { const c3 = ch(X, 1.9, 'Le serveur cherche', act.ask.at || !got.length ? (got.length ? 'Il a la réponse en mémoire, ou il interroge les serveurs responsables du domaine.' : `Aucun serveur ne connaît ${q(name)}.`) : 'S\'il a déjà la réponse en mémoire, il la donne. Sinon il interroge la racine, puis `.' + name.split('.').pop() + '`, puis le serveur du domaine.', ['pr:' + peer, 420]); c3.glow('pr:' + peer, 0, 1).cue('read', 0.2).cue('read', 0.5, 2); hold(X, c3, peerAt(X, peer), got.length ? 'je cherche' : 'inconnu', 0, 1, got.length ? 'warm' : 'bad'); }
      const c4 = ch(X, 2.2, got.length ? 'La réponse' : 'Une réponse vide', got.length ? `${act.pipes.some(p => p[0] === 'head') ? `Les ${got.length} premiers enregistrements` : got.length > 1 ? got.length + ' enregistrements' : 'Un enregistrement'} de type ${q(type)}, valable${got.length > 1 ? 's' : ''} un certain temps : la machine peut le${got.length > 1 ? 's' : ''} garder en mémoire.` : `\`dig\` n'interroge que le DNS. Il ne sait rien du fichier \`/etc/hosts\`.`);
      const first = got[0] || ''; move(X, c4, goPath(X, t).slice().reverse(), first ? (first.length > 26 ? first.slice(0, 25) + '…' : first) + (got.length > 1 ? `, +${got.length - 1}` : '') : 'rien', 0.05, 0.75, got.length ? 'ok' : 'bad');
      X.done(...(X.sayOf('z') || [c4.title, c4.text]));
    },
    getent(X, act) {
      const f = act.found, k = `nm:poste/${act.query}`;
      const c = ch(X, 2, 'D\'abord le fichier', `\`getent\` suit l'ordre de \`/etc/nsswitch.conf\`, comme tous les programmes : \`files\` en premier. Il cherche ${q(act.query)} dans \`/etc/hosts\`.`, PANEL(X, act.host)); ask(X, c, act.host, act.query + ' ?'); c.cue('read', 0.6);
      const c2 = ch(X, 2, f ? 'Trouvé, on s\'arrête là' : 'Pas dans le fichier', f ? `La ligne donne ${q(f[0])}. Le DNS n'est même pas interrogé.` : act.out.length ? 'La question part donc au DNS, qui connaît ce nom.' : 'Ni dans le fichier, ni dans le DNS : aucun résultat, code 2.', PANEL(X, act.host));
      if (f) c2.glow(k, 0.1, 1); else c2.glow('pn:poste', 0.1, 0.8);
      c2.cue(f ? 'pick' : 'deny', 0.4);
      X.done(c2.title, c2.text);
    },
    sysctl(X, act) {
      const [k, v] = act.argv[act.argv.length - 1].split('=');
      const c = ch(X, 1.9, 'Un réglage du noyau', `${q(k)} se change à chaud. La valeur est perdue au redémarrage si elle n'est pas écrite dans \`/etc/sysctl.d/\`.`, HOST(X, act.host)); ask(X, c, act.host, k.split('.').pop() + '=' + v);
      if (/ip_forward/.test(k)) { const c2 = ch(X, 2.2, v === '1' ? 'La barrière se lève' : 'La barrière retombe', v === '1' ? 'Le routeur accepte maintenant de transmettre les paquets qui ne lui sont pas destinés, d\'une carte à l\'autre.' : 'La machine garde ses deux cartes, mais ne fait plus passer personne.', HOST(X, act.host)); settle(X, c2, act.after); X.done(v === '1' ? 'Cette machine est un routeur' : 'Ce n\'est plus un routeur', 'Un ordinateur avec deux cartes ne devient routeur que si on le lui demande.'); } else { const c2 = ch(X, 2, 'Des adresses temporaires', 'La valeur 2 demande une seconde adresse, tirée au hasard et préférée pour sortir. Elle arrivera à la prochaine connexion.', PANEL(X, act.host)); settle(X, c2, act.after); c2.glow('pn:poste', 0.1, 0.9).cue('read', 0.3); X.done('Réglé pour la prochaine connexion', 'Les adresses déjà en place ne changent pas.'); }
    },
    iptables(X, act) {
      const nat = act.argv.includes('nat'), add = act.argv.includes('-A'), r = act.host;
      if (act.err) { refuse(X, act); return; }
      if (act.table) {
        const c = ch(X, 1.9, '`iptables` relit la chaîne', 'Les règles sont dans le noyau du routeur, avec un compteur chacune.', PANEL(X, r)); ask(X, c, r, 'iptables -L');
        const n = (X.S.rows[r] || []).filter(x => X.cur.has(x.k)), c2 = ch(X, 2, n.length ? 'Le compteur a bougé' : 'Aucune règle', n.length ? 'La règle a vu passer les paquets de ton essai, et les a tous jetés. Un compteur à zéro voudrait dire qu\'elle ne sert à rien.' : 'Tout ce qui traverse est accepté : c\'est la politique par défaut.', PANEL(X, r)); n.forEach(x => c2.glow(x.k, 0.1, 1)); c2.glow('pn:' + r, 0.1, 0.9).cue('read', 0.2); X.done(c2.title, c2.text);
        return;
      }
      if (nat) {
        const c = ch(X, 1.9, 'Une règle de traduction', `Table \`nat\`, chaîne \`POSTROUTING\` : elle agit au tout dernier moment, juste avant que le paquet sorte par ${q(act.argv[act.argv.indexOf('-o') + 1])}.`, HOST(X, r)); ask(X, c, r, 'MASQUERADE');
        const c2 = ch(X, 2, add ? 'Le routeur prêtera son adresse' : 'Le routeur ne traduit plus', add ? 'Tout ce qui sort de ce côté portera `10.0.2.1`. La table est vide : elle se remplira au premier paquet.' : 'Les paquets ressortent avec leur adresse d\'origine.', HOST(X, r)); settle(X, c2, act.after); c2.glow('if:r/rb', 0.2, 1).glow('pn:r', 0.4, 1).cue('land', 0.5); X.done(c2.title, c2.text);
        return;
      }
      const port = act.argv[act.argv.indexOf('--dport') + 1];
      const c = ch(X, 1.8, add ? 'Une règle de plus' : 'La règle est retirée', add ? `Chaîne \`FORWARD\` : ce qui traverse le routeur. Protocole TCP, port ${port} : jeter.` : `\`-D\` prend la même description que \`-A\`, et retire la règle correspondante.`, PANEL(X, r)); ask(X, c, r, add ? '-A FORWARD' : '-D FORWARD');
      const c2 = ch(X, 2, add ? 'La vitre se ferme' : 'Le passage est libre', add ? `Chaque paquet qui traverse sera comparé à cette ligne. Les autres ports passent toujours.` : 'Plus rien ne retient les paquets vers ce port.', PANEL(X, r)); settle(X, c2, act.after); c2.cue(add ? 'wall' : 'spin', 0.6); X.done(c2.title, c2.text);
    },
    nft(X, act) {
      const v = act.verb, d = act.did, h = act.host;
      if (act.err) { refuse(X, act); return; }
      if (v === 'list') {
        const n = (X.S.rows[h] || []).filter(x => X.cur.has(x.k)), c = ch(X, 1.8, '`nft` relit les règles', 'Tout est dans le noyau : tables, chaînes, règles, compteurs.', PANEL(X, h)); ask(X, c, h, 'nft list');
        const hit = n.find(x => /^nf:/.test(x.k)), c2 = ch(X, 2, !n.length ? 'Aucune règle' : hit ? 'La règle a servi' : 'Une table, sans règle', !n.length ? 'Une sortie vide : la machine accepte tout. C\'est l\'état de départ.' : hit ? 'Le compteur montre les paquets jetés : `curl` a réessayé une fois avant d\'abandonner.' : 'La chaîne est accrochée, mais elle ne filtre encore rien.', PANEL(X, h)); n.forEach((x, i) => c2.glow(x.k, 0.1 + i * 0.15, 0.6 + i * 0.13)); c2.glow('pn:' + h, 0.1, 0.9).cue('read', 0.2); X.done(c2.title, c2.text);
        return;
      }
      const T = { table: ['Une table', 'Un simple tiroir, qui porte un nom. `inet` : ses règles vaudront pour IPv4 et IPv6.', 'inet filtre'], chain: ['Une chaîne, accrochée à l\'entrée', '`hook input` : elle verra tous les paquets destinés à cette machine. `policy accept` : sans règle qui corresponde, ils passent.', 'hook input'], rule: ['Une règle', `Port TCP ${act.argv[act.argv.indexOf('dport') + 1]} : compter, puis jeter sans répondre. La vitre se pose devant les services.`, 'drop'], flush: ['Tout s\'efface', 'Tables, chaînes et règles disparaissent d\'un coup, sans confirmation.', 'flush'] }[d[2]];
      const c = ch(X, 2.2, T[0], T[1], PANEL(X, h)); ask(X, c, h, T[2], 0, 0.35); settle(X, c, act.after, 0.4, 0.85); if (d[2] === 'rule') c.cue('wall', 0.85);
      if (d[2] !== 'table') { const c2 = ch(X, 1.4, d[2] === 'flush' ? 'Plus aucun filtre' : d[2] === 'rule' ? 'En place tout de suite' : 'Prête à recevoir des règles', d[2] === 'flush' ? 'La machine est de nouveau ouverte.' : d[2] === 'rule' ? 'Pas de redémarrage, pas de service à relancer.' : 'Pour l\'instant, rien ne change pour les paquets.', PANEL(X, h)); c2.glow('pn:' + h, 0.1, 0.9); X.done(c2.title, c2.text); }
    },
    tc(X, act) {
      const v = act.verb, h = act.host, q0 = Sim.host(act.after, h).q, F = ['if:poste/lo', 400];
      if (act.err) { refuse(X, act); return; }
      if (v === 'show') { const c = ch(X, 1.7, '`tc` regarde la file de `lo`', 'Chaque carte a une file d\'attente pour ce qui sort. C\'est là que `netem` agit.', F); ask(X, c, h, 'tc qdisc show'); const c2 = ch(X, 1.8, q0 ? '`netem` est en place' : 'Une file ordinaire', q0 ? (q0.loss ? 'Tout ce qui sort est jeté.' : `Chaque paquet est retenu ${q0.delay * 1000} ms.`) : '`noqueue` : les paquets passent sans attendre.', F); c2.glow('if:poste/lo', 0.1, 0.9).cue('read', 0.2); X.done(c2.title, c2.text); return; }
      const del = v === 'del', c = ch(X, 1.8, del ? 'La règle s\'en va' : v === 'change' ? 'On remplace la règle' : 'Un faux réseau lent', del ? '`del ... root` retire la file spéciale et remet celle d\'origine.' : v === 'change' ? '`change` modifie la file déjà posée. `add` aurait été refusé.' : '`netem` se place sur la file de sortie de `lo` et imite un mauvais réseau.', F); ask(X, c, h, 'tc qdisc ' + v);
      const c2 = ch(X, 2, del ? 'Retour à la normale' : q0.loss ? 'Tout sera jeté' : `Chaque paquet attendra ${q0.delay * 1000} ms`, del ? 'Les paquets repassent sans attendre.' : q0.loss ? 'Le câble a l\'air branché, mais plus rien n\'en sort.' : 'À l\'aller comme au retour, puisque les deux passent par `lo`.', F); settle(X, c2, act.after); c2.cue(del ? 'spin' : 'wall', 0.7); X.done(c2.title, c2.text);
    },
    bridge(X, act) {
      const fdb = act.verb === 'fdb', c = X.say('a', 1.8, fdb ? 'Que sait le pont ?' : 'Les ports du pont', fdb ? 'À chaque trame reçue, il note : cette adresse MAC est derrière ce port.' : '`bridge link` liste les câbles branchés dessus.', ['h:br0', 420]); ask(X, c, 'br0', 'bridge ' + act.verb);
      const c2 = X.say('b', 2, fdb ? (X.S.has('fd:br0/v1') ? 'Deux machines apprises' : 'Il n\'a encore rien appris') : 'Deux ports, en `forwarding`', fdb ? (X.S.has('fd:br0/v1') ? 'Le ping a suffi : `h1` est derrière `v1`, `h2` derrière `v2`. Les prochaines trames iront droit au bon port.' : 'Personne n\'a encore parlé.') : 'Les deux transmettent : une trame reçue d\'un côté peut ressortir de l\'autre.', ['h:br0', 420]); ['v1', 'v2'].forEach((p, i) => { c2.glow('if:br0/' + p, 0.1 + i * 0.3, 0.6 + i * 0.3); c2.glow('fd:br0/' + p, 0.1 + i * 0.3, 0.6 + i * 0.3); }); c2.cue('read', 0.15).cue('read', 0.45, 2); X.done(c2.title, c2.text);
    },
    cat(X, act) { readFile(X, act); }, grep(X, act) { readFile(X, act); },
    ls(X, act) { const c = ch(X, 1.4, 'Deux fichiers', 'L\'un est secret, l\'autre est fait pour être donné.', PANEL(X, act.host)); (X.S.files || []).forEach(f => c.glow('fi:' + f, 0.1, 0.9)); c.cue('read', 0.2); },
    echo(X, act) {
      if (act.saved) { const c = ch(X, 1.9, 'Une ligne à la fin du fichier', `\`>>\` ajoute à ${q(act.saved)} sans effacer le reste. Pas de service à relancer : le fichier est relu à chaque question.`, PANEL(X, act.host)); ask(X, c, act.host, act.argv[0], 0, 0.45); const c2 = ch(X, 1.8, 'Un nom inventé, connu ici seulement', 'Cette machine sait maintenant où trouver `appli.test`. Les autres n\'en savent rien.', PANEL(X, act.host)); settle(X, c2, act.after, 0.05, 0.6); c2.glow('pn:poste', 0.3, 1); X.done(c2.title, c2.text); return; }
      if (act.out.length && /code/.test(act.out[0])) { const n = act.out[0].replace(/\D/g, ''), c = ch(X, 1.5, `Le code : ${n}`, n === '28' ? 'Pour `curl`, 28 veut dire « délai dépassé ». Un script peut le tester.' : n === '0' ? 'Zéro : tout s\'est bien passé.' : '`$?` contient le code de la commande précédente. Autre chose que 0 : un échec.', HOST(X, 'poste')); c.cue('pick', 0.3); }
    },
    ipcalc(X, act) { calc(X, act); }, sipcalc(X, act) { calc(X, act); },
    python3(X, act) {
      const d = (act.did || [])[0];
      if (d === 'calc') { calc(X, act); return; }
      if (d === 'pins') { const spec = /loopback/.test(act.raw); drop(X, act, spec ? 'Trois adresses à part' : 'Privée ou publique ?', spec ? 'Chacune tombe dans une plage réservée à un usage précis.' : 'Python compare chaque adresse aux plages réservées. Regarde où elles tombent.'); return; }
      const s = act.after.six, net = s.show === 'net', H = ['hex', 640];
      const c = ch(X, 2, net ? 'Un préfixe de 64 bits' : 'Huit groupes de quatre chiffres', net ? 'Les quatre premiers groupes désignent le réseau, les quatre autres la machine.' : 'La forme longue : 32 chiffres hexadécimaux, 128 bits.', H); if (JSON.stringify(X.before.six) !== JSON.stringify(s)) c.set('six', 0, 1, 0, 0.8); c.set('fold', X.before.six && X.before.six.show === 'short' ? 1 : 0, 0, 0, 0.1).cue('key', 0.1).cue('read', 0.6);
      const c2 = ch(X, 2.2, net ? 'De la place pour tout le monde' : 'Les zéros se rangent', net ? '2⁶⁴ adresses pour un seul réseau local, soit environ 18 milliards de milliards.' : 'Les zéros de tête disparaissent, et la plus longue suite de groupes nuls devient `::`. Une seule fois, sinon on ne saurait plus combien en remettre.', H); if (!net) c2.set('fold', 0, 1, 0.1, 0.8).cue('spin', 0.2); else c2.glow('hex', 0.1, 0.9).cue('read', 0.2);
      X.done(c2.title, c2.text);
    },
    tcpdump(X, act) {
      const c = ch(X, 2.1, '`tcpdump` se met à l\'écoute', `Sur la carte ${q(act.dev)} ${deOf(X, act.host)}. Le noyau lui donne une copie de chaque paquet qui passe et correspond à \`${act.filter}\`.`, HOST(X, act.host)); X.S.spy = [act.host, act.dev]; c.set('spy', 0, 1, 0.3, 0.7).cue('spin', 0.4); X.spying = 1;
    },
    sleep() { /* une seconde d'attente, pour laisser tcpdump démarrer */ }, wait() { /* attend la fin de tcpdump */ },
    caught(X, act) {
      const s = act.spy, h = s.host, tcp = /tcp/.test(s.filter), gre = /gre/.test(s.filter), nat = X.L.n === 20 && X.S.has('nat:r');
      const n = s.got.length || (tcp ? 3 : 0), c = ch(X, 2.4, !n ? 'Rien à montrer' : tcp ? 'SYN, SYN-ACK, ACK' : gre ? 'Deux adresses par ligne' : nat ? 'Aucune trace de `10.0.1.2`' : 'Deux paquets vus au passage', !n ? 'Aucun paquet correspondant n\'est passé par cette carte.' : tcp ? '`[S]`, `[S.]` et `[.]` dans la capture : la connexion est ouverte, les données peuvent suivre. `-c 3` s\'arrête là.' : gre ? 'D\'abord l\'enveloppe extérieure (`10.0.1.2` vers `10.0.2.2`), puis ce qu\'elle contient : le ping, parfaitement lisible.' : nat ? '`b` croit parler au routeur. Il ne saura jamais qui a posé la question.' : X.L.n === 20 ? '`b` voit l\'adresse privée de `a`. Sur Internet, il ne pourrait pas lui répondre.' : 'La demande, puis la réponse, dans l\'ordre où elles sont passées.', HOST(X, h));
      c.glow('spy', 0.1, 0.9).cue('read', 0.2).cue('read', 0.4, 1).set('spy', 1, 0, 0.92, 1); spare(X, c, 0.1, 0.8); X.spying = 0; X.done(c.title, c.text);
    },
    nmap(X, act) {
      const h = act.host, list = act.scan, open = list.filter(x => x.s === 'open');
      X.done(open.length ? `${open.length} port${open.length > 1 ? 's' : ''} ouvert${open.length > 1 ? 's' : ''}` : 'Aucun port ouvert', act.ver ? 'Une version affichée aide l\'administrateur, et l\'attaquant aussi.' : act.grepable ? 'Une ligne par machine, facile à découper dans un script.' : 'Le nom affiché est celui que porte d\'habitude ce port. Il ne prouve pas quel programme est derrière.');
      if (act.fast) {
        const c = ch(X, 3.4, 'Cent portes, très vite', '`-F` frappe aux 100 ports les plus courants. La plupart répondent « refusé » : ils sont fermés.', HOST(X, h, 520));
        for (let i = 0; i < 6; i++) move(X, c, loopPath(X, h), ['22', '80', '443', '3306', '5432', '…'][i], 0.03 + i * 0.11, 0.2 + i * 0.11, 'warm', { quiet: 1 });
        open.forEach((x, i) => move(X, c, [X.G.core(h), doorAt(X, h, x.t.door)], `${x.p} ouvert`, 0.72 + i * 0.05, 0.92 + i * 0.05));
        ch(X, 1.4, 'Le tri est fait', 'Seuls les ports ouverts sont listés, les autres sont comptés.', HOST(X, h, 520)).cue('read', 0.2);
        return;
      }
      list.slice(0, 4).forEach((x, i) => knock(X, act, x.t, x.p, i > 0));
      if (act.ver) { const c = ch(X, 2.4, 'Et si on lui parlait ?', '`-sV` envoie quelques questions au port ouvert. La réponse trahit le programme : un serveur web écrit en Python.', HOST(X, h, 520)); const d = open[0]; if (d) { move(X, c, [X.G.core(h), doorAt(X, h, d.t.door)], 'GET /', 0.05, 0.4, 'warm'); move(X, c, [doorAt(X, h, d.t.door), X.G.core(h)], 'SimpleHTTPServer', 0.5, 0.9); } }
    },
    vtysh(X, act) {
      const F = ['pn:r1', 470], B = X.S.bgp, d = act.did;
      if (d) {
        const id = W.LEG[d[1]], c = ch(X, 2, 'On entre dans la configuration', `\`vtysh\` parle au démon BGP de r1. Tout ce qui vient de ${q(d[1])} recevra le poids ${d[2]}.`, F); ask(X, c, 'r1', 'weight ' + d[2]);
        const c2 = ch(X, 2.4, act.moved ? 'Le choix bascule' : 'Le choix ne change pas', act.moved ? `Le poids se regarde en premier, avant la longueur du chemin. ${id} passe devant, même avec plus d'AS à traverser.` : 'Ce chemin était déjà le meilleur, ou un autre a un poids plus grand.', null); settle(X, c2, act.after, 0.1, 0.8); c2.glow('as:' + id, 0.1, 0.9).cue('spin', 0.3);
        X.done('Une préférence locale', 'Le poids n\'est jamais annoncé aux voisins : r2 et r3 n\'en savent rien.'); return;
      }
      if (act.show === 'summary') { const c = ch(X, 2, 'Deux sessions ouvertes', 'BGP parle à ses voisins en TCP, port 179. r1 garde une session avec r2 et une avec r3.', null); ask(X, c, 'r1', 'summary', 0, 0.4); const c2 = ch(X, 2.4, 'Chacun annonce ce qu\'il sait joindre', 'r2 et r3 ont annoncé un réseau chacun : le même. D\'où le 1 dans la dernière colonne.', null); ['r2', 'r3'].forEach((r, i) => { const [a, b] = W.legs(X.G, r); move(X, c2, [...b].reverse().concat([...a].reverse()), '203.0.113.0/24', 0.05 + i * 0.2, 0.6 + i * 0.25, 'warm'); }); X.done('Les deux voisins répondent', 'Un nombre à la place de `Idle` ou `Active` : la session tient.'); return; }
      const best = B.best, id = W.LEG[best], w = B.paths.find(p => p.via === best).weight;
      const c = ch(X, 2, act.show === 'why' ? 'Pourquoi celui-là ?' : 'Deux chemins, un seul élu', act.show === 'why' ? 'Le détail d\'un réseau donne la raison du choix, entre parenthèses.' : 'Le même réseau, appris deux fois. BGP les garde tous les deux et en marque un seul : `>`.', F); ask(X, c, 'r1', '203.0.113.0/24', 0, 0.4); B.paths.forEach((p, i) => c.glow('bp:' + p.via, 0.3 + i * 0.25, 0.7 + i * 0.25));
      const c2 = ch(X, 2.6, w ? 'Le poids l\'emporte' : 'Le chemin le plus court gagne', w ? `Poids ${w} contre 0 : la longueur du chemin n'est même pas regardée. Le trafic passe par ${id}.` : `Un AS à traverser par ${id}, trois annoncés de l'autre côté. Le trafic passe par ${id}.`, null); const [a, b] = W.legs(X.G, id); move(X, c2, [X.G.P('r1') && [X.G.P('r1').x + 4.3, 2.6, 0.9], ...a, ...b, [X.G.P('net').x + 1.6, 2.4, 1.4]], 'vers 203.0.113.0/24', 0.05, 0.85); c2.glow('as:' + id, 0.1, 0.9);
      X.done(c2.title, c2.text);
    },
    'ssh-keygen'(X, act) {
      const f = act.argv[act.argv.indexOf('-f') + 1] || '/tmp/id_demo.pub';
      if (act.did) { const c = ch(X, 2, 'Un grand nombre tiré au hasard', '`ssh-keygen` fabrique deux clés liées : ce que l\'une signe, l\'autre peut le vérifier. L\'inverse ne se devine pas.', PANEL(X, act.host)); ask(X, c, act.host, 'ed25519'); c.cue('spin', 0.5); const c2 = ch(X, 2.2, 'Une clé à garder, une à donner', `${q(f)} reste ici, lisible par toi seul. ${q(f + '.pub')} se dépose sur les serveurs.`, PANEL(X, act.host)); settle(X, c2, act.after, 0.1, 0.7); X.done(c2.title, c2.text); return; }
      const c = ch(X, 1.9, 'Un résumé de la clé', 'La clé publique passe dans une fonction de hachage. Il en sort une courte empreinte, toujours la même pour cette clé.', PANEL(X, act.host)); ask(X, c, act.host, '-lf'); c.glow('fi:/tmp/id_demo.pub', 0.4, 1); const c2 = ch(X, 1.8, 'Facile à comparer', 'Deux personnes peuvent se lire l\'empreinte au téléphone : si elle est identique, la clé aussi.', PANEL(X, act.host)); c2.glow('fi:/tmp/id_demo.pub', 0.1, 0.9).cue('read', 0.2); X.done(c2.title, c2.text);
    },
    ssh(X, act) { const t = act.talk; if (t.verdict === 'refused') { const c = ch(X, 1.8, 'SSH frappe au port 22', 'Avant de parler de clés, il faut une connexion TCP avec le serveur.', HOST(X, 'poste', 560)); ask(X, c, 'poste', 'ssh'); knock(X, act, t, 22); X.done('Refusé avant même les clés', 'Aucun serveur SSH sur cette machine : le port 22 est fermé. Les clés n\'ont pas servi, la connexion s\'arrête un étage plus bas.'); } else { trip(X, act, t); X.done('Pas de réponse', 'Le serveur est injoignable.'); } },
    openssl(X, act) {
      if (act.argv[0] === 'req') { const c = ch(X, 2.1, 'Un certificat fait maison', '`openssl` fabrique une clé privée, puis un certificat au nom de `machine.test`, valable 30 jours.', PANEL(X, act.host)); ask(X, c, act.host, 'req -x509'); settle(X, c, act.after, 0.5, 0.95); return; }
      if (act.argv[0] === 'x509') { const c = ch(X, 2.2, 'Sujet et émetteur identiques', 'Le certificat se porte garant de lui-même. Aucune autorité connue ne l\'a signé : un navigateur le refuse.', PANEL(X, act.host)); c.glow('fi:/tmp/c.pem', 0.1, 0.9).cue('read', 0.2); X.done(c.title, c.text); return; }
      tls(X, act, false);
    }
  };

  // --- Morceaux communs ---
  function refuse(X, act) {
    const e = act.err, h = Sim.host(X.state, act.host) ? act.host : 'poste', why = /File exists/.test(e) ? 'Il existe déjà. Rien n\'est modifié.' : /No such process/.test(e) ? 'Cette route n\'est pas dans la table : rien à supprimer.' : /Cannot find|does not exist/.test(e) ? 'Aucune carte de ce nom sur cette machine.' : /gateway/.test(e) ? 'Une passerelle doit être joignable directement, sur un réseau de cette machine. Celle-ci ne l\'est pas.' : /Bad rule/.test(e) ? 'Aucune règle ne correspond à cette description.' : /Exclusivity/.test(e) ? 'Une règle est déjà posée : il faut `change`, ou la retirer d\'abord.' : /zero/.test(e) ? 'Aucune règle à retirer.' : 'La demande n\'est pas possible dans cet état.';
    const c = ch(X, 1.6, 'La demande arrive au noyau', `${q(act.name)} transmet, le noyau vérifie.`, HOST(X, h)); ask(X, c, h, act.name);
    const c2 = ch(X, 1.8, 'Refusé', why, HOST(X, h)); hold(X, c2, X.G.core(h), 'non', 0.05, 0.9, 'bad'); c2.cue('deny', 0.1); X.done('Refusé', why);
  }
  // Une commande `ip` qui change quelque chose
  function change(X, act) {
    const [k, h, n, x] = act.did, dev = q(n), F = X.L.pos[h] ? HOST(X, h, 440) : null, S = act.after, card = Sim.host(S, h) && Sim.iface(Sim.host(S, h), n);
    const T = {
      host: X.L.topo === 'bridge' ? (/^br/.test(h) ? ['Un commutateur virtuel', `${q(h)} n'existe que dans le noyau : un pont, sans aucun port pour l'instant.`] : ['Une machine de plus', `L'espace ${q(h)} a ses propres cartes et sa propre table de routage, comme une machine à part.`]) : ['Un nouvel espace réseau', `${q(h)} est isolé du reste.`],
      veth: ['Un câble à deux bouts', `${q(h)} et ${q(n)} : ce qui entre d'un côté sort de l'autre.`],
      if: card && card.kind === 'gre' ? ['Un bout du tunnel', `${Cap(nameOf(X, h))} crée \`tun0\` : tout ce qui y entre sera emballé, puis envoyé à ${q(card.remote)}.`] : card && card.kind === 'vlan' ? ['Une carte pour le VLAN 10', `${dev} est posée sur \`base0\`. Tout ce qui en sort portera l'étiquette 10.`] : card && card.kind === 'dummy' ? ['Une carte factice', `${dev} se comporte comme une vraie carte, sans câble au bout. Elle naît éteinte.`] : ['Un bout du câble change de machine', `${dev} part dans ${q(h)}. L'autre bout reste dehors.`],
      plug: ['L\'autre bout dans le pont', `${dev} devient un port de ${q(h)}. ${q(x)} est maintenant branchée dessus.`],
      up: x ? [h === 'br0' && !n ? 'Le pont s\'allume' : 'La carte s\'allume', h === 'br0' && !n ? 'Il est prêt à recevoir des câbles.' : `${dev} accepte des paquets.${card && (card.ip || []).length && card.kind !== 'gre' ? ' Le noyau ajoute aussitôt la route de son réseau.' : ''}`] : ['La carte s\'éteint', `${dev} ne laisse plus rien passer. Les routes qui en dépendaient disparaissent aussi.`],
      addr: ['Une adresse sur la carte', `${dev} reçoit ${q(x)}. Le \`/${String(x).split('/')[1]}\` dit quelle part désigne le réseau.`],
      route: x ? ['Une ligne de plus dans la table', `${n === 'default' ? 'Tout ce qui n\'a pas de ligne plus précise' : 'Ce qui va vers ' + q(n)} passera par ${q((((Sim.host(S, h) || {}).routes || []).find(r => r.to === n) || {}).via)}.`] : ['Une ligne en moins', n === 'default' ? 'Plus de sortie par défaut : seuls les réseaux listés restent joignables.' : `Plus de chemin vers ${q(n)}.`],
      mtu: ['L\'arche s\'abaisse', `${dev} n'acceptera plus de paquets au-delà de ${x} octets.`]
    }[k];
    if (k === 'mtu' && x > (Sim.iface(Sim.host(X.state, h), n).mtu || 1500)) { T[0] = 'L\'arche se relève'; T[1] = `${dev} accepte maintenant des paquets de ${x} octets.`; }
    const c = ch(X, act.many ? 1.7 : 2.2, T[0], T[1], F), who = X.L.pos[h] ? h : null;
    c.set('typed', 0, 1, 0, 0.25).cue('key', 0.05);
    if (who && X.S.hosts.some(q2 => q2.id === who) && !(k === 'host')) c.send([X.G.spot('cli'), [X.G.spot('cli')[0], X.G.spot('cli')[1], 2], X.G.core(who)], k === 'route' ? 'ip route' : k === 'addr' ? 'ip address' : 'ip link', 0, 0.3, 'warm');
    const ch1 = settle(X, c, S, 0.3, 0.85);
    if (!ch1 && k !== 'veth') c.glow(who ? 'h:' + who : 'cli', 0.3, 0.9);
    if (k === 'plug' || k === 'veth') c.cue('plug', 0.6);
    if (k === 'up' && x) c.cue('start', 0.7);
    X.done(...(X.sayOf('z') || [T[0], T[1]]));
    if (!act.many) { const c2 = ch(X, 1.5, k === 'up' && !x ? 'Hors service' : 'En place', k === 'mtu' ? 'Le réglage vaut tout de suite, et seulement pour cette carte.' : 'C\'est immédiat, et gardé en mémoire seulement : un redémarrage l\'efface.', F); c2.glow(card ? `if:${h}/${n}` : 'h:' + h, 0.1, 0.9); if (!X.sayOf('z')) X.done(T[0], c2.text); }
  }
  // Frapper à un port, et entendre la réponse
  function knock(X, act, t, port, short) {
    const h = t.from, loop = t.go[0].k === 'loop', G = X.G, F = loop ? HOST(X, h, 520) : null, open = t.verdict === 'ok';
    if (!loop) { trip(X, act, t, { what: 'SYN' }); if (open || t.verdict === 'refused') reply(X, act, t, open ? 'SYN-ACK' : 'refusé', open ? 'La porte s\'ouvre' : 'Refusé', open ? 'Un programme écoute : il accepte la connexion.' : 'Rien n\'écoute sur ce port, et la machine le dit tout de suite.', { tone: open ? 'ok' : 'bad' }); else WAIT(X, 0, h); return; }
    const c = ch(X, short ? 2 : 2.6, `Le port ${port} ?`, open ? `${q(t.door.name)} écoute derrière cette porte : il accepte la connexion.` : t.verdict === 'refused' ? 'Aucun programme derrière ce numéro. Le noyau répond lui-même : refusé.' : 'Une règle jette la demande avant la porte. Aucune réponse.', F);
    move(X, c, loopPath(X, h), 'SYN → ' + port, 0.03, 0.42, 'warm', { quiet: short });
    if (open) { const id = `sv:${h}:${port}:${t.door.proto || 'tcp'}`; move(X, c, [G.core(h), doorAt(X, h, t.door)], '', 0.42, 0.62, 'ok', { quiet: 1 }); c.set('open:' + id, 0, 1, 0.6, 0.7).set('open:' + id, 1, 0, 0.92, 1); hold(X, c, doorAt(X, h, t.door), 'ouvert', 0.62, 0.95); c.cue('ready', 0.65); } else { hold(X, c, G.core(h), t.verdict === 'refused' ? 'refusé' : 'aucune réponse', 0.45, 0.95, 'bad'); c.cue('deny', 0.5); }
  }
  // La poignée de main TCP, après le premier paquet
  function shake(X, act, t, o = {}) {
    const loop = t.go[0].k === 'loop', G = X.G, h = t.from, spy = X.spying;
    if (t.verdict !== 'ok') {
      if (loop) {
        const nft = t.why === 'nft', c = ch(X, 2.4, nft ? 'Arrêté juste avant la porte' : `Port ${t.port} : refusé`, nft ? `La règle voit un paquet TCP pour le port ${t.port} : elle le compte, puis le jette. Personne n'est prévenu.` : 'La demande arrive, mais aucun programme n\'écoute sur ce port.', HOST(X, h, 560)), F = [G.P(h).x + G.P(h).w - 2.35, 2.35, 0.9];
        move(X, c, flat([...loopPath(X, h), ...(nft ? [F] : [])]), 'SYN → ' + t.port, 0.03, 0.6, 'warm'); hold(X, c, nft ? F : G.core(h), nft ? 'jeté' : 'refusé', 0.6, 0.95, 'bad'); c.cue(nft ? 'wall' : 'deny', 0.6);
        if (nft) { c.set('fence:hit', 0, 1, 0.55, 0.65).set('fence:hit', 1, 0, 0.9, 1).glow(`nf:${h}/${t.port}`, 0.5, 1); settle(X, c, act.after, 0.6, 0.9); }
      } else { trip(X, act, t, { what: 'SYN' }); if (t.go.some(e => e.k === 'drop')) settle(X, X.F.chapters[X.F.chapters.length - 1], act.after, 0.7, 0.95); if (t.verdict === 'refused') reply(X, act, t, 'refusé', 'Refusé', 'Rien n\'écoute sur ce port.', { tone: 'bad' }); }
      return false;
    }
    if (loop) {
      const c = ch(X, 2.6, 'La poignée de main', `Trois paquets avant la moindre donnée : « on se parle ? », « d'accord », « allons-y ». La porte ${t.port} est ouverte.`, HOST(X, h, 560)), A = flat([...loopPath(X, h), doorAt(X, h, t.door)]), id = `sv:${h}:${t.port}:tcp`;
      move(X, c, A, 'SYN', 0.03, 0.36); move(X, c, A.slice().reverse(), 'SYN-ACK', 0.38, 0.66); move(X, c, A, 'ACK', 0.68, 0.95); c.set('open:' + id, 0, 1, 0.3, 0.4);
      return true;
    }
    if (!o.quick) trip(X, act, t, { what: 'SYN', arrive: o.arrive });
    const c = ch(X, 2.6, o.quick ? 'La poignée de main' : spy ? 'SYN-ACK, puis ACK' : 'On se met d\'accord', o.quick ? 'SYN, SYN-ACK, ACK : trois paquets font l\'aller-retour avant la moindre donnée.' : 'Le serveur accepte, le client confirme. La connexion est ouverte : les données peuvent partir.');
    if (o.quick) move(X, c, goPath(X, t), 'SYN', 0.02, 0.33);
    move(X, c, backPath(X, t), 'SYN-ACK', o.quick ? 0.35 : 0.03, o.quick ? 0.66 : 0.48); move(X, c, goPath(X, t), 'ACK', o.quick ? 0.68 : 0.52, 0.97);
    if (t.back.some(e => e.k === 'unnat')) c.glow('tr:r/10.0.1.2', 0.2, 0.6);
    return true;
  }
  const CODES = { 200: 'Tout va bien.', 301: 'La page a déménagé. L\'en-tête `Location` donne la nouvelle adresse.', 401: 'Il faut s\'identifier : le serveur ne sait pas qui tu es.', 404: 'Le serveur est là, la page non.' };
  function http(X, act) {
    const t = act.talk, r0 = act.req, h = t.from, loop = t.go[0].k === 'loop', F = loop ? HOST(X, h, 560) : null;
    if (act.tls) { if (X.L.n === 2) layers(X, act); else tls(X, act, true); return; }
    if (X.L.n === 23 && t.verdict === 'ok') X.done('Le service répond', 'Route, ping, port, application : chaque étage a été vérifié, dans l\'ordre.');
    if (!shake(X, act, t)) {
      const n = act.out[0] === '000'; X.done(t.verdict === 'noroute' ? 'Le réseau, pas le site' : t.verdict === 'refused' ? 'Connexion refusée' : 'Aucune réponse', t.verdict === 'noroute' ? '`000` : la requête HTTP n\'est jamais partie. Le problème est plus bas que l\'application.' : n ? '`000` n\'est pas un code HTTP : `curl` dit seulement qu\'il n\'a reçu aucune réponse.' : 'La demande n\'a pas abouti.');
      if (t.verdict === 'timeout') WAIT(X, act.wait, h, 'Il n\'a reçu ni oui, ni non.');
      return;
    }
    const turn = (path, r, again) => {
      const go = goPath(X, t), extra = r0.auth ? ' avec son jeton' : r0.data ? ' et ses données' : '', c = ch(X, r.slow ? 3.2 : 2.4, again ? 'Seconde demande' : `${r0.method} ${path}`, again ? `\`-L\` suit l'adresse donnée par \`Location\` : ${q(path)}.` : r0.auth ? 'L\'en-tête `Authorization` accompagne la demande : le serveur sait à qui il a affaire.' : r0.data ? `La méthode ${q(r0.method)} porte un corps : ${q(r0.data)}. L'en-tête \`Content-Type\` dit comment le lire.` : `La demande tient en une ligne : une méthode, ${q(r0.method)}, et un chemin, ${q(path)}.${extra}`, F);
      move(X, c, go, `${r0.method} ${path}${r0.auth ? ' + jeton' : ''}`, 0.03, r.slow ? 0.4 : 0.8);
      if (r.slow) { hold(X, c, go[go.length - 1], 'je réfléchis…', 0.4, 1, 'warm'); c.cue('read', 0.5).cue('read', 0.7); }
      if (act.late) { const c3 = ch(X, 2, 'Temps écoulé', `\`-m ${act.wait}\` : au bout d'${act.wait === 1 ? 'une seconde' : act.wait + ' secondes'}, \`curl\` raccroche. Le serveur, lui, en demandait ${r.slow}.`, F); hold(X, c3, X.G.core(h), 'je raccroche', 0.1, 0.95, 'bad'); c3.cue('deny', 0.15); return; }
      const c2 = ch(X, 2.2, `${r.code} ${r.why}`, CODES[r.code] || 'La réponse du serveur.', F);
      move(X, c2, backPath(X, t), String(r.code), 0.03, 0.85, r.code >= 400 ? 'bad' : r.code >= 300 ? 'warm' : 'ok');
    };
    const slowRes = act.late ? { slow: 3, code: 0 } : act.res;
    if (act.next) { turn(r0.path, act.first); turn(act.next, act.res, true); } else turn(r0.path, slowRes);
    const code = act.late ? 0 : act.res.code;
    if (act.late) X.done('28 : délai dépassé', 'Sans `-m`, `curl` aurait attendu. Un script a toujours intérêt à fixer une limite.');
    else if (act.argv.includes('-w')) X.done(`Le code, et rien d'autre : ${code}`, `${CODES[code] || ''} Le corps est parti dans \`/dev/null\`, \`-w\` n'affiche que le code.`);
    else if (act.next) X.done('Deux demandes, un seul résultat', 'Tu ne vois que la dernière réponse. Sans `-L`, tu serais resté sur le 301.');
    else if (!X.F.done) X.done(...(X.sayOf('z') || [`Réponse ${code}`, code === 200 ? 'Le corps de la réponse s\'affiche tel quel dans le terminal.' : CODES[code] || '']));
  }
  // Le message HTTP est emballé couche par couche
  function layers(X, act) {
    const G = X.G, t = act.talk, at = G.core('poste'), F = HOST(X, 'poste', 420);
    const c = ch(X, 2.2, 'Couche 7 : la demande', '`curl` écrit sa requête HTTP. À cet étage, il n\'est question ni d\'adresses ni de câbles.', F); ask(X, c, 'poste', 'curl', 0, 0.3); hold(X, c, at, 'HEAD /', 0.35, 1);
    const c2 = ch(X, 2.2, 'Couche 4 : un port', 'TCP l\'emballe et note le port 443, celui du HTTPS.', F); hold(X, c2, at, 'TCP, port 443', 0, 1, 'ok', { outer: true }); c2.cue('wall', 0.1);
    const c3 = ch(X, 2.2, 'Couche 3 : une adresse IP', `IP ajoute une enveloppe : de ${q('172.17.0.3')} à ${q(t.dst)}. Elle ne changera de destinataire à aucun moment.`, F); hold(X, c3, at, '172.17.0.3 → ' + t.dst, 0, 1, 'ok', { outer: true }); c3.cue('wall', 0.1);
    const c4 = ch(X, 2.2, 'Couche 2 : l\'adresse MAC du voisin', 'Ethernet ajoute la dernière, valable jusqu\'à la passerelle seulement. Elle sera refaite à chaque saut.', ['if:poste/eth0', 420]); move(X, c4, [at, G.port('poste', 'eth0')], 'MAC → passerelle', 0.05, 0.8, 'ok', { outer: true });
    const c5 = ch(X, 2.4, 'Et on déballe à l\'arrivée', 'Chaque étage retire son enveloppe et passe le reste à celui du dessus. La réponse fait le même chemin en sens inverse.'); const p = goPath(X, t); move(X, c5, p.slice(1), '', 0.03, 0.5, 'ok', { outer: true }); move(X, c5, p.slice().reverse(), '200', 0.52, 0.97);
    X.done('Quatre étages pour une ligne de texte', 'Chaque couche ne s\'occupe que de son enveloppe : c\'est ce qui permet de les dépanner une par une.');
  }
  // La poignée de main TLS
  function tls(X, act, verbose) {
    const t = act.talk || Sim.talk(X.before, 'poste', '104.20.23.154', { proto: 'tcp', port: 443 }), go = goPath(X, t), back = go.slice().reverse();
    const c = ch(X, 2.2, 'Bonjour, je parle TLS', 'La connexion TCP est ouverte sur le port 443. Le client annonce les chiffrements qu\'il connaît et le nom demandé.'); move(X, c, go, 'Client hello, example.com', 0.05, 0.85);
    const c2 = ch(X, 2.2, 'Le serveur montre son certificat', 'Un document signé : « je suis `example.com` », avec sa clé publique et ses dates de validité.'); c2.glow('pr:web', 0, 0.5); move(X, c2, back, 'certificat', 0.1, 0.9);
    const c3 = ch(X, 2.2, 'Qui a signé ?', 'La machine a sa propre liste d\'autorités de confiance. Elle vérifie la signature, le nom et la date. Un seul défaut, et elle refuse.', HOST(X, 'poste')); hold(X, c3, X.G.core('poste'), 'signé DigiCert', 0, 0.95); c3.glow('h:poste', 0.1, 0.9).cue('read', 0.2).cue('read', 0.45, 1).cue('ready', 0.8);
    const c4 = ch(X, 2.2, 'La gaine se ferme', 'Les deux côtés calculent la même clé, sans jamais l\'envoyer. À partir d\'ici, tout ce qui passe est chiffré.'); c4.set('tls', 0, 1, 0.05, 0.6).cue('wall', 0.55); move(X, c4, go, verbose ? 'GET / (chiffré)' : 'chiffré', 0.6, 0.97, 'ok', { quiet: 1 });
    X.done(verbose ? 'TLS 1.3, certificat vérifié' : 'Le certificat, à plat', verbose ? 'Celui qui écoute le câble voit passer du trafic vers cette adresse, sans pouvoir en lire le contenu.' : '`openssl x509` ne garde que l\'essentiel : à qui il est, qui l\'a signé, et jusqu\'à quand.');
  }
  function readFile(X, act) {
    const f = act.file, kind = X.L.panels.poste, F = PANEL(X, 'poste'), names = kind === 'names' && f === '/etc/hosts', T = { '/etc/resolv.conf': ['L\'adresse du résolveur', 'Une ligne `nameserver` par serveur DNS à interroger. DHCP le remplit d\'habitude tout seul.'], '/etc/services': ['67 et 68, en UDP', 'Le serveur écoute sur 67, le client sur 68. Ce fichier n\'est qu\'un annuaire de noms de ports.'], '/etc/hosts': ['Une adresse, puis des noms', 'Le plus ancien annuaire, d\'avant le DNS. Il est lu en premier.'], '/etc/nsswitch.conf': ['`files`, puis `dns`', 'D\'abord le fichier `/etc/hosts`, et le DNS seulement si le nom n\'y est pas.'], '/tmp/tcp.txt': ['Le message est là', 'L\'écouteur a écrit ce que la connexion lui a apporté.'], '/tmp/udp.txt': ['Arrivé aussi', 'Sur la même machine, rien ne se perd. Sur un vrai réseau, ce ne serait pas garanti.'], '/tmp/id_demo.pub': ['Une longue ligne à partager', 'Le type de clé, la clé elle-même, puis un commentaire. Tu peux la montrer sans risque.'] }[f] || ['Le fichier', 'Son contenu s\'affiche tel quel.'];
    const c = ch(X, 1.7, act.err ? 'Ce fichier n\'existe pas' : 'On ouvre le fichier', act.err ? `Aucun fichier ${q(f)} sur cette machine.` : `${q(f)} est un simple fichier texte.`, F); ask(X, c, 'poste', act.name + ' ' + f.split('/').pop());
    if (act.err) { X.done(c.title, c.text); return; }
    const c2 = ch(X, 2, T[0], T[1], F); if (names) (X.S.rows.poste || []).filter(r => X.cur.has(r.k)).forEach((r, i) => c2.glow(r.k, 0.05 + i * 0.12, 0.5 + i * 0.12)); else { c2.glow('fi:' + f, 0.1, 0.9); (X.S.rows.poste || []).filter(r => r.k.startsWith('ft:' + f)).forEach(r => c2.glow(r.k, 0.2, 1)); if (kind !== 'files') c2.glow('pn:poste', 0.1, 0.9).glow('h:poste', 0.1, 0.9); }
    c2.cue('read', 0.2); X.done(T[0], T[1]);
  }
  // Les calculs d'adresses, sur les 32 bits
  function calc(X, act) {
    const c0 = act.after.calc, was = X.before.calc, same = JSON.stringify(c0) === JSON.stringify(was), B = ['bits', 820], R = ['bar', 820];
    if (c0.octet !== undefined) {
      const v = c0.octet, on = [128, 64, 32, 16, 8, 4, 2, 1].filter(w => v & w), c = ch(X, 2.2, 'Huit bits, huit poids', 'De gauche à droite : 128, 64, 32, 16, 8, 4, 2, 1. Un bit levé compte, un bit baissé ne compte pas.', ['bits', 480]); if (!same) c.set('calc', 0, 1, 0, 0.6); c.set('weights', 0, 1, 0.2, 0.7).cue('key', 0.05).cue('read', 0.4);
      const c2 = ch(X, 2.2, `${on.join(' + ') || '0'} = ${v}`, `On additionne les poids des bits levés : ${q(v.toString(2).padStart(8, '0'))} vaut ${v}.`, ['bits', 480]); c2.set('weights', 1, 1, 0, 1).set('oct:0', 0, 1, 0.2, 0.5).set('oct:0', 1, 0, 0.9, 1).cue('ready', 0.5); X.done(c2.title, c2.text); return;
    }
    const k = Sim.calcOf(c0.a), n = X.L.n, first = n === 3 ? ['L\'adresse se déplie', `Quatre nombres, quatre paquets de 8 bits : ${q(k.ip)}. Haut : le bit vaut 1. Bas : il vaut 0.`] : ['L\'adresse, bit par bit', `${q(k.ip)} posée sur ses 32 cases.`];
    const c = X.say('a', 2.2, first[0], first[1], B); if (!same) c.set('calc', 0, 1, 0, 0.75); c.cue('key', 0.05); [0, 1, 2, 3].forEach(i => c.set('oct:' + i, 0, 1, 0.1 + i * 0.2, 0.2 + i * 0.2).set('oct:' + i, 1, 0, 0.25 + i * 0.2, 0.35 + i * 0.2).cue('read', 0.12 + i * 0.2, i));
    if (n === 3) { const w = Sim.str(Sim.num(k.ip)).split('.').map(Number), o = w[0], on = [128, 64, 32, 16, 8, 4, 2, 1].filter(x => o & x), c2 = X.say('b', 2.4, `${o} = ${on.join(' + ') || 0}`, 'Le premier octet, lu avec ses poids. Les trois autres se lisent de la même façon.', B); c2.set('weights', 0, 1, 0.05, 0.4).set('weights', 1, 0, 0.9, 1).set('oct:0', 0, 1, 0.1, 0.3).set('oct:0', 1, 0, 0.85, 1).cue('read', 0.2); X.done(...(X.sayOf('z') || [c2.title, c2.text])); return; }
    if (c0.split) { const N = 2 ** (c0.split - k.p), c2 = ch(X, 2.4, `${c0.split - k.p} bits empruntés`, `Le masque avance de /${k.p} à /${c0.split}. Ces bits donnent 2 × 2... soit ${N} combinaisons.`.replace('2 × 2...', Array(c0.split - k.p).fill('2').join(' × ')), B); c2.glow('mask', 0, 1).set('hl:net', 0, 1, 0.3, 0.5).set('hl:net', 1, 0, 0.9, 1).cue('spin', 0.3); const c3 = ch(X, 2.4, `${N} parts égales`, `La règle du fond est coupée en ${N} : ${Sim.size(c0.split)} adresses chacune, dont ${Sim.size(c0.split) - 2} pour des machines.`, R); c3.set('hl:bar', 0, 1, 0, 0.2).set('cut', 0, 1, 0.1, 0.6).cue('wall', 0.4); X.done(c3.title, c3.text); return; }
    const c2 = X.say('b', 2.2, `Le masque tombe au bit ${k.p}`, `À gauche, ${k.p} bits pour le réseau. À droite, ${32 - k.p} bits pour les machines.`, B); c2.glow('mask', 0, 1).set('hl:net', 0, 1, 0.1, 0.25).set('hl:net', 1, 0, 0.45, 0.55).set('hl:hostpart', 0, 1, 0.5, 0.65).set('hl:hostpart', 1, 0, 0.9, 1).cue('wall', 0.1);
    const c3 = X.say('c', 2.4, `De ${q(Sim.str(k.net))} à ${q(Sim.str(k.last))}`, `Le même réseau, vu comme une règle : ${Sim.size(k.p).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} adresses. La première nomme le réseau, la dernière sert à la diffusion : il en reste ${k.hosts.toLocaleString('fr-FR').replace(/\u202f/g, ' ')}.`, R); c3.set('hl:bar', 0, 1, 0, 0.2).cue('read', 0.2).cue('read', 0.5, 2);
    X.done(...(X.sayOf('z') || [c3.title, c3.text]));
  }
  function drop(X, act, title, text) {
    const list = act.after.pins || [], c = ch(X, 1.7, title, text); c.set('typed', 0, 1, 0, 0.3).cue('key', 0.05);
    X.S.pinList.filter(p => !list.includes(p)).forEach(p => { c.set('pin:' + p, 1, 0, 0.05, 0.5); X.cur.delete('pin:' + p); });
    const c2 = ch(X, 1 + list.length * 0.7, list.length > 1 ? 'Chacune dans sa plage' : 'Dans la plage privée', list.map(p => { const z = Sim.zone(p); return `${q(p)} : ${z[1]}`; }).join(', ') + '.');
    list.forEach((p, i) => { const a = i / list.length * 0.7; if (!X.cur.has('pin:' + p)) c2.set('pin:' + p, 0, 1, a, a + 0.25); X.cur.set('pin:' + p, {}); c2.glow('tile:' + X.G.tile(p)[0], a + 0.2, Math.min(1, a + 0.5)).cue('drop', a + 0.22); });
    X.state = act.after;
    X.done(...(X.sayOf('z') || [c2.title, c2.text]));
  }

  // --- Les textes propres à une étape ('leçon:étape') : a et b, les deux temps ; z, le mot de la fin ---
  const SAY = {
    '1:2': { b: ['`lo` et `eth0`', '`lo` ne sort jamais de la machine. `eth0` est branchée au reste du monde : `172.17.0.3`, sur un réseau en `/16`.'] },
    '1:4': { a: ['La table de routage', 'Pour chaque paquet, le noyau lit cette table. Une ligne par destination connue.'], b: ['Ici, ou ailleurs', '`172.17.0.0/16` se joint directement. Tout le reste, `default`, est confié à `172.17.0.1`.'] },
    '2:2': { a: ['Couche 2 : la carte et son lien', '`ip link` montre l\'étage du câble. Il n\'est pas encore question d\'adresse IP.'], b: ['Une adresse MAC par carte', 'Celle de `eth0` ne sert que sur ce câble. Elle ne franchit jamais un routeur.'] },
    '2:3': { a: ['Couche 3 : l\'adresse IP', 'Un étage plus haut, les mêmes cartes, vues par leur adresse IP.'], b: ['Elle traverse les réseaux', 'L\'adresse MAC change à chaque câble ; l\'adresse IP de destination reste la même jusqu\'au bout.'] },
    '2:4': { b: ['Couche 4 : aucun port ouvert', 'Aucun programme n\'attend de connexion ici : seul l\'en-tête s\'affiche. Cette machine peut appeler, mais personne ne peut frapper chez elle.'] },
    '3:2': { z: ['La même adresse, deux écritures', 'La colonne de droite est celle que la machine utilise. Le reste de la sortie dépend du masque : c\'est la leçon suivante.'] },
    '3:3': { a: ['On refait le calcul à la main', '`\'08b\'` : en base 2, sur 8 chiffres, avec des zéros devant.'], b: ['192 = 128 + 64', 'Deux bits levés, six baissés : `11000000`. Python trouve la même chose qu\'`ipcalc`.'] },
    '4:1': { z: ['254 machines possibles', '256 adresses avec 8 bits, moins celle du réseau et celle de diffusion.'] },
    '4:3': { z: ['Un masque court, un grand réseau', 'Moins de bits pour le réseau, donc plus pour les machines : 65 534 dans un `/16`.'] },
    '4:4': { z: ['Deux machines, pas une de plus', 'Quatre adresses en tout : juste ce qu\'il faut entre deux routeurs.'] },
    '4:5': { c: ['Le `/24` est coupé en deux', '`.200` tombe dans la seconde moitié, qui commence à `.128`. Une machine en `.10` serait dans l\'autre réseau.'], z: ['Dans la seconde moitié', 'Le réseau est `192.168.1.128`, et non `192.168.1.0`. Pour joindre `.10`, il faut passer par un routeur.'] },
    '5:3': { z: ['Le deuxième des quatre', 'De `.64` à `.127` : 62 machines possibles, entre `.65` et `.126`.'] },
    '5:5': { z: ['Le troisième bloc', '`.130` est entre 128 et 191. Les multiples de 64 suffisent pour le trouver de tête.'] },
    '6:2': { z: ['Trois privées, une publique', 'Seule `8.8.8.8` peut être jointe depuis n\'importe où sur Internet.'] },
    '6:3': { z: ['Voir `169.254`, c\'est un indice', 'La machine n\'a pas trouvé de serveur DHCP, et s\'est donné une adresse toute seule.'] },
    '9:2': { a: ['La plaque d\'immatriculation de la carte', 'Chaque carte a une adresse MAC : 48 bits, écrits en hexadécimal.'], b: ['`va` : `fa:3b:ed:55:22:f6`', 'C\'est elle qui est écrite sur les trames, à la place de l\'adresse IP.'] },
    '9:3': { b: ['La table des voisins est vide', '`a` n\'a encore parlé à personne : elle ne connaît aucune adresse MAC.'] },
    '9:5': { b: ['Une ligne de plus', '`10.0.1.1` et sa MAC, à l\'état `REACHABLE` : confirmé récemment. La ligne sera oubliée si elle ne sert plus.'] },
    '10:2': { z: ['Présente, mais éteinte', '`DOWN`, et aucune adresse. Il reste deux étapes avant qu\'elle serve.'] },
    '10:3': { z: ['Une adresse sur une carte éteinte', 'Aucun message : c\'est bon signe. Mais tant que la carte est éteinte, rien n\'y passe.'] },
    '10:4': { z: ['Allumée, avec son adresse', '`UNKNOWN` est normal pour une carte factice : il n\'y a pas de câble dont vérifier l\'état.'] },
    '10:5': { a: ['Et la table de routage ?', 'On filtre les routes qui passent par `dum0`. Personne n\'en a ajouté à la main.'], b: ['La route est venue toute seule', 'Une adresse en `/24` dit quelles machines sont voisines. Le noyau en déduit la ligne `10.99.0.0/24`.'] },
    '11:1': { a: ['Un routeur a un pied dans chaque réseau', 'On interroge `r`, entre `a` et `b`.'], b: ['Deux cartes, deux réseaux', '`ra` du côté de `a`, `rb` du côté de `b`. C\'est tout ce qui distingue un routeur d\'une machine ordinaire.'] },
    '12:2': { b: ['8000 et 9000 attendent', '`0.0.0.0` : ils acceptent les connexions sur toutes les cartes de la machine.'] },
    '12:3': { a: ['Et qui est derrière ?', '`-p` ajoute le programme propriétaire. Pour ceux des autres comptes, il faut `sudo`.'], b: ['Un programme par port', '8000 : `python3`. 9000 : `nc`. Un port ne peut être pris qu\'une fois sur la même adresse.'] },
    '14:2': { z: ['Deux adresses pour un nom', 'Le site répond à deux endroits : si l\'un tombe, l\'autre reste.'] },
    '14:3': { z: ['La même réponse, avec sa durée', 'Le nombre au milieu est le TTL, en secondes : pendant ce temps, inutile de redemander.'] },
    '14:5': { z: ['Même réponse, autre serveur', 'Comparer deux résolveurs permet de savoir si le problème vient du tien.'] },
    '15:2': { z: ['Deux serveurs font autorité', 'Eux seuls détiennent la version de référence. Les autres gardent des copies.'] },
    '15:3': { z: ['Cinq serveurs, dans un ordre', 'Priorité 5 d\'abord. Les autres servent si le premier ne répond pas.'] },
    '15:4': { z: ['Du texte libre', 'Souvent une preuve : seul le propriétaire du domaine peut y écrire. `head` n\'en garde que trois.'] },
    '15:5': { z: ['Deux adresses IPv6', 'Une machine qui a IPv6 les essaiera en premier.'] },
    '15:6': { z: ['Le nom derrière l\'adresse', '`-x` retourne la question. Beaucoup d\'adresses n\'ont pas de nom inverse.'] },
    '16:4': { a: ['La carte a-t-elle un bail ?', 'On garde deux lignes : l\'adresse, et sa durée de validité.'], b: ['`forever` : pas de bail', 'Docker a posé cette adresse lui-même. Avec DHCP, on lirait `dynamic` et un nombre de secondes.'] },
    '17:3': { z: ['La fiche avant la page', 'Le code, le serveur, la date, puis une ligne vide. Le corps vient après.'] },
    '17:6': { z: ['Les deux côtés de l\'échange', '`>` : ce que `curl` envoie. `<` : ce que le serveur répond.'] },
    '23:2': { a: ['Étage 2 : le câble', 'On commence par le bas. La carte de `a` est-elle allumée ?'], b: ['`UP` : rien à redire', 'La carte marche. On monte d\'un étage.'] },
    '23:3': { a: ['Étage 3 : l\'adresse', 'Sans adresse, ou avec la mauvaise, rien ne peut partir.'], b: ['L\'adresse est bonne', '`10.0.1.2/24`, dans le réseau du routeur. Le problème est ailleurs.'] },
    '23:5': { a: ['On regarde la table en entier', 'Pour confirmer ce que `route get` vient de dire.'], b: ['Il manque la ligne `default`', 'Seul le réseau `10.0.1.0/24` est connu. Tout le reste est injoignable : voilà la panne.'] },
    '26:4': { a: ['Et sur cette machine ?', '`-6` ne garde que les adresses IPv6.'], b: ['`::1` seulement', 'Le bouclage, comme `127.0.0.1`. Cette machine n\'est reliée à aucun réseau IPv6.'] },
    '27:1': { b: ['Deux lignes, de la plus large à la plus précise', '`default` accepte tout. `10.0.1.0/24` n\'accepte que son réseau, et passe devant quand elle correspond.'] },
    '27:4': { b: ['Une destination, pas plus', '`10.0.2.0/24` par le routeur, et c\'est tout. Internet n\'a plus de chemin.'] },
    '29:1': { a: ['La taille maximale, carte par carte', 'La MTU est un réglage de la carte. `grep` ne garde que ce morceau de la ligne.'], b: ['1500 octets', 'La valeur habituelle d\'Ethernet. L\'arche montre la hauteur à ne pas dépasser.'] },
    '31:1': { b: ['Deux services, sur `127.0.0.1`', 'Ils ne sont joignables que depuis cette machine. Voyons si `nmap` trouve la même chose, de l\'extérieur.'] },
    '36:1': { a: ['La carte et sa MAC', 'Le point de départ : 48 bits, écrits par le fabricant ou choisis au démarrage.'], b: ['`00:11:22:33:44:55`', 'Garde-la en tête : la machine va s\'en servir pour fabriquer son adresse IPv6.'] },
    '36:2': { a: ['L\'adresse de lien local', '`scope link` : elle ne vaut que sur ce câble. Aucun serveur ne l\'a donnée.'], b: ['`fe80::` et la fin de la MAC', 'On reconnaît `11`, `22`, `33:4455`. Le reste a été ajouté : l\'étape suivante le montre.'] },
    '36:4': { a: ['Un préfixe annoncé par le routeur', 'Il répète sur le réseau local : « ici, c\'est `2001:db8:10::/64` ».'], b: ['Préfixe du routeur, fin de la machine', 'Les deux moitiés collées donnent une adresse valable partout. `dynamic` : elle a une durée de vie.'] },
    '36:5': { a: ['Et la passerelle ?', 'Elle vient de la même annonce, sans DHCP.'], b: ['`proto ra` : apprise du routeur', 'La passerelle est désignée par son adresse de lien local. Si le routeur se tait, la route expire.'] },
    '36:7': { a: ['La carte s\'est reconnectée', 'Le réglage s\'applique maintenant : une adresse temporaire s\'ajoute à la première.'], b: ['Deux adresses pour une carte', 'La temporaire sert à sortir, et change souvent. L\'autre reste, pour qui doit joindre la machine.'] }
  };

  // --- Les étapes sans commande : un petit tour ---
  const T = (X, d, title, text, focus) => ch(X, d, title, text, focus);
  const see = (c, ids, a = 0.1) => { ids.forEach((id, i) => { const s = a + i * (0.75 - a) / Math.max(1, ids.length); c.glow(id, s, Math.min(1, s + 0.35)).cue('read', s + 0.02, i); }); return c; };
  // Un paquet de a vers b dans le laboratoire, avec ou sans retour
  const lab = (X, c, from, to, text, a, b, tone) => move(X, c, flat(full(X, Sim.walk(Sim.clone(X.before), from, { proto: 'icmp', dst: to }))), text, a, b, tone);
  const pcs = (X, c, from, list, text, a, b) => { const p = W.vpos(X.G, ...from), at = [p[0] + 0.5, p[1] + 0.5, 1]; list.forEach(([s, k], i) => { const e = W.vpos(X.G, s, k), x1 = X.G.P(from[0]).x + 3.2, x2 = X.G.P(s).x + 3.2; move(X, c, flat([at, [x1, at[1], 0.8], ...(s === from[0] ? [] : [[x1, 2.3, 0.8], [x2, 2.3, 0.8]]), [x2, e[1] + 0.5, 0.8], [e[0] + 0.5, e[1] + 0.5, 1]]), i ? '' : text, a, b, 'warm', { tag: X.S.tagcol, quiet: i > 0 }); c.glow(`pc:${s}${k}`, b - 0.08, 1); }); };
  const TOURS = {
    '1:1': X => { see(T(X, 2.4, 'Une machine, ses cartes', 'La machine touche le réseau par ses cartes. C\'est la carte qui porte l\'adresse, pas la machine.', HOST(X, 'poste')), ['if:poste/lo', 'if:poste/eth0']); move(X, T(X, 2.6, 'Un voisin, puis le monde', 'Un câble mène à la passerelle. Derrière elle, tous les autres réseaux.'), full(X, X.walk('poste', '1.1.1.1')), '', 0.05, 0.9); },
    '1:3': X => { const c = T(X, 2.4, 'Même réseau : en direct', '`172.17.0.3/16` : toutes les adresses en `172.17.…` sont des voisines. Pas besoin de routeur.'); move(X, c, flat(full(X, X.walk('poste', '172.17.0.1'))), 'vers 172.17.0.1', 0.05, 0.8); const c2 = T(X, 2.4, 'Autre réseau : par la passerelle', 'Une adresse qui ne commence pas pareil est ailleurs. Le paquet est confié à la passerelle.'); move(X, c2, flat(full(X, X.walk('poste', '1.1.1.1'))), 'vers 1.1.1.1', 0.05, 0.85, 'warm'); },
    '1:6': X => { see(T(X, 2.4, 'L\'adresse appartient à la carte', 'Deux cartes ici, donc deux adresses. Change de réseau Wi-Fi, et la tienne change aussi.', HOST(X, 'poste')), ['if:poste/lo', 'if:poste/eth0']); },
    '2:1': X => { const F = HOST(X, 'poste', 420); see(T(X, 2, 'Tout en bas : le câble', 'Accès réseau : la carte et son adresse MAC. Elle ne parle qu\'à ses voisins directs.', ['if:poste/eth0', 400]), ['if:poste/eth0']); see(T(X, 2, 'Au-dessus : l\'adresse', 'Internet : l\'adresse IP et la table de routage. C\'est l\'étage qui trouve le chemin.', PANEL(X, 'poste')), ['pn:poste']); see(T(X, 2, 'Puis le port, puis le programme', 'Transport : TCP ou UDP, et un numéro de port. Application : ce que les programmes se disent.', F), ['h:poste', 'pr:web']); },
    '2:6': X => { const c = T(X, 3, 'On monte l\'escalier', 'Le câble, l\'adresse, la route, le port, puis le programme. Un étage cassé rend tous ceux du dessus inutiles.'); see(c, ['if:poste/eth0', 'pn:poste', 'if:gw/docker0', 'pr:web']); },
    '3:1': X => { const c = T(X, 2.6, 'Trente-deux cases', 'Une adresse IPv4, c\'est 32 bits : des cases levées (1) ou baissées (0).', ['bits', 820]); [0, 1, 2, 3].forEach(i => c.set('oct:' + i, 0, 1, 0.1 + i * 0.2, 0.2 + i * 0.2).set('oct:' + i, 1, 0, 0.3 + i * 0.2, 0.36 + i * 0.2).cue('read', 0.1 + i * 0.2, i)); T(X, 2, 'Rangées par huit', 'Un paquet de 8 bits s\'écrit comme un nombre de 0 à 255. D\'où les quatre nombres séparés par des points.', ['bits', 820]).cue('pick', 0.3); },
    '3:5': X => { const c = T(X, 2.6, '32 cases, 4,3 milliards de combinaisons', 'Moins d\'une adresse par être humain, alors qu\'on a plusieurs appareils chacun. Le NAT les partage, IPv6 en ajoute.', ['bits', 820]); c.cue('spin', 0.2); },
    '3:6': X => { const c = T(X, 2.6, '256 demanderait une neuvième case', 'Les huit bits levés font 255. Une adresse avec 256 n\'existe pas, et les zéros devant un nombre peuvent changer sa lecture.', ['bits', 480]); c.set('weights', 0, 1, 0.1, 0.4).cue('deny', 0.6); },
    '4:2': X => { const c = T(X, 2.4, 'La première et la dernière', 'Tous les bits machine baissés : le nom du réseau, `.0`. Tous levés : la diffusion, `.255`, qui parle à tout le monde.', ['bar', 820]); c.set('hl:bar', 0, 1, 0, 0.2).cue('read', 0.2).cue('read', 0.5, 2); T(X, 2, 'Entre les deux, 254 places', '256 adresses moins ces deux-là. Aucune machine ne doit les prendre.', ['bar', 820]).cue('pick', 0.3); },
    '4:6': X => { const c = T(X, 2.4, 'La coupure est au milieu d\'un octet', 'Le masque `/25` prend un bit de plus que `/24`. Dans le dernier octet, ce premier bit vaut 128.', ['bits', 820]); c.glow('mask', 0.1, 1).cue('read', 0.2); T(X, 2.2, '`.10` et `.200` ne sont pas voisines', 'De 0 à 127 d\'un côté, de 128 à 255 de l\'autre. Avec un `/24`, elles l\'auraient été.', ['bar', 820]).set('hl:bar', 0, 1, 0, 0.3).cue('wall', 0.3); },
    '5:1': X => { const c = T(X, 2.4, 'Un seul grand réseau', '256 adresses, tout le monde ensemble : une diffusion dérange chaque machine.', ['bar', 820]); c.set('hl:bar', 0, 1, 0, 0.3).cue('read', 0.2); T(X, 2.2, 'On déplace le masque vers la droite', 'Chaque bit pris aux machines double le nombre de réseaux, et divise leur taille par deux.', ['bits', 820]).glow('mask', 0.1, 1).cue('spin', 0.3); },
    '5:4': X => { const c = T(X, 2.4, '256 − 192 = 64', 'Les blocs commencent à 0, 64, 128 et 192. Avec un `/27`, le masque finit par 224 : des blocs de 32.', ['bar', 820]); c.set('hl:bar', 0, 1, 0, 0.2).set('cut', 0, 1, 0.1, 0.5).cue('wall', 0.3); },
    '5:6': X => { const c = T(X, 2.6, 'Les plus grands d\'abord', '50 machines : un `/26`. 20 : un `/27`. 10 : un `/28`. En commençant par le plus grand, chaque bloc tombe juste sur un multiple de sa taille.', ['bar', 820]); c.set('hl:bar', 0, 1, 0, 0.3).cue('read', 0.2).cue('read', 0.5, 1).cue('read', 0.75, 2); },
    '6:1': X => { see(T(X, 2.8, 'Trois plages pour chez soi', 'Tout le monde a le droit de s\'en servir, chacun de son côté. Aucun routeur d\'Internet ne les transporte.'), ['tile:10.0.0.0/8', 'tile:172.16.0.0/12', 'tile:192.168.0.0/16']); see(T(X, 2.2, 'Et le reste du monde', 'Une adresse publique est unique. Elle est attribuée, et joignable de partout.'), ['tile:publique']); },
    '6:5': X => { see(T(X, 2.6, 'Deux bureaux, le même plan', 'Si les deux côtés d\'un VPN sont en `192.168.1.0/24`, une adresse désigne deux machines : impossible de router. Choisis des plages différentes dès le départ.'), ['tile:192.168.0.0/16']); },
    '7:2': X => { const c = T(X, 2.4, 'Le TTL, une durée de vie', 'Un compteur écrit sur le paquet. Chaque routeur retire 1 ; à zéro, le paquet est jeté. Un paquet perdu ne tourne donc pas sans fin.'); move(X, c, flat(full(X, X.walk('poste', '1.1.1.1'))), 'TTL 64', 0.05, 0.9); T(X, 2, 'Le temps, aller et retour', '`time` compte les deux trajets. `mdev` dit si ce temps est régulier.', HOST(X, 'poste')).cue('read', 0.3).glow('h:poste', 0.1, 0.9); },
    '7:5': X => { const c = T(X, 2.6, 'Le silence ne prouve rien', 'Un pare-feu peut jeter les pings et laisser passer le web. Teste ensuite le port : `nc -z -v machine 443`.'); const p = flat(full(X, X.walk('poste', '1.1.1.1'))); move(X, c, p, 'ping', 0.05, 0.5, 'warm'); hold(X, c, p[p.length - 1], 'aucune réponse', 0.5, 0.95, 'bad'); },
    '8:1': X => { const p = flat(full(X, X.walk('poste', '1.1.1.1'))), c = T(X, 2.4, 'Un paquet condamné d\'avance', 'Avec un TTL de 1, il meurt au premier routeur, qui prévient l\'expéditeur : il donne ainsi son adresse.'); move(X, c, p.slice(0, 4), 'TTL 1', 0.05, 0.45); move(X, c, p.slice(0, 4).reverse(), 'temps dépassé', 0.5, 0.95, 'warm'); const c2 = T(X, 2, 'Puis 2, puis 3', 'Un saut de plus à chaque fois : la route se dessine routeur par routeur.'); move(X, c2, p, 'TTL 2', 0.05, 0.9); },
    '8:5': X => { const p = flat(full(X, X.walk('poste', '1.1.1.1'))), c = T(X, 2.6, 'Tu ne vois que l\'aller', 'Le retour peut prendre un autre chemin. Et un routeur occupé répond lentement à `traceroute`, tout en transmettant vite le vrai trafic.'); move(X, c, p, 'aller', 0.05, 0.45); move(X, c, p.slice().reverse(), 'retour ?', 0.5, 0.95, 'warm'); },
    '9:1': X => { see(T(X, 2.2, 'Une adresse IP, et une adresse MAC', 'L\'IP dit où aller dans le monde. La MAC dit à quelle carte remettre la trame sur ce câble.', [X.G.mid('a', 'r'), 620]), ['if:a/va', 'if:r/ra']); const c = T(X, 2.4, '`a` ne connaît pas encore la MAC du routeur', 'Elle sait qu\'elle veut parler à `10.0.1.1`. Il lui manque l\'adresse à écrire sur la trame.', [X.G.mid('a', 'r'), 620]); hold(X, c, X.G.port('a', 'va'), 'pour quelle carte ?', 0.1, 0.95, 'warm'); c.glow('pn:a', 0.3, 0.9).cue('read', 0.3); },
    '9:6': X => { const c = T(X, 2.8, 'N\'importe qui peut répondre', 'ARP croit la première réponse venue. Une machine du même réseau peut se faire passer pour la passerelle, et lire tout ce qui passe.', [X.G.mid('a', 'r'), 620]); const a = X.G.port('a', 'va'), b = X.G.port('r', 'ra'); move(X, c, [a, b], 'Qui a 10.0.1.1 ?', 0.05, 0.4, 'warm'); move(X, c, [[(a[0] + b[0]) / 2, a[1] + 2, 0.4], [(a[0] + b[0]) / 2, a[1], 0.4], a], 'C\'est moi (faux)', 0.45, 0.9, 'bad'); },
    '10:1': X => { see(T(X, 2.4, 'Écrite à la main, ou reçue', 'Un serveur garde une adresse fixe. Un poste reçoit la sienne en arrivant sur le réseau.', HOST(X, 'poste')), ['if:poste/eth0']); T(X, 2, 'On laisse `eth0` tranquille', 'Se tromper sur sa vraie carte coupe la connexion. Une carte factice ne risque rien.', HOST(X, 'poste')).glow('h:poste', 0.1, 0.9).cue('read', 0.3); },
    '10:6': X => { see(T(X, 2.6, 'Tout ceci est en mémoire', 'Au redémarrage, `dum0`, son adresse et sa route disparaissent. Pour durer, il faut l\'écrire dans la configuration du système.', HOST(X, 'poste')), ['if:poste/dum0', 'pn:poste']); },
    '11:4': X => { const c = T(X, 2.4, 'Une passerelle pour `a`', '`ip route add default via 10.0.1.1` : tout ce qui n\'est pas dans son réseau ira chez le routeur.', PANEL(X, 'a')); settle(X, c, X.ctx.after, 0.15, 0.7, k => /^rt:a/.test(k)); const c2 = T(X, 2.4, 'Et une pour `b`', 'La même chose de l\'autre côté, avec `10.0.2.1`. Sans elle, `b` recevrait les paquets sans pouvoir répondre.', PANEL(X, 'b')); settle(X, c2, X.ctx.after, 0.15, 0.7); },
    '11:8': X => { const c = T(X, 2.6, 'L\'aller, et le retour', 'Une réponse est un paquet comme un autre : il lui faut sa propre route. Quand un ping ne revient pas, vérifie la table des deux côtés.'); lab(X, c, 'a', '10.0.2.2', 'aller', 0.05, 0.45); lab(X, c, 'b', '10.0.1.2', 'retour', 0.5, 0.95, 'warm'); see(c, ['pn:a', 'pn:b']); },
    '12:1': X => { const F = HOST(X, 'poste', 560); see(T(X, 2.4, 'Une adresse, plusieurs portes', 'L\'adresse IP mène à la machine. Le numéro de port dit à quel programme remettre le paquet.', F), ['sv:poste:8000:tcp', 'sv:poste:9000:tcp']); const c = T(X, 2.2, 'Chaque programme derrière la sienne', 'Le noyau lit le port sur le paquet et le donne au programme qui l\'a réservé.', F); move(X, c, [X.G.core('poste'), doorAt(X, 'poste', { port: 8000 })], '127.0.0.1 : 8000', 0.1, 0.85); },
    '12:6': X => { const F = HOST(X, 'poste', 560), c = T(X, 2.4, 'Fermé : une réponse tout de suite', 'La machine dit « refusé ». Elle est donc bien là, et le réseau fonctionne.', F); move(X, c, loopPath(X, 'poste'), '→ 8001', 0.05, 0.5); hold(X, c, X.G.core('poste'), 'refusé', 0.5, 0.95, 'bad'); T(X, 2.2, 'Filtré : rien du tout', 'Un pare-feu a jeté la demande. Seule l\'attente te le fait deviner.', F).cue('read', 0.3).cue('read', 0.6); },
    '13:1': X => { const F = HOST(X, 'poste', 560), A = d => flat([X.G.core('poste'), doorAt(X, 'poste', d)]), t = { port: 9000 }, u = { port: 9001, proto: 'udp' }, c = T(X, 3, 'TCP : on se présente d\'abord', 'Trois paquets pour ouvrir, puis chaque morceau est numéroté et confirmé. Ce qui se perd est renvoyé.', F); move(X, c, A(t), 'SYN', 0.03, 0.3); move(X, c, A(t).reverse(), 'SYN-ACK', 0.34, 0.62); move(X, c, A(t), 'ACK', 0.66, 0.95); const c2 = T(X, 2, 'UDP : on lance', 'Un paquet, et c\'est tout. Pas d\'ouverture, pas de confirmation, pas d\'attente.', F); move(X, c2, A(u), 'message', 0.1, 0.7, 'warm'); },
    '13:7': X => { see(T(X, 2.6, 'Un choix, pas un défaut', 'Pour la voix ou un jeu, un paquet en retard ne sert plus à rien : mieux vaut le perdre que l\'attendre. DNS et HTTP/3 ajoutent eux-mêmes ce qui leur manque.', HOST(X, 'poste', 560)), ['sv:poste:9001:udp']); },
    '14:1': X => { const c = T(X, 2.6, 'Un nom ne se route pas', 'Les paquets ne connaissent que les adresses. Avant chaque connexion, la machine doit donc traduire le nom.', HOST(X, 'poste')); hold(X, c, X.G.core('poste'), 'example.com ?', 0.1, 0.95, 'warm'); const p = flat(full(X, X.walk('poste', '192.168.65.7'))), c2 = T(X, 2.6, 'Elle demande à un résolveur', 'Un serveur dont c\'est le métier : il répond de mémoire, ou va chercher la réponse pour elle.'); move(X, c2, p, 'example.com ?', 0.05, 0.45, 'warm'); move(X, c2, p.slice().reverse(), '104.20.23.154', 0.5, 0.95); },
    '14:6': X => { const c = T(X, 2.4, 'L\'adresse marche, pas le nom', '`ping 1.1.1.1` répond : le câble, la route et Internet sont bons.'); move(X, c, flat(full(X, X.walk('poste', '1.1.1.1'))), '1.1.1.1', 0.05, 0.85); const c2 = T(X, 2.2, 'Il ne reste que le résolveur', 'Si `ping example.com` échoue, regarde `/etc/resolv.conf`, ou interroge un autre serveur avec `@`.', ['pr:dns', 480]); see(c2, ['pr:dns']); },
    '15:1': X => { const p = flat(full(X, X.walk('poste', '192.168.65.7'))), c = T(X, 2.8, 'Une question, plusieurs sortes de réponses', 'Pour un même nom, on peut demander une adresse, un serveur de courrier, un texte. Le type fait partie de la question.'); move(X, c, p, 'gmail.com, MX ?', 0.05, 0.45, 'warm'); move(X, c, p.slice().reverse(), 'serveurs de courrier', 0.5, 0.95); },
    '15:7': X => { see(T(X, 2.6, 'Les copies durent jusqu\'au TTL', 'Chaque résolveur garde sa réponse jusqu\'à la fin du délai. Avant de déménager un site, baisse le TTL, et attends que l\'ancien délai soit passé.'), ['pr:dns', 'pr:one']); },
    '16:1': X => { see(T(X, 2.2, 'Une carte sans adresse', 'La machine vient d\'être branchée. Elle ne sait ni qui elle est, ni par où sortir.', HOST(X, 'poste')), ['if:poste/eth0']); see(T(X, 2.2, 'Un serveur qui distribue', 'Il a une réserve d\'adresses, et connaît la passerelle et le DNS à donner avec.', HOST(X, 'dhcp')), ['sv:dhcp:67:udp', 'h:dhcp']); },
    '16:2': X => { const G = X.G, A = flat([G.core('poste'), G.port('poste', 'eth0'), G.port('dhcp', 'lan'), G.core('dhcp')]), B = A.slice().reverse(); [['Discover', 'La machine n\'a pas d\'adresse : elle crie à tout le réseau, de `0.0.0.0` vers `255.255.255.255`.', A, 'un serveur ?', 'warm'], ['Offer', 'Le serveur réserve une adresse et la propose.', B, '172.17.0.3 ?', 'ok'], ['Request', 'La machine accepte, toujours en criant : les autres serveurs sauront que leur offre n\'est pas retenue.', A, 'je la prends', 'warm'], ['Acknowledge', 'Confirmé. L\'adresse, le masque, la passerelle et le DNS sont prêtés pour la durée du bail.', B, 'elle est à toi', 'ok']].forEach(([t, x, p, l, tone]) => move(X, T(X, 2.2, t, x), p, l, 0.05, 0.85, tone)); },
    '16:5': X => { const G = X.G, c = T(X, 2.6, 'Deux serveurs, deux vérités', 'La machine garde la première offre venue. Si elle vient d\'une box oubliée, la passerelle est fausse et le poste n\'a plus Internet.'); move(X, c, [G.core('dhcp'), G.port('dhcp', 'lan'), G.port('poste', 'eth0'), G.core('poste')], '172.17.0.3', 0.05, 0.45); move(X, c, [[G.port('poste', 'eth0')[0] + 1.5, 5, 0.4], [G.port('poste', 'eth0')[0] + 1.5, 2.35, 0.4], G.core('poste')], '192.168.1.20 ?', 0.45, 0.9, 'bad'); },
    '17:1': X => { const F = HOST(X, 'poste', 560), A = [X.G.core('poste'), doorAt(X, 'poste', { port: 8080 })], c = T(X, 2.2, 'Une demande', 'Une méthode et un chemin : `GET /`. Du texte, lisible par un humain.', F); move(X, c, A, 'GET /', 0.05, 0.85); const c2 = T(X, 2.4, 'Une réponse', 'Un code, des en-têtes, puis le contenu. HTTP ne garde rien en mémoire : chaque demande repart de zéro.', F); move(X, c2, A.slice().reverse(), '200 OK', 0.05, 0.85); },
    '17:5': X => { const F = HOST(X, 'poste', 560), A = [doorAt(X, 'poste', { port: 8080 }), X.G.core('poste')], c = T(X, 3.6, 'Le premier chiffre suffit', '2 : c\'est fait. 3 : va voir ailleurs. 4 : ta demande ne va pas. 5 : le serveur a un problème.', F); [['200', 'ok'], ['301', 'warm'], ['404', 'bad'], ['500', 'bad']].forEach(([l, t], i) => move(X, c, A, l, 0.02 + i * 0.24, 0.24 + i * 0.24, t)); },
    '17:7': X => { see(T(X, 2.6, 'À qui la faute ?', '4xx : regarde ce que tu as demandé. 5xx : regarde les journaux du serveur. Et 200 dit seulement « j\'ai répondu », pas « la page est bonne ».', HOST(X, 'poste', 560)), ['sv:poste:8080:tcp']); },
    '18:1': X => { const p = goPath(X, X.talk('poste', '104.20.23.154', 443)), c = T(X, 2.4, 'En HTTP, tout se lit', 'Chaque machine sur le chemin peut lire la demande, et même la modifier.'); move(X, c, p, 'mot de passe : 1234', 0.05, 0.9, 'bad'); const c2 = T(X, 2.4, 'En HTTPS, le câble est gainé', 'Le contenu est chiffré, toute modification se voit, et le serveur prouve son identité.'); c2.set('tls', 0, 1, 0, 0.35).cue('wall', 0.3); move(X, c2, p, '•••••••', 0.4, 0.95); },
    '18:3': X => { const c = T(X, 2.6, 'Trois contrôles', 'Le nom du site, la signature d\'une autorité connue, les dates. Un seul échoue, et le navigateur affiche un avertissement.', HOST(X, 'poste')); hold(X, c, X.G.core('poste'), 'nom ? signature ? dates ?', 0.05, 0.95, 'warm'); c.cue('read', 0.2).cue('read', 0.45, 1).cue('read', 0.7, 2); },
    '18:6': X => { const c = T(X, 2.6, 'Avec `-k`, n\'importe qui convient', 'La gaine est bien là, mais on ne sait plus qui est au bout. Autant parler en secret à un inconnu.'); c.set('tls', 0, 1, 0, 0.4).set('tls', 1, 0, 0.9, 1); move(X, c, goPath(X, X.talk('poste', '104.20.23.154', 443)), 'qui es-tu ?', 0.4, 0.88, 'bad'); },
    '19:1': X => { const F = HOST(X, 'poste', 560); T(X, 2.2, 'Un mot de passe voyage', 'Même chiffré, il est donné au serveur. Il peut être deviné, réutilisé, volé.', F).glow('h:poste', 0.1, 0.9).cue('read', 0.3); T(X, 2.4, 'Une clé reste chez toi', 'Le serveur envoie un défi, ta clé privée le signe, ta clé publique suffit à vérifier. Rien de secret ne quitte la machine.', F).glow('pn:poste', 0.1, 0.9).cue('pick', 0.3); },
    '19:6': X => { T(X, 2.4, 'Un surnom pour chaque serveur', 'SSH lit `~/.ssh/config` avant de se connecter : adresse, compte et clé sont retrouvés à partir du surnom.', PANEL(X, 'poste')).glow('pn:poste', 0.1, 0.9).cue('read', 0.3); },
    '19:7': X => { see(T(X, 2.6, 'Une clé lisible par d\'autres est refusée', '`chmod 600` sur la clé privée. Et si SSH annonce que l\'empreinte du serveur a changé, cherche pourquoi avant d\'accepter.', PANEL(X, 'poste')), ['fi:/tmp/id_demo', 'fi:/tmp/id_demo.pub']); },
    '20:1': X => { const c = T(X, 2.4, 'Une adresse qui ne sort pas', '`10.0.1.2` est privée. Sur Internet, aucun routeur ne saurait renvoyer la réponse.'); lab(X, c, 'a', '10.0.2.2', 'de 10.0.1.2', 0.05, 0.9, 'warm'); T(X, 2.4, 'Le routeur a les deux', 'Un pied dans le réseau privé, un pied dehors. Il peut prêter son adresse, et tenir le registre de qui a demandé quoi.', PANEL(X, 'r')).glow('pn:r', 0.1, 0.9).glow('if:r/rb', 0.3, 0.9).cue('read', 0.3); },
    '20:5': X => { const c = T(X, 2.4, 'Le registre, dans les deux sens', 'La réponse arrive à `10.0.2.1`. Le routeur relit sa ligne et la remet à `10.0.1.2`.', PANEL(X, 'r')); c.glow('tr:r/10.0.1.2', 0.1, 0.9).cue('read', 0.2); const G = X.G, c2 = T(X, 2.6, '`DNAT` : la porte d\'entrée', 'L\'inverse : ce qui arrive sur un port du routeur est renvoyé vers une machine privée. C\'est la redirection de port d\'une box.'); move(X, c2, [G.core('b'), G.port('b', 'vb'), G.port('r', 'rb'), G.core('r')], '10.0.2.1 : 80', 0.05, 0.5, 'warm'); move(X, c2, [G.core('r'), G.port('r', 'ra'), G.port('a', 'va'), G.core('a')], '10.0.1.2 : 8080', 0.55, 0.95); },
    '20:6': X => { see(T(X, 2.6, 'Cacher n\'est pas filtrer', 'Le NAT ne bloque pas : il ne sait simplement pas à qui remettre ce qu\'il n\'a pas noté. Pour refuser, il faut des règles de pare-feu.', PANEL(X, 'r')), ['pn:r']); },
    '21:1': X => { const c = T(X, 2.4, 'Tout ce qui traverse passe ici', 'Le routeur voit chaque paquet entre `a` et `b`. C\'est le bon endroit pour choisir.'); lab(X, c, 'a', '10.0.2.2', '', 0.05, 0.9); T(X, 2.4, 'Une liste lue de haut en bas', 'La première règle qui correspond décide. Si aucune ne correspond, la politique par défaut s\'applique.', PANEL(X, 'r')).glow('pn:r', 0.1, 0.9).cue('read', 0.2).cue('read', 0.4, 1); },
    '21:7': X => { T(X, 2.6, 'L\'ordre décide', 'Une règle qui accepte tout, placée en premier, rend les suivantes inutiles. Et à distance, garde une seconde session ouverte avant de toucher au pare-feu.', PANEL(X, 'r')).glow('pn:r', 0.1, 0.9).cue('read', 0.3); },
    '22:1': X => { const c = T(X, 2.4, 'Une copie de ce qui passe', '`tcpdump` ne retient rien et ne modifie rien : il regarde une carte, et décrit chaque paquet.', HOST(X, 'b')); X.S.spy = ['b', 'vb']; c.set('spy', 0, 1, 0.1, 0.5).cue('spin', 0.2); const c2 = T(X, 2.4, 'Le filtre fait le tri', 'Sur un serveur, des milliers de paquets passent chaque seconde. `icmp` ou `port 8080` ne garde que ceux qui t\'intéressent.', [X.G.mid('r', 'b'), 620]); lab(X, c2, 'a', '10.0.2.2', 'ping', 0.05, 0.85); c2.set('spy', 1, 0, 0.92, 1); },
    '22:4': X => { const c = T(X, 2.4, 'Garder pour plus tard', '`-w` écrit les paquets bruts dans un fichier. Wireshark, ou `tcpdump -r`, les rejouera à tête reposée.', HOST(X, 'b')); X.S.spy = ['b', 'vb']; c.set('spy', 0, 1, 0.1, 0.4).set('spy', 1, 0, 0.9, 1).cue('land', 0.6); },
    '22:5': X => { const c = T(X, 2.6, 'Il voit tout, même les secrets', 'Un mot de passe envoyé en HTTP s\'affiche en clair. Ne capture que ce que tu as le droit de voir, et efface les fichiers ensuite.'); X.S.spy = ['b', 'vb']; c.set('spy', 0, 1, 0, 0.3).set('spy', 1, 0, 0.92, 1); lab(X, c, 'a', '10.0.2.2', 'mot de passe : 1234', 0.2, 0.88, 'bad'); },
    '23:8': X => { see(T(X, 3, 'Toujours dans le même ordre', 'La carte, l\'adresse, la route, le voisin, puis le service. La panne était au troisième étage : inutile de toucher au serveur web.'), ['if:a/va', 'pn:a', 'h:r', 'sv:b:8080:tcp']); },
    '24:1': X => { const c = T(X, 2.4, 'Sans VLAN, tout le monde entend tout', 'Une question criée par une machine arrive chez toutes les autres, quel que soit le service.', [[15, 2.3, 0.5], 620]); c.set('vlan', 0, 0, 0, 1); pcs(X, c, ['s1', 0], [['s1', 1], ['s1', 2], ['s2', 0], ['s2', 1], ['s2', 2]], 'à tous', 0.1, 0.85); const c2 = T(X, 2.6, 'Avec des VLAN, chacun chez soi', 'Même matériel, mais deux réseaux séparés : la diffusion ne sort plus de son VLAN.', [[15, 2.3, 0.5], 620]); c2.set('vlan', 0, 1, 0, 0.25).cue('wall', 0.2); pcs(X, c2, ['s1', 0], [['s1', 1], ['s2', 0]], 'à la compta', 0.35, 0.88); },
    '24:2': X => { const c = T(X, 2.8, 'Une étiquette pour la traversée', 'Sur le trunk, la trame porte le numéro de son VLAN. Le second commutateur la lit, la retire, et livre du bon côté.', [[15, 2.3, 0.5], 620]); X.S.tagcol = '#e3b765'; c.glow('trunk', 0.3, 0.7); pcs(X, c, ['s1', 1], [['s2', 0]], 'VLAN 10', 0.05, 0.9); },
    '24:5': X => { const c = T(X, 2.8, 'D\'un VLAN à l\'autre, un routeur', 'Deux VLAN sont deux réseaux : le commutateur ne les relie pas. Le routeur le fait, et c\'est lui qui peut dire non.', [[15, 2.3, 0.5], 620]); const p = W.vpos(X.G, 's1', 1); move(X, c, [[p[0] + 0.5, p[1] + 0.5, 1], [p[0] + 2.7, p[1] + 0.5, 0.8]], 'vers les invités', 0.05, 0.5, 'warm'); hold(X, c, [p[0] + 2.7, p[1] + 0.5, 0.8], 'par quel routeur ?', 0.5, 0.95, 'bad'); c.cue('deny', 0.55); },
    '24:6': X => { const c = T(X, 2.6, 'Séparé n\'est pas chiffré', 'Un trunk mal réglé laisse passer des étiquettes qu\'il devrait refuser. Le vrai contrôle se fait au routeur, entre les VLAN.', [[15, 2.3, 0.5], 620]); see(c, ['trunk', 's1', 's2']); },
    '25:1': X => { const c = T(X, 2.4, 'Deux réseaux, un inconnu entre eux', '`a` et `b` se joignent par le routeur, qui voit chaque paquet et peut le lire.'); lab(X, c, 'a', '10.0.2.2', 'lisible', 0.05, 0.9, 'warm'); const c2 = T(X, 2.6, 'Un paquet caché dans un autre', 'Le tunnel emballe le paquet d\'origine. En chemin, on ne voit que l\'emballage. Un VPN, en plus, le chiffre.'); move(X, c2, flat(full(X, X.walk('a', '10.0.2.2'))), 'enveloppe', 0.05, 0.9, 'ok', { outer: true }); },
    '25:6': X => { const c = T(X, 2.6, 'Emballé, mais transparent', 'GRE ne chiffre rien : le routeur peut lire le contenu. Et l\'enveloppe prend de la place : 24 octets de moins pour les données.', HOST(X, 'r')); see(c, ['tun', 'h:r']); },
    '26:1': X => { const c = T(X, 2.4, 'Quatre fois plus de bits', 'Huit groupes de quatre chiffres hexadécimaux. Assez pour donner une adresse publique à chaque appareil.', ['hex', 640]); c.glow('hex', 0.1, 0.9).cue('read', 0.2); const c2 = T(X, 2.4, 'Trop long, alors on raccourcit', 'Les zéros de tête sautent, et une suite de groupes nuls devient `::`.', ['hex', 640]); c2.set('fold', 0, 1, 0.1, 0.6).set('fold', 1, 0, 0.85, 1).cue('spin', 0.2); },
    '26:6': X => { T(X, 2.6, 'Deux pare-feu à régler', 'Des règles IPv4 ne filtrent pas IPv6. Un serveur bien fermé d\'un côté peut être grand ouvert de l\'autre.', ['hex', 640]).glow('hex', 0.1, 0.9).cue('deny', 0.4); },
    '27:6': X => { see(T(X, 2.6, 'Écrite à la main, elle ne bouge pas', 'Si le routeur tombe, la ligne reste, et les paquets se perdent. Les grands réseaux laissent leurs routeurs s\'échanger les routes.', PANEL(X, 'a')), ['pn:a', 'h:r']); },
    '28:6': X => { see(T(X, 2.6, 'Le fichier l\'emporte, même s\'il a tort', 'Une vieille ligne dans `/etc/hosts` envoie vers la mauvaise machine, et le DNS n\'a pas son mot à dire. `getent hosts` montre ce que voient les programmes.', PANEL(X, 'poste')), ['pn:poste']); },
    '29:7': X => { const c = T(X, 2.8, 'Les petits passent, les gros se figent', 'La page s\'ouvre mais le téléchargement reste bloqué : un lien plus étroit quelque part, et un pare-feu qui jette le message d\'erreur.'); c.glow('gauge', 0.1, 0.9); const p = flat(full(X, X.walk('poste', '10.9.0.2'))); move(X, c, p, 'petit', 0.05, 0.5, 'ok', { size: 300 }); hold(X, c, p[1], 'trop gros', 0.55, 0.98, 'bad', { size: 1428 }); },
    '30:8': X => { see(T(X, 2.6, 'Le jeton reste dans l\'historique', 'Ce que tu tapes est gardé par le shell, et visible dans la liste des processus. Lis plutôt le jeton dans un fichier protégé.', HOST(X, 'poste', 560)), ['cli', 'sv:poste:8080:tcp']); },
    '31:6': X => { see(T(X, 2.6, 'Tes machines, ou avec un accord écrit', 'Un scan se voit dans les journaux, et peut être illégal. Et `filtered` veut dire « je ne sais pas », pas « fermé ».', HOST(X, 'poste', 560)), ['sv:poste:8080:tcp', 'sv:poste:9000:tcp']); },
    '32:8': X => { T(X, 2.6, 'En mémoire, elles aussi', 'Un redémarrage efface les règles. Pour les garder : `/etc/nftables.conf` et le service `nftables`. À distance, prévois toujours une seconde porte.', PANEL(X, 'poste')).glow('pn:poste', 0.1, 0.9).cue('read', 0.3); },
    '33:8': X => { T(X, 2.6, 'Un vrai réglage, sur une vraie carte', 'Oublié sur un serveur, il ralentit ou coupe le service pour tout le monde. Finis toujours par `tc qdisc del`.', ['if:poste/lo', 420]).glow('if:poste/lo', 0.1, 0.9).cue('deny', 0.4); },
    '34:7': X => { const G = X.G, c = T(X, 2.8, 'Deux câbles entre deux ponts', 'Une diffusion ferait le tour sans jamais s\'arrêter, en se multipliant. STP coupe un des deux liens pour casser la boucle.', ['h:br0', 460]), a = G.core('br0'); const r = [[a[0] - 1.4, a[1] - 1, 1], [a[0] + 1.4, a[1] - 1, 1], [a[0] + 1.4, a[1] + 1.2, 1], [a[0] - 1.4, a[1] + 1.2, 1], [a[0] - 1.4, a[1] - 1, 1]]; move(X, c, [...r, ...r.slice(1)], 'à tous', 0.05, 0.95, 'bad'); },
    '35:1': X => { see(T(X, 2.4, 'Trois réseaux, trois numéros', 'Ton routeur, r1, est l\'AS 65001. r2 et r3 sont tes deux opérateurs.'), ['br:r1', 'br:r2', 'br:r3']); const c = T(X, 2.6, 'Ils annoncent, tu choisis', 'Chaque voisin dit : « je sais joindre `203.0.113.0/24` », avec la liste des AS à traverser.'); ['r2', 'r3'].forEach((r, i) => { const [a, b] = W.legs(X.G, r); move(X, c, [...b].reverse().concat([...a].reverse()), i ? '65003 65003 65003' : '65002', 0.05 + i * 0.1, 0.8 + i * 0.12, 'warm'); }); },
    '35:4': X => { see(T(X, 2.8, 'Une liste de départages', 'Le poids, la préférence locale, les routes nées ici, puis seulement la longueur du chemin. Le premier critère qui tranche arrête la comparaison.', ['pn:r1', 470]), ['bp:192.0.2.6', 'bp:192.0.2.2']); },
    '35:8': X => { const c = T(X, 2.8, 'Tu ne choisis que ta sortie', 'Le poids oriente ce qui part de chez toi. Pour ce qui arrive, ce sont les autres qui décident, d\'après ce que tu annonces.'), [a, b] = W.legs(X.G, 'r3'); move(X, c, [...a, ...b], 'sortie', 0.05, 0.45); const [d, e] = W.legs(X.G, 'r2'); move(X, c, [...e].reverse().concat([...d].reverse()), 'entrée', 0.5, 0.95, 'warm'); },
    '36:3': X => { const F = PANEL(X, 'poste'), c = T(X, 2.2, 'Couper la MAC en deux', '`00:11:22` d\'un côté, `33:44:55` de l\'autre. Il manque 16 bits pour arriver à 64.', F); c.glow('mc:poste', 0.1, 1).cue('read', 0.2); hold(X, c, X.G.core('poste'), '00:11:22 | 33:44:55', 0.1, 1, 'warm'); const c2 = T(X, 2.2, 'Glisser `ff:fe` au milieu', 'Ces deux octets sont toujours les mêmes : ils trahissent une adresse fabriquée depuis la MAC.', F); hold(X, c2, X.G.core('poste'), '00:11:22:ff:fe:33:44:55', 0, 1, 'warm'); c2.cue('wall', 0.2); const c3 = T(X, 2.2, 'Retourner le septième bit', '`00` devient `02`. Le résultat, `211:22ff:fe33:4455`, termine toutes les adresses de cette carte.', F); hold(X, c3, X.G.core('poste'), '211:22ff:fe33:4455', 0, 0.95); c3.glow('ad:poste/fe80::211:22ff:fe33:4455/64', 0.2, 1).cue('ready', 0.4); },
    '36:8': X => { see(T(X, 2.6, 'Une adresse qui change ne sert pas de repère', 'Règle de pare-feu, enregistrement DNS : vise une adresse fixe. Et toutes les machines ne mettent plus leur MAC dans leur adresse.', PANEL(X, 'poste')), ['pn:poste']); }
  };

  // --- Le film d'une étape ---
  function film(ctx, L) {
    const F = new Scene3d.Film(), before = ctx.before, r = ctx.cmd ? Sim.run(ctx.cmd, before) : null, acts = r ? r.acts : [], snaps = acts.map(a => a.after);
    const S = W.world(L, before, snaps, ctx.after), G = W.geometry(L, S), key = `${L.n}:${ctx.i + 1}`;
    F.pk = []; F.world = S; F.geo = G; F.home = [G.all, L.topo === 'poste' || L.topo === 'lab' ? 620 : 560];
    const X = { F, ctx, L, S, G, before, state: before, cur: W.facts(before, L), lastState: ctx.after, printed: false };
    const said = k => (!ctx.free && SAY[key] || {})[k];
    X.sayOf = said;
    X.say = (k, d, title, text, focus) => { const t = said(k) || [title, text]; return ch(X, d, t[0], t[1], focus); };
    X.done = (a, b) => { const z = said('z'); F.done = z || [a, b]; };
    X.walk = (from, dst) => Sim.walk(Sim.clone(before), from, { proto: 'icmp', dst });
    X.talk = (from, dst, port) => Sim.talk(Sim.clone(before), from, dst, { proto: 'tcp', port });
    if (ctx.waiting) { ch(X, 0.01, 'À toi', 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.'); F.done = ['À toi', F.chapters[0].text]; return F; }
    if (!ctx.cmd) {
      const tour = TOURS[key];
      if (tour) tour(X); else ch(X, 1, 'À retenir', 'La scène suit ce qui vient de se passer.');
    } else {
      const real = acts.filter(a => !a.skipped && !a.silent), changes = acts.filter(a => a.did && a.name === 'ip').length;
      acts.forEach((act, i) => {
        X.lastState = act.after;
        if (act.skipped) { ch(X, 1.4, 'La suite n\'est pas lancée', `\`&&\` : la première commande a échoué, ${q(act.name)} n'a pas lieu.`).cue('deny', 0.2); return; }
        act.many = real.length > 1 && changes > 1 || act.name === 'ip' && act.did && i < acts.length - 1;
        if (act.unknown) { const c = ch(X, 1.8, 'Commande introuvable', `Aucun programme ne s'appelle ${q(act.name)} ici.`, ['cli', 300]); c.cue('deny', 0.3); ch(X, 1.2, 'Rien ne change', 'Vérifie l\'orthographe.', ['cli', 300]); X.done('Commande introuvable', 'Vérifie l\'orthographe : Linux distingue aussi les majuscules.'); return; }
        const show = i && act.name === 'ip' && !act.did && acts[i - 1].did;
        if (show) { // la relecture qui suit un réglage : un seul temps
          const c = ch(X, 1.6, 'On vérifie', act.obj === 'link' ? 'La carte existe, avec son état actuel.' : 'Le noyau confirme ce qu\'il a enregistré.', HOST(X, X.L.pos[act.host] ? act.host : S.hosts.length ? S.hosts[0].id : 'poste')); if (act.one) c.glow(`if:${act.host}/${act.one}`, 0.1, 0.9); if (X.L.topo === 'bridge') c.glow('h:br0', 0.1, 0.9); c.cue('read', 0.2); spare(X, c, 0.2, 0.7); if (said('z')) X.done(); else X.done(c.title, c.text); return;
        }
        (PLAY[act.name] || PLAY.sleep)(X, act);
      });
    }
    // Ce qui reste à montrer
    if (F.chapters.length) {
      const last = F.chapters[F.chapters.length - 1], out = new Map(X.cur);
      const n = settle(X, last, ctx.after, 0.1, 0.6);
      if (n && ctx.cmd && !(ctx.i === 6 && L.n === 36) && !acts.some(a => a.talk)) F.untold = [...new Set([...W.facts(ctx.after, L).keys()].filter(k => !out.has(k)))].join(', ') || 'un retrait';
    }
    if (!X.printed && ctx.out.length && F.chapters.length) { const last = F.chapters[F.chapters.length - 1]; last.print(ctx.out.length, 0.3, 0.95); }
    if (!F.done) { const c = F.chapters[F.chapters.length - 1]; F.done = [c.title, c.text]; }
    return F;
  }

  return { film, SAY, TOURS };
})();
