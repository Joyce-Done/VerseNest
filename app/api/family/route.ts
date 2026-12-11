import {identity,json,route,origin,input,HttpError} from '../../../lib/platform/http';
import {validateFamily} from '../../../src/familyData';
import {readFamily,saveFamily} from '../../../lib/firebase/store';
export const dynamic='force-dynamic';
export const GET=route(async request=>{const {user}=await identity(request);return json(await readFamily(user.id));});
export const PUT=route(async request=>{
 origin(request);const {user}=await identity(request);const body=await input(request,4_000_000);
 let family;try{family=validateFamily(body.data);if(!Number.isSafeInteger(body.revision)||body.revision<0)throw Error();}catch{throw new HttpError(400,'The family records could not be validated.');}
 return json(await saveFamily(user.id,family,body.revision));
});
