import {localMongo,openDatabase} from '../server/src/database.js'
import {start} from '../server/src/app.js'
import WS from 'ws'
import {randomUUID} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import fs from 'node:fs'
const errors={}
const mongo=await localMongo(true),secret=randomUUID(),admin={email:'admin@audit.example',password:randomUUID()}
let store,app,browser
const path='/api/matches/demo/'
async function call(url,body,token,method){
 const res=await fetch(app.url+(url.startsWith('/')?url:path+url),{method:method||(body===undefined?'GET':'POST'),headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
 return [res.status,await res.json()]
}
const http=(u,b,t,n,label=u)=>test('HTTP',label,n,async()=>(await call(u,b,t))[0])
const wsurl=()=>app.url.replace('http','ws')+'/ws?matchId=demo&since='
async function until(fn,ms=10000){for(let t=Date.now();Date.now()-t<ms;){if(fn())return true;await wait(20)}return false}
function socket(seq,opts){
 let ws=new WS(wsurl()+seq,opts),balls=[],messages=[],ready=false,closed=false
 ws.on('error',e=>errors[e.code]=(errors[e.code]||0)+1).on('close',()=>closed=true).on('message',b=>{let e=JSON.parse(b);if(e.type==='ball')balls.push([e.seq,Date.now()-e.at]);else if(e.type==='state')ready=true;else messages.push(e.type)})
 return {ws,balls,messages,get ready(){return ready},get closed(){return closed}}
}
try{
store=await openDatabase(mongo.uri);app=await start({store,secret})
const metrics=[]
async function test(cat,name,want,fn){console.log(name,await fn(),errors)}
fs.mkdirSync('audit/results',{recursive:true})
for(let n of [50,100,200,500])await test('load',n+' sockets',true,async()=>{
 let base=(await store.current()).seq
 let clients=[];for(let j=0;j<n;j+=20){clients.push(...Array.from({length:Math.min(20,n-j)},()=>socket(base)));await wait(250)}
 await until(()=>clients.every(s=>s.ready||s.closed),20000)
 let failed=clients.filter(s=>!s.ready).length
 let t=performance.now(),cpu=process.cpuUsage()
 for(let j=0;j<10;j++){await app.tick(j%4);await wait(150)}
 await until(()=>clients.every(s=>s.balls.length>=10),2500)
 let used=process.cpuUsage(cpu),elapsed=performance.now()-t
 let l=clients.flatMap(s=>s.balls.map(b=>b[1])).sort((a,b)=>a-b)
 let dup=0,missing=0,order=0
 for(let s of clients){let seq=s.balls.map(b=>b[0]);dup+=seq.length-new Set(seq).size;missing+=Array.from({length:10},(_,j)=>base+j+1).filter(x=>!seq.includes(x)).length;order+=seq.filter((x,j)=>x<seq[j-1]).length;s.ws.terminate()}
 let q=p=>l[Math.ceil(p*l.length)-1]
 metrics.push({n,failed,expected:n*10,received:l.length,missing,dup,order,min:l[0],avg:l.reduce((a,b)=>a+b,0)/l.length,median:(l[l.length/2-1]+l[l.length/2])/2,p95:q(.95),p99:q(.99),max:l.at(-1),cpuPct:(used.user+used.system)/elapsed/10,rssMiB:process.memoryUsage().rss/1048576})
 await wait(350);global.gc?.();metrics.at(-1).heapAfterMiB=process.memoryUsage().heapUsed/1048576
 fs.writeFileSync('audit/results/ramp.json',JSON.stringify(metrics,null,2))
 return !failed&&!dup&&!missing&&!order&&l.at(-1)<1000})
}finally{await app?.close();await store?.close();await mongo.stop()}
