import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hasAccess,sameOrigin,priceFor} from '../lib/platform/policy';
import {FamilyCloudStorage} from '../src/cloudStorage';
import {emptyFamily} from '../src/familyData';
const now=Date.parse('2026-12-01T00:00:00Z');
test('trial has an exact seven-day boundary; only current active subscriptions grant paid access',()=>{
 assert.equal(hasAccess('2026-12-01T00:00:01Z',[],now),true);
 assert.equal(hasAccess('2026-12-01T00:00:00Z',[],now),false);
 for(const status of ['past_due','unpaid','canceled','incomplete','trialing'])assert.equal(hasAccess('2026-01-01',[{status,current_period_end:'2027-01-01'}],now),false);
 assert.equal(hasAccess('2026-01-01',[{status:'active',current_period_end:'2027-01-01'}],now),true);
 assert.equal(hasAccess('2026-01-01',[{status:'active',current_period_end:'2026-11-01'}],now),false);
});
test('checkout accepts only configured plans; origin cannot be spoofed via Host headers',()=>{
 assert.equal(priceFor('monthly',{STRIPE_PRICE_MONTHLY:'price_month'}),'price_month');
 for(const plan of ['price_forged','unknown',null])assert.throws(()=>priceFor(plan,{STRIPE_PRICE_MONTHLY:'price_month'}));
 assert.throws(()=>priceFor('yearly',{}));
 assert.equal(sameOrigin(new Request('https://spoof.test',{headers:{Origin:'https://evil.test',Host:'versenest.test'}}),'https://versenest.test'),false);
 assert.equal(sameOrigin(new Request('https://internal.test',{headers:{Origin:'https://versenest.test'}}),'https://versenest.test'),true);
});
class Local{data=new Map<string,string>();getItem(k:string){return this.data.get(k)??null;}setItem(k:string,v:string){this.data.set(k,v);}removeItem(k:string){this.data.delete(k);}}
test('verified legacy namespace is copied without deleting original or leaking to other accounts',async()=>{
 const local=new Local();const raw=JSON.stringify(emptyFamily()),key='versenest_database_v1';local.setItem('versenest_account_old:'+key,raw);
 const offline:typeof fetch=async()=>{throw Error('offline');};
 const current=new FamilyCloudStorage(local as any,offline);current.bindAccount('new',false,'old');assert.equal(await current.getItem(key),raw);assert.equal(local.getItem('versenest_account_old:'+key),raw);
 const stranger=new FamilyCloudStorage(local as any,offline);stranger.bindAccount('stranger');assert.equal(await stranger.getItem(key),null);
 assert.throws(()=>current.bindAccount('other'),/account changed/);
});
test('expired-trial sync keeps local edits and reports subscription state',async()=>{
 const local=new Local();const send:typeof fetch=async(_r,init)=>init?.method==='PUT'?Response.json({error:'expired'},{status:402}):Response.json({data:null,revision:0});
 const cloud=new FamilyCloudStorage(local as any,send);cloud.bindAccount('a');await cloud.getItem('versenest_database_v1');
 const raw=JSON.stringify(emptyFamily());await cloud.setItem('versenest_database_v1',raw);
 assert.equal(local.getItem('versenest_account_a:versenest_database_v1'),raw);assert.match(cloud.state.message,/trial has ended/);
});
