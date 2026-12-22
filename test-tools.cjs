'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={window:{},URL,URLSearchParams,AbortController,DOMException,TextEncoder,Blob,console,setTimeout,clearTimeout};
vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/tools.js','utf8'),context);
const {AuraWeb:W,AuraTools:T}=context.window;
const eq=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);
(async()=>{
 let calls=0,last;
 context.fetch=async(url,opts)=>{calls++;last={url,opts};return{ok:true,status:200,json:async()=>({query:{search:[
   {pageid:42,title:'Київ &amp; Україна',snippet:'<span class="searchmatch">Київ</span> — столиця &quot;України&quot; <script>alert(1)</script> &lt;img src=x onerror=alert(1)&gt;'},
   {pageid:'42.1',title:'Invalid',snippet:'Ignore'},
   {pageid:9,title:'',snippet:'Ignore'},
 ]}})}};
 assert.equal(W.queryFrom('Будь ласка, розкажи мені детально про історію Києва'), 'історію Києва');
 assert.equal(W.queryFrom('Як працює сонячна енергетика в Україні?'),'працює сонячна енергетика Україні');
 assert.equal(W.queryFrom('Що це?'),'');
 eq(await W.search('Що це?'),[]);assert.equal(calls,0);
 eq(await W.search('Розкажи про Київ'),[{title:'Київ & Україна',url:'https://uk.wikipedia.org/?curid=42',excerpt:'Київ — столиця "України"'}]);assert.equal(calls,1);
 const u=new URL(last.url);assert.equal(u.origin,'https://uk.wikipedia.org');assert.equal(u.searchParams.get('srsearch'),'Київ');assert.equal(u.searchParams.get('origin'),'*');assert.equal(last.opts.credentials,'omit');assert.equal(last.opts.referrerPolicy,'no-referrer');
 const c=new AbortController();c.abort();await assert.rejects(W.search('Київ',{signal:c.signal}),{name:'AbortError'});assert.equal(calls,1);
 context.fetch=(url,opts)=>new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true}));
 const mid=new AbortController(),promise=W.search('Київ',{signal:mid.signal});mid.abort();await assert.rejects(promise,{name:'AbortError'});
 context.setTimeout=(fn,ms)=>setTimeout(fn,ms===8500?1:ms);await assert.rejects(W.search('Київ'),/не відповіла вчасно/);context.setTimeout=setTimeout;
 context.fetch=async()=>({ok:false,status:503});await assert.rejects(W.search('Київ'),/Не вдалося з’єднатися/);
 context.fetch=async()=>({ok:true,json:async()=>({query:{search:[]}})});eq(await W.search('Київ'),[]);
 assert.equal(W.plainText('<b>А</b> &lt;script&gt;bad&lt;/script&gt; Б'),'А Б');
 assert.ok(Array.from(W.plainText('🙂'.repeat(500))).length<=360);
 eq(await T.readFile({name:'план.md',size:6,text:async()=> '\ufeffпривіт'}),{name:'план.md',content:'привіт',size:6,type:'md'});
 await assert.rejects(T.readFile({name:'bad.exe',size:2,text:async()=>''}),/Підтримуються/);
 await assert.rejects(T.readFile({name:'large.txt',size:1048577,text:async()=>{throw new Error('read should not run')}}),/Максимальний/);
 await assert.rejects(T.readFile({name:'bad.csv',size:4,text:async()=> 'a\u0000b'}),/двійковий/);
 assert.equal(T.speechAvailable(),false);assert.equal(T.voiceAvailable(),false);assert.throws(()=>T.speak('Текст'),/недоступне/);assert.throws(()=>T.listen(),/недоступне/);
 let spoken,stopped=0;context.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};context.speechSynthesis={speak(msg){spoken=msg},cancel(){stopped++},getVoices(){return [{lang:'en-US'},{lang:'uk-UA'}]}};
 assert.equal(T.speechAvailable(),true);assert.equal(T.speak('Привіт').ukrainianVoice,true);assert.equal(spoken.lang,'uk-UA');assert.equal(spoken.voice.lang,'uk-UA');T.stopSpeaking();assert.equal(stopped,2);
 let started=0,received='';context.webkitSpeechRecognition=class{start(){started++}};assert.equal(T.voiceAvailable(),true);const r=T.listen({onResult:s=>received=s});assert.equal(started,1);assert.equal(r.lang,'uk-UA');r.onresult({resultIndex:0,results:[{0:{transcript:'Вітаю'},isFinal:true}]});assert.equal(received,'Вітаю');
 let anchor,clicked=false;context.document={body:{appendChild(a){anchor=a}},createElement(){return {click(){clicked=true},remove(){}}}};
 const art=T.download('../звіт.json',{result:true},'application/json');assert.ok(clicked);assert.equal(anchor.download,'_звіт.json');assert.equal(art.type,'application/json');
 console.log('PASS: Ukrainian query extraction; no empty/aborted network, Wikipedia endpoint/credentials, safe snippets, network failure, local file type/size/UTF-8, download and explicit browser speech capabilities.');
})().catch(e=>{console.error(e);process.exit(1)});
