import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const sw=readFileSync('public/sw.js','utf8');
assert.ok(!sw.includes('__CACHE_NAME__')&&!sw.includes('__PRECACHE_URLS__'));
const match=sw.match(/const PRECACHE_URLS = (.*);/);assert.ok(match);
const urls=JSON.parse(match[1]);assert.ok(urls.includes('/'));assert.ok(urls.some(u=>u.startsWith('/_next/static/')));
for(const url of urls){assert.ok(!url.startsWith('/api/')&&!url.startsWith('/auth/')&&!url.startsWith('/login'));if(url!=='/')assert.ok(existsSync(url.startsWith('/_next/static/')?'.next/static/'+url.slice('/_next/static/'.length):'public'+url),url);}
assert.match(sw,/request.method !== 'GET'/);assert.match(sw,/PRECACHE_URLS.includes\(url.pathname\)/);
console.log(`PASS Next.js offline worker: ${urls.length} public shell/assets exist; API/auth/login excluded`);
