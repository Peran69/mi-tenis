const $ = (s) => document.querySelector(s);
const cfg = window.CONFIG || {};
const cloud = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + Math.random().toString(16).slice(2));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SURFACES = ['Tierra batida', 'Pista dura', 'Hierba', 'Moqueta', 'Cemento / otra'];
const TYPES = ['Amistoso', 'Entrenamiento', 'Liga', 'Torneo'];

/* ---------- Almacenamiento: Supabase o localStorage ---------- */
let sb = null;
const store = cloud
  ? {
      async list(t) {
        const { data, error } = await sb.from(t).select('*');
        if (error) throw error;
        return data;
      },
      async save(t, o) {
        const { error } = await sb.from(t).upsert(o);
        if (error) throw error;
      },
      async del(t, id) {
        const { error } = await sb.from(t).delete().eq('id', id);
        if (error) throw error;
      },
    }
  : {
      read: (t) => JSON.parse(localStorage.getItem('tenis_' + t) || '[]'),
      async list(t) { return this.read(t); },
      async save(t, o) {
        const l = this.read(t), i = l.findIndex((x) => x.id === o.id);
        i >= 0 ? (l[i] = o) : l.push(o);
        localStorage.setItem('tenis_' + t, JSON.stringify(l));
      },
      async del(t, id) {
        localStorage.setItem('tenis_' + t, JSON.stringify(this.read(t).filter((x) => x.id !== id)));
      },
    };

let players = [], matches = [], tab = 'home';

async function load() {
  [players, matches] = await Promise.all([store.list('players'), store.list('matches')]);
  render();
}

/* ---------- Utilidades ---------- */
const pname = (id) => players.find((p) => p.id === id)?.name || '—';
const fmtDate = (d) => new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const played = () => matches.filter((m) => m.status === 'played').sort((a, b) => b.date.localeCompare(a.date));
const upcoming = () => matches.filter((m) => m.status === 'scheduled').sort((a, b) => a.date.localeCompare(b.date));

function parseSets(txt) {
  const sets = [...(txt || '').matchAll(/(\d+)\s*[-/:]\s*(\d+)/g)].map((m) => [+m[1], +m[2]]);
  let me = 0, op = 0;
  sets.forEach(([a, b]) => (a > b ? me++ : b > a && op++));
  return { sets, result: me === op ? null : me > op ? 'W' : 'L' };
}

function stats(list) {
  const w = list.filter((m) => m.result === 'W').length, l = list.filter((m) => m.result === 'L').length;
  return { w, l, n: w + l, pct: w + l ? Math.round((100 * w) / (w + l)) : 0 };
}

function streak() {
  const l = played().filter((m) => m.result);
  if (!l.length) return '—';
  let n = 0;
  while (n < l.length && l[n].result === l[0].result) n++;
  return (l[0].result === 'W' ? 'V' : 'D') + n;
}

const badge = (r) => (r ? `<span class="badge ${r}">${r === 'W' ? 'Victoria' : 'Derrota'}</span>` : '');

/* ---------- Vistas ---------- */
function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('#view').innerHTML = { home: viewHome, matches: viewMatches, players: viewPlayers }[tab]();
}

function matchCard(m) {
  const sch = m.status === 'scheduled';
  return `<div class="card tap" data-match="${m.id}">
    <div class="row"><h3>vs ${esc(pname(m.player_id))}</h3>${sch ? '<span class="badge S">Programado</span>' : badge(m.result)}</div>
    <div class="mut">${fmtDate(m.date)}${m.time ? ' · ' + esc(m.time) : ''}${m.place ? ' · ' + esc(m.place) : ''}</div>
    <div class="mut">${[m.surface, m.type].filter(Boolean).map(esc).join(' · ')}${m.sets ? ' · <b>' + esc(m.sets) + '</b>' : ''}</div>
  </div>`;
}

function bars(rows) {
  return rows.map(([label, s]) => `<div class="row"><span>${esc(label)}</span><span class="mut">${s.w}V-${s.l}D · ${s.pct}%</span></div><div class="bar"><i style="width:${s.pct}%"></i></div>`).join('') || '<p class="mut">Sin datos todavía.</p>';
}

