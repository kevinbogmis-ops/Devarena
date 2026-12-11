// ==========================================================================
// DEVARENA - SCÈNE DES COURS : ZONES GÉNÉRIQUES
// Pour les modules sans scène dédiée (Linux, Kubernetes, Terraform, Ansible, Réseau, Cisco, AWS, Supabase).
// Le module déclare ses zones : "zones": [{ "id": "fs", "title": "Fichiers", "hint": "…", "wide": true }].
// Chaque étape décrit l'état complet : { "zones": { "fs": ["a.txt", { "k": "b", "t": "b : 3 Ko" }] } }.
// Un élément = texte (clé = texte) ou { k, t } (clé stable, texte qui peut changer).
// Même principe que scene.js : comparaison avec l'état précédent → vert = nouveau, orange = modifié, rouge barré = retiré.
// Dépend de client.js (escapeHtmlCommon) et de scene.js (sceneMotionOff).
// ==========================================================================

function createZonesScene(root, zoneDefs) {
  const esc = escapeHtmlCommon;
  root.innerHTML = `
    <div class="sc-caption" aria-live="polite"></div>
    <div class="sc-grid dk-grid">${zoneDefs.map(z => `
      <div class="sc-zone${z.wide ? ' dk-wide' : ''}" data-zone="${esc(z.id)}"><div class="sc-head"><span>${esc(z.title)}</span>${z.hint ? `<small>${esc(z.hint)}</small>` : ''}</div><div class="sc-body" data-body="${esc(z.id)}"></div></div>`).join('')}
    </div>`;
  const caption = root.querySelector('.sc-caption');
  const els = new Map();
  const timers = [];
  const norm = it => (typeof it === 'string' ? { k: it, t: it } : { k: it.k || it.t, t: it.t });

  function render(state, prev) {
    const animate = !!prev && !sceneMotionOff();
    timers.splice(0).forEach(clearTimeout);
    const now = (state && state.zones) || {}, before = (prev && prev.zones) || (state && state.zones) || {};
    const events = [], touched = new Set();
    zoneDefs.forEach(z => {
      const body = root.querySelector(`[data-body="${z.id}"]`);
      const list = (now[z.id] || []).map(norm), old = (before[z.id] || []).map(norm);
      const want = new Set();
      list.forEach(it => {
        const key = z.id + '|' + it.k, was = old.find(o => o.k === it.k);
        want.add(key);
        let el = els.get(key);
        if (!el) { el = document.createElement('div'); el.dataset.key = key; els.set(key, el); }
        const isNew = prev && !was, changed = prev && was && was.t !== it.t;
        el.textContent = it.t;
        el.className = 'viz-file dk-chip dk-row' + (isNew ? ' mark-new' : changed ? ' mark-changed' : '');
        body.appendChild(el);
        if (isNew) { touched.add(z.id); events.push(`« ${it.t.length > 40 ? it.t.slice(0, 40) + '…' : it.t} » apparaît dans ${z.title.toLowerCase()}.`); }
        else if (changed) { touched.add(z.id); events.push(`Un élément de ${z.title.toLowerCase()} change.`); }
        if (isNew && animate) { el.classList.add('sc-arrive'); timers.push(setTimeout(() => el.classList.remove('sc-arrive'), 900)); }
      });
      [...els.keys()].filter(k => k.startsWith(z.id + '|') && !want.has(k)).forEach(k => {
        const el = els.get(k); els.delete(k); touched.add(z.id);
        events.push(`Un élément de ${z.title.toLowerCase()} disparaît.`);
        if (animate) { el.classList.add('mark-removed'); timers.push(setTimeout(() => el.remove(), 1300)); } else el.remove();
      });
      body.querySelectorAll('.viz-empty').forEach(n => n.remove());
      if (!list.length) body.insertAdjacentHTML('beforeend', '<p class="viz-empty">Vide</p>');
    });
    caption.textContent = prev ? [...new Set(events)].slice(0, 2).join(' ') : '';
    zoneDefs.forEach(z => root.querySelector(`[data-zone="${z.id}"]`).classList.toggle('is-active', touched.has(z.id)));
  }
  return { render };
}
