// Policy only; API activation remains prohibited.
export function productionIdentity(req,env){
 return env.CONTEXT==="production"&&typeof env.CPIT_PRODUCTION_SITE_ID==="string"&&env.CPIT_PRODUCTION_SITE_ID.length>0&&env.SITE_ID===env.CPIT_PRODUCTION_SITE_ID&&new URL(req.url).origin==="https://www.cassidyprimeit.co.za";
}
export function productionStoreName(kind){
 const names={tickets:"tickets",clients:"clients",audit:"audit",ratelimit:"ratelimit",staff:"staff-production-v1",ai:"ai-access-production-v1"};
 if(!Object.hasOwn(names,kind))throw Error("Unknown production store");
 return names[kind];
}

export function productionStore(req,env,kind,open){
 if(!productionIdentity(req,env))throw Error("Production identity rejected");
 return open({name:productionStoreName(kind),consistency:"strong"});
}
