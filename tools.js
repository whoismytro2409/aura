/* AURA browser tools — explicit calls only. No credential storage or background network. */
(() => {
'use strict';
const G=globalThis;
const LIMIT=1024*1024, MAX_EXCERPT=360;
const STOP=new Set(('а аби або аж але без би більше бути був була були було б буде будуть в взагалі від він вона вони воно ви вибач вибачте вже всіх всі все всього де для до добре докладно детально дай дайте додай допоможи допоможіть є ж за загалом знайди знайдіть звідки з і її їх й із інтернет інформацію інформація куди коли коротко ласка ледь лише мабуть мене мені ми мною можеш можете можна на наверх нам напиши напишіть наш наші не немає них ні ніж ну о об один одна одне ось от по повністю поясни поясніть покажи покажіть про просто пошукай пошукайте питання під перед після порівняй порівняйте при приблизно пліз розкажи розкажіть розкажете розкажеш розкажіть сам саме сама свої свій себе серед скільки скажи скажіть слід собі спочатку справді та так також там те тебе теж тим ти тобі тобою тоді тому то того тут у що щодо чий чи чому через цього цей це ці цю цього щоб як яка яке який які якою якому якщо ще я ясніше будь будьласка будь-ласка будь ласка відомо зроби зробіть українською знайти шукати знайдеш пошук відомості найди менше зараз тепер актуальну актуальні найсвіжіші останні новини відомо').split(/\s+/u));
const ENTITY={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',hellip:'…',laquo:'«',raquo:'»',ldquo:'“',rdquo:'”',lsquo:'‘',rsquo:'’',thinsp:' ',ensp:' ',emsp:' ',bull:'•'};
function entities(value){return String(value??'').replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi,(match,key)=>{
 if(key[0]==='#'){const num=key[1]?.toLowerCase()==='x'?parseInt(key.slice(2),16):parseInt(key.slice(1),10);if(!Number.isFinite(num)||num===0||num>0x10ffff||num>=0xd800&&num<=0xdfff)return ' ';try{return String.fromCodePoint(num)}catch(_){return ' '}}
 return ENTITY[key.toLowerCase()]??match;
});}
function plainText(value,max=MAX_EXCERPT){
 // Remove markup as text, never construct HTML or execute MediaWiki snippet content.
 // A second pass strips encoded tags while preserving ordinary punctuation.
 const stripped=String(value??'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<[^>]{0,1000}>/g,' ');
 let txt=entities(stripped).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<[^>]{0,1000}>/g,' ').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim();
 const chars=Array.from(txt);if(chars.length>max)txt=chars.slice(0,max-1).join('').trimEnd()+'…';return txt;
}
function queryFrom(raw){
 const source=String(raw??'').normalize('NFC').replace(/[’ʼ]/g,"'").replace(/[\u200b-\u200f\u202a-\u202e]/g,' ').slice(0,1500);
 // Preserve quoted phrases, Ukrainian compounds and case, drop question filler.
 const tokens=source.match(/[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*/gu)||[];
 let filtered=tokens.filter(w=>!STOP.has(w.toLocaleLowerCase('uk-UA'))&&(w.length>1||/\d/.test(w)));
 if(!filtered.length)return '';
 const result=filtered.slice(0,12).join(' ').slice(0,180).trim();
 return result;
}
function abortError(message='Пошук скасовано'){try{return new DOMException(message,'AbortError')}catch(_){let e=new Error(message);e.name='AbortError';return e;}}
async function search(raw,{signal}={}){
 const query=queryFrom(raw);
 if(signal?.aborted)throw abortError();
 if(!query)return [];
 if(typeof G.fetch!=='function')throw new Error('У цьому браузері вебпошук недоступний.');
 const endpoint=new URL('https://uk.wikipedia.org/w/api.php');
 endpoint.search=new URLSearchParams({action:'query',list:'search',srsearch:query,srnamespace:'0',srlimit:'5',srprop:'snippet',format:'json',formatversion:'2',origin:'*'}).toString();
 const controller=new AbortController();let timedOut=false,externalAborted=false;
 const abort=()=>{externalAborted=true;controller.abort();};
 signal?.addEventListener?.('abort',abort,{once:true});
 if(signal?.aborted)abort();
 const timeout=setTimeout(()=>{timedOut=true;controller.abort()},8500);
 try{
  const response=await G.fetch(endpoint.toString(),{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',headers:{Accept:'application/json'},signal:controller.signal});
  if(controller.signal.aborted)throw abortError();
  if(!response.ok)throw new Error('HTTP '+response.status);
  const json=await response.json();
  if(controller.signal.aborted)throw abortError();
  if(json?.error||!Array.isArray(json?.query?.search))throw new Error('Wikipedia returned invalid response');
  return json.query.search.slice(0,5).map(item=>{
   const id=Number(item.pageid);if(!Number.isSafeInteger(id)||id<=0)return null;
   const title=plainText(item.title,120),excerpt=plainText(item.snippet,MAX_EXCERPT);
   if(!title)return null;
   // Numeric page ID makes a stable official URL; never trust arbitrary URLs from search payload.
   return {title,url:'https://uk.wikipedia.org/?curid='+id,excerpt};
  }).filter(Boolean);
 }catch(e){
  if(externalAborted||signal?.aborted)throw abortError();
  if(timedOut)throw new Error('Вікіпедія не відповіла вчасно. Спробуй ще раз.');
  if(e?.name==='AbortError')throw abortError();
  throw new Error('Не вдалося з’єднатися з українською Вікіпедією. Перевір інтернет або вимкни вебпошук.');
 }finally{clearTimeout(timeout);signal?.removeEventListener?.('abort',abort);}
}
const TEXT_EXT=new Set(['txt','md','markdown','csv','json']);
async function readFile(file){
 if(!file||typeof file.text!=='function')throw new Error('Не вдалося прочитати файл.');
 const name=String(file.name||'файл').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,180),ext=name.split('.').pop()?.toLowerCase();
 if(!TEXT_EXT.has(ext))throw new Error('Підтримуються текстові файли TXT, MD, CSV або JSON.');
 if(!Number.isFinite(file.size)||file.size<0||file.size>LIMIT)throw new Error('Максимальний розмір файла — 1 МіБ.');
 let content=await file.text();if(typeof content!=='string')throw new Error('Некоректний текстовий файл.');
 content=content.replace(/^\ufeff/,'');
 if(content.includes('\u0000')||(content.match(/\uFFFD/g)||[]).length>Math.max(3,content.length*.025))throw new Error('Файл схожий на двійковий або містить некоректне кодування. Використай UTF-8.');
 if(new TextEncoder().encode(content).byteLength>LIMIT)throw new Error('Текст перевищує ліміт 1 МіБ.');
 return {name,content,size:file.size,type:ext};
}
function safeFileName(name,fallback='aura-notes.md'){
 const n=String(name??'').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g,'_').replace(/^[.\s]+|[.\s]+$/g,'').slice(0,120);return n||fallback;
}
function download(filename,content,mime='text/markdown;charset=utf-8'){
 if(!G.document||!G.URL?.createObjectURL||typeof Blob==='undefined')throw new Error('Завантаження файлів у цьому браузері недоступне.');
 const json=/application\/json/.test(mime),data=typeof content==='string'?content:json?JSON.stringify(content,null,2):String(content??'');
 const name=safeFileName(filename,json?'aura-export.json':'aura.md');const blob=new Blob([data],{type:mime}),url=URL.createObjectURL(blob);
 const a=G.document.createElement('a');a.href=url;a.download=name;a.rel='noopener';a.hidden=true;G.document.body.appendChild(a);
 try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
 return {name,size:blob.size,type:blob.type};
}
function speechAvailable(){return typeof G.SpeechSynthesisUtterance==='function'&&!!G.speechSynthesis?.speak;}
function speak(value,{onEnd,onError}={}){
 if(!speechAvailable())throw new Error('Озвучення у цьому браузері недоступне.');
 const content=String(value??'').trim().slice(0,12000);if(!content)throw new Error('Немає тексту для озвучення.');
 G.speechSynthesis.cancel();
 const msg=new G.SpeechSynthesisUtterance(content);msg.lang='uk-UA';msg.rate=1;const voices=G.speechSynthesis.getVoices?.()||[],uk=voices.find(v=>/^uk(?:-|_)?/i.test(v.lang||''));if(uk)msg.voice=uk;
 if(onEnd)msg.onend=onEnd;if(onError)msg.onerror=event=>onError(event?.error||'Помилка озвучення');
 G.speechSynthesis.speak(msg);
 return {utterance:msg,ukrainianVoice:!!uk};
}
function stopSpeaking(){G.speechSynthesis?.cancel?.();}
function getRecognition(){return G.SpeechRecognition||G.webkitSpeechRecognition;}
function voiceAvailable(){return typeof getRecognition()==='function';}
function listen({onResult,onError,onEnd}={}){
 const Recognition=getRecognition();if(typeof Recognition!=='function')throw new Error('Голосове введення у цьому браузері недоступне.');
 // Browser recognition can use the browser vendor's remote service. Only start explicitly.
 const recognition=new Recognition();recognition.lang='uk-UA';recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;
 recognition.onresult=event=>{let str='';for(let i=event.resultIndex||0;i<(event.results?.length||0);i++)if(event.results[i].isFinal!==false)str+=(event.results[i][0]?.transcript||'')+' ';onResult?.(str.trim());};
 recognition.onerror=event=>onError?.(event?.error||'Не вдалося розпізнати голос');
 recognition.onend=()=>onEnd?.();recognition.start();return recognition;
}
window.AuraWeb=Object.freeze({search,queryFrom,plainText});
window.AuraTools=Object.freeze({readFile,download,speechAvailable,speak,stopSpeaking,voiceAvailable,listen,MAX_FILE_SIZE:LIMIT});
})();
