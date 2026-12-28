import {esc} from './shared.js';

// Helpers shared by three independent panels. Each owns its listeners and async work.
const box=(label,view,controls)=>`<div class="bx-box">
  <div class="bx-plot"><div class="bx-cap">${esc(label)}</div>${view}</div>
  <div class="bx-controls">${controls}</div>
</div>`;
const select=(label,key,options,current)=>`<label>${esc(label)}<select data-bx="${key}">${options.map(([val,text])=>`<option value="${esc(val)}" ${String(val)===String(current)?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
const metric=(label,v)=>`<div><dt>${esc(label)}</dt><dd>${esc(v)}</dd></div>`;
const stats=(pairs)=>`<dl class="bx-metrics">${pairs.map(p=>metric(...p)).join('')}</dl>`;
const chart=(title,rows,maximum)=>`<div class="bx-chart"><div class="bx-legend">${esc(title)}</div>${rows.map(([name,value,label,active])=>`<div class="bx-row${active?' bx-active':''}"><span>${esc(name)}</span><svg aria-hidden="true" width="100%" height="9" viewBox="0 0 100 9" preserveAspectRatio="none"><rect width="100" height="9" fill="#39414d"/><rect width="${100*value/(maximum||1)}" height="9" fill="currentColor"/></svg><strong>${esc(label)}</strong></div>`).join('')}</div>`;
const field=(root,key)=>root.querySelector(`[data-bx="${key}"]`);
function scope(root,cleanup){
  const ctrl=new AbortController();
  cleanup.push(()=>ctrl.abort());
  return {signal:ctrl.signal};
}

export function mountApi(root,c,cleanup){
  const listener=scope(root,cleanup);
  const journal=c.pages.some(p=>p.id==='articles'&&p.visible!==false);
  const paths=['/api/health','/api/content'];
  if(journal)paths.push('/api/articles');
  root.innerHTML=box('Response · JSON',`<pre class="bx-log" tabindex="0" aria-label="Response body" translate="no">Choose a request and press Send.</pre><div class="bx-readout" role="status">Ready</div>`,
    `<h3>API playground</h3><p>Read the same public data the portfolio uses. Requests stay on this site and carry no account credentials.</p>
    ${select('GET endpoint','endpoint',paths.map(p=>[p,p]),paths[1])}
    <div class="bx-article"></div><button type="button" class="button primary">Send request</button>
    <p class="bx-note">The panel shows selected fields and up to three entries. Read times include browser and network work.</p>`);
  const path=field(root,'endpoint'),log=root.querySelector('pre'),status=root.querySelector('[role=status]'),send=root.querySelector('button'),details=root.querySelector('.bx-article');
  let articles=[];
  const reset=()=>{status.textContent='Ready';log.textContent='Press Send to read this resource.';};
  path.addEventListener('change',()=>{details.replaceChildren();reset();},listener);
  const summary=a=>({slug:a.slug,title:a.title,category:a.category,published_at:a.published_at});
  send.addEventListener('click',async()=>{
    const base=path.value,article=field(root,'story');
    if(!paths.includes(base)||send.disabled)return;
    const story=base==='/api/articles'&&article?.value?articles.find(a=>a.slug===article.value):null;
    const url=story?base+'/'+story.slug:base;
    send.disabled=path.disabled=true;
    if(article)article.disabled=true;
    log.textContent='GET '+url;
    status.textContent='Requesting…';
    const request=new AbortController(),abort=()=>request.abort();
    const timeout=setTimeout(abort,10000);
    listener.signal.addEventListener('abort',abort,{once:true});
    const start=performance.now();
    try{
      const r=await fetch(url,{method:'GET',mode:'same-origin',redirect:'error',cache:'no-store',credentials:'omit',signal:request.signal});
      if(!r.ok){status.textContent=`HTTP ${r.status} · Try again later.`;return;}
      const body=await r.json(),ms=Math.round(performance.now()-start);
      if(listener.signal.aborted)return;
      let shown,total='';
      if(base==='/api/health')shown={ok:body.ok};
      else if(base==='/api/content'){
        const list=body.projects.filter(p=>p.published===true);
        shown={projects:list.slice(0,3).map(p=>({id:p.id,title:p.title,stack:p.stack}))};
        total=` · ${list.length} projects`;
      }else if(story)shown={...summary(body),excerpt:body.excerpt};
      else{
        articles=body.filter(a=>typeof a.slug==='string'&&/^[a-z0-9-]+$/.test(a.slug));
        shown=articles.slice(0,3).map(summary);
        total=` · ${articles.length} articles`;
        if(articles.length){
          details.innerHTML=select('Next request','story',[['','All articles'],...articles.map(a=>[a.slug,a.title])],'');
          field(root,'story').addEventListener('change',reset,listener);
        }
      }
      log.textContent=JSON.stringify(shown,null,2);
      log.scrollTop=0;
      status.textContent=`HTTP ${r.status} · ${ms} ms${total}`;
    }catch{
      if(!listener.signal.aborted)status.textContent=request.signal.aborted?'Timed out. Try again.':'Could not read the response. Check your connection.';
    }finally{
      clearTimeout(timeout);
      listener.signal.removeEventListener('abort',abort);
      send.disabled=path.disabled=false;
      if(article)article.disabled=false;
    }
  },listener);
}

// A local, bounded comparison on identical synthetic product IDs.
function linear(list,key){
  for(let i=0;i<list.length;i++)if(list[i]===key)return i;
  return -1;
}
function binary(list,key){
  let lo=0,hi=list.length-1;
  while(lo<=hi){
    const i=(lo+hi)>>>1;
    if(list[i]===key)return i;
    if(list[i]<key)lo=i+1;else hi=i-1;
  }
  return -1;
}
const median=values=>[...values].sort((a,b)=>a-b)[values.length>>1];
const timeText=t=>t===0?'Below resolution':t.toFixed(t<1?3:2)+' ms';
export function mountBenchmark(root,c,cleanup){
  const listener=scope(root,cleanup);
  root.innerHTML=box('Local benchmark · median time',`<div class="bx-result"></div><div class="bx-readout" role="status">Ready</div>`,
    `<h3>Find a product</h3><p>Look up 512 product IDs in a sorted catalogue. A linear scan starts at the top. Binary search halves the remaining range at every step.</p>
    ${select('Catalogue size','size',[256,2048,8192].map(n=>[n,n+' products']),2048)}
    <button type="button" class="button primary">Run benchmark</button>
    <p class="bx-note">Seven timed batches after a warm-up. Synthetic data stays in this browser. Sorting time is excluded. Results vary by device and timer precision.</p>`);
  const run=root.querySelector('button'),size=field(root,'size'),out=root.querySelector('.bx-result'),status=root.querySelector('[role=status]');
  const reset=()=>{
    status.textContent='Ready';
    out.innerHTML=chart('Time for 512 lookups · lower is better',[['Linear',0,'—'],['Binary',0,'—']],1)+`<p>Run both methods on the same mix of existing and missing IDs.</p>`;
  };
  reset();
  size.addEventListener('change',reset,listener);
  run.addEventListener('click',async()=>{
    if(run.disabled)return;
    const n=Number(size.value);
    if(![256,2048,8192].includes(n))return;
    const data=Uint32Array.from({length:n},(_,i)=>2*i);
    const keys=Uint32Array.from({length:512},(_,i)=>2*((i*4051+43)%n)+(i%4===0?1:0));
    const results=[[],[]],times=[[],[]];
    const batch=method=>{
      const search=method===0?linear:binary,answers=results[method];
      const start=performance.now();
      for(let i=0;i<keys.length;i++)answers[i]=search(data,keys[i]);
      return performance.now()-start;
    };
    run.disabled=size.disabled=true;
    try{
      status.textContent='Warming up…';
      batch(0);batch(1);
      for(let i=0;i<7;i++){
        status.textContent=`Timing batch ${i+1} of 7…`;
        await new Promise(resolve=>setTimeout(resolve,24));
        if(listener.signal.aborted)return;
        for(const method of i%2?[1,0]:[0,1])times[method].push(batch(method));
        if(!keys.every((key,j)=>results.every(row=>row[j]===(key%2?-1:key/2))))throw Error('Different results');
      }
      const [a,b]=times.map(median);
      out.innerHTML=chart('Time for 512 lookups · lower is better',[['Linear',a,timeText(a)],['Binary',b,timeText(b)]],Math.max(a,b))+
        stats([['Products',n],['Matches',results[0].filter(i=>i>=0).length]])+
        `<p>Both searches returned the correct result for every query. ${!a||!b?'The clock could not resolve one of the median times. Try a larger catalogue.':'Short runs can be affected by other work on your device.'}</p>`;
      status.textContent='7 batches complete · 512 queries verified per batch';
      run.textContent='Run again';
    }catch{
      out.textContent='The results could not be verified.';
      status.textContent='Please run the comparison again.';
    }finally{run.disabled=size.disabled=false;}
  },listener);
}


// A single trial reuses each message's directed-link outcomes at all three hop
// limits, so only the forwarding budget changes. The seed is fixed for replay.
function meshTrial(room,loss,hops){
  let sent=0,delivered=0,repeats=0,seed=173;
  const sample=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let id=0;id<100;id++){
    const links=Array.from({length:16},()=>sample()*100>=loss);
    const seen=new Set([0]);
    let wave=[0];
    for(let hop=1;hop<=hops&&wave.length;hop++){
      const next=[];
      for(const from of wave){
        sent++;
        for(let to=0;to<4;to++){
          if(from===to||(!room&&Math.abs(from-to)!==1)||!links[from*4+to])continue;
          if(seen.has(to)){repeats++;continue;}
          seen.add(to);next.push(to);
        }
      }
      wave=next;
    }
    if(seen.has(3))delivered++;
  }
  return {delivered,sent,repeats};
}
const meshOptions=()=>select('Layout','layout',[['line','Line of four phones'],['room','All phones in range']],'line')+
  select('Loss per link','loss',[0,10,25,50].map(n=>[n,n+'%']),10)+
  select('Inspect hop limit','hops',[[1,'1 hop'],[2,'2 hops'],[3,'3 hops']],3);
