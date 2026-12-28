// A same-origin relay keeps provider credentials and evidence selection on the server.
// Only the submitted question and validated public project references leave this tab.
export async function cloudReply({question,projectIds=[],priorSubject,pageSubject,signal,budget=true}){
 const controller=new AbortController();
 const cancel=()=>controller.abort();
 const deadline=setTimeout(cancel,budget?8400:21000);
 signal?.addEventListener('abort',cancel,{once:true});
 try{
   if(signal?.aborted)cancel();
   const response=await fetch('/api/guide',{
     method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',
     signal:controller.signal,headers:{'Content-Type':'application/json'},
     body:JSON.stringify({question,projectIds,priorSubject,pageSubject,consent:true,adult:true})
   });
   if(!response.ok)throw Object.assign(Error('Pixel is unavailable.'),{status:response.status});
   const {answer,groundedOnly,title,links,subject}=await response.json();
   if(typeof answer!=='string'||!answer.trim())throw Error('Empty response.');
   return {answer:answer.trim(),groundedOnly:groundedOnly===true,title,links,subject};
 }catch(error){
   if(controller.signal.aborted&&!signal?.aborted)throw Object.assign(Error('Pixel timed out.'),{status:504});
   throw error;
 }finally{
   clearTimeout(deadline);
   signal?.removeEventListener('abort',cancel);
 }
}
