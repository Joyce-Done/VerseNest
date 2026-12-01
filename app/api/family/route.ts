import {identity,json,route,origin,input,check,HttpError} from '../../../lib/platform/http';
import {validateFamily} from '../../../src/familyData';
export const dynamic='force-dynamic';
export const GET=route(async request=>{
 const {db,user}=await identity(request);const {data,error}=await db.from('family_documents').select('content,revision,updated_at').eq('owner_id',user.id).maybeSingle();check(error);
 return json({data:data?.content??null,revision:data?.revision??0,updatedAt:data?.updated_at??null});
});
export const PUT=route(async request=>{
 origin(request);const {db}=await identity(request);const body=await input(request,4_000_000);
 let family;try{family=validateFamily(body.data);if(!Number.isSafeInteger(body.revision)||body.revision<0)throw Error();}catch{throw new HttpError(400,'The family records could not be validated.');}
 const {data,error}=await db.rpc('save_family',{p_content:family,p_revision:body.revision});
 if(error?.message.includes('subscription_required'))throw new HttpError(402,'Your trial has ended. Subscribe to save changes. Your records are preserved.');
 if(error?.message.includes('revision_conflict'))throw new HttpError(409,'Another device saved newer changes. Both copies are preserved.');
 check(error);return json({revision:data.revision,updatedAt:data.updated_at});
});
