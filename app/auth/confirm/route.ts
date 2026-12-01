import {NextResponse} from 'next/server';
import {serverClient} from '../../../lib/supabase/server';
import {appUrl} from '../../../lib/platform/stripe';
export async function GET(request:Request){
 const url=new URL(request.url),token_hash=url.searchParams.get('token_hash'),type=url.searchParams.get('type');
 if(token_hash&&type==='email'){
  const {error}=await (await serverClient()).auth.verifyOtp({token_hash,type:'email'});
  if(!error)return NextResponse.redirect(appUrl()+'/');
 }
 return NextResponse.redirect(appUrl()+'/login?error=confirmation');
}
