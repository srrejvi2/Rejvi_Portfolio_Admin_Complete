// One publication policy for the public API, navigation, sitemap and private preview.
export const editions = {
  education:'Education',experience:'Experience',achievements:'Awards & credentials',
  research:'Research',software:'Software',roadmap:'Roadmap',skills:'Skills',
  github:'GitHub activity',compare:'Compare projects'
};
export function available(c,key){
  if(!Object.hasOwn(editions,key))return false;
  if(c.pages.some(x=>x.slug===key))return false;
  if(key==='compare'&&!c.pages.some(x=>x.id==='work'&&x.visible))return false;
  return c.site[(key==='compare'?'comparison':key)+'Enabled']!==false;
}
export function forReaders(c){
  c.pages=c.pages.filter(x=>x.visible);
  for(const group of ['projects','manuscripts','software','assistant','roadmap'])
    c[group]=(c[group]||[]).filter(x=>x.published===true);
  if(!c.pages.some(p=>p.id==='work'))c.projects=[];
  if(!c.site.researchEnabled)c.manuscripts=c.research=[];
  if(!c.site.softwareEnabled)c.software=[];
  if(!c.site.assistantEnabled)c.assistant=[];
  // Optional notes remain editable in Studio, including when a tool is paused.
  for(const p of c.projects){
    if(!c.site.advancedToolsEnabled||!c.site.evolutionEnabled)delete p.evolution;
    if(!c.site.advancedToolsEnabled||!c.site.decisionsEnabled)delete p.decisions;
  }
  c.events=c.events.filter(x=>x.enabled);
  c.awards=c.awards.filter(x=>!(x.title==='New award'&&!x.detail&&!x.url&&!x.period&&!x.institution));
  return c;
}
