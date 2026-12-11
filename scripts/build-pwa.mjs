import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);
const assets=walk('.next/static');
const hash=createHash('sha256');for(const file of assets.sort())hash.update(readFileSync(file));
const urls=assets.filter(f=>/\.(js|css|woff2?)$/.test(f)).map(f=>'/_next/static/'+relative('.next/static',f));
// Cache only public, non-personalized shell/assets. Never cache API/auth/login responses.
urls.push('/','/brand/versenest-logo.png','/icons/icon-192-v2.png','/icons/icon-512-v2.png','/manifest.webmanifest');
const template=readFileSync('scripts/sw-template.js','utf8');hash.update(template);
writeFileSync('public/sw.js',template.replace('__CACHE_NAME__',JSON.stringify('versenest-shell-'+hash.digest('hex').slice(0,16))).replace('__PRECACHE_URLS__',JSON.stringify(urls)));
