import 'server-only';
import Stripe from 'stripe';
export function stripeClient(){
 if(!process.env.STRIPE_SECRET_KEY)throw new Error('Subscriptions are not configured.');
 return new Stripe(process.env.STRIPE_SECRET_KEY,{maxNetworkRetries:2});
}
export function appUrl(){
 const value=process.env.APP_URL;if(!value)throw new Error('Application URL is not configured.');
 const url=new URL(value);if(url.protocol!=='https:'&&url.hostname!=='localhost')throw new Error('APP_URL must use HTTPS.');return url.origin;
}
