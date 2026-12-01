import {identity,json,route,origin,input,check,HttpError} from '../../../lib/platform/http';
import {CONSENT_VERSION} from '../../../src/accountTypes';
import {hasAccess} from '../../../lib/platform/policy';
export const dynamic='force-dynamic';
async function account(request:Request){
 const {db,user,isOwner}=await identity(request);
 const [{data:p,error:e1},{data:trial,error:e2},{data:subs,error:e3},{data:link,error:e4}]=await Promise.all([
 db.from('parent_profiles').select('*').eq('user_id',user.id).maybeSingle(),
 db.from('memberships').select('trial_ends_at').eq('user_id',user.id).single(),
 db.from('subscriptions').select('status,current_period_end').eq('user_id',user.id),
 db.from('legacy_account_links').select('legacy_owner_id').eq('user_id',user.id).maybeSingle()]);
 for(const error of [e1,e2,e3,e4])check(error);
 const profile=p?{name:p.name,email:user.email!,marketingOptIn:p.email===user.email&&p.marketing_opt_in,consentAt:p.email===user.email?p.consent_at:null,createdAt:p.created_at,updatedAt:p.updated_at}:null;
 return json({userId:user.id,email:user.email,isOwner,profile,legacyOwnerId:link?.legacy_owner_id??null,billing:{trialEndsAt:trial!.trial_ends_at,accessUntil:new Date(Math.max(Date.parse(trial!.trial_ends_at),...(subs??[]).filter(s=>s.status==='active'&&s.current_period_end).map(s=>Date.parse(s.current_period_end!)))).toISOString(),hasAccess:hasAccess(trial!.trial_ends_at,subs??[]),subscribed:(subs??[]).some(s=>s.status==='active'&&s.current_period_end&&Date.parse(s.current_period_end)>Date.now())}});
}
export const GET=route(account);
export const PUT=route(async request=>{
 origin(request);const {db}=await identity(request);const body=await input(request,4000);
 if(typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>80||typeof body.marketingOptIn!=='boolean'||(body.marketingOptIn&&body.consentVersion!==CONSENT_VERSION))throw new HttpError(400,'Enter your name and choose your email preference.');
 const {error}=await db.rpc('save_profile',{p_name:body.name.trim(),p_opt:body.marketingOptIn});check(error);return account(request);
});
