const KEY = 'keytrack-demo-v2';
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.round(n || 0).toLocaleString('en-US');
const short = n => n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'm' : '$' + Math.round(n / 1000) + 'k';
const today = () => addDays(0);
const daysAgo = day => Math.round((new Date(today()) - new Date(day)) / 864e5);
const when = day => { const d = daysAgo(day); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : d === -1 ? 'Tomorrow' : new Date(day + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const sum = (list, f = p => p.budget) => list.reduce((t, x) => t + Number(f(x) || 0), 0);

let db;
try { db = JSON.parse(localStorage.getItem(KEY)); } catch { /* fall back to fresh data */ }
db ||= seed();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage blocked: demo still runs */ } };

const ui = { agent: '', list: 'today', q: '', stage: '', sort: 'name', dir: 1, picked: new Set(), channel: 'note', week: 0 };
const person = id => db.people.find(p => p.id === Number(id));
const home = id => HOMES.find(h => h.id === Number(id)) || HOMES[0];
const nextId = list => Math.max(0, ...list.map(x => x.id)) + 1;
const mine = () => db.people.filter(p => !ui.agent || p.agent === ui.agent);
const isOpen = p => !['Closed', 'Lost'].includes(p.stage);
const lastDay = p => p.events.reduce((m, e) => (e.day > m ? e.day : m), '');
const quietFor = p => daysAgo(lastDay(p));
const rotting = p => isOpen(p) && quietFor(p) > ROT_DAYS[p.stage];
const waiting = p => isOpen(p) && p.events.at(-1)?.dir === 'in' && p.events.at(-1).type !== 'call';
const myTasks = () => db.tasks.filter(t => !t.done && (!ui.agent || person(t.person).agent === ui.agent)).sort((a, b) => a.day.localeCompare(b.day));
const myVisits = () => db.visits.filter(v => !ui.agent || person(v.person).agent === ui.agent);
const initials = n => n.split(' ').map(w => w[0]).join('').slice(0, 2);
const avatar = p => `<span class="avatar" aria-hidden="true">${esc(initials(p.name))}</span>`;
const stageChip = s => `<span class="chip ${s === 'Closed' || s === 'Under contract' ? 'good' : s === 'Offer' ? 'warm' : s === 'Lost' ? 'hot' : ''}">${s}</span>`;
const lastLabel = p => `<span class="chip ${rotting(p) ? 'hot' : ''}">${quietFor(p) === 0 ? 'Active today' : quietFor(p) + 'd quiet'}</span>`;

