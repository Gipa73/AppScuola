{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const GG = ['domenica','lunedì','martedì','mercoledì','giovedì','venerdì','sabato'];
const MM = ['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
const nice = s => { const d = parseYmd(s); return GG[d.getDay()] + ' ' + d.getDate() + ' ' + MM[d.getMonth()] + ' ' + d.getFullYear(); };
const short = s => { const d = parseYmd(s); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- stato ---------- */
const KEY = 'prenlab.v1';
const fresh = () => ({
  sample: true,
  labs: ['Informatica 1', 'Informatica 2', 'Chimica', 'Fisica', 'Elettronica', 'Linguistico'],
  slots: ['1ª ora 8:00–9:00', '2ª ora 9:00–10:00', '3ª ora 10:00–11:00', '4ª ora 11:00–12:00', '5ª ora 12:00–13:00', '6ª ora 13:00–14:00'],
  bookings: [], staff: [], closed: [], lastDoc: ''
});
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
if (!S || !Array.isArray(S.labs)) S = fresh();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
let undoSnap = null;
const snap = () => { undoSnap = JSON.stringify(S); };

/* ---------- messaggi ---------- */
let tt;
function toast(msg, undo) {
  $('#tmsg').textContent = msg; $('#tundo').hidden = !undo;
  $('#toast').classList.add('on'); clearTimeout(tt);
  tt = setTimeout(() => $('#toast').classList.remove('on'), 6000);
}
$('#tundo').onclick = () => { if (undoSnap) { S = JSON.parse(undoSnap); undoSnap = null; save(); renderAll(); toast('Modifica annullata'); } };
function ask(text) {
  return new Promise(res => {
    const d = $('#cdlg'); $('#ctext').textContent = text;
    d.onclose = () => res(d.returnValue === 'ok'); d.returnValue = ''; d.showModal();
  });
}

/* ---------- navigazione ---------- */
const VIEWS = ['prenota', 'elenco', 'importa', 'dati'];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'prenota';
  VIEWS.forEach(x => $('#v-' + x).classList.toggle('on', x === v));
  document.querySelectorAll('#nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + v));
  ({ prenota: renderDay, elenco: renderList, dati: renderData, importa: () => {} })[v]();
}
addEventListener('hashchange', route);

/* ---------- giorno ---------- */
let day = ymd(new Date());
const isClosed = d => S.closed.includes(d);
function staffOn(d) {
  const out = {};
  let known = false;
  for (const p of S.staff) {
    const c = p.days[d]; if (c == null) continue; known = true;
    if (/^P/i.test(c)) (out[p.group || 'Personale'] ||= []).push(p.name);
  }
  return known ? out : null;
}
function renderDay() {
  $('#dpick').value = day;
  const t = ymd(new Date());
  $('#dtitle').textContent = (day === t ? 'Oggi, ' : '') + nice(day);
  const wd = parseYmd(day).getDay();
  const closed = isClosed(day) || wd === 0;
  let notes = '';
  if (closed) notes += `<p class="note closed"><b>Scuola chiusa.</b> ${wd === 0 ? 'È domenica.' : 'Giorno segnato come chiusura o festivo.'} Le prenotazioni sono bloccate.</p>`;
  const st = staffOn(day);
  if (st) {
    const groups = Object.entries(st);
    notes += groups.length
      ? `<p class="note staff"><b>Personale in servizio:</b> ${groups.map(([g, n]) => esc(g) + ' – ' + n.map(esc).join(', ')).join(' · ')}</p>`
      : `<p class="note closed"><b>Nessun collaboratore in servizio</b> secondo il piano importato.</p>`;
  }
  $('#dnotes').innerHTML = notes;
  const byKey = {};
  S.bookings.filter(b => b.date === day).forEach(b => byKey[b.slot + '|' + b.lab] = b);
  $('#grid').innerHTML = `<thead><tr><th>Ora</th>${S.labs.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>` +
    S.slots.map((s, i) => `<tr><td>${esc(s)}</td>${S.labs.map(l => {
      const b = byKey[i + '|' + l];
      return b
        ? `<td><button class="cell bk${b.doc && b.doc === S.lastDoc ? ' mine' : ''}" data-id="${esc(b.id)}"><b>${esc(b.cls || b.doc)}</b>${esc(b.cls ? b.doc : '')}${b.note ? '<br>' + esc(b.note) : ''}</button></td>`
        : `<td><button class="cell" data-slot="${i}" data-lab="${esc(l)}" ${closed ? 'disabled' : ''} aria-label="Prenota ${esc(l)}, ${esc(s)}">+ libero</button></td>`;
    }).join('')}</tr>`).join('') + '</tbody>';
  $('#samplenote').hidden = !S.sample;
}
$('#dpick').onchange = e => { if (e.target.value) { day = e.target.value; renderDay(); } };
$('#dprev').onclick = () => { day = addDays(day, -1); renderDay(); };
$('#dnext').onclick = () => { day = addDays(day, 1); renderDay(); };
$('#dtoday').onclick = () => { day = ymd(new Date()); renderDay(); };

/* ---------- prenotazione ---------- */
let cur = null;
$('#grid').onclick = e => {
  const b = e.target.closest('button.cell'); if (!b || b.disabled) return;
  if (b.dataset.id) {
    const bk = S.bookings.find(x => x.id === b.dataset.id); if (!bk) return;
    cur = { edit: bk };
    $('#btitle').textContent = bk.lab; $('#bsub').textContent = nice(bk.date) + ' · ' + (S.slots[bk.slot] || 'ora ' + (bk.slot + 1));
    $('#bdoc').value = bk.doc; $('#bcls').value = bk.cls || ''; $('#bnote').value = bk.note || '';
    $('#brep').value = ''; $('#brep').parentElement.hidden = true; $('#bdel').hidden = false; $('#bsave').textContent = 'Salva';
  } else {
    cur = { slot: +b.dataset.slot, lab: b.dataset.lab };
    $('#btitle').textContent = cur.lab; $('#bsub').textContent = nice(day) + ' · ' + S.slots[cur.slot];
    $('#bdoc').value = S.lastDoc || ''; $('#bcls').value = ''; $('#bnote').value = ''; $('#brep').value = '';
    $('#brep').parentElement.hidden = false; $('#bdel').hidden = true; $('#bsave').textContent = 'Prenota';
  }
  $('#dlg').returnValue = ''; $('#dlg').showModal(); $('#bdoc').focus();
};
$('#bform').onsubmit = e => {
  if (e.submitter?.value !== 'ok') return;
  const doc = $('#bdoc').value.trim(), cls = $('#bcls').value.trim(), note = $('#bnote').value.trim();
  if (!doc) { e.preventDefault(); return; }
  snap(); S.lastDoc = doc;
  if (cur.edit) { Object.assign(cur.edit, { doc, cls, note }); save(); renderAll(); toast('Prenotazione aggiornata', true); return; }
  const until = $('#brep').value;
  let d = day, made = 0, skip = 0;
  do {
    const taken = S.bookings.some(b => b.date === d && b.slot === cur.slot && b.lab === cur.lab);
    if (taken || isClosed(d)) skip++;
    else { S.bookings.push({ id: uid(), date: d, slot: cur.slot, lab: cur.lab, doc, cls, note }); made++; }
    d = addDays(d, 7);
  } while (until && d <= until);
  save(); renderAll();
  toast(made === 1 && !skip ? 'Prenotato' : `${made} prenotazioni create${skip ? `, ${skip} saltate (occupate o chiuse)` : ''}`, true);
};
$('#bdel').onclick = () => {
  snap(); S.bookings = S.bookings.filter(b => b !== cur.edit); save();
  $('#dlg').close(); renderAll(); toast('Prenotazione eliminata', true);
};

/* ---------- elenco ---------- */
function filtered() {
  const q = $('#q').value.trim().toLowerCase(), l = $('#flab').value, f = $('#ffrom').value;
  return S.bookings.filter(b => (!l || b.lab === l) && (!f || b.date >= f) &&
    (!q || [b.doc, b.cls, b.note].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot || a.lab.localeCompare(b.lab));
}
function renderList() {
  const lv = $('#flab').value;
  $('#flab').innerHTML = '<option value="">Tutti</option>' + S.labs.map(l => `<option${l === lv ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const rows = filtered();
  $('#cnt').textContent = rows.length + (rows.length === 1 ? ' prenotazione' : ' prenotazioni');
  $('#list').innerHTML = `<thead><tr><th>Data</th><th>Ora</th><th>Laboratorio</th><th>Docente</th><th>Classe</th><th>Note</th><th></th></tr></thead><tbody>` +
    (rows.length ? rows.map(b => `<tr><td>${short(b.date)}</td><td>${esc(S.slots[b.slot] || (b.slot + 1) + 'ª ora')}</td><td>${esc(b.lab)}</td><td>${esc(b.doc)}</td><td>${esc(b.cls)}</td><td>${esc(b.note)}</td><td><button data-del="${esc(b.id)}">Elimina</button></td></tr>`).join('')
      : '<tr><td colspan="7" class="mut">Nessuna prenotazione. Tocca una cella libera in "Prenota" o importa un file.</td></tr>') + '</tbody>';
}
['#q', '#flab', '#ffrom'].forEach(s => $(s).addEventListener('input', renderList));
$('#list').onclick = e => {
  const id = e.target.dataset.del; if (!id) return;
  snap(); S.bookings = S.bookings.filter(b => b.id !== id); save(); renderList(); toast('Prenotazione eliminata', true);
};
const tableRows = () => [['Data', 'Ora', 'Laboratorio', 'Docente', 'Classe', 'Note'],
  ...filtered().map(b => [short(b.date), S.slots[b.slot] || b.slot + 1, b.lab, b.doc, b.cls, b.note])];
$('#xlsx').onclick = async () => {
  try {
    await need('XLSX');
    const ws = XLSX.utils.aoa_to_sheet(tableRows()), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Prenotazioni');
    XLSX.writeFile(wb, 'prenotazioni-laboratori.xlsx');
  } catch (e) { toast('Esportazione non riuscita: usa "Copia come CSV"'); }
};
$('#csvcopy').onclick = async () => {
  const csv = tableRows().map(r => r.map(c => /[;"\n]/.test(String(c ?? '')) ? '"' + String(c).replace(/"/g, '""') + '"' : (c ?? '')).join(';')).join('\n');
  try { await navigator.clipboard.writeText(csv); toast('CSV copiato: incollalo in Excel'); } catch (e) { toast('Copia non permessa da questo browser'); }
};

/* ---------- librerie su richiesta ---------- */
const LIBS = {
  XLSX: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  pdfjsLib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  Tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
};
function need(g) {
  if (window[g]) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = LIBS[g];
    s.onload = () => {
      if (g === 'pdfjsLib') pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS.pdfjsLib.replace('pdf.min.js', 'pdf.worker.min.js');
      res();
    };
    s.onerror = () => rej(new Error('Impossibile caricare ' + g + ': serve la connessione la prima volta.'));
    document.head.append(s);
  });
}

/* ---------- import: lettura ---------- */
const stat = t => $('#istat').textContent = t;
function splitText(txt) {
  const lines = txt.split(/\r?\n/).filter(l => l.trim());
  const sep = [';', '\t', ','].find(s => lines.slice(0, 5).some(l => l.includes(s)));
  return lines.map(l => sep ? l.split(sep).map(c => c.trim().replace(/^"|"$/g, '')) : l.trim().split(/\s{2,}|\s*\|\s*/));
}
async function readFile(f) {
  const name = f.name.toLowerCase();
  if (/\.(txt|csv)$/.test(name) || f.type === 'text/plain') return splitText(await f.text());
  if (/\.pdf$/.test(name) || f.type === 'application/pdf') return readPdf(f);
  stat('Leggo il foglio…'); await need('XLSX');
  const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
  const out = [];
  for (const n of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, dateNF: 'yyyy-mm-dd', defval: '' });
    out.push(...rows.filter(r => r.some(c => String(c).trim())));
  }
  return out.map(r => r.map(c => String(c).trim()));
}
async function readPdf(f) {
  stat('Apro il PDF…'); await need('pdfjsLib');
  const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
  const rows = []; let chars = 0;
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    const lines = [];
    for (const it of tc.items) {
      if (!it.str.trim()) continue; chars += it.str.length;
      const x = it.transform[4], y = it.transform[5];
      let ln = lines.find(l => Math.abs(l.y - y) < 3);
      if (!ln) lines.push(ln = { y, items: [] });
      ln.items.push({ x, w: it.width, s: it.str });
    }
    lines.sort((a, b) => b.y - a.y).forEach(l => {
      l.items.sort((a, b) => a.x - b.x);
      const cells = []; let end = -1e9;
      for (const it of l.items) {
        if (cells.length && it.x - end < 4) cells[cells.length - 1] += it.s; else cells.push(it.s);
        end = it.x + it.w;
      }
      rows.push(cells.map(c => c.trim()));
    });
  }
  if (chars > 30) return rows;
  // PDF scansionato: riconoscimento del testo
  stat('Il PDF è una scansione: riconosco il testo (può volerci un minuto)…');
  await need('Tesseract');
  const worker = await Tesseract.createWorker('ita', 1, {
    logger: m => m.status === 'recognizing text' && stat('Riconoscimento testo: ' + Math.round(m.progress * 100) + '%')
  });
  const out = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p), vp = page.getViewport({ scale: 2.5 });
    const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    const { data } = await worker.recognize(cv);
    out.push(...splitText(data.text.replace(/[|\[\]]/g, '  ')));
  }
  await worker.terminate();
  return out;
}

/* ---------- import: interpretazione ---------- */
let raw = [];
const isDayRow = r => r.filter(c => /^\d{1,2}$/.test(c) && +c >= 1 && +c <= 31).length >= 5;
function guess(rows) {
  if (rows.some(isDayRow)) return 'staff';
  const h = (rows[0] || []).join(' ').toLowerCase();
  if (/data|giorno/.test(h) && /(lab|aula)/.test(h)) return 'bookings';
  if (rows.filter(r => r.some(c => /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$|^\d{4}-\d{2}-\d{2}$/.test(c))).length > rows.length / 2) return 'bookings';
  return 'labs';
}
function toDate(s) {
  s = String(s).trim(); let m;
  if (m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)) return ymd(new Date(+m[1], m[2] - 1, +m[3]));
  if (m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/)) return ymd(new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], m[2] - 1, +m[1]));
  if (/^\d{5}$/.test(s)) { const d = new Date(Math.round((+s - 25569) * 864e5)); return ymd(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
  return '';
}
function toSlot(s) {
  s = String(s).trim(); if (!s) return -1;
  const i = S.slots.findIndex(x => x.toLowerCase() === s.toLowerCase()); if (i >= 0) return i;
  const m = s.match(/^(\d{1,2})/); if (m && +m[1] >= 1 && +m[1] <= 12 && !/:/.test(s.slice(0, 3))) return +m[1] - 1;
  const t = s.match(/(\d{1,2})[:.](\d{2})/);
  if (t) { const j = S.slots.findIndex(x => x.includes(+t[1] + ':' + t[2])); if (j >= 0) return j; }
  return -1;
}
function parseBookings(rows) {
  const h = rows[0].map(c => c.toLowerCase());
  const has = h.some(c => /data|lab|docente|ora/.test(c));
  const col = (re, def) => { const i = h.findIndex(c => re.test(c)); return i >= 0 ? i : def; };
  const c = { d: col(/data|giorno/, 0), o: col(/^ora|fascia|ora$/, 1), l: col(/lab|aula/, 2), p: col(/docente|insegnante|prof/, 3), k: col(/classe/, 4), n: col(/note|attivit/, 5) };
  return (has ? rows.slice(1) : rows).map(r => ({ date: toDate(r[c.d] || ''), slot: toSlot(r[c.o] || ''), lab: (r[c.l] || '').trim(), doc: (r[c.p] || '').trim(), cls: (r[c.k] || '').trim(), note: (r[c.n] || '').trim() }));
}
function parseLabs(rows) {
  return [...new Set(rows.map(r => (r.find(c => c.trim()) || '').trim()).filter(n => n && !/^laborator(io|i)$|^aula$|^nome$/i.test(n)))];
}
function parseStaff(rows) {
  const mv = $('#imonth').value || ymd(new Date()).slice(0, 7);
  const [y0, m0] = mv.split('-').map(Number);
  const people = []; let cols = null, group = '';
  for (const r of rows) {
    if (isDayRow(r)) {
      let y = y0, m = m0 - 1, prev = 0; cols = [];
      r.forEach((c, i) => { if (/^\d{1,2}$/.test(c) && +c >= 1 && +c <= 31) { if (+c < prev) { m++; if (m > 11) { m = 0; y++; } } prev = +c; cols.push({ i, d: ymd(new Date(y, m, +c)) }); } });
      group = r.slice(0, cols[0].i).find(c => /[a-z]/i.test(c)) || 'Personale';
      continue;
    }
    if (!cols) continue;
    const name = r.slice(0, cols[0].i).find(c => /[a-zà-ú]{2,}/i.test(c) && !/^(P|F|A|F\.?\s?Res)$/i.test(c));
    if (!name || /presenti|totale|dicembre|gennaio|giorno/i.test(name)) continue;
    const days = {}; let any = false;
    cols.forEach(({ i, d }) => { const v = (r[i] || '').replace(/\s/g, '').toUpperCase(); if (/^(P|F|A|FR|F\.?RES|M|R|L)\b/.test(v)) { days[d] = v; any = true; } });
    if (any) people.push({ name: name.trim(), group, days });
  }
  return people;
}

/* ---------- import: anteprima ---------- */
function preview() {
  const t = $('#itype').value;
  document.querySelectorAll('.sopt').forEach(e => e.hidden = t !== 'staff');
  let head, body, n;
  if (t === 'bookings') {
    const b = parseBookings(raw); n = b.filter(x => x.date && x.slot >= 0 && x.lab).length;
    head = ['Data', 'Ora', 'Laboratorio', 'Docente', 'Classe', 'Note'];
    body = b.map(x => [x.date ? short(x.date) : '?', x.slot >= 0 ? S.slots[x.slot] || x.slot + 1 : '?', x.lab, x.doc, x.cls, x.note]);
    $('#iread').textContent = `${n} prenotazioni valide su ${b.length} righe. Le righe senza data, ora o laboratorio vengono saltate.`;
  } else if (t === 'labs') {
    const l = parseLabs(raw); n = l.length; head = ['Laboratorio']; body = l.map(x => [x]);
    $('#iread').textContent = `${n} laboratori. Quelli già presenti non vengono duplicati.`;
  } else {
    const p = parseStaff(raw); n = p.length;
    const ds = [...new Set(p.flatMap(x => Object.keys(x.days)))].sort();
    head = ['Gruppo', 'Nome', ...ds.map(d => short(d).slice(0, 5))];
    body = p.map(x => [x.group, x.name, ...ds.map(d => x.days[d] || '')]);
    $('#iread').textContent = n ? `${n} persone dal ${short(ds[0])} al ${short(ds[ds.length - 1])}.` : 'Non trovo la griglia: serve una riga con i numeri dei giorni.';
  }
  $('#prev').innerHTML = `<thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body.slice(0, 300).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
  $('#igo').textContent = n ? `Importa ${n}` : 'Niente da importare';
  $('#igo').disabled = !n;
  // anteprima grezza modificabile
  showRaw();
}
function showRaw() {
  let r = $('#rawt'); if (!r) { r = document.createElement('details'); r.id = 'rawt'; $('#iread').after(r); }
  const open = r.open;
  r.innerHTML = `<summary>Correggi il testo letto (${raw.length} righe)</summary><div class="scroll"><table id="rawtab">${raw.slice(0, 400).map((row, i) => `<tr>${row.map((c, j) => `<td contenteditable data-r="${i}" data-c="${j}">${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
  r.open = open;
}
document.addEventListener('focusout', e => {
  const td = e.target.closest?.('#rawtab td'); if (!td) return;
  const v = td.textContent.trim(); if (raw[td.dataset.r][td.dataset.c] === v) return;
  raw[td.dataset.r][td.dataset.c] = v; const keep = $('#rawt').open; preview(); $('#rawt').open = keep;
});
async function load(getRows) {
  $('#ibox').hidden = true;
  try {
    raw = await getRows();
    if (!raw.length) { stat('Non ho trovato testo nel file.'); return; }
    stat('Letto. Controlla e conferma.');
    $('#itype').value = guess(raw);
    if (!$('#imonth').value) $('#imonth').value = ymd(new Date()).slice(0, 7);
    $('#ibox').hidden = false; preview();
  } catch (e) { stat('Errore: ' + e.message); }
}
$('#file').onchange = e => { const f = e.target.files[0]; if (f) load(() => readFile(f)); e.target.value = ''; };
$('#pastego').onclick = () => { const t = $('#paste').value; if (t.trim()) load(async () => splitText(t)); };
const drop = $('#drop');
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('over')));
drop.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(() => readFile(f)); });
['#itype', '#imonth'].forEach(s => $(s).addEventListener('change', preview));
$('#icancel').onclick = () => { $('#ibox').hidden = true; stat(''); };
$('#igo').onclick = () => {
  const t = $('#itype').value; snap(); let msg;
  if (t === 'labs') {
    const l = parseLabs(raw).filter(x => !S.labs.includes(x));
    if (S.sample && !S.bookings.length) S.labs = []; S.sample = false;
    S.labs.push(...l); msg = `${l.length} laboratori aggiunti`;
  } else if (t === 'bookings') {
    let ok = 0, dup = 0;
    for (const b of parseBookings(raw)) {
      if (!b.date || b.slot < 0 || !b.lab) continue;
      if (!S.labs.includes(b.lab)) S.labs.push(b.lab);
      while (S.slots.length <= b.slot) S.slots.push((S.slots.length + 1) + 'ª ora');
      if (S.bookings.some(x => x.date === b.date && x.slot === b.slot && x.lab === b.lab)) { dup++; continue; }
      S.bookings.push({ id: uid(), ...b }); ok++;
    }
    msg = `${ok} prenotazioni importate${dup ? `, ${dup} già occupate` : ''}`;
  } else {
    const p = parseStaff(raw);
    for (const x of p) {
      const e = S.staff.find(s => s.name.toLowerCase() === x.name.toLowerCase() && s.group === x.group);
      if (e) Object.assign(e.days, x.days); else S.staff.push(x);
    }
    let cl = 0;
    if ($('#iclosed').checked) {
      const ds = [...new Set(p.flatMap(x => Object.keys(x.days)))];
      for (const d of ds) if (!p.some(x => /^P/.test(x.days[d] || '')) && !S.closed.includes(d)) { S.closed.push(d); cl++; }
      // colonne-giorno della griglia senza alcun codice = chiusura
      parseStaffEmptyDays(raw).forEach(d => { if (!S.closed.includes(d)) { S.closed.push(d); cl++; } });
      S.closed.sort();
    }
    msg = `${p.length} persone importate${cl ? `, ${cl} giorni di chiusura` : ''}`;
  }
  save(); $('#ibox').hidden = true; stat(msg + '.'); toast(msg, true); renderAll();
};
function parseStaffEmptyDays(rows) {
  // colonne-giorno in cui nessuna persona ha un codice
  const p = parseStaff(rows); if (!p.length) return [];
  const mv = $('#imonth').value; const [y0, m0] = mv.split('-').map(Number);
  const out = [];
  for (const r of rows) if (isDayRow(r)) {
    let y = y0, m = m0 - 1, prev = 0;
    r.forEach(c => { if (/^\d{1,2}$/.test(c) && +c >= 1 && +c <= 31) { if (+c < prev) { m++; if (m > 11) { m = 0; y++; } } prev = +c; const d = ymd(new Date(y, m, +c)); if (!p.some(x => x.days[d])) out.push(d); } });
  }
  return [...new Set(out)];
}

/* ---------- dati ---------- */
function renderData() {
  $('#labs').innerHTML = S.labs.map((l, i) => `<li><input value="${esc(l)}" data-i="${i}" aria-label="Nome laboratorio"><button data-rm="${i}">Togli</button></li>`).join('') || '<li class="mut">Nessun laboratorio</li>';
  $('#slots').value = S.slots.join('\n');
  const g = {};
  S.staff.forEach(p => (g[p.group || 'Personale'] ||= []).push(p.name));
  $('#staffsum').innerHTML = Object.keys(g).length
    ? Object.entries(g).map(([k, v]) => `<p><b>${esc(k)}</b> (${v.length}): ${v.map(esc).join(', ')} <button data-grp="${esc(k)}">Togli gruppo</button></p>`).join('')
    : 'Nessun piano presenze. Importalo da "Importa file".';
  $('#closedl').innerHTML = S.closed.length ? S.closed.map(d => `<button data-cl="${d}" title="Togli">${short(d)} ✕</button>`).join(' ') : 'Nessun giorno di chiusura.';
}
$('#labs').addEventListener('change', e => {
  const i = e.target.dataset.i; if (i == null) return;
  const old = S.labs[i], nw = e.target.value.trim(); if (!nw || nw === old) return;
  snap(); S.labs[i] = nw; S.bookings.forEach(b => { if (b.lab === old) b.lab = nw; }); S.sample = false; save(); toast('Laboratorio rinominato', true);
});
$('#labs').onclick = async e => {
  const i = e.target.dataset.rm; if (i == null) return;
  const n = S.bookings.filter(b => b.lab === S.labs[i]).length;
  if (n && !await ask(`Togliere ${S.labs[i]}? Ha ${n} prenotazioni che verranno eliminate.`)) return;
  snap(); const l = S.labs.splice(i, 1)[0]; S.bookings = S.bookings.filter(b => b.lab !== l); S.sample = false; save(); renderData(); toast(l + ' tolto', true);
};
$('#addlab').onclick = () => {
  const v = $('#newlab').value.trim(); if (!v || S.labs.includes(v)) return;
  snap(); S.labs.push(v); S.sample = false; $('#newlab').value = ''; save(); renderData();
};
$('#newlab').onkeydown = e => { if (e.key === 'Enter') $('#addlab').click(); };
$('#saveslots').onclick = () => { const v = $('#slots').value.split('\n').map(s => s.trim()).filter(Boolean); if (!v.length) return; snap(); S.slots = v; save(); toast('Fasce orarie salvate', true); };
$('#staffsum').onclick = e => { const g = e.target.dataset.grp; if (!g) return; snap(); S.staff = S.staff.filter(p => (p.group || 'Personale') !== g); save(); renderData(); toast('Gruppo tolto', true); };
$('#addclosed').onclick = () => { const d = $('#newclosed').value; if (!d || S.closed.includes(d)) return; snap(); S.closed.push(d); S.closed.sort(); save(); renderData(); };
$('#closedl').onclick = e => { const d = e.target.dataset.cl; if (!d) return; snap(); S.closed = S.closed.filter(x => x !== d); save(); renderData(); toast('Giorno riaperto', true); };
const backup = () => JSON.stringify({ app: 'prenotazione-laboratori', v: 1, savedAt: new Date().toISOString(), data: S }, null, 1);
$('#bkdown').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([backup()], { type: 'application/json' }));
  a.download = 'backup-laboratori-' + ymd(new Date()) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
$('#bkcopy').onclick = async () => { try { await navigator.clipboard.writeText(backup()); toast('Backup copiato'); } catch (e) { toast('Copia non permessa'); } };
$('#bkfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text()), d = j.data || j;
    if (!Array.isArray(d.labs) || !Array.isArray(d.bookings)) throw 0;
    if (!await ask('Sostituire tutti i dati con quelli del backup?')) return;
    snap(); S = Object.assign(fresh(), d); save(); renderAll(); toast('Backup ripristinato', true);
  } catch (err) { toast('File di backup non valido'); }
};
$('#reset').onclick = async () => { if (!await ask('Cancellare laboratori, prenotazioni e presenze da questo dispositivo?')) return; snap(); S = fresh(); save(); renderAll(); toast('Dati cancellati', true); };

/* ---------- avvio ---------- */
function renderAll() { route(); }
route();

let deferred;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#inst').style.display = 'inline-block'; });
$('#inst').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#inst').style.display = 'none'; };
if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {} }
}
