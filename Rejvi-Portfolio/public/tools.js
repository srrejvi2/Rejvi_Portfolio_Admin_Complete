import { esc, safeURL } from './shared.js';
import { available, editions } from './catalog.js';

const base = 'https://github.com/srrejvi2';
const buttons = {
  command: 'Search portfolio',
  assistant: 'Portfolio guide',
  terminal: 'Terminal',
  qr: 'Share by QR code'
};
const preview = new URLSearchParams(globalThis.location?.search).get('studio-preview') === '1';
const visible = list => (Array.isArray(list) ? list : []).filter(item => item.visible !== false && item.published !== false && item.enabled !== false);
const joined = (...fields) => fields.filter(Boolean).join(' · ');
const normal = s => String(s).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\d+#]+/gu, ' ').trim();
const key = 'rejvi.recent.projects.v1';
const itemLink = item => item.external
  ? `href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"`
  : `href="${esc(item.url)}" data-route`;

function recentProjects(projects) {
  if (preview) return [];
  try {
    const records = JSON.parse(sessionStorage.getItem(key) || '[]');
    const current = projects.find(p => p.url === location.pathname);
    const urls = [...new Set([current?.url, ...(Array.isArray(records) ? records : [])])];
    const recent = urls.map(url => projects.find(p => p.url === url)).filter(Boolean).slice(0, 5);
    if (current) sessionStorage.setItem(key, JSON.stringify(recent.map(p => p.url)));
    return recent.filter(p => p !== current).map(p => ({ ...p, category: 'Recently viewed' }));
  } catch { return []; }
}

// Only data already published by the portfolio is searchable.
function directory(content, articles) {
  const { pages } = content;
  const routes = new Map();
  const items = [];
  function add(id, title, url, category, ...terms) {
    const item = { id, title, url, category, label: normal(title), search: normal(joined(id, category, ...terms)) };
    items.push(item);
    return item;
  }
  for (const page of visible(pages)) {
    if (!/^[a-z0-9-]*$/.test(page.slug)) continue;
    const keywords = { work: 'projects', resume: 'CV', articles: 'journal writing blog' }[page.id];
    routes.set(page.id, add(page.id, page.label || page.title, '/' + page.slug, 'Page', page.title, page.subtitle, keywords));
  }
  for (const [id, title] of Object.entries(editions)) {
    if (available(content, id)) routes.set(id, add(id, title, '/' + id, 'Page'));
  }
  const tool = key => content.site.advancedToolsEnabled === true && content.site[key + 'Enabled'] === true;
  if (routes.has('work') && content.site.demosEnabled !== false && content.sections?.some(s=>s.visible&&s.id==='projects')) {
    for (const [key, name, keywords] of [
      ['mesh','Mesh routing','bluetooth network offline connections hop limit'],
      ['transfer','File transfer','share and drop speed bandwidth time calculator'],
      ['sort','Sorting','algorithm insertion selection'],
      ['pen','Fourier pen','drawing animation sketch waves art']
    ]) add('lab-'+key, name, '/#lab-'+key, 'Engineering lab', keywords);
    if (tool('apiPlayground')) add('lab-api', 'API playground', '/#lab-api', 'Engineering lab', 'HTTP JSON GET requests');
    if (tool('benchmark')) add('lab-benchmark', 'Performance benchmark', '/#lab-benchmark', 'Engineering lab', 'linear binary search speed');
  }
  const projects = routes.has('work') ? visible(content.projects).filter(p => /^[\w-]+$/.test(p.id))
    .map(p => add(p.id, p.title, '/projects/' + p.id, 'Project', p.description, p.stack, p.category)) : [];
  if (routes.has('work') && tool('jobMatcher')) add('role-match', 'Job description matcher', routes.get('work').url+'#role-match', 'Work', 'role skills requirements');
  if (routes.has('research') && tool('experiment') && content.manuscripts?.some(p => p.published && ['mesh-hop-budget','p2p-session-lifetime'].includes(p.id))) {
    add('experiment', 'Research experiment simulator', '/research#experiment', 'Research', 'P2P mesh');
  }
  if (projects.length) {
    const example = projects.find(p => p.id === 'share-and-drop') || projects[0];
    for (const [id,title] of Object.entries({architecture:'System architecture',device:'Interactive 3D device',walkthrough:'Code walkthrough',evolution:'Project evolution',decisions:'Engineering decision log'})) {
      if (tool(id)) add('tool-'+id, title, example.url+'#tool-'+id, example.title, 'case study');
    }
  }
  const writing = routes.has('articles') ? visible(articles)
    .filter(a => (!a.status || a.status === 'published') && /^[a-z0-9-]+$/.test(a.slug))
    .map(a => add(a.slug, a.title, '/articles/' + a.slug, 'Article', a.category, a.tags, a.excerpt)) : [];
  for (const [group, route, label] of [
    ['skills', 'skills', 'Skills'], ['education', 'education', 'Education'],
    ['experience', 'experience', 'Experience'], ['awards', 'achievements', 'Award'],
    ['certifications', 'achievements', 'Certificate'], ['research', 'research', 'Research'],
    ['manuscripts', 'research', 'Manuscript'], ['software', 'software', 'Software'], ['roadmap', 'roadmap', 'Roadmap']
  ]) {
    if (!routes.has(route)) continue;
    for (const item of visible(content[group])) {
      if (['manuscripts', 'roadmap', 'software'].includes(group) && !item.published) continue;
      if (item.title) add(item.id, item.title, routes.get(route).url, label, item.items, item.institution,
        item.detail, item.description, item.period, item.stack, item.summary, item.category, item.platform);
    }
  }
  const recent = recentProjects(projects);
  function find(query) {
    const q = normal(query);
    if (!q) return [];
    const terms = q.split(' ').slice(0, 16);
    return items.map(item => {
      const scores = terms.map(t => item.label.includes(t) ? 3 : item.search.includes(t) ? 1 : 0);
      return { item, score: scores.includes(0) ? 0 : (item.label.startsWith(q) ? 10 : 0) + scores.reduce((a, b) => a + b, 0) };
    }).filter(r => r.score).sort((a, b) => b.score - a.score).map(r => r.item);
  }
  return { routes, items, projects, writing, recent, find };
}

