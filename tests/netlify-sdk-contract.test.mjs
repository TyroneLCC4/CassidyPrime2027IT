import test from "node:test";
import assert from "node:assert/strict";
import {getStore} from "@netlify/blobs";
import {netlifyTicketPage} from "../netlify/lib/reconcile-adapter.mjs";
import {productionStoreName} from "../netlify/lib/production-policy.mjs";
test("installed Netlify SDK exposes required storage interface without network access",()=>{
 const store=getStore({name:productionStoreName("staff"),siteID:"00000000-0000-4000-8000-000000000000",token:"synthetic-not-a-real-token",consistency:"strong"});
 for(const method of ["get","getWithMetadata","set","list"])assert.equal(typeof store[method],"function");
 assert.equal(typeof netlifyTicketPage(store),"function");
});
