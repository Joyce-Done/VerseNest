import 'server-only';
import {serverClient} from '../supabase/server';
import {sameOrigin} from './policy';
export class HttpError extends Error{constructor(public status:number,message:string){super(message);}}
export const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
export function origin(request:Request){if(!process.env.APP_URL)throw new HttpError(503,'Application URL is not configured.');if(!sameOrigin(request,process.env.APP_URL))throw new HttpError(403,'Invalid request origin.');}
export async function identity(request:Request){
 const db=await serverClient();const {data:{user},error}=await db.auth.getUser();
 if(error||!user||!user.email||!user.email_confirmed_at)throw new HttpError(401,'Sign in with a verified email to open VerseNest.');
 const expected=request.headers.get('X-VerseNest-Account');
 if(expected&&expected!==user.id)throw new HttpError(403,'The signed-in account changed. Reload VerseNest.');
 return {db,user,isOwner:(process.env.VERSENEST_ADMIN_USER_IDS??'').split(',').map(v=>v.trim()).includes(user.id)};
}
export async function input(request:Request,max:number){
 if(!request.headers.get('content-type')?.includes('application/json'))throw new HttpError(415,'Send JSON.');
 const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'Missing request body.');
 const chunks:Uint8Array[]=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new HttpError(413,'Request is too large.');}chunks.push(value);}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new HttpError(400,'Invalid JSON.');}
}
export function check(error:unknown){if(error)throw new Error('Storage request failed.');}
export function route(fn:(r:Request)=>Promise<Response>){return async(r:Request)=>{try{return await fn(r);}catch(e){return json({error:e instanceof HttpError?e.message:'VerseNest is temporarily unavailable. Please try again.'},e instanceof HttpError?e.status:503);}};}
