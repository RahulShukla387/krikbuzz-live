import {localMongo} from '../server/src/database.js'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:net'
import {once} from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'kb-release-'))
const copy=()=>{for(let f of ['Start.cmd','package.json','package-lock.json','server','client','.env.example'])fs.cpSync(f,path.join(root,f),{recursive:true,filter:s=>!s.endsWith('dist')})}
copy()
const env={...process.env,AI_API_KEY:'',AI_PROVIDER:'',REDIS_URL:'',ADMIN_EMAIL:'',ADMIN_PASSWORD:'',SIMULATOR:'true',SIM_INTERVAL_MS:'4500',MONGODB_URI:'',JWT_SECRET:'',NODE_ENV:'production',PORT:'0'}
function run(command,args,opts={},pattern){
return new Promise(resolve=>{
const child=spawn(command,args,{cwd:root,env:{...env,...opts},windowsHide:true,stdio:['ignore','pipe','pipe']})
let out=''
child.stdout.on('data',b=>out+=b)
child.stderr.on('data',b=>out+=b)
child.on('exit',code=>resolve([code,pattern?pattern.test(out):true]))
})}
console.log('clean install',await run('cmd.exe',['/c','npm ci --no-audit --no-fund'],{NODE_ENV:'development'}))
if(!fs.existsSync(path.join(root,'node_modules/vite')))process.exit(1)
const main=['server/src/main.js']
console.log('missing production config',await run('node',main,{},/Production requires/))
const mongo=await localMongo(true)
try{
env.MONGODB_URI=mongo.uri
env.JWT_SECRET=randomUUID()
const net=createServer();net.listen(0,'0.0.0.0');await once(net,'listening')
console.log('occupied',await run('node',main,{PORT:String(net.address().port)},/EADDRINUSE/));net.close()
console.log('follower',await run('node',main,{SIMULATOR:'false'},/follower needs/))
fs.copyFileSync('package-lock.json',path.join(root,'node_modules/.kb-lock'))
fs.writeFileSync(path.join(root,'probe.cjs'),`if(process.argv[1]?.endsWith('main.js')){
const original=console.log;console.log=(...args)=>{
original(...args);let url=String(args[0]).match(/http:\\/\\/127[.0-9:]+/)?.[0]
if(url)setTimeout(async()=>{try{let r=await fetch(url+'/api/matches');let x=await r.json();original('seqProbe',x.matches[0].seq)}finally{process.emit('SIGTERM')}},5400)
}}`)
env.NODE_OPTIONS='--require=./probe.cjs'
console.log('Start.cmd',await run('cmd.exe',['/c','Start.cmd'],{},/seqProbe [1-9]/))
fs.mkdirSync(path.join(root,'.local'),{recursive:true})
fs.writeFileSync(path.join(root,'.local/marker'),'keep')
let before=fs.readFileSync(path.join(root,'.env'))
copy()
console.log('overlay',before.equals(fs.readFileSync(path.join(root,'.env'))),fs.existsSync(path.join(root,'.local/marker')))
console.log('restart',await run('node',main,{},/seqProbe [2-9]/))
}finally{await mongo.stop()}
