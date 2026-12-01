import {json,route} from '../../../../lib/platform/http';
import {stripeClient} from '../../../../lib/platform/stripe';
export const dynamic='force-dynamic';
export const GET=route(async()=>{
 const stripe=stripeClient();const plans=[];
 for(const [plan,id] of [['monthly',process.env.STRIPE_PRICE_MONTHLY],['yearly',process.env.STRIPE_PRICE_YEARLY]]){
  if(!id)continue;const price=await stripe.prices.retrieve(id);
  if(!price.active||!price.recurring||price.type!=='recurring'||price.unit_amount===null||price.recurring.usage_type!=='licensed')continue;
  plans.push({plan,label:new Intl.NumberFormat('en-US',{style:'currency',currency:price.currency}).format(price.unit_amount/100)+' / '+(price.recurring.interval_count>1?price.recurring.interval_count+' ':'')+price.recurring.interval});
 }
 return json({plans});
});
