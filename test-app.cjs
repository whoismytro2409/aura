const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
class Node {
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.dataset={};this.style={};this.handlers={};this.attrs={};this.hidden=false;this.value='';this.scrollHeight=100;this.scrollTop=0;this.clientHeight=100;this._text='';this._classes=new Set();this.classList={toggle:(k,v)=>{if(v===undefined)v=!this._classes.has(k);if(v)this._classes.add(k);else this._classes.delete(k);return v;},add:(...v)=>v.forEach(k=>this._classes.add(k)),remove:(...v)=>v.forEach(k=>this._classes.delete(k)),contains:k=>this._classes.has(k)};}
 get childNodes(){return this.children;}
 set className(v){this._classes=new Set(String(v).split(/\s+/));}get className(){return [...this._classes].join(' ');}
 get textContent(){return this._text+this.children.map(n=>n.textContent||'').join('');}set textContent(v){this._text=String(v);this.children=[];}
 append(...nodes){for(let n of nodes){this.children.push(n);n.parentElement=this;}}
 prepend(n){this.children.unshift(n);n.parentElement=this;}
 setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
 addEventListener(k,f){(this.handlers[k]??=[]).push(f);}
 trigger(k,e={}){for(let f of this.handlers[k]||[])f({target:this,preventDefault(){},...e});}
 focus(){}click(){this.trigger('click');}
 find(test){for(let n of this.children){if(test(n))return n;if(n.find){let k=n.find(test);if(k)return k;}}return null;}
 querySelector(s){if(s.startsWith('.'))return this.find(n=>n.classList?.contains(s.slice(1)));if(s==='[data-working-status]')return this.find(n=>n.dataset?.workingStatus);if(s.startsWith('[data-aura-action=')){let a=s.match(/"([^"]+)"/)[1];return this.find(n=>n.dataset?.auraAction===a);}return null;}
 closest(s){if(s==='button')return this.tagName==='BUTTON'?this:null;return null;}
 remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);}
 showModal(){this.open=true;}close(){this.open=false;}
}
const nodes={},doc=new Node('document');
doc.getElementById=id=>{if(!nodes[id]){nodes[id]=new Node(id==='prompt'?'textarea':id.includes('btn')?'button':'div');nodes[id].id=id;}return nodes[id];};
doc.createElement=tag=>new Node(tag);doc.createTextNode=s=>{let n=new Node('text');n.textContent=s;return n;};doc.querySelectorAll=()=>[];
doc.body=new Node('body');doc.documentElement=new Node('html');doc.execCommand=()=>true;
const memory={},calls=[];
let deferMode=false,resolver=null,aborted=false;
const win={localStorage:{getItem:k=>memory[k]??null,setItem:(k,v)=>memory[k]=String(v)},matchMedia:()=>({matches:true,addEventListener(){}}),prompt:()=> 'Нова назва',confirm:()=>true,navigator:{clipboard:{writeText:async ()=>{}}},AuraEngine:{respond:async req=>{calls.push(req);if(deferMode)return new Promise((r,j)=>{resolver=r;req.signal.addEventListener('abort',()=>{aborted=true;j(Error('abort'));});});return {text:'**Відповідь**\n- Пункт\n<svg onload=alert(1)>',sources:[{url:'https://example.com',title:'Джерело'},{url:'javascript:alert(1)',title:'bad'}],artifact:{name:'test.txt',mime:'text/plain',content:'example'},chips:['Наступний запит']};}}};
const ctx=vm.createContext({window:win,URL,AbortController,Blob,Date,Math,JSON,Promise,setTimeout,clearTimeout,cancelAnimationFrame(){}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'app.js'),'utf8'),ctx);
const A=win.AuraApp, app=A.mount(doc),wait=ms=>new Promise(r=>setTimeout(r,ms));
const get=id=>doc.getElementById(id),trigger=(target,action,details={})=>{const b=new Node('button');b.dataset.auraAction=action;Object.assign(b.dataset,details);doc.trigger('click',{target:b});};
(async()=>{
 assert(app);assert.equal(A.safeUrl('javascript:alert(1)'),null);assert(A.safeUrl('https://example.com'));assert.equal(A.cleanSource({url:'file:///etc/passwd'}),null);
 assert(A.cleanAttachments([{name:'ok.txt',text:'abc'}]).length===1);assert.equal(A.titleFor('  hello\nworld '),'hello world');
 get('prompt').value='Поясни урбаністику';app.send();assert.equal(app.state.chats.length,1);await wait(200);
 let c=app.state.chats[0];assert.equal(c.messages.length,2);assert.equal(c.messages[1].sources.length,1);assert.equal(calls[0].web,false);assert.equal(calls[0].model,'m9-flash');assert.equal(calls[0].history.length,0);assert(c.messages[1].content.includes('<svg'));
 let rendered=get('messages');assert(rendered.textContent.includes('<svg onload=alert(1)>'));assert.equal(rendered.find(n=>n.tagName==='SVG'),null);
 get('prompt').value='Продовжуй';app.send();await wait(200);assert.equal(c.messages.length,4);assert.equal(calls[1].history.length,2);
 trigger(doc,'up',{mid:c.messages.at(-1).id});assert.equal(c.messages.at(-1).feedback,'up');
 let old=c.messages.at(-1).id;trigger(doc,'regenerate',{mid:old});await wait(200);assert.equal(c.messages.length,4);assert.notEqual(c.messages.at(-1).id,old);assert.equal(calls[2].history.length,2);
 get('web-toggle').trigger('click');get('prompt').value='Запит до пошуку';app.send();await wait(200);assert(calls.at(-1).web);
 await app.readFiles([{name:'note.txt',type:'text/plain',size:3,text:async()=> 'abc'}]);get('prompt').value='Підсумуй';app.send();await wait(200);assert.equal(calls.at(-1).attachments[0].text,'abc');
 deferMode=true;get('prompt').value='Зупини мене';app.send();await wait(150);assert(resolver);assert(app.stop());assert(aborted);assert(c.messages.at(-1).stopped);let n=c.messages.length;resolver({text:'не з’явиться'});await wait(70);assert.equal(c.messages.length,n);assert(!c.messages.at(-1).content.includes('не з’явиться'));
 deferMode=false;app.newChat();assert.equal(app.state.active,null);app.openChat(c.id);assert.equal(app.state.active,c.id);trigger(doc,'rename',{cid:c.id});assert.equal(c.title,'Нова назва');trigger(doc,'pin',{cid:c.id});assert(c.pinned);
 assert(JSON.parse(memory.AURA_INTELLIGENCE_V1).chats[0].pinned);
 get('clear-history').trigger('click');assert.equal(app.state.chats.length,0);assert.equal(JSON.parse(memory.AURA_INTELLIGENCE_V1).chats.length,0);
 console.log('PASS: mount + chat, safe rendering/URLs, history, feedback, regeneration, explicit web consent, attachment transfer, cancellation, rename/pin, persistence and clear history.');
 // Stop transient toast timer from prolonging suite.
})().catch(e=>{console.error(e);process.exitCode=1;});
