import {identity,origin,json,route,HttpError} from '../../../../lib/platform/http';
import {getCustomer} from '../../../../lib/firebase/store';
import {stripeClient,appUrl} from '../../../../lib/platform/stripe';
export const POST=route(async request=>{
 origin(request);const {user}=await identity(request);
 const customerId=await getCustomer(user.id);if(!customerId)throw new HttpError(404,'Choose a subscription first.');
 const session=await stripeClient().billingPortal.sessions.create({customer:customerId,return_url:appUrl()+'/'});return json({url:session.url});
});
