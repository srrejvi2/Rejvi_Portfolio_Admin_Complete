import {esc} from './shared.js';

// Small, offline models. Nothing typed or tapped here is sent to the project.
const deviceScenarios = new Map([
 ['share-and-drop', {
   icon:'M12 15V3m-5 5 5-5 5 5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6',
   title:'A handoff between devices',hint:'Choose a sample file on the phone. Close the host tab during the transfer to see which downloads survive.',
   label:'Transfer at 2 MB/s', choices:[['Sketch.svg','1 MB'],['Notes.pdf','4 MB'],['Demo.mov','12 MB']],
   action:'Close host at 2 s',state:i=>['0.5 seconds','2 seconds','6 seconds'][i],
   run:i=>i===2?['Interrupted','The host closed after 4 of 12 MB. The phone still needs the sender for the remaining 8 MB.']:['Downloaded','The phone finished receiving '+[1,4][i]+' MB by the time the session ended. Closing the host leaves this copy intact.']
 }],
 ['bluetooth-mesh',{
   icon:'M4 9V5h4v4zM16 19v-4h4v4zM8 7h10v5m-3-3 3 3 3-3M6 12v5h7m-3-3 3 3-3 3',
   title:'How far can a message go?',hint:'Two relay phones sit between the sender and the recipient. Choose a hop limit, then follow one packet across the chain.',
   label:'Hop limit',choices:[['One hop','01'],['Two hops','02'],['Three hops','03']],
   action:'Send packet',state:()=> 'Three links',
   run:i=>[['First relay','The first hop reaches relay A. With no hops left, A stops forwarding.'],['Second relay','Relay B receives the message via A. It needs one more hop to reach the recipient.'],['Delivered','The packet passes through A and B before reaching the recipient on the third hop.']][i]
 }],
 ['sr-browser',{
   icon:'M3 5h13v13H3zM3 9h13m-8 0v9M18 13h4m-2-2 2 2-2 2M12 21h9v-4',
   title:'Continue on a second screen',hint:'Choose a tab from the study group and send its link to a desktop. The other tabs stay open on the phone.',
   label:'Study group',choices:[['Operating systems','01'],['Networks','02'],['Databases','03']],
   action:'Send to desktop',state:()=> '3 open tabs',
   run:i=>['Link sent','The desktop opens “'+['Operating systems','Networks','Databases'][i]+'”. The phone keeps the tab group and its browsing session.']
 }],
 ['linkverse',{
   icon:'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',
   title:'Reply across screens',hint:'A phone has a paired web companion. Try replying to the same message under three different connection conditions.',
   label:'Companion state',choices:[['Connected','Live'],['Loading photo','Wait'],['Offline','Paused']],
   action:'Reply from phone',state:()=> '“See you at 4?”',
   run:i=>i===2?['On phone','The reply stays on the phone until the web companion reconnects.']:['“Yes, see you!”','The web view shows the reply below its original message.'+(i===1?' The photo can finish loading separately.':'')]
 }],
 ['sr-cloud',{
   icon:'M3 7V5h7l3 3h8v12H3zM8 14h8m-5-3-3 3 3 3',
   title:'Recover a file',hint:'Select a file in the recycle bin. The Projects folder already contains a file called Notes.pdf. See how this model handles the conflict.',
   label:'Recycle bin',choices:[['Notes.pdf','PDF'],['Flow.svg','SVG'],['Demo.mov','MOV']],
   action:'Restore to Projects',state:()=> '3 files',
   run:i=>i===0?['Name conflict','The model pauses the restore so the existing Notes.pdf stays untouched.']:['Restored','The selected item is back in Projects. Two files remain in the bin.']
 }],
 ['orbitpay',{
   icon:'M3 5h15v4M3 5v15h17v-5M3 9h18v6h-7V9m3 3h1',
   title:'Balance the ledger',hint:'Account A holds 80 fictional credits and B holds 20. Choose an amount to move from A to B and compare the totals.',
   label:'A to B · Demo credits',choices:[['Transfer 25','25'],['Full balance','80'],['Over balance','90']],
   action:'Test transfer',state:()=> '80 + 20',
   run:i=>{const n=[25,80,90][i];return n>80?['Declined','The requested amount exceeds the available credits. A still has 80 and B has 20.']:[(80-n)+' + '+(20+n),'A debits '+n+' credits and B receives '+n+'. The combined balance stays at 100.'];}
 }],
 ['pricepulse',{
   icon:'M5 11a7 7 0 1 1 14 0q0 4-7 11-7-7-7-11zm5-1a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
   title:'Compare nearby listings',hint:'Two sample shops sell the same pack of coffee. Shop A is 600 m away and B is 2 km away. Set a walking radius to compare prices.',
   label:'Search radius',choices:[['Nearby','0.5 km'],['Short walk','1 km'],['Wider search','3 km']],
   action:'Compare prices',state:()=> 'Coffee · 250 g',
   run:i=>[['No shops','Neither sample listing falls inside the selected radius.'],['A · RM 18','Only shop A is within a kilometre.'],['B · RM 16','Shop B costs RM 2 less than shop A and adds 1.4 km to the trip.']][i]
 }],
 ['remember',{
   icon:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4m-8 8 3 3 5-5',
   title:'Check a reminder window',hint:'A sample birthday falls on 1 January. The schedule checks seven, three and one day ahead, plus the day itself.',
   label:'Check date',choices:[['25 December','7 days'],['30 December','2 days'],['31 December','1 day']],
   action:'Run schedule',state:()=> '1 January',
   run:i=>i===1?['No alert','The next reminder is due tomorrow, one day before the birthday.']:['Reminder due','The check matches the '+(i===0?'seven-day':'one-day')+' window across the year boundary.']
 }],
 ['sr-update-center',{
   icon:'M4 10a8 8 0 0 1 15-2l1 2m0-6v6h-6m6 4a8 8 0 0 1-15 2l-1-2m0 6v-6h6',
   title:'Find the matching build',hint:'The sample catalogue lists Android version 2.1. Choose an installed build and check its platform and version.',
   label:'Installed build',choices:[['Android','2.0'],['Android','2.1'],['Windows','2.0']],
   action:'Check version',state:()=> 'Android 2.1',
   run:i=>[['Update found','The Android build is one release behind. The model only checks for updates.'],['Up to date','The installed Android version matches the catalogue.'],['No match','The listed package targets Android. Windows needs its own release.']][i]
 }],
 ['voice-assistant',{
   icon:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8',
   title:'A follow-up in context',hint:'Choose what the previous question was about, then ask “How far?” This scripted example works without a microphone.',
   label:'Previous topic',choices:[['Library','Walk'],['Museum','Walk'],['Clear context','Reset']],
   action:'Ask “How far?”',state:()=> 'Next turn',
   run:i=>[['“About 1 km.”','The sample reply uses the library as the destination.'],['“About 3 km.”','The sample reply now refers to the museum.'],['“To where?”','With no earlier destination, the assistant needs a clarification.']][i]
 }],
 ['portfolio',{
   icon:'M3 4h18v16H3zM3 9h18M7 6.5h1m-1 7h10m-10 3h5',
   title:'Trace a headline edit',hint:'Change a sample headline from “Hello” to “Welcome”. Choose the outcome of the save and check the public view.',
   label:'Editor state',choices:[['Draft','Private'],['Saved','Published'],['Interrupted','Retry']],
   action:'Check public view',state:()=> '“Welcome”',
   run:i=>i===1?['“Welcome”','The save succeeds and the new headline is visible to readers.']:['“Hello”',i===0?'The draft is private. Readers see the last published headline.':'The last completed save remains visible while the editor retries.']
 }]
]);

