// Bounded memory, independent of provider page ordering. Full scan per batch.
export function netlifyTicketPage(store){
 return async cursor=>{
 const selected=new Set();
 for await(const page of store.list({prefix:"CPT-",paginate:true})){
 for(const b of page.blobs){const k=b.key;if(typeof k!=="string"||!k.startsWith("CPT-")||(cursor!==null&&k<=cursor))continue;selected.add(k);if(selected.size>100){const largest=[...selected].sort().at(-1);selected.delete(largest);}}
 }
 const keys=[...selected].sort();return {keys,next:keys.at(-1)??null};
 };
}
