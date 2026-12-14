import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
// Completely in-memory fake Blobs; never connect to Netlify or OpenAI.
registerHooks({resolve(specifier,context,next){if(specifier==="@netlify/blobs")return {url:"data:text/javascript,export const getStore=()=>globalThis.fakeStore",shortCircuit:true};return next(specifier,context)}});
const map=new Map();globalThis.fakeStore={get:async k=>map.get(k),setJSON:async(k,v)=>map.set(k,v)};
const {default:api}=await import("../netlify/functions/api.mjs");
const origin="https://preview.example.invalid";
function request(messages,headers={}){return new Request(origin+"/api/triage",{method:"POST",headers:{"content-type":"application/json",origin,...headers},body:JSON.stringify({messages})})}
const messages=[{role:"user",content:"Synthetic Outlook sync problem"}];
test("triage uses safe synthetic provider and preserves response contract",async()=>{
 process.env.OPENAI_API_KEY="synthetic-not-a-real-key";
 globalThis.fetch=async(url,options)=>{assert.equal(url,"https://api.openai.com/v1/responses");const data=JSON.parse(options.body);assert.equal(data.store,false);assert.match(data.instructions,/Candidate low-risk/);return Response.json({output:[{content:[{type:"output_text",text:JSON.stringify({reply:"SYNTHETIC: Does webmail work?",status:"in_progress",category:"Microsoft 365 & Exchange",summary:"Synthetic",ticket_title:"Synthetic issue",ticket_description:"Synthetic only",handoff_reason:"",offer_ticket:true})}]}]})};
 let res=await api(request(messages));assert.equal(res.status,200);let data=await res.json();assert.match(data.reply,/SYNTHETIC/);assert.equal(data.ticketTitle,"Synthetic issue");assert.equal(data.suggestedPriority,"P3");
 globalThis.fetch=async()=>Response.json({error:{code:"invalid_issuer",message:"private provider details"}},{status:401});
 res=await api(request(messages));assert.equal(res.status,502);data=await res.json();assert.equal(data.code,"AI_AUTH");assert.doesNotMatch(JSON.stringify(data),/private provider details/);
 delete process.env.OPENAI_API_KEY;
 res=await api(request(messages));assert.equal(res.status,503);
 res=await api(request(messages,{origin:"https://other.example.invalid"}));assert.equal(res.status,403);
 // Rate limiting writes only to fake in-memory map. Existing ticket paths were never invoked.
});
