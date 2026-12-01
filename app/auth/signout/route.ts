import {serverClient} from '../../../lib/supabase/server';
import {route,origin,json,check} from '../../../lib/platform/http';
export const POST=route(async request=>{origin(request);const {error}=await (await serverClient()).auth.signOut();check(error);return json({ok:true});});
