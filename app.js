const $=s=>document.querySelector(s),V=$('#view');
const status=t=>$('#status').textContent=t;
let S={chats:[],memory:[],rules:[],tools:[],model:''},cur,engine,busy=false,db,ready=false;
function el(tag,text,fn,cls){const e=document.createElement(tag);e.textContent=text||'';if(fn)e.onclick=()=>Promise.resolve(fn()).catch(fail);if(cls)e.className=cls;return e}
function fail(e){console.error(e);busy=false;status('Errore: '+(e.message||e))}
const idb=r=>new Promise((y,n)=>{r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error)});
const store=m=>db.transaction('s',m).objectStore('s');
async function save(){if(ready)try{await idb(store('readwrite').put(S,'state'))}catch(e){fail(e)}}
function chat(){let c=S.chats.find(c=>c.id===cur);if(!c){c={id:Date.now(),title:'Nuova chat',msgs:[],summary:'',done:0};S.chats.unshift(c);cur=c.id}return c}
function history(){$('#hist').replaceChildren(...S.chats.map(c=>{const d=el('div','',null,'row');d.append(el('button',c.title,()=>{cur=c.id;show()}),el('button','×',()=>{if(confirm('Eliminare la chat?')){S.chats=S.chats.filter(x=>x!==c);save();history();show()}}));return d}))}
function show(){$('#bar').style.display='flex';const c=S.chats.find(c=>c.id===cur);V.replaceChildren();
 if(!c||!c.msgs.length){V.append(el('p','Carica il modello, poi scrivimi. Tutto resta su questo iPad.',null,'m'));return}
 for(const m of c.msgs){V.append(el('div',m.content,null,'m '+m.role));if(m.role==='assistant'){const r=el('div','',null,'m row');
  r.append(el('button',m.vote===1?'👍 ✓':'👍',()=>{m.vote=1;save();show()}),el('button',m.vote===-1?'👎 ✓':'👎',()=>{m.vote=-1;m.note=prompt('Cosa non andava?')||'';save();show()}),el('button','Leggi',()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(m.content);u.lang='it-IT';speechSynthesis.speak(u)}));V.append(r)}}
 V.scrollTop=V.scrollHeight}
async function ask(messages,max=700,onText){if(!engine)throw Error('Carica prima il modello (Impostazioni).');if(busy)throw Error('Sto già rispondendo, attendi.');busy=true;
 try{const stream=await engine.chat.completions.create({messages,temperature:.6,max_tokens:max,stream:true,...(S.model.startsWith('Qwen3')?{extra_body:{enable_thinking:false}}:{})});let t='';
 for await(const p of stream){t+=p.choices[0]?.delta?.content||'';onText?.(t)}return t}finally{busy=false}}
const system=c=>['Sei un assistente personale. Rispondi in italiano, con precisione. Se non sai una cosa, dillo. Non hai accesso a internet.',...S.rules,'Fatti sull’utente: '+S.memory.join('; '),c.summary&&'Riassunto precedente: '+c.summary].filter(Boolean).join('\n').slice(0,3500);
async function send(){const text=$('#q').value.trim();if(!text)return;if(busy||!engine)throw Error(busy?'Attendi la fine della risposta.':'Carica prima il modello.');
 const c=chat();if(!c.msgs.length)c.title=text.slice(0,24);c.msgs.push({role:'user',content:text.slice(0,4000)});$('#q').value='';save();history();show();
 let n=0,from=c.msgs.length;while(from>c.done&&n+c.msgs[from-1].content.length<5000){n+=c.msgs[--from].content.length}
 if(from===c.msgs.length)from--;
 if(from>c.done){status('Riassumo i messaggi precedenti…');c.summary=await ask([{role:'user',content:'Riassumi in massimo 100 parole:\n'+(c.summary+'\n'+c.msgs.slice(c.done,from).map(m=>m.role+': '+m.content).join('\n')).slice(-5000)}],220);c.done=from}
 const out=el('div','…',null,'m');V.append(out);status('Sto scrivendo…');
 const a=await ask([{role:'system',content:system(c)},...c.msgs.slice(from).map(({role,content})=>({role,content}))],800,t=>{out.textContent=t;V.scrollTop=V.scrollHeight});
 c.msgs.push({role:'assistant',content:a});await save();status('Pronto: '+S.model);if(cur===c.id&&out.isConnected)show()}
