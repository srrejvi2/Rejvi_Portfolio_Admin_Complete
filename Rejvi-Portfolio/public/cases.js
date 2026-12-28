import {available} from './catalog.js';
import {esc, external, safeURL, markdown} from './shared.js';

const tools = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const projects = c => !c.pages || c.pages.some(p => p.id === 'work' && p.visible !== false)
  ? (c.projects || []).filter(p => p.published !== false) : [];
const workURL = c => '/' + (c.pages?.find(p => p.id === 'work')?.slug || 'work');
const projectURL = p => '/projects/' + encodeURIComponent(p.id);
const arrow = '<svg class="cs-arrow" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M2 12 12 2M3 2h9v9"/></svg>';
const nav = (path, label, cls = 'cs-link') =>
  `<a class="${cls}" data-route href="${esc(path)}">${esc(label).replace(/ ↗$/, ' ' + arrow)}</a>`;
const topic = label => `<span class="cs-topic">${esc(label)}</span>`;
const enabled = (c, key) => {
  const slug = {comparisonEnabled: 'compare', skillsEnabled: 'skills'}[key];
  return c.site?.[key] !== false && (!slug || !c.pages?.some(p => p.slug === slug));
};
const compareLink = (c, p) => enabled(c, 'comparisonEnabled') && projects(c).length > 1
  ? `<a class="cs-link" href="/compare" data-route data-cs-compare="${esc(p?.id)}">Compare projects ${arrow}</a>` : '';
const back = c => projects(c).length ? nav(workURL(c), '← All projects') : nav('/', '← Home');
const asset = url => (safeURL(url) || /^\/brand\/[a-zA-Z0-9_.-]+\.(png|jpg|webp)$/.test(url)) && !/\.pdf$/i.test(url);
const numbered = n => String(n).padStart(2, '0');

const drawing = {
  sender: '<rect x="4" y="6" width="24" height="17" rx="2"/><path d="M1 26h30M11 15h10m-4-4 4 4-4 4"/>',
  relay: '<circle cx="16" cy="16" r="2"/><path d="M11 9a9 9 0 0 0 0 14m10-14a9 9 0 0 1 0 14M7 5a14 14 0 0 0 0 22M25 5a14 14 0 0 1 0 22"/>',
  phone: '<rect x="8" y="2" width="16" height="28" rx="3"/><path d="M14 26h4M14 6h4"/>',
  file: '<path d="M7 3h12l7 7v19H7zM18 3v8h8M11 17h10m-10 5h7"/>',
  database: '<ellipse cx="16" cy="7" rx="11" ry="4"/><path d="M5 7v18a11 4 0 0 0 22 0V7M5 16a11 4 0 0 0 22 0"/>',
  monitor: '<rect x="2" y="4" width="28" height="21" rx="2"/><path d="M2 10h28M6 7h1m3 0h1m5 18v4m-5 0h10"/>',
  process: '<path d="m16 2 14 14-14 14L2 16zM10 16h12m-5-5 5 5-5 5"/>',
  tick: '<circle cx="16" cy="16" r="13"/><path d="m10 16 4 4 8-9"/>'
};
function figure(type) {
  return `<svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawing[type]}</svg>`;
}
function diagram(text) {
  const steps = text.split(/\s*(?:→|->)\s*/).filter(Boolean);
  if (steps.length < 2 || steps.length > 6 || steps.some(x => x.length > 70)) return markdown(text);
  const icon = (s, i) => /phone|android|device|recipient/i.test(s) ? 'phone'
    : /catalogue|stored|records|index|database/i.test(s) ? 'database'
    : /network|peer|relay|signal/i.test(s) ? 'relay'
    : /page|web|tab|browser/i.test(s) ? 'monitor'
    : i === 0 ? 'file' : i === steps.length - 1 ? 'tick' : 'process';
  return `<ol class="cs-path">${steps.map((s, i) =>
    `<li>${figure(icon(s, i))}<span>${esc(s)}</span></li>`).join('')}</ol>`;
}
const button = (id, text, primary = false) =>
  `<button type="button" data-action="${id}" class="cs-btn${primary ? ' cs-primary' : ''}">${esc(text)}</button>`;
