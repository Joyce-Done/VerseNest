import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {encodeFamily,decodeFamily} from '../lib/firebase/codec';
// Transaction fixture exercises application ownership/conflict rules; hosted Firestore is a release check.
const records=new Map<string,any>();
const copy=(value:any)=>value===undefined?undefined:structuredClone(value);
class Ref{
 constructor(public path:string){}
 collection(name:string){return new Collection(this.path+'/'+name);}
 async get(){return snapshot(this.path);}
}
let auto=0;
class Collection{
 constructor(public path:string,public ordering='',public limitCount=Infinity,public after='',public filter?:[string,any]){}
 doc(id?:string){return new Ref(this.path+'/'+(id??'auto-'+ ++auto));}
 orderBy(key:string){return new Collection(this.path,key,this.limitCount,this.after,this.filter);}
 limit(n:number){return new Collection(this.path,this.ordering,n,this.after,this.filter);}
 startAfter(id:string){return new Collection(this.path,this.ordering,this.limitCount,id,this.filter);}
 where(key:string,_op:string,value:any){return new Collection(this.path,this.ordering,this.limitCount,this.after,[key,value]);}
 async get(){let entries=[...records.entries()].filter(([key,v])=>key.startsWith(this.path+'/')&&key.split('/').length===this.path.split('/').length+1&&(!this.filter||v[this.filter[0]]===this.filter[1]));entries.sort((a,b)=>a[1][this.ordering]<b[1][this.ordering]?-1:1);entries=entries.filter(([,v])=>!this.after||v[this.ordering]>this.after).slice(0,this.limitCount);return {size:entries.length,docs:entries.map(([key])=>snapshot(key))};}
}
const snapshot=(path:string)=>({exists:records.has(path),data:()=>copy(records.get(path)),get:(key:string)=>copy(records.get(path)?.[key])});
const db={collection:(name:string)=>new Collection(name),runTransaction:async(fn:any)=>{const writes:(()=>void)[]=[];const tx={get:async(ref:Ref)=>snapshot(ref.path),create:(ref:Ref,value:any)=>{if(records.has(ref.path))throw Error('exists');writes.push(()=>records.set(ref.path,copy(value)));},set:(ref:Ref,value:any)=>writes.push(()=>records.set(ref.path,copy(value))),update:(ref:Ref,value:any)=>writes.push(()=>records.set(ref.path,{...records.get(ref.path),...copy(value)}))};const result=await fn(tx);writes.forEach(write=>write());return result;}};
(globalThis as any).__firebaseDb=db;
const result=await build({entryPoints:['lib/firebase/store.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'fixture',setup(b){b.onResolve({filter:/server-only/},()=>({path:'empty',namespace:'fixture'}));b.onResolve({filter:/\.\/admin$/},()=>({path:'admin',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='admin'?'export const firestore=()=>globalThis.__firebaseDb;':'',loader:'js'}));}}]});
const store=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
test('large UTF-8 family records round trip below Firestore per-document limits',()=>{const family={text:'信仰🌿'.repeat(150000)};const chunks=encodeFamily(family);assert.ok(chunks.length>1);for(const chunk of chunks)assert.ok(Buffer.byteLength(chunk)<250000);assert.deepEqual(decodeFamily(chunks),family);assert.throws(()=>encodeFamily({text:'x'.repeat(4000000)}));});
test('trial uses trusted Auth creation time and never resets on a returning account',async()=>{records.clear();const created=new Date().toISOString();const first=await store.ensureAccount('a',created);assert.equal(Date.parse(first.trial_ends_at)-Date.parse(created),7*86400000);const returning=await store.ensureAccount('a','2099-01-01');assert.deepEqual(first,returning);});
test('family saves retain prior versions, reject stale saves, and isolate owner reads',async()=>{records.clear();await store.ensureAccount('a',new Date().toISOString());await store.ensureAccount('b',new Date().toISOString());assert.deepEqual(await store.readFamily('b'),{data:null,revision:0,updatedAt:null});await store.saveFamily('a',{verses:['John 3:16']},0);await store.saveFamily('a',{verses:['Psalm 23:1']},1);await assert.rejects(store.saveFamily('a',{forged:true},1),(e:any)=>e.status===409);assert.deepEqual((await store.readFamily('a')).data,{verses:['Psalm 23:1']});assert.equal(records.has('families/a/versions/1/chunks/000'),true);assert.equal((await store.readFamily('b')).data,null);});
test('expired families retain read access; only a valid paid subscription enables writes',async()=>{records.clear();await store.ensureAccount('expired','2020-01-01');await assert.rejects(store.saveFamily('expired',{},0),(e:any)=>e.status===402);await store.syncSubscription('expired','sub_1',{status:'active',current_period_end:'2099-01-01',event_created:10,price_id:'price_1'});await store.saveFamily('expired',{kept:true},0);await store.syncSubscription('expired','sub_1',{status:'canceled',current_period_end:'2099-01-01',event_created:11,price_id:'price_1'});await store.syncSubscription('expired','sub_1',{status:'active',current_period_end:'2099-01-01',event_created:9,price_id:'price_1'});await assert.rejects(store.saveFamily('expired',{},1),(e:any)=>e.status===402);assert.deepEqual((await store.readFamily('expired')).data,{kept:true});});
test('consent history records changes and withdrawals without duplicate events',async()=>{records.clear();await store.saveProfile('a','a@example.test','Alice',false);await store.saveProfile('a','a@example.test','Alice',false);await store.saveProfile('a','a@example.test','Alice',true);await store.saveProfile('a','a@example.test','Alice',false);assert.equal([...records.keys()].filter(k=>k.includes('/consent_events/')).length,3);assert.equal((await store.readProfile('a')).marketing_opt_in,false);});
test('billing customer mapping is one-to-one and is not overwritten by retries',async()=>{records.clear();assert.equal(await store.saveCustomer('a','cus_1'),'cus_1');assert.equal(await store.saveCustomer('a','cus_2'),'cus_1');assert.equal(await store.getCustomer('a'),'cus_1');assert.equal(await store.customerOwner('cus_1'),'a');assert.equal(await store.customerOwner('cus_2'),undefined);});
test('Firestore client rules deny every path',()=>{assert.match(readFileSync('firestore.rules','utf8'),/allow read, write: if false/);});
test('subscription synchronization leases reject concurrent deliveries and release after failures',async()=>{records.clear();await assert.rejects(store.withSubscriptionLock('sub_1',async()=>{await assert.rejects(store.withSubscriptionLock('sub_1',async()=>{}),/in progress/);throw Error('provider failure');}),/provider failure/);let ran=false;await store.withSubscriptionLock('sub_1',async()=>{ran=true;});assert.equal(ran,true);});