function page(title){$('#bar').style.display='none';V.replaceChildren(el('h2',title))}
function memory(){page('Memoria e istruzioni');
 for(const[key,label]of[['memory','Cosa so di te (una riga per fatto)'],['rules','Istruzioni (una per riga)']]){const t=el('textarea','',null,'big');t.value=S[key].join('\n');V.append(el('p',label),t,el('button','Salva',async()=>{S[key]=t.value.split('\n').filter(x=>x.trim());await save();status('Salvato')}))}
 V.append(el('h3','Miglioramento'),el('button','Analizza la chat aperta',improve,'go'))}
async function improve(){const c=S.chats.find(c=>c.id===cur);if(!c?.msgs.length)throw Error('Apri prima una chat con messaggi.');status('Analizzo…');
 const log=c.msgs.map(m=>m.role+': '+m.content+(m.vote===-1?' [VALUTATA MALE: '+m.note+']':'')).join('\n').slice(-5000);
 const r=await ask([{role:'user',content:'Analizza la conversazione. Proponi al massimo 5 righe. Scrivi "M: fatto" per preferenze o fatti detti dall’utente, "I: istruzione" per evitare errori. Niente altro.\n\n'+log}],300);
 const found=r.split('\n').map(x=>x.match(/^\W*([MI]):\s*(.+)/)).filter(Boolean);
 for(const[,k,v]of found){const d=el('div','',null,'row');const key=k==='M'?'memory':'rules';d.append(el('span',(k==='M'?'Ricordare: ':'Istruzione: ')+v),el('button','Approva',()=>{S[key].push(v);save();d.replaceChildren(el('span','Aggiunta: '+v))}),el('button','Scarta',()=>d.remove()));V.append(d)}
 status(found.length?'Controlla le proposte in fondo':'Nessuna proposta')}
function tools(){page('Strumenti');const t=el('input');t.placeholder='Es. contatore con pulsanti + e -';
 V.append(t,el('button','Crea',()=>generate(t.value),'go'));
 for(const x of S.tools){const d=el('div','',null,'row');d.append(el('b',x.name),el('button','Apri o modifica',()=>editor(x)),el('button','Elimina',()=>{if(confirm('Eliminare?')){S.tools=S.tools.filter(y=>y!==x);save();tools()}}));V.append(d)}}
async function generate(req,old){if(!req.trim())return;status('Genero il codice, può richiedere qualche minuto…');
 const r=await ask([{role:'user',content:'Scrivi un file HTML completo, breve, con CSS e JavaScript interni, senza librerie esterne. Solo codice.\n'+(old?'Modifica questo file:\n'+old.html+'\nModifica: ':'Strumento: ')+req}],1800,t=>status('Genero… '+t.length+' caratteri'));
 const html=(r.match(/```(?:html)?\s*([\s\S]*?)```/)?.[1]||r).trim();if(!/<\/html>|<\/script>|<\/body>/i.test(html))throw Error('Codice incompleto: chiedi uno strumento più semplice.');
 editor({id:old?.id||Date.now(),name:old?.name||req.slice(0,40),html});status('Prova lo strumento, poi salvalo.')}
function editor(x){page(x.name);const code=el('textarea',x.html,null,'big'),f=el('iframe'),ch=el('input');ch.placeholder='Modifica da chiedere all’AI';
 f.sandbox='allow-scripts';const run=()=>f.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\'">'+code.value;
 const r=el('div','',null,'row');r.append(el('button','Esegui',run,'go'),el('button','Salva',async()=>{if(code.value.length>100000)throw Error('File troppo grande');x.html=code.value;const i=S.tools.findIndex(y=>y.id===x.id);i<0?S.tools.push(x):S.tools[i]=x;await save();status('Salvato')}),el('button','Chiedi modifica',()=>{if(code.value.length>5000)throw Error('Troppo lungo per il modello: modifica a mano.');return generate(ch.value,{...x,html:code.value})}),ch);
 V.append(r,f,code);run()}