// The 14-day contact strip: green = we reached out, amber = they did.
function pulse(p) {
  let bars = '';
  for (let i = 13; i >= 0; i--) {
    const found = p.events.filter(e => e.day === addDays(-i));
    bars += `<i class="${found.some(e => e.dir === 'out') ? 'on' : found.length ? 'in' : ''}"></i>`;
  }
  return `<span class="pulse" title="Last 14 days: tall green is your contact, amber is theirs">${bars}</span>`;
}
const personRow = p => `<a class="person" href="#person/${p.id}">${avatar(p)}<span><b>${esc(p.name)}</b><span class="muted small" style="display:block">${esc(home(p.home).name)}, ${short(p.budget)}</span></span>${pulse(p)}<span class="row">${stageChip(p.stage)}${lastLabel(p)}</span></a>`;
const taskRow = (t, named = true) => `<label class="task ${t.done ? 'done' : ''}"><input type="checkbox" data-task="${t.id}" ${t.done ? 'checked' : ''}><span>${esc(t.text)}${named ? `<br><a class="muted small" href="#person/${t.person}">${esc(person(t.person).name)}</a>` : ''}</span><span class="chip ${!t.done && t.day < today() ? 'hot' : !t.done && t.day === today() ? 'warm' : ''}">${!t.done && t.day < today() ? 'Overdue' : when(t.day)}</span></label>`;
const bars = (rows, format = String) => { const max = Math.max(1, ...rows.map(r => r[1])); return rows.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><div><i style="width:${v / max * 100}%"></i></div><span>${format(v)}</span></div>`).join(''); };
const head = (title, sub, extra = '') => `<div class="head"><div><h1>${title}</h1><span class="muted">${sub}</span></div>${extra}</div>`;
const ledger = items => `<div class="ledger">${items.map(([k, v]) => `<div><span class="muted">${k}</span><b>${v}</b></div>`).join('')}</div>`;

const LISTS = {
  today: ['Call today', p => isOpen(p) && db.tasks.some(t => t.person === p.id && !t.done && t.day <= today())],
  reply: ['Waiting for a reply', waiting],
  cold: ['Going cold', rotting],
  hot: ['Close to a deal', p => ['Offer', 'Under contract'].includes(p.stage)],
};

const views = {
  today() {
    const open = mine().filter(isOpen);
    const list = mine().filter(LISTS[ui.list][1]).sort((a, b) => b.budget - a.budget);
    const hello = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
    const visits = myVisits().filter(v => v.day === today()).sort((a, b) => a.time.localeCompare(b.time));
    return head(`${hello}${ui.agent ? ', ' + ui.agent.split(' ')[0] : ''}`, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))
      + ledger([['Open leads', open.length], ['Pipeline value', short(sum(open))], ['Expected commission', short(sum(open, p => p.budget * ODDS[p.stage] * COMMISSION))], ['Going cold', mine().filter(rotting).length]])
      + `<div class="split"><div><div class="tabs">${Object.entries(LISTS).map(([k, [label, f]]) => `<button data-list="${k}" aria-pressed="${ui.list === k}">${label} ${mine().filter(f).length}</button>`).join('')}</div>
      <div class="panel flush">${list.map(personRow).join('') || '<p style="padding:16px">This list is clear. Pick another, or add a lead.</p>'}</div></div>
      <div class="stack"><div class="panel"><h2>Viewings today</h2>${visits.map(v => `<a class="appt" href="#person/${v.person}"><b>${v.time} ${esc(person(v.person).name)}</b><br>${esc(home(person(v.person).home).name)}</a>`).join('') || '<p class="muted">No viewings today.</p>'}</div>
      <div class="panel"><h2>Tasks due</h2>${myTasks().filter(t => t.day <= today()).map(t => taskRow(t)).join('') || '<p class="muted">Nothing due.</p>'}</div></div></div>`;
  },
  pipeline() {
    const open = mine().filter(isOpen);
    return head('Pipeline', `${short(sum(open))} open, ${short(sum(open, p => p.budget * ODDS[p.stage]))} weighted by stage. Red cards have gone quiet too long.`)
      + `<div class="board">${STAGES.map(s => {
        const list = mine().filter(p => p.stage === s);
        return `<section class="col" data-stage="${s}"><header><b>${s}</b> <span class="muted">${list.length}</span><div class="muted small">${money(sum(list))}</div></header>${list.map(p => `<a class="deal ${rotting(p) ? 'rot' : ''}" draggable="true" data-deal="${p.id}" href="#person/${p.id}"><b>${esc(p.name)}</b><div class="muted small">${esc(home(p.home).name)}</div>${pulse(p)}<div class="row"><b>${short(p.budget)}</b>${lastLabel(p)}</div></a>`).join('')}</section>`;
      }).join('')}</div>`;
  },
  people() {
    return head('People', 'Every buyer in one place.', `<div class="row"><input id="q" placeholder="Filter by name, email or home" value="${esc(ui.q)}"><select id="stageFilter" aria-label="Stage"><option value="">All stages</option>${options(STAGES, ui.stage)}</select><button class="btn" id="export">Export CSV</button></div>`)
      + `<div class="panel flush" id="table">${table()}</div>`;
  },
  person(id) {
    const p = person(id);
    if (!p) return head('Not found', 'That lead no longer exists. Open People to pick another.');
    const h = home(p.home), at = STAGES.indexOf(p.stage);
    const matches = HOMES.filter(x => x.id !== h.id && x.status === 'Available' && x.price <= p.budget * 1.1 && Math.abs(x.beds - p.beds) <= 1);
    const tasks = db.tasks.filter(t => t.person === p.id);
    const channels = { note: 'Note', call: 'Log a call', email: 'Email', text: 'Text' };
    return head(esc(p.name), `${p.source} lead, looked after by ${p.agent}`, `<div class="row"><button class="btn" data-edit="${p.id}">Edit details</button><button class="btn primary" data-visit="${p.id}">Book viewing</button></div>`)
      + `<div class="stages" aria-label="Stage">${STAGES.map((s, i) => `<button data-move="${s}" data-id="${p.id}" class="${i === at ? 'now' : i < at && p.stage !== 'Lost' ? 'past' : ''}">${s}</button>`).join('')}</div>
      <div class="record"><div class="stack"><div class="panel"><div class="row">${avatar(p)}${lastLabel(p)}</div><div style="margin-top:10px">${pulse(p)}</div>
        <dl><dt>Email</dt><dd>${esc(p.email)}</dd><dt>Phone</dt><dd>${esc(p.phone)}</dd><dt>Budget</dt><dd>${money(p.budget)}</dd><dt>Bedrooms</dt><dd>${p.beds}</dd><dt>Commission</dt><dd>${money(p.budget * COMMISSION)}</dd></dl></div></div>
      <div class="stack"><form class="panel composer" data-compose="${p.id}"><div class="tabs">${Object.entries(channels).map(([k, v]) => `<button type="button" data-channel="${k}" aria-pressed="${ui.channel === k}">${v}</button>`).join('')}</div>
        ${ui.channel === 'email' || ui.channel === 'text' ? `<select data-template="${p.id}" aria-label="Template"><option value="">Start from a template</option>${options(Object.keys(TEMPLATES))}</select>` : ''}
        <textarea name="text" rows="3" required aria-label="Message" placeholder="${ui.channel === 'note' ? 'What should you remember?' : ui.channel === 'call' ? 'What did you agree?' : 'Write your message'}"></textarea><button class="btn primary">${ui.channel === 'note' ? 'Save note' : ui.channel === 'call' ? 'Save call' : 'Send (demo)'}</button></form>
        <div class="panel"><h2>Timeline</h2>${p.events.slice().sort((a, b) => b.day.localeCompare(a.day)).map(e => `<div class="event"><span class="muted small">${when(e.day)}</span><div><span class="chip ${e.dir === 'in' ? 'warm' : e.dir === 'out' ? 'good' : ''}">${e.type}${e.dir === 'in' ? ' from client' : ''}</span><p>${esc(e.text)}</p></div></div>`).join('')}</div></div>
      <div class="stack"><div class="panel"><h2>Tasks</h2>${tasks.map(t => taskRow(t, false)).join('') || '<p class="muted">No tasks yet. Add the next step.</p>'}<form class="row" data-newtask="${p.id}" style="margin-top:10px"><input name="text" required placeholder="Next step" aria-label="Task"><input name="day" type="date" value="${addDays(1)}" aria-label="Due date"><button class="btn">Add task</button></form></div>
        <div class="panel"><h2>Interested in</h2><a href="#homes"><b>${esc(h.name)}</b><br><span class="muted">${money(h.price)}, ${h.beds} bed, ${h.status.toLowerCase()}</span></a></div>
        <div class="panel"><h2>Also worth showing</h2>${matches.map(m => `<p><b>${m.name}</b><br><span class="muted">${money(m.price)}, ${m.beds} bed, ${m.area}</span></p>`).join('') || '<p class="muted">No other homes match this budget.</p>'}</div></div></div>`;
  },
  inbox(id) {
    const msgs = p => p.events.filter(e => ['email', 'text', 'enquiry'].includes(e.type));
    const threads = mine().filter(p => msgs(p).length).sort((a, b) => (b.unread - a.unread) || lastDay(b).localeCompare(lastDay(a)));
    const p = threads.find(x => x.id === Number(id)) || threads[0];
    if (!p) return head('Inbox', 'No conversations for this agent yet.');
    if (p.unread) { p.unread = false; save(); }
    return head('Inbox', 'Email, text and web enquiries in one list.') + `<div class="panel flush inbox"><div class="threads">${threads.map(t => `<a class="${t === p ? 'on' : ''}" href="#inbox/${t.id}"><b>${esc(t.name)}</b> ${t.unread ? '<span class="chip hot">New</span>' : ''}<div class="muted small clip">${esc(msgs(t).at(-1).text)}</div></a>`).join('')}</div>
      <div class="chat"><p><a href="#person/${p.id}"><b>${esc(p.name)}</b></a> <span class="muted">about ${esc(home(p.home).name)}</span></p>${msgs(p).map(e => `<div class="bubble ${e.dir === 'out' ? 'me' : ''}">${esc(e.text)}<div class="muted small">${when(e.day)}</div></div>`).join('')}
      <form data-reply="${p.id}"><select data-template="${p.id}" aria-label="Template"><option value="">Start from a template</option>${options(Object.keys(TEMPLATES))}</select><div class="row" style="margin-top:8px"><input name="text" required placeholder="Write a reply" aria-label="Reply" style="flex:1"><button class="btn primary">Send (demo)</button></div></form></div></div>`;
  },
  calendar() {
    const start = ui.week * 7;
    return head('Viewings', 'Seven days at a glance.', `<div class="row"><button class="btn" data-week="-1">Earlier</button><button class="btn" data-week="0">This week</button><button class="btn" data-week="1">Later</button></div>`)
      + `<div class="panel flush week">${[0, 1, 2, 3, 4, 5, 6].map(i => {
        const day = addDays(start + i);
        const list = myVisits().filter(v => v.day === day).sort((a, b) => a.time.localeCompare(b.time));
        return `<div class="${day === today() ? 'now' : ''}"><b>${new Date(day + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</b>${list.map(v => `<a class="appt" href="#person/${v.person}"><b>${v.time}</b><br>${esc(person(v.person).name)}<br>${esc(home(person(v.person).home).name)}</a>`).join('')}</div>`;
      }).join('')}</div>`;
  },
  homes() {
    return head('Homes', `${HOMES.filter(h => h.status === 'Available').length} available`) + `<div class="listings">${HOMES.map(h => {
      const keen = db.people.filter(p => p.home === h.id && isOpen(p));
      return `<article class="panel flush listing"><svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration of ${h.name}"><rect width="300" height="150" fill="hsl(${h.hue} 55% 86%)"/><circle cx="248" cy="34" r="17" fill="#fff" opacity=".8"/><path d="M0 122Q80 96 160 118T300 112V150H0Z" fill="hsl(${h.hue} 30% 62%)"/><path d="M82 82L138 40l56 42v52H82Z" fill="#fff"/><path d="M74 85l64-49 64 49" fill="none" stroke="hsl(${h.hue} 40% 28%)" stroke-width="9"/><rect x="126" y="100" width="24" height="34" fill="hsl(${h.hue} 40% 28%)"/><rect x="94" y="94" width="20" height="18" fill="hsl(${h.hue} 55% 70%)"/><rect x="162" y="94" width="20" height="18" fill="hsl(${h.hue} 55% 70%)"/></svg>
        <div class="body"><div class="row" style="justify-content:space-between"><strong>${money(h.price)}</strong><span class="chip ${h.status === 'Available' ? 'good' : 'warm'}">${h.status}</span></div><b>${h.name}</b><p class="muted">${h.beds} bed, ${h.baths} bath, ${h.sqft.toLocaleString('en-US')} sq ft<br>${h.type} in ${h.area}, listed ${h.days} days</p><div class="row">${keen.map(p => `<a href="#person/${p.id}" title="${esc(p.name)}">${avatar(p)}</a>`).join('') || '<span class="muted">No interested buyers yet.</span>'}</div></div></article>`;
    }).join('')}</div>`;
  },
  reports() {
    const all = mine(), closed = all.filter(p => p.stage === 'Closed'), lost = all.filter(p => p.stage === 'Lost');
    const reached = i => all.filter(p => p.stage !== 'Lost' && STAGES.indexOf(p.stage) >= i).length;
    return head('Reports', 'Worked out live from the records in this demo.')
      + ledger([['Sales closed', closed.length], ['Sales volume', short(sum(closed))], ['Commission earned', short(sum(closed) * COMMISSION)], ['Win rate', closed.length + lost.length ? Math.round(closed.length / (closed.length + lost.length) * 100) + '%' : 'None yet']])
      + `<div class="even"><div class="panel"><h2>How far leads get</h2>${bars(STAGES.slice(0, 6).map((s, i) => [s, reached(i)]))}</div>
      <div class="panel"><h2>Pipeline value by source</h2>${bars(SOURCES.map(s => [s, sum(all.filter(p => p.source === s && p.stage !== 'Lost'))]), short)}</div>
      <div class="panel"><h2>Expected commission by agent</h2>${bars(AGENTS.map(a => [a, sum(db.people.filter(p => p.agent === a && isOpen(p)), p => p.budget * ODDS[p.stage] * COMMISSION)]), money)}</div>
      <div class="panel"><h2>Open leads that went cold, by agent</h2>${bars(AGENTS.map(a => [a, db.people.filter(p => p.agent === a && rotting(p)).length]))}</div></div>`;
  },
  automations() {
    return head('Automations', 'Follow-up that happens even when the team is busy. Use "Simulate web enquiry" to watch one run.')
      + `<div class="split"><div class="stack">${PLANS.map(plan => `<div class="panel"><div class="row" style="justify-content:space-between"><h2>${plan.name}</h2><label class="switch"><input type="checkbox" data-plan="${plan.id}" ${db.plans[plan.id] ? 'checked' : ''}> ${db.plans[plan.id] ? 'On' : 'Off'}</label></div><p class="muted">Starts when: ${plan.when.toLowerCase()}</p><div class="flow">${plan.steps.map(([t, s]) => `<div class="step"><b>${t}</b><span>${esc(s)}</span></div>`).join('')}</div></div>`).join('')}</div>
      <div class="panel"><h2>What ran</h2>${db.log.map(l => `<div class="task"><span>${esc(l)}</span></div>`).join('') || '<p class="muted">Nothing yet. Simulate an enquiry to see each step.</p>'}</div></div>`;
  },
};

function options(list, value) { return list.map(o => `<option ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join(''); }

