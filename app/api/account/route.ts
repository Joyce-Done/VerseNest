import {identity,json,route,origin,input,HttpError} from '../../../lib/platform/http';
import {CONSENT_VERSION} from '../../../src/accountTypes';
import {hasAccess} from '../../../lib/platform/policy';
import {readAccount,readProfile,saveProfile} from '../../../lib/firebase/store';
export const dynamic='force-dynamic';
async function account(request:Request){
 const {user,isOwner}=await identity(request);const [member,p]=await Promise.all([readAccount(user.id),readProfile(user.id)]),subs=Object.values(member.subscriptions);
 const profile=p?{name:p.name,email:user.email,marketingOptIn:p.email===user.email&&p.marketing_opt_in,consentAt:p.email===user.email?p.consent_at:null,createdAt:p.created_at,updatedAt:p.updated_at}:null;
 return json({userId:user.id,email:user.email,isOwner,profile,legacyOwnerId:null,billing:{trialEndsAt:member.trial_ends_at,accessUntil:new Date(Math.max(Date.parse(member.trial_ends_at),...subs.filter(s=>s.status==='active'&&s.current_period_end).map(s=>Date.parse(s.current_period_end!)))).toISOString(),hasAccess:hasAccess(member.trial_ends_at,subs),subscribed:subs.some(s=>s.status==='active'&&s.current_period_end&&Date.parse(s.current_period_end)>Date.now())}});
}
export const GET=route(account);
export const PUT=route(async request=>{
 origin(request);const {user}=await identity(request);const body=await input(request,4000);
 if(typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>80||typeof body.marketingOptIn!=='boolean'||(body.marketingOptIn&&body.consentVersion!==CONSENT_VERSION))throw new HttpError(400,'Enter your name and choose your email preference.');
 await saveProfile(user.id,user.email,body.name.trim(),body.marketingOptIn);return account(request);
});
