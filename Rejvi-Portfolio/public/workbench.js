import {esc} from './shared.js';

// A trace executes the same small, fixed functions shown on screen.
// Project copy and visitor input are never treated as executable code.
const traces = {
 'share-and-drop': ['Can the receiver finish?', [['Small file',4],['Large file',12]], [
  [mb=>mb/2, 'At a model rate of 2 MB/s, divide file size by transfer rate to get seconds.'],
  [seconds=>seconds<=2, 'The host stays open for two seconds. Completion at the deadline counts.'],
  [finished=>finished?'Downloaded':'Interrupted', 'Keep only a complete file when the sender closes the session.']
 ]],
 'bluetooth-mesh': ['Where does a packet stop?', [['One hop',1],['Three hops',3]], [
  [limit=>Math.max(0,limit), 'Start with a non-negative hop budget.'],
  [hops=>['Sender','Relay A','Relay B','Receiver'].slice(0,hops+1), 'Each link consumes one hop. Include the original sender.'],
  [route=>route[route.length-1], 'Read the last reachable phone in this four-device example.']
 ]],
 'sr-browser': ['Which tab stays active?', [['Close first',0],['Close last',2]], [
  [closed=>['Docs','Notes','Lab'].filter((_,i)=>i!==closed), 'Close one of three sample tabs by position.'],
  [tabs=>tabs.slice(-1), 'Choose the last remaining tab in this simple policy.'],
  [last=>last[0]||'New tab', 'Show a fresh page if every tab has been closed.']
 ]],
 linkverse: ['Has a message arrived twice?', [['Repeat',[5,6,5]],['In order',[5,6,7]]], [
  [incoming=>[...new Set(incoming)], 'Deduplicate sample message IDs while retaining insertion order.'],
  [ids=>ids.filter(id=>id>5), 'The recipient has already read through ID 5.'],
  [unread=>unread.length, 'Count unique unread messages for the conversation badge.']
 ]],
 'sr-cloud': ['What is visible in the folder?', [['Trash a note',true],['Restore it',false]], [
  [trash=>[{file:'Note',trash},{file:'Photo',trash:false}], 'Represent a move to the recycle bin with a flag.'],
  [items=>items.filter(item=>!item.trash), 'Keep active entries for the folder view. Both records still exist.'],
  [active=>active.map(item=>item.file), 'Read only the labels needed by the view.']
 ]],
 orbitpay: ['Can a transfer settle?', [['Small transfer',250],['Over budget',1200]], [
  [cents=>1000-cents, 'Use integer cents to subtract a transfer from a sample balance of 10.00.'],
  [remaining=>remaining>=0?remaining:null, 'Reject a negative balance in this sandbox.'],
  [balance=>balance===null?'Rejected':(balance/100).toFixed(2), 'Format the approved balance for display. No money moves.']
 ]],
 pricepulse: ['Which offer fits the radius?', [['Nearby',2],['Wider search',5]], [
  [km=>[[1,5.2],[3,4.8],[4,5.5]].filter(pair=>pair[0]<=km), 'Read sample distance and price pairs. Exclude stores outside the selected radius.'],
  [nearby=>nearby.map(pair=>pair[1]), 'Extract the comparable prices for one item.'],
  [prices=>prices.length?Math.min(...prices):null, 'Find the lowest price or report an empty set.']
 ]],
 remember: ['Is a reminder due today?', [['One week',7],['Tomorrow',1]], [
  [days=>[7,3,1,0].filter(lead=>lead===days), 'Find a matching reminder offset before the event.'],
  [matches=>matches.map(d=>d===1?'Tomorrow':d+' days left'), 'Use a short message for the day before the event.'],
  [notes=>notes[0]||'No alert', 'Return the matching text without sending a notification.']
 ]],
 'sr-update-center': ['Is there a compatible update?', [['Installed build 8',8],['Installed build 12',12]], [
  [installed=>[7,10,12].filter(version=>version>installed), 'Compare integer build numbers from one release channel.'],
  [newer=>newer.slice(-1), 'The example release list is sorted in ascending order.'],
  [latest=>latest[0]||'Up to date', 'Show the newest compatible build or keep the current installation.']
 ]],
 'voice-assistant': ['How does a command become an action?', [['Greeting',' Hello '],['Fallback','New note']], [
  [text=>text.trim().toLowerCase(), 'Normalize a sample transcript, including the extra spaces.'],
  [phrase=>phrase==='hello'?'greet':'unknown', 'Classify one phrase with a simple rule.'],
  [intent=>intent==='greet'?'Hello.':'Could you rephrase?', 'Select a reply locally. No microphone or language model is involved.']
 ]]
};
const fallback=['What reaches the work page?', [['One draft',false],['Both published',true]], [
 [published=>[{id:1,published:true},{id:2,published}], 'Prepare two small example records.'],
 [rows=>rows.filter(row=>row.published), 'Keep only entries marked for publication.'],
 [visible=>visible.map(row=>row.id), 'Return the project identifiers available in this example.']
]];
export function mountCode(root,c,p){
 const [title,scenarios,steps]=Object.hasOwn(traces,p.id)?traces[p.id]:fallback;
 root.innerHTML=`<div class="ex-code" translate="no">
   <div class="ex-code-list"><div class="ex-kicker">JavaScript · Executable example</div>
    <h3>${esc(title)}</h3>
    <div class="ex-code-steps">${steps.map(([fn],i)=>`<button type="button" data-line="${i}"><span>0${i+1}</span><code>${esc(fn.toString().replaceAll('=>',' => '))}</code></button>`).join('')}</div>
    <p>Each line takes the previous result as input. Choose any line to inspect it.</p>
   </div>
   <div class="ex-trace"><label>Sample input<select>${scenarios.map(([label],i)=>`<option value="${i}">${esc(label)}</option>`).join('')}</select></label>
    <div class="ex-inspect" aria-live="polite" aria-atomic="true"></div>
    <div class="ex-step-actions"><button type="button" data-prev-line>← Back</button><button type="button" class="button primary" data-step></button></div>
   </div></div>`;
 const select=root.querySelector('select'),output=root.querySelector('.ex-inspect');
 const lines=Array.from(root.querySelectorAll('[data-line]')),next=root.querySelector('[data-step]'),back=root.querySelector('[data-prev-line]');
 let current=0;
 function show(n){
   current=n;
   let value=scenarios[select.selectedIndex][1];
   for(let i=0;i<n;i++)value=steps[i][0](value);
   const result=steps[n][0](value);
   lines.forEach((line,i)=>line.setAttribute('aria-pressed',String(i===n)));
   output.innerHTML=`<div class="ex-kicker">Step ${n+1} of ${steps.length}</div><p>${esc(steps[n][1])}</p>
     <dl>${[['Input',value],['Result',result]].map(([key,v])=>`<div><dt>${key}</dt><dd><code>${esc(JSON.stringify(v))}</code></dd></div>`).join('')}</dl>`;
   back.disabled=n===0;
   next.textContent=n===steps.length-1?'Start again ↻':'Next step →';
 }
 select.onchange=()=>show(0);
 lines.forEach((line,i)=>line.onclick=()=>show(i));
 next.onclick=()=>show((current+1)%steps.length);
 back.onclick=()=>show(Math.max(0,current-1));
 show(0);
}