function palette(dialog, index, site, open) {
  dialog.insertAdjacentHTML('beforeend', `
    <input type="search" class="tool-query" role="combobox" aria-label="Search pages, projects and articles"
      aria-controls="tool-options" aria-autocomplete="list" aria-expanded="true" maxlength="160"
      autocomplete="off" placeholder="Search by name or topic…" autofocus>
    <div role="listbox" aria-label="Matches" id="tool-options"></div>
    <div class="tool-hints"><span>↑ ↓ &nbsp; Move</span><span>Enter &nbsp; Open</span><span>Esc &nbsp; Close</span></div>`);
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('[role=listbox]');
  const actions = ['assistant', 'terminal'].filter(k => site[k + 'Enabled'] !== false)
    .map(action => ({
      title: action === 'assistant' && site.guideMaster && site.guide01 ? 'Ask Pixel · Portfolio guide' : buttons[action],
      action, category: 'Tool'
    }));
  let entries = [], selected = 0;
  function select(i) {
    if (!entries.length) return;
    list.children[selected]?.setAttribute('aria-selected', 'false');
    selected = (i + entries.length) % entries.length;
    const option = list.children[selected];
    input.setAttribute('aria-activedescendant', option.id);
    option.setAttribute('aria-selected', 'true');
    option.scrollIntoView({ block: 'nearest' });
  }
  function update() {
    const q = normal(input.value);
    entries = q
      ? [...actions.filter(a => normal(a.title + ' ' + a.action).includes(q)), ...index.find(q)].slice(0, 30)
      : [...index.recent, ...actions, ...index.routes.values()];
    list.innerHTML = entries.map((item, i) => {
      const tag = item.action ? 'button' : 'a';
      const attr = item.action ? `type="button" data-open="${item.action}"` : itemLink(item);
      return `<${tag} ${attr} role="option" id="tool-option-${i}" tabindex="-1" aria-selected="false">
        <span>${esc(item.title)}</span><small>${esc(item.category)}</small></${tag}>`;
    }).join('') || '<p class="tool-empty" role="status">No matches. Try a name or a topic.</p>';
    input.removeAttribute('aria-activedescendant');
    selected = 0;
    list.scrollTop = 0;
    select(0);
  }
  input.oninput = update;
  input.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (entries.length) list.children[selected].click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      select(selected + (event.key === 'ArrowDown' ? 1 : -1));
    }
  };
  list.onmousedown = event => { if (event.button === 0) event.preventDefault(); };
  list.onclick = event => {
    const action = event.target.closest('[data-open]');
    if (action) open(action.dataset.open);
  };
  update();
}

// Answers are excerpts from public records, never generated credentials or claims.
const topics = [
  ['contact', /\b(contact|email|phone|reach|whatsapp|hubungi|menghubungi|telefon|emel)\b|যোগাযোগ|ইমেইল|ইমেল|ফোন/, 'Contact', 'Hubungi', 'যোগাযোগ'],
  ['location', /\b(location|where.*based|located|lokasi|tinggal)\b|থাকেন|ঠিকানা/, 'Based in', 'Lokasi', 'অবস্থান'],
  ['resume', /\b(resume|cv)\b|résumé|সিভি|জীবনবৃত্তান্ত/, 'Résumé', 'Resume', 'জীবনবৃত্তান্ত'],
  ['projects', /\b(projects?|built|portfolio|projek|dibina)\b|প্রজেক্ট|প্রকল্প/, 'Projects', 'Projek', 'প্রকল্প'],
  ['skills', /\b(skills?|stack|tools?|programming|languages?|bahasa|technolog\w*|kemahiran|teknologi)\b|দক্ষতা|স্কিল|প্রযুক্তি/, 'Skills', 'Kemahiran', 'দক্ষতা'],
  ['education', /\b(education|study|studying|studies|degree|studied|college|university|pendidikan|universiti|belajar|ijazah)\b|শিক্ষা|পড়াশোনা|পড়াশোনা|বিশ্ববিদ্যালয়/, 'Education', 'Pendidikan', 'শিক্ষা'],
  ['achievements', /\b(awards?|achievements?|certificat\w*|anugerah|sijil)\b|অর্জন|পুরস্কার|সনদ/, 'Awards and certificates', 'Anugerah dan sijil', 'পুরস্কার ও সনদ'],
  ['experience', /\b(experience|employment|pengalaman)\b|অভিজ্ঞতা/, 'Experience', 'Pengalaman', 'অভিজ্ঞতা'],
  ['research', /\b(research|papers?|publications?|penyelidikan|kajian)\b|গবেষণা/, 'Research', 'Penyelidikan', 'গবেষণা'],
  ['articles', /\b(articles?|blog|writing|artikel|tulisan)\b|নিবন্ধ|লেখা|ব্লগ/, 'Articles', 'Artikel', 'নিবন্ধ'],
  ['github', /\b(github|repositories|repos?)\b|গিটহাব/, 'GitHub', 'GitHub', 'গিটহাব'],
  ['work', /\b(available|availability|opportunit\w*|internships?|hire|hiring|peluang|kerja|latihan)\b|ইন্টার্ন|চাকরি/, 'Availability', 'Kesediaan', 'কাজের সুযোগ'],
  ['about', /\b(about|who|whoami|bio|profile|name|siapa|tentang|profil|nama)\b|সম্পর্কে|পরিচয়|পরিচয়|নাম|কে$/, 'About', 'Profil', 'পরিচিতি']
];
const filler = new Set('a an the what how is he do you your can i tell me does have of for about to his show apa apakah yang dan di saya কী কি তার তিনি'.split(' '));
const terms = q => normal(q).split(' ').filter(t => t && !filler.has(t));

