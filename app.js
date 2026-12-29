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
/* Competición activa ('' = todas). Todo lo que se ve (inicio, partidos, rivales) se filtra por ella. */
const DEFAULT_COMPS = ['Liga Sant Jordi', 'Liga Roda de Bara', 'Amigos'];
let comp = localStorage.getItem('tenis_comp') || '';
const compList = () => [...new Set([...DEFAULT_COMPS, ...matches.map((m) => m.competition).filter(Boolean)])];
const inComp = (m) => !comp || m.competition === comp;
const playedAll = () => matches.filter((m) => m.status === 'played').sort((a, b) => b.date.localeCompare(a.date));
const played = () => playedAll().filter(inComp);
const upcoming = () => matches.filter((m) => m.status === 'scheduled' && inComp(m)).sort((a, b) => a.date.localeCompare(b.date));
// rivales visibles: los que han jugado en la competición activa, más los que aún no tienen ningún partido
const visiblePlayers = () => (!comp ? players : players.filter((r) => {
  const own = matches.filter((m) => m.player_id === r.id);
  return !own.length || own.some(inComp);
}));

function renderComps() {
  if (comp && !compList().includes(comp)) comp = '';
  const chip = (v, t) => `<button type="button" class="chip ${comp === v ? 'on' : ''}" data-comp="${esc(v)}">${esc(t)}</button>`;
  $('#comps').innerHTML = chip('', 'Todas') + compList().map((c) => chip(c, c.replace(/^Liga /, ''))).join('');
}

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

const fmtDur = (min) => { const h = Math.floor(min / 60), r = min % 60; return [h ? h + ' h' : '', r ? r + ' min' : ''].filter(Boolean).join(' '); };
const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const avatar = (r, cls = '') => r && r.photo
  ? `<img class="av ${cls}" src="${esc(r.photo)}" alt="">`
  : `<span class="av ${cls}">${esc(initials(r && r.name))}</span>`;

