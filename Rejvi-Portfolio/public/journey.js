import {esc} from './shared.js';

// Each annotation belongs to a particular published diagram. An edited diagram
// automatically uses its own labels and case notes instead of old annotations.
const cases = {
  'share-and-drop': {
    path: 'Host tab → QR invitation → Peer connection → Receiver',
    steps: [
      'The sender selects files in a browser tab and decides when the session ends.',
      'Each receiving phone scans the same invitation to join the open session.',
      'The sender keeps the tab open while each peer requests its files.',
      'A completed download stays on the receiving device after the host closes the session.'
    ],
    choices: [
      ['Keep files with the host', 'The sender can end access by closing the tab.', 'A transfer that is still in progress can stop when the sender leaves.'],
      ['Reuse one invitation', 'Several receivers can join without restarting the session.', 'Anyone who can see the invitation could try to join while it is active.']
    ]
  },
  'bluetooth-mesh': {
    path: 'Sender → Nearby relay → Next relay → Recipient',
    steps: [
      'A message starts with an identifier and a limit on how many times it can travel between phones.',
      'A nearby phone checks the identifier against its recent history before forwarding.',
      'Each relay reduces the remaining hop count. A packet with no hops left cannot travel farther.',
      'Delivery depends on whether a chain of nearby phones reaches the recipient within the hop limit.'
    ],
    choices: [
      ['Limit relay hops', 'A packet cannot circulate indefinitely through a group of nearby devices.', 'A smaller budget can leave a reachable phone just outside the delivery path.'],
      ['Keep 100 recent IDs', 'A bounded list lets each relay recognise duplicate messages with a fixed amount of history.', 'A very old identifier can be seen again after it leaves the cache.']
    ]
  },
  'sr-browser': {
    path: 'Open tabs → Local group → Selected link → Second device',
    steps: [
      'Open pages make up the working session on the first device.',
      'A group keeps related pages together on that device.',
      'The user chooses one page address to send. Its query parameters travel with it.',
      'The other device opens that address in its own browsing session.'
    ],
    choices: [
      ['Group tabs locally', 'A lecture and its references can stay together on the device where the work started.', 'The group arrangement does not automatically follow a single shared link.'],
      ['Send a single address', 'The user controls exactly which page is shared.', 'The address may contain private details. The recipient may also need to sign in separately.']
    ]
  },
  linkverse: {
    path: 'Android client → Messaging service → Chat records → Web companion',
    steps: [
      'Sign-in and approval of a companion screen start on the phone.',
      'Text, replies and attachment handling have separate responsibilities.',
      'Turso stores chat and account records. Supabase holds image and voice attachments.',
      'A web screen joins after the user pairs it with the phone by QR code.'
    ],
    choices: [
      ['Separate text and media', 'A reply can point to a message while its attachment is still loading.', 'A retry needs to distinguish a missing attachment from a missing message.'],
      ['Pair from the phone', 'The user must take an explicit action to connect another screen.', 'Each paired device becomes another place where a conversation can be read.']
    ]
  },
  'sr-cloud': {
    path: 'File picker → Folder mapping → Telegram channel → File index',
    steps: [
      'The user chooses the files to import from the device.',
      'Each folder maps to a channel in the connected account.',
      'The channel holds the files for that folder.',
      'The file list provides a folder view so the user can find an item without scrolling through a chat.'
    ],
    choices: [
      ['Map folders to channels', 'The storage boundary matches the folder a user opens.', 'Access depends on the connected account and availability of the channel.'],
      ['Provide a recycle bin', 'An accidental removal has a recovery path.', 'Files already downloaded onto another device remain outside the bin.']
    ]
  },
  orbitpay: {
    path: 'Test amount → Balance check → Paired entries → Updated totals',
    steps: [
      'The sandbox uses fictional credits in whole units.',
      'A transfer needs a positive amount within the available balance.',
      'Each debit has an equal credit on the other side of the ledger.',
      'The combined balance stays constant after a valid transfer. A rejected transfer leaves both amounts unchanged.'
    ],
    choices: [
      ['Pair every debit and credit', 'The two balances have a simple invariant. Their sum must stay the same.', 'A repeated request still needs a separate way to detect duplication.'],
      ['Keep the example in memory', 'A visitor can test a transfer without a bank connection or an account.', 'The example ledger resets when the visitor leaves the page.']
    ]
  },
  pricepulse: {
    path: 'Price observations → Product matching → Nearby shops → Comparison',
    steps: [
      'Each observation ties a price to a particular product, shop and time.',
      'Matching needs to account for different names and pack sizes.',
      'A location filter narrows the list to shops in the selected area.',
      'Recent observations and price history give context to the comparison.'
    ],
    choices: [
      ['Keep dated observations', 'A price can be interpreted alongside its history and the shop that reported it.', 'An old observation can be misleading if the date is overlooked.'],
      ['Narrow results by area', 'A nearby offer can be more useful than a cheaper option far away.', 'A smaller search area can leave few comparable observations.']
    ]
  },
  remember: {
    path: 'Saved occasion → Scheduled check → Due reminder → Device',
    steps: [
      'An occasion belongs to an account, so multiple devices can consult the same date.',
      'A scheduled Apps Script task checks the calendar independently of the phone.',
      'The reminder windows cover seven, three and one day before an occasion, plus the day itself.',
      'The device still needs permission to display a notification.'
    ],
    choices: [
      ['Schedule a central check', 'The calendar can be checked while the app is closed.', 'A scheduled reminder alone cannot establish whether the phone displayed it.'],
      ['Share dates across devices', 'A user can consult the same occasions on multiple devices.', 'Notification previews can expose names and dates on a shared screen.']
    ]
  },
  'sr-update-center': {
    path: 'Installed version → App catalogue → Platform match → Release details',
    steps: [
      'The installed version identifies the build already on the device.',
      'The catalogue groups release information by application.',
      'The target platform determines which release is relevant.',
      'Release details let the user review a build before retrieving its package.'
    ],
    choices: [
      ['Group releases by platform', 'Similar filenames can belong to incompatible builds of the same app.', 'A release can be available for one platform while another has no update.'],
      ['Separate checking from download', 'The installed version can be compared before retrieving a package.', 'A higher version number alone cannot establish whether a package is trustworthy.']
    ]
  },
  'voice-assistant': {
    path: 'Speech input → Turn context → Gemini request → Spoken reply',
    steps: [
      'The design begins with a spoken question. This illustration uses preset text.',
      'The current topic gives a short follow-up question its meaning.',
      'The design passes the question and relevant context to the model. This view makes no model request.',
      'The response is the basis of the spoken reply in the proposed interaction.'
    ],
    choices: [
      ['Keep turn context', 'A short follow-up can refer to the task discussed in the previous turn.', 'Changing topics requires a clear way to stop carrying forward old context.'],
      ['Use preset text in the demo', 'A visitor can explore the conversation without microphone access.', 'The illustration cannot measure speech recognition or voice quality.']
    ]
  },
  portfolio: {
    path: 'Editor → Node.js service → Stored content → Public pages',
    steps: [
      'The authenticated editor prepares drafts, media and changes to the site.',
      'The service checks editing requests before accepting changes.',
      'The application supports local SQLite and a Supabase-backed deployment.',
      'The public interface reads published records without requiring storage credentials.'
    ],
    choices: [
      ['Separate reading and editing', 'A visitor can read published work while the owner prepares a draft.', 'The preview and public site must apply consistent visibility rules.'],
      ['Support two storage modes', 'The same project can run locally and on a hosted service.', 'Interrupted saves and restarts need testing in each environment.']
    ]
  }
};

