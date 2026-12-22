'use strict';
const assert=require('node:assert/strict');global.window={};require('./knowledge.js');const K=window.AuraKB;
assert(K.entries.length>=100);assert.equal(new Set(K.entries.map(x=>x.id)).size,K.entries.length);
for(const x of K.entries){assert(x.title&&x.category&&x.text.length>150&&x.aliases.length&&x.tags.length);if(x.category==='Orvia · концепт')assert(/вигадан|концепт/.test(x.text),x.title)}
const qs=[
['Що таке урбаністика?','Урбаністика'],['що таке ГІС','ГІС'],['QGIS','ГІС'],['густота населення','Густота'],['Як порахувати густоту населення?','Густота'],
['Що таке карст?','Карст'],['геоморфологія','Геоморфологія'],['флювіальні форми','Ерозія'],['морена','Льодовикові'],['бархан','Еолові'],
['Львів','Львів'],['Розкажи про Одесу','Одеса'],['Kyiv','Київ'],['Дніпро місто','Дніпро:'],['річка Дніпро','Річка Дніпро'],['українські карпати','Українські Карпати'],
['Демографічний перехід','Демографічний'],['агломерація','Урбанізація'],['Республіка Корея','Республіка Корея'],['South Korea','Республіка Корея'],['карибські острови','Карибський'],
['тролейбуси з автономним ходом','Тролейбус'],['imc','Тролейбус'],['LRT','Легкорейковий'],['метрполітен','Метрополітен'],['gtfs','GTFS'],['інтервал руху','Інтервал'],['вартість життєвого циклу','Вартість'],
['відсотки','Відсотки'],['медіана','Медіана'],['standard deviation','Дисперсія'],['linear equation','Лінійне'],['фотосинтез','Фотосинтез'],['plate tectonics','Тектоніка'],
['незалежність України','Незалежність'],['Київська Русь','Київська Русь'],['унр','Українська Народна Республіка'],
['штучний інтелект','Штучний інтелект'],['що таке галюцинації ШІ','Галюцинації'],['як працює PWA','PWA'],['що таке API','API'],['GitHub','Git'],['RAG','RAG'],
['present perfect','Англійська: Past'],['мовні сім’ї','Лінгвістична'],['академічна доброчесність','Академічна'],['інтервальне повторення','Активне'],
['ORVIA','Orvia'],['Аура Intelligence','AURA Intelligence'],['Meridian 9','Meridian 9:'],['Meridian 9 Nano','Meridian 9 Nano'],['меридіан 9 ультра','Meridian 9 Pro'],['AURA Studio','AURA Studio'],['AURA Research','AURA Research'],['Історія AURA','Історія AURA']
];
for(const[q,prefix]of qs){const result=K.search(q);assert(result.length&&result[0].title.startsWith(prefix),q+': '+result.map(x=>x.title));for(let i=1;i<result.length;i++)assert(result[i].score<=result[i-1].score);console.log(q,'→',result[0].title)}
for(const q of ['','що таке','urob','хто переміг учора у матчі','скільки зараз коштує таксі у Львові','квантова заплутаність','дайте розклад найближчих кінопоказів','де купити синій папір','результати засідання ради сьогодні'])assert.equal(K.search(q).length,0,q);
console.log('PASS',K.entries.length,'entries; '+qs.length+' bilingual, Ukrainian, inflected, typo and fictional canon lookups, 9 unknowns.');