const demos = {
  transfer: {
    title: 'A temporary handoff',
    hint: 'Start a sample transfer. Close the host tab here to interrupt it. No files leave your device.',
    body: `<div class="cs-connection">${figure('sender')}<progress value="0" max="100" aria-label="Transfer progress"></progress>${figure('phone')}</div>
      <label>Sample file<select data-file><option>Lecture notes.pdf</option><option>Campus map.png</option></select></label>
      <div class="cs-controls">${button('start', 'Start transfer', true)}${button('stop', 'Close host')}</div>`,
    initial: 'Host open. One receiver is connected.',
    mount(box, status, cleanup) {
      const bar = box.querySelector('progress'), file = box.querySelector('select');
      const start = box.querySelector('[data-action=start]'), stop = box.querySelector('[data-action=stop]');
      let timer, online = true;
      function end() {
        clearInterval(timer);
        timer = null;
        start.disabled = !online;
        file.disabled = !online;
      }
      cleanup.push(() => clearInterval(timer));
      file.onchange = () => { bar.value = 0; status.textContent = 'Sample selected. Ready to transfer.'; };
      start.onclick = () => {
        start.disabled = file.disabled = true;
        bar.value = 0;
        status.textContent = 'Sending ' + file.value + ' to the receiver…';
        timer = setInterval(() => {
          bar.value += 2;
          if (bar.value >= 100) {
            end();
            status.textContent = 'Sample received. The receiver keeps this copy when the host closes.';
          }
        }, 90);
      };
      stop.onclick = () => {
        online = !online;
        stop.textContent = online ? 'Close host' : 'Reopen host';
        status.textContent = online ? this.initial : timer
          ? 'Host closed at ' + bar.value + '%. Transfer interrupted.'
          : 'Host closed. No further downloads can start.';
        if (online) bar.value = 0;
        end();
      };
    }
  },
  mesh: {
    title: 'A message in transit',
    hint: 'Each hop reaches one more phone. Try delivering a message from A to D, then disconnect C.',
    body: `<div class="cs-phones" aria-hidden="true">${['A', 'B', 'C', 'D'].map(x => `<span>${x}</span>`).join('')}</div>
      <label>Hop limit<select><option value="1">1 hop</option><option value="2">2 hops</option><option value="3" selected>3 hops</option></select></label>
      <div class="cs-controls">${button('send', 'Send message', true)}${button('relay', 'Disconnect C')}</div>`,
    initial: 'A is ready. Both relay phones are in range.',
    mount(box, status) {
      const nodes = [...box.querySelectorAll('.cs-phones span')], select = box.querySelector('select');
      const relay = box.querySelector('[data-action=relay]');
      let connected = true;
      const show = hops => nodes.forEach((n, i) => n.classList.toggle('cs-reached', i <= hops));
      function reset() {
        show(0);
        status.textContent = connected ? 'Ready to send. B and C can relay messages.' : 'C is offline. Only B can relay messages.';
      }
      show(0);
      select.onchange = reset;
      relay.onclick = () => {
        connected = !connected;
        relay.textContent = connected ? 'Disconnect C' : 'Reconnect C';
        nodes[2].classList.toggle('cs-offline', !connected);
        reset();
      };
      box.querySelector('[data-action=send]').onclick = () => {
        const budget = Number(select.value), hops = connected ? budget : 1;
        show(hops);
        status.textContent = hops === 3 ? 'Delivered to D in three hops via B and C.'
          : !connected && budget > 1 ? 'Stopped at B. C is offline and D is out of range.'
          : 'Stopped at ' + 'ABC'[hops] + '. The hop limit has been reached.';
      };
    }
  },
  browser: {
    title: 'From desk to phone',
    hint: 'Choose a tab from the study group and send its link to the sample phone. The other tabs stay on the laptop.',
    body: `<div class="cs-devices"><span>${figure('sender')}Study group · 3 tabs</span><span>${figure('phone')}<span data-remote>Phone · Empty</span></span></div>
      <label>Active tab<select><option>Operating systems</option><option>Network protocols</option><option>Lab timetable</option></select></label>
      <div class="cs-controls">${button('send','Send link',true)}${button('clear','Clear phone')}</div>`,
    initial: 'This model shares no browsing history or cookies.',
    mount(box, status) {
      const phone = box.querySelector('[data-remote]');
      box.querySelector('[data-action=send]').onclick = () => {
        phone.textContent = box.querySelector('select').value;
        status.textContent = 'One link is open on the sample phone. All three laptop tabs remain open.';
      };
      box.querySelector('[data-action=clear]').onclick = () => {
        phone.textContent = 'Phone · Empty';
        status.textContent = this.initial;
      };
    }
  },
  wallet: {
    title: 'Balance the ledger',
    hint: 'Move fictional credits from A to B. The two accounts share a fixed total of 100 credits.',
    body: `<div class="cs-balance"><span>Account A<b>80</b></span><span>Account B<b>20</b></span></div>
      <form novalidate autocomplete="off"><label>Credits to send<input type="number" min="1" max="80" step="1" value="15" inputmode="numeric" required></label>
      <div class="cs-controls"><button class="cs-btn cs-primary" type="submit">Transfer</button>${button('reset','Reset accounts')}</div></form>
      <ol class="cs-ledger" aria-label="Latest three transfers"></ol>`,
    initial: 'Sandbox only. No real payments are made.',
    mount(box, status) {
      let a = 80;
      const [left, right] = box.querySelectorAll('b'), input = box.querySelector('input');
      const ledger = box.querySelector('ol');
      function paint() { left.textContent = a; right.textContent = 100 - a; input.max = a; }
      box.querySelector('form').onsubmit = e => {
        e.preventDefault();
        const n = input.valueAsNumber;
        if (!Number.isSafeInteger(n) || n <= 0) { status.textContent = 'Use a positive whole number. Balances unchanged.'; return; }
        if (n > a) { status.textContent = 'Insufficient credits. Balances unchanged.'; return; }
        a -= n;
        paint();
        const item = document.createElement('li');
        item.textContent = 'A −' + n + '  /  B +' + n + '   ·   Total ' + (a + (100 - a));
        ledger.prepend(item);
        if (ledger.children.length > 3) ledger.lastChild.remove();
        status.textContent = n + (n === 1 ? ' credit moved.' : ' credits moved.') + (a === 0 ? ' Reset to try again.' : '');
      };
      box.querySelector('[data-action=reset]').onclick = () => {
        a = 80;
        paint();
        input.value = 15;
        ledger.replaceChildren();
        status.textContent = this.initial;
      };
    }
  },
  messenger: {
    title: 'Reply in context',
    hint: 'Two questions arrived together. Choose which one your reply should reference. These sample messages stay here.',
    body: `<label>Reply to<select><option>Are you at the library?</option><option>Did you receive the slides?</option></select></label>
      <div class="cs-controls">${button('yes','Reply “Yes”', true)}${button('no','Reply “Not yet”')}${button('reset','Clear')}</div>
      <div class="cs-bubble" hidden><q></q><strong></strong></div>`,
    initial: 'The reply will carry a reference to the selected message.',
    mount(box, status) {
      const bubble = box.querySelector('.cs-bubble');
      box.onclick = event => {
        const id = event.target.closest('button')?.dataset.action;
        if (!id) return;
        bubble.hidden = id === 'reset';
        bubble.querySelector('q').textContent = box.querySelector('select').value;
        bubble.querySelector('strong').textContent = id === 'yes' ? 'Yes' : 'Not yet';
        status.textContent = bubble.hidden ? this.initial : 'A reference keeps the answer attached to its question.';
      };
    }
  },
  assistant: {
    title: 'What comes next?',
    hint: 'Choose a topic and ask the same follow-up twice, once with context and once without. These replies are scripted.',
    body: `<label>Starting topic<select><option value="network">My laptop is offline.</option><option value="study">I am preparing for an exam.</option></select></label>
      <p class="cs-prompt">“What should I check next?”</p>
      <div class="cs-controls">${button('answer','Ask follow-up',true)}${button('clear','Clear context')}</div>`,
    initial: 'This example uses no AI service, microphone or camera.',
    mount(box, status) {
      const topic = box.querySelector('select');
      topic.onchange = () => { status.textContent = 'Topic set. Ask the follow-up again.'; };
      box.querySelector('[data-action=answer]').onclick = () => {
        status.textContent = topic.value === 'network' ? 'Check whether other devices can connect to the same Wi-Fi network.'
          : topic.value === 'study' ? 'Check the syllabus and mark one topic you still need to practise.'
          : 'Which task are you working on?';
      };
      box.querySelector('[data-action=clear]').onclick = () => {
        topic.selectedIndex = -1;
        status.textContent = 'Topic cleared. Try the same question or pick a new topic.';
      };
    }
  }
};
function demoPanel(id) {
  const d = demos[id];
  return `<section class="cs-demo" data-case-demo="${esc(id)}">${topic('Interactive model')}
    <h2>${esc(d.title)}</h2><p>${esc(d.hint)}</p>${d.body}
    <p class="cs-status" role="status" aria-atomic="true">${esc(d.initial)}</p></section>`;
}
function caseLinks(p, c) {
  return [
    external(p.url, c.copy?.liveProject || 'Live project', 'button primary'),
    external(p.github, c.copy?.sourceCode || 'Source code', 'button'),
    external(p.video, 'Watch walkthrough', 'button'),
    compareLink(c, p)
  ].filter(Boolean).join('').replaceAll('<span aria-hidden="true">↗</span>', arrow);
}
export function casePage(p, c) {
  const list = projects(c), i = list.findIndex(item => item.id === p.id);
  const next = list.length > 1 ? list[(i + 1) % list.length] : null;
  const demo = enabled(c, 'demosEnabled') && Object.hasOwn(demos, p.demo);
  const image = asset(p.image) ? `<img class="cs-cover" alt="${esc(p.title)}" src="${esc(p.image)}">` : '';
  const gallery = (p.gallery || '').split('\n').map(x => x.trim()).filter(asset);
  const lead = [['role', 'My role'], ['version','Build'], ['timeline','Timeline'], ['stack','Tools & methods']].filter(([key]) => p[key]);
  const sections = [['challenge',c.copy?.projectChallenge || 'The challenge'], ['approach',c.copy?.projectApproach || 'My approach'], ['outcome',c.copy?.projectOutcome || 'What I learned']].filter(([key]) => p[key]);
  const notes = [['storage','Data & storage'],['security','Privacy & trust'],['testing','What to test'],['roadmap','Next step']].filter(([key]) => p[key]);
  const flow = p.architecture ? `<section class="cs-flow">${topic('Architecture')}<h2>How it works</h2>${diagram(p.architecture)}</section>` : '';
  const aside = demo ? demoPanel(p.demo) : image || flow;
  return `<article class="wrap cs-page">
    <div class="cs-top">${back(c)}${topic('Case study ' + numbered(i + 1))}</div>
    <div class="cs-lead${aside ? '' : ' cs-full'}"><div>
      ${topic([p.category, p.date].filter(Boolean).join('  ·  '))}
      <h1>${esc(p.title)}</h1><p>${esc(p.description)}</p>
      <div class="cs-links">${caseLinks(p, c)}</div>
    </div>${aside}</div>
    ${lead.length ? `<dl class="cs-facts">${lead.map(([k, label]) => `<div><dt>${topic(label)}</dt><dd>${esc(p[k])}</dd></div>`).join('')}</dl>` : ''}
    ${demo ? image : ''}
    ${sections.map(([key, label], idx) => `<section class="cs-story"><h2><small>${numbered(idx + 1)}</small>${esc(label)}</h2><div>${markdown(p[key])}</div></section>`).join('')}
    ${(demo || image) ? flow : ''}
    ${notes.length ? `<section class="cs-notes">${notes.map(([k, title]) => `<div><h2>${esc(title)}</h2>${markdown(p[k])}</div>`).join('')}</section>` : ''}
    ${c.pages && available(c,'roadmap') && c.roadmap?.some(x=>x.published) && ['bluetooth-mesh','share-and-drop'].includes(p.id)
       ? `<div class="cs-upcoming">${nav('/roadmap','Planned experiments ↗')}</div>` : ''}
    ${gallery.length ? `<section class="cs-gallery"><h2>${esc(c.copy?.projectGallery || 'Project gallery')}</h2>${gallery.map((url, i) => `<img src="${esc(url)}" alt="${esc(p.title)} — ${i + 1}" loading="lazy">`).join('')}</section>` : ''}
    ${next ? `<div class="cs-next">${topic('Next project')}${nav(projectURL(next), next.title + ' ↗')}</div>` : ''}
  </article>`;
}

