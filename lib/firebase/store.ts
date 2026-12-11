import 'server-only';
import {firestore} from './admin';
import {encodeFamily,decodeFamily} from './codec';
import {hasAccess} from '../platform/policy';
import {CONSENT_TEXT,CONSENT_VERSION} from '../../src/accountTypes';
export interface Subscription {status:string;current_period_end:string|null;event_created:number;price_id:string|null}
export interface Account {trial_ends_at:string;created_at:string;subscriptions:Record<string,Subscription>}
export class StorageError extends Error{constructor(public status:number,message:string){super(message);}}
export async function ensureAccount(uid:string,createdAt:string){
 const ref=firestore().collection('accounts').doc(uid);
 return firestore().runTransaction(async tx=>{const saved=await tx.get(ref);if(saved.exists)return saved.data() as Account;
 const account:Account={created_at:createdAt,trial_ends_at:new Date(Date.parse(createdAt)+7*86400000).toISOString(),subscriptions:{}};
 tx.create(ref,account);return account;});
}
export async function readAccount(uid:string){const saved=await firestore().collection('accounts').doc(uid).get();if(!saved.exists)throw Error('Account missing.');return saved.data() as Account;}
export async function readProfile(uid:string){return (await firestore().collection('parent_profiles').doc(uid).get()).data()??null;}
export async function saveProfile(uid:string,email:string,name:string,opt:boolean){
 const db=firestore(),ref=db.collection('parent_profiles').doc(uid),now=new Date().toISOString(),event=ref.collection('consent_events').doc();
 await db.runTransaction(async tx=>{const saved=(await tx.get(ref)).data();const changed=!saved||saved.email!==email||saved.marketing_opt_in!==opt;
 if(changed)tx.create(event,{email,opted_in:opt,consent_text:CONSENT_TEXT,consent_version:CONSENT_VERSION,recorded_at:now});
 tx.set(ref,{user_id:uid,email,name,marketing_opt_in:opt,consent_at:changed?now:saved.consent_at,consent_version:CONSENT_VERSION,created_at:saved?.created_at??now,updated_at:now});});
}
export async function readFamily(uid:string){
 const ref=firestore().collection('families').doc(uid),saved=(await ref.get()).data();if(!saved)return {data:null,revision:0,updatedAt:null};
 const parts=await ref.collection('versions').doc(String(saved.revision)).collection('chunks').orderBy('index').get();
 if(parts.size!==saved.chunk_count)throw Error('Incomplete family version.');
 return {data:decodeFamily(parts.docs.map(d=>d.get('value'))),revision:saved.revision as number,updatedAt:saved.updated_at as string};
}
export async function saveFamily(uid:string,data:unknown,revision:number){
 const db=firestore(),ref=db.collection('families').doc(uid),accountRef=db.collection('accounts').doc(uid),chunks=encodeFamily(data),now=new Date().toISOString();
 return db.runTransaction(async tx=>{
 const [saved,member]=await Promise.all([tx.get(ref),tx.get(accountRef)]);const account=member.data() as Account|undefined;
 if(!account||!hasAccess(account.trial_ends_at,Object.values(account.subscriptions)))throw new StorageError(402,'Your trial has ended. Subscribe to save changes. Your records are preserved.');
 if((saved.data()?.revision??0)!==revision)throw new StorageError(409,'Another device saved newer changes. Both copies are preserved.');
 const next=revision+1,version=ref.collection('versions').doc(String(next));
 tx.create(version,{revision:next,updated_at:now,chunk_count:chunks.length});
 chunks.forEach((value,index)=>tx.create(version.collection('chunks').doc(String(index).padStart(3,'0')),{index,value}));
 tx.set(ref,{revision:next,updated_at:now,chunk_count:chunks.length});return {revision:next,updatedAt:now};
 });
}
export async function getCustomer(uid:string){return (await firestore().collection('billing_customers').doc(uid).get()).get('customer_id') as string|undefined;}
export async function saveCustomer(uid:string,customerId:string){
 const db=firestore(),ref=db.collection('billing_customers').doc(uid),owner=db.collection('billing_customer_owners').doc(customerId);
 return db.runTransaction(async tx=>{const existing=await tx.get(ref);if(existing.exists)return existing.get('customer_id') as string;
 tx.create(ref,{customer_id:customerId});tx.create(owner,{user_id:uid});return customerId;});
}
export async function customerOwner(customerId:string){return (await firestore().collection('billing_customer_owners').doc(customerId).get()).get('user_id') as string|undefined;}
export async function syncSubscription(uid:string,id:string,subscription:Subscription){
 const ref=firestore().collection('accounts').doc(uid);
 await firestore().runTransaction(async tx=>{const account=(await tx.get(ref)).data() as Account|undefined;if(!account)throw Error('Account missing.');
 const old=account.subscriptions[id];if(old&&old.event_created>subscription.event_created)return;
 const subscriptions={...account.subscriptions,[id]:subscription};tx.update(ref,{subscriptions});});
}
export async function listParents(cursor:string|null,subscribers:boolean){
 let query=firestore().collection('parent_profiles').orderBy('user_id').limit(51);
 if(subscribers)query=query.where('marketing_opt_in','==',true);if(cursor)query=query.startAfter(cursor);
 const result=await query.get();return result.docs.map(d=>d.data());
}
// Serialize Stripe reads and writes per subscription, including events with the same timestamp.
// A crashed invocation's lease expires; concurrent deliveries return a retryable webhook error.
export async function withSubscriptionLock<T>(id:string,work:()=>Promise<T>){
 const ref=firestore().collection('subscription_locks').doc(id),token=crypto.randomUUID();
 await firestore().runTransaction(async tx=>{const saved=(await tx.get(ref)).data();if(saved?.expires_at>Date.now())throw Error('Subscription sync in progress.');tx.set(ref,{token,expires_at:Date.now()+120000});});
 try{return await work();}finally{await firestore().runTransaction(async tx=>{const saved=(await tx.get(ref)).data();if(saved?.token===token)tx.set(ref,{token,expires_at:0});});}
}
