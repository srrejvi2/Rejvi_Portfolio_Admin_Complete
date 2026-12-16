import {editions,available} from './public/catalog.js';
import {esc} from './public/shared.js';

export function sitemap(c,db,origin){
  const paths=c.pages.map(x=>'/'+x.slug);
  for(const key of Object.keys(editions))if(available(c,key))paths.push('/'+key);
  for(const p of c.projects)paths.push('/projects/'+p.id);
  if(paths.includes('/articles'))for(const row of db.prepare("SELECT id,slug,title,excerpt,category,tags,cover,created,updated,published_at,comments FROM articles WHERE status='published' ORDER BY published_at DESC,id DESC").all())paths.push('/articles/'+row.slug);
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
    paths.map(path=>'<url><loc>'+esc(origin+path)+'</loc></url>').join('')+'</urlset>';
}

export function metadata(c,path,title,description,origin,article,privatePage){
  const p=c.profile, s=c.site, url=origin+path;
  const person={'@type':'Person',name:p.name,url:origin+'/',sameAs:[p.github,p.linkedin].filter(Boolean)};
  const picture=c.projects.find(x=>'/projects/'+x.id===path)?.image||p.photo||s.logo||'/favicon.png';
  const image=picture.startsWith('/')?origin+picture:picture;
  const page={'@context':'https://schema.org','@type':article?'Article':path==='/'?'ProfilePage':'WebPage',
    url,name:title||p.name,description:description||s.description,image,author:person,
    ...(article?{headline:title}:path==='/'?{mainEntity:person}:{})};
  if(privatePage||s.maintenance)return '<meta name="robots" content="noindex,nofollow">';
  const tags={'og:type':article?'article':'website','og:url':url,'og:title':title||p.name,
    'og:description':page.description,'og:image':image,'og:site_name':p.name};
  return '<link rel="canonical" href="'+esc(url)+'"><meta name="twitter:card" content="summary_large_image">'+
    Object.entries(tags).map(([k,v])=>'<meta property="'+k+'" content="'+esc(v)+'">').join('')+
    (s.verification?'<meta name="google-site-verification" content="'+esc(s.verification)+'">':'')+
    '<script type="application/ld+json">'+JSON.stringify(page).replaceAll('<','\\u003c')+'</script>';
}