function viewHome() {
  const p = played(), s = stats(p), up = upcoming().filter((m) => m.date >= new Date().toISOString().slice(0, 10));
  const form = p.filter((m) => m.result).slice(0, 5).map((m) => `<span class="badge ${m.result}">${m.result === 'W' ? 'V' : 'D'}</span>`).join(' ') || '—';
  const bySurf = SURFACES.map((x) => [x, stats(p.filter((m) => m.surface === x))]).filter(([, st]) => st.n);
  const byRival = players.map((r) => [r.name, stats(p.filter((m) => m.player_id === r.id))]).filter(([, st]) => st.n).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
  return `<div class="grid">
      <div class="stat"><b>${s.n}</b>Partidos</div><div class="stat"><b>${s.pct}%</b>Victorias</div>
      <div class="stat"><b>${s.w}-${s.l}</b>V-D</div><div class="stat"><b>${streak()}</b>Racha</div></div>
    <div class="card"><div class="mut">Últimos 5</div>${form}</div>
    <h2>Próximos partidos</h2>${up.map(matchCard).join('') || '<p class="mut">Nada programado.</p>'}
    <h2>Por superficie</h2>${bars(bySurf)}
    <h2>Por rival</h2>${bars(byRival)}`;
}

function viewMatches() {
  const all = [...upcoming(), ...played()];
  return all.map(matchCard).join('') || '<div class="empty">Aún no hay partidos.<br>Pulsa + para añadir el primero.</div>';
}

function viewPlayers() {
  if (!players.length) return '<div class="empty">Aún no hay rivales.<br>Pulsa + para añadir uno.</div>';
  return [...players].sort((a, b) => a.name.localeCompare(b.name)).map((r) => {
    const s = stats(played().filter((m) => m.player_id === r.id));
    const desc = [r.hand === 'I' ? 'Zurdo' : r.hand === 'D' ? 'Diestro' : '', r.backhand === '1' ? 'Revés 1 mano' : r.backhand === '2' ? 'Revés 2 manos' : '', r.style].filter(Boolean).map(esc).join(' · ');
    return `<div class="card tap" data-player="${r.id}"><div class="row"><h3>${esc(r.name)}</h3><span class="badge">${s.w}V-${s.l}D</span></div><div class="mut">${desc || 'Sin ficha'}</div></div>`;
  }).join('');
}

/* ---------- Formularios ---------- */
const dlg = $('#dlg'), form = $('#form');
const opts = (list, sel) => ['', ...list].map((x) => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
const closeBtn = '<button type="button" class="secondary" onclick="dlg.close()">Cancelar</button>';

function playerForm(id) {
  const r = players.find((p) => p.id === id) || {};
  const matchesOf = id ? played().filter((m) => m.player_id === id) : [];
  const s = stats(matchesOf);
  form.innerHTML = `<h2>${id ? esc(r.name) : 'Nuevo rival'}</h2>
    ${id ? `<p class="mut">Balance: ${s.w}V-${s.l}D (${s.pct}%) · ${matchesOf.length} partidos jugados</p>` : ''}
    <label>Nombre</label><input name="name" required value="${esc(r.name)}">
    <div class="two"><div><label>Mano</label><select name="hand"><option value="">?</option><option value="D" ${r.hand === 'D' ? 'selected' : ''}>Diestro</option><option value="I" ${r.hand === 'I' ? 'selected' : ''}>Zurdo</option></select></div>
    <div><label>Revés</label><select name="backhand"><option value="">?</option><option value="1" ${r.backhand === '1' ? 'selected' : ''}>1 mano</option><option value="2" ${r.backhand === '2' ? 'selected' : ''}>2 manos</option></select></div></div>
    <label>Estilo de juego</label><input name="style" placeholder="Fondo, sube a la red, liftado..." value="${esc(r.style)}">
    <label>Puntos fuertes</label><textarea name="strengths" rows="2">${esc(r.strengths)}</textarea>
    <label>Puntos débiles</label><textarea name="weaknesses" rows="2">${esc(r.weaknesses)}</textarea>
    <label>Contacto</label><input name="contact" value="${esc(r.contact)}">
    <label>Notas</label><textarea name="notes" rows="2">${esc(r.notes)}</textarea>
    <div class="actions">${id ? '<button type="button" class="danger" id="del">Borrar</button>' : ''}${closeBtn}<button type="submit">Guardar</button></div>`;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    await run(() => store.save('players', { ...f, id: id || uid(), name: f.name.trim() }));
  };
  if (id) $('#del').onclick = () => confirm('¿Borrar rival? Sus partidos se conservan sin rival.') && run(() => store.del('players', id));
  dlg.showModal();
}