// Carry the current case into the comparison without storing visitor state.
let compareFrom = '';
function compareRows(a, b) {
  const entries = [
    ['description', 'Overview'], ['role', 'Role'], ['version', 'Build'], ['date', 'Year / period'],
    ['stack', 'Tools & methods'], ['challenge', 'Problem'], ['architecture', 'Architecture'],
    ['storage', 'Storage'], ['security', 'Privacy & trust'], ['outcome', 'Outcome'],
    ['testing', 'What to test'], ['roadmap', 'Next step']
  ];
  return entries.filter(([key]) => a[key] || b[key]).map(([key, label]) =>
    `<div class="cs-row"><h2>${esc(label)}</h2>${[a, b].map(p => `<div>${markdown(p[key] || '—')}</div>`).join('')}</div>`
  ).join('') + `<div class="cs-row"><h2>Read on</h2>${[a, b].map(p => nav(projectURL(p), p.title + ' ↗')).join('')}</div>`;
}
export function comparisonPage(c) {
  const list = projects(c);
  const a = list.find(p => p.id === compareFrom) || list[0], b = list.find(p => p !== a);
  compareFrom = '';
  const selector = (label, current, other) =>
    `<label>${topic(label)}<select>${list.map(p => `<option value="${esc(p.id)}"${p === current ? ' selected' : ''}${p === other ? ' disabled' : ''}>${esc(p.title)}</option>`).join('')}</select></label>`;
  return `<section class="wrap cs-page"><div class="cs-top">${back(c)}${enabled(c, 'skillsEnabled') ? nav('/skills', 'Skills index ↗') : ''}</div>
    <h1>Compare projects</h1>
    ${a && b && enabled(c, 'comparisonEnabled') ? `<p class="cs-intro">Choose two projects to see how their requirements shaped the technical decisions.</p>
    <div class="cs-pair"><div class="cs-row">${topic('Side by side')}${selector('First project', a, b)}${selector('Second project', b, a)}</div>
    <div data-cs-results>${compareRows(a, b)}</div><span class="cs-announce" role="status"></span></div>`
    : '<p>Comparison requires two available projects.</p>'}</section>`;
}
function evidence(c) {
  const index = new Map();
  for (const p of projects(c)) {
    for (const title of tools(p.stack)) {
      const key = title.toLowerCase();
      if (!index.has(key)) index.set(key, {title, cases: new Set()});
      index.get(key).cases.add(p);
    }
  }
  return [...index.values()].sort((a, b) => b.cases.size - a.cases.size || a.title.localeCompare(b.title));
}
function evidenceRows(index, search = '') {
  const q = search.trim().toLowerCase();
  const rows = index.filter(({title, cases}) => [title, ...Array.from(cases, p => p.title)].some(t => t.toLowerCase().includes(q)));
  return `<p class="cs-count" role="status">${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}${rows.length ? '' : ' · Try a different tool or project name.'}</p>` +
    rows.map(({title, cases}) => `<div class="cs-evidence"><h2>${esc(title)}</h2><div>${Array.from(cases, p => nav(projectURL(p), p.title + ' ↗')).join('')}</div></div>`).join('');
}
export function skillsPage(c) {
  const index = evidence(c), groups = (c.skills || []).filter(g => g.published !== false && g.items);
  return `<section class="wrap cs-page">
    <div class="cs-top">${back(c)}${compareLink(c)}</div>
    <h1>Skills &amp; methods</h1>
    ${index.length ? `<div class="cs-find"><p class="cs-intro">Follow a tool or technique to the projects where I used it.</p>
      <label>${topic('Search this index')}<input type="search" data-cs-search maxlength="100" placeholder="Tool or project name"></label></div>
      <div data-cs-index>${evidenceRows(index)}</div>` : ''}
    ${groups.length ? `<section class="cs-groups">${topic('Skills by area')}${groups.map(g => `<div class="cs-evidence"><h2>${esc(g.title)}</h2><p>${esc(g.items)}</p></div>`).join('')}</section>` : ''}
    ${!index.length && !groups.length ? '<p>There are no published skills yet.</p>' : ''}
  </section>`;
}
export function mountCase(root, c, cleanup = []) {
  if (!root) return;
  const box = root.querySelector('[data-case-demo]');
  if (box && enabled(c, 'demosEnabled') && Object.hasOwn(demos, box.dataset.caseDemo)) {
    demos[box.dataset.caseDemo].mount(box, box.querySelector('.cs-status'), cleanup);
  }
  const link = root.querySelector('[data-cs-compare]');
  if (link) link.onclick = e => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) compareFrom = link.dataset.csCompare; };
  const pair = root.querySelector('.cs-pair');
  if (pair) {
    const choices = [...pair.querySelectorAll('select')], list = projects(c);
    pair.onchange = () => {
      const [a, b] = choices.map(sel => list.find(p => p.id === sel.value));
      if (!a || !b || a === b) return;
      for (const [i, sel] of choices.entries()) {
        for (const opt of sel.options) opt.disabled = opt.value === choices[1 - i].value;
      }
      pair.querySelector('[data-cs-results]').innerHTML = compareRows(a, b);
      pair.querySelector('[role=status]').textContent = 'Comparing ' + a.title + ' and ' + b.title;
    };
  }
  const input = root.querySelector('[data-cs-search]');
  if (input) {
    const index = evidence(c);
    input.oninput = () => { root.querySelector('[data-cs-index]').innerHTML = evidenceRows(index, input.value); };
  }
}