function answer(query, content, index, terminal) {
  const { routes, find, projects, writing } = index;
  const p = content.profile;
  const q = normal(query);
  const words = terms(query);
  const lang = /[\u0980-\u09ff]/u.test(q) ? 2 :
    /\b(apa|apakah|siapa|di|mana|bagaimana|kemahiran|hubungi|menghubungi|projek|pendidikan|belajar|pengalaman|universiti|bahasa|nama|sijil|kerja|penyelidikan|tulisan|profil|anugerah|artikel|emel|peluang|tentang|teknologi|lokasi)\b/.test(q) ? 1 : 0;
  if (!terminal) {
    const questions = [...visible(content.assistant).filter(x => x.published), ...visible(content.faqs)];
    const match = questions.find(x => q && normal(x.title) === q) ||
      (words.length > 1 && questions.find(x => words.every(t => terms(x.title).includes(t))));
    if (match?.description) return {
      title: match.title, body: match.description,
      links: safeURL(match.url) ? [{ title: 'Source ↗', url: match.url, external: true }] : []
    };
  }
  if (!terminal) {
    const project = projects.find(item => item.label && item.label !== 'portfolio' &&
      (' ' + q + ' ').includes(' ' + item.label + ' '));
    if (project) {
      const record = content.projects.find(p => p.id === project.id);
      return { title: project.title, body: [record.description, record.stack].filter(Boolean).join('\n'),
        links: [{ ...project, title: ['View project', 'Lihat projek', 'প্রকল্প দেখুন'][lang] }] };
    }
  }
  const topic = topics.find(([, pattern]) => pattern.test(q));
  if (topic) {
    const id = topic[0];
    const route = { work: 'contact', projects: 'work', location: 'about', languages: 'about' }[id] || id;
    const source = routes.get(route);
    const summary = (...groups) => groups.flatMap(group => visible(content[group]))
      .map(x => joined(x.title, x.institution || x.items || x.status, x.period || x.year)).slice(0, 6).join('\n');
    if (source || id === 'about') {
      let links = source ? [source] : [];
      let body = '';
      switch (id) {
        case 'about': body = [joined(p.name, p.role), p.intro || p.about].filter(Boolean).join('\n'); break;
        case 'contact': body = joined(p.email, p.preferredContact, p.contactHours); break;
        case 'location': body = p.location; break;
        case 'languages': body = p.languages; break;
        case 'work': body = joined(p.availability, p.internship, p.workPreference); break;
        case 'projects': links = [...projects.slice(0, 5), source]; break;
        case 'articles': links = [...writing.slice(0, 5), source]; break;
        case 'achievements': body = summary('awards', 'certifications'); break;
        case 'research': body = summary('research', 'manuscripts'); break;
        case 'education': case 'experience': case 'skills': body = summary(id); break;
      }
      return { title: topic[lang + 2], body, links };
    }
  }
  const matches = find(words.join(' ')).slice(0, 6);
  if (matches.length) return { title: ['Matches', 'Padanan', 'মিলেছে'][lang], links: matches };
  return { body: [
    'I couldn’t find that here. Try “projects”, “skills” or “education”.',
    'Tiada padanan. Cuba “projek”, “kemahiran” atau “pendidikan”.',
    'এই তথ্যটি খুঁজে পাইনি। “প্রকল্প”, “দক্ষতা” অথবা “শিক্ষা” লিখে দেখুন।'
  ][lang] };
}

function conversation(dialog, index, content, terminal) {
  const aliases = { whoami: 'about', awards: 'achievements', projects: 'work', work: 'projects', cv: 'resume' };
  const prompts = terminal ? ['help', 'whoami', 'projects', 'skills'] : ['Projects', 'Skills', 'Education', 'Contact'];
  const help = 'whoami   projects   skills   education   experience   awards   research   github   articles   resume   contact\nls   search <term>   open <page or project>   clear   exit';
  dialog.insertAdjacentHTML('beforeend', `
    <div role="log" aria-live="polite" class="tool-log" tabindex="0" aria-label="Responses"></div>
    <div class="tool-suggestions">${prompts.map(s => `<button type="button">${s}</button>`).join('')}</div>
    <form method="dialog" class="tool-form">
      ${terminal ? '<span aria-hidden="true">$</span>' : ''}
      <input type="text" maxlength="200" aria-label="${terminal ? 'Command' : 'Question'}" autocomplete="off"
        autocapitalize="none" spellcheck="false" placeholder="${terminal ? 'Enter a command…' : 'Ask a question…'}" autofocus required>
      <button type="submit">${terminal ? 'Run' : 'Ask'} ↵</button>
    </form>`);
  const form = dialog.querySelector('form');
  const input = form.querySelector('input');
  const log = dialog.querySelector('[role=log]');
  const history = [];
  let pos = 0;
  function append({ title, body, links = [] }, question = '') {
    const entry = document.createElement('div');
    entry.innerHTML = `${question ? `<p class="tool-question">${terminal ? '$ ' : ''}${esc(question)}</p>` : ''}
      ${title ? `<strong>${esc(title)}</strong>` : ''}${body ? `<p>${esc(body)}</p>` : ''}
      ${links.map(link => `<a ${itemLink(link)}>${esc(link.title)}</a>`).join('')}`;
    log.append(entry);
    if (log.children.length > 25) log.firstElementChild.remove();
    log.scrollTop = entry.offsetTop;
  }
  append(terminal ? { title: 'Portfolio commands', body: help } :
    { title: 'What would you like to know?', body: 'Search this portfolio in English, বাংলা or Bahasa Melayu. Questions stay in this tab.' });
  function run(text) {
    if (!text) return;
    input.value = '';
    input.focus();
    if (!terminal) return append(answer(text, content, index, false), text);
    history.push(text);
    if (history.length > 40) history.shift();
    pos = history.length;
    const [cmd, ...words] = text.toLowerCase().split(/\s+/);
    const arg = words.join(' ');
    switch (cmd) {
      case 'exit': return dialog.close();
      case 'clear': return log.replaceChildren();
      case 'help': return append({ body: help }, text);
      case 'ls': return append({ links: [...index.routes.values()] }, text);
      case 'search': {
        const links = index.find(arg).slice(0, 12);
        return append(links.length ? { links } : { body: 'No match. Try search project' }, text);
      }
      case 'open': {
        const match = index.items.find(x => x.id === arg || x.label === normal(arg)) ||
          index.routes.get(aliases[arg]);
        if (!arg || !match) return append({ body: 'Unknown destination. Use ls to list pages.' }, text);
        append({ links: [match] }, text);
        return log.lastElementChild.querySelector('a').click();
      }
      default: {
        if (!arg && /^[a-z]+$/.test(cmd) && topics.some(([id]) => id === cmd || id === aliases[cmd])) {
          return append(answer(cmd === 'work' ? 'projects' : cmd, content, index, true), text);
        }
        return append({ body: 'Unknown command. Type help to see available commands.' }, text);
      }
    }
  }
  form.onsubmit = event => { event.preventDefault(); run(input.value.trim()); };
  dialog.querySelectorAll('.tool-suggestions button').forEach(b => { b.onclick = () => run(b.textContent); });
  if (terminal) input.onkeydown = event => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key) || event.isComposing) return;
    event.preventDefault();
    pos = Math.max(0, Math.min(history.length, pos + (event.key === 'ArrowUp' ? -1 : 1)));
    input.value = history[pos] || '';
  };
}

