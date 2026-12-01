'use client';
import {useEffect,useState} from 'react';
import {browserClient} from '../../lib/supabase/browser';
export default function Login(){
 const [email,setEmail]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 useEffect(()=>{if(new URLSearchParams(window.location.search).has('error'))setError('That sign-in link could not be verified. Request a new link below.');},[]);
 async function signIn(google=false){setBusy(true);setError('');setMessage('');try{
  const db=browserClient();const redirectTo=window.location.origin+'/auth/callback';
  const result=google?await db.auth.signInWithOAuth({provider:'google',options:{redirectTo}}):await db.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:redirectTo,shouldCreateUser:true}});
  if(result.error)throw result.error;
  if(!google)setMessage('Check your email for your secure sign-in link. Open it on this device.');
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <main className="parent-account-page"><section className="parent-card"><img src="/brand/versenest-logo.png" alt="VerseNest" width="110" height="110"/><span className="welcome-eyebrow">Seven days free · No card required</span><h1>Scripture memories for your family</h1><p>Sign in to start your trial or return to your family’s verses.</p><form className="family-form" onSubmit={e=>{e.preventDefault();void signIn();}}><label>Your email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><button className="family-primary" disabled={busy}>Email me a sign-in link</button></form><button className="family-outline" disabled={busy} onClick={()=>void signIn(true)}>Continue with Google</button>{message&&<p role="status">{message}</p>}{error&&<p role="alert" className="family-error">{error}</p>}<p className="family-help">Your seven-day trial starts when your account is created. Payment details are requested only if you choose a paid subscription. Keep using the same email to return to your family records.</p></section></main>;
}
