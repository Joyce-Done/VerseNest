import type Stripe from 'stripe';
import {stripeClient} from '../../../../lib/platform/stripe';
import {customerOwner,syncSubscription,withSubscriptionLock} from '../../../../lib/firebase/store';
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
  await withSubscriptionLock(object.id,async()=>{
  // Fetch current state, rather than replaying stale event payloads.
  const sub=await stripe.subscriptions.retrieve(object.id);
  const customer=typeof sub.customer==='string'?sub.customer:sub.customer.id;
  const owner=await customerOwner(customer);if(!owner)return Response.json({received:true});
  if(sub.metadata.versenest_user_id!==owner)throw Error('Subscription ownership mismatch');
  const item=sub.items.data[0],allowed=[process.env.STRIPE_PRICE_MONTHLY,process.env.STRIPE_PRICE_YEARLY].filter(Boolean);
  const eligible=sub.items.data.length===1&&allowed.includes(item?.price.id);
  await syncSubscription(owner,sub.id,{status:eligible?sub.status:'unrecognized_price',current_period_end:item?.current_period_end?new Date(item.current_period_end*1000).toISOString():null,price_id:item?.price.id??null,event_created:event.created});
  });
  return Response.json({received:true});
 }catch{return Response.json({error:'Subscription sync failed. Retry this event.'},{status:500});}
}
