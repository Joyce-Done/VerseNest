// Offline SQLite export or apply to Supabase. Never modifies the source database.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
import {validateFamily} from '../src/familyData';
const args=process.argv.slice(2),source=args[0],mappingPath=args[1],apply=args.includes('--apply');
if(!source||!mappingPath)throw Error('Usage: node --import tsx scripts/migrate-family.ts private-migration/source.sqlite private-migration/mapping.json [--apply]');
const sql=new DatabaseSync(source,{readOnly:true});
const rows=(table:string)=>sql.prepare(`SELECT * FROM ${table}`).all() as Record<string,any>[];
const docs=rows('family_documents'),history=rows('family_history'),profiles=rows('parent_profiles'),consent=rows('parent_consent_events');
const owners=[...new Set([...docs.map(r=>r.owner_id),...history.map(r=>r.owner_id),...profiles.map(r=>r.user_id),...consent.map(r=>r.user_id)])];
const mapping=JSON.parse(readFileSync(mappingPath,'utf8')) as {legacyOwnerId:string;supabaseUserId:string;verifiedEmail:string}[];
if(!Array.isArray(mapping)||new Set(mapping.map(m=>m.legacyOwnerId)).size!==mapping.length||new Set(mapping.map(m=>m.supabaseUserId)).size!==mapping.length)throw Error('Mapping must be one-to-one.');
if(owners.some(id=>!mapping.some(m=>m.legacyOwnerId===id))||mapping.some(m=>!owners.includes(m.legacyOwnerId)))throw Error('Mapping must cover every source owner exactly once.');
mkdirSync('private-migration',{recursive:true,mode:0o700});
const bundles=owners.map(id=>{
 const document=docs.find(r=>r.owner_id===id)??null;
 if(document){validateFamily(JSON.parse(document.content));if(!Number.isSafeInteger(document.revision)||document.revision<0)throw Error('Invalid revision');}
 const revisions=history.filter(r=>r.owner_id===id);for(const r of revisions)validateFamily(JSON.parse(r.content));
 return {legacy_owner_id:id,document,history:revisions,profile:profiles.find(r=>r.user_id===id)??null,consent:consent.filter(r=>r.user_id===id)};
});
writeFileSync('private-migration/source-bundles.json',JSON.stringify(bundles,null,2),{mode:0o600});
console.log(`Validated ${owners.length} accounts, ${docs.length} family documents, ${history.length} historical revisions. Full source archive written privately. Source unchanged.`);
if(apply){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw Error('Set Supabase URL and service role key in the process environment.');
 const db=createClient(url,key,{auth:{persistSession:false}});
 // Validate all identities before writing any family.
 for(const m of mapping){const {data,error}=await db.auth.admin.getUserById(m.supabaseUserId);if(error||!data.user?.email_confirmed_at||data.user.email?.toLowerCase()!==m.verifiedEmail.toLowerCase())throw Error('Target identity does not match verified mapping.');}
 for(const bundle of bundles){
  const m=mapping.find(m=>m.legacyOwnerId===bundle.legacy_owner_id)!;
  const {error}=await db.rpc('import_legacy_family',{p_user:m.supabaseUserId,p_legacy:bundle.legacy_owner_id,p_bundle:bundle});if(error)throw Error('Import stopped: '+error.message);
  const {data:doc,error:readError}=await db.from('family_documents').select('content,revision').eq('owner_id',m.supabaseUserId).maybeSingle();
  const canonical=(v:any):string=>JSON.stringify(v,(_k,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value);
  if(readError||(bundle.document&&(canonical(doc?.content)!==canonical(JSON.parse(bundle.document.content))||doc?.revision!==bundle.document.revision)))throw Error('Read-back verification failed. Do not cut over.');
 }
 console.log('Import and family read-back verification passed. Keep source and archive for rollback.');
}else console.log('Dry run only. No remote writes. Review mappings, then rerun with --apply only during the approved migration.');
sql.close();