function meshReport(get){
  const room=get('layout')==='room',loss=+get('loss'),hops=+get('hops');
  const trials=[1,2,3].map(h=>meshTrial(room,loss,h));
  const {delivered,sent,repeats}=trials[hops-1];
  return chart('Messages reaching D · out of 100',trials.map((x,i)=>[i===0?'1 hop':(i+1)+' hops',x.delivered,x.delivered+'%',i+1===hops]),100)+
    stats([['Transmissions',sent],['Repeats heard',repeats]])+
    `<p>${delivered?`At this limit, each delivery to D costs ${(sent/delivered).toFixed(2)} transmissions on average.`:'No messages reached D at this limit. There is no per-delivery cost to report.'}</p>`;
}
const sessionOptions=()=>select('Second guest joins','delay',[[0,'At the start'],[2,'After 2 seconds'],[5,'After 5 seconds']],2)+
  select('Second guest speed','rate',[1,2,3,4].map(n=>[n,n+' MiB/s']),2)+
  select('Close the host tab','stop',[['join','Just after guest B joins'],['first','At the first receipt'],['both','At both receipts'],['open','Leave it open']],'first');
function sessionReport(get){
  const start=+get('delay'),rate=+get('rate');
  const guests=[['Guest A',0,2],['Guest B',start,rate]].map(([name,begin,speed])=>({name,begin,speed,receipt:begin+12/speed+.2}));
  const first=Math.min(...guests.map(g=>g.receipt)),last=Math.max(...guests.map(g=>g.receipt));
  const stop=get('stop'),cut={join:start+.1,first,both:last,open:last}[stop];
  const complete=guests.filter(g=>g.receipt<=cut).length;
  const rows=guests.map(({name,begin,speed,receipt})=>{
    const amount=Math.min(12,Math.max(0,cut-begin)*speed);
    return [name,amount,receipt<=cut?'Matched':amount===12?'Checking':amount.toFixed(1)+' MiB',receipt<=cut];
  });
  return chart('Received from a 12 MiB file',rows,12)+
    stats([[stop==='open'?'Observed until':'Host closed at',cut.toFixed(1)+' s'],['Receipts',complete+' / 2']])+
    `<p>${complete===2?'Both guests have confirmed a match. Saving to disk is a separate step.':complete===1?'One receipt would give a false all-clear. The other guest has yet to confirm.':'Neither guest has confirmed the file yet.'} With the host open, the final receipt arrives at ${last.toFixed(1)} s.</p>`;
}