/* ---------- Gráficos (SVG sin librerías) ---------- */
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function winPctChart(list) { // list: partidos jugados, del más antiguo al más reciente
  const L = list.slice(-30);
  if (L.length < 2) return '<p class="mut">Necesitas al menos 2 partidos con resultado.</p>';
  const W = 320, H = 150, px = 28, py = 14, iw = W - px - 8, ih = H - py - 26;
  const all = list; let w = 0;
  const pcts = all.map((m, i) => { if (m.result === 'W') w++; return Math.round((100 * w) / (i + 1)); }).slice(-30);
  const X = (i) => px + (iw * i) / (L.length - 1), Y = (v) => py + ih - (ih * v) / 100;
  const grid = [0, 50, 100].map((v) => `<line x1="${px}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="${px - 4}" y="${Y(v) + 3}" text-anchor="end" class="ax">${v}%</text>`).join('');
  const line = pcts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
  const dots = L.map((m, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(pcts[i]).toFixed(1)}" r="3.5" class="${m.result === 'W' ? 'dw' : 'dl'}"/>`).join('');
  const d0 = fmtDate(L[0].date), d1 = fmtDate(L[L.length - 1].date);
  return `<svg viewBox="0 0 ${W} ${H}" class="chart">${grid}<path d="${line}" class="ln"/>${dots}
    <text x="${px}" y="${H - 6}" class="ax">${esc(d0)}</text><text x="${W - 8}" y="${H - 6}" text-anchor="end" class="ax">${esc(d1)}</text></svg>
    <div class="mut">% de victorias acumulado · ahora ${pcts[pcts.length - 1]}% · punto verde = victoria, rojo = derrota</div>`;
}

function monthlyChart(list) {
  const now = new Date(), keys = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); keys.push([d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), MONTHS[d.getMonth()]]); }
  const data = keys.map(([k, lab]) => { const s = stats(list.filter((m) => m.date.startsWith(k))); return { lab, w: s.w, l: s.l }; });
  const max = Math.max(1, ...data.map((d) => d.w + d.l));
  const W = 320, H = 140, base = H - 22, bw = 30, step = (W - 20) / 6;
  const bars = data.map((d, i) => {
    const x = 10 + step * i + (step - bw) / 2, hw = ((base - 14) * d.w) / max, hl = ((base - 14) * d.l) / max;
    return `<rect x="${x}" y="${base - hw}" width="${bw}" height="${hw}" class="bw"/>
      <rect x="${x}" y="${base - hw - hl}" width="${bw}" height="${hl}" class="bl"/>
      ${d.w + d.l ? `<text x="${x + bw / 2}" y="${base - hw - hl - 3}" text-anchor="middle" class="ax">${d.w}-${d.l}</text>` : ''}
      <text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="ax">${d.lab}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart"><line x1="10" x2="${W - 10}" y1="${base}" y2="${base}" class="gl"/>${bars}</svg>
    <div class="mut">Partidos por mes (V-D) · verde = victorias, rojo = derrotas</div>`;
}

const badge = (r) => (r ? `<span class="badge ${r}">${r === 'W' ? 'Victoria' : 'Derrota'}</span>` : '');

/* ---------- Vistas ---------- */
function render() {
  renderComps();
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('#view').innerHTML = { home: viewHome, matches: viewMatches, players: viewPlayers }[tab]();
}

function matchCard(m) {
  const sch = m.status === 'scheduled';
  return `<div class="card tap" data-match="${m.id}">
    <div class="row"><h3 class="who">${avatar(players.find((p) => p.id === m.player_id), 'sm')}vs ${esc(pname(m.player_id))}</h3>${sch ? '<span class="badge S">Programado</span>' : badge(m.result)}</div>
    <div class="mut">${fmtDate(m.date)}${m.time ? ' · ' + esc(m.time) : ''}${m.place ? ' · ' + esc(m.place) : ''}</div>
    <div class="mut">${[comp ? '' : m.competition, m.surface, m.type].filter(Boolean).map(esc).join(' · ')}${m.sets ? ' · <b>' + esc(m.sets) + '</b>' : ''}${m.duration ? ' · ⏱ ' + fmtDur(m.duration) : ''}</div>
    ${sch ? `<div class="actions left"><button type="button" class="secondary" data-prep="${m.id}">📋 Preparar partido</button></div>` : ''}
  </div>`;
}

function bars(rows) {
  return rows.map(([label, s]) => `<div class="row"><span>${esc(label)}</span><span class="mut">${s.w}V-${s.l}D · ${s.pct}%</span></div><div class="bar"><i style="width:${s.pct}%"></i></div>`).join('') || '<p class="mut">Sin datos todavía.</p>';
}

function viewHome() {
  const p = played(), s = stats(p), up = upcoming().filter((m) => m.date >= new Date().toISOString().slice(0, 10));
  const form = p.filter((m) => m.result).slice(0, 5).map((m) => `<span class="badge ${m.result}">${m.result === 'W' ? 'V' : 'D'}</span>`).join(' ') || '—';
  const bySurf = SURFACES.map((x) => [x, stats(p.filter((m) => m.surface === x))]).filter(([, st]) => st.n);
  const byRival = visiblePlayers().map((r) => [r.name, stats(p.filter((m) => m.player_id === r.id))]).filter(([, st]) => st.n).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
  const pl = (m) => players.find((x) => x.id === m.player_id) || {};
  const typeRows = [['Diestros', (m) => pl(m).hand === 'D'], ['Zurdos', (m) => pl(m).hand === 'I'], ['Revés a 1 mano', (m) => pl(m).backhand === '1'], ['Revés a 2 manos', (m) => pl(m).backhand === '2']]
    .map(([l, f]) => [l, stats(p.filter(f))]).filter(([, st]) => st.n);
  const withDur = p.filter((m) => m.result && m.duration > 0);
  const durRows = [['Menos de 1 h 30', (m) => m.duration < 90], ['De 1 h 30 a 2 h', (m) => m.duration >= 90 && m.duration <= 120], ['Más de 2 h', (m) => m.duration > 120]]
    .map(([l, f]) => [l, stats(withDur.filter(f))]).filter(([, st]) => st.n);
  const durAvg = withDur.length ? `Duración media: ${fmtDur(Math.round(withDur.reduce((a, m) => a + m.duration, 0) / withDur.length))} (${withDur.length} partido${withDur.length > 1 ? 's' : ''} con duración anotada).` : 'Anota la duración al editar un partido para ver cómo rindes según lo largo que sea.';
  const withSets = p.filter((m) => m.result && parseSets(m.sets).sets.length), setsOf = (m) => parseSets(m.sets).sets;
  const clutchRows = [['Ganando el 1.er set', (m) => setsOf(m)[0][0] > setsOf(m)[0][1]], ['Perdiendo el 1.er set (remontadas)', (m) => setsOf(m)[0][0] < setsOf(m)[0][1]],
    ['Partidos a 3 sets', (m) => setsOf(m).length >= 3], ['Super tie (3.er set a 10)', (m) => setsOf(m)[2] && Math.max(...setsOf(m)[2]) >= 10]]
    .map(([l, f]) => [l, stats(withSets.filter(f))]).filter(([, st]) => st.n);
  return `<div class="grid">
      <div class="stat"><b>${s.n}</b>Partidos</div><div class="stat"><b>${s.pct}%</b>Victorias</div>
      <div class="stat"><b>${s.w}-${s.l}</b>V-D</div><div class="stat"><b>${streak()}</b>Racha</div></div>
    <div class="card"><div class="mut">Últimos 5</div>${form}</div>
    <h2>Evolución</h2>
    <div class="card">${winPctChart([...p].reverse().filter((m) => m.result))}</div>
    <div class="card">${monthlyChart(p.filter((m) => m.result))}</div>
    <h2>Próximos partidos</h2>${up.map(matchCard).join('') || '<p class="mut">Nada programado.</p>'}
    <h2>Por superficie</h2>${bars(bySurf)}
    <h2>Por rival</h2>${bars(byRival)}
    <h2>Contra qué tipo de rival</h2>${bars(typeRows)}
    <h2>Según la duración del partido</h2>${bars(durRows)}<p class="mut">${durAvg}</p>
    <h2>En los momentos clave</h2>${bars(clutchRows)}<p class="mut">Solo cuenta partidos con los sets anotados. El super tie se detecta si el 3.er set llega a 10 (p. ej. 6-3 4-6 10-8).</p>
    <h2>Mis datos</h2><div class="card"><div class="mut">Descarga una copia de seguridad o tus partidos para Excel.</div>
      <div class="actions left"><button type="button" class="secondary" data-export="json">⬇️ Copia completa (JSON)</button><button type="button" class="secondary" data-export="csv">⬇️ Partidos (CSV)</button></div></div>`;
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let flt = { q: '', res: '', surf: '', type: '' }, pq = '';

function matchList() {
  const q = norm(flt.q);
  const all = [...upcoming(), ...played()].filter((m) => {
    if (q && !norm([pname(m.player_id), m.place, m.notes].join(' ')).includes(q)) return false;
    if (flt.res === 'S' ? m.status !== 'scheduled' : flt.res && !(m.status === 'played' && m.result === flt.res)) return false;
    return (!flt.surf || m.surface === flt.surf) && (!flt.type || m.type === flt.type);
  });
  if (!all.length) return `<div class="empty">${matches.length ? 'Ningún partido coincide con los filtros.' : 'Aún no hay partidos.<br>Pulsa + para añadir el primero.'}</div>`;
  const s = stats(all.filter((m) => m.status === 'played'));
  const sum = s.n ? ` · ${s.w}V-${s.l}D (${s.pct}%)` : '';
  return `<p class="mut">${all.length} partido${all.length > 1 ? 's' : ''}${sum}</p>` + all.map(matchCard).join('');
}

function viewMatches() {
  const sel = (id, label, list, v) => `<select id="${id}" aria-label="${label}"><option value="">${label}</option>${list.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  return `<div class="filters"><input id="fq" type="search" placeholder="🔍 Buscar rival, lugar o notas" value="${esc(flt.q)}">
    <div class="three">${sel('fres', 'Resultado', [['W', 'Victorias'], ['L', 'Derrotas'], ['S', 'Programados']], flt.res)}
    ${sel('fsurf', 'Superficie', SURFACES.map((x) => [x, x]), flt.surf)}${sel('ftype', 'Tipo', TYPES.map((x) => [x, x]), flt.type)}</div></div>
    <div id="mlist">${matchList()}</div>`;
}

/* ---------- Exportar datos ---------- */
async function saveFile(name, mime, text) {
  const file = new File([text], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function exportData(kind) {
  const day = new Date().toISOString().slice(0, 10);
  if (kind === 'json') {
    return saveFile(`mi-tenis-copia-${day}.json`, 'application/json', JSON.stringify({ exportado: new Date().toISOString(), players, matches }, null, 2));
  }
  const cols = ['Fecha', 'Hora', 'Rival', 'Competición', 'Lugar', 'Superficie', 'Tipo', 'Estado', 'Sets', 'Duración (min)', 'Resultado', 'Notas'];
  const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [...matches].sort((a, b) => a.date.localeCompare(b.date)).map((m) =>
    [m.date, m.time, pname(m.player_id), m.competition, m.place, m.surface, m.type, m.status === 'played' ? 'Jugado' : 'Programado', m.sets, m.duration, m.result === 'W' ? 'Victoria' : m.result === 'L' ? 'Derrota' : '', m.notes].map(q).join(';'));
  return saveFile(`mi-tenis-partidos-${day}.csv`, 'text/csv', '\ufeff' + [cols.map(q).join(';'), ...rows].join('\r\n'));
}

function viewPlayers() {
  return `<div class="filters"><input id="pq" type="search" placeholder="🔍 Buscar rival" value="${esc(pq)}"></div><div id="plist">${playerList()}</div>`;
}

function playerList() {
  const list = visiblePlayers().filter((r) => !pq || norm([r.name, r.style, r.strengths, r.weaknesses, r.notes].join(' ')).includes(norm(pq)));
  if (!list.length) return `<div class="empty">${players.length ? 'Ningún rival coincide.' : 'Aún no hay rivales.<br>Pulsa + para añadir uno.'}</div>`;
  return [...list].sort((a, b) => a.name.localeCompare(b.name)).map((r) => {
    const s = stats(played().filter((m) => m.player_id === r.id));
    const desc = [r.hand === 'I' ? 'Zurdo' : r.hand === 'D' ? 'Diestro' : '', r.backhand === '1' ? 'Revés 1 mano' : r.backhand === '2' ? 'Revés 2 manos' : '', r.style].filter(Boolean).map(esc).join(' · ');
    return `<div class="card tap pc" data-player="${r.id}">${avatar(r)}<div class="grow"><div class="row"><h3>${esc(r.name)}</h3><span class="badge">${s.w}V-${s.l}D</span></div><div class="mut">${desc || 'Sin ficha'}</div></div></div>`;
  }).join('');
}

/* ---------- Formularios ---------- */
const dlg = $('#dlg'), form = $('#form');
const opts = (list, sel) => ['', ...list].map((x) => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
const closeBtn = '<button type="button" class="secondary" onclick="dlg.close()">Cancelar</button>';

function h2h(ms, s) { // cabeza a cabeza contra un rival; ms = partidos jugados, del más reciente al más antiguo
  if (!ms.length) return '<div class="card h2h"><div class="mut">Aún no habéis jugado ningún partido.</div></div>';
  let sw = 0, sl = 0, gw = 0, gl = 0;
  ms.forEach((m) => parseSets(m.sets).sets.forEach(([a, b]) => { a > b ? sw++ : b > a && sl++; gw += a; gl += b; }));
  const known = sw + sl > 0;
  const form = ms.filter((m) => m.result).slice(0, 5).map((m) => `<span class="badge ${m.result}">${m.result === 'W' ? 'V' : 'D'}</span>`).join(' ');
  const rows = ms.map((m) => `<div class="row h2hr"><span>${fmtDate(m.date)}${m.competition ? ' · ' + esc(m.competition) : ''}${m.surface ? ' · ' + esc(m.surface) : ''}</span><span>${m.sets ? '<b>' + esc(m.sets) + '</b> ' : ''}${m.duration ? '⏱ ' + fmtDur(m.duration) + ' ' : ''}${badge(m.result)}</span></div>`).join('');
  return `<div class="card h2h">
    <div class="grid h2hg"><div class="stat"><b>${s.w}-${s.l}</b>V-D</div><div class="stat"><b>${s.pct}%</b>Victorias</div>
      <div class="stat"><b>${known ? sw + '-' + sl : '—'}</b>Sets</div><div class="stat"><b>${known ? gw + '-' + gl : '—'}</b>Juegos</div></div>
    <div class="mut">Últimos ${Math.min(5, ms.length)}: ${form || '—'} · ${ms.length} partido${ms.length > 1 ? 's' : ''}</div>
    <div class="h2hl">${rows}</div></div>`;
}

async function resizeImg(file, size = 320) { // recorta al centro en cuadrado y comprime a JPEG
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
  URL.revokeObjectURL(img.src);
  return c.toDataURL('image/jpeg', 0.8);
}

function playerForm(id) {
  const r = players.find((p) => p.id === id) || {};
  const matchesOf = id ? playedAll().filter((m) => m.player_id === id) : [];
  const s = stats(matchesOf);
  form.innerHTML = `<h2>${id ? esc(r.name) : 'Nuevo rival'}</h2>
    ${id ? h2h(matchesOf, s) : ''}
    <div class="photo">${avatar(r, 'lg')}<div>
      <input type="file" id="photoFile" accept="image/*" capture="user" hidden>
      <button type="button" class="secondary" id="photoBtn">📷 ${r.photo ? 'Cambiar foto' : 'Hacer / elegir foto'}</button>
      ${r.photo ? '<button type="button" class="secondary" id="photoDel">Quitar</button>' : ''}</div></div>
    <input type="hidden" name="photo" id="photoVal" value="${esc(r.photo)}">
    <label>Nombre</label><input name="name" required value="${esc(r.name)}">
    <div class="two"><div><label>Mano</label><select name="hand"><option value="">?</option><option value="D" ${r.hand === 'D' ? 'selected' : ''}>Diestro</option><option value="I" ${r.hand === 'I' ? 'selected' : ''}>Zurdo</option></select></div>
    <div><label>Revés</label><select name="backhand"><option value="">?</option><option value="1" ${r.backhand === '1' ? 'selected' : ''}>1 mano</option><option value="2" ${r.backhand === '2' ? 'selected' : ''}>2 manos</option></select></div></div>
    <label>Estilo de juego</label><input name="style" placeholder="Fondo, sube a la red, liftado..." value="${esc(r.style)}">
    <label>Puntos fuertes</label><textarea name="strengths" rows="2">${esc(r.strengths)}</textarea>
    <label>Puntos débiles</label><textarea name="weaknesses" rows="2">${esc(r.weaknesses)}</textarea>
    <label>Contacto</label><input name="contact" value="${esc(r.contact)}">
    <label>Notas</label><textarea name="notes" rows="2">${esc(r.notes)}</textarea>
    <div class="actions">${id ? '<button type="button" class="danger" id="del">Borrar</button>' : ''}${closeBtn}<button type="submit">Guardar</button></div>`;
  const setPhoto = (v) => { $('#photoVal').value = v; form.querySelector('.photo .av').outerHTML = avatar({ name: $('input[name=name]').value, photo: v }, 'lg'); };
  $('#photoBtn').onclick = () => $('#photoFile').click();
  $('#photoFile').onchange = async (e) => { const f = e.target.files[0]; if (f) { try { setPhoto(await resizeImg(f)); } catch { alert('No se pudo leer la imagen'); } } };
  if (r.photo) $('#photoDel').onclick = () => setPhoto('');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    await run(() => store.save('players', { ...f, id: id || uid(), name: f.name.trim() }));
  };
  if (id) $('#del').onclick = () => confirm('¿Borrar rival? Sus partidos se conservan sin rival.') && run(() => store.del('players', id));
  dlg.showModal();
}

function prepForm(id) {
  const m = matches.find((x) => x.id === id), r = players.find((p) => p.id === m.player_id) || { name: pname(m.player_id) };
  const ms = playedAll().filter((x) => x.player_id === m.player_id && x.id !== m.id), s = stats(ms);
  const desc = [r.hand === 'I' ? 'Zurdo' : r.hand === 'D' ? 'Diestro' : '', r.backhand === '1' ? 'Revés 1 mano' : r.backhand === '2' ? 'Revés 2 manos' : '', r.style].filter(Boolean).map(esc).join(' · ');
  const box = (t, v) => (v ? `<div class="card pre"><div class="mut">${t}</div>${esc(v)}</div>` : '');
  const notes = ms.filter((x) => x.notes).slice(0, 3).map((x) => `<div class="card pre"><div class="row"><span class="mut">${fmtDate(x.date)}${x.competition ? ' · ' + esc(x.competition) : ''}${x.sets ? ' · ' + esc(x.sets) : ''}</span>${badge(x.result)}</div>${esc(x.notes)}</div>`).join('');
  const hasInfo = r.strengths || r.weaknesses || r.notes;
  form.innerHTML = `<h2>Preparar: vs ${esc(r.name)}</h2>
    <p class="mut">${fmtDate(m.date)}${m.time ? ' · ' + esc(m.time) : ''}${m.place ? ' · ' + esc(m.place) : ''}${m.surface ? ' · ' + esc(m.surface) : ''}</p>
    <div class="photo">${avatar(r, 'lg')}<div class="mut">${desc || 'Sin datos de juego'}</div></div>
    ${box('💪 Puntos fuertes', r.strengths)}${box('🎯 Puntos débiles', r.weaknesses)}${box('📝 Notas del rival', r.notes)}
    ${hasInfo ? '' : '<p class="mut">Aún no hay puntos fuertes ni débiles. Añádelos en su ficha, en Rivales.</p>'}
    <h2>Cabeza a cabeza</h2>${h2h(ms, s)}
    ${notes ? '<h2>Tus notas de partidos anteriores</h2>' + notes : ''}
    <div class="actions"><button type="button" class="secondary" onclick="dlg.close()">Cerrar</button><button type="button" id="prepEdit">Editar partido</button></div>`;
  form.onsubmit = null;
  $('#prepEdit').onclick = () => { dlg.close(); matchForm(id); };
  dlg.showModal();
}

function matchForm(id) {
  const m = id ? matches.find((x) => x.id === id) : { status: 'played', date: new Date().toISOString().slice(0, 10), competition: comp };
  const manual = m.result && parseSets(m.sets).result !== m.result ? m.result : ''; // resultado fijado a mano (sin sets, o distinto de los sets)
  form.innerHTML = `<h2>${id ? 'Editar partido' : 'Nuevo partido'}</h2>
    <div class="two"><div><label>Estado</label><select name="status"><option value="played" ${m.status === 'played' ? 'selected' : ''}>Jugado</option><option value="scheduled" ${m.status === 'scheduled' ? 'selected' : ''}>Programado</option></select></div>
    <div><label>Fecha</label><input type="date" name="date" required value="${esc(m.date)}"></div></div>
    <label>Rival (escribe uno nuevo o elige)</label><input name="rival" list="rivals" required value="${esc(m.player_id ? pname(m.player_id) : '')}">
    <datalist id="rivals">${players.map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist>
    <label>Competición (puedes cambiarla cuando quieras)</label>
    <select name="competition" id="compSel" required><option value="">Elige una…</option>${[...new Set([...compList(), m.competition].filter(Boolean))].map((c) => `<option ${c === m.competition ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__new">➕ Otra nueva…</option></select>
    <input name="competition_new" id="compNew" placeholder="Nombre de la nueva competición" hidden>
    <div class="two"><div><label>Hora</label><input type="time" name="time" value="${esc(m.time)}"></div><div><label>Lugar / club</label><input name="place" value="${esc(m.place)}"></div></div>
    <div class="two"><div><label>Superficie</label><select name="surface">${opts(SURFACES, m.surface)}</select></div><div><label>Tipo</label><select name="type">${opts(TYPES, m.type)}</select></div></div>
    <label>Resultado por sets (tus juegos primero)</label><input name="sets" placeholder="6-4 3-6 7-5" value="${esc(m.sets)}">
    <label>Duración del partido (minutos)</label><input type="number" name="duration" min="0" max="600" step="5" inputmode="numeric" placeholder="90" value="${esc(m.duration)}">
    <label>Victoria / derrota</label><select name="res"><option value="">Automático (según los sets)</option><option value="W" ${manual === 'W' ? 'selected' : ''}>Victoria</option><option value="L" ${manual === 'L' ? 'selected' : ''}>Derrota</option></select>
    <label>Notas / sensaciones</label><textarea name="notes" rows="3">${esc(m.notes)}</textarea>
    <div class="actions">${id ? '<button type="button" class="danger" id="del">Borrar</button>' : ''}${closeBtn}<button type="submit">Guardar</button></div>`;
  $('#compSel').onchange = (e) => { const n = $('#compNew'); n.hidden = e.target.value !== '__new'; n.required = !n.hidden; if (!n.hidden) n.focus(); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { rival, res, competition_new, ...f } = Object.fromEntries(new FormData(form));
    await run(async () => {
      const name = rival.trim();
      let p = players.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (!p) { p = { id: uid(), name }; await store.save('players', p); }
      const result = res || parseSets(f.sets).result; // lo elegido a mano manda sobre los sets
      const typed = (f.competition === '__new' ? competition_new : f.competition).trim();
      if (!typed) throw new Error('Escribe el nombre de la competición');
      f.competition = compList().find((c) => c.toLowerCase() === typed.toLowerCase()) || typed; // evita duplicados por mayúsculas
      f.duration = f.duration === '' ? null : +f.duration;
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
const compsBar = document.createElement('div');
compsBar.id = 'comps';
document.querySelector('header').appendChild(compsBar);
$('#comps').onclick = (e) => {
  const b = e.target.closest('[data-comp]');
  if (!b) return;
  comp = b.dataset.comp;
  localStorage.setItem('tenis_comp', comp);
  render();
};
$('#tabs').onclick = (e) => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; render(); } };
$('#fab').onclick = () => (tab === 'players' ? playerForm() : matchForm());
const onFilter = (e) => {
  if (tab === 'matches' && ['fq', 'fres', 'fsurf', 'ftype'].includes(e.target.id)) {
    flt = { q: $('#fq').value, res: $('#fres').value, surf: $('#fsurf').value, type: $('#ftype').value };
    $('#mlist').innerHTML = matchList();
  } else if (tab === 'players' && e.target.id === 'pq') {
    pq = e.target.value;
    $('#plist').innerHTML = playerList();
  }
};
$('#view').addEventListener('input', onFilter);
$('#view').addEventListener('change', onFilter);
$('#view').onclick = (e) => {
  const x = e.target.closest('[data-export]');
  if (x) return exportData(x.dataset.export);
  const pr = e.target.closest('[data-prep]');
  if (pr) return prepForm(pr.dataset.prep);
  const m =e.target.closest('[data-match]'), p = e.target.closest('[data-player]');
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