const number = n => String(n).padStart(2,'0');
const splitPath = text => String(text || '').split(/\s*(?:→|->)\s*/).map(x=>x.trim()).filter(Boolean);
function notesFor(p){
  if(!Object.hasOwn(cases,p.id))return;
  const notes=cases[p.id];
  if(splitPath(p.architecture).join(' → ')===notes.path)return notes;
}
function entries(text,n){
  return String(text||'').split(/\r?\n/).map(line=>line.split('|').map(x=>x.trim()))
    .filter(row=>row.length>=n&&row.slice(0,n).every(Boolean))
    .map(row=>[...row.slice(0,n-1),row.slice(n-1).join(' | ')]);
}
const icon = (path,size=24)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const prevIcon=icon('M20 12H4m7-7-7 7 7 7',18),nextIcon=icon('M4 12h16m-7-7 7 7-7 7',18);
const stamp = text => `<span class="jn-stamp">${esc(text)}</span>`;
const note = text => text ? `<p class="jn-prose">${esc(text)}</p>` : '';
function stageIcon(i,count){
  if(i===0)return icon('M3 5h18v12H3zM8 21h8M12 17v4M7 9l3 2-3 2m6 0h4');
  if(i===count-1)return icon('M5 3h14v18H5zM8 11l3 3 5-6M10 18h4');
  return i%2 ? icon('M12 2l10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6') :
    icon('M2 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0M16 6a3 3 0 1 0 6 0 3 3 0 0 0-6 0M10 18a3 3 0 1 0 6 0 3 3 0 0 0-6 0M8 8l8-2M7 11l4 5m4 0 3-7');
}

