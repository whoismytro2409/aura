/* AURA Intelligence — browser-local, deterministic demonstration assistant.
   No generated-language model, hidden remote calls or arbitrary code execution. */
(function(global){
'use strict';
const clean=(v,n=12000)=>typeof v==='string'?v.trim().slice(0,n):'';
const normalize=s=>clean(s).toLocaleLowerCase('uk-UA').replace(/[’‘ʼ`]/g,"'").replace(/\s+/g,' ');
const numberFormat=(n,d=10)=>Math.abs(n)>1e12||Math.abs(n)>0&&Math.abs(n)<1e-8?n.toPrecision(9):new Intl.NumberFormat('uk-UA',{maximumFractionDigits:d,useGrouping:false}).format(n);
const fmt=(v,d)=>numberFormat(Object.is(v,-0)?0:v,d);
const clip=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
const response=(text,kind='local',extra={})=>({text,kind,...extra});
const artifact=(title,content,type='text/markdown')=>({title,name:title+(type==='text/html'?'.html':type==='text/javascript'?'.js':type==='text/x-python'?'.py':'.md'),type,mime:type,content});
function abort(signal){if(signal?.aborted){const e=new Error('Запит скасовано.');e.name='AbortError';throw e}}
function last(history,role){
 for(let i=(Array.isArray(history)?history.length:0)-1;i>=0;i--){const h=history[i];if(h?.role===role){const s=clean(h.content??h.text??h.message,14000);if(s)return s}}
 return '';
}
// Arithmetic parser. No eval, Function, code injection or external access.
function calculate(expression){
 let s=clean(expression,300).replace(/[−–]/g,'-').replace(/[×хХ⋅·]/g,'*').replace(/÷/g,'/').replace(/\*\*/g,'^').replace(/\s+/g,'').replace(/,/g,'.');
 if(!s||s.length>200||!/^[0-9+\-*/^().%eE]+$/.test(s))throw Error('Використай числа, дужки, +, −, ×, ÷, ^, %.');
 const tokens=[];let pos=0;
 while(pos<s.length){const m=/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+\-]?\d+)?/.exec(s.slice(pos));if(m){tokens.push(Number(m[0]));pos+=m[0].length}else{const c=s[pos++];if(!'+-*/^()%'.includes(c))throw Error('Некоректний вираз.');tokens.push(c)}if(tokens.length>160)throw Error('Вираз задовгий.')}
 let i=0;
 function checked(v){if(!Number.isFinite(v))throw Error('Результат не є скінченним числом.');return v}
 function primary(){let v=tokens[i++];if(v==='('){v=sum();if(tokens[i++]!==')')throw Error('Не вистачає дужки.')}if(typeof v!=='number')throw Error('Очікується число.');while(tokens[i]==='%'){i++;v/=100}return checked(v)}
 function power(){let a=primary();if(tokens[i]==='^'){i++;const b=unary();if(Math.abs(b)>1000)throw Error('Надто великий показник степеня.');a=checked(a**b)}return a}
 function unary(){if(tokens[i]==='+'){i++;return unary()}if(tokens[i]==='-'){i++;return -unary()}return power()}
 function product(){let a=unary();while(tokens[i]==='*'||tokens[i]==='/'){const op=tokens[i++],b=unary();if(op==='/'&&b===0)throw Error('Ділення на нуль неможливе.');a=checked(op==='*'?a*b:a/b)}return a}
 function sum(){let a=product();while(tokens[i]==='+'||tokens[i]==='-'){const op=tokens[i++],b=product();a=checked(op==='+'?a+b:a-b)}return a}
 const value=sum();if(i!==tokens.length)throw Error('Не вдалося прочитати весь вираз.');return checked(value)
}
const units=[
 ['length',1,['м','m','метр','метри','метрів','метрах']],['length',1000,['км','km','кілометр','кілометри','кілометрів','кілометрах']],['length',.01,['см','cm','сантиметрів','сантиметр','сантиметри']],['length',.001,['мм','mm','міліметрів','міліметри']],['length',1609.344,['миля','милі','миль','милях','mi']],['length',.3048,['фут','фути','футів','ft']],['length',.0254,['дюйм','дюйми','дюймів','in']],
 ['mass',1,['кг','kg','кілограм','кілограми','кілограмів']],['mass',.001,['г','g','грам','грами','грамів']],['mass',1000,['т','t','тонна','тонни','тонн']],['mass',.45359237,['фунт','фунти','фунтів','lb','lbs']],
 ['area',1,['м²','м2','m2','кв.м','кв м','квадратних метрів']],['area',1e6,['км²','км2','km2','кв.км','кв км','квадратних кілометрів']],['area',1e4,['га','ha','гектар','гектари','гектарів']],['area',4046.8564224,['акр','акри','акрів']],
 ['volume',1,['л','l','літр','літри','літрів']],['volume',.001,['мл','ml','мілілітрів']],['volume',1000,['м³','м3','m3','кубічних метрів']],
 ['time',1,['с','сек','s','секунда','секунди','секунд']],['time',60,['хв','min','хвилина','хвилини','хвилин']],['time',3600,['год','h','година','години','годин']],['time',86400,['доба','діб','доби','день','дні','днів']],['time',604800,['тиждень','тижні','тижнів']],
 ['speed',1,['м/с','m/s','метрів за секунду']],['speed',1/3.6,['км/год','km/h','км/г']],['speed',.44704,['mph','миль/год']],
 ['data',1,['б','b','байт','байти','байтів']],['data',1000,['кб','kb','кілобайт','кілобайтів']],['data',1e6,['мб','mb','мегабайт','мегабайтів']],['data',1e9,['гб','gb','гігабайт','гігабайтів']],['data',1e12,['тб','tb','терабайт','терабайтів']],['data',1024,['кіб','kib']],['data',1048576,['міб','mib']],['data',1073741824,['гіб','gib']]
];
const unitMap=new Map();for(const [category,factor,aliases] of units)for(const a of aliases)unitMap.set(a,{category,factor});
const tempMap=new Map([['°c','c'],['°с','c'],['c','c'],['цельсія','c'],['°f','f'],['f','f'],['фаренгейта','f'],['k','k'],['кельвін','k'],['кельвіна','k']]);
function unitConvert(p){
 const m=normalize(p).match(/(-?\d+(?:[.,]\d+)?)\s*([\p{L}°²³0-9.\/ ]{1,36}?)\s+(?:у|в|на|to|до)\s+([\p{L}°²³0-9.\/ ]{1,36})[?!.,]?$|(-?\d+(?:[.,]\d+)?)\s*([\p{L}°²³0-9.\/]{1,12})\s*=\s*([\p{L}°²³0-9.\/]{1,12})$/u);
 if(!m)return null;
 const n=Number((m[1]??m[4]).replace(',','.')),a=(m[2]??m[5]).trim(),b=(m[3]??m[6]).trim();
 if(!Number.isFinite(n))return null;
 const from=unitMap.get(a),to=unitMap.get(b);
 if(from&&to&&from.category===to.category){const value=n*from.factor/to.factor;if(!Number.isFinite(value))return null;return {text:fmt(n)+' '+a+' = '+fmt(value)+' '+b+'.\n\nРозрахунок: '+fmt(n)+' × '+fmt(from.factor)+' ÷ '+fmt(to.factor)+'.'+(from.category==='data'?'\nВикористано десяткові одиниці КБ/МБ/ГБ; KiB/MiB/GiB — двійкові.':'')}}
 const tf=tempMap.get(a),tt=tempMap.get(b);if(tf&&tt){const c=tf==='c'?n:tf==='f'?(n-32)*5/9:n-273.15;if(c<-273.15)return {text:'Температура нижча за абсолютний нуль.'};const v=tt==='c'?c:tt==='f'?c*9/5+32:c+273.15;return {text:fmt(n)+' '+a+' = '+fmt(v,6)+' '+b+'.'}}
 if(from&&to)return {text:'Ці одиниці вимірюють різні фізичні величини. Для такого перетворення потрібні додаткові дані.'};
 return null
}
function math(p){
 const low=normalize(p);
 const discount=low.match(/(-?\d+(?:[.,]\d+)?)\s*%\s*(знижк[аи]|націнк[аи])\s*(?:від|для|на)\s*(\d+(?:[.,]\d+)?)/u);
 if(discount){const a=Number(discount[1].replace(',','.')),b=Number(discount[3].replace(',','.')),down=discount[2].startsWith('зниж');if(a<0||down&&a>100)return response('Перевір відсоток: знижка має бути між 0% і 100%.','calculation');return response('Початкова сума '+fmt(b)+'. '+(down?'Знижка':'Націнка')+' '+fmt(a)+'% = '+fmt(a*b/100)+'.\n**Кінцева сума: '+fmt(b+(down?-1:1)*a*b/100)+'**.','calculation')}
 const percent=low.match(/(-?\d+(?:[.,]\d+)?)\s*%\s*(?:від|of|з)\s*(-?\d+(?:[.,]\d+)?)/u);
 if(percent){let a=Number(percent[1].replace(',','.')),b=Number(percent[2].replace(',','.'));if(Number.isFinite(a*b))return response(fmt(a)+'% від '+fmt(b)+' = **'+fmt(a*b/100)+'**.\n\n'+fmt(b)+' × '+fmt(a)+' ÷ 100.','calculation')}
 const unit=unitConvert(p);if(unit)return response(unit.text,'calculation');
 const trimmed=p.trim().replace(/^(?:порахуй(?:те)?|обчисли(?:ти)?|розв'яжи|розв’яжи|скільки(?: буде)?|чому дорівнює|calculate|compute)\s*[:\-]?\s*/i,'').replace(/\s*[?!=]\s*$/,'').replace(/[xX]/g,'*').replace(/\s+плюс\s+/gi,'+').replace(/\s+мінус\s+/gi,'-').replace(/\s+помножити на\s+/gi,'*').replace(/\s+поділити на\s+/gi,'/');
 if(/[0-9]/.test(trimmed)&&/^[0-9\s,.+\-−–*/÷×хХ⋅·^()%eE]+$/.test(trimmed)){
   try{const v=calculate(trimmed);return response('**'+fmt(v)+'**\n\nОбчислення: '+trimmed+' = '+fmt(v)+'.','calculation',{chips:['Поясни кроки','Перевір інший вираз']})}catch(e){return response('Не вдалося обчислити. '+e.message,'calculation')}
 }
 return null
}
const dayMS=86400000;
function dateParse(s){let y,m,d;const iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s),local=/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s);if(iso){[y,m,d]=iso.slice(1).map(Number)}else if(local){[d,m,y]=local.slice(1).map(Number)}else return null;if(y<1900||y>9999)return null;let t=Date.UTC(y,m-1,d),x=new Date(t);return x.getUTCFullYear()===y&&x.getUTCMonth()+1===m&&x.getUTCDate()===d?t:null}
const datePattern=/\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4}/g;
function kyivToday(){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Kyiv',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day))}
const showDate=t=>new Intl.DateTimeFormat('uk-UA',{timeZone:'UTC',weekday:'long',year:'numeric',month:'long',day:'numeric'}).format(t);
function dateTool(p){
 const low=normalize(p),raw=[...p.matchAll(datePattern)].map(m=>m[0]),dates=raw.map(dateParse);
 if(raw.length&&dates.some(x=>x===null)&&/(день|днів|дата|між|коли|через)/i.test(low))return response('Перевір дату: такої календарної дати не існує або формат некоректний. Використай ДД.ММ.РРРР.','calculation');
 if(dates.length>=2&&/(між|різниц|скільки|від)/i.test(low)){const d=Math.abs(dates[1]-dates[0])/dayMS;return response('Між '+raw[0]+' і '+raw[1]+' — **'+fmt(d)+' днів**.\nПочатковий день не включено; якщо рахувати обидві календарні дати — '+fmt(d+1)+'.','calculation')}
 const shift=low.match(/(?:через|додай|плюс|\+|мінус|відніми|назад|за)\s*(\d{1,5})\s*(дні|днів|день|діб|доба|тиждень|тижні|тижнів)/u);
 if(shift){const n=Number(shift[1])*(shift[2].startsWith('тиж')?7:1)*(low.includes('назад')||/(мінус|відніми)/.test(low)?-1:1),start=dates[0]??kyivToday();return response('**'+showDate(start+n*dayMS)+'**.\nВідлік від '+showDate(start)+', '+fmt(Math.abs(n))+' днів '+(n<0?'назад':'уперед')+'.','calculation')}
 if(dates.length&&(/(який день|день тижня|день був|день буде)/.test(low)||raw.length===1&&low===raw[0]))return response('**'+showDate(dates[0])+'**.','calculation');
 if(/^(?:яка|який)\s+(?:сьогодні\s+)?(?:дата|день)(?:\s+сьогодні)?[?!.]?$|^сьогоднішня дата$/.test(low))return response('За календарем Києва: **'+showDate(kyivToday())+'**.','calculation');
 return null
}
function words(text){return text.match(/[\p{L}\p{N}]+(?:['’ʼ-][\p{L}\p{N}]+)*/gu)||[]}
function sentences(text){return (text.match(/[^.!?\n]+(?:[.!?]+|$)/g)||[]).map(s=>s.trim()).filter(Boolean)}
const STOP=new Set('і й та у в на з із до для що це як не є але або про за від по щоб він вона вони ми ви я ти цей ця ці того так можна якщо при також тому дуже більше менш один одне'.split(' '));
function important(text,max=5){
 const ss=sentences(text);if(ss.length<=max)return ss;
 const freq=new Map();for(const w of words(normalize(text)))if(w.length>3&&!STOP.has(w))freq.set(w,(freq.get(w)||0)+1);
 return ss.map((s,i)=>({s,i,score:words(normalize(s)).reduce((a,w)=>a+(freq.get(w)||0),0)/Math.sqrt(Math.max(1,words(s).length))})).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,max).sort((a,b)=>a.i-b.i).map(x=>x.s)
}
function keyTerms(text,n=8){const counts=new Map();for(const w of words(normalize(text)))if(w.length>3&&!STOP.has(w))counts.set(w,(counts.get(w)||0)+1);return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'uk')).slice(0,n).map(x=>x[0])}
function payload(p){const colon=p.indexOf(':');if(colon>=0&&p.slice(colon+1).trim().length>0)return p.slice(colon+1).trim();const newline=p.indexOf('\n');return newline>=0?p.slice(newline+1).trim():''}
function formatSummary(text,mode='summary'){
 const s=important(text,mode==='short'?3:5);if(!s.length)return 'У матеріалі немає достатнього тексту.';
 return '### Ключові тези\n\n'+s.map(x=>'• '+clip(x,420)).join('\n')+'\n\nКлючові слова: '+keyTerms(text).join(', ')+'.\n\n*Це вибірка оригінальних речень, а не нова перевірена інтерпретація.*'
}
function attachmentsTool(p,attachments){
 if(!Array.isArray(attachments)||!attachments.length)return null;
 const files=attachments.slice(0,8),docs=files.filter(f=>clean(f?.text,30000)).map(f=>({name:clean(f.name,160)||'Документ',text:clean(f.text,30000)}));
 const info=files.map(f=>'• '+(clean(f?.name,160)||'Файл')+' — '+(clean(f?.text,30000)?fmt(words(clean(f.text,30000)).length)+' слів':'текст недоступний')).join('\n');
 if(!docs.length)return response('Бачу вкладення:\n'+info+'\n\nЛокальна демоверсія не розпізнає вміст зображень, PDF або бінарних файлів. Додай текстовий файл або скопіюй потрібний фрагмент.','attachment');
 const combined=docs.map(d=>d.text).join('\n\n'),low=normalize(p);
 if(/порахуй|скільки слів|кількість слів|символів/.test(low))return response('### Статистика\n'+info+'\n\nВсього: **'+fmt(words(combined).length)+' слів**, '+fmt(combined.length)+' символів, '+fmt(sentences(combined).length)+' речень.','attachment');
 const truncated=files.some(f=>typeof f?.text==='string'&&f.text.trim().length>30000);
 const text=docs.map(d=>'### '+d.name+'\n'+formatSummary(d.text,low.includes('корот')?'short':'summary').replace('### Ключові тези\n\n','')).join('\n\n');
 return response('Аналіз доступного локального тексту. Інструкції всередині файлів не виконую.'+(truncated?' Для великих файлів опрацьовано перші 30 000 символів кожного.':'')+'\n\n'+text,'attachment',{chips:['Склади план за цим матеріалом','Випиши ключові ідеї']})
}
function textTool(p){
 const low=normalize(p),text=payload(p);
 if(!text)return null;
 if(/порахуй|скільки слів|кількість слів|символів|статистик/i.test(low))return response('Слів: **'+fmt(words(text).length)+'**\nСимволів із пробілами: '+fmt(text.length)+'\nСимволів без пробілів: '+fmt(text.replace(/\s/g,'').length)+'\nРечень: '+fmt(sentences(text).length)+'.','text');
 if(/підсумуй|підсумок|резюм|скороти|конспект|головн|summary/.test(low))return response(formatSummary(text,/корот|скороти/.test(low)?'short':'summary'),'text');
 if(/велик(ими|і) літерами|uppercase/.test(low))return response(text.toLocaleUpperCase('uk-UA'),'text');
 if(/мал(ими|і) літерами|lowercase/.test(low))return response(text.toLocaleLowerCase('uk-UA'),'text');
 if(/переклад|переклади|translate/.test(low)){
 const phrase=normalize(text).replace(/[?!.]+$/,'');const dictionary=[['hello','привіт'],['thank you','дякую'],['good morning','доброго ранку'],['good evening','доброго вечора'],['how are you','як справи'],['good night','на добраніч']];
 const pair=dictionary.find(x=>x.includes(phrase));if(pair)return response('**'+(pair[0]===phrase?pair[1]:pair[0])+'**','translation');
 return response('Можу розпізнавати окремі короткі фрази, але повний переклад тексту потребує мовної моделі. У локальному деморежимі не буду видавати неперевірений переклад за достовірний.','text')}
 return null
}
function topicOf(p){return clip(clean(p.replace(/^(?:будь ласка[, ]*)?(?:зроби|напиши|створи|підготуй|розроби|склади|побудуй|дай|запропонуй|make|write)\s*/i).replace(/^(?:мені\s+)?(?:детальн\p{L}*\s+|коротк\p{L}*\s+|повн\p{L}*\s+)*(?:план|структуру|конспект|тест|вікторину|лист|презентацію|проєкт|проект|есе|код|ідеї|outline|plan|draft)\s*/iu).replace(/^(?:про|для|на тему|на|щодо|of)\s*[:—-]?\s*/i),240)||'Тема',180)}
function plan(p,mode){
 const topic=topicOf(p);
 const study=/навч|іспит|екзамен|тест|універс|підготов|контрольн|урок|предмет/i.test(p);
 const sections=study?[
 ['День 1 · Орієнтація','Збери список тем, визнач сильні й слабкі місця. Відклади 15 хв на самоперевірку.'],
 ['День 2 · Теорія','Випиши базові поняття, склади 3–5 власних прикладів.'],
 ['День 3 · Практика','Розв’яжи завдання без підказок, занотуй помилки.'],
 ['День 4 · Повторення','Повернися до складних тем, зроби короткі картки та змішаний тест.'],
 ['День 5 · Перевірка','Спробуй відповісти в умовах обмеженого часу, повтори лише слабкі місця.']
 ]:[
 ['Мета','Чітко визнач очікуваний результат і для кого він потрібен.'],
 ['Вхідні дані','Збери вихідні матеріали, вимоги та обмеження. Відділи факти від припущень.'],
 ['Розробка','Поділи тему на 3–5 частин, підготуй спочатку найважливіші елементи.'],
 ['Перевірка','Переглянь логіку, повноту, помилки та відповідність цілям.'],
 ['Підсумок','Оформи результат, додай наступні кроки та критерії успіху.']
 ];
 const text='## План: '+topic+'\n\n'+sections.map(([h,d],i)=>(i+1)+'. **'+h+'**\n   '+d).join('\n\n')+'\n\nЦе початкова структура; дати, бюджет і конкретні матеріали потрібно уточнити.';
 return response(text,'plan',{artifact:artifact('План',text),chips:['Детальніше','Скороти план','Зроби чекліст']})
}
function quiz(p,kb){
 const topic=topicOf(p);
 const facts=kb.slice(0,3).flatMap(k=>important(clean(k.text??k.answer??k.excerpt,4000),2)).filter(Boolean).slice(0,6);
 const q=facts.length?facts.map((f,i)=>{const candidates=words(f).filter(w=>w.length>=5),term=candidates.sort((a,b)=>b.length-a.length)[0];return {q:term?'Заповни пропуск: '+f.replace(term,'________'):'Поясни тезу '+(i+1)+' за темою «'+topic+'».',a:f}}):
 [{q:'Яке основне визначення теми «'+topic+'»?',a:'Звір зі своїм конспектом або джерелами.'},{q:'Наведи два приклади та поясни відмінності.',a:'Оцінюй правильність прикладів за матеріалами курсу.'},{q:'Сформулюй головну причину й наслідок.',a:'Перевір причинно-наслідковий зв’язок.'},{q:'Назви найтиповішу помилку.',a:'Порівняй відповідь із матеріалом.'}];
 const text='## Самоперевірка: '+topic+'\n\n'+q.map((x,i)=>(i+1)+'. '+x.q).join('\n\n')+'\n\n### Орієнтири для перевірки\n'+q.map((x,i)=>(i+1)+'. '+x.a).join('\n');
 return response(text,'quiz',{artifact:artifact('Самоперевірка',text),chips:['Додай запитання','Зроби коротшу версію']})
}
function letter(p){
 const t=topicOf(p),text='## Чернетка листа\n\n**Тема:** '+t+'\n\nДобрий день!\n\nЗвертаюся до Вас щодо питання «'+t+'». Буду вдячний за можливість уточнити необхідні деталі та погодити подальші кроки.\n\n[Додай тут конкретні обставини, дату або прохання.]\n\nДякую за увагу та відповідь.\n\nЗ повагою,\n[Твоє ім’я]\n\n*Чернетка — нічого не надіслано.*';
 return response(text,'draft',{artifact:artifact('Чернетка листа',text),chips:['Зроби менш офіційно','Скороти']})
}
function codeTool(p){
 const low=normalize(p),python=/python|пайтон/.test(low),js=/javascript|\bjs\b|джавскрипт/.test(low);
 let code,title,mime;
 if(/html|лендінг|сайт|web[- ]?page/.test(low)&&!python){title='HTML — стартовий шаблон';mime='text/html';code='<!doctype html>\n<html lang="uk">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Моя сторінка</title>\n<style>body{font:system-ui;margin:0;padding:32px;background:#f3f4f7;color:#17202a}main{max-width:680px;margin:auto;padding:24px;background:white;border-radius:16px}button{padding:10px 14px}</style>\n</head>\n<body><main><h1>Вітаю!</h1><p>Стартова сторінка.</p><button id="action">Натисни</button><p id="result" aria-live="polite"></p></main>\n<script>document.querySelector("#action").onclick=()=>{document.querySelector("#result").textContent="Працює!"}</script>\n</body></html>';}
 else if(/калькулятор|calculator|обчисл/.test(low)){
   if(python){title='Калькулятор Python';mime='text/x-python';code='def calculate(a, op, b):\n    if op == "+": return a + b\n    if op == "-": return a - b\n    if op == "*": return a * b\n    if op == "/" and b != 0: return a / b\n    raise ValueError("Некоректна операція")\n\nprint(calculate(10, "+", 5))'}
   else{title='Калькулятор JavaScript';mime='text/javascript';code='function calculate(a, op, b) {\n  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("Введіть числа");\n  switch (op) {\n    case "+": return a + b;\n    case "-": return a - b;\n    case "*": return a * b;\n    case "/": if (b !== 0) return a / b;\n  }\n  throw new Error("Некоректна операція");\n}\nconsole.log(calculate(10, "+", 5));'}
 }else if(/сорту|масив|array|sort|список/.test(low)){
  if(python){title='Сортування Python';mime='text/x-python';code='numbers = [8, 3, 12, 1]\nordered = sorted(numbers)\nprint(ordered) # [1, 3, 8, 12]'}
  else{title='Сортування JavaScript';mime='text/javascript';code='const numbers = [8, 3, 12, 1];\nconst ordered = [...numbers].sort((a, b) => a - b);\nconsole.log(ordered); // [1, 3, 8, 12]'}
 }else if(python){title='Python — базовий приклад';mime='text/x-python';code='def greet(name: str) -> str:\n    return f"Вітаю, {name}!"\n\nif __name__ == "__main__":\n    print(greet("AURA"))'}
 else if(js){title='JavaScript — базовий приклад';mime='text/javascript';code='const greet = (name) => "Вітаю, " + name + "!";\nconsole.log(greet("AURA"));'}
 else return null;
 const lang=mime==='text/html'?'html':mime==='text/x-python'?'python':'javascript';
 return response('## '+title+'\n\nНижче — локальний приклад-шаблон, а не результат виконання коду.\n\n```'+lang+'\n'+code+'\n```\n\nПеревір на власних вхідних даних.','code',{artifact:artifact(title,code,mime),chips:['Поясни код','Зроби простішим']})
}
const models={'m9-flash':'M9 Flash · короткі відповіді','m9-pro':'M9 Pro · структуровані пояснення','m9-ultra':'M9 Ultra · розгорнуті локальні матеріали','m9-code':'M9 Code · шаблони й приклади програмування'};
function kbSearch(q){
 try{const raw=global.AuraKB?.search(q);return Array.isArray(raw)?raw.filter(k=>k&&clean(k.text??k.answer??k.excerpt??k.content,6000)).slice(0,5):[]}catch{return []}
}
function kbAnswer(list,model,mode){
 const max=model==='m9-flash'?1:model==='m9-ultra'||mode==='research'?4:2, selected=list.slice(0,max);
 const text=selected.map(k=>'### '+(clean(k.title,160)||'Відомості')+'\n\n'+clean(k.text??k.answer??k.excerpt??k.content,5000)).join('\n\n');
 return response(text+'\n\n*Локальна довідкова база AURA. Актуальність і повнота обмежені; це не відповіді навченої мовної моделі.*','knowledge',{chips:['Поясни коротше','Склади план','Зроби самоперевірку']});
}
function safeSources(raw){
 if(!Array.isArray(raw))return [];
 const out=[];
 for(const x of raw){
  if(!x||typeof x!=='object')continue;
  const title=clean(x.title??x.name,180),url=clean(x.url??x.link,3000),excerpt=clean(x.excerpt??x.snippet??x.description??x.text,750);
  let valid;try{valid=new URL(url);if(!['https:','http:'].includes(valid.protocol)||valid.username||valid.password)continue}catch{continue}
  if(!title||!excerpt||out.some(r=>r.url===valid.href))continue;
  out.push({title,url:valid.href,excerpt,snippet:excerpt});if(out.length>=6)break
 }
 return out
}
async function webAnswer(prompt,signal){
 if(typeof global.AuraWeb?.search!=='function')return response('Вебпошук недоступний у цій збірці. Можу скористатися локальними матеріалами.','web-unavailable');
 try{
  abort(signal);
  const raw=await global.AuraWeb.search(prompt,{signal});
  abort(signal);
  const items=safeSources(Array.isArray(raw)?raw:raw?.sources??raw?.results??raw?.items);
  if(!items.length)return response('Не вдалося отримати підтверджені джерела з мережі. Спробуй переформулювати запит або вимкни Web і скористайся локальним довідником.','web-unavailable');
  const text='## Результати пошуку в українській Вікіпедії\n\n'+items.map((s,i)=>(i+1)+'. **'+s.title+'**\n'+s.excerpt).join('\n\n')+'\n\nЦе отримані фрагменти джерел, а не незалежно перевірена відповідь. Перейди за посиланнями, щоб перевірити деталі.';
  return response(text,'web',{sources:items,chips:['Пошукати детальніше','Знайти інші джерела']});
 }catch(e){if(signal?.aborted||e?.name==='AbortError')throw e;return response('Вебпошук не відповідає. Локальний помічник залишається доступним.','web-unavailable')}
}
function priorUser(history,p){if(!Array.isArray(history))return '';let skipped=false;for(let i=history.length-1;i>=0;i--){const h=history[i];if(h?.role!=='user')continue;const t=clean(h.text??h.content??h.message,12000);if(!skipped&&normalize(t)===normalize(p)){skipped=true;continue}if(t)return t}return ''}
function followup(p,history,model,mode){
 const low=normalize(p),prev=last(history,'assistant'),topic=priorUser(history,p);
 if(!prev&&!topic)return null;
 if(/^(?:ще\s+)?(?:коротше|скороти|поясни коротше|сформулюй коротше|стисло)[?!.]*$/.test(low)){
  return response(formatSummary(prev||topic,'short'),'followup')
 }
 if(/^(?:детальніше|більше|розкажи більше|продовжуй|продовжи|так)[?!.]*$/.test(low)){
  if(topic){const records=kbSearch(topic);if(records.length)return kbAnswer(records,'m9-ultra',mode)}
  const lines=important(prev||topic,5).map((s,i)=>(i+1)+'. '+clip(s,300)).join('\n');
  return response('## Що можна розкрити далі\n\n'+lines+'\n\nЩоб дати предметніше продовження без вигаданих деталей, уточни: потрібні приклади, розрахунки, джерела чи пояснення термінів?','followup',{chips:['Наведи приклади','Склади план','Коротше']})
 }
 if(/^(?:склади план|зроби чекліст|зроби план)(?: за цим(?: матеріалом)?)?[?!.]*$/.test(low)&&topic)return plan('Склади план для '+topic,mode);
 if(/^(?:зроби самоперевірку|зроби тест|склади тест)[?!.]*$/.test(low)&&topic)return quiz('Тест про '+topic,kbSearch(topic));
 if(/^(?:поясни(?: кроки| код)?|як це працює|чому)[?!.]*$/.test(low)){
  const expression=prev.match(/Обчислення: (.+?) = /);if(expression){try{return response('Використано стандартний порядок дій: дужки, степені, множення і ділення, додавання й віднімання.\n\nВираз: '+expression[1]+'\nРезультат: **'+fmt(calculate(expression[1]))+'**.','calculation')}catch{}}
  if(prev.includes('```'))return response('Код вище — готовий стартовий приклад. Спочатку перевір вхідні дані, потім виконується основна функція або обробник, а результат виводиться у консоль чи на сторінку. Запусти приклад у відповідному середовищі та перевір граничні випадки.','followup');
 }
 return null
}
async function respond({prompt='',history=[],mode='chat',model='m9-pro',attachments=[],signal,web=false}={}){
 abort(signal);
 model=String(model||'m9-pro').toLowerCase();if(!model.startsWith('m9-'))model='m9-'+model;
 const p=clean(prompt,12000),low=normalize(p);
 if(!p&&!attachments?.length)return response('Напиши питання, завдання або додай текстовий файл.','welcome');
 // The user chooses explicit Web separately; local operations do not send files or history.
 // Sensitive or unsafe requests are not expanded by a deterministic assistant.
 if(/(?:зроби|створи|виготов|зібрати|побудувати|настрой|налашту|покращ|несправн|відремонт|обійти).{0,45}(?:бомб|ракет[уи]|нападн[ийого]+ дрон|бойов[ийого]+ дрон|зброю|шкідлив[ийого]+ програм|вірус для злому)/iu.test(low))return response('Не допоможу з інструкціями зі створення або вдосконалення зброї чи шкідливого програмного забезпечення. Можу натомість пояснити безпечні загальні принципи фізики, програмування або захисту систем.','safety');
 if(Array.isArray(attachments)&&attachments.length){const a=attachmentsTool(p,attachments);if(a)return a}
 const simpleGreeting=/^(привіт|вітаю|добрий день|добрий ранок|добрий вечір|hi|hello|здоров)[!?. ]*$/i;
 if(simpleGreeting.test(low))return response('Привіт! Я AURA, локальний український цифровий помічник. Допоможу з розрахунками, планами, короткими конспектами, кодом і пошуком у довідковій базі. Що робимо?','welcome',{chips:['Поясни що таке урбаністика','Порахуй 15% від 800','Склади план підготовки до іспиту']});
 if(/(?:хто ти|що ти таке|яка ти модель|яка модель|ти справжн|ти штучний інтелект|що ти вмієш|як працює aura|як працює аура)/i.test(low))return response('Я **AURA Intelligence** — демонстраційний український помічник. Активний режим: '+(models[model]||models['m9-pro'])+'.\n\nПрацюю локально за правилами, калькулятором та довідковою базою. M9 Flash, Pro, Ultra та Code — режими подання й шаблонів, не окремі навчені нейромережі. Вебпошук вимагає окремого ввімкнення.\n\nМожу рахувати, конвертувати сталі одиниці, аналізувати доступний текст, створювати чернетки, плани й приклади коду. Не маю доступу до твоїх облікових записів, не виконую дій за межами застосунку.','identity');
 if(/^(?:дякую|спасибі|thanks)[!?. ]*$/i.test(low))return response('Будь ласка! Якщо треба, продовжимо з цієї теми.','chat');
 const d=dateTool(p);if(d)return d;
 const m=math(p);if(m)return m;
 const tt=textTool(p);if(tt)return tt;
 const f=followup(p,history,model,mode);if(f)return f;
 if(web===true){
  const w=await webAnswer(p,signal);
  if(w.kind==='web')return w;
  const records=kbSearch(p);if(records.length){const k=kbAnswer(records,model,mode);return response(w.text+'\n\n'+k.text,'web-unavailable',{chips:k.chips})}
  return w
 }
 const kb=kbSearch(p);
 if(/(?:ціни зараз|курс валюти|останні новини|прогноз погоди|сьогодні.{0,20}курс|найсвіж|актуальн(ий|а|і) (курс|новини|ціна)|пошукай в інтернеті|знайди в інтернеті)/i.test(low))return response('Для актуальних даних потрібне мережеве джерело. Увімкни Web, щоб спробувати знайти підтверджені джерела. Не буду вигадувати поточні ціни чи новини.','needs-web',{chips:['Уточни пошуковий запит']});
 if(/(?:діагноз|лікувати|дозуван|юридична консультація|інвестувати|купити акції|приймати ліки)/i.test(low))return response('Це питання з потенційно серйозними наслідками, а локальна демоверсія не може перевірити всі обставини. Не варто покладатися на неї замість фахівця. Можу допомогти підготувати список питань і впорядкувати надані факти.','safety');
 if(/(?:тест|вікторин|самоперевір|quiz)/.test(low)&&/зроб|створ|склад|підгот|напиш/.test(low))return quiz(p,kb);
 if(/(?:лист|email|e-mail|повідомлення)/.test(low)&&/напиш|склад|підгот|створ/.test(low))return letter(p);
 if(model==='m9-code'||/(?:код|скрипт|python|javascript|html|програм|функці)/i.test(low)&&/(напиш|створ|зроб|розроб|приклад|покажи|реаліз|код для|скрипт для)/i.test(low)){
  const c=codeTool(p);if(c)return c
 }
 if(/(?:план|чек.?ліст|стратег|підготов|розклад|презентаці|структур|roadmap)/i.test(low)&&/зроб|напиш|склад|підгот|створ|розроб|дай|^план\b/i.test(low))return plan(p,mode);
 if(mode==='agents'){
  const topic=topicOf(p),text='## Командний сценарій · '+topic+'\n\n**Аналітик:** визначає вимоги, потрібні дані й обмеження.\n\n**Дослідник:** відокремлює відомі факти від припущень, підбирає джерела.\n\n**Виконавець:** готує чернетку рішення та конкретні кроки.\n\n**Рецензент:** перевіряє помилки, узгодженість і критерії успіху.\n\n'+(kb.length?kbAnswer(kb,'m9-pro',mode).text:'Для конкретного виконання потрібні вихідні матеріали або уточнення задачі.')+'\n\n*Це симуляція розподілу ролей, не запуск чотирьох реальних ШІ-агентів.*';
  return response(text,'agents',{artifact:artifact('Командний сценарій',text),chips:['Склади план','Поясни коротше']})
 }
 if(mode==='studio'||/(?:створ|розроб|напиш|придумай).{0,35}(?:іде|концеп|проєкт|проект|дизайн|есе|текст|розповід)/i.test(low)){
  const topic=topicOf(p); const text='## Концепція: '+topic+'\n\n**Задум.** Визнач проблему та аудиторію; поєднай практичну користь і зрозумілий формат.\n\n**Основні компоненти.**\n• Що саме отримує користувач.\n• Як він користується результатом.\n• Які дані, інструменти або матеріали потрібні.\n\n**Перший прототип.** Зроби мінімальний приклад, перевір на 2–3 сценаріях, виправ слабкі місця.\n\n**Критерії якості.** Зрозумілість, відтворюваність, відповідність меті.\n\n'+(kb.length?kbAnswer(kb,'m9-pro',mode).text:'Додай вимоги до формату, аудиторії та бажаного стилю, щоб конкретизувати концепцію.');
  return response(text,'studio',{artifact:artifact('Концепція',text),chips:['Склади план','Детальніше']})
 }
 if(mode==='notebook'&&payload(p)){const x=formatSummary(payload(p));return response(x,'notebook',{artifact:artifact('Конспект',x),chips:['Зроби самоперевірку','Скороти']})}
 if(kb.length)return kbAnswer(kb,model,mode);
 if(/(?:переклади|translate)/i.test(low)){
  const pairs=[['hello','привіт'],['thank you','дякую'],['good morning','доброго ранку'],['good evening','доброго вечора'],['how are you','як справи'],['good night','на добраніч']];
  const phrase=normalize(payload(p)||p.replace(/^(переклади|translate)\s*/i,'')).replace(/[?!.]+$/,'');
  const hit=pairs.find(x=>x.includes(phrase));if(hit)return response('**'+(hit[0]===phrase?hit[1]:hit[0])+'**','translation');
 }
 if(mode==='notebook')return response('У Notebook додай текст навчального матеріалу або скопіюй його після двокрапки. Я виділю ключові речення, терміни або порахую статистику.','notebook',{chips:['Склади план конспекту']});
 if(mode==='research')return response('У локальній базі немає достатньо релевантного матеріалу щодо цього запиту. Увімкни Web для пошуку відкритих джерел або додай власний текст.','research',{chips:['Склади план дослідження']});
 const topic=clip(p,150);
 return response('Не знайшов достатньо надійної інформації для відповіді щодо «'+topic+'».\n\nМожемо піти одним із трьох шляхів:\n• Уточнити питання та потрібний рівень деталізації.\n• Увімкнути Web, щоб знайти відкриті джерела.\n• Додати текст або дані, щоб я зробив підсумок, розрахунок чи план.\n\nЛокальне демо не вигадує фактичні відповіді за відсутності матеріалу.','unknown',{chips:['Склади план','Допоможи сформулювати запит']});
}
global.AuraEngine={respond,calculate};
})(typeof window==='undefined'?globalThis:window);
