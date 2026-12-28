// All model assets load only after opt-in. This worker has no tools, DOM or admin context.
// Qwen2.5 0.5B Instruct (Apache-2.0), fixed model snapshots, local inference only.
const cpuModel='https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf';
const cpuHash='74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db';
const gpuModel='Qwen2.5-0.5B-Instruct-q4f32_1-MLC';
let engine,loading,working=false;
const status=text=>self.postMessage({status:text});
const modelCache='rejvi-ai-on-device-1';
async function getWeights(){
 const cache=await self.caches?.open(modelCache).catch(()=>null);
 const cached=await cache?.match(cpuModel).catch(()=>null);
 if(cached){status('Opening the saved model…');return cached.blob();}
 status('Downloading Qwen · 0%');
 const response=await fetch(cpuModel,{credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok||!response.body)throw Error('download');
 let size=0,progress=-1;
 const stream=response.body.pipeThrough(new TransformStream({transform(value,controller){
  size+=value.length;
  if(size>491400032)throw Error('size');
  controller.enqueue(value);
  const pct=Math.floor(100*size/491400032);
  if(pct!==progress){status('Downloading Qwen · '+pct+'%');progress=pct;}
 }}));
 const blob=await new Response(stream).blob();
 if(blob.size!==491400032)throw Error('incomplete');
 status('Verifying the model…');
 const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 if(Array.from(new Uint8Array(h),n=>n.toString(16).padStart(2,'0')).join('')!==cpuHash)throw Error('checksum');
 await cache?.put(cpuModel,new Response(blob)).catch(()=>{});
 return blob;
}
async function getEngine(){
 const cached=await self.caches?.has(modelCache).catch(()=>false);
 let gpu;
 if(self.navigator.gpu&&!cached)try{
   const a=await self.navigator.gpu.requestAdapter();
   if(a&&!a.isFallbackAdapter&&!a.info?.isFallbackAdapter&&!/swiftshader|llvmpipe/i.test(a.info?.description||''))gpu=a;
 }catch{}
 if(gpu){
   const {CreateMLCEngine,prebuiltAppConfig}=await import('/local-model/web-llm.js?v=0.2.89');
   const base=prebuiltAppConfig.model_list.find(x=>x.model_id===gpuModel);
   const model={...base,model:base.model+'/resolve/8e6ec5f417c7d0e1414703ef619b8a24686e3ab0/'};
   const llm=await CreateMLCEngine(gpuModel,{appConfig:{model_list:[model]},logLevel:'SILENT',
      initProgressCallback:r=>status('Preparing Qwen · '+Math.floor(r.progress*100)+'%')});
   return options=>llm.chat.completions.create(options);
 }
 const {Wllama}=await import('/local-model/wllama.js?v=4.1.0');
 const llm=new Wllama({default:'/local-model/wllama.wasm?v=4.1.0'},{suppressNativeLog:true,allowOffline:true});
 llm.setCompat({wasm:'/local-model/compat.wasm?v=4.1.0'});
 const weights=await getWeights();
 status('Opening Qwen on your device…');
 await llm.loadModel([weights],{n_ctx:2048,n_threads:1,n_gpu_layers:0,n_batch:128});
 return options=>llm.createChatCompletion(options);
}
self.onmessage=async({data})=>{
 if(working||!Array.isArray(data?.messages))return;
 working=true;
 try{
   status('Preparing the local model…');
   engine??=await (loading??=getEngine());
   status('Writing on this device…');
   const chunks=await engine({messages:data.messages,max_tokens:180,temperature:0.15,top_p:0.88,stream:true});
   let answer='';
   for await(const event of chunks){
    const part=event.choices?.[0]?.delta?.content;
    if(part){answer+=part;self.postMessage({token:answer});}
   }
   if(!answer.trim())throw Error('empty');
   self.postMessage({answer:answer.trim()});
 }catch(e){
   // Never forward provider or model logs containing submitted content.
   self.postMessage({error:'Could not run the local model.'});
 }finally{working=false;}
};
