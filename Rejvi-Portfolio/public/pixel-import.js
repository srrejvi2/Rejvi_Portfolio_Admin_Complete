// Files stay in the Studio tab. Return editable text only; never publish it here.
const library='/pixel-libs/';
const maxPages=20, maxScans=3, maxText=32000;
let busy=false;
class ImportProblem extends Error {}
const clean=value=>value.normalize('NFC')
 .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g,'')
 .replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();

function checkSize(width,height){
 if(!Number.isFinite(width+height)||width<=0||height<=0||width*height>32000000||Math.max(width,height)>16384)
  throw new ImportProblem('Please crop this image to a smaller area before reading it.');
}

// Bound the source allocation as well as the canvas. Reject a declared giant
// image before decoding its pixels, even if the compressed file is tiny.
async function checkImage(file){
 const data=new DataView(await file.slice(0,1024*1024).arrayBuffer());
 if(data.getUint8(0)===137)return checkSize(data.getUint32(16),data.getUint32(20));
 if(data.getUint8(0)===82){
  const code=data.getUint8(15);
  if(code===88)return checkSize(1+(data.getUint32(24,true)&0xffffff),1+(data.getUint32(26,true)>>>8));
  if(code===76){
   const size=data.getUint32(21,true);
   return checkSize(1+(size&0x3fff),1+(size>>>14&0x3fff));
  }
  if(code===32)return checkSize(data.getUint16(26,true)&0x3fff,data.getUint16(28,true)&0x3fff);
 }
 if(data.getUint8(0)===255){
  for(let i=2;i+8<data.byteLength&&data.getUint8(i)===255;){
   while(i<data.byteLength&&data.getUint8(i)===255)i++;
   const marker=data.getUint8(i++),length=data.getUint16(i);
   if(marker>=192&&marker<=207&&![196,200,204].includes(marker))
    return checkSize(data.getUint16(i+5),data.getUint16(i+3));
   if(length<2||marker===218)break;
   i+=length;
  }
 }
 throw new ImportProblem('Unable to read image size. Export as PNG or JPEG and try again.');
}

function scaledCanvas(width,height){
 checkSize(width,height);
 const scale=Math.min(2,2400/Math.max(width,height),Math.sqrt(3000000/(width*height)));
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.floor(width*scale));canvas.height=Math.max(1,Math.floor(height*scale));
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw new ImportProblem('This browser cannot prepare the page. Try a different browser.');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 return {canvas,scale,ctx};
}

// Visual measurements are hints for the editor, never facts for Pixel unless
// explicitly described and approved. They are kept out of the extracted text.
function visualHint(image){
 const sample=document.createElement('canvas');
 sample.width=sample.height=72;
 const context=sample.getContext('2d');
 context.drawImage(image,0,0,72,72);
 const pixels=context.getImageData(0,0,72,72).data;
 const counts=new Map();
 let dark=0,light=0,count=0;
 for(let i=0;i<pixels.length;i+=4){
  if(pixels[i+3]<128)continue;
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
  const key=(r>>4)*256+(g>>4)*16+(b>>4);
  const swatch=counts.get(key)||[0,0,0,0];
  swatch[0]++;swatch[1]+=r;swatch[2]+=g;swatch[3]+=b;
  counts.set(key,swatch);
  const brightness=0.2126*r+0.7152*g+0.0722*b;
  if(brightness<75)dark++;
  if(brightness>190)light++;
  count++;
 }
 const colors=[...counts.values()].sort((a,b)=>b[0]-a[0]).filter(a=>a[0]>count*.025).slice(0,3)
  .map(a=>'#'+a.slice(1).map(x=>Math.round(x/a[0]).toString(16).padStart(2,'0')).join('').toUpperCase());
 const {width:w,height:h}=image;
 const hints=[w+' × '+h+' px',w===h?'square':w>h?'landscape':'portrait'];
 if(count)hints.push(light>count*.6?'mostly light':dark>count*.6?'mostly dark':'mixed tones');
 if(colors.length)hints.push('sampled colors '+colors.join(', '));
 return hints.join(' · ');
}

async function picture(file,ocr,onVisual){
 await checkImage(file);
 const image=await createImageBitmap(file);
 let target;
 try{
  if(onVisual)onVisual(visualHint(image));
  target=scaledCanvas(image.width,image.height);
  target.ctx.drawImage(image,0,0,target.canvas.width,target.canvas.height);
 }finally{image.close();}
 try{return await ocr(target.canvas);}
 finally{target.canvas.width=0;}
}

