import {identity,json,route,HttpError,check} from '../../../../lib/platform/http';
import {adminClient} from '../../../../lib/supabase/admin';
export const dynamic='force-dynamic';
export const GET=route(async request=>{
 const {isOwner}=await identity(request);if(!isOwner)throw new HttpError(403,'Only the VerseNest owner can view parent signups.');
 const url=new URL(request.url),cursor=url.searchParams.get('cursor');
 if(cursor&&!/^[0-9a-f-]{36}$/i.test(cursor))throw new HttpError(400,'Invalid page.');
 let query=adminClient().from('parent_profiles').select('*').order('user_id').limit(51);
 if(cursor)query=query.gt('user_id',cursor);if(url.searchParams.get('subscribers')==='1')query=query.eq('marketing_opt_in',true);
 const {data,error}=await query;check(error);const rows=(data??[]).slice(0,50);
 return json({parents:rows.map(p=>({userId:p.user_id,name:p.name,email:p.email,marketingOptIn:p.marketing_opt_in,consentAt:p.consent_at,createdAt:p.created_at,updatedAt:p.updated_at})),nextCursor:(data?.length??0)>50?rows.at(-1)!.user_id:null});
});
