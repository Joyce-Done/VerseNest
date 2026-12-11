export function hasAccess(trialEndsAt:string,subscriptions:{status:string;current_period_end:string|null}[],now=Date.now()){
 return Date.parse(trialEndsAt)>now||subscriptions.some(s=>s.status==='active'&&s.current_period_end!==null&&Date.parse(s.current_period_end)>now);
}
export function sameOrigin(request:Request,appUrl:string){
 try{return request.headers.get('origin')===new URL(appUrl).origin;}catch{return false;}
}
export function priceFor(plan:unknown,env:Record<string,string|undefined>=process.env){
 const id=plan==='monthly'?env.STRIPE_PRICE_MONTHLY:plan==='yearly'?env.STRIPE_PRICE_YEARLY:undefined;
 if(!id||!id.startsWith('price_'))throw new Error('That subscription option is not configured.');
 return id;
}
