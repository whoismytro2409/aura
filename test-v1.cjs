/* Independent AURA 1.0 integration tests. External networking is never performed. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const file=f=>fs.readFileSync(path.join(__dirname,f),'utf8'),has=f=>fs.existsSync(path.join(__dirname,f));
const html=file('index.html'),manifest=JSON.parse(file('manifest.webmanifest'));
for(const [,resource] of html.matchAll(/(?:href|src)="([^"#]+)"/g)){const url=new URL(resource,'https://demo.invalid/aura/');if(url.origin==='https://demo.invalid'){const f=url.pathname.replace('/aura/','');assert(has(f),resource+' missing');}}
for(const item of manifest.icons)assert(has(item.src),item.src+' missing');
assert.equal(manifest.lang,'uk');assert.equal(manifest.scope,'./');
const offline=file('sw.js'),precache=/FILES=\[([^\]]+)\]/.exec(offline);
assert(precache);
for(const [,f] of precache[1].matchAll(/'([^']+)'/g))assert(has(f),f+' missing in offline assets');
assert(offline.includes("u.origin!==base.origin"),'offline worker must not intercept cross-origin Web searches');
console.log('PASS: index relative assets, Ukrainian manifest, offline cache asset completeness and same-origin scope.');
async function testTools(){
 let requests=[],failure=false;
 const response={query:{search:[{pageid:42,title:'<b>Київ</b>',snippet:'<span>Столиця</span> &amp; &lt;script&gt;bad&lt;/script&gt; України',url:'javascript:alert(1)'},{pageid:'oops',title:'invalid'},{pageid:43,title:'Одеса',snippet:'Важливе місто'}]}};
 const w={},context={window:w,console,URL,URLSearchParams,TextEncoder,TextDecoder,AbortController,DOMException,setTimeout,clearTimeout,fetch:async(u,init)=>{requests.push({u,init});if(failure)throw Error('offline');return {ok:true,json:async()=>response}}};
 vm.runInNewContext(file('tools.js'),context);
 assert.equal(requests.length,0,'implicit networking on load');
 const t=w.AuraTools,web=w.AuraWeb;
 const txt=await t.readFile({name:'нотатки.md',size:7,text:async()=>'\ufeffТекст'});assert.equal(txt.content,'Текст');
 for(const [name,size,content] of [['bad.exe',3,'hi'],['large.txt',1048577,'hi'],['binary.csv',5,'aa\0bb'],['misencoded.json',30,'�'.repeat(30)]]){
  await assert.rejects(t.readFile({name,size,text:async()=>content}));}
 await assert.rejects(t.readFile({name:'oversize.txt',size:1,text:async()=>'я'.repeat(600000)}));
 assert.equal(requests.length,0,'attachment read contacted network');
 const q=await web.search('Знайди інформацію про Київ, будь ласка');
 assert.equal(requests.length,1);assert.equal(new URL(requests[0].u).origin,'https://uk.wikipedia.org');assert.equal(requests[0].init.credentials,'omit');assert.equal(requests[0].init.referrerPolicy,'no-referrer');assert.equal(q.length,2);assert.equal(q[0].title,'Київ');assert(q[0].excerpt.includes('України'));assert(!q[0].excerpt.includes('script'));assert(!q[0].excerpt.includes('bad'));assert.equal(q[0].url,'https://uk.wikipedia.org/?curid=42');
 const aborted=new AbortController();aborted.abort();await assert.rejects(web.search('Львів',{signal:aborted.signal}),err=>err.name==='AbortError');assert.equal(requests.length,1);
 failure=true;await assert.rejects(web.search('Львів'),/Вікіпеді/);assert.equal(requests.length,2);
 console.log('PASS: attachments (valid UTF-8, size/type/binary rejection), zero implicit network, explicit Wikipedia only, sanitized excerpts, trusted URL, abort and offline failure.');
}
async function testWorker(){
 const events={},storage=new Map(),deleted=[],remote='https://demo.invalid/aura/',scope=new URL(remote);
 let offline=false,claimed=false,skip=false;
 const cache={addAll:async requests=>{for(const r of requests){let u=new URL(r.url);assert.equal(u.origin,scope.origin);let f=u.pathname.replace('/aura/','')||'index.html';assert(has(f),f);storage.set(r.url,{ok:true,file:f,clone(){return this}});}},put:async(u,r)=>storage.set(String(u),r)};
 const caches={open:async()=>cache,keys:async()=>['aura-demo-old','other-project','aura-demo-v1'],delete:async k=>{deleted.push(k);return true},match:async u=>storage.get(String(u))};
 const self={registration:{scope:remote},clients:{claim:async()=>{claimed=true}},skipWaiting:async()=>{skip=true},addEventListener:(n,fn)=>events[n]=fn};
 const context={console,URL,Request,Response,self,caches,fetch:async r=>{if(offline)throw Error('offline');return {ok:true,file:new URL(r.url).pathname.split('/').pop(),clone(){return this}}}};
 vm.runInNewContext(file('sw.js'),context);let pending;
 events.install({waitUntil:p=>pending=p});await pending;assert(skip);events.activate({waitUntil:p=>pending=p});await pending;assert(claimed);assert.deepEqual(deleted,['aura-demo-old']);
 const request=(url,mode='cors',method='GET')=>({url,mode,method});
 offline=true;events.fetch({request:request(remote+'index.html?v=1','navigate'),respondWith:p=>pending=p});let page=await pending;assert.equal(page.file,'index.html');
 events.fetch({request:request(remote+'app.js?v=1'),respondWith:p=>pending=p});assert.equal((await pending).file,'app.js');
 pending=undefined;events.fetch({request:request('https://uk.wikipedia.org/w/api.php'),respondWith:p=>pending=p});assert.equal(pending,undefined,'worker intercepted Web request');
 console.log('PASS: simulated service-worker precache, old AURA cache eviction, versioned navigation/assets offline and external Web requests untouched.');
}
function makeApp(initial='',fetcher){
 let stored=initial,els={},listeners={},timers=[],clipboard='';
 function element(tag='div'){
  let val='',attrs={},classes=new Set();
  const n={tagName:tag.toUpperCase(),dataset:{},style:{},children:[],value:'',hidden:false,disabled:false,scrollHeight:200,scrollTop:0,clientHeight:120,handlers:{},classList:{add(...x){x.forEach(k=>classes.add(k))},remove(...x){x.forEach(k=>classes.delete(k))},toggle(k,v){const b=v===undefined?!classes.has(k):!!v;if(b)classes.add(k);else classes.delete(k)},contains:k=>classes.has(k)},setAttribute(k,v){attrs[k]=String(v)},getAttribute:k=>attrs[k],removeAttribute:k=>delete attrs[k],append(...x){for(const a of x){a.parentElement=n;n.children.push(a)}},prepend(...x){n.children.unshift(...x)},focus(){},select(){},click(){this.handlers.click?.({target:this})},remove(){},addEventListener(k,fn){this.handlers[k]=fn},querySelector(sel){return this.children.find(x=>x.className===sel.slice(1)||sel==='[data-working-status]'&&x.dataset?.workingStatus)||element()},querySelectorAll(){return []},closest(){return null},showModal(){this.open=true},close(){this.open=false}};
  Object.defineProperty(n,'childNodes',{get:()=>n.children});
  Object.defineProperty(n,'textContent',{get:()=>val+n.children.map(x=>x.textContent||'').join(''),set:x=>{val=String(x);n.children=[]}});
  Object.defineProperty(n,'innerHTML',{set(){throw Error('Unsafe innerHTML used on mock DOM')}});
  return n;
 }
 const doc={getElementById:id=>els[id]??(els[id]=element()),body:element('body'),documentElement:element('html'),createElement:element,createTextNode:s=>{let n=element('#text');n.textContent=s;return n},querySelectorAll:()=>[],addEventListener:(k,fn)=>listeners[k]=fn,execCommand:()=>true};
 const context={console,URL,URLSearchParams,TextEncoder,TextDecoder,AbortController,DOMException,Blob,fetch:fetcher||(()=>{throw Error('Unauthorized network')}),localStorage:{getItem:()=>stored,setItem:(k,v)=>{assert.equal(k,'AURA_INTELLIGENCE_V1');stored=v}},navigator:{clipboard:{writeText:async t=>{clipboard=t}}},confirm:()=>true,prompt:()=> 'QA перейменування',matchMedia:()=>({matches:true,addEventListener(){}}),performance:{now:()=>1},setTimeout:(fn,ms)=>{let item={fn,ms,cancel:false};timers.push(item);return item},clearTimeout:item=>{if(item)item.cancel=true},requestAnimationFrame:fn=>{timers.push({fn,ms:16});return 1},cancelAnimationFrame(){}};
 context.window=context;
 for(const f of ['knowledge.js','engine.js','tools.js','app.js'])vm.runInNewContext(file(f),context);
 const app=context.AuraApp.mount(doc);assert(app);
 const click=d=>{const b={dataset:d,id:'',closest:()=>null,setAttribute(){},parentElement:null};listeners.click({target:{closest:()=>b}})};
 const tick=async()=>{for(let loops=0;loops<20;loops++){let todo=timers.splice(0).filter(t=>!t.cancel&&t.ms<1000);for(const i of todo)i.fn();await Promise.resolve();await new Promise(resolve=>setImmediate(resolve));if(!timers.some(t=>!t.cancel&&t.ms<1000))break;}};
 return {context,app,els,click,tick,stored:()=>JSON.parse(stored||'{}'),clipboard:()=>clipboard};
}
async function testApp(){
 let requests=[];
 const mockFetch=async url=>{requests.push(url);return {ok:true,json:async()=>({query:{search:[{pageid:99,title:'Київ',snippet:'Демонстраційний результат <b>Вікіпедії</b>.'}]}})}};
 const x=makeApp('',mockFetch),app=x.app,el=x.els;
 assert.equal(app.state.model,'Flash');assert.equal(app.state.mode,'chat');x.click({model:'Pro'});x.click({mode:'notebook'});assert.equal(app.state.model,'Pro');assert.equal(app.state.mode,'notebook');
 el.prompt.value='2 + 2';app.send();assert(el.app.classList.contains('is-working'));assert.equal(el['stop-btn'].hidden,false);await x.tick();
 let chat=app.state.chats.find(c=>c.id===app.state.active);assert.equal(chat.messages.length,2);assert(chat.messages[1].content.includes('4'));assert.equal(chat.messages[1].model,'Pro');assert.equal(chat.messages[1].mode,'notebook');assert.equal(requests.length,0);assert(!el.app.classList.contains('is-working'));assert.equal(el['stop-btn'].hidden,true);
 x.click({auraAction:'copy',mid:chat.messages[1].id});await Promise.resolve();assert.equal(x.clipboard(),chat.messages[1].content);
 x.click({auraAction:'regenerate',mid:chat.messages[1].id});await x.tick();assert.equal(chat.messages.length,2,'regen should replace last response rather than duplicate');
 el.prompt.value='Підготуй план';app.send();assert(app.stop());await x.tick();assert(chat.messages.at(-1).stopped);assert(el['stop-btn'].hidden);
 await app.readFiles([{name:'corrupt.txt',type:'text/plain',size:50,text:async()=>'�'.repeat(50)}]);assert(el['attachment-list'].hidden,'invalid UTF-8 accepted by app');await app.readFiles([{name:'<img onerror=alert(1)>.txt',type:'text/plain',size:14,text:async()=>'секретний файл'}]);el.prompt.value='Підсумуй';app.send();await x.tick();assert.equal(chat.messages.at(-2).attachments.length,1);assert.equal(chat.messages.at(-2).attachments[0].text,'секретний файл');assert.equal(requests.length,0);
 el['web-toggle'].handlers.click();el.prompt.value='Знайди Київ';app.send();await x.tick();assert.equal(requests.length,1);assert.equal(new URL(requests[0]).origin,'https://uk.wikipedia.org');assert(!requests[0].includes(encodeURIComponent('секретний файл')),'attachment sent to web');
 assert.equal(chat.messages.at(-1).sources.length,1);
 const save=JSON.stringify(x.stored()),reloaded=makeApp(save,mockFetch);assert.equal(reloaded.app.state.chats.length,1);assert.equal(reloaded.app.state.model,'Pro');assert.equal(reloaded.app.state.mode,'notebook');assert.equal(reloaded.els['web-toggle'].getAttribute('aria-pressed'),'false');assert.equal(reloaded.app.state.chats[0].messages.length,chat.messages.length);
 const oldId=chat.id;app.newChat();assert.equal(app.state.active,null);el.prompt.value='<img src=x onerror=alert(1)>';app.send();await x.tick();assert.equal(app.state.chats.length,2);assert(el.messages.textContent.includes('<img src=x onerror=alert(1)>'));app.openChat(oldId);assert.equal(app.state.active,oldId);
 const malicious=x.context.AuraApp.cleanMessage({role:'assistant',content:'<svg onload=alert(1)>',sources:[{title:'bad',url:'javascript:alert(1)'},{title:'real',url:'https://example.invalid'}]});assert.equal(malicious.sources.length,1);
 console.log('PASS: actual app mount, histories/models/modes, working/Stop/regen/copy, text attachments and Web opt-in/reset, offline storage reload, untrusted prompt text nodes, unsafe source rejected.');
}
async function testEngine(){
 const calls=[],ctx={console,URL,URLSearchParams,TextEncoder,AbortController,DOMException,setTimeout,clearTimeout,fetch:async url=>{calls.push(url);return {ok:true,json:async()=>({query:{search:[{pageid:777,title:'Тестове поняття',snippet:'Фрагмент джерела.'}]}})}}};ctx.window=ctx;
 for(const f of ['knowledge.js','tools.js','engine.js'])vm.runInNewContext(file(f),ctx);
 const E=ctx.AuraEngine,reply=(prompt,o={})=>E.respond({prompt,...o});let count=0;
 const checks=[
 ['2+2','calculation','4'],['7*(3+2)','calculation','35'],['2^3^2','calculation','512'],['-2^2','calculation','-4'],['2^-2','calculation','0,25'],['1,5+2,25','calculation','3,75'],['15% від 250','calculation','37,5'],['1/0','calculation','нуль'],['2 км у м','calculation','2000'],['5000 г у кг','calculation','5'],['0 °C у °F','calculation','32'],['Скільки днів між 01.01.2024 і 01.03.2024?','calculation','60'],['Який день тижня 01.01.2024?','calculation','понеділок'],['Який день тижня 31.02.2024?','calculation','не існує'],['Порахуй слова: Київ столиця України','text','3'],['Великими літерами: Україна','text','УКРАЇНА'],['Підсумуй: Перше речення. Друге речення.','text','Ключові тези'],['Напиши лист про зустріч','draft','Чернетка'],['Зроби план підготовки до іспиту','plan','День 1'],['Напиши код Python для сортування масиву','code','sorted'],['Створи тест про міста','quiz','Самоперевірка'],['Привіт','chat','AURA'],['Дякую','chat','Будь ласка'],['Хто ти?','identity','демонстрацій'],['Переклади hello','translation','привіт']
 ];
 for(const [prompt,kind,contains] of checks){let r=await reply(prompt);assert.equal(typeof r.text,'string');if(kind==='identity'||kind==='chat'){assert(r.text.toLocaleLowerCase('uk').includes(contains.toLocaleLowerCase('uk')),prompt+': '+r.text);}else{assert.equal(r.kind,kind,prompt+': '+r.text);assert(r.text.toLocaleLowerCase('uk').includes(contains.toLocaleLowerCase('uk')),prompt+': '+r.text);}count++;}
 for(const [prompt,mode,kind] of [['Розробити організацію проєкту','agents','agents'],['Вигаданий дизайн сервісу','studio','studio'],['Невідомий текстовий проєкт: Перше речення. Друге речення.','notebook','notebook']]){
  const r=await reply(prompt,{mode});assert.equal(r.kind,kind,prompt+': '+r.text);assert(r.artifact?.content);count++;
 }
 const kbCases=[['Що таке урбаністика?','Урбаністика'],['Карст','Карст'],['QGIS','ГІС та QGIS'],['відсоткова зміна','Відсотки'],['орвіа','Orvia'],['Meridian 9 Nano','Meridian 9'],['AURA Research','AURA Research'],['Тролейбус з автономним ходом','Тролейбус'],['Дніпро місто','Дніпро:'],['річка Дніпро','Річка Дніпро'],['історія AURA','Історія AURA'],['метрполітен','Метрополітен'],['Республіка Корея','Республіка Корея'],['GTFS','GTFS'],['інтервал руху','Інтервал руху'],['Академічна доброчесність','Академічна доброчесність']];
 for(const [q,title] of kbCases){const hits=ctx.AuraKB.search(q);assert(hits[0]?.title.includes(title),q);const r=await reply(q);assert.equal(r.kind,'knowledge',q);assert(r.text.includes(hits[0].title));assert(r.text.includes('Локальна довідкова база'));if(/orvia|meridian|aura|орвіа/i.test(q))assert(/вигадан|демонстрац/i.test(r.text),q+' fabricated brand claim');count++;}
 for(const q of ['квантова заплутаність','urob','хто переміг учора у матчі','скільки зараз коштує таксі у Львові']){assert.equal(ctx.AuraKB.search(q).length,0,q);const r=await reply(q);assert(/не знайшов|недостатньо|актуальн/i.test(r.text));count++}
 const unknown=await reply('Що таке квазіфлуміндекс 9472 Zorbax?');assert(/не знайшов|недостатньо/i.test(unknown.text));const current=await reply('Який курс валюти зараз?');assert(/web|веб|не маю|актуальн/i.test(current.text));count+=2;
 const att=await reply('Порахуй кількість слів',{attachments:[{name:'secret.txt',text:'один два три'}]});assert(att.text.includes('3'));assert(/слів/.test(att.text));count++;
 const prev=await reply('Обчисли 2+5*3');const follow=await reply('Поясни кроки',{history:[{role:'user',content:'Обчисли 2+5*3'},{role:'assistant',content:prev.text}]});assert(/порядок|множення/.test(follow.text));count+=2;
 assert.equal(calls.length,0,'implicit network by engine');
 const web=await reply('Знайди відомості про Вікіпедію',{web:true});assert.equal(web.kind,'web');assert.equal(web.sources.length,1);assert.equal(web.sources[0].url,'https://uk.wikipedia.org/?curid=777');assert.equal(calls.length,1);count++;
 await reply('Підсумуй файл',{web:true,attachments:[{name:'секрет.txt',text:'секретні дані'}]});assert.equal(calls.length,1,'attachment invoked web');
 const controller=new AbortController();controller.abort();await assert.rejects(reply('Привіт',{signal:controller.signal}),e=>e.name==='AbortError');
 assert.throws(()=>E.calculate('globalThis.X=1'));assert.equal(ctx.X,undefined);
 console.log('PASS: '+count+' diverse engine prompts, valid math/date/units, local text/templates, explicit unknown/current fallback, attachment/context, no implicit fetch and real-source Web mock.');
}
(async()=>{await testTools();await testWorker();await testEngine();await testApp()})().catch(e=>{console.error(e);process.exitCode=1});