function projectReader(p) {
 const notes=[['Overview',p.description],['Approach',p.approach],['Outcome',p.outcome]].filter(([,value])=>value);
 if(!notes.length)notes.push(['Project',p.title]);
 return {icon:'M6 3h12v18H6zM9 8h6m-6 4h6m-6 4h4',title:'Read the project notes',hint:'Select a section on the phone to open the corresponding project note.',label:'Case study',choices:notes.map(([name],i)=>[name,'0'+(i+1)]),action:'Open section',state:()=> 'Project notes',run:i=>[notes[i][0],notes[i][1]]};
}

export function mountDevice(root,c,p,cleanup){
 const d=deviceScenarios.get(p.id)||projectReader(p);
 const svg=path=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
 root.innerHTML=`<div class="dv-layout">
   <div class="dv-stage" tabindex="0" role="group" aria-label="3D device. Drag horizontally or use arrow keys to rotate. Home returns to the front.">
    <div class="dv-phone"><div class="dv-back" aria-hidden="true"></div><div class="dv-edge" aria-hidden="true"></div>
     <div class="dv-glass"><div class="dv-display" translate="no">
      <div class="dv-bar" aria-hidden="true"><span>9:41</span><b></b>${svg('M3 8h16v9H3zM22 11v3M6 11v3m3-3v3m3-3v3m3-3v3')}</div>
      <strong class="dv-brand">${esc(p.title)}</strong>
      <div class="dv-emblem">${svg(d.icon)}</div>
      <strong class="dv-value"></strong>
      <div class="dv-caption">${esc(d.label)}</div>
      <div class="dv-options" role="group" aria-label="${esc(d.label)}">${d.choices.map(([name,detail],i)=>`<button type="button" class="dv-choice" data-dv-pick="${i}" aria-pressed="false"><span>${esc(name)}</span><small>${esc(detail)}</small></button>`).join('')}</div>
      <button class="dv-run" type="button"></button>
     </div></div>
    </div>
   </div>
   <div class="dv-guide">
    <div class="dv-caption">Device simulation</div>
    <h3>${esc(d.title)}</h3><p>${esc(d.hint)}</p>
    <div class="dv-result" role="status" aria-live="polite"></div>
    <div class="dv-controls"><button type="button" data-dv-turn="-1" aria-label="Rotate device left">${svg('M19 17a8 8 0 1 0-14-7m-2-5 2 5 5-2')}</button>
     <button type="button" data-dv-turn="1" aria-label="Rotate device right">${svg('M5 17a8 8 0 1 1 14-7m2-5-2 5-5-2')}</button>
     <button type="button" class="dv-reset">Reset demo</button></div>
    <small>Drag the phone or use the arrow keys. This simulation runs locally.</small>
   </div>
  </div>`;
 const el=s=>root.querySelector(s);
 const stage=el('.dv-stage'),phone=el('.dv-phone'),status=el('.dv-result'),value=el('.dv-value'),run=el('.dv-run');
 const picks=[...root.querySelectorAll('.dv-choice')];
 let selected=0,done=false,yaw=0,pitch=0,drag;
 const render=()=>{
   const result=done?d.run(selected):null;
   picks.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
   value.textContent=result?result[0]:d.state(selected);
   status.textContent=result?result[1]:d.choices[selected][0]+' selected. Tap “'+d.action+'” on the phone.';
   run.textContent=done?'Try again':d.action;
 };
 const tilt=(y,x=0)=>{
   yaw=Math.min(48,Math.max(-48,y));pitch=Math.min(13,Math.max(-13,x));
   phone.style.transform='rotateX('+pitch+'deg) rotateY('+yaw+'deg)';
 };
 const ac=new AbortController(),on=(node,name,fn)=>node.addEventListener(name,fn,{signal:ac.signal});
 cleanup.push(()=>ac.abort());
 picks.forEach((b,i)=>on(b,'click',()=>{done=false;selected=i;render();}));
 on(run,'click',()=>{done=!done;render();});
 on(el('.dv-reset'),'click',()=>{done=false;selected=0;tilt(0);render();});
 root.querySelectorAll('[data-dv-turn]').forEach(b=>on(b,'click',()=>tilt(yaw+Number(b.dataset.dvTurn)*15)));
 on(stage,'keydown',e=>{
   if(e.target!==stage)return;
   if(e.key==='Home')tilt(0);
   else if(e.key==='ArrowLeft'||e.key==='ArrowRight')tilt(yaw+(e.key==='ArrowRight'?10:-10),pitch);
   else if(e.key==='ArrowUp'||e.key==='ArrowDown')tilt(yaw,pitch+(e.key==='ArrowUp'?5:-5));
   else return;
   e.preventDefault();
 });
 on(stage,'pointerdown',e=>{
   if(!e.isPrimary||e.button!==0||e.target.closest('button'))return;
   stage.setPointerCapture(e.pointerId);stage.classList.add('dv-grab');
   drag={x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId};
 });
 on(stage,'pointermove',e=>{if(drag?.id===e.pointerId)tilt(drag.yaw+(e.clientX-drag.x)*.35,drag.pitch-(e.clientY-drag.y)*.15);});
 on(stage,'lostpointercapture',()=>{drag=null;stage.classList.remove('dv-grab');});
 tilt(-13,3);render();
}