async function share(dialog, value) {
  const url = new URL(value || location.pathname, location.origin);
  if ((url.origin !== location.origin && url.protocol !== 'https:') ||
      !['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error('Invalid URL');
  dialog.insertAdjacentHTML('beforeend', `
    <div class="tool-share">
      <div data-code aria-live="polite">Preparing QR code…</div>
      <p>${esc(url.href)}</p>
      <button type="button" class="button" data-copy-url>Copy link</button>
      <span role="status"></span>
    </div>`);
  dialog.querySelector('[data-copy-url]').onclick = async () => {
    const status = dialog.querySelector('[role=status]');
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = 'Link copied.';
    } catch { status.textContent = 'Select the link above to copy it manually.'; }
  };
  const { qrSvg } = await import('./qr.js');
  if (!dialog.isConnected) return;
  const target = dialog.querySelector('[data-code]');
  target.innerHTML = qrSvg(url.href);
  target.querySelector('svg').setAttribute('aria-label', 'QR code for ' + url.href);
}

// Separate paint IDs let the dock and the chat header share this original portrait.
let pixelId = 0;
export function pixelMark() {
  const id = 'pixel' + ++pixelId;
  return `<svg viewBox="0 0 96 96" class="pixel-mark" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-shell" x2=".25" y2="1">
        <stop stop-color="#fff"/><stop offset=".57" stop-color="#f2f6ff"/><stop offset="1" stop-color="#a6b6ce"/>
      </linearGradient>
      <linearGradient id="${id}-glass" x2=".4" y2="1">
        <stop stop-color="#344356"/><stop offset=".45" stop-color="#182434"/><stop offset="1" stop-color="#090f19"/>
      </linearGradient>
    </defs>
    <circle cx="48" cy="48" r="47" fill="#151e2d" stroke="#425268" stroke-width="1.5"/>
    <ellipse cx="43" cy="83" rx="19" ry="3" fill="#070e17"/>
    <g stroke="#0d1827" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <path fill="url(#${id}-shell)" d="M31 60Q21 60 18 71a5 5 0 0 0 9 4l7-10ZM55 60q7-5 17 3l2 8q-10 2-18-3Z"/>
      <path fill="url(#${id}-shell)" d="M27 60Q43 52 59 60l-1 12q-2 10-15 10T28 72Z"/>
      <path fill="none" stroke="#155ecd" stroke-width="3" d="M39 74v-9h5q6 0 6 3.5T44 72h-5"/>
      <g class="pixel-head">
        <path fill="none" stroke="#8a9ab7" stroke-width="2.5" d="M43 22l5-9"/>
        <circle cx="48" cy="13" r="3.6" fill="#5abaff" stroke="#b7ebff"/>
        <rect x="10" y="34" width="66" height="15" rx="6" fill="#3788ed"/>
        <path fill="url(#${id}-shell)" d="M15 38c0-13 8-19 28-19s28 6 28 19v5c0 11-7 16-28 16s-28-5-28-16Z"/>
        <rect x="21" y="28" width="46" height="25.5" rx="12" fill="url(#${id}-glass)" stroke="#889bb2"/>
        <g class="pixel-eyes" stroke="#90e2ff" stroke-width="4.5">
          <path d="M34 37v5m20-5v5"/>
        </g>
        <path d="M41 45q3 3.5 6 0" stroke="#fff" stroke-width="2" fill="none"/>
      </g>
      <g class="pixel-arm">
        <path d="M68 65l5-10 8 4-4 10q-1 5-6 3t-3-7Z" fill="#a3b6d7"/>
        <path d="M71 59l9 4" fill="none" stroke="#297cf5" stroke-width="3.7"/>
        <g class="pixel-hand">
          <path fill="url(#${id}-shell)" d="M73 56l-4-8a2.4 2.4 0 0 1 4.5-2l1.6 3.5.5-9.4a2.4 2.4 0 0 1 4.8.3l-.2 5.4 1.8-6.2a2.4 2.4 0 0 1 4.6 1.4l-1.8 6 1.9-3a2.4 2.4 0 0 1 4.1 2.5L85 56q-6 7-12 0Z"/>
        </g>
      </g>
    </g>
  </svg>`;
}

// The location and Skip preference belong to this visitor, never to the public profile.
const pixelHints = ['Ask me', 'Drag to move · Tap to ask', 'Ask me about a project'];
const pixelLocation = 'rejvi.pixel.position.v1', pixelWelcome = 'rejvi.pixel.welcome.v1';
let nextHint = 0, hintIndex = 0, greeted = false, waved = false;
let savedPoint, skipped = false;
if (!preview) {
  try {
    skipped = localStorage.getItem(pixelWelcome) === 'skip';
    const point = JSON.parse(localStorage.getItem(pixelLocation));
    if ([point?.x,point?.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) savedPoint = point;
  } catch { /* Storage can be disabled. This tab still remembers the settings. */ }
}

function mountPixel(signal) {
  const dock = document.createElement('div');
  dock.className = 'pixel-dock';
  dock.setAttribute('translate', 'no');
  dock.innerHTML = `<button type="button" class="pixel-launch" data-assistant aria-label="Ask Pixel"
    aria-haspopup="dialog" aria-description="Drag or use the arrow keys to move Pixel. Press Home to reset."
    title="Ask Pixel · Drag or use arrow keys to move · Home to reset">${pixelMark()}<span class="pixel-hint" aria-hidden="true">Ask me · Drag to move</span></button>
    <div class="pixel-invite" hidden>
      <button type="button" class="pixel-ask" data-assistant aria-haspopup="dialog">Ask me a question <span aria-hidden="true">↗︎</span><small>Tap to chat · Drag to move</small></button>
      <button type="button" class="pixel-skip">Skip</button>
    </div>`;
  document.body.append(dock);
  const button = dock.querySelector('.pixel-launch'), hint = button.querySelector('.pixel-hint');
  const invite = dock.querySelector('.pixel-invite');
  const header = document.getElementById('header');
  const root = document.documentElement;
  const clamp = (value, max) => Math.max(0, Math.min(value, max));
  let hintTimer, hideTimer, step, pointer, ignoreClick = false;
  function save(point) {
    savedPoint = point;
    if (preview) return;
    try {
      if (point) localStorage.setItem(pixelLocation, JSON.stringify(point));
      else localStorage.removeItem(pixelLocation);
    } catch {}
  }
  function quiet() {
    clearTimeout(hideTimer);
    button.classList.remove('pixel-hello');
  }
  // Visitors who dismissed the welcome can bring it back without clearing site data.
  const tips = document.createElement('button');
  tips.type = 'button';
  tips.textContent = 'Show Pixel tips';
  document.querySelector('#directory-panel [data-assistant]')?.after(tips);
  tips.addEventListener('click', () => {
    skipped = waved = false;
    if (!preview) try { localStorage.removeItem(pixelWelcome); } catch {}
    clearTimeout(hintTimer);
    quiet();
    dock.classList.remove('pixel-away','pixel-wave');
    requestAnimationFrame(() => {
      if (signal.aborted) return;
      greet();
      button.focus({preventScroll:true});
    });
  }, {signal});
  function greet() {
    if (document.hidden || signal.aborted || (skipped && greeted)) return;
    if (!root.classList.contains('introduced') || document.querySelector('dialog[open]') ||
        getComputedStyle(dock).visibility !== 'visible' || pointer) {
      hintTimer = setTimeout(greet, 600);
      return;
    }
    const motion = root.dataset.motion === 'true';
    if (!skipped) {
      // Only the entrance and wave end after two seconds. Skip dismisses the message.
      invite.hidden = false;
      dock.classList.add('pixel-welcome');
      if (motion && !waved) dock.classList.add('pixel-wave');
      waved = true;
      schedule();
    } else if (motion && !button.matches(':focus-visible,:hover')) {
      hint.textContent = pixelHints[hintIndex++ % pixelHints.length];
      button.classList.add('pixel-hello');
      schedule();
      hideTimer = setTimeout(quiet, 3900);
    }
    nextHint = Date.now() + 32000;
    if (skipped) hintTimer = setTimeout(greet, 32000);
  }
  function resume() {
    quiet();
    clearTimeout(hintTimer);
    if (!document.hidden && invite.hidden) hintTimer = setTimeout(greet, skipped ? Math.max(2200, nextHint - Date.now()) : 350);
  }
  dock.querySelector('.pixel-skip').addEventListener('click', e => {
    skipped = greeted = true;
    if (!preview) try { localStorage.setItem(pixelWelcome, 'skip'); } catch {}
    invite.hidden = true;
    dock.classList.remove('pixel-welcome','pixel-wave');
    if (e.detail === 0) button.focus({preventScroll:true});
    schedule();
  }, {signal});

  // Express saved positions as fractions of the available area, including after rotation.
  function bounds() {
    const rect = dock.getBoundingClientRect();
    const size = button.offsetWidth;
    const top = Math.max(0, (header?.getBoundingClientRect().bottom || 0) + 8 - rect.top);
    return {left:rect.left, top:rect.top + top, inset:top, width:Math.max(0,rect.width-size),
      height:Math.max(0,rect.height-size-top), size};
  }
  function position() {
    step = 0;
    const {left,top,inset,width,height,size} = bounds();
    const dragging = pointer?.moved;
    const manual = dragging ? pointer.point : savedPoint;
    let x = (manual?.x ?? 0) * width, y = (manual?.y ?? 1) * height;
    const gap = size + 10;
    const iw = invite.offsetWidth, ih = invite.offsetHeight;
    const boxes = [];
    const travel = manual ? Math.min(height, Math.max(120, size + ih + 16)) : height;
    const low = Math.max(0, y - travel - 20 - ih), high = y + size + travel + 20 + ih;
    if (!dragging) {
      for (const control of document.querySelectorAll(':is(#main,#footer) :is(a,button,input,textarea,select,summary,.feed-options,.subscribe-form .form-status)')) {
        const r = control.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom < low+top || r.top > high+top) continue;
        if (control.localName === 'a' && r.height > 2*size && r.width > 2*size) continue;
        boxes.push({x:r.left-left, y:r.top-top, w:r.width, h:r.height});
      }
    }
    const busy = (x,y,w,h) => boxes.some(r => r.x < x+w+5 && r.x+r.w > x-5 && r.y < y+h+5 && r.y+r.h > y-5);
    const at = (xx,yy) => {
      const side = xx > width/2 ? 'left' : 'right';
      const beside = side === 'left' ? xx-10-iw : xx+gap;
      const middle = clamp(yy + (size-ih)/2,height+size-ih);
      const centered = clamp(xx+(size-iw)/2,width+size-iw);
      const options = [[beside,middle,side],[centered,yy-ih-10,'above'],[centered,yy+gap,'below']]
        .filter(([a,b]) => a >= 0 && b >= 0 && a+iw <= width+size+.5 && b+ih <= height+size+.5);
      let free = options.find(([a,b]) => !busy(a,b,iw,ih));
      // Slide the invitation before moving a manually positioned robot.
      if (manual && xx===x && yy===y && !invite.hidden && !free) {
        adjust: for (let n=8; n<Math.max(iw,ih); n+=8) {
          for (const [a,b,dir] of options) {
            const lateral = dir === 'above' || dir === 'below';
            for (const delta of [-n,n]) {
              const px = lateral ? clamp(a+delta,width+size-iw) : a;
              const py = lateral ? b : clamp(b+delta,height+size-ih);
              if (px > xx+size+10 || px+iw < xx-10 || py > yy+size+10 || py+ih < yy-10) continue;
              if (!busy(px,py,iw,ih)) { free = [px,py,dir]; break adjust; }
            }
          }
        }
      }
      return {x:xx,y:yy,bubble:free || options[0],clear:invite.hidden || !!free};
    };
    let best;
    // Keep the requested location. Move aside temporarily for nearby interactive controls.
    const sides = manual ? [x] : [0,width];
    search: for (let shift=0; shift<=travel; shift+=8) {
      for (const xx of sides) {
        for (const yy of shift ? [y-shift,y+shift] : [y]) {
          if (yy < 0 || yy > height || busy(xx,yy,size,size)) continue;
          const candidate = at(xx,yy);
          best ??= candidate;
          if (candidate.clear || dragging) { best = candidate; break search; }
        }
      }
    }
    const away = !best && !manual && skipped;
    best ??= at(x,y);
    x = best.x; y = best.y;
    dock.classList.toggle('pixel-away', away);
    dock.classList.toggle('pixel-manual', !!manual);
    const right = x > width/2;
    button.classList.toggle('pixel-right', right);
    const w = hint.offsetWidth, h = hint.offsetHeight;
    const hx = right ? x-w-11 : x+gap;
    button.classList.toggle('pixel-busy', hx<0 || hx+w>width+size || busy(hx,y+(size-h)/2,w,h));
    const place = (el,x,y) => {
      el.style.left = x+'px';
      el.style.top = y+inset+'px';
    };
    place(button,x,y);
    if (!invite.hidden) {
      const [bx,by,side] = best.bubble || [0,0,'above'];
      place(invite,bx,by);
      invite.dataset.side = side;
    }
  }
  function schedule() {
    if (!step) step = requestAnimationFrame(position);
  }
  function pointAt(x,y,area) {
    return {x:clamp(x,area.width)/(area.width || 1), y:clamp(y,area.height)/(area.height || 1)};
  }
  // The invitation is a second drag handle, especially useful for touch and pen input.
  dock.addEventListener('pointerdown', e => {
    const handle = e.target.closest('.pixel-launch,.pixel-ask');
    if (!handle || pointer || !e.isPrimary || e.button !== 0) return;
    const box = button.getBoundingClientRect();
    pointer = {id:e.pointerId, x:e.clientX, y:e.clientY, left:box.left, top:box.top};
    ignoreClick = false;
    handle.setPointerCapture(e.pointerId);
  }, {signal});
  function move(e) {
    if (pointer?.id !== e.pointerId) return;
    const dx=e.clientX-pointer.x, dy=e.clientY-pointer.y;
    if (!pointer.moved && Math.hypot(dx,dy) < 6) return;
    if (!pointer.moved) {
      quiet(); ignoreClick = pointer.moved = true;
      dock.classList.add('pixel-dragging');
    }
    const area = bounds();
    pointer.point = pointAt(pointer.left + dx - area.left,pointer.top + dy - area.top,area);
    schedule();
  }
  dock.addEventListener('pointermove',move,{signal});
  function release(e) {
    if (pointer?.id !== e.pointerId) return;
    if (e.type === 'pointerup') {
      move(e);
      if (pointer.moved) save(pointer.point);
    }
    pointer = null;
    dock.classList.remove('pixel-dragging');
    schedule();
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture']) dock.addEventListener(name,release,{signal});
  dock.addEventListener('click', e => {
    quiet();
    if (ignoreClick && e.detail !== 0) { e.preventDefault(); e.stopPropagation(); }
    ignoreClick = false;
  }, {signal});
  button.addEventListener('keydown', e => {
    if (pointer || e.altKey || e.ctrlKey || e.metaKey) return;
    const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
    if (e.key === 'Home') save(null);
    else if (delta) {
      const area = bounds(), box = button.getBoundingClientRect(), n = e.shiftKey ? 48 : 12;
      const x = savedPoint ? savedPoint.x*area.width : box.left-area.left;
      const y = savedPoint ? savedPoint.y*area.height : box.top-area.top;
      save(pointAt(x+delta[0]*n,y+delta[1]*n,area));
    } else return;
    e.preventDefault();
    schedule();
  }, {signal});
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  for (const el of [document.getElementById('main'),header,dock,invite]) if (el) observer?.observe(el);
  window.addEventListener('scroll',schedule,{passive:true,signal});
  window.addEventListener('resize',schedule,{signal});
  document.addEventListener('visibilitychange',resume,{signal});
  document.addEventListener('rejvi-motion-stop',quiet,{signal});
  button.addEventListener('pointerenter',schedule,{signal});
  button.addEventListener('focus',schedule,{signal});
  signal.addEventListener('abort', () => {
    quiet();
    clearTimeout(hintTimer);
    cancelAnimationFrame(step);
    observer?.disconnect();
    tips.remove();
    dock.remove();
  }, {once:true});
  schedule();
  resume();
}

export function mountTools(content, articles, cleanup) {
  const { site } = content;
  if (site.maintenance) return;
  const controller = new AbortController();
  const { signal } = controller;
  let active;
  let index;
  const hasPixel = site.guideMaster && site.guide01 && site.assistantEnabled;
  if (hasPixel) mountPixel(signal);
  if (location.pathname.startsWith('/projects/')) index = directory(content, articles);
  function open(mode, value) {
    if (site[mode + 'Enabled'] === false || (document.querySelector('dialog[open]') && !active?.open)) return;
    active?.close();
    active?.remove();
    const panel = document.querySelector('#directory-panel');
    if (panel?.contains(document.activeElement) && panel.hidden) document.querySelector('#directory')?.focus();
    if (mode === 'assistant') greeted = true;
    const dialog = document.createElement('dialog');
    active = dialog;
    dialog.className = 'portfolio-tool tool-' + mode;
    dialog.setAttribute('aria-labelledby', 'tool-title');
    dialog.setAttribute('translate', 'no');
    dialog.innerHTML = `<div class="tool-head">
      <h2 id="tool-title">${mode === 'assistant' && hasPixel ? 'Pixel' : buttons[mode]}</h2>
      <button type="button" aria-label="Close">×</button>
    </div>`;
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclick = event => {
      if (event.target.closest('a')) dialog.close();
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    };
    const life = new AbortController();
    dialog.onclose = () => {
      life.abort();
      dialog.remove();
      if (active === dialog) active = null;
    };
    document.body.append(dialog);
    if (mode === 'qr') {
      share(dialog, value).catch(() => {
        const target = dialog.querySelector('[data-code]');
        if (target) target.textContent = 'Unable to create this QR code.';
        else dialog.insertAdjacentHTML('beforeend', '<p class="tool-share">Unable to create this QR code.</p>');
      });
    } else {
      index ??= directory(content, articles);
      if (mode === 'command') palette(dialog, index, site, open);
      else if (mode === 'assistant' && site.guideMaster) {
        // A delayed or unavailable optional module must never prevent the site from loading.
        const message = document.createElement('p');
        message.className = 'rg-opening';
        message.setAttribute('role', 'status');
        message.textContent = hasPixel ? 'Opening Pixel…' : 'Opening portfolio guide…';
        dialog.append(message);
        import('./guide.js?v=28').then(({mountGuide}) => {
          if (!dialog.open || !dialog.isConnected) return;
          return mountGuide(dialog, content, articles, { preview, signal: life.signal });
        }).catch(() => {
          if (!dialog.open || !dialog.isConnected) return;
          dialog.classList.remove('rg-guide');
          dialog.replaceChildren();
          dialog.innerHTML = `<div class="tool-head"><h2 id="tool-title">${hasPixel ? 'Pixel' : 'Portfolio guide'}</h2><button type="button" aria-label="Close">×</button></div>`;
          dialog.querySelector('button').onclick = () => dialog.close();
          if (site.guide28) conversation(dialog, index, content, false);
          else dialog.insertAdjacentHTML('beforeend','<p class="rg-opening">The guide is unavailable. Please refresh and try again.</p>');
        });
      } else conversation(dialog, index, content, mode === 'terminal');
    }
    dialog.showModal();
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-command],[data-assistant],[data-terminal],[data-qr]');
    if (!button) return;
    event.preventDefault();
    const mode = Object.keys(buttons).find(k => button.hasAttribute('data-' + k));
    const anchor=button.dataset.qr===location.pathname&&/^#(?:lab(?:-(?:mesh|sort|transfer|pen))?|study-[a-z0-9-]+)$/.test(location.hash)?location.hash:'';
    open(mode, anchor?location.pathname+anchor:button.dataset.qr);
  }, { signal });
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k' || event.isComposing) return;
    event.preventDefault();
    if (!event.repeat) {
      if (active?.open && active.classList.contains('tool-command')) active.close();
      else open('command');
    }
  }, { signal });
  cleanup.push(() => {
    controller.abort();
    active?.close();
    active?.remove();
  });

  const area = document.querySelector('[data-github-summary]');
  if (area && site.githubEnabled !== false && !preview) loadGitHub(area, signal);
}

