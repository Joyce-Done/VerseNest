import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const family={version:1,children:[],verses:[],activeChildId:null,lastUpdated:'2026-01-01T00:00:00Z'};
async function setup(){
 const db=new PGlite();
 await db.exec(`create schema auth;create role anon;create role authenticated;create role service_role bypassrls;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth,public to anon,authenticated,service_role;grant execute on function auth.uid() to authenticated,service_role;`);
 for(const file of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+file,'utf8'));
 await db.query('insert into auth.users values($1,$2),($3,$4)',[a,'a@example.com',b,'b@example.com']);
 return db;
}
async function asUser(db:PGlite,id:string){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');}
test('real Postgres migrations: RLS, trial boundaries, atomic revisions, history and consent',async()=>{
 const db=await setup();try{
 const trial=await db.query<{days:number}>("select extract(epoch from trial_ends_at-trial_started_at)/86400 as days from memberships");assert.equal(Number(trial.rows[0].days),7);
 await asUser(db,a);await db.query('select save_family($1::jsonb,0)',[JSON.stringify(family)]);
 await assert.rejects(db.query('select save_family($1::jsonb,0)',[JSON.stringify(family)]),/revision_conflict/);
 await db.query('select save_family($1::jsonb,1)',[JSON.stringify({...family,marker:'kept'})]);
 assert.equal((await db.query('select * from family_history')).rows.length,1);
 await assert.rejects(db.query('update memberships set trial_ends_at=now()'),/permission denied/);
 await assert.rejects(db.query('delete from family_documents'),/permission denied/);
 await db.query('select save_profile($1,false)',['Parent A']);await db.query('select save_profile($1,false)',['Parent A']);
 assert.equal((await db.query('select * from parent_consent_events')).rows.length,1);
 await db.query('select save_profile($1,true)',['Parent A']);await db.query('select save_profile($1,false)',['Parent A']);
 assert.equal((await db.query('select * from parent_consent_events')).rows.length,3);
 await asUser(db,b);assert.equal((await db.query('select * from family_documents')).rows.length,0);assert.equal((await db.query('select * from parent_profiles')).rows.length,0);
 await assert.rejects(db.query('select import_legacy_family($1,$2,$3::jsonb)',[b,'old','{}']),/permission denied/);
 await db.exec('reset role');await db.query("update memberships set trial_ends_at=now()-interval '1 second' where user_id=$1",[a]);
 await asUser(db,a);await assert.rejects(db.query('select save_family($1::jsonb,2)',[JSON.stringify(family)]),/subscription_required/);
 assert.equal((await db.query('select * from family_documents')).rows.length,1,'Expired families can still read/export');
 await db.exec('reset role');
 await db.query("select sync_subscription('sub_one',$1,'active',now()+interval '30 days','price_one',20)",[a]);
 await db.query("select sync_subscription('sub_one',$1,'canceled',now(),'price_one',10)",[a]);
 assert.equal((await db.query<{status:string}>("select status from subscriptions where subscription_id='sub_one'")).rows[0].status,'active','Older webhook cannot revoke newer access');
 await asUser(db,a);await db.query('select save_family($1::jsonb,2)',[JSON.stringify(family)]);
 await db.exec('reset role');await db.query("select sync_subscription('sub_one',$1,'past_due',now()+interval '30 days','price_one',30)",[a]);
 await asUser(db,a);await assert.rejects(db.query('select save_family($1::jsonb,3)',[JSON.stringify(family)]),/subscription_required/);
 }finally{await db.close();}
});
test('legacy import preserves original bytes, revisions and history; reruns never overwrite',async()=>{
 const db=await setup();try{
 const raw=JSON.stringify({...family,customField:'unchanged'});
 const bundle={legacy_owner_id:'old-a',document:{owner_id:'old-a',content:raw,revision:22,updated_at:'2026-11-04T23:02:16.289Z'},history:[{owner_id:'old-a',content:raw,revision:21,saved_at:'2026-11-03T00:00:00Z'}],profile:{user_id:'old-a',name:'Original Parent',email:'original@example.com',marketing_opt_in:1,consent_at:'2026-10-19T12:00:00Z',consent_version:'versenest-updates-v1',created_at:'2026-10-19T12:00:00Z',updated_at:'2026-10-20T12:00:00Z'},consent:[{id:'legacy-consent-1',user_id:'old-a',email:'original@example.com',opted_in:1,consent_text:'Original consent wording',consent_version:'versenest-updates-v1',recorded_at:'2026-10-19T12:00:00Z'}]};
 await db.exec('set role service_role');
 const run=()=>db.query<{import_legacy_family:string}>('select import_legacy_family($1,$2,$3::jsonb)',[a,'old-a',JSON.stringify(bundle)]);
 assert.equal((await run()).rows[0].import_legacy_family,'imported');assert.equal((await run()).rows[0].import_legacy_family,'already_imported');
 const doc=(await db.query<{revision:number;content:unknown}>('select * from family_documents')).rows[0];assert.equal(doc.revision,22);assert.deepEqual(doc.content,JSON.parse(raw));
 assert.equal((await db.query<{source_bundle:any}>('select * from legacy_imports')).rows[0].source_bundle.document.content,raw);
 assert.equal((await db.query<{email:string;marketing_opt_in:boolean}>('select * from parent_profiles')).rows[0].email,'original@example.com');
 assert.equal((await db.query<{consent_text:string}>('select * from parent_consent_events')).rows[0].consent_text,'Original consent wording');
 await assert.rejects(db.query('select import_legacy_family($1,$2,$3::jsonb)',[b,'old-a',JSON.stringify(bundle)]),/legacy_import_mismatch/);
 const altered={...bundle,legacy_owner_id:'other'};await assert.rejects(db.query('select import_legacy_family($1,$2,$3::jsonb)',[a,'other',JSON.stringify(altered)]),/target_not_empty/);
 }finally{await db.close();}
});
