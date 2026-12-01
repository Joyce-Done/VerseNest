import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import Stripe from 'stripe';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
import {emptyFamily} from '../src/familyData';
const globals=globalThis as any;
async function loadRoute(entry:string,name:string){
 mkdirSync('tmp/tests',{recursive:true});
 await build({entryPoints:[entry],outfile:`tmp/tests/${name}.mjs`,bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{name:'test-clients',setup(b){
 b.onResolve({filter:/server-only$/},()=>({path:'empty',namespace:'test'}));
 b.onResolve({filter:/supabase\/server$/},()=>({path:'server',namespace:'test'}));
 b.onResolve({filter:/supabase\/admin$/},()=>({path:'admin',namespace:'test'}));
 b.onResolve({filter:/platform\/stripe$/},()=>({path:'stripe',namespace:'test'}));
 b.onLoad({filter:/.*/,namespace:'test'},({path})=>({contents:path==='stripe'?'export function stripeClient(){return globalThis.__stripe};export function appUrl(){return new URL(process.env.APP_URL).origin}':path==='empty'?'':path==='server'?'export async function serverClient(){return globalThis.__db}':'export function adminClient(){return globalThis.__admin}',loader:'js'}));
 }}]});
 return import(pathToFileURL(process.cwd()+`/tmp/tests/${name}.mjs`).href);
}
test('family routes reject spoofed headers, wrong accounts/origins and malformed input; preserve conflict/expiry responses',async()=>{
 process.env.APP_URL='https://versenest.test';
 const api=await loadRoute('app/api/family/route.ts','family-route');
 let user:any=null,call:any=null;
 globals.__db={auth:{getUser:async()=>({data:{user},error:null})},rpc:async(name:any,args:any)=>{call={name,args};return {data:{revision:1},error:null};}};
 const req=(method='GET',body?:unknown,headers:Record<string,string>={})=>new Request('https://versenest.test/api/family',{method,headers:{Origin:'https://versenest.test','Content-Type':'application/json',...headers},...(body?{body:JSON.stringify(body)}:{})});
 assert.equal((await api.GET(req('GET',undefined,{'oai-authenticated-user-id':'forged','oai-authenticated-user-email':'owner@example.com'}))).status,401);
 user={id:'verified-user',email:'a@example.com',email_confirmed_at:'2026-12-01'};
 assert.equal((await api.PUT(req('PUT',{data:emptyFamily(),revision:0},{'X-VerseNest-Account':'other'}))).status,403);
 assert.equal((await api.PUT(req('PUT',{data:emptyFamily(),revision:0},{Origin:'https://evil.test'}))).status,403);
 assert.equal((await api.PUT(req('PUT',{data:'bad',revision:0}))).status,400);
 assert.equal((await api.PUT(req('PUT',{data:emptyFamily(),revision:0}))).status,200);assert.equal(call.name,'save_family');assert.equal(call.args.p_revision,0);
 globals.__db.rpc=async()=>({data:null,error:{message:'revision_conflict'}});assert.equal((await api.PUT(req('PUT',{data:emptyFamily(),revision:0}))).status,409);
 globals.__db.rpc=async()=>({data:null,error:{message:'subscription_required'}});assert.equal((await api.PUT(req('PUT',{data:emptyFamily(),revision:0}))).status,402);
});
test('webhook validates actual signatures, uses current Stripe state, retries storage failures and safely replays',async()=>{
 process.env.STRIPE_SECRET_KEY='sk_test_fake_for_offline_tests';process.env.STRIPE_WEBHOOK_SECRET='whsec_test';
 let lookups=0,updates=0,fail=false;
 // Route imports the real SDK for signature verification, but the constructor's
 // subscription resource is replaced through a dedicated module during bundling.
 await build({entryPoints:['app/api/billing/webhook/route.ts'],outfile:'tmp/tests/webhook.mjs',bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{name:'stripe-transport',setup(b){
 b.onResolve({filter:/server-only$/},()=>({path:'empty',namespace:'test'}));
 b.onResolve({filter:/supabase\/admin$/},()=>({path:'admin',namespace:'test'}));
 b.onResolve({filter:/platform\/stripe$/},()=>({path:'stripe',namespace:'test'}));
 b.onLoad({filter:/.*/,namespace:'test'},({path})=>({contents:path==='empty'?'':path==='admin'?'export function adminClient(){return globalThis.__admin}':'export function stripeClient(){return globalThis.__stripe}',loader:'js'}));
 }}]});
 const sdk=new Stripe('sk_test_fake_for_offline_tests');
 globals.__stripe={webhooks:sdk.webhooks,subscriptions:{retrieve:async()=>{lookups++;return {id:'sub_1',customer:'cus_1',status:'canceled',metadata:{versenest_user_id:'user_1'},items:{data:[{price:{id:'price_month'},current_period_end:1800000000}]}};}}};
 globals.__admin={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{user_id:'user_1'},error:null})})})}),rpc:async(_n:any,args:any)=>{updates++;assert.equal(args.p_status,'canceled','Do not trust the stale active event payload');return {error:fail?{message:'outage'}:null};}};
 const api=await import(pathToFileURL(process.cwd()+'/tmp/tests/webhook.mjs').href);
 const payload=JSON.stringify({id:'evt_1',created:1700000000,type:'customer.subscription.updated',data:{object:{id:'sub_1',status:'active'}}});
 const send=(valid=true)=>new Request('https://versenest.test/api/billing/webhook',{method:'POST',body:payload,headers:{'stripe-signature':valid?sdk.webhooks.generateTestHeaderString({payload,secret:'whsec_test'}):'invalid'}});
 assert.equal((await api.POST(send(false))).status,400);assert.equal(lookups,0);
 assert.equal((await api.POST(send())).status,200);assert.equal((await api.POST(send())).status,200);assert.equal(updates,2);
 fail=true;assert.equal((await api.POST(send())).status,500);
});