const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
const ghLink = (href, label) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const ghDate = stamp => stamp ? `<time datetime="${esc(stamp)}">${day.format(new Date(stamp))}</time>` : '';

// The release sample contains only public metadata from the two linked projects.
// Keep its date visible and distinct from the on-demand response.
const editionSample = {
  "fetchedAt": "2026-12-16T12:57:00.448Z",
  "repositories": [
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "language": "JavaScript",
      "stars": 0,
      "forks": 0,
      "pushedAt": "2026-12-16T12:54:57.000Z",
      "fork": false
    },
    {
      "name": "share-and-drop",
      "language": "JavaScript",
      "stars": 0,
      "forks": 0,
      "pushedAt": "2026-11-19T13:05:12.000Z",
      "fork": false
    }
  ],
  "events": [
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:54:57.000Z",
      "kind": "Pull request"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:52:59.000Z",
      "kind": "Pull request"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:46:08.000Z",
      "kind": "Pull request"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:44:37.000Z",
      "kind": "Pull request"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:05:15.000Z",
      "kind": "Push"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:02:14.000Z",
      "kind": "Push"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:05:14.000Z",
      "kind": "Pull request"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:03:53.000Z",
      "kind": "Pull request"
    },
    {
      "name": "share-and-drop",
      "date": "2026-11-19T13:05:13.000Z",
      "kind": "Creation"
    }
  ],
  "commits": [
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:54:57.000Z",
      "sha": "3fc0bda400e7af8678d15f69c734e774a6687fb2"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:52:12.000Z",
      "sha": "584764082e45a10962aaab3aefa04e4fb772f071"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:51:39.000Z",
      "sha": "d280108cef335b662d9bd4721df1be72901b3c88"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:46:07.000Z",
      "sha": "87b2d4801858eb6a4e3bf4918630a67da4cbad26"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:43:45.000Z",
      "sha": "c1b5a30229dbedc7500c83df4243eda33d165fe9"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:43:16.000Z",
      "sha": "ac5ee4e4aff85740997edcd755b6e5defd9c043f"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:42:47.000Z",
      "sha": "75c8281a26b14ff1d549b5dcb4a8665b26bb6446"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:41:31.000Z",
      "sha": "900bed28b741f60c7c75aed826de89188649ff38"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:05:13.000Z",
      "sha": "f31a4707c6631e931cf05a307e869f6a3dc5cf75"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:02:53.000Z",
      "sha": "c4b69c111f387999ef6a9e80482169f4f0c68441"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:02:13.000Z",
      "sha": "0fb1e1e4907efa18b0e813800170f2381250cb13"
    },
    {
      "name": "Rejvi_Portfolio_Admin_Complete",
      "date": "2026-12-16T12:01:31.000Z",
      "sha": "5c5771ca7c04504a622da89eb2982c47320d12ef"
    }
  ]
};
function publishedSample() {
 return `<p class="gh-caption">Selected projects · Snapshot from ${ghDate(editionSample.fetchedAt)} · ${ghLink(base + '?tab=repositories', 'See current activity on GitHub')}</p>${githubSummary(editionSample,true)}`;
}
export function githubPage(content) {
  if (content.site.githubEnabled === false) return '';
  const sources = visible(content.projects).filter(p => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/i.test(p.github));
  return `<section class="wrap gh-page">
    <div class="gh-heading">
      <div><span class="gh-label">Public code</span><h1>GitHub</h1></div>
      ${ghLink(base, '@srrejvi2')}
    </div>
    <div data-github-summary aria-live="polite">
      ${preview ? '<p class="gh-message">Activity is available on the published site.</p>' : publishedSample()}
    </div>
    ${sources.length ? `<div class="gh-group"><h2>Project sources</h2><ul>${sources.map(p => `<li>${ghLink(p.github, p.title)}</li>`).join('')}</ul></div>` : ''}
  </section>`;
}

