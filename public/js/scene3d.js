// ==========================================================================
// DEVARENA - SCÈNES VIVANTES DES COURS
// Un décor en relief et un « film » par commande : au lieu de comparer un avant
// et un après, on montre ce que la commande fait, chapitre par chapitre.
// Le film est une fonction du temps : on peut l'arrêter et le remonter.
//
// Ce fichier est commun à toutes les technos. Chaque techno fournit un décor :
//   film(ctx)            → Film (ctx : { i, cmd, out, before, after })
//   draw(g, film, T, sel)→ dessine l'instant T
//   view(film)           → { min: [x, y], max: [x, y] } en coordonnées écran, vue d'ensemble
//   spot(id)             → [x, y, z] d'un objet, pour la caméra
//   info(id, state)      → fiche affichée quand on touche un objet
//   prompt(ctx)          → facultatif : l'invite à afficher devant la commande, à la place de `$`
//   words(cmd, ctx)      → morceaux de la commande, avec leur explication
//   tries(state, ctx)    → essais libres proposés à la fin
//   simulate(cmd, state) → { after, out } d'un essai libre
// Dépend de icons.js (icon), client.js (escapeHtmlCommon) et sound.js (soundManager).
// ==========================================================================

const Scene3d = (() => {
  const U = 34, C = Math.cos(Math.PI / 6);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const iso = (x, y, z = 0) => [(x - y) * C * U, (x + y) * 0.5 * U - z * U];
  // Éclaircit (f > 1) ou assombrit (f < 1) une couleur « #rrggbb »
  const tint = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(clamp(f > 1 ? v + (255 - v) * (f - 1) : v * f, 0, 255)).toString(16).padStart(2, '0')).join('');
  };
  const TONES = { ok: '#5ad1c0', bad: '#ea6b6f', warm: '#e3b765' };

  // Point à la fraction t d'un chemin
  function along(path, t) {
    const lens = [];
    let sum = 0;
    for (let i = 1; i < path.length; i++) {
      const d = Math.hypot(...path[i].map((v, k) => v - path[i - 1][k]));
      lens.push(d);
      sum += d;
    }
    let r = t * sum;
    for (let i = 0; i < lens.length; i++) {
      if (r <= lens[i] || i === lens.length - 1) {
        const k = lens[i] ? clamp(r / lens[i]) : 1;
        return path[i].map((v, j) => mix(v, path[i + 1][j], k));
      }
      r -= lens[i];
    }
    return path[0];
  }

  // --- Le film : des chapitres, et des valeurs qui évoluent dans le temps ---
  class Film {
    constructor() {
      this.chapters = [];
      this.tracks = new Map();
      this.pulses = [];
      this.cues = [];
      this.prints = [];
      this.total = 0;
    }

    // d : durée en secondes ; focus : [id d'objet ou point, largeur visible]
    chapter(d, title, text, focus) {
      const film = this, s = this.total;
      const c = {
        d, s, title, text, focus,
        // La valeur key passe de from à to entre les fractions a et b du chapitre
        set(key, from, to, a = 0, b = 1) {
          if (!film.tracks.has(key)) film.tracks.set(key, []);
          film.tracks.get(key).push({ t0: s + a * d, t1: s + b * d, from, to });
          return c;
        },
        // Un objet s'éclaire un instant
        glow(id, a = 0, b = 1) {
          const m = Math.min(0.2, (b - a) / 3);
          return c.set('hl:' + id, 0, 1, a, a + m).set('hl:' + id, 1, 0, b - m, b);
        },
        // Une demande circule sur un chemin
        send(path, label, a = 0, b = 1, tone = 'ok') {
          film.pulses.push({ t0: s + a * d, t1: s + b * d, path, label, tone });
          c.cue('send', a);
          return c.cue(tone === 'bad' ? 'deny' : 'arrive', b);
        },
        cue(name, at = 0, n = 0) { film.cues.push({ t: s + at * d, name, n }); return c; },
        // n lignes de la sortie apparaissent dans le terminal
        print(n, a = 0, b = 1) { film.prints.push({ t0: s + a * d, t1: s + b * d, n }); return c; }
      };
      this.chapters.push(c);
      this.total = s + d;
      return c;
    }

    at(T) { return this.chapters.findLast(c => T >= c.s) || this.chapters[0]; }

    val(key, T, fallback = 0) {
      const list = this.tracks.get(key);
      if (!list) return fallback;
      const cur = list.findLast(k => k.t0 <= T);
      if (!cur) return list[0].from;
      return T >= cur.t1 ? cur.to : mix(cur.from, cur.to, ease((T - cur.t0) / (cur.t1 - cur.t0)));
    }

    lines(T, total) {
      if (T >= this.total) return total;
      if (!this.prints.length) return T >= this.chapters[this.chapters.length - 1].s ? total : 0;
      return Math.min(total, this.prints.reduce((n, p) => n + (T < p.t0 ? 0 : Math.ceil(p.n * clamp((T - p.t0) / Math.max(0.01, p.t1 - p.t0)))), 0));
    }
  }

  // --- Le crayon : des formes en relief, triées par profondeur ---
  function pencil(sel, glow) {
    const items = [], msgs = [], tags = [];
    const pts = a => a.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const poly = (a, fill, o = 1, extra = '') => `<polygon points="${pts(a)}" fill="${fill}" fill-opacity="${o}" ${extra}/>`;
    const g = {
      items, msgs, tags, poly, pts,
      lit: id => id && (sel === id ? 1 : glow(id)),
      raw(depth, svg) { items.push([depth, items.length, svg]); },
      attr: id => id ? `data-id="${id}" class="fs-hit"` : '',

      box(depth, x, y, z, w, l, h, color, { o = 1, id, line = 1.35, cls = '' } = {}) {
        if (o <= 0.01) return;
        const lit = g.lit(id);
        const edge = `stroke="${lit > 0.05 ? TONES.ok : tint(color, line)}" stroke-opacity="${lit > 0.05 ? Math.max(0.4, lit).toFixed(2) : 1}" stroke-width="${(0.7 + 1.5 * (lit || 0)).toFixed(2)}" stroke-linejoin="round"`;
        g.raw(depth, `<g opacity="${o.toFixed(3)}" ${id ? `data-id="${id}"` : ''} class="${id ? 'fs-hit ' : ''}${cls}">`
          + poly([iso(x, y + l, z), iso(x + w, y + l, z), iso(x + w, y + l, z + h), iso(x, y + l, z + h)], tint(color, 0.72), 1, edge)
          + poly([iso(x + w, y, z), iso(x + w, y + l, z), iso(x + w, y + l, z + h), iso(x + w, y, z + h)], tint(color, 0.52), 1, edge)
          + poly([iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + l, z + h), iso(x, y + l, z + h)], color, 1, edge) + '</g>');
      },

      line(depth, path, color, w = 1.5, o = 1, dash = '') {
        if (o <= 0.01) return;
        g.raw(depth, `<polyline points="${pts(path.map(q => iso(...q)))}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round" stroke-linejoin="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`);
      },

      // Un câble qui se déroule (t : longueur visible)
      cable(depth, path, color, w, t, o = 1) {
        if (t <= 0.01) return;
        const q = [path[0]];
        for (let i = 1; i <= 24; i++) q.push(along(path, t * i / 24));
        g.line(depth, q, tint(color, 0.35), w + 4, o);
        g.line(depth + 0.001, q, color, w, o);
        g.line(depth + 0.002, q.map(p => [p[0], p[1], p[2] + 0.06]), tint(color, 1.6), Math.max(1, w / 4), 0.7 * o);
      },

      // Une vitre verticale ou horizontale
      glass(depth, corners, color, id, o = 1) {
        if (o <= 0.01) return;
        const lit = g.lit(id);
        g.raw(depth, `<g opacity="${o.toFixed(3)}" ${g.attr(id)}>${poly(corners.map(q => iso(...q)), color, 0.14 + 0.14 * (lit || 0), `stroke="${lit > 0.05 ? '#ffffff' : color}" stroke-width="${(1.2 + 1.2 * (lit || 0)).toFixed(2)}" stroke-linejoin="round"`)}</g>`);
      },

      // Texte posé à plat sur le sol, le long de l'axe x (ou y)
      floor(depth, x, y, z, text, size, color, o = 1, axis = 'x') {
        const p = iso(x, y, z), m = axis === 'x' ? [C, 0.5, -C, 0.5] : [C, -0.5, C, 0.5];
        g.raw(depth, `<text transform="matrix(${m.join()},${p[0].toFixed(1)},${p[1].toFixed(1)})" font-size="${size}" fill="${color}" fill-opacity="${o.toFixed(2)}" class="fs-floor">${escapeHtmlCommon(text)}</text>`);
      },

      // Le point qui voyage, avec sa traînée et ce qu'il transporte
      pulse(p, T) {
        const t = (T - p.t0) / (p.t1 - p.t0);
        if (t <= 0 || t >= 1) return;
        const e = ease(t), color = TONES[p.tone] || p.tone;
        for (let i = 14; i >= 0; i--) {
          const s = iso(...along(p.path, clamp(e - i * 0.012)));
          g.raw(900, `<circle cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="${i ? 4.5 - i * 0.25 : 6}" fill="${color}" fill-opacity="${i ? 0.35 - i * 0.022 : 1}"/>`);
        }
        if (p.label) msgs.push([along(p.path, e), p.label, p.tone]);
      },

      // Étiquette d'un objet. rank : plus il est petit, plus elle est prioritaire (99 : visible seulement au clavier ou si l'objet est choisi)
      tag(id, pos, name, small = '', rank = 5) { tags.push({ id, pos, name, small, rank }); }
    };
    return g;
  }

  // --- Formes communes aux décors ---
  const FONT = 10.5;
  function slab(g, depth, x, y, w, d, name, fill, id, o = 1) {
    g.box(depth, x, y, -0.5, w, d, 0.5, fill, { line: 1.5, id, o });
    for (let i = 1; i < w; i += 2) g.line(depth + 0.1, [[x + i, y, 0.01], [x + i, y + d, 0.01]], '#eef0f5', 0.6, 0.045 * o);
    for (let i = 1; i < d; i += 2) g.line(depth + 0.1, [[x, y + i, 0.01], [x + w, y + i, 0.01]], '#eef0f5', 0.6, 0.045 * o);
    g.floor(depth + 0.2, x + 0.2, y + d - 0.14, 0.02, name, 11.5, '#8c94a8', 0.9 * o);
  }
  // Texte sur un mur face à nous. hot : [début, fin] d'un morceau éclairé
  function wall(g, depth, x, y, z, text, col, o = 1, hot = null, size = FONT, bold = false) {
    if (o <= 0.02 || !text) return;
    const p = iso(x, y, z), e = escapeHtmlCommon;
    const inner = hot ? `${e(text.slice(0, hot[0]))}<tspan fill="#f3d08a">${e(text.slice(hot[0], hot[1]))}</tspan>${e(text.slice(hot[1]))}` : e(text);
    g.raw(depth, `<text xml:space="preserve" transform="matrix(0.866,0.5,0,1,${p[0].toFixed(1)},${p[1].toFixed(1)})" font-size="${size}"${bold ? ' font-weight="500"' : ''} fill="${col}" fill-opacity="${o.toFixed(2)}" class="fs-floor">${inner}</text>`);
  }
  const quad = (x, y, z, w, h) => [iso(x, y, z), iso(x + w, y, z), iso(x + w, y, z + h), iso(x, y, z + h)];

  // Le terminal de l'apprenant, posé en (x, y)
  function laptop(g, x, y, v) {
    const lit = g.lit('cli'), near = (a, b) => a + b;
    g.box(near(x, y) - 1, x, y, 0, 2.2, 3, 0.16, '#3a4152', { id: 'cli' });
    const n = v('typed', 1);
    const lines = [0, 1, 2].map(i => {
      const a = iso(x - 0.4, y + 2.6, 1.75 - i * 0.35), b = iso(x - 0.4, y + 2.6 - [1.9, 1.1, 1.5][i] * (i ? 1 : n), 1.75 - i * 0.35);
      return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${i ? '#4a5266' : '#5ad1c0'}" stroke-width="2.4" stroke-linecap="round"/>`;
    }).join('');
    g.raw(near(x, y) - 2, `<g data-id="cli" class="fs-hit">${g.poly([iso(x, y, 0.16), iso(x, y + 3, 0.16), iso(x - 0.5, y + 3, 2.1), iso(x - 0.5, y, 2.1)], '#0e1118', 1, `stroke="${lit > 0.05 ? '#5ad1c0' : '#5b6478'}" stroke-width="1.4"`)}${lines}</g>`);
    g.tag('cli', [x + 0.4, y + 1.4, 2.7], 'Ton terminal', '', 6);
  }

  // --- Le lecteur ---
  const SPEED_KEY = 'devarena_courses_speed';
  const SPEEDS = [1, 1.5, 2, 0.5];
  const readSpeed = () => {
    try { const v = Number(localStorage.getItem(SPEED_KEY)); return SPEEDS.includes(v) ? v : 1; } catch (e) { return 1; }
  };

  function createPlayer(root, decor, { term, onNext } = {}) {
    const esc = escapeHtmlCommon;
    root.innerHTML = `
      <div class="fs">
        <div class="fs-cmd" hidden></div>
        <div class="fs-say" aria-live="polite"><b></b><span></span></div>
        <div class="fs-stage">
          <svg aria-hidden="true"></svg>
          <div class="fs-tags"></div>
          <div class="fs-msgs" aria-hidden="true"></div>
          <div class="fs-card" hidden></div>
        </div>
        <div class="fs-time">
          <button type="button" class="fs-play"></button>
          <div class="fs-track"><div class="fs-segs"></div><div class="fs-knob"></div><input type="range" min="0" max="1000" value="0" aria-label="Avancer ou reculer dans l'animation"></div>
          <button type="button" class="fs-speed" aria-label="Vitesse"></button>
        </div>
        <div class="fs-tries"></div>
      </div>`;
    const el = n => root.querySelector('.fs-' + n);
    const svg = root.querySelector('svg'), stage = el('stage'), seek = root.querySelector('input'), tagBox = el('tags');
    let film = null, ctx = null, lesson = null, T = 0, playing = false, speed = readSpeed(), sel = null;
    let raf = 0, last = 0, alive = true, inView = true, shownLines = -1, shownChapter = null;
    const cam = { x: 0, y: 0, span: 0 };

    const sound = (name, n) => { if (window.soundManager) window.soundManager.playScene(name, n); };
    const wake = () => { if (!raf && alive) { last = performance.now(); raf = requestAnimationFrame(tick); } };

    // Où regarder : un objet pendant le film, l'ensemble avant et après
    function aim(rect) {
      const c = film.at(T), narrow = rect.width < 520, end = T >= film.total && !playing;
      const f0 = end && !narrow && !film.close ? null : (end && film.home) || c.focus, f = f0 && f0[2] && !narrow ? null : f0; // [où, largeur, vrai] : l'ensemble sur grand écran
      if (!f) {
        const v = decor.view(film), w = v.max[0] - v.min[0], h = v.max[1] - v.min[1];
        return { x: (v.min[0] + v.max[0]) / 2, y: (v.min[1] + v.max[1]) / 2, span: Math.max(w, h * rect.width / rect.height) };
      }
      const p = iso(...(typeof f[0] === 'string' ? decor.spot(f[0]) : f[0]));
      return { x: p[0], y: p[1], span: Math.max(f[1] * (narrow ? 0.72 : 1), f[1] * 0.62 * rect.width / rect.height) };
    }

    function paint(dt) {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height || !film) return true;
      const to = aim(rect), q = dt === null || !cam.span ? 1 : 1 - Math.pow(0.03, dt);
      cam.x += (to.x - cam.x) * q; cam.y += (to.y - cam.y) * q; cam.span += (to.span - cam.span) * q;
      const settled = Math.abs(to.x - cam.x) < 0.4 && Math.abs(to.y - cam.y) < 0.4 && Math.abs(to.span - cam.span) < 0.6;
      const g = pencil(sel, id => film.val('hl:' + id, T));
      decor.draw(g, film, T, sel);
      film.pulses.forEach(p => g.pulse(p, T));
      const z = rect.width / cam.span, vh = rect.height / z;
      svg.setAttribute('viewBox', `${(cam.x - cam.span / 2).toFixed(1)} ${(cam.y - vh / 2).toFixed(1)} ${cam.span.toFixed(1)} ${vh.toFixed(1)}`);
      svg.innerHTML = g.items.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(i => i[2]).join('');
      const screen = p => { const a = iso(...p); return [(a[0] - cam.x) * z + rect.width / 2, (a[1] - cam.y) * z + rect.height / 2]; };
      placeTags(g.tags, screen, rect);
      el('msgs').innerHTML = g.msgs.map(([p, label, tone]) => {
        const a = screen(p), half = Math.min(rect.width / 2 - 4, label.length * 3.9 + 12);
        return `<div class="fs-msg is-${tone}" style="left:${clamp(a[0], half, rect.width - half).toFixed(1)}px;top:${clamp(a[1], 34, rect.height).toFixed(1)}px">${esc(label)}</div>`;
      }).join('');
      return settled;
    }

    // Les étiquettes sont de vrais boutons. Quand elles se gênent, la moins importante s'efface
    // (elle reste atteignable au clavier).
    function placeTags(tags, screen, rect) {
      const seen = new Set(), placed = [];
      tags.sort((a, b) => (a.id === sel ? -1 : a.rank) - (b.id === sel ? -1 : b.rank)).forEach(t => {
        seen.add(t.id);
        let b = tagBox.querySelector(`[data-id="${CSS.escape(t.id)}"]`);
        if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'fs-tag'; b.dataset.id = t.id; tagBox.appendChild(b); }
        const html = esc(t.name) + (t.small ? `<small>${esc(t.small)}</small>` : '');
        if (b._html !== html) { b.innerHTML = html; b._html = html; b._w = b.offsetWidth; b._h = b.offsetHeight; }
        const [x0, y0] = screen(t.pos), out = x0 + b._w / 2 < 12 || x0 - b._w / 2 > rect.width - 12 || y0 < 4 || y0 > rect.height - 4;
        const x = clamp(x0, b._w / 2 + 4, Math.max(b._w / 2 + 4, rect.width - b._w / 2 - 4));
        // Place prise : on essaie juste au-dessus, puis juste en dessous
        let y = y0, box, hit = true;
        for (const step of [0, -1, 1]) {
          y = y0 + step * (b._h * 0.8 + 3);
          box = [x - b._w / 2 - 2, y - b._h / 2 - 1, x + b._w / 2 + 2, y + b._h / 2 + 1];
          hit = placed.some(p => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1]);
          if (!hit) break;
        }
        const quiet = t.rank === 99 && sel !== t.id;
        if (!hit && !out && !quiet) placed.push(box);
        b.classList.toggle('is-hidden', hit || out || quiet);
        b.classList.toggle('is-on', sel === t.id);
        b.style.left = x.toFixed(1) + 'px';
        b.style.top = y.toFixed(1) + 'px';
      });
      [...tagBox.children].forEach(b => { if (!seen.has(b.dataset.id)) b.remove(); });
    }

    // L'invite devant la commande : `$ `, ou celle du décor (`R1#`, sans espace, comme sur un vrai équipement)
    const ps1 = () => { const p = decor.prompt ? decor.prompt(ctx) : '$'; return p ? `<span class="viz-prompt">${esc(p)}</span>${p === '$' ? ' ' : ''}` : ''; };
    function chrome() {
      const c = film.at(T), end = T >= film.total;
      const head = end && !playing && film.done ? film.done : [c.title, c.text];
      if (shownChapter !== head[0] + head[1]) {
        shownChapter = head[0] + head[1];
        root.querySelector('.fs-say b').innerHTML = formatInlineCode(head[0]);
        root.querySelector('.fs-say span').innerHTML = formatInlineCode(head[1]);
      }
      const label = playing ? 'Pause' : end ? 'Revoir' : 'Lecture';
      if (el('play').dataset.l !== label) { el('play').dataset.l = label; el('play').innerHTML = icon(playing ? 'pause' : end ? 'rotate-ccw' : 'play', 15) + ' ' + label; }
      el('knob').style.left = (film.total ? T / film.total * 100 : 0) + '%';
      if (document.activeElement !== seek || playing) seek.value = film.total ? T / film.total * 1000 : 0;
      seek.setAttribute('aria-valuetext', c.title.replace(/`/g, ''));
      [...el('segs').children].forEach((s, i) => { const k = film.chapters[i]; s.firstChild.style.transform = `scaleX(${clamp((T - k.s) / k.d).toFixed(3)})`; });
      el('tries').classList.toggle('is-ready', end);
      if (term) {
        const n = film.lines(T, ctx.out.length);
        if (n !== shownLines) {
          if (playing && n > shownLines && shownLines >= 0) sound('line');
          shownLines = n;
          term.style.display = ctx.cmd ? '' : 'none';
          term.innerHTML = ctx.cmd ? ps1() + esc(ctx.shown || ctx.cmd) + (n ? '\n' + ctx.out.slice(0, n).map(esc).join('\n') : '') : '';
          term.scrollTop = playing ? term.scrollHeight : 0; // sortie longue : on suit la dernière ligne pendant le film
        }
      }
    }

    function tick(now) {
      raf = 0;
      if (!alive || !film) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (playing && inView) {
        const from = T;
        T = Math.min(film.total, T + dt * speed);
        film.cues.forEach(c => { if (c.t > from && c.t <= T || c.t === 0 && from === 0 && T > 0) sound(c.name, c.n); });
        if (T >= film.total) { playing = false; }
      }
      const settled = paint(dt);
      chrome();
      if (playing && inView || !settled) raf = requestAnimationFrame(tick);
    }

    // --- Fiche d'un objet ---
    function select(id) {
      sel = id;
      const card = el('card'), info = id && decor.info(id, film, T >= film.total);
      card.hidden = !info;
      if (info) {
        card.innerHTML = `<button type="button" class="fs-x" aria-label="Fermer">${icon('x', 16)}</button><h3>${esc(info.title)}</h3><p>${formatInlineCode(info.text)}</p>`
          + (info.code ? `<pre>${esc(info.code)}</pre>` : '')
          + (info.tries && info.tries.length ? `<div class="fs-card-acts">${info.tries.map((t, i) => `<button type="button" data-try="${i}">${esc(t.label)}</button>`).join('')}</div>` : '');
        card.querySelector('.fs-x').addEventListener('click', () => select(null));
        card.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', () => attempt(info.tries[b.dataset.try])));
        sound('pick');
      }
      wake();
    }
    let down = null;
    stage.addEventListener('pointerdown', e => { down = e.target.closest('.fs-card') ? null : [e.clientX, e.clientY]; });
    stage.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
      down = null;
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      if (hit && hit.closest('.fs-tag')) return; // géré par le clic du bouton
      const g = hit && hit.closest('[data-id]');
      select(g ? g.dataset.id : null);
    });
    tagBox.addEventListener('click', e => { const b = e.target.closest('.fs-tag'); if (b) select(sel === b.dataset.id ? null : b.dataset.id); });
    stage.addEventListener('keydown', e => { if (e.key === 'Escape' && sel) { select(null); e.stopPropagation(); } });

    // --- La commande : chaque morceau s'explique au toucher ---
    function paintCommand() {
      const found = ctx.cmd ? decor.words(ctx.cmd, ctx) : [], words = !found.length && ctx.free ? [{ text: ctx.cmd }] : found, box = el('cmd');
      box.hidden = !words.length;
      box.innerHTML = ps1() + words.map((w, i) => w.help
        ? `<button type="button" data-w="${i}" aria-expanded="false">${esc(w.text)}</button>` : `<span>${esc(w.text)}</span>`).join('')
        + (ctx.free ? `<button type="button" class="fs-back">${icon('undo', 14)} Revenir à la leçon</button>` : '');
      box.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => {
        const w = words[b.dataset.w], open = b.getAttribute('aria-expanded') === 'true';
        box.querySelectorAll('[data-w]').forEach(o => o.setAttribute('aria-expanded', 'false'));
        const old = box.querySelector('.fs-help');
        if (old) old.remove();
        if (open) return;
        b.setAttribute('aria-expanded', 'true');
        const h = document.createElement('p');
        h.className = 'fs-help';
        h.innerHTML = formatInlineCode(w.help);
        if (w.drop) {
          const t = document.createElement('button');
          t.type = 'button';
          t.className = 'fs-try';
          t.textContent = `Rejouer sans ${w.short || w.text}`;
          t.addEventListener('click', () => attempt(w.drop));
          h.append(' ', t);
        }
        box.appendChild(h);
        sound('pick');
      }));
      const back = box.querySelector('.fs-back');
      if (back) back.addEventListener('click', () => { sound('pick'); show(lesson, 'end'); });
    }

    function paintTries() {
      const list = decor.tries(film.after, ctx), box = el('tries');
      box.innerHTML = (list.length ? '<span>À toi de jouer</span>' : '') + list.map((t, i) => `<button type="button" class="fs-try" data-try="${i}">${esc(t.label)}</button>`).join('')
        + (onNext ? `<button type="button" class="fs-try fs-next" aria-label="Étape suivante">Suivant ${icon('arrow-right', 14)}</button>` : '');
      box.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', () => attempt(list[b.dataset.try])));
      const next = box.querySelector('.fs-next');
      if (next) next.addEventListener('click', onNext);
    }

    // Essai libre : la commande est jouée sur une copie de l'état, la leçon ne bouge pas
    function attempt(t) {
      const before = t.before || film.after;
      const r = t.after ? { after: t.after, out: t.out || [] } : decor.simulate(t.cmd, before, ctx);
      show({ i: ctx.i, cmd: t.cmd, out: r.out, before, after: r.after, free: true, note: t.note }, 'play');
    }

    // mode : 'play' (joue), 'end' (montre la fin), 'start' (montre le début)
    function show(next, mode) {
      ctx = { out: [], ...next };
      if (!ctx.free) lesson = ctx;
      film = decor.film(ctx);
      film.after = ctx.after;
      sel = null;
      el('card').hidden = true;
      shownLines = -1;
      shownChapter = null;
      T = mode === 'end' ? film.total : 0;
      playing = mode === 'play';
      root.firstElementChild.classList.toggle('is-still', !!ctx.idle);
      el('segs').innerHTML = film.chapters.map(c => `<i style="flex:${c.d}"><u></u></i>`).join('');
      paintCommand();
      paintTries();
      if (term && !ctx.cmd) { term.style.display = 'none'; term.textContent = ''; }
      wake();
    }

    const toggle = () => {
      if (T >= film.total) { T = 0; playing = true; select(null); } else playing = !playing;
      wake();
    };
    el('play').addEventListener('click', toggle);
    const paintSpeed = () => { el('speed').textContent = '×' + String(speed).replace('.', ','); };
    el('speed').addEventListener('click', () => {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
      try { localStorage.setItem(SPEED_KEY, speed); } catch (e) { /* stockage refusé */ }
      paintSpeed();
    });
    seek.addEventListener('input', () => { playing = false; T = seek.value / 1000 * film.total; wake(); });
    paintSpeed();
    const resize = new ResizeObserver(() => { if (film) wake(); });
    resize.observe(stage);
    // Sur téléphone, la scène est sous le texte : le film attend qu'elle soit à l'écran
    const watch = new IntersectionObserver(list => { inView = list[list.length - 1].isIntersecting; if (inView && film) wake(); }, { threshold: 0.35 });
    watch.observe(stage);

    return {
      show,
      stop() { alive = false; cancelAnimationFrame(raf); resize.disconnect(); watch.disconnect(); },
      // pour les tests et le débogage
      get film() { return film; }, get time() { return T; },
      goTo(t) { playing = false; T = clamp(t, 0, film.total); wake(); }
    };
  }

  return { Film, pencil, createPlayer, iso, along, clamp, mix, ease, tint, TONES, slab, wall, quad, laptop };
})();
