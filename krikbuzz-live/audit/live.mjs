import {provider} from '../server/src/ai/provider.js'
import {advance,fresh} from '../server/src/engine.js'
import {ask,moderate} from '../server/src/ai/match.js'
process.loadEnvFile()
let ai=provider()
let wrapped={request:async(...args)=>{try{return await ai.request(...args)}catch(e){console.log(/^Provider HTTP \d+$/.test(e.message)?e.message:e.name);throw e}}}
console.log((await ask(advance(fresh(),4).state,'Who is the top scorer?',wrapped)).source)
try{console.log('friendly approval',await moderate('Nice boundary!',wrapped))}catch{console.log('moderation unavailable')}
