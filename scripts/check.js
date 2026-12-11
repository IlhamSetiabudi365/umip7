import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
for(const dir of ['src','scripts','public','test'])for(const file of readdirSync(dir).filter(f=>f.endsWith('.js'))){const r=spawnSync(process.execPath,['--check',`${dir}/${file}`],{stdio:'inherit'});if(r.status!==0)process.exit(r.status||1);}
console.log('All JavaScript syntax checks passed.');