const CHAIN=['Qwen2.5-1.5B','Llama-3.2-1B','Qwen2.5-0.5B'];
async function lib(){return import('https://esm.run/@mlc-ai/web-llm@0.2.89')}
async function models(){if(!navigator.gpu)throw Error('WebGPU non disponibile: aggiorna a iPadOS 26 o successivo.');const a=await navigator.gpu.requestAdapter();if(!a)throw Error('GPU non accessibile');
 const w=await lib(),f16=a.features.has('shader-f16');
 return{w,list:w.prebuiltAppConfig.model_list.filter(m=>m.vram_required_MB<=2600&&!/embed|vision|-VL|SmolVLM/i.test(m.model_id)&&(f16||!m.required_features?.includes('shader-f16'))),f16}}
async function load(choice){if(busy)throw Error('Attendi.');busy=true;try{status('Preparo il modello…');const{w,list,f16}=await models();
 const auto=CHAIN.map(p=>list.find(m=>m.model_id.startsWith(p+'-Instruct-q4'+(f16?'f16':'f32')))?.model_id).filter(Boolean);
 let queue=choice?[choice]:auto;const crashed=localStorage.loading;if(!choice&&crashed){const i=auto.indexOf(crashed);queue=auto.slice(i+1);if(!queue.length)queue=auto.slice(-1)}
 await navigator.storage?.persist?.();if(engine){await engine.unload();engine=null}
 for(const id of queue){try{localStorage.loading=id;const wk=new Worker('worker.js',{type:'module'});
   try{engine=await w.CreateWebWorkerMLCEngine(wk,id,{initProgressCallback:p=>status(p.text)})}catch(e){wk.terminate();throw e}
   delete localStorage.loading;S.model=id;await save();status('Pronto: '+id);return}catch(e){delete localStorage.loading;console.warn(e);status(id+' non caricato: '+e.message)}}
 throw Error('Nessun modello caricato. Chiudi le altre app, controlla lo spazio e riprova.')}finally{busy=false}}
async function settings(){page('Impostazioni');const sel=el('select');sel.append(new Option('Automatico (consigliato)',''));
 V.append(sel,el('button','Carica modello',()=>load(sel.value),'go'));
 const est=await navigator.storage?.estimate?.();if(est)V.append(el('p',`Spazio usato ${(est.usage/1e9).toFixed(2)} GB, quota circa ${(est.quota/1e9).toFixed(1)} GB. La RAM libera non è leggibile da Safari.`));
 const file=el('input');file.type='file';file.accept='.json';file.onchange=async()=>{try{const d=JSON.parse(await file.files[0].text());
  const str=a=>Array.isArray(a)&&a.every(x=>typeof x==='string');
  if(!str(d.memory)||!str(d.rules)||!Array.isArray(d.tools)||!d.tools.every(t=>typeof t.html==='string'&&typeof t.name==='string')||!Array.isArray(d.chats)||!d.chats.every(c=>Array.isArray(c.msgs)&&c.msgs.every(m=>typeof m.content==='string'&&['user','assistant'].includes(m.role))))throw Error('File non valido');
  if(confirm('Sostituire tutti i dati attuali?')){S={...d,model:S.model};cur=null;await save();history();status('Importato')}}catch(e){fail(e)}};
 V.append(el('h3','Dati'),el('button','Esporta',async()=>{const f=new File([JSON.stringify(S)],'nido-backup.json',{type:'application/json'});if(navigator.canShare?.({files:[f]}))await navigator.share({files:[f]}).catch(()=>{});else{const a=el('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click()}}),el('p','Importa un backup:'),file);
 try{(await models()).list.forEach(m=>sel.append(new Option(`${m.model_id} (${Math.round(m.vram_required_MB)} MB)`,m.model_id)))}catch(e){fail(e)}}
$('#send').onclick=()=>send().catch(e=>{fail(e);show()});$('#stop').onclick=()=>engine?.interruptGenerate();
$('#new').onclick=()=>{cur=null;show()};$('#mem').onclick=memory;$('#tools').onclick=tools;$('#set').onclick=()=>settings().catch(fail);
(async()=>{const o=indexedDB.open('nido',1);o.onupgradeneeded=()=>o.result.createObjectStore('s');db=await idb(o);S=await idb(store('readonly').get('state'))||S;ready=true;cur=S.chats[0]?.id;history();show();
 if('serviceWorker'in navigator)await navigator.serviceWorker.register('sw.js')})().catch(fail);
