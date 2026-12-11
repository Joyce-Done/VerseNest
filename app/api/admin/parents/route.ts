import {identity,json,route,HttpError} from '../../../../lib/platform/http';
import {listParents} from '../../../../lib/firebase/store';
export const dynamic='force-dynamic';
export const GET=route(async request=>{
 const {isOwner}=await identity(request);if(!isOwner)throw new HttpError(403,'Only the VerseNest owner can view parent signups.');
 const url=new URL(request.url),cursor=url.searchParams.get('cursor');if(cursor&&!/^[a-zA-Z0-9_-]{1,128}$/.test(cursor))throw new HttpError(400,'Invalid page.');
 const data=await listParents(cursor,url.searchParams.get('subscribers')==='1'),rows=data.slice(0,50);
 return json({parents:rows.map(p=>({userId:p.user_id,name:p.name,email:p.email,marketingOptIn:p.marketing_opt_in,consentAt:p.consent_at,createdAt:p.created_at,updatedAt:p.updated_at})),nextCursor:data.length>50?rows.at(-1)!.user_id:null});
});