const COLUMNS = { name: 'Name', stage: 'Stage', budget: 'Budget', source: 'Source', agent: 'Agent', quiet: 'Last contact' };
function filtered() {
  const q = ui.q.toLowerCase();
  const val = p => ui.sort === 'quiet' ? quietFor(p) : ui.sort === 'stage' ? STAGES.indexOf(p.stage) : p[ui.sort];
  return mine().filter(p => (!ui.stage || p.stage === ui.stage) && `${p.name} ${p.email} ${home(p.home).name}`.toLowerCase().includes(q))
    .sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * ui.dir);
}
function table() {
  const rows = filtered();
  const bulk = ui.picked.size ? `<div class="bulk row"><b>${ui.picked.size} selected</b><select data-bulk="agent" aria-label="Assign to"><option value="">Assign to</option>${options(AGENTS)}</select><select data-bulk="stage" aria-label="Move to stage"><option value="">Move to stage</option>${options(STAGES)}</select><button class="btn" id="bulkTask">Add call task</button></div>` : '';
  if (!rows.length) return bulk + '<p style="padding:16px">No one matches. Clear the filter or add a lead.</p>';
  return `${bulk}<div class="scroll"><table><thead><tr><th><input type="checkbox" id="all" aria-label="Select all" ${rows.every(p => ui.picked.has(p.id)) ? 'checked' : ''}></th>${Object.entries(COLUMNS).map(([k, v]) => `<th><button data-sort="${k}">${v}${ui.sort === k ? (ui.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}<th>14 days</th></tr></thead><tbody>${rows.map(p => `<tr><td><input type="checkbox" data-pick="${p.id}" aria-label="Select ${esc(p.name)}" ${ui.picked.has(p.id) ? 'checked' : ''}></td><td><a href="#person/${p.id}"><b>${esc(p.name)}</b><div class="muted small">${esc(p.email)}</div></a></td><td>${stageChip(p.stage)}</td><td>${money(p.budget)}</td><td>${p.source}</td><td>${p.agent}</td><td>${lastLabel(p)}</td><td>${pulse(p)}</td></tr>`).join('')}</tbody></table></div>`;
}

const NAV = [['today', 'Today'], ['inbox', 'Inbox'], ['pipeline', 'Pipeline'], ['people', 'People'], ['calendar', 'Viewings'], ['homes', 'Homes'], ['reports', 'Reports'], ['automations', 'Automations']];
const route = () => { const [name, id] = location.hash.slice(1).split('/'); return views[name] ? [name, id] : ['today']; };
function render() {
  const [name, id] = route();
  $('#view').innerHTML = views[name](id);
  const unread = mine().filter(p => p.unread).length;
  $('#nav').innerHTML = NAV.map(([k, v]) => `<a href="#${k}" class="${k === name || (name === 'person' && k === 'people') ? 'on' : ''}">${v}${k === 'inbox' && unread ? `<b>${unread}</b>` : ''}</a>`).join('');
}

function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 2800);
}
const log = (p, type, text, dir = '') => p.events.push({ day: today(), type, dir, text });
const addTask = (id, text, day) => db.tasks.push({ id: nextId(db.tasks), person: id, text, day, done: false });
const fill = (name, p) => TEMPLATES[name].replace('{first}', p.name.split(' ')[0]).replace('{home}', home(p.home).name);

function move(p, stage) {
  if (p.stage === stage) return;
  log(p, 'stage', `Moved from ${p.stage} to ${stage}`);
  p.stage = stage;
  if (stage === 'Viewing' && db.plans.after) { addTask(p.id, 'Ask for viewing feedback', addDays(1)); db.log.unshift(`${p.name}: feedback task set for tomorrow`); }
}

function form(title, body, onSave, action) {
  const m = $('#modal');
  m.innerHTML = `<h2>${title}</h2><form class="fields" method="dialog">${body}<div class="wide row"><button class="btn primary">${action}</button><button type="button" class="btn" data-close>Cancel</button></div></form>`;
  $('form', m).onsubmit = e => { onSave(Object.fromEntries(new FormData(e.target))); save(); setTimeout(render); };
  m.showModal();
}
function editPerson(id) {
  const p = id ? person(id) : { name: '', email: '', phone: '', home: 1, budget: 425000, beds: 2, source: 'Website', agent: ui.agent || AGENTS[0], stage: 'New' };
  form(id ? 'Edit details' : 'Add lead', `
    <label>Name<input name="name" required value="${esc(p.name)}"></label><label>Email<input name="email" type="email" required value="${esc(p.email)}"></label>
    <label>Phone<input name="phone" value="${esc(p.phone)}"></label><label>Budget ($)<input name="budget" type="number" min="0" required value="${esc(p.budget)}"></label>
    <label>Interested in<select name="home">${HOMES.map(h => `<option value="${h.id}" ${h.id === p.home ? 'selected' : ''}>${h.name}</option>`).join('')}</select></label><label>Bedrooms<input name="beds" type="number" min="0" value="${p.beds}"></label>
    <label>Source<select name="source">${options(SOURCES, p.source)}</select></label><label>Agent<select name="agent">${options(AGENTS, p.agent)}</select></label>`,
  f => {
    Object.assign(f, { budget: Number(f.budget), beds: Number(f.beds), home: Number(f.home) });
    if (id) Object.assign(p, f);
    else { const n = { ...p, ...f, id: nextId(db.people), events: [{ day: today(), type: 'note', dir: '', text: 'Lead added by hand' }], unread: false }; db.people.push(n); location.hash = 'person/' + n.id; }
    toast(id ? 'Details saved' : 'Lead added');
  }, id ? 'Save changes' : 'Add lead');
}
function bookVisit(id) {
  const p = person(id);
  form(`Book viewing for ${esc(p.name)}`, `<label>Date<input name="day" type="date" required min="${today()}" value="${addDays(1)}"></label><label>Time<input name="time" type="time" required value="10:00"></label>`,
    f => {
      db.visits.push({ id: nextId(db.visits), person: p.id, ...f });
      log(p, 'viewing', `Viewing booked for ${when(f.day)} at ${f.time}`);
      if (['New', 'Contacted'].includes(p.stage)) move(p, 'Viewing');
      toast('Viewing booked');
    }, 'Book viewing');
}

function simulate() {
  const id = nextId(db.people);
  const name = ['Ava Thompson', 'Ben Ortiz', 'Layla Hassan', 'Jonah Fischer', 'Mei Tanaka'][id % 5];
  const h = HOMES.filter(x => x.status === 'Available')[id % 5];
  const load = AGENTS.map(a => db.people.filter(p => p.agent === a && isOpen(p)).length);
  const fast = db.plans.speed;
  const p = { id, name, email: name.toLowerCase().replace(' ', '.') + '@example.com', phone: '(555) 010-9000', home: h.id, budget: h.price, beds: h.beds, source: 'Website', agent: fast ? AGENTS[load.indexOf(Math.min(...load))] : AGENTS[0], stage: 'New', unread: true, events: [] };
  db.people.push(p);
  log(p, 'enquiry', `Hi, I saw ${h.name} online. Can I view it this week?`, 'in');
  if (fast) {
    log(p, 'email', fill('First reply', p), 'out');
    addTask(id, 'Call the new enquiry', today());
    db.log.unshift(`${name}: replied, given to ${p.agent}, call task set`);
  }
  save(); render();
  toast(`New enquiry from ${name}${fast ? ', reply sent (demo)' : ''}`);
}

function exportCsv() {
  const cols = ['name', 'email', 'phone', 'budget', 'stage', 'source', 'agent'];
  // A leading = + - @ would run as a formula in a spreadsheet, so it is quoted off.
  const cell = v => '"' + String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
  const csv = [cols.join(','), ...filtered().map(p => cols.map(c => cell(p[c])).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'leads.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Quick search (Ctrl K)
function search(q = '') {
  const s = q.toLowerCase();
  const items = [
    ...NAV.map(([k, v]) => [v, 'Page', k]),
    ...db.people.map(p => [p.name, p.stage, 'person/' + p.id]),
    ...HOMES.map(h => [h.name, money(h.price), 'homes']),
  ].filter(i => i[0].toLowerCase().includes(s)).slice(0, 9);
  $('#pr').innerHTML = items.map(([a, b, to], i) => `<a href="#${to}" class="${i ? '' : 'on'}"><b>${esc(a)}</b><span class="muted">${b}</span></a>`).join('') || '<p style="padding:12px 18px">No match. Try part of a name.</p>';
}
const openSearch = () => { if ($('#palette').open) return; $('#pq').value = ''; search(); $('#palette').showModal(); };

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  if (e.target.id === 'pq' && e.key === 'Enter') { e.preventDefault(); $('#pr a')?.click(); }
});
document.addEventListener('click', e => {
  const hit = s => e.target.closest(s);
  let el;
  if (hit('#search')) openSearch();
  else if (hit('#pr a') || e.target.id === 'palette') $('#palette').close();
  else if (hit('#add')) editPerson();
  else if (hit('#simulate')) simulate();
  else if (hit('#export')) exportCsv();
  else if (hit('[data-close]')) $('#modal').close();
  else if (hit('#reset')) { db = seed(); ui.picked.clear(); Object.assign(ui, { q: '', stage: '', agent: '' }); $('#agent').value = ''; save(); render(); toast('Demo reset'); }
  else if ((el = hit('[data-list]'))) { ui.list = el.dataset.list; render(); }
  else if ((el = hit('[data-channel]'))) { ui.channel = el.dataset.channel; render(); }
  else if ((el = hit('[data-edit]'))) editPerson(el.dataset.edit);
  else if ((el = hit('[data-visit]'))) bookVisit(el.dataset.visit);
  else if ((el = hit('[data-move]'))) { move(person(el.dataset.id), el.dataset.move); save(); render(); }
  else if ((el = hit('[data-week]'))) { const n = Number(el.dataset.week); ui.week = n ? ui.week + n : 0; render(); }
  else if ((el = hit('[data-sort]'))) { ui.dir = ui.sort === el.dataset.sort ? -ui.dir : 1; ui.sort = el.dataset.sort; $('#table').innerHTML = table(); }
  else if (hit('#bulkTask')) { ui.picked.forEach(id => addTask(id, 'Call', today())); toast(`${ui.picked.size} call tasks added`); ui.picked.clear(); save(); render(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { ui.q = e.target.value; ui.picked.clear(); $('#table').innerHTML = table(); }
  if (e.target.id === 'pq') search(e.target.value);
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'agent') { ui.agent = t.value; ui.picked.clear(); render(); }
  else if (t.id === 'stageFilter') { ui.stage = t.value; ui.picked.clear(); $('#table').innerHTML = table(); }
  else if (t.id === 'all') { filtered().forEach(p => (t.checked ? ui.picked.add(p.id) : ui.picked.delete(p.id))); $('#table').innerHTML = table(); }
  else if (d.pick) { t.checked ? ui.picked.add(Number(d.pick)) : ui.picked.delete(Number(d.pick)); $('#table').innerHTML = table(); }
  else if (d.bulk && t.value) {
    ui.picked.forEach(id => (d.bulk === 'stage' ? move(person(id), t.value) : (person(id).agent = t.value)));
    toast(`${ui.picked.size} updated`); ui.picked.clear(); save(); render();
  }
  else if (d.task) { db.tasks.find(x => x.id === Number(d.task)).done = t.checked; save(); render(); }
  else if (d.plan) { db.plans[d.plan] = t.checked; save(); render(); }
  else if (d.template && t.value) { const box = t.closest('form').elements.text; box.value = fill(t.value, person(d.template)); box.focus(); }
});
document.addEventListener('submit', e => {
  const f = e.target, d = f.dataset;
  const id = d.compose || d.newtask || d.reply;
  if (!id) return;
  e.preventDefault();
  const p = person(id), text = f.elements.text.value.trim();
  if (!text) return;
  if (d.newtask) addTask(p.id, text, f.elements.day.value || today());
  else if (d.reply) log(p, 'email', text, 'out');
  else log(p, ui.channel, text, ui.channel === 'note' ? '' : 'out');
  save(); render();
  toast(d.newtask ? 'Task added' : 'Saved to the timeline. Nothing is sent in this demo.');
});
document.addEventListener('dragstart', e => { const d = e.target.closest?.('[data-deal]'); if (d) e.dataTransfer.setData('text/plain', d.dataset.deal); });
document.addEventListener('dragover', e => { const c = e.target.closest?.('.col'); if (c) { e.preventDefault(); c.classList.add('over'); } });
document.addEventListener('dragleave', e => { const c = e.target.closest?.('.col'); if (c && !c.contains(e.relatedTarget)) c.classList.remove('over'); });
document.addEventListener('drop', e => {
  const c = e.target.closest?.('.col'); if (!c) return;
  e.preventDefault();
  const p = person(e.dataTransfer.getData('text/plain'));
  if (p && p.stage !== c.dataset.stage) { move(p, c.dataset.stage); save(); toast(`${p.name} moved to ${p.stage}`); }
  render();
});
window.addEventListener('hashchange', () => { $('#palette').close(); render(); scrollTo(0, 0); });
// Enquiries left by the Harbourline website demo (same web address) become leads here.
function importWebLeads() {
  let inbox = [];
  try { inbox = JSON.parse(localStorage.getItem('keytrack-inbox')) || []; localStorage.removeItem('keytrack-inbox'); } catch { return 0; }
  inbox.forEach(w => {
    const h = home(w.home);
    let p = db.people.find(x => x.email === w.email);
    if (!p) {
      p = { id: nextId(db.people), name: String(w.name), email: String(w.email), phone: '', home: h.id, budget: h.price, beds: h.beds, source: 'Website', agent: AGENTS[db.people.length % AGENTS.length], stage: 'New', events: [] };
      db.people.push(p);
    }
    p.unread = true;
    log(p, 'enquiry', String(w.text), 'in');
    addTask(p.id, 'Reply to website enquiry', today());
  });
  if (inbox.length) save();
  return inbox.length;
}
window.addEventListener('storage', e => { if (e.key === 'keytrack-inbox' && importWebLeads()) { render(); toast('New website enquiry'); } });

$('#agent').innerHTML = '<option value="">Whole team</option>' + options(AGENTS);
importWebLeads();
render();