// Use native buttons throughout. The same controls are available to keyboard
// users, with arrow keys for quick movement inside a path or a list of notes.
function mount(root,cleanup,kind,group,rows,render,initial=0){
  if(!rows.length){root.innerHTML=note('No project notes have been published here yet.');return;}
  const flow=kind==='flow',long=flow&&rows.length>4;
  const pager = rows.length>1 ? `<div class="jn-pager"><button type="button" aria-label="Previous entry">${prevIcon}</button><button type="button" aria-label="Next entry">${nextIcon}</button></div>` : '';
  root.innerHTML=`<div class="jn-board jn-${kind}${long?' jn-long':''}">
    <div class="jn-choices" role="group" aria-label="${esc(group)}">${rows.map(([title],i)=>
     `<button type="button" class="jn-select"><span class="jn-symbol" aria-hidden="true">${flow?stageIcon(i,rows.length):number(i+1)}</span><span>${esc(title)}</span></button>`).join('')}</div>
    <div class="jn-detail"><div class="jn-top"><span class="jn-stamp"></span>${pager}</div><div class="jn-read" aria-live="polite" aria-atomic="true"></div></div>
  </div>`;
  const choices=[...root.querySelectorAll('.jn-select')], [prev,next]=root.querySelectorAll('.jn-pager button');
  const output=root.querySelector('.jn-read');
  const controller=new AbortController(),opts={signal:controller.signal};
  cleanup.push(()=>controller.abort());
  let current=initial;
  function show(index){
    current=(index+rows.length)%rows.length;
    choices.forEach((btn,i)=>{
      btn.setAttribute('aria-pressed',String(i===current));
      btn.classList.toggle('jn-past',i<current);
    });
    root.querySelector('.jn-top .jn-stamp').textContent=`${group}   ${number(current+1)} / ${number(rows.length)}`;
    output.innerHTML=render(rows[current],current);
  }
  choices.forEach((btn,i)=>{
    btn.addEventListener('click',()=>show(i),opts);
    btn.addEventListener('keydown',e=>{
      const target={ArrowLeft:i-1,ArrowUp:i-1,ArrowRight:i+1,ArrowDown:i+1,Home:0,End:rows.length-1}[e.key];
      if(!Number.isInteger(target))return;
      e.preventDefault();e.stopPropagation();show(target);choices[current].focus();
    },opts);
  });
  prev?.addEventListener('click',()=>show(current-1),opts);
  next?.addEventListener('click',()=>show(current+1),opts);
  show(initial);
}

export function mountArchitecture(root,c,p,cleanup){
  const nodes=splitPath(p.architecture);
  const annotations=notesFor(p)?.steps;
  const rows=nodes.map((name,i)=>[name,annotations?.[i]]);
  if(!rows.length&&p.approach)rows.push(['Approach',p.approach]);
  mount(root,cleanup,'flow','Step',rows,([title,text],i)=>{
    const previous=nodes[i-1], next=nodes[i+1];
    const context = text || (i===0?p.approach:i===nodes.length-1?p.outcome:'');
    return `<h3>${esc(title)}</h3>${note(context)}
      ${previous||next?`<dl class="jn-path">${previous?`<div><dt>From</dt><dd>${esc(previous)}</dd></div>`:''}${next?`<div><dt>To</dt><dd>${esc(next)}</dd></div>`:''}</dl>`:''}`;
  });
}
export function mountEvolution(root,c,p,cleanup){
  let rows=entries(p.evolution,2),initial=0;
  if(!rows.length){
    const label=[p.version,p.date].filter(Boolean).join(' · ')||'Current build';
    rows=[['Starting point',p.challenge||p.description],['Design',p.approach],['Timeline',p.timeline],
      [label,p.outcome||p.version],['Next step',p.roadmap,'Planned']].filter(row=>row[1]);
    initial=Math.max(0,rows.findIndex(([title])=>title===label));
  }
  mount(root,cleanup,'history','Stage',rows,([title,text,status])=>
    `<h3>${esc(title)}</h3>${status?stamp(status):''}${note(text)}`,initial);
}
export function mountDecisions(root,c,p,cleanup){
  const custom=entries(p.decisions,3);
  let rows=custom.length?custom:notesFor(p)?.choices;
  if(!rows)rows=[['Implementation',p.approach||p.description,p.outcome],['Storage',p.storage,p.security]].filter(row=>row[1]);
  mount(root,cleanup,'log','Decision',rows,([title,why,cost])=>
    `<h3>${esc(title)}</h3><div class="jn-reasons"><div>${stamp('Rationale')}${note(why)}</div>${cost?`<div>${stamp('Trade-off')}${note(cost)}</div>`:''}</div>
    ${p.testing?`<details><summary>How to check this design</summary>${note(p.testing)}</details>`:''}`);
}
