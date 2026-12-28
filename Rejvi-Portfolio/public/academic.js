import {esc, external, markdown, safeURL} from './shared.js';
import {available, editions} from './catalog.js';

const items = (c, key) => (c[key] || []).filter(x => x.published !== false);
const published = (c, key) => items(c, key).filter(x => x.published === true);
const page = (c, key) => c.pages?.find(x => x.id === key);
// Hidden built-in pages are omitted entirely from the public response.
const visible = (c, key) => {
  if (Object.hasOwn(editions,key) && c.pages) return available(c,key);
  const entry=page(c,key);
  if(entry) return entry.visible!==false;
  return !c.pages || !['contact','resume','work'].includes(key);
};
const training = p => ['Industrial training concludes on November 20, 2026.',
  'Industrial training completed on 20 November 2026.'].includes(p.internship)
  ? 'Completed on 20 November 2026.' : p.internship;
const researchOn = c => c.site.researchEnabled !== false && visible(c, 'research');
const join = (...xs) => xs.filter(Boolean).map(esc).join(' · ');
const label = text => text ? `<span class="ac-label">${esc(text)}</span>` : '';
const para = text => text ? `<p>${esc(text)}</p>` : '';
const group = (title, html) => html ? `<section class="ac-group"><h2>${esc(title)}</h2><div>${html}</div></section>` : '';
const actions = (...links) => links.some(Boolean) ? `<div class="ac-actions">${links.filter(Boolean).join('')}</div>` : '';
const route = (c, key, text) => visible(c,key) ? `<a class="ac-link" href="/${esc(page(c,key)?.slug || key)}" data-route>${esc(text)} <span aria-hidden="true">→</span></a>` : '';
const localPDF = url => safeURL(url) && /^\/(documents|uploads)\/[^/]+\.pdf$/.test(url);
const viewLink = (url, text='View record') => localPDF(url)
  ? `<a class="ac-link" href="${esc(url)}?view=1" target="_blank" rel="noopener">View PDF <span aria-hidden="true">↗</span></a>`
  : external(url,text,'ac-link');
const download = (url,text,name) => safeURL(url)
  ? `<a class="button primary" href="${esc(url)}" data-download="${esc(name)}" ${url.startsWith('/')?'download':'target="_blank" rel="noopener noreferrer"'}>${esc(text)} <span aria-hidden="true">${url.startsWith('/')?'↓':'↗'}</span></a>`
  : '';
