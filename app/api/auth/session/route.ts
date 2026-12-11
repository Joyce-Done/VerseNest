import {cookies} from 'next/headers';
import {firebaseAuth} from '../../../../lib/firebase/admin';
import {origin,input,json,route,HttpError} from '../../../../lib/platform/http';
export const runtime='nodejs';
export const POST=route(async request=>{
 origin(request);const {idToken}=await input(request,20000);if(typeof idToken!=='string')throw new HttpError(400,'Missing sign-in token.');
 const auth=firebaseAuth();let decoded;try{decoded=await auth.verifyIdToken(idToken,true);}catch{throw new HttpError(401,'Please sign in again.');}
 if(!decoded.email_verified)throw new HttpError(401,'Verify your email before continuing.');
 const jar=await cookies();let renewing=false;
 const previous=jar.get('__session')?.value;if(previous)try{const old=await auth.verifySessionCookie(previous,true);renewing=old.uid===decoded.uid;}catch{}
 if(!renewing&&Date.now()/1000-decoded.auth_time>300)throw new HttpError(401,'For your security, sign in again.');
 const expiresIn=14*86400000;const session=await auth.createSessionCookie(idToken,{expiresIn});
 jar.set('__session',session,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:expiresIn/1000});
 return json({ok:true});
});
