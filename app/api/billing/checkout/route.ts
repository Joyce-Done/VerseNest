import {identity,origin,input,json,route,HttpError,check} from '../../../../lib/platform/http';
import {adminClient} from '../../../../lib/supabase/admin';
import {stripeClient,appUrl} from '../../../../lib/platform/stripe';
import {priceFor} from '../../../../lib/platform/policy';
export const POST=route(async request=>{
 origin(request);const {user}=await identity(request);const body=await input(request,1000);
 let price;try{price=priceFor(body.plan);}catch(e){throw new HttpError(400,(e as Error).message);}
 const stripe=stripeClient(),db=adminClient(),url=appUrl();
 const configured=await stripe.prices.retrieve(price);
 if(!configured.active||!configured.recurring||configured.recurring.usage_type!=='licensed')throw new HttpError(400,'This recurring price is unavailable.');
 let {data:customer,error}=await db.from('billing_customers').select('customer_id').eq('user_id',user.id).maybeSingle();check(error);
 if(!customer){
  const created=await stripe.customers.create({email:user.email,metadata:{versenest_user_id:user.id}},{idempotencyKey:'versenest-customer-'+user.id});
  const result=await db.from('billing_customers').upsert({user_id:user.id,customer_id:created.id},{onConflict:'user_id',ignoreDuplicates:true});check(result.error);
  const saved=await db.from('billing_customers').select('customer_id').eq('user_id',user.id).single();check(saved.error);customer=saved.data;
 }
 if(!customer)throw Error('Customer missing');
 const existing=await stripe.subscriptions.list({customer:customer.customer_id,status:'all',limit:100});
 if(existing.data.some(s=>!['canceled','incomplete_expired'].includes(s.status)))throw new HttpError(409,'A subscription already exists. Use Manage subscription.');
 const latest=await stripe.checkout.sessions.list({customer:customer.customer_id,limit:1});
 const previous=latest.data[0];
 if(previous?.status==='open'&&previous.url)return json({url:previous.url});
 const session=await stripe.checkout.sessions.create({mode:'subscription',customer:customer.customer_id,line_items:[{price,quantity:1}],client_reference_id:user.id,subscription_data:{metadata:{versenest_user_id:user.id}},success_url:url+'/?billing=success',cancel_url:url+'/?billing=canceled'},
 // Same key for both plan choices prevents two simultaneous purchases. A conflicting choice safely fails.
 {idempotencyKey:`versenest-checkout-${user.id}-${previous?.id??'first'}`}
);
 return json({url:session.url});
});
