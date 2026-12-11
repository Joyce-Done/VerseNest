import 'server-only';
import {cert,getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
function app(){
 const existing=getApps().find(a=>a.name==='versenest');if(existing)return existing;
 const projectId=process.env.FIREBASE_PROJECT_ID;
 const clientEmail=process.env.FIREBASE_CLIENT_EMAIL;
 const privateKey=process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g,'\n');
 if(!projectId||!clientEmail||!privateKey)throw Error('Firebase server configuration is missing.');
 if(process.env.NODE_ENV==='production'&&(process.env.FIREBASE_AUTH_EMULATOR_HOST||process.env.FIRESTORE_EMULATOR_HOST))throw Error('Emulators cannot be used in production.');
 return initializeApp({projectId,credential:cert({projectId,clientEmail,privateKey})},'versenest');
}
export const firebaseAuth=()=>getAuth(app());
export const firestore=()=>getFirestore(app());
