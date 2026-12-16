// Adapter consumes Netlify's paginated list iterator. No network access on import.
export function netlifyTicketPage(store){
 return async cursor=>{
 let previous=null;
 for await(const page of store.list({prefix:"CPT-",paginate:true})){
 const keys=page.blobs.map(b=>b.key).sort();
 if(keys.length===0)continue;
 const remaining=keys.filter(k=>cursor===null||k>cursor);
 if(remaining.length){const batch=remaining.slice(0,100);return {keys:batch,next:batch.at(-1)};}
 previous=keys.at(-1);
 }
 return {keys:[],next:null};
 };
}
