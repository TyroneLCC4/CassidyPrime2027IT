import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
test("Retired staff entry points lead to the unified workspace without obsolete API calls",async()=>{for(const p of ["public/admin.html","public/commercial-admin.html"]){const html=await read(p);assert.match(html,/href="\/staff\.html"/);assert.match(html,/noindex,nofollow,noarchive/);assert.doesNotMatch(html,/<script\b|<form\b|api\(/i)}});
test("Staff workspace distinguishes 401 from locked or failed service",async()=>{const js=await read("public/staff.js");assert.match(js,/if\(e\.status!==401\)/);assert.match(js,/e\.status===503/);assert.match(js,/Staff workspace unavailable/);assert.match(js,/Retry connection/)});
test("Public API activation lock remains first in request handler",async()=>{const js=await read("netlify/functions/api.mjs");const lock=js.indexOf('return J({error:"Production candidate is not activated."},503);');assert.ok(lock>=0);assert.ok(lock<js.indexOf("if(!productionIdentity(req,process.env))"))});
