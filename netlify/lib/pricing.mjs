export const AI_PRICES=Object.freeze({50:5000,100:9900});
export function estimateSupport(type,minutes,afterHours=false){
 if(!["remote","onsite"].includes(type)||!Number.isInteger(minutes)||minutes<15||minutes>480||typeof afterHours!=="boolean")throw Error("Invalid support estimate.");
 const step=type==="remote"?15:30,minimum=type==="remote"?30:60;
 const billed=Math.max(minimum,Math.ceil(minutes/step)*step),rate=(type==="remote"?65000:85000)*(afterHours?1.5:1);
 return {billed,rate,amountCents:Math.round(rate*billed/60)};
}
