import {cookies} from 'next/headers';
import {route,origin,json} from '../../../lib/platform/http';
export const POST=route(async request=>{origin(request);(await cookies()).set('__session','',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:0});return json({ok:true});});