function matchForm(id) {
  const m = id ? matches.find((x) => x.id === id) : { status: 'played', date: new Date().toISOString().slice(0, 10) };
  form.innerHTML = `<h2>${id ? 'Editar partido' : 'Nuevo partido'}</h2>
    <div class="two"><div><label>Estado</label><select name="status"><option value="played" ${m.status === 'played' ? 'selected' : ''}>Jugado</option><option value="scheduled" ${m.status === 'scheduled' ? 'selected' : ''}>Programado</option></select></div>
    <div><label>Fecha</label><input type="date" name="date" required value="${esc(m.date)}"></div></div>
    <label>Rival (escribe uno nuevo o elige)</label><input name="rival" list="rivals" required value="${esc(m.player_id ? pname(m.player_id) : '')}">
    <datalist id="rivals">${players.map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist>
    <div class="two"><div><label>Hora</label><input type="time" name="time" value="${esc(m.time)}"></div><div><label>Lugar / club</label><input name="place" value="${esc(m.place)}"></div></div>
    <div class="two"><div><label>Superficie</label><select name="surface">${opts(SURFACES, m.surface)}</select></div><div><label>Tipo</label><select name="type">${opts(TYPES, m.type)}</select></div></div>
    <label>Resultado por sets (tus juegos primero)</label><input name="sets" placeholder="6-4 3-6 7-5" value="${esc(m.sets)}">
    <label>Notas / sensaciones</label><textarea name="notes" rows="3">${esc(m.notes)}</textarea>
    <div class="actions">${id ? '<button type="button" class="danger" id="del">Borrar</button>' : ''}${closeBtn}<button type="submit">Guardar</button></div>`;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { rival, ...f } = Object.fromEntries(new FormData(form));
    await run(async () => {
      const name = rival.trim();
      let p = players.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (!p) { p = { id: uid(), name }; await store.save('players', p); }
      const { result } = parseSets(f.sets);
      await store.save('matches', { ...f, id: id || uid(), player_id: p.id, result: f.status === 'played' ? result : null });
    });
  };
  if (id) $('#del').onclick = () => confirm('¿Borrar partido?') && run(() => store.del('matches', id));
  dlg.showModal();
}

async function run(fn) {
  try { await fn(); dlg.close(); await load(); } catch (e) { alert('Error: ' + (e.message || e)); }
}
window.dlg = dlg;

/* ---------- Eventos ---------- */
$('#tabs').onclick = (e) => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; render(); } };
$('#fab').onclick = () => (tab === 'players' ? playerForm() : matchForm());
$('#view').onclick = (e) => {
  const m = e.target.closest('[data-match]'), p = e.target.closest('[data-player]');
  if (m) matchForm(m.dataset.match); else if (p) playerForm(p.dataset.player);
};

/* ---------- Arranque / login ---------- */
async function start() {
  $('#mode').textContent = cloud ? '☁️ nube' : '💾 modo local';
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!cloud) return load();

  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  $('#logout').hidden = false;
  $('#logout').onclick = async () => { await sb.auth.signOut(); location.reload(); };

  const { data } = await sb.auth.getSession();
  if (data.session) return load();

  $('#login').hidden = false;
  const auth = async (kind) => {
    const { error } = await sb.auth[kind]({ email: $('#email').value, password: $('#pass').value });
    if (error) return ($('#loginErr').textContent = error.message);
    const { data } = await sb.auth.getSession();
    if (data.session) { $('#login').hidden = true; load(); }
    else $('#loginErr').textContent = 'Cuenta creada. Revisa tu email para confirmarla y luego entra.';
  };
  $('#loginForm').onsubmit = (e) => { e.preventDefault(); auth('signInWithPassword'); };
  $('#signup').onclick = () => auth('signUp');
}
start();
