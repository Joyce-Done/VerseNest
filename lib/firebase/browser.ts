import {getApps,initializeApp} from 'firebase/app';
import {getAuth} from 'firebase/auth';
export function browserAuth(){
 const apiKey=process.env.NEXT_PUBLIC_FIREBASE_API_KEY,projectId=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,authDomain=process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
 if(!apiKey||!projectId||!authDomain)throw Error('VerseNest sign-in is not configured yet.');
 const app=getApps().find(a=>a.name==='versenest-browser')??initializeApp({apiKey,projectId,authDomain,appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID},'versenest-browser');
 return getAuth(app);
}
export async function createSession(idToken:string){
 const response=await fetch('/api/auth/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken})});
 if(!response.ok){const data=await response.json();throw Error(data.error||'Sign-in could not be completed.');}
}