// Exact terms plus a small, visible vocabulary. No rating, tracking or remote inference.
const aliases=new Map(Object.entries({
 'javascript':['js','vanilla js'], 'node js':['nodejs','node'], 'google sign in':['google login','google authentication'],
 'qr codes':['qr','qr code'], 'peer to peer networking':['p2p','peer to peer'], 'css':['css3'], 'html':['html5'],
 'gemini api':['gemini'], 'google sheets':['sheets'], 'microsoft excel':['excel'], 'custom webhooks':['webhook','webhooks'],
 'scheduling':['scheduler'], 'google apps script':['apps script'], 'geolocation':['geo location'],
 'speech input':['voice input'], 'content filtering':['ad blocking'], 'transaction tracking':['transactions']
}));
const unlisted=['Python','React','TypeScript','Java','Kotlin','Swift','Docker','AWS','Kubernetes','Go','PostgreSQL','MySQL','Rust','PHP','C++','GraphQL','Redis','Flutter','Django','Figma','Vue','MongoDB','Next.js','WebRTC','Firebase','Git','CI/CD','SQL'];
const normalized=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu,' ').trim();
function buildIndex(c){
 const index=new Map();
 function collect(text,source){
   for(const label of String(text||'').split(',').map(x=>x.trim()).filter(x=>x&&x.length<=96)){
     const key=normalized(label);if(!key)continue;
     if(!index.has(key))index.set(key,{key,label,projects:new Set(),skill:false});
     if(source)index.get(key).projects.add(source);
     else index.get(key).skill=true;
   }
 }
 for(const p of c.projects)if(p.published===true)collect(p.stack,p);
 if(c.site.skillsEnabled!==false)for(const item of c.skills||[])collect(item.items);
 return index;
}
export function matchDescription(c,source){
 const vocabulary=buildIndex(c);
 const text=' '+normalized(source.slice(0,6000))+' ';
 const hasTerm=term=>text.includes(' '+term+' ');
 const hits=[],skills=[],scores=new Map();
 for(const item of vocabulary.values()){
   if(![item.key,...(aliases.get(item.key)||[])].some(hasTerm))continue;
   hits.push(item.label);
   if(item.skill&&!item.projects.size)skills.push(item.label);
   for(const p of item.projects){
     if(!scores.has(p))scores.set(p,[]);
     scores.get(p).push(item.label);
   }
 }
 const other=unlisted.filter(label=>{const term=normalized(label);return hasTerm(term)&&!vocabulary.has(term);});
 return {hits,skills,other,results:[...scores].sort((a,b)=>b[1].length-a[1].length)};
}
export function mountMatcher(root,c){
 const samples=['Build a mobile app for Android with Google login, QR codes and Supabase.','Develop a web dashboard in JavaScript and Node.js using SQLite, HTML and CSS.'];
 root.innerHTML=`<div class="ex-match-editor"><label for="ex-job">Job description or skills</label>
 <textarea id="ex-job" maxlength="6000" rows="4" placeholder="Paste a role description or list the skills you need…" autocomplete="off" spellcheck="false"></textarea>
 <div class="ex-samples"><span>Try a sample</span><button type="button">Mobile</button><button type="button">Web</button></div>
 <div class="ex-step-actions"><button type="button" class="button primary" data-match>Find projects →</button><button type="button" data-clear>Clear</button></div>
 <p>Text stays in this tab. Matching uses listed skills, project tools and common aliases.</p></div>
 <div class="ex-results" role="region" aria-label="Matching projects" aria-live="polite" aria-atomic="true"></div>`;
 const field=root.querySelector('textarea'),out=root.querySelector('.ex-results');
 const empty=()=>{out.innerHTML='<div class="ex-kicker">Project evidence</div><p>See which published projects use the tools in a job description.</p>';};
 const render=()=>{
   if(!field.value.trim()){empty();field.focus();return;}
   const {hits,skills,other,results}=matchDescription(c,field.value);
   const list=results.map(([project,terms])=>`<a href="/projects/${esc(project.id)}" data-route>
       <strong>${esc(project.title)} ↗</strong><span>${esc(terms.join(' · '))}</span></a>`).join('');
   out.innerHTML=`<div class="ex-kicker">${hits.length} matching ${hits.length===1?'skill':'skills'} · ${results.length} ${results.length===1?'project':'projects'}</div>
     ${list||'<p>No matching project tools found. Try a specific technology or another term.</p>'}
     ${skills.length?`<p><strong>Also listed in Skills</strong><br>${esc(skills.join(', '))}</p>`:''}
     ${other.length?`<p><strong>No listed evidence for</strong><br>${esc(other.join(', '))}</p>`:''}`;
 };
 field.oninput=empty;
 field.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();render();}};
 root.querySelectorAll('.ex-samples button').forEach((b,i)=>b.onclick=()=>{field.value=samples[i];render();});
 root.querySelector('[data-match]').onclick=render;
 root.querySelector('[data-clear]').onclick=()=>{field.value='';empty();field.focus();};
 empty();
}