function eventCalendar(events, asOf) {
  const first = Date.parse(asOf.slice(0, 10)) - 27 * 86400000;
  const counts = new Map();
  for (const event of events) {
    const key = event.date.slice(0, 10);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let total = 0;
  const cells = Array.from({ length: 28 }, (_, i) => {
    const date = new Date(first + i * 86400000);
    const n = counts.get(date.toISOString().slice(0, 10)) || 0;
    total += n;
    const label = `${day.format(date)}, ${n} public event${n === 1 ? '' : 's'}`;
    return `<li data-level="${Math.min(3, n)}" title="${label}" aria-label="${label}">${date.getUTCDate()}</li>`;
  });
  return `<section class="gh-group">
    <h2>Public activity</h2>
    <p class="gh-caption">${day.format(first)} – ${day.format(new Date(asOf))} · UTC</p>
    <ol class="gh-calendar" aria-label="Public events by date">${cells.join('')}</ol>
    <div class="gh-key" aria-hidden="true">Events per day <span data-level="0">0</span><span data-level="1">1</span><span data-level="2">2</span><span data-level="3">3+</span></div>
    <p class="gh-caption">${total} event${total === 1 ? '' : 's'} across these repositories, sampled from up to 100 public events. Activity can be delayed.</p>
  </section>`;
}

function githubSummary(data, sample=false) {
  const { fetchedAt, repositories, events, commits } = data;
  const languages = new Map();
  for (const repo of repositories) {
    if (repo.language && !repo.fork) languages.set(repo.language, (languages.get(repo.language) || 0) + 1);
  }
  const languageList = [...languages].sort((a, b) => b[1] - a[1]);
  const links = repositories.slice(0, 10).map(repo => `<li>
    ${ghLink(base + '/' + repo.name, repo.name)}
    <small>${esc(joined(repo.language, repo.fork && 'Fork', repo.stars + (repo.stars === 1 ? ' star' : ' stars'),
      repo.forks + (repo.forks === 1 ? ' fork' : ' forks')))}</small>${ghDate(repo.pushedAt)}
  </li>`);
  const recent = (events || []).slice(0, 5).map(e => `<li>
    <span>${esc(e.kind)} · ${ghLink(base + '/' + e.name, e.name)}</span>${ghDate(e.date)}
  </li>`);
  const changes = (commits || []).slice(0, 5).map(c => `<li>
    <span><code>${esc(c.sha.slice(0, 7))}</code> ${ghLink(base + '/' + c.name + '/commit/' + c.sha, c.name)}</span>${ghDate(c.date)}
  </li>`);
  const feed = (rows, missing) => rows.length ? `<ul>${rows.join('')}</ul>` : `<p class="gh-caption">${missing}</p>`;
  return `
    <div class="gh-columns">
      ${events ? eventCalendar(events, fetchedAt) : '<section class="gh-group"><h2>Public activity</h2><p>The activity feed is unavailable.</p></section>'}
      <section class="gh-group"><h2>Primary languages</h2>
        ${languageList.length ? `<p class="gh-caption">Repository count by primary language, excluding forks.</p><ul class="gh-languages">
        ${languageList.slice(0, 5).map(([name, n]) => `<li><span>${esc(name)}</span>
          <meter value="${n}" max="${repositories.filter(repo => !repo.fork).length}" aria-label="${esc(name)}"></meter>${n}</li>`).join('')}</ul>` :
          '<p class="gh-caption">No language breakdown available.</p>'}
      </section>
    </div>
    <section class="gh-group"><h2>Repositories</h2>${feed(links, 'No public repositories listed.')}
      <p class="gh-caption">${ghLink(base + '?tab=repositories', 'See all repositories')}</p></section>
    <div class="gh-columns">
      <section class="gh-group"><h2>Recent commits</h2>${feed(changes, commits ? 'No recent default-branch commits found.' : 'Commit history is unavailable.')}</section>
      <section class="gh-group"><h2>Recent events</h2>${feed(recent, events ? 'No recent public events found.' : 'Event history is unavailable.')}</section>
    </div>
    <p class="gh-caption">${sample ? "Selected public repositories. Snapshot recorded" : "Based on up to 100 public repositories owned by @srrejvi2. Last checked"} ${ghDate(fetchedAt)} at ${esc(fetchedAt.slice(11,16))} UTC.</p>`;
}

async function loadGitHub(container, signal) {
  try {
    const response = await fetch('/api/github', {
      signal: AbortSignal.any([signal, AbortSignal.timeout(23000)]),
      credentials: 'omit', redirect: 'error', cache: 'no-store'
    });
    if (!response.ok) throw Error('Unavailable');
    const data = await response.json();
    if (!data.available) throw Error('Unavailable');
    if (!signal.aborted) container.innerHTML = githubSummary(data);
  } catch {
    if (signal.aborted) return;
    if (!container.querySelector('.gh-columns')) container.innerHTML = publishedSample();
  }
}
