import type Stripe from 'stripe';
import {stripeClient} from '../../../../lib/platform/stripe';
import {adminClient} from '../../../../lib/supabase/admin';
export const runtime='nodejs';
export async function POST(request:Request){
 let stripe:Stripe,event:Stripe.Event;
 try{
  stripe=stripeClient();const secret=process.env.STRIPE_WEBHOOK_SECRET,signature=request.headers.get('stripe-signature');
  if(!secret)return Response.json({error:'Webhook is not configured.'},{status:503});
  if(!signature)return Response.json({error:'Missing signature.'},{status:400});
  event=stripe.webhooks.constructEvent(await request.text(),signature,secret);
 }catch{return Response.json({error:'Invalid webhook.'},{status:400});}
 if(!['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'].includes(event.type))return Response.json({received:true});
 try{
  const object=event.data.object as Stripe.Subscription;
  // Fetch current state, rather than replaying stale event payloads.
  const sub=await stripe.subscriptions.retrieve(object.id);
  const customer=typeof sub.customer==='string'?sub.customer:sub.customer.id;
  const db=adminClient();const {data:owner,error}=await db.from('billing_customers').select('user_id').eq('customer_id',customer).maybeSingle();
  if(error)throw error;
  // Unrelated subscriptions on the same Stripe account are ignored.
  if(!owner)return Response.json({received:true});
  if(sub.metadata.versenest_user_id!==owner.user_id)throw Error('Subscription ownership mismatch');
  const item=sub.items.data[0];
  const {error:saveError}=await db.rpc('sync_subscription',{p_id:sub.id,p_user:owner.user_id,p_status:sub.status,p_end:item?.current_period_end?new Date(item.current_period_end*1000).toISOString():null,p_price:item?.price.id??null,p_event:event.created});
  if(saveError)throw saveError;
  return Response.json({received:true});
 }catch{return Response.json({error:'Subscription sync failed. Retry this event.'},{status:500});}
}
