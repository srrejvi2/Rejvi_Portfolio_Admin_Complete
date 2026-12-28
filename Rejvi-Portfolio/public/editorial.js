// Original English essay templates from article-seed.mjs, in publication order.
// Match the full text, not just a slug. An edit in Studio must always take
// precedence over the short reading layout. These checksums only identify copy.
const originalEssays = new Set([
 '16421-pscdj0','15746-7hu4tq','14967-lbgggi','14668-c8hc3','14512-1513wd8',
 '14663-1xtpw6q','14338-1wwiagw','14092-vrp38c','13830-ow1uob','14047-1je0dzc',
 '14213-c33frf','14008-enl9t9','13850-15cpik1','13925-1x1vb2e','13635-1uyfqyy',
 '13771-1sm3gs8','13908-1jsti63','13905-u9ou5h','14180-1hq8n7','13722-16bhapk'
]);
function isOriginal(body) {
 if (body.length < 13635 || body.length > 16421) return false;
 let value = 0;
 for (let i=0; i<body.length; i++) value = (Math.imul(31,value)+body.charCodeAt(i))>>>0;
 return originalEssays.has(body.length+'-'+value.toString(36));
}

// Format the reader view only. Keep the hook, thesis, diagram, every section's
// actual argument, example and recommendation, and the article-specific ending.
export function articleBodyForReading({title,body=''}) {
 if (typeof body !== 'string') return '';
 const source = body.replace(/\r\n/g,'\n');
 const heading = '# '+title;
 if (!title || source.split('\n',1)[0] !== heading) return body;
 const prose = source.slice(heading.length).replace(/^\n+/,'');
 if (!isOriginal(source)) return prose;
 const parts = source.split('\n\n');
 const notes = parts.indexOf('## Working notes for builders');
 const closing = parts.indexOf('## Closing thought');
 if (notes < 0 || !parts[closing+1] || closing < notes) return prose;
 const result = [parts[1],parts[2]];
 let n = 5;
 while (n < notes) {
   if (parts[n].startsWith('![')) { result.push(parts[n++]); continue; }
   const [section,argument,example,advice] = parts.slice(n,n+4);
   const point = argument?.split(/ The (?:operational|product|engineering|architectural) consequence is that /);
   const scenario = example?.split(' The important detail is not the drama of the example;');
   const action = advice?.split(' I would prefer ');
   if (!section.startsWith('## ') || point?.length!==2 || scenario?.length!==2 || action?.length!==2) return prose;
   result.push(section.slice(1),point[0],scenario[0].slice(scenario[0].indexOf('. ')+2),
     action[0].slice(action[0].indexOf('this: ')+6));
   n+=5;
 }
 return [...result,parts[closing+1]].join('\n\n');
}
