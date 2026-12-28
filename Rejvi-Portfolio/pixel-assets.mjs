// Lazy Studio-only dependencies. Serve a fixed list, never a variable filesystem path.
import {open} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';

const files=new Map([
 ['pdf.min.mjs','pdfjs-dist/legacy/build/pdf.min.mjs'],
 ['pdf.worker.min.mjs','pdfjs-dist/legacy/build/pdf.worker.min.mjs'],
 ['tesseract.esm.min.js','tesseract.js/dist/tesseract.esm.min.js'],
 ['worker.min.js','tesseract.js/dist/worker.min.js'],
 ['worker.min.js.LICENSE.txt','tesseract.js/dist/worker.min.js.LICENSE.txt'],
 ['tesseract.min.js.LICENSE.txt','tesseract.js/dist/tesseract.min.js.LICENSE.txt'],
 ['ocr-license.txt','tesseract.js/LICENSE.md'],
 ['core-license.txt','tesseract.js-core/LICENSE'],
 ['pdf-license.txt','pdfjs-dist/LICENSE']
]);
for(const mode of ['','simd-','relaxedsimd-']){
 const file='tesseract-core-'+mode+'lstm.wasm.js';
 files.set(file,'tesseract.js-core/'+file);
}
for(const code of ['eng','ben']){
 const file=code+'.traineddata.gz';
 files.set(file,'@tesseract.js-data/'+code+'/4.0.0_best_int/'+file);
}

export async function servePixelAsset(req,res,path){
 const name=path.slice('/pixel-libs/'.length);
 const src=files.get(name);
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
 if(!src||!['GET','HEAD'].includes(req.method)){
  res.writeHead(404,{'Cache-Control':'no-store'});res.end();return;
 }
 // A separate worker, not the page, needs Wasm for Tesseract. No blobs,
 // inline code, third-party servers or general JavaScript eval are needed.
 if(name==='worker.min.js')res.setHeader('Content-Security-Policy',
   "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
 const type=name.endsWith('.gz')?'application/gzip':name.endsWith('.txt')?'text/plain; charset=utf-8':'text/javascript; charset=utf-8';
 const file=await open(new URL('./node_modules/'+src,import.meta.url),'r');
 try{
  const {size}=await file.stat();
  res.writeHead(200,{'Content-Type':type,'Content-Length':size,'Cache-Control':'private, max-age=3600, no-transform'});
  if(req.method==='HEAD'){res.end();return;}
  await pipeline(file.createReadStream({autoClose:false}),res);
 }finally{await file.close();}
}
