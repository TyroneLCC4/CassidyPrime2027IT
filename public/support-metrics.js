// Pure, authenticated workbench calculations. No fabricated or extrapolated AI statistics.
export function metrics(tickets, now=Date.now()) {
  const open=tickets.filter(t=>!["closed","resolved"].includes(t.status));
  const closed=tickets.filter(t=>t.status==="closed");
  const resolved=tickets.filter(t=>["closed","resolved"].includes(t.status));
  const durations=resolved.map(t=>(Date.parse(t.resolvedAt)-Date.parse(t.created))/3600000).filter(x=>Number.isFinite(x)&&x>=0);
  const ratings=tickets.map(t=>t.csat?.rating).filter(x=>Number.isFinite(x)&&x>=1&&x<=5);
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
  const grouped=key=>Object.entries(tickets.reduce((a,t)=>{const k=String(t[key]||"Unspecified");a[k]=(a[k]||0)+1;return a;},Object.create(null))).sort((a,b)=>b[1]-a[1]);
  return {total:tickets.length,open:open.length,closed:closed.length,resolved:resolved.length,unassigned:open.filter(t=>!t.assignee).length,overdue:open.filter(t=>Date.parse(t.slaDue)<now).length,avgHours:mean(durations),durationCount:durations.length,avgCsat:mean(ratings),ratingCount:ratings.length,reopened:tickets.filter(t=>Number(t.reopenCount)>0).length,byCategory:grouped("category"),byPriority:grouped("priority")};
}