const photo = (url,title) => safeURL(url) && !/\.pdf($|[?#])/i.test(url)
  ? `<button class="ac-photo" type="button" data-enlarge aria-label="Enlarge ${esc(title)}"><img alt="${esc(title)}" loading="lazy" src="${esc(url)}"></button>` : '';
const gallery = `<dialog class="ac-gallery" aria-label="Image viewer">
  <div><button type="button" data-prev aria-label="Previous image">←</button>
    <span role="status"></span><button type="button" data-next aria-label="Next image">→</button>
    <button type="button" data-close autofocus>Close ×</button></div>
  <figure><img alt=""><figcaption></figcaption></figure></dialog>`;

function heading(c, key, section, main, deck) {
  const p = page(c,key);
  // Respect edited page titles while replacing the original template headlines.
  const template = ['Learning. Building. Moving forward.', 'Let’s make something useful.'].includes(p?.title);
  const subtitle=p?.subtitle;
  const defaultDeck=['My education, technical toolkit, and professional journey.', "Have a web development project, AI bot idea, or job opportunity? Let's connect and build something great!"].includes(subtitle);
  return `<header class="ac-head">${label(section)}<h1>${esc((!template && p?.title) || main)}</h1>
    ${para(defaultDeck ? deck : subtitle || deck)}</header>`;
}

function record(x,extras='',level=3) {
  const doc = x.pdf || (/\.pdf($|[?#])/i.test(x.image) ? x.image : '');
  const link=x.institution || x.image ? 'View record' : 'Learn more';
  return `<article class="ac-entry"><div class="ac-meta">${label(x.period)}${photo(x.image,x.title)}</div>
    <div><h${level}>${esc(x.title)}</h${level}>${x.institution?`<div class="ac-source">${esc(x.institution)}</div>`:''}
    ${para(x.detail || x.description)}${actions(viewLink(x.url,link),doc!==x.url && viewLink(doc),extras)}</div></article>`;
}
const records = (c, key, title) => {
  const custom = c.copy?.[key+'Heading'];
  const heading = key==='education' && custom==='Education' ? 'Qualifications' : custom || title;
  return group(heading, items(c,key).map(x=>record(x)).join(''));
};
function selectedWork(c) {
  if (!visible(c,'work')) return '';
  const portfolio=items(c,'projects');
  const featured=portfolio.filter(x=>x.featured);
  const selected=(featured.length ? featured : portfolio).slice(0,2);
  return group('Applied skills',selected.map(x=>{
    const href='/projects/'+encodeURIComponent(x.id);
    const role=x.role || x.category;
    return `<article class="ac-entry">
      <div class="ac-meta">${label(role)}</div>
      <div><h3><a data-route href="${esc(href)}">${esc(x.title)} <span aria-hidden="true">→</span></a></h3>
      ${para(x.outcome || x.description)}</div></article>`;
  }).join(''));
}

function catalogue(rows, filterName='Category') {
  if(!rows.length) return '';
  const filters=[...new Set(rows.map(row=>row.category).filter(Boolean))];
  const years=[...new Set(rows.flatMap(x=>String(x.period||'').match(/\b(?:19|20)\d{2}\b/g)||[]))].sort().reverse();
  const controls = rows.length>4;
  return `<section class="ac-list" aria-label="Entries">
    ${controls?`<div class="ac-controls"><label>Find an entry<input data-search type="search" placeholder="Search by keyword" autocomplete="off"></label>
    ${filters.length>1?`<label>${esc(filterName)}<select data-filter><option value="">All</option>${filters.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>`:''}
    ${years.length>1?`<label>Year<select data-year><option value="">All</option>${years.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>`:''}
    <span role="status" data-count>${rows.length} entries</span></div>`:''}
    ${rows.map(x=>`<div data-category="${esc(x.category)}" data-period="${esc(x.period)}">${x.html}</div>`).join('')}
    <p hidden data-empty>No entries match. Try another word or category.</p></section>`;
}

function education(c) {
  return heading(c,'education','Academic record','Education','Qualifications and academic distinctions.')
    + records(c,'education','Qualifications') + records(c,'awards','Honours')
    + records(c,'certifications','Certifications')
    + actions(route(c,'achievements','View achievements'),route(c,'resume','View CV')) + gallery;
}

function achievements(c) {
  const rows = [['awards','Recognition'],['certifications','Certification']].flatMap(([key,category])=>
    items(c,key).map(x=>({category,period:x.period,html:record({...x,period:[x.period,category].filter(Boolean).join(' · ')},'',2)})));
  return heading(c,'achievements','Academic record','Achievements','Honours, participation and professional qualifications.')
    + (catalogue(rows,'Type') || para('There are no public credentials here yet.'))
    + actions(route(c,'education','Education'),route(c,'resume','View CV')) + gallery;
}

function experience(c) {
  return heading(c,'experience','Professional record','Experience',c.profile.role)
    + records(c,'experience','Work history') + group('Industrial training',para(training(c.profile)))
    + records(c,'volunteering','Volunteering') + selectedWork(c)
    + actions(route(c,'work','All projects'),route(c,'resume','View CV'),route(c,'contact','Get in touch')) + gallery;
}

function manuscript(x,c) {
  const name=c.profile.name;
  const project = {'mesh-hop-budget':'bluetooth-mesh','p2p-session-lifetime':'share-and-drop'}[x.id];
  const match=visible(c,'work') && project && items(c,'projects').find(p=>p.id===project);
  return `<article id="study-${esc(x.id)}" class="ac-entry ac-note"><div class="ac-meta">${label(x.year)}${para(x.status)}</div>
    <div>${label(x.category)}<h2>${esc(x.title)}</h2>
    <div class="ac-source">${esc(name)}</div>${para(x.summary)}
    ${x.body || x.method?`<details><summary>${/proposal/i.test(x.status)?'Read proposal':'Read manuscript'}</summary><div class="ac-body">
    ${x.method?`<h3>Approach</h3>${para(x.method)}`:''}${markdown(x.body || '')}
    <button type="button" class="ac-link" data-print>Print or save as PDF</button></div></details>`:''}
    ${actions(match && `<a class="ac-link" href="/projects/${esc(match.id)}" data-route>${esc(match.title)} →</a>`,
      match&&c.site.demosEnabled!==false&&c.sections?.some(s=>s.visible&&s.id==='projects')&&`<a class="ac-link" data-route href="/#lab-${project==='bluetooth-mesh'?'mesh':'transfer'}">Try the model →</a>`,
      viewLink(x.url,'Open source'),viewLink(x.pdf),download(x.pdf,'Download PDF',x.title))}</div></article>`;
}

function research(c) {
  const rows = [
    ...items(c,'research').map(x=>({category:'Research record',period:x.period,html:record({...x,url:''},viewLink(x.url,'Read publication'),2)})),
    ...published(c,'manuscripts').map(x=>({category:x.category || 'Manuscript',period:x.year,html:manuscript(x,c)}))
  ];
  const proposals=rows.length>0 && !items(c,'research').length && published(c,'manuscripts').every(x=>/proposal/i.test(x.status));
  return heading(c,'research','Notebook','Research',proposals
    ? 'Study proposals and the methods I plan to use.'
    : 'Research records and working notes.')
    + (catalogue(rows) || para('No research entries have been published yet.'))
    + actions(route(c,'contact','Discuss research')) + gallery;
}

function roadmap(c) {
  const entries = published(c,'roadmap');
  return heading(c,'roadmap','Project planning','Roadmap','Ideas under consideration and the next steps for my projects.')
    + (entries.length?`<ol class="ac-steps">${entries.map((x,i)=>`<li><div>${label(String(i+1).padStart(2,'0'))}</div><div>
      ${label([x.stage,x.period].filter(Boolean).join(' · '))}<h2>${esc(x.title)}</h2>${para(x.description)}${viewLink(x.url,'More details')}</div></li>`).join('')}</ol>`
      : para('No public milestones are scheduled.'))
    + actions(researchOn(c)&&route(c,'research','Research notes'),route(c,'work','See projects'));
}

function software(c) {
  const rows = published(c,'software').filter(x=>safeURL(x.url)).map(x=>{
    const files = [...new Set([x.image,...(x.gallery||'').split('\n')].map(s=>s?.trim()).filter(Boolean))];
    const project = visible(c,'work') && items(c,'projects').find(p=>p.id===x.project);
    return {category:x.platform || x.category || 'Other',period:x.released,html:
      `<article class="ac-entry"><div class="ac-meta">${label(x.platform)}${para(x.released)}</div><div>
      ${label(x.category)}<h2>${esc(x.title)}</h2><div class="ac-source">${join(x.version,x.size)}</div>${para(x.description)}
      <div class="ac-shots">${files.map((file,i)=>photo(file,x.title+' · '+(i+1))).join('')}</div>
      ${x.notes || x.checksum ? `<details><summary>Release details</summary>${para(x.notes)}
      ${x.checksum?`<p>SHA-256 checksum<br><code>${esc(x.checksum)}</code></p>`:''}</details>`:''}
      ${actions(download(x.url,'Download',x.title),project && `<a class="ac-link" href="/projects/${esc(encodeURIComponent(project.id))}" data-route>View project →</a>`)}
      </div></article>`};
  });
  return heading(c,'software','Downloads','Software','Public releases and version notes.')
    + (catalogue(rows,'Platform') || group('Releases',para('No software downloads are currently published.')))
    + actions(external(c.profile.updateCenterUrl,'Update centre','ac-link'),route(c,'work','Browse projects')) + gallery;
}

const cvModes = {
  professional: ['Professional','resume','A professional profile with projects, technical skills and education.'],
  academic: ['Academic','academicCV','Education and research first, followed by projects and technical skills.'],
  ats: ['ATS','atsCV','A single-column résumé with plain headings for job applications.']
};
function cvBody(c,mode) {
  const p = c.profile, [name,key,hint] = cvModes[mode];
  const doc = p[key], academic = mode==='academic';
  const block = (title,body) => body ? `<section><h3>${esc(title)}</h3>${body}</section>` : '';
  const entries = (title,rows) => block(title,rows.map(x=>`<article><h4>${esc(x.title)}</h4>
    ${x.institution || x.period ? `<div class="ac-cv-source">${join(x.institution,x.period)}</div>` : ''}${para(x.detail)}${safeURL(x.url)?external(x.url,x.url,'ac-cvlink'):''}</article>`).join(''));
  const education = entries('Education',items(c,'education'));
  const employment = entries('Experience',items(c,'experience')) + block('Industrial training',para(training(p)));
  const distinctions = entries('Honours and participation',items(c,'awards')) + entries('Certifications',items(c,'certifications'));
  const tools = c.site.skillsEnabled===false ? '' : block('Technical skills',items(c,'skills').map(x=>`<p><strong>${esc(x.title)}</strong> · ${esc(x.items)}</p>`).join(''));
  const portfolio = visible(c,'work') ? items(c,'projects') : [];
  const featured = portfolio.filter(x=>x.featured);
  const selected = (featured.length ? featured : portfolio).slice(0,4);
  const work = entries('Selected projects',selected.map(x=>({
    title:x.title,institution:x.stack,period:x.date,detail:x.description,url:x.url || x.github
  })));
  const research = researchOn(c) ? entries('Research and publications',items(c,'research'))
    + (academic ? entries('Working notes and proposals',published(c,'manuscripts').map(x=>({
      title:x.title,institution:x.status,period:x.year,detail:x.summary,url:x.url || x.pdf
    }))) : '') : '';
  const ordered = academic ? education + distinctions + research + work + employment + tools
    : tools + employment + work + education + distinctions + research;
  const hasDownload=safeURL(doc);
  const print=`<button type="button" class="${hasDownload?'ac-link':'button primary'}" data-print>Print or save as PDF</button>`;
  return `<div class="ac-cv-controls">
      ${hasDownload ? download(doc,mode==='professional'?'Download CV':'Download '+name+' CV',name+' CV') : print}
      <details class="ac-formats">
        <summary>Other formats &amp; options</summary>
        <div class="ac-switch" role="group" aria-label="Résumé format">
          ${Object.entries(cvModes).map(([key,[label]])=>`<button type="button" data-mode="${key}" aria-pressed="${key===mode}" aria-controls="ac-document">${label}</button>`).join('')}
        </div>
        ${para(hint)}
        ${actions(localPDF(doc)&&viewLink(doc),hasDownload&&print)}
      </details>
    </div><article class="ac-cv ac-cv-${mode}" aria-label="${esc(name)} résumé">
      <h2>${esc(p.name)}</h2>${para(p.role)}
      <div>${join(p.email,p.phone,p.location)}</div>
      <div>${[p.github,p.linkedin].filter(safeURL).map(url=>external(url,url,'ac-cvlink')).join(' · ')}</div>
      ${block('Profile',para(p.intro))}${ordered}
      ${entries('Volunteering',items(c,'volunteering'))}${block('Languages',para(p.languages?.replace(/\n/g,'  /  ')))}
    </article>${portfolio.length>selected.length ? actions(route(c,'work','All projects')) : ''}`;
}
function resume(c) {
  return heading(c,'resume','Curriculum vitae','Résumé',c.profile.role)
    + `<div id="ac-document">${cvBody(c,'professional')}</div>` + actions(route(c,'education','Education'),route(c,'contact','Contact'));
}

function contact(c) {
  const p = c.profile, copy=c.copy||{};
  const fields = [['Preferred contact',p.preferredContact],['Contact hours',p.contactHours],['Work preference',p.workPreference],
    ['Locations',p.workLocations],['Open to',c.site.availabilityEnabled!==false && p.opportunities]].filter(([,value])=>value);
  // The owner can move questions up in Studio to feature them on Contact.
  const questions=items(c,'faqs');
  const question=x=>`<details><summary>${esc(x.title)}</summary>${para(x.description)}</details>`;
  const faqs=questions.slice(0,6).map(question).join('')+(questions.length>6
    ? `<details class="ac-more"><summary>More questions (${questions.length-6})</summary>
       ${questions.slice(6).map(question).join('')}</details>` : '');
  const phone = (p.phone || '').replace(/[^+\d]/g,'');
  const form = c.site.contact ? `<form id="contact-form" class="ac-form">
    <label>${esc(copy.contactName||'Name')}<input name="name" autocomplete="name" maxlength="100" required></label>
    <label>${esc(copy.contactEmail||'Email')}<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
    <label>Subject<select data-subject><option>General enquiry</option><option>Employment</option><option>Internship</option>
      <option>Project proposal</option><option>Research collaboration</option><option>University enquiry</option></select></label>
    <label>${esc(copy.contactMessage||'Message')}<textarea name="message" rows="6" minlength="10" maxlength="4950" required></textarea></label>
    <div class="ac-trap" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off" aria-label="Leave blank"></div>
    <button class="button primary" type="submit">${esc(copy.sendMessage||'Send message')} <span aria-hidden="true">→</span></button>
    <p class="form-status" role="status"></p><small>${esc(copy.contactPrivacy||'Your details are used to reply to your message.')}</small></form>`
    : `<p>${esc(copy.contactDisabled || 'The contact form is closed.')}</p>`;
  const availability=c.site.availabilityEnabled===false?'':p.availability;
  return heading(c,'contact','Correspondence','Contact','For internships, project enquiries and research collaboration.') +
    `<section class="ac-contact"><div><h2>${esc(p.name)}</h2>
      <div class="ac-location">${esc(p.location)} <time data-clock></time></div>
      ${para(availability)}
      ${p.email?`<a class="ac-address" href="mailto:${esc(p.email)}">${esc(p.email)}</a>`:''}
      ${phone?`<a class="ac-address" href="tel:${esc(phone)}">${esc(p.phone)}</a>`:''}
      ${actions(external(p.meetingUrl,'Schedule a meeting','button primary'),
        external(p.github,'GitHub','ac-link'),external(p.linkedin,'LinkedIn','ac-link'),
        ...(c.site.socials||[]).map(x=>external(x.url,x.label,'ac-link')))}
      ${fields.length?`<details class="ac-contact-info"><summary>Contact preferences</summary>
        <dl>${fields.map(([key,value])=>`<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join('')}</dl>
      </details>`:''}
    </div>${form}</section>` + group(copy.faqHeading || 'Frequently asked questions',faqs);
}

export function academicPage(path,c) {
  const key=path.split(/[?#]/)[0].replace(/^\/|\/$/g,'');
  const pages = {resume,contact,achievements,education,experience,roadmap,research,software};
  if (!Object.hasOwn(pages,key) || !visible(c,key) || (key==='research' && !researchOn(c))
    || (key==='software' && c.site.softwareEnabled!==true)) return '';
  return `<div class="ac wrap" data-ac-page="${key}">${pages[key](c)}</div>`;
}

function mountGallery(el,signal) {
  const dialog=el.querySelector('.ac-gallery');
  if (!dialog) return;
  let images=[],index=0;
  function show(i) {
    index=(i+images.length)%images.length;
    const source=images[index].querySelector('img'), img=dialog.querySelector('img');
    img.src=source.src;
    img.alt=source.alt;
    dialog.querySelector('figcaption').textContent=img.alt;
    dialog.querySelector('[role=status]').textContent=(index+1)+' / '+images.length;
    for (const button of dialog.querySelectorAll('[data-prev],[data-next]')) button.hidden=images.length<2;
  }
  el.addEventListener('click',e=>{
    const btn=e.target.closest('[data-enlarge]');
    if (btn) {
      const wrapper=btn.closest('.ac-shots')||el;
      images=[...wrapper.querySelectorAll('[data-enlarge]')].filter(x=>!x.closest('[hidden]'));
      show(images.indexOf(btn));
      dialog.showModal();
    } else if (e.target.matches('[data-prev]')) show(index-1);
    else if(e.target.matches('[data-next]')) show(index+1);
    else if(e.target.matches('[data-close]') || e.target===dialog) dialog.close();
  },{signal});
  dialog.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight') show(index+1);
    if(e.key==='ArrowLeft') show(index-1);
  },{signal});
  signal.addEventListener('abort',()=>dialog.close(),{once:true});
}

export function mountAcademic(root,c,cleanup,onResumeRender) {
  const el=root.matches?.('[data-ac-page]') ? root : root.querySelector('[data-ac-page]');
  if (!el) return;
  const controller = new AbortController(), {signal}=controller;
  cleanup.push(()=>controller.abort());
  const search=el.querySelector('[data-search]'), filter=el.querySelector('[data-filter]');
  if (search) {
    const year=el.querySelector('[data-year]');
    const rows=[...el.querySelectorAll('[data-category]')];
    function update() {
      const q=search.value.trim().toLocaleLowerCase();
      let count=0;
      for(const row of rows) {
        row.hidden=Boolean((filter?.value && filter.value!==row.dataset.category)
          ||(year?.value && !row.dataset.period.includes(year.value)) || !row.textContent.toLocaleLowerCase().includes(q));
        if(!row.hidden) count++;
      }
      el.querySelector('[data-count]').textContent=count+(count===1?' entry':' entries');
      el.querySelector('[data-empty]').hidden=count>0;
    }
    search.addEventListener('input',update,{signal});
    filter?.addEventListener('change',update,{signal});
    year?.addEventListener('change',update,{signal});
  }
  mountGallery(el,signal);
  const form=el.querySelector('#contact-form');
  form?.addEventListener('formdata',({formData})=>{
    formData.set('message','['+form.querySelector('[data-subject]').value+']\n'+formData.get('message'));
  },{signal});
  const clock=el.querySelector('[data-clock]');
  if(clock) {
    const options={timeZone:c.profile.timezone||'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit',timeZoneName:'short'};
    let fmt;
    try { fmt=new Intl.DateTimeFormat('en-GB',options); }
    catch { fmt=new Intl.DateTimeFormat('en-GB',{...options,timeZone:'Asia/Kuala_Lumpur'}); }
    const tick=()=>{clock.textContent=fmt.format(new Date());};
    tick();
    const timer=setInterval(tick,15000);
    cleanup.push(()=>clearInterval(timer));
  }
  const doc=el.querySelector('#ac-document');
  function chooseMode(mode) {
    if(!doc || !Object.hasOwn(cvModes,mode)) return;
    const keepOpen=doc.querySelector('.ac-formats')?.open;
    doc.innerHTML=cvBody(c,mode);
    onResumeRender?.(doc);
    if(keepOpen) {
      doc.querySelector('.ac-formats').open=true;
      doc.querySelector('[data-mode][aria-pressed="true"]').focus({preventScroll:true});
    }
  }
  if(doc) chooseMode(new URLSearchParams(location.search).get('type'));
  el.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b) return;
    if(b.dataset.mode) chooseMode(b.dataset.mode);
    if(b.hasAttribute('data-print')) {
      const target=b.closest('.ac-note')||doc?.querySelector('.ac-cv');
      if(!target) return;
      target.classList.add('ac-print');
      const reset=()=>target.classList.remove('ac-print');
      window.addEventListener('afterprint',reset,{once:true,signal});
      window.print();
    }
  },{signal});
}
