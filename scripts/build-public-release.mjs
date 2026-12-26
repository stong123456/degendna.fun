import { readFile,writeFile,mkdir,readdir,rm,cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve,join,relative } from 'node:path';
import { assessments } from '../public/mental-lab/src/assessments.js';
import { insightVersion } from '../public/mental-lab/src/result-insights.js';
import { stateRuleVersion } from '../public/mental-lab/src/current-state.js';
const root=fileURLToPath(new URL('..',import.meta.url)), mode=process.argv.includes('--deweb')?'deweb':'web';
const namespace=process.argv.includes('--namespace')?process.argv[process.argv.indexOf('--namespace')+1]:'';
if(namespace&&(mode!=='deweb'||!/^v[0-9]{8}-[a-z0-9-]{1,32}$/.test(namespace)))throw Error('Use a safe DeWEB version namespace');
const releaseDirectory=namespace?`release/${namespace}`:'release';
const hash=b=>createHash('sha256').update(b).digest('hex');
const publicRoot=join(root,'public');
const target=mode==='deweb'?join(root,'dist/deweb'):publicRoot;
if(mode==='deweb'){await rm(target,{recursive:true,force:true});await mkdir(target,{recursive:true});await cp(join(publicRoot,'index.html'),join(target,'index.html'));await cp(join(publicRoot,'favicon.ico'),join(target,'favicon.ico')); await cp(join(publicRoot,'mental-lab'),join(target,'mental-lab'),{recursive:true});const p=join(target,'mental-lab/src/build-mode.js');await writeFile(p,(await readFile(p,'utf8')).replace("mode: 'web'","mode: 'deweb'"));}
if(mode==='deweb'){
 // The library uses its CSS background offline. Only the web build requests theme images.

 for(const name of ['garden.png','prism.png','night.png'])await rm(join(target,'mental-lab/assets',name),{force:true});
}
if(namespace){
 // Publish immutable resources first; the publisher switches only the small root entry last.
 const original=join(target,'mental-lab'),versioned=join(target,`mental-lab-${namespace}`);
 await cp(original,versioned,{recursive:true});await rm(original,{recursive:true});await mkdir(original);await cp(versioned,join(original,namespace),{recursive:true});await rm(versioned,{recursive:true});
 const index=join(target,'index.html');await writeFile(index,(await readFile(index,'utf8')).replaceAll('/mental-lab/',`/mental-lab/${namespace}/`));
 const version=join(original,namespace,'src/version.js');await writeFile(version,(await readFile(version,'utf8')).replaceAll('/release/manifest.json',`/${releaseDirectory}/manifest.json`).replaceAll('/release/deployment.json',`/${releaseDirectory}/deployment.json`));
}
async function walk(dir){let rows=[];for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);if(e.isDirectory())rows.push(...await walk(p));else if(e.isFile())rows.push(p);}return rows;}
const paths=[join(target,'index.html'),join(target,'favicon.ico'),...await walk(join(target,'mental-lab'))];
const files=[];for(const p of paths){const b=await readFile(p);if(!/\.(?:html|js|css|png|ico)$/.test(p)&&!p.replaceAll('\\','/').endsWith('/vendor/lucide-LICENSE'))throw Error('Unexpected public release file: '+p);if(b.length>8400000)throw Error('File exceeds TapeKit limit: '+p);files.push({path:'/'+relative(target,p).replaceAll('\\','/'),bytes:b.length,sha256:hash(b)});}
const sourceRevision='public-files:'+hash(JSON.stringify(files));
const {version: productVersion}=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
const data={format:'degendna-public-release-v1',mode,productVersion,...(namespace?{releaseDirectory}:{}),sourceRevision,interpretationVersion:insightVersion,typeVersion:'types-20261016-v2',stateVersion:stateRuleVersion,modules:assessments.filter(a=>!a.safetyOnly).map(a=>({id:a.id,title:a.title,version:a.version,scope:a.scope})),files};
const releaseId=hash(JSON.stringify(data));await mkdir(join(target,releaseDirectory),{recursive:true});await writeFile(join(target,releaseDirectory,'manifest.json'),JSON.stringify({...data,releaseId},null,2)+'\n');
await writeFile(join(target,releaseDirectory,'deployment.json'),JSON.stringify({format:'degendna-tapeout-deployment-v1',status:'not-published',chainId:196,sourceReleaseId:releaseId,deployments:[]},null,2)+'\n');
console.log(JSON.stringify({mode,releaseId,files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0),target}));
