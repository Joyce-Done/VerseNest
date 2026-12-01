import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {emptyFamily} from '../src/familyData';
test('migration CLI dry run preserves source bytes, requires complete mappings and archives full records',()=>{
 mkdirSync('private-migration',{recursive:true});const path='private-migration/test-source.sqlite';
 const sql=new DatabaseSync(path);
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+file,'utf8'));
 const raw=JSON.stringify(emptyFamily());sql.prepare('INSERT OR IGNORE INTO family_documents VALUES(?,?,?,?)').run('old-user',raw,22,'2026-11-04T23:02:16.289Z');sql.close();
 const digest=()=>createHash('sha256').update(readFileSync(path)).digest('hex'),before=digest();
 const mapping='private-migration/test-map.json';writeFileSync(mapping,JSON.stringify([{legacyOwnerId:'old-user',supabaseUserId:'11111111-1111-4111-8111-111111111111',verifiedEmail:'a@example.com'}]));
 const run=()=>spawnSync(process.execPath,['--import','tsx','scripts/migrate-family.ts',path,mapping],{encoding:'utf8'});
 const result=run();assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/Dry run only/);assert.equal(digest(),before);
 const bundle=JSON.parse(readFileSync('private-migration/source-bundles.json','utf8'));assert.equal(bundle[0].document.content,raw);assert.equal(bundle[0].document.revision,22);
 writeFileSync(mapping,'[]');assert.notEqual(run().status,0);assert.equal(digest(),before);
});
