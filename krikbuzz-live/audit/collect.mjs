import fs from 'node:fs'
import {advance,fresh,outcomes} from '../server/src/engine.js'
let file='audit/TEST_RESULTS.csv',rows=fs.readFileSync(file,'utf8').trim().split(/\r?\n/).filter(x=>!/^"[EB]/.test(x))
let rates=0
rows=rows.map(line=>line.replace(/"LCG (\d+)","consistent","(\d+)","FAIL"/,(_,seed,j)=>{
 let z=+seed,s=fresh()
 for(let k=0;k<+j;k++){z=(Math.imul(1664525,z)+1013904223)>>>0;s=advance(s,outcomes[z%(seed%2?9:6)]).state}
 let f=s.frame,n=Math.round(600*f.runs/f.legalBalls)/100
 if(n===f.runRate)throw Error('not rounding')
 rates++
 return '"LCG '+seed+' delivery '+j+'","half up '+n+'","'+f.runRate+' ('+f.runs+' runs off '+f.legalBalls+')","FAIL"'
}))
let b=fs.readFileSync('audit/retry.log'),text=b.toString(b[0]===255?'utf16le':'utf8')
for(let [,ok,id,name,ms] of text.matchAll(/^(ok|not ok) (\d+) - (.+)\r?\n  ---\r?\n  duration_ms: ([\d.]+)/gm))
rows.push('"E'+id+'","existing","'+name.replaceAll('"','""')+'","test assertions hold","'+ok+'","'+(ok==='ok'?'PASS':'FAIL')+'","'+ms+'"')
if(rows.length!==1432)throw Error(String(rows.length))
let index=0
for(let [name,expected,reason] of [
['Redis integration','cross-worker fanout','no local Redis service'],
['Atlas failover','transactions resume','no isolated Atlas'],
['public WSS','50 clients under 1s','no authorized deployment'],
['voice hardware','transcript from microphone','no device session'],
['wicket delivery','browser receives push','no external subscription'],
['Groq live','verified output','no configured key'],
['OpenRouter live','verified output','no configured key'],
['Configure-AI.cmd','editor launch','private file GUI intentionally skipped'],
['slow consumer soak','bounded memory','extended soak skipped']
])rows.push('"B'+(++index)+'","coverage","'+name+'","'+expected+'","'+reason+'","'+(index>7?'SKIPPED':'BLOCKED')+'",""')
fs.writeFileSync(file,rows.join('\n')+'\n')
console.log('rate discrepancies',rates,'records',rows.length-1)