test('checkout reuses open sessions, allows fresh attempts after expiry and rejects active duplicate purchases',async()=>{
 process.env.APP_URL='https://versenest.test';process.env.STRIPE_PRICE_MONTHLY='price_month';
 globals.__db={auth:{getUser:async()=>({data:{user:{id:'user_1',email:'a@example.com',email_confirmed_at:'2026-12-01'}},error:null})}};
 globals.__admin={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{customer_id:'cus_1'},error:null})})})})};
 let previous:any=undefined,created=0,active=false;const keys:string[]=[];
 globals.__stripe={prices:{retrieve:async(id:string)=>{assert.equal(id,'price_month');return {active:true,recurring:{usage_type:'licensed'}};}},subscriptions:{list:async()=>({data:active?[{status:'active'}]:[]})},checkout:{sessions:{list:async()=>({data:previous?[previous]:[]}),create:async(args:any,opts:any)=>{
  assert.equal(args.customer,'cus_1');assert.equal(args.subscription_data.metadata.versenest_user_id,'user_1');assert.ok(!('trial_period_days' in args.subscription_data));
  assert.equal(args.success_url,'https://versenest.test/?billing=success');keys.push(opts.idempotencyKey);created++;previous={id:'cs_'+created,status:'open',url:'https://checkout.stripe.com/test_'+created};return previous;
 }}}};
 const api=await loadRoute('app/api/billing/checkout/route.ts','checkout-route');
 const req=(plan='monthly')=>new Request('https://versenest.test/api/billing/checkout',{method:'POST',headers:{Origin:'https://versenest.test','Content-Type':'application/json'},body:JSON.stringify({plan,price:'price_forged',userId:'forged'})});
 assert.equal((await api.POST(req('price_forged'))).status,400);assert.equal(created,0);
 const first=await api.POST(req());assert.equal(first.status,200);const second=await api.POST(req());assert.equal(second.status,200);assert.equal(created,1,'Reuse open checkout');
 previous={...previous,status:'expired'};assert.equal((await api.POST(req())).status,200);assert.equal(created,2);assert.notEqual(keys[0],keys[1]);
 active=true;assert.equal((await api.POST(req())).status,409);assert.equal(created,2);
});
