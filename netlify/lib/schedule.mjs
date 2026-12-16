const minute=x=>typeof x==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x)?Number(x.slice(0,2))*60+Number(x.slice(3)):NaN;
export function localDate(x){if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x))return NaN;const n=Date.parse(x+"+02:00");return Number.isFinite(n)&&new Date(n+7200000).toISOString().slice(0,16)===x?n:NaN}
export function profile(b){
 if(!Array.isArray(b.days)||b.days.length!==7||!Array.isArray(b.blocks)||b.blocks.length>100||!Number.isInteger(b.travel)||b.travel<0||b.travel>120)return null;
 const days=[];for(const day of b.days){if(!Array.isArray(day)||day.length>4)return null;const slots=[];for(const x of day){if(!Array.isArray(x)||x.length!==2)return null;const a=minute(x[0]),z=minute(x[1]);if(!Number.isFinite(a)||!Number.isFinite(z)||a>=z||slots.some(y=>y[0]<z&&y[1]>a))return null;slots.push([a,z])}days.push(slots)}
 const blocks=[];for(const x of b.blocks){if(!x||typeof x!=="object")return null;const start=localDate(x.start),end=localDate(x.end);if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end)return null;blocks.push({start,end})}
 return {days,blocks,travel:b.travel,skills:Array.isArray(b.skills)?b.skills.filter(x=>typeof x==="string").map(x=>x.trim().slice(0,60)).filter(Boolean).slice(0,20):[]};
}
export function available(p,start,end,travel=0){
 if(!p)return false;const a=start-travel*60000,z=end+travel*60000,d=new Date(a+7200000),e=new Date(z+7200000);
 if(d.toISOString().slice(0,10)!==e.toISOString().slice(0,10))return false;
 const m=d.getUTCHours()*60+d.getUTCMinutes(),n=e.getUTCHours()*60+e.getUTCMinutes();
 return p.days[d.getUTCDay()].some(x=>x[0]<=m&&x[1]>=n)&&!p.blocks.some(x=>x.start<z&&x.end>a);
}
export function conflicts(orders,engineer,start,end,travel=0){
 return Object.values(orders).some(o=>{const j=o.job;if(!j||j.state==="completed"||!(j.staffId===engineer.id||(!j.staffId&&j.engineer.toLowerCase()===engineer.name.toLowerCase())))return false;const b=(j.travel||0)*60000;return Date.parse(j.start)-b<end+travel*60000&&Date.parse(j.end)+b>start-travel*60000});
}
