import {identity,origin,json,route,check,HttpError} from '../../../../lib/platform/http';
import {adminClient} from '../../../../lib/supabase/admin';
import {stripeClient,appUrl} from '../../../../lib/platform/stripe';
export const POST=route(async request=>{
 origin(request);const {user}=await identity(request);
 const {data,error}=await adminClient().from('billing_customers').select('customer_id').eq('user_id',user.id).maybeSingle();check(error);
 if(!data)throw new HttpError(404,'Choose a subscription first.');
 const session=await stripeClient().billingPortal.sessions.create({customer:data.customer_id,return_url:appUrl()+'/'});return json({url:session.url});
});
