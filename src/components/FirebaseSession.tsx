'use client';
import {useEffect} from 'react';
import {browserAuth,createSession} from '../../lib/firebase/browser';
// A valid existing cookie can be renewed without requesting another password.
export function FirebaseSession(){useEffect(()=>{
 const renew=async()=>{try{const auth=browserAuth();await auth.authStateReady();if(auth.currentUser?.emailVerified)await createSession(await auth.currentUser.getIdToken(true));}catch{/* Account API decides when a new login is required. */}};
 void renew();const timer=setInterval(()=>void renew(),12*60*60*1000);window.addEventListener('online',renew);
 return()=>{clearInterval(timer);window.removeEventListener('online',renew);};
 },[]);return null;}
