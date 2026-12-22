/* AURA Intelligence — local interactive demo; no embedded credentials. */
(function(global){
'use strict';
const STORE='AURA_INTELLIGENCE_V1', MODELS=['Flash','Pro','Ultra','Code'], MODES=['chat','research','notebook','agents','studio'];
const MODE_LABEL={chat:'Чат',research:'Дослідження',notebook:'Блокнот',agents:'Агенти',studio:'Студія'};
const MODE_HELP={research:'Локальний режим: структурує питання та джерела. Увімкніть Інтернет, якщо хочете надіслати сам запит у пошуковий сервіс.',notebook:'Працюйте з доданими текстами: підсумок, структура, запитання. Файли залишаються в цьому браузері.',agents:'Демонстраційна декомпозиція задачі на ролі. Незалежні зовнішні агенти не запускаються.',studio:'Створення текстових чернеток, шаблонів і файлів, доступних для завантаження.'};
const MAX_CHAT=80, MAX_MESSAGES=160, MAX_INPUT=16000, MAX_FILE=100000, MAX_ATTACH=5, MAX_ATTACH_TOTAL=180000, MAX_RESPONSE=50000;
const id=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const string=(s,n=MAX_RESPONSE)=>typeof s==='string'?s.slice(0,n):'';
const choice=(x,list,def)=>list.includes(x)?x:def;
const safeName=(s,def='файл.txt')=>string(s,120).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim()||def;
const safeUrl=s=>{try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch(_){return null;}};
function cleanAttachment(a){if(!a||typeof a!=='object'||typeof a.text!=='string')return null;const text=string(a.text,MAX_FILE);return {name:safeName(a.name),type:string(a.type,120)||'text/plain',text,size:text.length};}
function cleanAttachments(list){let result=[],n=0;if(Array.isArray(list))for(const a of list.slice(0,MAX_ATTACH)){let z=cleanAttachment(a);if(z&&n+z.text.length<=MAX_ATTACH_TOTAL){result.push(z);n+=z.text.length;}}return result;}
function cleanSource(s){if(!s||typeof s!=='object')return null;const url=safeUrl(s.url);if(!url)return null;return {title:string(s.title,350)||url,url,snippet:string(s.snippet||s.excerpt||s.text,1800),provider:string(s.provider,80)};}
function cleanArtifact(a){if(!a||typeof a!=='object'||typeof a.content!=='string')return null;return {name:safeName(a.name||a.title,'artifact.txt'),mime:string(a.mime||a.type,100)||'text/plain',title:string(a.title||a.name,100),content:string(a.content,MAX_RESPONSE)};}
function cleanMessage(m){if(!m||typeof m!=='object'||!['user','assistant'].includes(m.role)||typeof m.content!=='string')return null;const z={id:string(m.id,100)||id(),role:m.role,content:string(m.content,m.role==='user'?MAX_INPUT:MAX_RESPONSE),created:Number(m.created)||Date.now(),attachments:cleanAttachments(m.attachments),sources:Array.isArray(m.sources)?m.sources.map(cleanSource).filter(Boolean).slice(0,16):[],chips:Array.isArray(m.chips)?m.chips.filter(x=>typeof x==='string').map(x=>string(x,250)).slice(0,6):[],artifact:cleanArtifact(m.artifact),kind:string(m.kind,80),feedback:['up','down'].includes(m.feedback)?m.feedback:null,stopped:!!m.stopped,model:choice(m.model,MODELS,'Flash'),mode:choice(m.mode,MODES,'chat'),web:!!m.web};return z;}
function titleFor(s){return string(s,MAX_INPUT).trim().replace(/\s+/g,' ').slice(0,48)||'Новий чат';}
function freshChat(){return {id:id(),title:'Новий чат',pinned:false,created:Date.now(),updated:Date.now(),messages:[]};}
function cleanChat(c){if(!c||typeof c!=='object')return null;const messages=Array.isArray(c.messages)?c.messages.map(cleanMessage).filter(Boolean).slice(-MAX_MESSAGES):[];return {id:string(c.id,100)||id(),title:string(c.title,80).trim()||titleFor(messages[0]?.content),created:Number(c.created)||Date.now(),updated:Number(c.updated)||Date.now(),pinned:!!c.pinned,messages};}
function fresh(){return {chats:[],active:null,model:'Flash',mode:'chat',theme:'system',motion:true};}
function load(){const state=fresh();try{let raw=JSON.parse(global.localStorage.getItem(STORE)||'null');if(!raw||typeof raw!=='object')return state;let seen=new Set();state.chats=(Array.isArray(raw.chats)?raw.chats:[]).map(cleanChat).filter(c=>c&&!seen.has(c.id)&&seen.add(c.id)).slice(0,MAX_CHAT);state.active=state.chats.some(c=>c.id===raw.active)?raw.active:null;state.model=choice(raw.model,MODELS,'Flash');state.mode=choice(raw.mode,MODES,'chat');state.theme=choice(raw.theme,['system','light','dark'],'system');state.motion=raw.motion!==false;}catch(_){}return state;}
function historyFor(chat){return chat.messages.slice(-32).filter(m=>!m.stopped&&m.content).map(m=>({role:m.role,content:m.content}));}
function normalizeResult(r,meta={}){if(typeof r==='string')r={text:r};if(!r||typeof r.text!=='string')throw Error('Рушій не повернув текст.');return cleanMessage({role:'assistant',content:r.text,kind:r.kind,sources:r.sources,chips:r.chips,artifact:r.artifact,...meta});}
function mount(doc=global.document){
if(!doc?.getElementById('app'))return null;
const $=s=>doc.getElementById(s),root=$('app'),historyList=$('history-list'),messages=$('messages'),welcome=$('welcome'),scroll=$('chat-scroll'),input=$('prompt'),form=$('composer-form'),sendBtn=$('send-btn'),stopBtn=$('stop-btn');
if(!historyList||!messages||!input||!form||!sendBtn||!stopBtn)return null;
const state=load();let task=null,files=[],search='',toastTimer=0,voiceRecognition=null,voiceSpeaking=null,webEnabled=false,storageWarned=false,attachmentReads=0,attachmentEpoch=0;
const engine=()=>global.AuraEngine;const listen=(el,name,fn,opts)=>el?.addEventListener(name,fn,opts);
const current=()=>state.chats.find(c=>c.id===state.active)||null;
const el=(tag,className,text)=>{let n=doc.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;};
const button=(text,action,mid,label)=>{let b=el('button','message-action',text);b.type='button';b.dataset.auraAction=action;if(mid)b.dataset.mid=mid;if(label)b.setAttribute('aria-label',label);return b;};
const clear=n=>{if(n)n.textContent='';};
const hidden=(n,x)=>{if(n)n.hidden=!!x;};
const now=()=>global.performance?.now?.()||Date.now();
function notify(text){const t=$('toast');if(!t)return;t.textContent=text;t.hidden=false;t.classList.add('is-visible','show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.classList.remove('is-visible','show');t.hidden=true;},3800);}
function save(){try{global.localStorage.setItem(STORE,JSON.stringify(state));return true;}catch(_){if(!storageWarned){storageWarned=true;notify('Не вдалося зберегти історію у браузері. Експортуйте важливі розмови.');}return false;}}
function setTheme(){const dark=state.theme==='dark'||(state.theme==='system'&&global.matchMedia?.('(prefers-color-scheme: dark)').matches);doc.documentElement.dataset.theme=dark?'dark':'light';doc.body?.classList.toggle('theme-dark',!!dark);doc.documentElement.dataset.motion=state.motion?'on':'off';const t=$('theme-toggle');if(t){t.textContent='Тема: '+({system:'системна',light:'світла',dark:'темна'})[state.theme];t.setAttribute('aria-label',t.textContent);}const m=$('motion-toggle');if(m){m.textContent=state.motion?'Анімація: увімкнена':'Анімація: вимкнена';m.setAttribute('aria-pressed',String(state.motion));}}
function prefersReduced(){return !state.motion||global.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;}
function drawer(open){$('sidebar')?.classList.toggle('is-open',open);hidden($('drawer-scrim'),!open);$('menu-btn')?.setAttribute('aria-expanded',String(open));}
function menu(open){hidden($('model-menu'),!open);$('model-menu')?.classList.toggle('is-open',open);$('model-btn')?.setAttribute('aria-expanded',String(open));}
function setMode(mode){if(!MODES.includes(mode))return;state.mode=mode;save();renderHeader();}
function setModel(model){if(!MODELS.includes(model))return;state.model=model;save();renderHeader();menu(false);}
function webButton(){const b=$('web-toggle');if(!b)return;b.setAttribute('aria-pressed',String(webEnabled));b.classList.toggle('is-active',webEnabled);b.title=webEnabled?'Інтернет увімкнено: зовнішній сервіс може отримати текст запиту. Вкладення залишаються локальними.':'Інтернет вимкнено; відповіді з локального деморушія.';}
function renderHeader(){if($('model-label'))$('model-label').textContent='M9 '+state.model;if($('mode-label'))$('mode-label').textContent=MODE_LABEL[state.mode];for(const b of doc.querySelectorAll('[data-model]')){b.setAttribute('aria-checked',String(b.dataset.model===state.model));b.classList.toggle('is-active',b.dataset.model===state.model);}for(const b of doc.querySelectorAll('[data-mode]')){if(b.dataset.mode===state.mode)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');b.classList.toggle('is-active',b.dataset.mode===state.mode);}const p=$('mode-panel');if(p){p.hidden=!MODE_HELP[state.mode];p.textContent=MODE_HELP[state.mode]||'';}webButton();}
function chatsSorted(){return [...state.chats].sort((a,b)=>(Number(b.pinned)-Number(a.pinned))||b.updated-a.updated);}
function renderHistory(){clear(historyList);let list=chatsSorted();if(search){const q=search.toLocaleLowerCase('uk');list=list.filter(c=>(c.title+' '+c.messages.map(m=>m.content).join(' ')).toLocaleLowerCase('uk').includes(q));}if(!list.length){historyList.append(el('p','history-empty',search?'Нічого не знайдено.':'Тут з’явиться історія чатів.'));return;}for(const c of list){const row=el('div','history-item'+(c.id===state.active?' is-active':''));const b=el('button','history-chat',c.title);b.type='button';b.dataset.auraAction='open-chat';b.dataset.cid=c.id;b.title=c.title;b.setAttribute('aria-current',c.id===state.active?'page':'false');if(c.pinned){const pin=el('span','history-pin','◆');pin.setAttribute('aria-hidden','true');b.prepend(pin);}row.append(b);
let tools=el('div','history-tools');for(const [a,t,l] of [['pin',c.pinned?'◆':'◇',c.pinned?'Відкріпити чат':'Закріпити чат'],['rename','✎','Перейменувати чат'],['delete','×','Видалити чат']]){let z=button(t,a,null,l);z.dataset.cid=c.id;z.className='history-action';z.title=l;tools.append(z);}row.append(tools);historyList.append(row);}}
function titleHeader(){const c=current();const t=$('conversation-title');if(t)t.textContent=c?.title||'Новий чат';const rename=$('rename-chat');if(rename)rename.disabled=!c;const ex=$('export-chat');if(ex)ex.disabled=!c||!c.messages.length;}
function markWorking(on){root.classList.toggle('is-working',!!on);hidden(stopBtn,!on);hidden(sendBtn,on);sendBtn.disabled=on||!input.value.trim()&&!files.length;input.setAttribute('aria-busy',String(!!on));}
function scrollBottom(force=false){if(!scroll)return;const near=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<170;if(force||near)scroll.scrollTop=scroll.scrollHeight;}
function inline(target,text){
  // No innerHTML: untrusted model/attachment text always becomes text nodes.
  const re=/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;let at=0;
  for(const m of text.matchAll(re)){if(m.index>at)target.append(doc.createTextNode(text.slice(at,m.index)));const token=m[0],tag=token[0]==='`'?'code':token.startsWith('**')?'strong':'em';target.append(el(tag,'',token.slice(tag==='strong'?2:1,tag==='strong'?-2:-1)));at=m.index+token.length;}
  if(at<text.length)target.append(doc.createTextNode(text.slice(at)));
}
function markdown(target,text){
 clear(target);let lines=String(text??'').split('\n'),list=null,code=null,paragraph=null;
 const close=()=>{list=null;paragraph=null;};
 for(let line of lines){
  if(/^\s*```/.test(line)){close();if(code){code=null;continue;}let pre=el('pre','code-block');let label=line.trim().slice(3,35);if(label)pre.append(el('span','code-language',label));code=el('code');pre.append(code);target.append(pre);continue;}
  if(code){code.append(doc.createTextNode(line+'\n'));continue;}
  if(!line.trim()){close();continue;}
  let heading=line.match(/^\s*(#{1,4})\s+(.+)$/);if(heading){close();let h=el('h'+Math.min(heading[1].length+1,5));inline(h,heading[2]);target.append(h);continue;}
  let item=line.match(/^\s*([-*+] |\d+\. )(.+)$/);if(item){paragraph=null;let tag=/\d/.test(item[1][0])?'ol':'ul';if(!list||list.tagName.toLowerCase()!==tag){list=el(tag);target.append(list);}let li=el('li');inline(li,item[2]);list.append(li);continue;}
  list=null;
  if(/^\s*>\s?/.test(line)){paragraph=null;let b=el('blockquote');inline(b,line.replace(/^\s*>\s?/,''));target.append(b);continue;}
  if(!paragraph){paragraph=el('p');target.append(paragraph);}else paragraph.append(doc.createElement('br'));
  inline(paragraph,line);
 }
 if(!target.childNodes.length)target.append(el('p','',''));
}
function safeLink(source){const a=el('a','source-card');a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';let hostname='';try{hostname=new URL(source.url).hostname;}catch(_){}a.append(el('span','source-domain',hostname),el('strong','source-title',source.title));if(source.snippet)a.append(el('span','source-snippet',source.snippet));return a;}
function orb(){const o=el('span','aura-orb');o.setAttribute('aria-hidden','true');o.append(el('i','orb-core'),el('i','orb-ring'));return o;}
function timeLabel(ts){try{return new Date(ts).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'});}catch(_){return '';}}
function makeMessage(m,working=false){
 const article=el('article','message '+m.role+(working?' is-working':''));article.dataset.mid=m.id;
 const avatar=el('div','message-avatar');if(m.role==='assistant')avatar.append(orb());else avatar.textContent='ВИ';
 const body=el('div','message-body');const meta=el('div','message-meta');meta.append(el('strong','message-author',m.role==='assistant'?'AURA · M9 '+(m.model||state.model):'Ви'));meta.append(el('span','message-time',timeLabel(m.created)));
 if(working){let status=el('span','status','Аналізую запит · деморушій');status.dataset.workingStatus='true';meta.append(status);}else if(m.stopped)meta.append(el('span','status stopped','Зупинено'));
 const content=el('div','message-content');if(working){content.textContent=m.content||'';content.classList.add('streaming');}else if(m.role==='user'){content.textContent=m.content;content.style.whiteSpace='pre-wrap';}else markdown(content,m.content);
 body.append(meta,content);
 if(m.attachments?.length){let at=el('div','message-attachments');for(const f of m.attachments){let chip=el('span','attachment-chip','▤ '+f.name);chip.title='Текстовий файл, локальне вкладення';at.append(chip);}body.append(at);}
 if(!working&&m.role==='assistant'){
   if(m.sources?.length){let src=el('div','source-list');src.append(el('h3','source-heading','Джерела'));for(const s of m.sources)src.append(safeLink(s));body.append(src);}
   if(m.artifact){let art=el('div','artifact-card');art.append(el('span','artifact-icon','▤'),el('strong','artifact-title',m.artifact.title||m.artifact.name));art.append(button('Завантажити','artifact',m.id,'Завантажити файл'));body.append(art);}
   if(m.chips?.length){let chips=el('div','message-chips');for(const ch of m.chips){let b=el('button','suggestion-chip',ch);b.type='button';b.dataset.prompt=ch;chips.append(b);}body.append(chips);}
   let actions=el('div','message-actions');actions.append(button('⧉','copy',m.id,'Копіювати відповідь'),button('↻','regenerate',m.id,'Повторити відповідь'),button('♪','read',m.id,'Озвучити відповідь'),button('👍','up',m.id,'Корисна відповідь'),button('👎','down',m.id,'Некорисна відповідь'));for(const b of actions.children){b.title=b.getAttribute('aria-label');if(['up','down'].includes(b.dataset.auraAction))b.setAttribute('aria-pressed',String(m.feedback===b.dataset.auraAction));}body.append(actions);
 }
 article.append(avatar,body);return article;
}
function renderMessages(force=true){clear(messages);const c=current(),activeTask=task&&task.cid===c?.id;hidden(welcome,!!c?.messages.length||!!activeTask);for(const m of c?.messages||[])messages.append(makeMessage(m,!!(activeTask&&task.mid===m.id)));markWorking(!!activeTask);titleHeader();scrollBottom(force);}
function renderFiles(){const list=$('attachment-list');if(!list)return;clear(list);hidden(list,!files.length);files.forEach((f,n)=>{let chip=el('div','attachment-chip');chip.append(el('span','file-name','▤ '+f.name));let remove=button('×','remove-file',String(n),'Прибрати '+f.name);chip.append(remove);list.append(chip);});sendBtn.disabled=!!task||(!input.value.trim()&&!files.length)||attachmentReads>0;}
function autosize(){input.style.height='auto';input.style.height=Math.min(input.scrollHeight,180)+'px';sendBtn.disabled=!!task||(!input.value.trim()&&!files.length)||attachmentReads>0;}
function renderAll(force=true){renderHeader();renderHistory();renderMessages(force);renderFiles();autosize();}
function ensureChat(){let c=current();if(c)return c;c=freshChat();state.chats.unshift(c);if(state.chats.length>MAX_CHAT){const removable=[...state.chats].reverse().find(x=>!x.pinned&&x.id!==c.id)||state.chats[state.chats.length-1];state.chats=state.chats.filter(x=>x.id!==removable.id);notify('Збережено до '+MAX_CHAT+' останніх чатів.');}state.active=c.id;return c;}
function newChat(){stop(true);state.active=null;attachmentEpoch++;files=[];input.value='';save();drawer(false);renderAll();input.focus({preventScroll:true});}
function openChat(cid){if(!state.chats.some(c=>c.id===cid))return;stop(true);state.active=cid;attachmentEpoch++;files=[];input.value='';save();drawer(false);renderAll();}
function renameChat(cid){const c=state.chats.find(x=>x.id===cid);if(!c)return;let v=global.prompt('Нова назва розмови',c.title);if(v===null)return;v=string(v,80).trim();if(!v){notify('Введіть назву.');return;}c.title=v;save();renderHistory();titleHeader();}
function deleteChat(cid){const c=state.chats.find(x=>x.id===cid);if(!c||!global.confirm('Видалити чат «'+c.title+'» з цього браузера?'))return;if(task?.cid===cid)stop(true);state.chats=state.chats.filter(x=>x.id!==cid);if(state.active===cid){state.active=null;attachmentEpoch++;files=[];input.value='';}save();renderAll();}
function updateStreaming(t,status){if(task!==t||state.active!==t.cid)return;const art=[...messages.children].find(n=>n.dataset.mid===t.mid);if(!art)return;let content=art.querySelector('.message-content');if(content)content.textContent=t.message.content;const e=art.querySelector('[data-working-status]');if(e)e.textContent=status;scrollBottom(false);}
function stop(silent=false){if(!task)return false;let t=task;task=null;t.controller.abort();clearTimeout(t.timer);if(t.raf)cancelAnimationFrame(t.raf);t.message.stopped=true;t.message.kind='stopped';if(!t.message.content)t.message.content='Відповідь зупинено.';t.chat.updated=Date.now();save();if(!silent)notify('Генерацію зупинено.');renderAll(false);return true;}
function stream(t,result){
 if(task!==t||t.controller.signal.aborted)return;
 const full=result.content;let position=0;let chars=Math.max(8,Math.ceil(full.length/95));if(prefersReduced())chars=full.length||1;
 const step=()=>{if(task!==t||t.controller.signal.aborted)return;position=Math.min(full.length,position+chars);t.message.content=full.slice(0,position);updateStreaming(t,position<full.length*.38?'Формую відповідь · демонстрація':'Виводжу текст · демонстрація');if(position<full.length){t.timer=setTimeout(step,24);return;}
  Object.assign(t.message,result,{id:t.mid,created:t.message.created,stopped:false});t.chat.updated=Date.now();task=null;save();renderAll(false);scrollBottom(true);
 };
 step();
}
async function respond(chat,user,history,params){
 const assistant=cleanMessage({role:'assistant',content:'',created:Date.now(),model:params.model,mode:params.mode,web:params.web});
 chat.messages.push(assistant);let ctl=new AbortController();const t={cid:chat.id,mid:assistant.id,message:assistant,chat,controller:ctl,timer:null,raf:null};task=t;renderAll();
 await new Promise(r=>setTimeout(r,120));if(task!==t||ctl.signal.aborted)return;
 updateStreaming(t,params.web?'Запит до пошукового сервісу · демонстрація':'Опрацьовую запит · локальна демонстрація');
 try{
  if(!engine()?.respond)throw Error('Деморушій поки недоступний.');
  let raw=await engine().respond({prompt:user.content,history,mode:params.mode,model:"m9-"+params.model.toLowerCase(),attachments:user.attachments||[],signal:ctl.signal,web:params.web});
  if(task!==t||ctl.signal.aborted)return;
  let result=normalizeResult(raw,{model:params.model,mode:params.mode,web:params.web});stream(t,result);
 }catch(err){if(task!==t||ctl.signal.aborted)return;task=null;assistant.content='Не вдалося підготувати відповідь. '+(err?.message?string(err.message,250):'Спробуйте повторити запит.');assistant.kind='error';chat.updated=Date.now();save();renderAll(false);notify('Запит не завершено.');}
}
function send(){if(task||attachmentReads)return;const prompt=string(input.value,MAX_INPUT).trim();if(!prompt&&!files.length)return;const chat=ensureChat();if(chat.messages.length>=MAX_MESSAGES-1){notify('Цей чат досяг ліміту. Почніть новий.');return;}const previous=historyFor(chat);const actual=prompt||'Проаналізуй додані текстові файли.';const user=cleanMessage({role:'user',content:actual,attachments:files,model:state.model,mode:state.mode,web:webEnabled});chat.messages.push(user);if(chat.messages.length===1)chat.title=titleFor(actual);chat.updated=Date.now();files=[];input.value='';save();respond(chat,user,previous,{model:state.model,mode:state.mode,web:webEnabled});}
function regenerate(mid){if(task){notify('Спочатку дочекайтеся відповіді або зупиніть її.');return;}const c=current();if(!c)return;const idx=c.messages.findIndex(m=>m.id===mid&&m.role==='assistant');if(idx!==c.messages.length-1){notify('Повторення доступне для останньої відповіді в чаті.');return;}const old=c.messages[idx],user=c.messages[idx-1];if(!user||user.role!=='user')return;c.messages.pop();save();respond(c,user,historyFor({...c,messages:c.messages.slice(0,-1)}),{model:old.model,mode:old.mode,web:webEnabled&&old.web});}
async function readFiles(list){let newFiles=[...list].slice(0,MAX_ATTACH);if(!newFiles.length)return;let epoch=attachmentEpoch;attachmentReads++;renderFiles();let rejected=0;try{for(const f of newFiles){if(files.length>=MAX_ATTACH||f.size>MAX_FILE||!(/^(text\/|application\/(json|xml|csv|javascript))/i.test(f.type)||/\.(txt|md|csv|tsv|json|html|htm|xml|log|js|css|py|yaml|yml)$/i.test(f.name))){rejected++;continue;}try{let txt=await f.text();if(epoch!==attachmentEpoch)break;if(typeof txt!=='string'||txt.includes('\u0000')||(txt.match(/\uFFFD/g)||[]).length>Math.max(3,txt.length*.025)||txt.length>MAX_FILE||(typeof TextEncoder==='function'&&new TextEncoder().encode(txt).byteLength>MAX_FILE)||files.reduce((s,x)=>s+x.text.length,0)+txt.length>MAX_ATTACH_TOTAL){rejected++;continue;}let clean=cleanAttachment({name:f.name,type:f.type,text:txt});if(clean)files.push(clean);else rejected++;}catch(_){rejected++;}}}finally{attachmentReads--;renderFiles();if(rejected&&epoch===attachmentEpoch)notify('Деякі файли пропущено: тільки UTF-8 текст, до 100 КБ кожен, максимум 5 файлів.');}}
function download(name,mime,text){try{const type=/^(text\/plain|text\/markdown|text\/csv|application\/json|text\/html|text\/css|text\/javascript|application\/javascript|application\/xml)$/i.test(mime)?mime:'text/plain';const blob=new Blob([String(text)],{type}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=safeName(name);doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);}catch(_){notify('Завантаження недоступне у цьому браузері.');}}
function exportChat(){const c=current();if(!c)return;const content=['# '+c.title,'Експорт AURA · локальна демонстрація',...c.messages.map(m=>'## '+(m.role==='user'?'Ви':'AURA M9 '+m.model)+'\n\n'+m.content+(m.attachments.length?'\n\nВкладення: '+m.attachments.map(a=>a.name).join(', '):'')+(m.sources.length?'\n\nДжерела:\n'+m.sources.map(a=>'- '+a.title+' — '+a.url).join('\n'):''))].join('\n\n');download(safeName(c.title,'aura')+'.md','text/markdown',content);notify('Розмову підготовлено до завантаження.');}
async function copy(m){try{await global.navigator.clipboard.writeText(m.content);notify('Скопійовано.');}catch(_){const area=el('textarea');area.value=m.content;area.style.position='fixed';area.style.left='-9999px';doc.body.append(area);area.select();try{if(!doc.execCommand('copy'))throw Error();notify('Скопійовано.');}catch(_){notify('Не вдалося скопіювати. Виділіть текст вручну.');}area.remove();}}
function readAloud(m){if(!global.speechSynthesis||!global.SpeechSynthesisUtterance){notify('Озвучення не підтримується цим браузером.');return;}try{if(voiceSpeaking===m.id&&global.speechSynthesis.speaking){global.speechSynthesis.cancel();voiceSpeaking=null;notify('Озвучення зупинено.');return;}const voices=global.speechSynthesis.getVoices(),local=voices.find(v=>v.lang.toLowerCase().startsWith('uk')&&v.localService);if(!local&&!global.confirm('Локальний український голос не знайдено. Озвучення може використовувати сервіс браузера. Продовжити?'))return;global.speechSynthesis.cancel();const u=new global.SpeechSynthesisUtterance(m.content.slice(0,12000));u.lang='uk-UA';if(local)u.voice=local;else{const uk=voices.find(v=>v.lang.toLowerCase().startsWith('uk'));if(uk)u.voice=uk;}u.onend=u.onerror=()=>{voiceSpeaking=null;};voiceSpeaking=m.id;global.speechSynthesis.speak(u);notify('Озвучення запущено. Натисніть ♪ ще раз для зупинки.');}catch(_){notify('Не вдалося озвучити текст.');}}
function voiceInput(){const Speech=global.SpeechRecognition||global.webkitSpeechRecognition,b=$('voice-btn');if(voiceRecognition){voiceRecognition.stop();return;}if(!Speech){notify('Голосове введення не підтримується цим браузером.');return;}if(!global.confirm('Розпізнавання мовлення може передавати аудіо сервісу браузера. Почати запис?'))return;try{const rec=new Speech();rec.lang='uk-UA';rec.interimResults=false;rec.continuous=false;voiceRecognition=rec;b?.setAttribute('aria-pressed','true');b?.classList.add('is-recording');rec.onresult=e=>{let t=Array.from(e.results).map(r=>r[0]?.transcript||'').join(' ').trim();if(t){input.value=string((input.value+' '+t).trim(),MAX_INPUT);autosize();input.focus({preventScroll:true});}};rec.onerror=e=>notify(e.error==='not-allowed'?'Немає доступу до мікрофона.':'Не вдалося розпізнати мовлення.');rec.onend=()=>{voiceRecognition=null;b?.setAttribute('aria-pressed','false');b?.classList.remove('is-recording');};rec.start();notify('Слухаю…');}catch(_){voiceRecognition=null;b?.setAttribute('aria-pressed','false');notify('Голосове введення недоступне.');}}
function settings(open){let d=$('settings-dialog');if(!d)return;try{if(open){if(!d.open)d.showModal();}else d.close();}catch(_){d.hidden=!open;}}
function doAction(a,b){const cid=b.dataset.cid||state.active,mid=b.dataset.mid,m=current()?.messages.find(m=>m.id===mid);
 if(a==='open-chat')openChat(cid);else if(a==='pin'){let c=state.chats.find(x=>x.id===cid);if(c){c.pinned=!c.pinned;save();renderHistory();}}else if(a==='rename')renameChat(cid);else if(a==='delete')deleteChat(cid);else if(a==='remove-file'){files.splice(Number(mid),1);renderFiles();}
 else if(a==='copy'&&m)copy(m);else if(a==='read'&&m)readAloud(m);else if(a==='regenerate')regenerate(mid);else if(a==='artifact'&&m?.artifact)download(m.artifact.name,m.artifact.mime,m.artifact.content);
 else if((a==='up'||a==='down')&&m){m.feedback=m.feedback===a?null:a;save();b.setAttribute('aria-pressed',String(m.feedback===a));const sibling=b.parentElement?.querySelector('[data-aura-action="'+(a==='up'?'down':'up')+'"]');sibling?.setAttribute('aria-pressed','false');notify(m.feedback?'Оцінку збережено локально.':'Оцінку прибрано.');}}
listen(doc,'click',e=>{const b=e.target.closest?.('button');if(!b)return;const d=b.dataset;if(d.auraAction){doAction(d.auraAction,b);return;}if(d.model){setModel(d.model);return;}if(d.mode){setMode(d.mode);return;}if(d.prompt){input.value=string(d.prompt,MAX_INPUT);autosize();send();return;}if(!$('model-menu')?.hidden&&!b.closest('#model-menu')&&b.id!=='model-btn')menu(false);});
listen($('menu-btn'),'click',()=>drawer(!$('sidebar')?.classList.contains('is-open')));listen($('drawer-scrim'),'click',()=>drawer(false));listen($('new-chat'),'click',newChat);listen($('model-btn'),'click',()=>menu(!!$('model-menu')?.hidden));listen($('settings-btn'),'click',()=>settings(true));listen($('close-settings'),'click',()=>settings(false));listen($('theme-toggle'),'click',()=>{state.theme=({system:'light',light:'dark',dark:'system'})[state.theme];setTheme();save();});listen($('motion-toggle'),'click',()=>{state.motion=!state.motion;setTheme();save();});
listen($('clear-history'),'click',()=>{if(!global.confirm('Видалити всю локальну історію чатів AURA? Це не можна скасувати.'))return;stop(true);state.chats=[];state.active=null;attachmentEpoch++;files=[];input.value='';save();renderAll();settings(false);notify('Історію видалено.');});
listen($('export-chat'),'click',exportChat);listen($('rename-chat'),'click',()=>renameChat(state.active));listen($('web-toggle'),'click',()=>{if(!webEnabled&&!global.confirm('Увімкнути пошук в інтернеті? Текст запиту може бути переданий зовнішньому пошуковому сервісу. Вкладення й історія не передаються.'))return;webEnabled=!webEnabled;webButton();notify(webEnabled?'Інтернет увімкнено для нових запитів.':'Інтернет вимкнено.');});
listen($('history-search'),'input',e=>{search=e.target.value.trim();renderHistory();});listen(form,'submit',e=>{e.preventDefault();send();});listen(input,'input',autosize);listen(input,'keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send();}});listen(stopBtn,'click',()=>stop());
listen($('attach-btn'),'click',()=>$('file-input')?.click());listen($('file-input'),'change',e=>{readFiles(e.target.files||[]);e.target.value='';});listen($('voice-btn'),'click',voiceInput);
listen(doc,'keydown',e=>{if(e.key==='Escape'){menu(false);drawer(false);}});listen(global.matchMedia?.('(prefers-color-scheme: dark)'),'change',()=>{if(state.theme==='system')setTheme();});
setTheme();drawer(false);menu(false);if(state.active&&!current())state.active=null;renderAll();
return {state,send,stop,newChat,openChat,renderAll,readFiles};
}
global.AuraApp={mount,cleanMessage,cleanAttachments,cleanSource,cleanArtifact,titleFor,safeUrl,normalizeResult,historyFor,freshChat};
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{global.AuraApp.instance=mount();},{once:true});else global.AuraApp.instance=mount();}
// Installable/offline local demo; static pages don't need authentication.
if(global.navigator?.serviceWorker&&/^https?:$/.test(global.location?.protocol||'')){
  const register=()=>global.navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
  if(global.document?.readyState==='complete')register();else global.addEventListener?.('load',register,{once:true});
}
})(typeof window==='undefined'?globalThis:window);