export function mountResearch(root,c,cleanup){
  const choices=[
    ['mesh-hop-budget','Bluetooth forwarding',meshOptions,meshReport,'Phone A sends 100 distinct messages to D. Every phone broadcasts a new message at most once while a hop remains. Each trial reuses the same pattern of independent link losses.'],
    ['p2p-session-lifetime','Transfer receipts',sessionOptions,sessionReport,'A starts at 2 MiB/s. Both guests have independent, steady links. Each confirms a match 0.2 seconds after the last byte. Closing the host interrupts pending transfers.']
  ].filter(([id])=>c.site.researchEnabled!==false&&c.manuscripts?.some(m=>m.id===id&&m.published===true));
  root.replaceChildren();
  if(!choices.length)return;
  const listener=scope(root,cleanup);
  root.innerHTML=box('Simulation · model output',`<div class="bx-result" aria-live="polite" aria-atomic="true"></div><div class="bx-readout">Illustrative model · no device measurements</div>`,
    `${choices.length>1?select('Study','study',choices,choices[0][0]):''}<h3></h3><div class="bx-options"></div>
    <button type="button" class="bx-reset">Reset parameters</button>
    <details><summary>Model assumptions</summary><p class="bx-note"></p></details>`);
  const get=key=>field(root,key)?.value;
  const update=reset=>{
    const [id,,options,report,assumptions]=choices.find(x=>x[0]===get('study'))||choices[0];
    if(reset){
      root.querySelector('h3').textContent=c.manuscripts.find(m=>m.id===id&&m.published).title;
      root.querySelector('.bx-options').innerHTML=options();
      root.querySelector('.bx-note').textContent=assumptions;
    }
    root.querySelector('.bx-result').innerHTML=report(get);
  };
  root.addEventListener('change',e=>update(e.target===field(root,'study')),listener);
  root.querySelector('.bx-reset').addEventListener('click',()=>update(true),listener);
  update(true);
}
