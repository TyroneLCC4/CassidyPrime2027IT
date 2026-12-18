// No production AI calls may occur until explicit release review.
const AI_RELEASE_APPROVED=false;
const integer=(v,min,max)=>{if(typeof v!=="string"||!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v))||Number(v)<min||Number(v)>max)throw Error("Invalid AI configuration");return Number(v)};
export function inspectAIProductionPolicy(env){
 const model=env.OPENAI_MODEL;
 if(typeof model!=="string"||!/^[A-Za-z0-9][A-Za-z0-9._-]{1,100}$/.test(model))throw Error("Explicit approved model required");
 const monthly=integer(env.AI_MONTHLY_REQUEST_CAP,1,1000),daily=integer(env.AI_DAILY_REQUEST_CAP,1,100),budget=integer(env.AI_MONTHLY_BUDGET_CENTS,1,2000)*10000;
 const input=integer(env.CPIT_AI_INPUT_MICROS_PER_MILLION,1,1000000000)/1e6,output=integer(env.CPIT_AI_OUTPUT_MICROS_PER_MILLION,1,1000000000)/1e6;
 if(daily>monthly)throw Error("Invalid daily cap");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(env.CPIT_AI_PRICE_REVIEW_DATE||"")||!Number.isFinite(Date.parse(env.CPIT_AI_PRICE_REVIEW_DATE)))throw Error("Price review date required");
 return {model,monthly,daily,budget,input,output,priceReviewDate:env.CPIT_AI_PRICE_REVIEW_DATE,executionAuthorized:false};
}
export function productionAIEnabled(env){return AI_RELEASE_APPROVED&&env.AI_METERING_ENABLED==="true"}