async function readPdf(file,ocr,progress,signal){
 const pdf=await import('/pixel-libs/pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc=library+'pdf.worker.min.mjs';
 const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),enableXfa:false,
  isEvalSupported:false,useWasm:false,useWorkerFetch:false,disableFontFace:true,
  maxImageSize:16000000,canvasMaxAreaInBytes:16000000,verbosity:0});
 const close=()=>task.destroy().catch(()=>{});
 signal.addEventListener('abort',close,{once:true});
 let result='',scans=0;
 try{
  signal.throwIfAborted();
  const doc=await task.promise;
  const count=Math.min(maxPages,doc.numPages);
  for(let n=1;n<=count&&result.length<maxText;n++){
   const label='Page '+n+' of '+count;
   progress(label+' · reading text…');
   const page=await doc.getPage(n);
   try{
    const {items}=await page.getTextContent();
    let text=items.filter(item=>typeof item.str==='string').map(item=>item.str+(item.hasEOL?'\n':' ')).join('').trim();
    if(!text&&ocr&&scans<maxScans){
     scans++;
     const {width,height}=page.getViewport({scale:1});
     const {canvas,scale,ctx}=scaledCanvas(width,height);
     try{
      await page.render({canvas,canvasContext:ctx,viewport:page.getViewport({scale}),annotationMode:0}).promise;
      text=await ocr(canvas,label+' · ');
     }finally{canvas.width=0;}
    }
    if(text)result+=text.slice(0,maxText)+'\n\n';
   }finally{page.cleanup();}
  }
  return result;
 }catch(error){
  if(error?.name==='PasswordException')throw new ImportProblem('Choose an unlocked PDF.');
  throw error;
 }finally{signal.removeEventListener('abort',close);await close();}
}

// One reusable worker per import. Language data and the OCR engine are fetched
// only for a picture or scan, and only from the portfolio's own origin.
export async function readDocument(file,{onProgress=()=>{},onVisual,allowOCR=true,allowPDF=true}={}){
 if(busy)throw new ImportProblem('Finish reading the current file first.');
 if(!(file instanceof Blob)||!file.size||file.size>10*1024*1024)
  throw new ImportProblem('Choose a nonempty PDF, PNG, JPEG or WebP up to 10 MB.');
 busy=true;
 let worker,prefix='',timer;
 const controller=new AbortController(),{signal}=controller;
 const progress=message=>{if(!signal.aborted)onProgress(message);};
 const deadline=new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(new ImportProblem('Reading timed out. Try a smaller file or a cropped page.')),120000);
 });
 async function ocr(canvas,label=''){
  signal.throwIfAborted();
  prefix=label;
  if(!worker){
   progress(prefix+'Preparing English and Bengali recognition…');
   const {default:engine}=await import('/pixel-libs/tesseract.esm.min.js');
   signal.throwIfAborted();
   let reportError;
   const failed=new Promise((resolve,reject)=>{reportError=()=>reject(new ImportProblem('Could not start text recognition. Retry or enter a caption.'));});
   const ready=engine.createWorker(['eng','ben'],engine.OEM.LSTM_ONLY,{
    workerPath:library+'worker.min.js',corePath:library,langPath:library,
    workerBlobURL:false,cacheMethod:'none',
    logger:({status,progress:f})=>{
     if(status==='recognizing text')progress(prefix+'Reading text · '+Math.round(f*100)+'%');
    },
    errorHandler:reportError
   }).then(async reader=>{
    if(signal.aborted){await reader.terminate();signal.throwIfAborted();}
    return reader;
   });
   worker=await Promise.race([ready,failed]);
  }
  const result=await worker.recognize(canvas);
  return result.data.text;
 }
 try{
  progress('Checking file locally…');
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const head=String.fromCharCode(...bytes);
  const pdf=head.startsWith('%PDF-');
  if(!pdf&&!head.startsWith('\x89PNG\r\n\x1a\n')&&!head.startsWith('\xff\xd8\xff')&&
    !(head.startsWith('RIFF')&&head.slice(8)==='WEBP'))
   throw new ImportProblem('Choose a PDF, PNG, JPEG or WebP file.');
  if(pdf&&!allowPDF)throw new ImportProblem('Enable PDF reading to read documents.');
  if(!pdf&&!allowOCR)throw new ImportProblem('Enable image recognition to read pictures.');
  const importText=pdf?readPdf(file,allowOCR?ocr:null,progress,signal):picture(file,ocr,onVisual);
  const result=clean((await Promise.race([importText,deadline])).slice(0,maxText));
  if(!result&&pdf&&!allowOCR)throw new ImportProblem('No text layer found. Enable image recognition to read scanned pages.');
  if(!/[\p{L}\p{N}]/u.test(result))
   throw new ImportProblem('No readable text found. Try a clearer crop or enter a caption.');
  return result;
 }catch(error){
  if(error instanceof ImportProblem)throw error;
  throw new ImportProblem('Could not read this file locally. Try a clearer image, an unlocked PDF or enter the text manually.');
 }finally{
  clearTimeout(timer);controller.abort();busy=false;
  if(worker)await worker.terminate();
 }
}
