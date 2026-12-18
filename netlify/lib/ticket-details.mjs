export function applyTicketDetails(t,b,actor,sla,now){
 if(!["admin","manager","engineer"].includes(actor.role)||actor.role==="engineer"&&t.staffId!==actor.id)return false;
 if(!["new","reopened","in_progress"].includes(t.status))return false;
 const note=typeof b.note==="string"?b.note.trim().slice(0,2000):"",hours=b.hours===undefined?0:b.hours;
 if(typeof hours!=="number"||!Number.isFinite(hours)||hours<0||hours>24)return false;
 if(b.priority!==undefined&&(actor.role==="engineer"||!Object.hasOwn(sla,b.priority)||!Number.isFinite(Date.parse(t.created))))return false;
 if(!note&&!hours&&b.priority===undefined)return false;
 if(b.priority!==undefined){t.priority=b.priority;t.slaDue=new Date(Date.parse(t.created)+sla[b.priority]*60000).toISOString();}
 if(hours)t.hours=Math.round(((Number(t.hours)||0)+hours)*100)/100;
 if(note){t.timeline??=[];t.timeline.push({at:now,by:actor.id,public:b.notePublic===true,text:note});}
 return true;
}
