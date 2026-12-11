'use client';
import { useEffect,useState } from 'react';
import App from '../src/App';
import {FirebaseSession} from '../src/components/FirebaseSession';
import {ParentAccountGate} from '../src/components/ParentAccount';
export default function Home(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<><FirebaseSession/><ParentAccountGate><App/></ParentAccountGate></>:<main className="app-loading"><img src="/brand/versenest-logo.png" alt="VerseNest" width="110" height="110"/><p>Opening your family's verses…</p></main>;}
