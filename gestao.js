'use strict';
/* =====================================================================================
   GESTÃO DO CONFINAMENTO — lotes, pesagens, insumos, rações, leitura de cocho e relatórios
   O consumo de cada lote vem do realizado no trato (curral a curral), já lançado no app.
   Tudo fica no celular (funciona sem internet) e sobe para a planilha (aba "Gestao").
   ===================================================================================== */
const GK='confinamento-gestao-v1';
let G={it:{},pend:[]};
/* Os dados da gestão ficam no IndexedDB (espaço grande do aparelho). O localStorage (5 MB) é dividido com os outros apps FJK
   do mesmo endereço e enchia; agora fica só como reserva, se o IndexedDB falhar.
   Ao abrir: lê o que estiver no localStorage (versão antiga) e junta com o do IndexedDB, item a item, valendo o mais novo
   (mesma regra da nuvem: ts maior vence); a lista de pendentes de envio é a soma das duas, para nada deixar de subir. */
const GDB=(()=>{let p=null;const abrir=()=>p||(p=new Promise((ok,no)=>{try{const r=indexedDB.open('fjk_tratos',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('bloqueado'));}catch(e){no(e);}}));
  const tx=(m,f)=>abrir().then(db=>new Promise((ok,no)=>{const t=db.transaction('kv',m);const rq=f(t.objectStore('kv'));t.oncomplete=()=>ok(rq&&rq.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error);}));
  /* se o IndexedDB travar (acontece em alguns aparelhos), em 4 s desiste e usa o localStorage */
  const lim=pr=>Promise.race([pr,new Promise((_,no)=>setTimeout(()=>no(new Error('demorou')),4000))]);
  return {get:k=>lim(tx('readonly',st=>st.get(k))),put:(k,v)=>lim(tx('readwrite',st=>st.put(v,k)))};})();
function gLoad(){try{const x=JSON.parse(localStorage.getItem(GK));if(x&&x.it)G=x;}catch(e){}G.it=G.it||{};G.pend=G.pend||[];}
let gProntoIdb=false,gSalvarDepois=false;
/* só grava depois de ler o IndexedDB (senão uma gravação parcial no início poderia sobrescrever os dados guardados) */
var G_VER=1;const G_VER_IGN=new Set(['diag','diagc','ultponto','cfgBalanca','log']);   /* registros automáticos da balança não contam */   /* v558: muda quando os dados mudam (gravou aqui ou chegou da nuvem): as contas pesadas só se refazem nessa hora */
function gSave(){if(!gProntoIdb){gSalvarDepois=true;return;}const v=JSON.stringify(G);
  GDB.put(GK,v).then(()=>{try{localStorage.removeItem(GK);}catch(e){}})
    .catch(()=>{try{localStorage.setItem(GK,v);}catch(e){toast('Memória do celular cheia');}});}
function gJuntar(x){if(!x||!x.it)return false;let mud=false;
  for(const u in x.it){const a=G.it[u],b=x.it[u];if(!b)continue;if(!a||(+b.ts||0)>(+a.ts||0)){G.it[u]=b;mud=true;if(!G_VER_IGN.has(b.tipo))G_VER++;}}
  for(const u of (x.pend||[]))if(!G.pend.includes(u)){G.pend.push(u);mud=true;}
  return mud;}
gLoad();
const G_PRONTO=GDB.get(GK).then(v=>{let x=null;try{x=v?JSON.parse(v):null;}catch(e){}
    const tinhaLS=(()=>{try{return localStorage.getItem(GK)!=null;}catch(e){return false;}})();
    const mud=gJuntar(x);gProntoIdb=true;
    if(mud||tinhaLS||gSalvarDepois)gSave();   // grava a junção no IndexedDB e libera o localStorage
    if(mud){try{ENT_C=null;APC=null;PM_C=null;}catch(e){}try{if(!$('viewGest').hidden&&!gEditando())gRenderManter();}catch(e){}}
  }).catch(()=>{gProntoIdb=true;if(gSalvarDepois)gSave();});

/* ---------- utilidades ---------- */
const gNum=v=>{if(v==null)return NaN;let s=String(v).trim().replace(/\s/g,'').replace(/^R\$/i,'').replace(/%$/,'');if(!s)return NaN;if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');return parseFloat(s);};
const ok=n=>n!=null&&isFinite(n);
const nf=(n,d=0)=>ok(n)?n.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
const rs=(n,d=2)=>ok(n)?'R$ '+nf(n,Math.max(2,d)):'—';
const rsIn=n=>ok(n)?'R$ '+nf(n,2):'';
/* máscara de dinheiro: digita só números, vira R$ 1.234,56 */
/* peso (kg), @ e %: sempre com 2 casas — a vírgula vai aparecendo enquanto digita (igual ao campo de dinheiro) */
const D2SUF=/^(kg|kg\/cab|kg, média por cabeça|@|%|% do PV em MS)$/;
function mascaraD2(el){const dg=el.value.replace(/\D/g,'').replace(/^0+(?=\d)/,'');el.value=dg?nf(+dg/100,2):'';}
const f2=v=>{const n=gNum(v);return ok(n)?nf(n,2):'';};
const vSet=(el,v)=>{if(!el)return;el.value=el.classList&&el.classList.contains('gD2')?(ok(+v)?nf(+v,2):''):vIn(v);};
function mascaraRs(el){const dg=el.value.replace(/\D/g,'').replace(/^0+(?=\d)/,'');el.value=dg?'R$ '+nf(+dg/100,2):'';}
const pc=(n,d=1)=>ok(n)?nf(n,d)+'%':'—';
const vIn=n=>ok(n)?String(+(+n).toFixed(4)).replace('.',','):'';
const dB=k=>k?diaBR(k):'—';
const pD=s=>{const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d);};
const difDias=(a,b)=>Math.round((pD(b)-pD(a))/864e5);
const somaDias=(k,n)=>{const [y,m,d]=k.split('-').map(Number);return diaKey(new Date(y,m-1,d+n));};
const porNome=(a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR',{numeric:true});
const porDia=(a,b)=>a.dia<b.dia?-1:a.dia>b.dia?1:(a.ts||0)-(b.ts||0);
const novoId=p=>p+'-'+((S&&S.aparelho)||'x')+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
/* lista com histórico ({desde,...}): vale o último com data <= dia; antes do primeiro vale o primeiro */
function vig(arr,dia){if(!arr||!arr.length)return null;const s=arr.slice().sort((a,b)=>a.desde<b.desde?-1:a.desde>b.desde?1:0);let r=s[0];for(const x of s){if(x.desde<=dia)r=x;else break;}return r;}
function setHist(arr,desde,obj){const i=arr.findIndex(x=>x.desde===desde);const n=Object.assign({desde},obj);if(i>=0)arr[i]=n;else arr.push(n);arr.sort((a,b)=>a.desde<b.desde?-1:1);}

/* ---------- banco: itens com uid; o mais novo vale ---------- */
/* v519: cada campo guarda quando foi alterado (altK); dois aparelhos mexendo no mesmo item juntam campo a campo (vale o mais novo de cada campo) */
const G_NAOK=new Set(['uid','ts','altK','tsOrd']);
const gChaves=r=>{const o={};if(r)Object.keys(r).forEach(k=>{if(!G_NAOK.has(k))o[k]=JSON.stringify(r[k])});return o};
const gStK=(r,k)=>r?(r.altK?(+r.altK[k]||0):(+r.ts||0)):0;
function gCarimbar(old,x,t){const A=gChaves(old),N=gChaves(x),K=Object.assign({},old&&old.altK?old.altK:{});
  if(old&&!old.altK)Object.keys(A).forEach(k=>K[k]=+old.ts||0);
  new Set([...Object.keys(A),...Object.keys(N)]).forEach(k=>{if(A[k]!==N[k])K[k]=t});x.altK=K}
function gJuntarItem(a,b){const A=gChaves(a),B=gChaves(b),m=JSON.parse(JSON.stringify(b)),K={};let usouA=false;
  new Set([...Object.keys(A),...Object.keys(B)]).forEach(k=>{const ta=gStK(a,k),tb=gStK(b,k);K[k]=Math.max(ta,tb);
    if(ta>tb&&A[k]!==B[k]){usouA=true;if(A[k]===undefined)delete m[k];else m[k]=JSON.parse(A[k])}});
  m.altK=K;m.ts=Math.max(+a.ts||0,+b.ts||0);if(m.tsOrd==null&&a.tsOrd!=null)m.tsOrd=a.tsOrd;
  if(m.del&&Object.keys(K).some(k=>k!=='del'&&K[k]>(K.del||0)))m.del=0;   // alterado depois de apagado: volta a valer
  return {m,usouA}}
function gPut(x){if(!G_VER_IGN.has(x&&x.tipo))G_VER++;ENT_C=null;APC=null;PM_C=null;const old=G.it[x.uid];
  /* movimento de estoque: guarda a ordem em que foi lançado (editar a obs/o fornecedor não pode mudar a ordem do dia e o saldo) */
  if(x.tipo==='estmov'&&!x.tsOrd)x.tsOrd=(old&&(old.tsOrd||old.ts))||Date.now();
  x.ts=Math.max(Date.now(),old?(old.ts||0)+1:0);try{gCarimbar(old,x,x.ts)}catch(e){}G.it[x.uid]=x;if(!G.pend.includes(x.uid))G.pend.push(x.uid);gSave();gAgendar();}
function gDel(uid){const x=G.it[uid];if(!x)return;x.del=1;gPut(x);}
const gTodos=t=>Object.values(G.it).filter(x=>x.tipo===t&&!x.del);
const gPend=()=>G.pend.length;

/* ---------- nuvem ---------- */
let gSinc=false,gTimer=null,gUltPuxa=0;
function gAgendar(){clearTimeout(gTimer);gTimer=setTimeout(()=>gSync(true).catch(()=>{}),2000);if(typeof statusNuvem==='function')statusNuvem();}
async function gSync(puxar){
  if(!apiUrl()||!navigator.onLine||gSinc)return;
  gSinc=true;
  try{
    if(G.pend.length){
      const ids=G.pend.slice(0,300),enviado={};
      const itens=ids.map(u=>{const x=G.it[u];if(x)enviado[u]=x.ts;return x;}).filter(Boolean);
      const j=await postApi({acao:'gestao',itens});
      const okU=new Set(j.uids||[]);
      G.pend=G.pend.filter(u=>!(okU.has(u)&&(!G.it[u]||G.it[u].ts===enviado[u])));gSave();
    }
    if(puxar||Date.now()-gUltPuxa>2*60000){
      gUltPuxa=Date.now();
      const r=await fetch(apiUrl()+'?acao=gestao',{cache:'no-store'});const j=await r.json();
      if(j&&j.ok&&Array.isArray(j.itens)){let mud=false;try{marcarAtualiz();}catch(e){}
        j.itens.forEach(x=>{if(!x||!x.uid)return;const l=G.it[x.uid];
          if(!l){G.it[x.uid]=x;mud=true;if(!G_VER_IGN.has(x.tipo))G_VER++;return}
          if((+x.ts||0)===(+l.ts||0))return;
          const nova=(+x.ts||0)>(+l.ts||0),J=nova?gJuntarItem(l,x):gJuntarItem(x,l),pend=G.pend.includes(x.uid);
          if(nova&&!pend&&!J.usouA){G.it[x.uid]=x;mud=true;if(!G_VER_IGN.has(x.tipo))G_VER++;return}      // só a nuvem mudou: fica igual à nuvem
          if(!nova&&!J.usouA)return;                                    // a nuvem não tem nada mais novo
          /* v519: os dois mexeram: junta campo a campo e manda o resultado para a nuvem */
          J.m.ts=Math.max(Date.now(),(+x.ts||0)+1,(+l.ts||0)+1);G.it[x.uid]=J.m;if(!G.pend.includes(x.uid))G.pend.push(x.uid);mud=true;if(!G_VER_IGN.has(x.tipo))G_VER++;});
        if(G.pend.length)setTimeout(()=>gSync(false).catch(()=>{}),1500);   // v519: manda o que foi juntado
        if(mud){gSave();try{aplicarRenomesHist();limparPrevRenomes();}catch(e){}if(!$('viewGest').hidden&&!gEditando())gRenderManter();}
        window.gPuxouOk=true;recalcUmaVez();setTimeout(()=>custosParaSistema(false),8000);
      }
    }
  }finally{gSinc=false;if(typeof statusNuvem==='function')statusNuvem();}
}
/* uma vez em cada aparelho (depois de puxar os dados): refaz o custo guardado nas saídas de todos os lotes, ativos e arquivados,
   com a divisão do trato pelo peso vivo (v214) e as datas de entrada corrigidas. Só grava o que mudou. */
function recalcUmaVez(){try{if((typeof modoVer!=='undefined'&&modoVer)||localStorage.getItem('fjkRecalcPV2')==='1')return;const L=gTodos('lote');if(!L.length)return;
  let n=0;L.forEach(l=>{n+=recalcSaidas(l)||0;});localStorage.setItem('fjkRecalcPV2','1');if(n&&typeof toast==='function')toast(`Custos de ${n} saída(s) refeitos`);}catch(e){}}
const gEditando=()=>{const a=document.activeElement;return a&&$('gBox').contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName);};
/* redesenho vindo da nuvem (sincronização): não pode apagar o que a pessoa digitou e ainda não salvou.
   Guarda os campos alterados (valor diferente do original) e coloca de volta depois de redesenhar. */
function gChaveCampo(el){if(el.id)return '#'+el.id;const d=Object.entries(el.dataset||{}).map(([k,v])=>k+'='+v).join('&');if(!d)return null;
  const irm=[...$('gBox').querySelectorAll(el.tagName)].filter(x=>Object.entries(x.dataset||{}).map(([k,v])=>k+'='+v).join('&')===d);return d+'#'+irm.indexOf(el);}
function gRenderManter(){const box=$('gBox'),guard=[];
  box.querySelectorAll('input,select,textarea').forEach(el=>{if(el.type==='checkbox'||el.type==='radio'||el.type==='file')return;const ori=el.tagName==='SELECT'?([...el.options].find(o=>o.defaultSelected)||{}).value:el.defaultValue;
    if(ori!==undefined&&el.value!==ori){const k=gChaveCampo(el);if(k)guard.push([k,el.value]);}});
  const y=window.scrollY;gRender();
  if(guard.length){guard.forEach(([k,v])=>{let el=null;if(k[0]==='#')el=document.getElementById(k.slice(1));else{const [d,i]=k.split('#');el=[...box.querySelectorAll('input,select,textarea')].filter(x=>Object.entries(x.dataset||{}).map(([a,b])=>a+'='+b).join('&')===d)[+i];}
    if(el&&el.value!==v){el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));}});window.scrollTo({top:y});}}
setInterval(()=>{if(modoVer&&!$('viewGest').hidden&&navigator.onLine&&document.visibilityState==='visible')gSync(true).catch(()=>{});},20000);

/* ---------- configurações ---------- */
const PCT_PADRAO={0:0,1:3,2:6,3:10,4:15};
const NOTAS_PADRAO=[-4,-3,-2,-1,0,1,2,3,4].map(n=>({n,t:n>0?'Aumentar':n<0?'Diminuir':'Manter',p:Math.sign(n)*PCT_PADRAO[Math.abs(n)]}));
const NOTAS_VER=3;
function gCfg(){const c=G.it.config&&!G.it.config.del?G.it.config:{uid:'config',tipo:'config'};
  if(!Array.isArray(c.taxa))c.taxa=[];if(!Array.isArray(c.notas)||!c.notas.length||c.notasV!==NOTAS_VER)c.notas=NOTAS_PADRAO.map(x=>Object.assign({},x));
  if(!Array.isArray(c.racas)||!c.racas.length)c.racas=RACAS_PADRAO.slice();else if(!c.racas.includes('Variados'))c.racas=c.racas.concat('Variados');if(!Array.isArray(c.sexos)||!c.sexos.length)c.sexos=SEXOS_PADRAO.map(x=>Object.assign({},x));if(!Array.isArray(c.cats)||!c.cats.length)c.cats=CATS_PADRAO.slice();else c.cats=[...new Set(c.cats.map(x=>CAT_PLURAL[x]||x))];if(!ok(c.arred))c.arred=10;if(!ok(c.pvIni))c.pvIni=2.2;if(!ok(c.pvIniC))c.pvIniC=2;if(!ok(c.pvIniP))c.pvIniP=1.2;if(!ok(c.rc))c.rc=52;if(!ok(c.funrural))c.funrural=1.63;return c;}
/* taxa operacional por cabeça/dia: uma para o confinamento e outra para o pasto (podem ser iguais ou diferentes).
   Pasto sem taxa própria naquela data usa a do confinamento (assim os dias antigos não mudam) */
const taxaEm=(dia,c)=>{const g=gCfg(),p=c&&linhaDe(c)==='P'&&Array.isArray(g.taxaP)?vig(g.taxaP,dia):null,v=p||vig(g.taxa,dia);return v?+v.rs||0:0;};

/* ---------- insumos e rações ---------- */
/* preço do insumo (R$ por tonelada, matéria natural): o preço médio do estoque (automático pelas entradas com valor);
   antes da primeira entrada com valor, vale o preço manual do cadastro */
const precoIns=(ins,dia)=>{const H=precoMedioHist(ins.uid);if(H.length&&H[0].desde<=dia){const v=vig(H,dia);if(v)return +v.rs;}const v=vig(ins.precos,dia);return v?+v.rs:NaN;};
/* preço médio ponderado (qualquer entrada com valor, manual ou NF): estoque zerado → preço da entrada; com estoque → média ponderada */
var PM_C=null,PM_T=0;
function precoMedioHist(insId){if(!PM_C||Date.now()-PM_T>2000){PM_C={};PM_T=Date.now();}if(PM_C[insId])return PM_C[insId];
  const M=movsEstoque(insId),H=[];let C=NaN,ant=0;
  M.forEach(m=>{const q=Math.max(0,ant);if(m.mov==='ent'&&m.rs>0&&m.kg>0){const Cant=C;C=q>0&&ok(C)?(q*C+m.rs)/(q+m.kg):m.rs/m.kg;
    const r={desde:m.dia,rs:Math.round(C*1000*100)/100,q,kg:m.kg,nota:m.rs,pNota:Math.round(m.rs/m.kg*1000*100)/100,ant:ok(Cant)&&q>0?Math.round(Cant*1000*100)/100:NaN,obs:m.obs||''};
    if(H.length&&H[H.length-1].desde===m.dia)H[H.length-1]=Object.assign(r,{varias:true});else H.push(r);}ant=m.saldo;});
  return PM_C[insId]=H;}
window.precoMedioHist=precoMedioHist;
/* MS do insumo valendo no dia: cada alteração vale do dia dela em diante; antes da 1ª, vale a MS de antes */
function msEm(ins,dia){if(!ins)return NaN;let h=Array.isArray(ins.msHist)&&ins.msHist.length?ins.msHist:(ins.msDia&&ins.msAnt!=null?[{dia:ins.msDia,ts:0,de:+ins.msAnt,para:+ins.ms}]:null);
  if(!h||!dia)return +ins.ms;h=h.slice().sort((a,b)=>(a.dia||'').localeCompare(b.dia||'')||(a.ts||0)-(b.ts||0));
  let v=+h[0].de;h.forEach(x=>{if((x.dia||'')<=dia)v=+x.para;});return v>0?v:+ins.ms;}
window.msEm=msEm;
function compRacao(rac,dia){
  const v=vig(rac&&rac.versoes,dia);if(!v)return null;
  const itens=(v.itens||[]).map(i=>{const ins=G.it[i.ins];const vivo=ins&&!ins.del;
    return {ins:vivo?ins:null,nome:vivo?ins.nome:'(insumo apagado)',pMS:+i.pMS||0,ms:vivo?msEm(ins,dia):NaN,preco:vivo?precoIns(ins,dia):NaN};});
  let somaM=0;itens.forEach(i=>{i.m=i.pMS/((i.ms||NaN)/100);somaM+=i.m;});
  const somaMS=itens.reduce((a,i)=>a+i.pMS,0);
  itens.forEach(i=>i.pMN=i.m/somaM*100);
  const ms=somaMS/somaM*100;                                       // % de matéria seca da mistura
  const custoMN=itens.reduce((a,i)=>a+(i.pMN/100)*(i.preco/1000),0); // R$ por kg de matéria natural
  return {itens,ms,custoMN,custoMS:custoMN/(ms/100),somaMS,desde:v.desde};
}

/* ---------- lotes ---------- */
const saidasDe=l=>gTodos('saida').filter(s=>s.lote===l.uid).sort(porDia);
const pesagensDe=l=>gTodos('pesagem').filter(s=>s.lote===l.uid).sort(porDia);
/* cabeças que comem no dia (quem sai no dia ainda comeu de manhã) e cabeças para a taxa operacional */
/* + Entrada de animais no mesmo lote (tipo 'entlote'): soma cabeças a partir da data e mistura o peso (média ponderada) */
/* agrupado por lote e guardado (é chamado muitas vezes por dia nos relatórios); refaz ao gravar algo ou a cada 1 s */
var ENT_C=null,ENT_T=0;
function entradasDe(l){if(!ENT_C||Date.now()-ENT_T>1000){ENT_C={};gTodos('entlote').forEach(x=>{(ENT_C[x.lote]=ENT_C[x.lote]||[]).push(x);});Object.values(ENT_C).forEach(a=>a.sort(porDia));ENT_T=Date.now();}return ENT_C[l.uid]||[];}
function cabPres(l,dia,sd){if(!l.ent||dia<l.ent.dia)return 0;let c=+l.ent.cab||0;entradasDe(l).forEach(x=>{if(x.dia<=dia)c+=+x.cab||0;});(sd||saidasDe(l)).forEach(s=>{if(s.dia<dia||(s.mot!=='morte'&&s.dia===dia))c-=+s.cab||0;});  /* venda/sobra: no dia lançado já não conta (sai cedo, sem consumo); o consumo vai até o dia anterior */return Math.max(0,c);}
function cabEm(l,dia,sd){if(!l.ent||dia<l.ent.dia)return 0;let c=+l.ent.cab||0;entradasDe(l).forEach(x=>{if(x.dia<=dia)c+=+x.cab||0;});(sd||saidasDe(l)).forEach(s=>{if(s.dia<=dia)c-=+s.cab||0;});return Math.max(0,c);}
/* cabeças totais que entraram no lote (entrada inicial + entradas depois) e peso médio de entrada de todas */
const cabEntTot=l=>(+l.ent.cab||0)+entradasDe(l).reduce((a,x)=>a+(+x.cab||0),0);
function pesoEntMedTodos(l){const E=entradasDe(l),p0=+(l.ent.pesoE||l.ent.peso);if(!E.length)return p0;const c0=+l.ent.cab||0;let k=c0,t=c0*(p0||0);E.forEach(x=>{k+=+x.cab||0;t+=(+x.cab||0)*(+(x.pesoE||x.peso)||0);});return k?t/k:p0;}
/* saídas por transferência com peso de entrada REAL: esses animais levam o peso de entrada deles e a média dos que ficam é refeita sem eles */
const saidasPER=l=>gTodos('saida').filter(s=>s.lote===l.uid&&s.mot==='transf'&&s.pesoER&&+s.pesoE>0&&+s.cab>0);
function pesoEntMed(l){const pt=pesoEntMedTodos(l),R=saidasPER(l);if(!R.length)return pt;const k=cabEntTot(l);if(!(k>0))return pt;
  const cR=R.reduce((a,s)=>a+(+s.cab||0),0),tR=R.reduce((a,s)=>a+(+s.cab||0)*(+s.pesoE),0);return k-cR>0?(k*pt-tR)/(k-cR):pt;}   /* transferência a custo: vale o peso de entrada original (pesoE) */
const cabAtual=l=>cabEm(l,hojeKey());
const curralEm=(l,dia)=>{const v=vig(l.curr,dia);return v?(typeof nomeAtual==='function'?nomeAtual(v.c):v.c):'';}; // sempre o nome ATUAL (curral renomeado)
const racaoEm=(l,dia)=>{const v=vig(l.rac,dia);const r=v&&G.it[v.r];return r&&!r.del?r:null;};
/* dia em que o lote foi lançado no app (pelo código do registro); null se não der para saber */
function diaLancado(l){try{const p=String(l.uid||'').split('-'),ms=parseInt((p[p.length-1]||'').slice(0,8),36);if(!(ms>1.6e12&&ms<4e12))return null;const d=new Date(ms);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}catch(e){return null;}}
/* o ganho de peso não conta no dia da entrada (o gado chega à tarde e estressado): começa no dia seguinte.
   Se o lote foi lançado ANTES da data de entrada (chegou na véspera e a entrada ficou para o dia seguinte), conta já a partir da entrada. Transferência não muda. */
const ganhoAtrasa=l=>{if(!l.ent||l.ent.deLote)return false;const dl=diaLancado(l);return !!dl&&dl>=l.ent.dia;};
function pesoEm(l,dia,pz){if(!l.ent)return NaN;let b={dia:l.ent.dia,peso:+l.ent.peso};(pz||pesagensDe(l)).forEach(p=>{if(p.dia<=dia)b=p;});
  /* outras entradas no MESMO dia da entrada do lote: o peso de partida é a média ponderada de todos que entraram nesse dia */
  if(!b.uid&&b.dia===l.ent.dia){const E0=entradasDe(l).filter(x=>x.dia===l.ent.dia);if(E0.length){const c0=+l.ent.cab||0;let k=c0,t=c0*(+l.ent.peso||0);E0.forEach(x=>{k+=+x.cab||0;t+=(+x.cab||0)*(+x.peso||+l.ent.peso||0);});if(k>0)b={dia:b.dia,peso:t/k};}}
  const g=+l.gmd||0,E=entradasDe(l).filter(x=>x.dia>b.dia&&x.dia<=dia).concat(saidasPER(l).filter(x=>x.dia>b.dia&&x.dia<=dia).map(x=>({sai:1,uid:x.uid,dia:x.dia,cab:-(+x.cab),peso:+x.peso,pe:+x.pesoE,pes:x.pesado}))).sort((a,b)=>a.dia<b.dia?-1:a.dia>b.dia?1:(a.sai||0)-(b.sai||0));
  if(b.dia===l.ent.dia&&!b.uid&&dia>b.dia&&ganhoAtrasa(l))b={dia:somaDias(b.dia,1),peso:+b.peso};
  /* entrou mais animal depois da última referência: o peso médio do lote naquele dia vira a média ponderada (os de antes × os que chegaram) */
  if(E.length){const sd=saidasDe(l);let ref={dia:b.dia,peso:+b.peso};E.forEach(x=>{const antes=cabEm(l,somaDias(x.dia,-1),sd)+entradasDe(l).filter(y=>y.dia===x.dia&&y!==x&&(x.sai||y.uid<x.uid)).reduce((a,y)=>a+(+y.cab||0),0);
      const pA=+ref.peso+g*difDias(ref.dia,x.dia),cN=+x.cab||0;
      if(x.sai){const pX=x.pes&&x.peso>0?x.peso:x.pe+g*Math.max(0,difDias(l.ent.dia,x.dia)-(ganhoAtrasa(l)?1:0));ref={dia:x.dia,peso:antes+cN>0?(antes*pA+cN*pX)/(antes+cN):pA};return;}
      ref={dia:x.dia,peso:antes+cN>0?(antes*pA+cN*(+x.peso||pA))/(antes+cN):pA};});b=ref;}
  return +b.peso+g*difDias(b.dia,dia);}
const fimLote=l=>{if(cabAtual(l)>0)return null;const sd=saidasDe(l);return sd.length?sd[sd.length-1].dia:null;};
const ativo=l=>cabAtual(l)>0||(l.ent&&l.ent.dia>hojeKey());
const lotesAtivos=()=>gTodos('lote').filter(ativo).sort(porNome);
/* ---------- apartação: lote dividido em lotes novos; cada um leva os custos proporcionais ao PESO (cab × peso médio na pesagem da apartação) ---------- */
var APC=null,APT=0;
function partesApart(o){return saidasDe(o).filter(x=>x.mot==='apart');}
function custoHerdado(l,prof){if(!l.apDe)return 0;if(!APC||Date.now()-APT>1500){APC={};APT=Date.now();}if(APC[l.uid]!=null)return APC[l.uid];
  const o=G.it[l.apDe];if(!o||o.del||(prof||0)>8)return 0;const ps=partesApart(o),kgT=ps.reduce((a,x)=>a+(+x.cab||0)*(+x.peso||0),0),me=ps.find(x=>x.destino===l.uid);
  const Co=me&&kgT?calcLote(o):null,cv=Co?Co.vendas.reduce((a,s)=>a+(s.cst?custoSai(s):0),0):0;   /* vendidos antes da apartação já levaram o custo deles */
  const v=Co?(Co.custo-cv)*(+me.cab||0)*(+me.peso||0)/kgT:0;APC[l.uid]=v;return v;}
const rotCompra=l=>l&&l.apDe?'Custo trazido da apartação':'Compra dos animais';
/* linhas de custo separando compra e custo trazido (transferência/apartação) */
function linhasCompra(l,C){const pura=C.compra-C.trazido,nv=l.apDe||(l.ent&&l.ent.unid==='transf'),L=[];if(Math.abs(pura)>0.005||!C.trazido)L.push([(nv?'Compra (entradas)':'Compra dos animais')+(C.cmpAlt?(C.cmpAlt.fix?' · preço @ da compra':' · pela @ vendida')+` (${rs(C.cmpAlt.pV)}/@ · rend. ${pc(C.cmpAlt.rc||50,2)})`:(()=>{if(nv)return '';const A=compraPelaVenda(l,C,1);return A&&A.arrC>0?` · preço da @ lançado na entrada (${rs(A.lanc/A.arrC)}/@ · rend. ${pc(A.rc||50,2)})`:'';})()),pura]);const tz=C.trazido-(C.trazVI||0);if(Math.abs(tz)>0.005)L.push([l.apDe?'Custo trazido da apartação':'Custo trazido (transferências)',tz]);if(C.trazVI)L.push(['Compra de outros lotes (venda interna)',C.trazVI]);return L;}
const notaTransf=C=>[C.cabT-(C.cabRet||0)>0?`${nf(C.cabT-(C.cabRet||0))} cab transferidos para outros lotes (custos já descontados).`:'',C.cabRet?`${nf(C.cabRet)} cab retirados do confinamento (levaram o peso de entrada e os custos).`:'',C.cabTV?`${nf(C.cabTV)} cab vendidos para outros lotes (resultado entra no lucro).`:'',C.faltas&&C.fOut?`${nf(C.faltas)} animais faltantes (custo separado, fora do resultado).`:''].filter(Boolean).join(' ');
const ehVenda=s=>s.mot!=='morte'&&s.mot!=='apart'&&s.mot!=='transf'&&s.mot!=='falta';
/* preço de compra de SIMULAÇÃO do lote (Estimativa de compra): usado também para os animais que chegam por transferência a custo */
function precoSim(l){const e=l.ent||{};if(e.unid==='transf'){const arr=(+e.cab||0)*(+e.peso||0)*(+e.rcC||50)/100/15;return {unid:'arroba',preco:arr>0?(+e.preco||0)/arr:0,rc:+e.rcC||50};}return {unid:e.unid||'arroba',preco:+e.preco||0,rc:+e.rcC||50};}
const compraSim=(P,cab,peso)=>P.unid==='cab'?cab*P.preco:P.unid==='kg'?cab*peso*P.preco:P.unid==='arrV'?cab*peso/30*P.preco:cab*peso*P.rc/100/15*P.preco;
/* entradas depois da 1ª: compra/venda interna = valor digitado (rs); transferência a custo = custo dos tratos que trouxeram (rs) + compra pela simulação do lote sobre o peso de entrada original */
/* valor de compra de UMA entrada do lote (transferência com custo: o custo de compra que veio junto, não o custo de ração) */
const valEnt=(x,P)=>{if(x.tc){const s=x.transf&&G.it[x.transf];if(s&&!s.del&&s.cst)return tcLeva(s);}return (+x.rs||0)+(x.tc?compraSim(P,+x.cab||0,+(x.pesoE||x.peso)||0):0);};
const entCompra=l=>{const P=precoSim(l);return entradasDe(l).reduce((a,x)=>a+valEnt(x,P),0);};
const tcSaiNovo=l=>l&&l.ent&&l.ent.tc?gTodos('saida').find(s=>!s.del&&s.mot==='transf'&&s.tc&&s.novoLote&&s.destino===l.uid&&s.cst):null;
function valorCompra(l){if(l.ent&&l.ent.unid==='transf')return (+l.ent.preco||0)+entCompra(l);if(l.apDe)return custoHerdado(l)+entCompra(l);{const sN=tcSaiNovo(l);if(sN)return tcLeva(sN)+entCompra(l);}const e=l.ent||{};const cab=+e.cab||0,peso=+(e.pesoC||e.pesoE||e.peso)||0,p=+e.preco||0;
  const rc=+e.rcC||50,v=e.unid==='cab'?cab*p:e.unid==='kg'?cab*peso*p:e.unid==='arrV'?cab*peso/30*p:cab*peso*rc/100/15*p;return v+(+e.outros||0)+(+e.trz||0)+entCompra(l);}
const arrobaVenda=s=>+s.carcT>0?+s.carcT/15:(+s.cab||0)*(+s.peso||0)*((+s.rc||0)/100)/15;   // com o peso total abatido lançado usa ele (o rendimento gravado é arredondado)
/* rendimento médio das vendas: ponderado pelo peso, só as vendas que têm rendimento lançado */
const rcMedVendas=V=>{let k=0,r=0;(V||[]).forEach(s=>{const kg=(+s.cab||0)*(+s.peso||0);if(+s.rc>0&&kg>0){k+=kg;r+=kg*(+s.rc);}});return k?r/k:NaN;};
function valorVenda(s){if(+s.vTot>0)return +s.vTot-(+s.desc||0);  /* valor total da venda digitado/calculado: vale ele */
  const cab=+s.cab||0,peso=+s.peso||0,p=+s.preco||0;
  const v=s.unid==='cab'?cab*p:s.unid==='kg'?cab*peso*p:s.unid==='arrV'?cab*peso/30*p:arrobaVenda(s)*p;return v-(+s.desc||0);}
/* ---------- cada saída (venda, transferência, sobra) guarda a compra real, os custos embutidos e o valor: resultado daqueles animais ---------- */
const crDe=s=>s.cst?(+s.cr>0?+s.cr:+s.cst.compra||0):NaN;   // compra real digitada (ou a prevista, proporcional)
const custoSai=s=>s.cst?crDe(s)+(+s.cst.alim||0)+(+s.cst.op||0)+(+s.cst.outros||0):NaN;
const valorSai=s=>s.mot==='transf'?(+s.vi||0):valorVenda(s);
const resSai=s=>s.cst&&(ehVenda(s)||(s.mot==='transf'&&+s.vi>0))?valorSai(s)-custoSai(s):NaN;   /* faltaram/morte não têm resultado próprio */
const viCalc=(cab,peso,pr,rc,unid)=>cab>0&&peso>0&&pr>0?valorVenda({cab,peso,rc:rc>0&&rc<100?rc:50,unid:unid||'arroba',preco:pr}):NaN;   // venda interna: igual à venda (@ abatida, @ viva, cabeça ou kg)

/* ---------- consumo e custo por dia (a partir do realizado do trato) ---------- */
const nAt=c=>typeof nomeAtual==='function'?nomeAtual(c):c;  // curral renomeado: registros e lotes se encontram pelo nome atual
function gIndice(){const m=new Map();(HIST||[]).forEach(r=>{const k=r.dia+'|'+nAt(r.curral);m.set(k,(m.get(k)||0)+(+r.forn||0));});return m;}
function gCtx(){const L=gTodos('lote');const sd=new Map(),pz=new Map();L.forEach(l=>{sd.set(l.uid,saidasDe(l));pz.set(l.uid,pesagensDe(l));});return {ix:gIndice(),L,sd,pz};}
function diaLote(l,dia,X){
  const sd=X.sd.get(l.uid),cab=cabPres(l,dia,sd);if(!cab)return null;
  const c=curralEm(l,dia),tot=X.ix.get(dia+'|'+nAt(c))||0;
  const juntos=X.L.filter(o=>curralEm(o,dia)===c&&cabPres(o,dia,X.sd.get(o.uid))>0);
  /* dois ou mais lotes no mesmo curral: o trato do dia é dividido pelo PESO VIVO projetado de cada lote (cabeças × peso projetado no dia);
     sem peso, cai para a divisão pelas cabeças */
  const peso=pesoEm(l,dia,X.pz.get(l.uid)),pvL=o=>{const c2=cabPres(o,dia,X.sd.get(o.uid)),p2=o===l?peso:pesoEm(o,dia,X.pz.get(o.uid));return c2*(p2>0?p2:NaN);};
  let sh=1;if(juntos.length>1){const pvs=juntos.map(pvL);if(pvs.every(v=>v>0)){const t=pvs.reduce((a,v)=>a+v,0);sh=pvL(l)/t;}
    else{const cabTot=juntos.reduce((a,o)=>a+cabPres(o,dia,X.sd.get(o.uid)),0)||cab;sh=cab/cabTot;}}
  const mn=tot*sh,rac=racaoEm(l,dia),cp=rac?compRacao(rac,dia):null;
  const ms=cp?mn*cp.ms/100:NaN,cabOp=cabEm(l,dia,sd);
  return {dia,c,cab,cabOp,peso,mn,ms,mnCab:mn/cab,msCab:ms/cab,pv:ms/cab/peso*100,
    custoR:cp?mn*cp.custoMN:NaN,custoOp:cabOp*taxaEm(dia,c),rac:rac?rac.nome:'—',tem:tot>0,juntos:juntos.length,cp};
}
/* ---------- transferência a custo leva a HISTÓRIA dos animais: nos dias antes da transferência, o consumo (MN/MS), o custo de alimentação e operacional,
   as cabeças-dia e o peso saem do lote de origem e entram no lote de destino (mesma conta por cabeça do dia). Só nos números do LOTE:
   as telas do dia/curral continuam com o que foi para cada curral. ---------- */
function tcMapa(X){if(X&&X.tc)return X.tc;const T={out:new Map(),inn:new Map()};
  gTodos('saida').forEach(s=>{if(s.del||s.mot!=='transf'||!s.tc||+s.vi>0||!s.destino)return;const D=G.it[s.destino],O=G.it[s.lote];if(!D||D.del||!O||O.del)return;
    (T.out.get(s.lote)||T.out.set(s.lote,[]).get(s.lote)).push(s);(T.inn.get(s.destino)||T.inn.set(s.destino,[]).get(s.destino)).push(s);});
  if(X)X.tc=T;return T;}
/* primeiro dia da história do lote (a entrada mais antiga dos animais que chegaram por transferência a custo) */
function iniH(l,X){let d=l.ent.dia;(tcMapa(X).inn.get(l.uid)||[]).forEach(s=>{const O=G.it[s.lote];if(O&&O.ent&&O.ent.dia<d)d=O.ent.dia;});return d;}
function diaLoteH(l,d,X){const T=tcMapa(X),os=(T.out.get(l.uid)||[]).filter(s=>s.dia>d),is=(T.inn.get(l.uid)||[]).filter(s=>s.dia>d);let x=diaLote(l,d,X);if(!os.length&&!is.length)return x;
  const n=v=>ok(v)?v:0;
  if(x&&os.length){const o=os.reduce((a,s)=>a+(+s.cab||0),0),cab=x.cab-o;if(!(cab>0))x=null;else{const k=cab/x.cab,ko=x.cabOp>0?Math.max(0,x.cabOp-o)/x.cabOp:0;x=Object.assign({},x,{cab,cabOp:Math.max(0,x.cabOp-o),mn:x.mn*k,ms:x.ms*k,custoR:x.custoR*k,custoOp:x.custoOp*ko});}}
  is.forEach(s=>{const O=G.it[s.lote];if(!O)return;const y=diaLote(O,d,X);if(!y||!(y.cab>0))return;const c=Math.min(+s.cab||0,y.cab),f=c/y.cab,co=Math.min(c,y.cabOp||0),fo=y.cabOp>0?co/y.cabOp:0;
    x=x?Object.assign({},x):{dia:d,c:y.c,cab:0,cabOp:0,peso:NaN,mn:0,ms:NaN,custoR:NaN,custoOp:0,rac:y.rac,tem:y.tem,juntos:y.juntos,cp:y.cp};
    const pk=x.cab*n(x.peso)+c*n(y.peso);x.ms=ok(x.ms)||ok(y.ms)?n(x.ms)+n(y.ms)*f:NaN;x.custoR=ok(x.custoR)||ok(y.custoR)?n(x.custoR)+n(y.custoR)*f:NaN;
    x.cab+=c;x.cabOp+=co;x.mn+=y.mn*f;x.custoOp+=y.custoOp*fo;x.peso=x.cab?pk/x.cab:NaN;x.trz=true;});
  if(x){x.mnCab=x.mn/x.cab;x.msCab=x.ms/x.cab;x.pv=x.ms/x.cab/x.peso*100;}return x;}
/* custo que a transferência a custo leva além do trato (o trato vai dia a dia pela história): compra real + outros custos */
const tcLeva=s=>s&&s.cst?(+s.cst.compra||0)+(+s.cst.outros||0):0;
function resumoLote(l,ate){
  const X=gCtx(),ini=iniH(l,X),fim=ate||fimLote(l)||hojeKey();
  const r={dias:0,cabDias:0,cabOpDias:0,mn:0,ms:0,custoR:0,custoOp:0,pvS:0,pvN:0,semPreco:0,semReg:0,diasL:0,semRegL:0};   /* diasL/semRegL: só do período do próprio lote (entrada → saída) */
  if(ini>fim)return r;
  for(let d=ini,i=0;d<=fim&&i<4000;d=somaDias(d,1),i++){const x=diaLoteH(l,d,X);if(!x)continue;r.dias++;r.cabDias+=x.cab;r.cabOpDias+=x.cabOp;r.mn+=x.mn;if(ok(x.peso))r.pesoCD=(r.pesoCD||0)+x.cab*x.peso;
    /* médias de consumo: só os dias que têm trato (e MS, para as contas de MS) — hoje antes do trato não puxa a média para baixo */
    if(x.mn>0){r.cabDiasMN=(r.cabDiasMN||0)+x.cab;if(ok(x.ms)){r.cabDiasMS=(r.cabDiasMS||0)+x.cab;if(ok(x.peso))r.pesoCDMS=(r.pesoCDMS||0)+x.cab*x.peso;}}
    if(ok(x.ms))r.ms+=x.ms;if(ok(x.custoR))r.custoR+=x.custoR;else if(x.mn>0)r.semPreco++;r.custoOp+=x.custoOp;if(!x.tem)r.semReg++;if(d>=l.ent.dia){r.diasL++;if(!x.tem)r.semRegL++;}
    if(ok(x.pv)&&x.mn>0){r.pvS+=x.pv;r.pvN++;}}
  return r;
}

/* =====================================================================================
   TELAS
   ===================================================================================== */
let GT={t:'home'};const gPilha=[];
function gIr(t){gPilha.push(GT);GT=t;gRender();window.scrollTo({top:0});}
function gVoltar(){GT=gPilha.pop()||{t:'home'};gRender();window.scrollTo({top:0});}
const voltar=(txt)=>'';   /* voltar: é só tocar na barrinha verde de cima (◀ voltar) */
/* telas que saem do submenu Animais: o voltar sempre leva para Animais */
const voltarAni=()=>'';
const card=(t,b,cls)=>`<section class="panel ${cls||''}"><h2>${t}</h2>${b}</section>`;
const st=(rot,val,cls)=>`<div class="${cls||''}"><small>${rot}</small><b class="num">${val}</b></div>`;
function campo(f){const id='gf_'+f.k,v=f.v==null?'':f.v;let inp;
  if(f.t==='imp')return `<div class="gCampo meia"><label for="gf_imp">Impostos&nbsp;<input type="checkbox" id="gf_impOn" class="gImpCk" title="Descontar o imposto"${f.on?' checked':''}></label><div class="gImpBox${f.on?'':' off'}"><span class="gImpP"><input type="text" inputmode="numeric" class="gD2" id="gf_impP" value="${esc(ok(+f.pct)?nf(+f.pct,2):'')}" autocomplete="off"${f.on?'':' disabled'}>%</span><input type="text" inputmode="numeric" class="gRs" id="gf_imp" value="${esc(rsIn(f.v===''||f.v==null?NaN:+f.v))}" placeholder="R$ 0,00" autocomplete="off"${f.on?'':' disabled'}></div></div>`;
  if(f.t==='sel')inp=`<select id="${id}"${f.busca?' data-busca':''}>${f.op.map(([a,b])=>`<option value="${esc(a)}"${String(a)===String(v)?' selected':''}>${esc(b)}</option>`).join('')}</select>`;
  else if(f.t==='dia')inp=`<label class="gDataBox gDiaCampo"><span class="${v?'':'vazio'}">${v?dB(v):'Escolher'}</span><input type="date" id="${id}" value="${esc(v)}"></label>`;   /* data sempre dd/mm/aaaa (o celular mostrava 28 de out. de 2026) */
  else if(f.t==='rs')inp=`<input type="text" inputmode="numeric" class="gRs" id="${id}" value="${esc(rsIn(f.v===''||f.v==null?NaN:+f.v))}" placeholder="R$ 0,00" autocomplete="off">`;
  else if(f.t==='num'&&f.d2!==false&&D2SUF.test(f.suf||''))inp=`<input type="text" inputmode="numeric" class="gD2" id="${id}" value="${esc(v===''||!ok(+gNum(v))?'':nf(+gNum(v),2))}" placeholder="${esc(f.ph||'0,00')}" autocomplete="off">`;
  else if(f.t==='num')inp=`<input type="text" inputmode="decimal" id="${id}" value="${esc(v===''?'':vIn(v))}" placeholder="${esc(f.ph||'')}" autocomplete="off">`;
  else inp=`<input type="text" id="${id}" value="${esc(v)}" placeholder="${esc(f.ph||(f.sug==='forn'?'Digite ou escolha um fornecedor':''))}" autocomplete="off"${f.lista?` list="${f.lista}"`:''}${f.sug?` data-sug="${f.sug}"`:''}>${f.sug?'<div class="gSug" hidden></div>':''}`;
  return `<div class="gCampo${f.meia&&f.t!=='dia'?' meia':''}"><label for="${id}"><span>${esc(f.l)}${f.suf?` <span class="gSuf">(${esc(f.suf)})</span>`:''}</span></label>${inp}${f.ajuda?`<p class="note">${f.ajuda}</p>`:''}</div>`;}
/* fornecedores: todos os nomes já usados nas entradas do estoque (já ficam cadastrados sozinhos); ao digitar, filtra embaixo */
const fSem=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
/* entrada: fornecedor e número da NF ficam separados (as antigas guardavam "NOME · NF 123" junto na observação) */
const NF_RE=/^(.*?)\s*[·\-–|]?\s*\bNF[\s:.ºo°#-]*(\d[\w./-]*)\s*$/i;
function entForn(m){const o=String((m&&m.obs)||'').trim(),x=NF_RE.exec(o);return x?x[1].replace(/[\s·\-–|]+$/,'').trim():o;}
function entNota(m){if(m&&m.nota)return String(m.nota);const x=NF_RE.exec(String((m&&m.obs)||'').trim());return x?x[2]:((m&&m.nf&&m.nf.num)||'');}
const entTxt=m=>[entForn(m),entNota(m)?'NF '+entNota(m):''].filter(Boolean).join(' · ');
function fornecedores(){const m=new Map();
  gTodos('fornecedor').forEach(f=>{const n=String(f.nome||'').trim();if(n)m.set(fSem(n),n);});
  gTodos('estmov').filter(x=>x.mov==='ent'&&x.obs).sort((a,b)=>(b.dia||'').localeCompare(a.dia||'')).forEach(x=>{const n=entForn(x),k=fSem(n);if(n&&!m.has(k))m.set(k,n);});
  return [...m.values()].sort((a,b)=>a.localeCompare(b,'pt'));}
window.entForn=entForn;window.entNota=entNota;
window.fornecedores=fornecedores;
function sugMostrar(inp){const box=inp.parentNode.querySelector('.gSug');if(!box)return;const tp=inp.dataset.sug,q=fSem(inp.value);
  const base=tp==='prodF'?gTodos('insumo').sort(porNome).map(i=>i.nome):fornecedores(),filtro=tp==='prodF'||tp==='fornF';
  const L=base.filter(n=>!q||fSem(n).includes(q)),igual=L.length===1&&fSem(L[0])===q;
  if(!filtro&&(!L.length||igual)){box.hidden=true;box.innerHTML='';return;}
  const todos=filtro?`<button type="button" data-sugv="" class="gSugTodos">${tp==='prodF'?'Todos os produtos':'Todos os fornecedores'}</button>`:'';
  box.innerHTML=(filtro?'':`<small>${q?'Já cadastrados com esse nome':'Fornecedores já cadastrados'} · toque para escolher</small>`)+todos+L.slice(0,filtro?30:8).map(n=>`<button type="button" data-sugv="${esc(n)}">${esc(n)}</button>`).join('')
    +(!L.length&&filtro?'<small>Nenhum com esse nome</small>':'')+(L.length>(filtro?30:8)?`<small>+${L.length-(filtro?30:8)}: continue digitando para filtrar</small>`:'');box.hidden=false;}
document.addEventListener('input',e=>{if(e.target.matches&&e.target.matches('input[data-sug]'))sugMostrar(e.target);});
document.addEventListener('focusin',e=>{if(e.target.matches&&e.target.matches('input[data-sug]'))sugMostrar(e.target);});
document.addEventListener('focusout',e=>{if(e.target.matches&&e.target.matches('input[data-sug]')){const box=e.target.parentNode.querySelector('.gSug');setTimeout(()=>{if(box&&!box.contains(document.activeElement))box.hidden=true;},200);}});
document.addEventListener('pointerdown',e=>{if(e.target.closest('.gSug'))e.preventDefault();},true);
document.addEventListener('click',e=>{const b=e.target.closest('.gSug [data-sugv]');if(!b)return;e.stopPropagation();const box=b.closest('.gSug'),inp=box.parentNode.querySelector('input[data-sug]');inp.value=b.dataset.sugv;box.hidden=true;inp.dispatchEvent(new Event('change',{bubbles:true}));},true);
const fv=k=>{const e=$('gf_'+k);return e?e.value.trim():'';};
const fn=k=>gNum(fv(k));
const opCurrais=(atual,inat)=>(S.cadastro||[]).filter(n=>inat||n===atual||!window.curraisApi||!curraisApi.info(n).inativo).slice().sort((a,b)=>alfa(a,b)).map(n=>[n,n+(inat&&window.curraisApi&&curraisApi.info(n).inativo?' (inativo)':'')]);
const racAtivas=()=>gTodos('racao').filter(r=>!r.inativa);
const opRacoes=atual=>[['','Selecione']].concat(gTodos('racao').filter(r=>!r.inativa||r.uid===atual).sort(porNome).map(r=>[r.uid,r.nome+(r.inativa?' (inativa)':'')]));
const opInsumos=()=>gTodos('insumo').sort(porNome).map(r=>[r.uid,r.nome+(r.inativo?' (inativo)':'')]);
const UNID_C=[['','Selecione'],['arrV','R$/@ vivo'],['cab','R$/cabeça'],['kg','R$/kg vivo']];   // compra é sempre pelo peso vivo (lotes antigos em R$/@ morto continuam aparecendo ao editar)
const UNID_V=[['arroba','R$/@ morto'],['arrV','R$/@ vivo'],['cab','R$/cabeça'],['kg','R$/kg vivo']];
/* venda: tipo vivo (peso vivo, sem carcaça) ou morto (abate) */
const TP_VENDA=[['','Selecione'],['vivo','Peso vivo'],['morto','Abate']];
const UNID_VV=[['arrV','R$/@ vivo'],['kg','R$/kg vivo'],['cab','R$/cabeça']],UNID_VM=[['arroba','R$/@ morto'],['cab','R$/cabeça']];
const tpVendaDe=s=>s&&s.tpV?s.tpV:s&&(s.unid==='arrV'||s.unid==='kg')?'vivo':'morto';
/* venda por peso vivo: simulação marcada como peso vivo, ou lote com todas as vendas por peso vivo → relatório sem os dados de carcaça (rendimento, GMC, RG…) */
function vendaViva(l,C){if(C&&C.sim)return !!(SIMV&&SIMV.uid===l.uid&&SIMV.tpV==='vivo');if(C&&C.proj)return false;const V=saidasDe(l).filter(s=>s.mot==='venda'&&!s.interno);return V.length>0&&V.every(s=>tpVendaDe(s)==='vivo');}
function arrVAtual(){const e=$('gf_arrVT');if(!e)return;const tp=($('gf_tpV')||{}).value,u=($('gf_unid')||{}).value,c=e.closest('.gCampo');c.hidden=!(tp==='vivo'&&u==='arrV');e.disabled=true;
  const pt=gNum(($('gf_pesoVT')||{}).value),pm=gNum(($('gf_peso')||{}).value),cab=gNum(($('gf_cab')||{}).value),kg=pt>0?pt:pm>0&&cab>0?pm*cab:NaN;e.value=kg>0?nf(kg/30,2):'';}
function tpVAplica(){const e=$('gf_tpV');if(!e)return;const tp=e.value,viv=tp==='vivo';['carcM','carcT','arrT','rc'].forEach(k=>{const c=$('gf_'+k);if(c)c.closest('.gCampo').hidden=viv;});
  const u=$('gf_unid');if(u){const op=[['','Selecione']].concat(viv?UNID_VV:tp==='morto'?UNID_VM:UNID_V),cur=u.value;u.innerHTML=op.map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('');u.value=op.some(o=>o[0]===cur)?cur:'';}
  if(viv&&$('gf_rc'))$('gf_rc').value='50,00';try{calcSai('unid');}catch(x){}}

const RAIZ={home:'home',animais:'animais',sisPend:'animais',simul:'animais',entradas:'animais',saidas:'animais',estoque:'estoque',estIns:'estoque',estForm:'estoque',estNF:'estoque',fornec:'estoque',fornForm:'estoque',entRel:'estoque',currais:'currais',curNt:'currais',curOrd:'currais',curForm:'currais',lotes:'animais',pesNova:'animais',entNova:'animais',saiSel:'animais',lote:'animais',loteForm:'animais',pesForm:'animais',entForm:'animais',apartForm:'animais',transfForm:'animais',fechaForm:'animais',achouForm:'animais',saiForm:'animais',faltaForm:'animais',faltaNova:'animais',mudForm:'animais',rel:'animais',custoForm:'animais',
  cocho:'cocho',cochoGraf:'cocho',fezes:'cocho',med:'cocho',rels:'rels',relTela:'rels',dia:'rels',indices:'rels',confBal:'rels',periodo:'rels',comp:'rels',vendas:'rels',pesagens:'rels',faltRel:'rels',compradores:'rels',cprForm:'rels',racoes:'racoes',racForm:'racoes',racCur:'racoes',mudCur:'currais',trocaCur:'currais',insumos:'estoque',insForm:'estoque',insMS:'insumos',ms:'cocho',cfg:'cfg'};
/* Leitura de cocho fica no menu Tratos (aba 'leit'); o resto da Gestão na aba 'gest' — as duas usam a mesma tela */
function gRaiz(t){GT={t};gPilha.length=0;const alvo=RAIZ[t]==='cocho'&&!document.body.classList.contains('modoGest')?'leit':'gest';if(window.abaAtual!==alvo)aba(alvo);else gRender();window.scrollTo({top:0});}
window.gAbrir=modo=>{const leit=RAIZ[GT.t]==='cocho';if(modo==='leit'&&!leit)GT={t:'cocho'};if(modo==='leit'&&leit)GT.coAberto={};/* ao entrar de novo: as já salvas voltam recolhidas */if(modo==='gest'&&leit&&!document.body.classList.contains('modoGest'))GT={t:'home'};gRender();if(navigator.onLine)gSync(true).catch(()=>{});};
/* uma vez: observações de relatório já lançadas passam para MAIÚSCULA */
function obsMaiusc(){if(obsMaiusc.ok)return;if(typeof bloqueado==='function'&&bloqueado())return;const L=gTodos('lote');if(!L.length)return;obsMaiusc.ok=1;
  L.forEach(l=>{const o=l.resObs||'',up=o&&o!==o.toUpperCase(),bg=l.cat==='Bois'||l.cat==='Boi';if(up||bg){const c=JSON.parse(JSON.stringify(l));if(up)c.resObs=o.toUpperCase();if(bg)c.cat='Boi gordo';gPut(c);}});}   // e categoria "Bois" vira "Boi gordo"
function gRender(){window.gGestAberta=true;try{obsMaiusc();}catch(_){}if(GT&&GT.t!=='rel'&&GT.t!=='simul')RELCMP=null;if(GT&&GT.t!=='simul')SIMV=null;if(GT&&GT.t!=='lotes')gLotAb.clear();   // saiu da lista de lotes: ao voltar, todos os cards abrem minimizados
  else if(GT&&GT.t==='lotes'&&gRender.ultEnc!==undefined&&gRender.ultEnc!==!!GT.enc)gLotAb.clear();if(GT&&GT.t==='lotes')gRender.ultEnc=!!GT.enc;
  if(GT&&GT.t==='lotes'&&!['lotes','lote','rel','loteForm','saiForm','custoForm','entNova'].includes(gRender.ultTela)){const hj=hojeKey();gArqIni=somaDias(hj,-30);gArqFim=hj;gArqSel=false;gArqDesm.clear();gResFil='S';gLoc='T';gLotCur='';}   // arquivados: ao chegar de outro menu, filtro volta para os últimos 30 dias
  gRender.ultTela=GT&&GT.t;
  const b=$('gBox');if(!b)return;b.dataset.tela=GT&&GT.t||'';   // tela atual (o CSS usa para separar os quadros do lote)
  if(window.abaAtual==='gest'&&RAIZ[GT.t]==='cocho'&&!document.body.classList.contains('modoGest')){aba('leit');return;}  // leitura abre no menu Tratos
  if(window.abaAtual==='leit'&&RAIZ[GT.t]!=='cocho'){aba('gest');return;}
  const f={home:tHome,animais:tAnimais,sisPend:(...a)=>tSisPend(...a),simul:tSimul,estoque:tEstoque,estIns:tEstIns,estForm:tEstForm,estNF:tEstNF,fornec:tFornec,fornForm:tFornForm,entRel:tEntRel,currais:tCurrais,curForm:tCurForm,curNt:tCurNt,curOrd:tCurOrd,lotes:tLotes,pesNova:tPesNova,entNova:tEntNova,saiSel:tSaiSel,entradas:tEntradas,saidas:tSaidas,lote:tLote,loteForm:tLoteForm,pesForm:tPesForm,entForm:tEntForm,apartForm:tApartForm,transfForm:tTransfForm,fechaForm:tFechaForm,achouForm:tAchouForm,saiForm:tSaiForm,faltaForm:tFaltaForm,faltaNova:tFaltaNova,mudForm:tMudForm,rel:tRelLote,custoForm:tCustoForm,
    cocho:tCocho,cochoGraf:tCochoGraf,fezes:t=>tFezes(t),med:t=>tMed(t),rels:tRels,relTela:tRelTela,dia:tDia,indices:tIndices,periodo:tPeriodo,comp:tComp,vendas:tVendas,pesagens:tPesagens,faltRel:tFaltRel,compradores:tCompradores,cprForm:tCprForm,racoes:tRacoes,racForm:tRacForm,racCur:tRacCur,mudCur:tMudCur,trocaCur:tTrocaCur,mudEd:tMudEd,insumos:tInsumos,insForm:tInsForm,insMS:tInsMS,ms:tInsMS,cfg:tCfg}[GT.t]||tHome;
  const raiz=GT.raiz||RAIZ[GT.t]||'home';document.querySelectorAll('#subGest button[data-gt]').forEach(x=>x.setAttribute('aria-selected',String(x.dataset.gt===raiz)));
  const cb=$('cfgTBox');if(cb&&$('cfgTParque')&&cb.parentNode!==$('cfgTParque'))$('cfgTParque').appendChild(cb); // ajustes da balança: guarda antes de redesenhar
  b.innerHTML=GT.nova&&GT.t!=='saiSel'?saiTopo(GT)+f(GT).replace(/<button class="gVoltar"[^>]*>[^<]*<\/button>/,''):f(GT);
  {const v=b.firstElementChild;if(v&&v.classList.contains('gVoltar')&&/^❮ (Animais|Relatórios|Rações|Currais)$/.test(v.textContent.trim()))v.remove();}   // o caminho fica só na barrinha verde de cima
  if(window.menuPinta)try{menuPinta();}catch(e){}
  try{const fz=GT.t==='fezes',ms=GT.t==='ms',lt=window.abaAtual==='leit';if($('tabMed'))$('tabMed').setAttribute('aria-selected',String(GT.t==='med'&&lt));if($('tabFez'))$('tabFez').setAttribute('aria-selected',String(fz&&lt));if($('tabMS'))$('tabMS').setAttribute('aria-selected',String(ms&&lt));if($('tabLeit')&&lt)$('tabLeit').setAttribute('aria-selected',String(!fz&&!ms&&GT.t!=='med'));}catch(e){}
  if(GT.t==='cfg'&&cb&&$('cfgBalHost')){$('cfgBalHost').appendChild(cb);if(window.cfgTAoAbrir)cfgTAoAbrir();}
  if(GT.t==='cfg'&&GT.cfgSel!=='confbal')cfgMinimizar();   // Conf. balança: a lista de relatórios já aparece aberta
  if(GT.t==='racForm')calcRacao();
  if($('gf_tpV')){const e=$('gf_tpV');['carcM','carcT','arrT','rc'].forEach(k=>{const c=$('gf_'+k);if(c)c.closest('.gCampo').hidden=e.value==='vivo';});arrVAtual();}
  if(GT.t==='simul'&&$('gf_simVRc')&&(GT.tpV==='vivo'))$('gf_simVRc').closest('.gCampo').hidden=true;
  if(GT.t==='rel'||(GT.t==='lote'&&$('gSimRes')))calcSimul();
  if(GT.t==='pesForm')calcPes();
  if(GT.t==='apartForm')apPrevia();
  if(GT.t==='transfForm')trPrevia();
  if(GT.t==='fechaForm')fcPrevia();
  if(GT.t==='saiForm'&&GT.o!=='morte')vdPrevia();
  if(GT.t==='loteForm'||(GT.t==='entNova'&&GT.sel==='__novo'))lfCalc();
  requestAnimationFrame(caberSelos);requestAnimationFrame(alinharCampos);
}
/* campos lado a lado: o título mais curto ganha a mesma altura do vizinho, assim as caixas de escrever ficam alinhadas */
function alinharCampos(){try{document.querySelectorAll('#gBox .gForm').forEach(f=>{const L=[...f.children].filter(c=>c.classList&&c.classList.contains('gCampo')&&c.classList.contains('meia')&&c.offsetParent);
  L.forEach(c=>{const l=c.querySelector(':scope>label');if(l)l.style.minHeight='';});
  const rows={};L.forEach(c=>{const k=Math.round(c.offsetTop);(rows[k]=rows[k]||[]).push(c);});
  Object.values(rows).forEach(r=>{if(r.length<2)return;const ls=r.map(c=>c.querySelector(':scope>label')).filter(Boolean),h=Math.max(...ls.map(l=>l.offsetHeight));ls.forEach(l=>{if(l.offsetHeight<h){l.style.minHeight=h+'px';l.style.display='flex';l.style.alignItems='flex-end';}});});});}catch(e){}}
window.addEventListener('resize',()=>requestAnimationFrame(alinharCampos));
document.addEventListener('change',e=>{if(e.target.closest&&e.target.closest('#gBox'))setTimeout(()=>requestAnimationFrame(alinharCampos),30);},true);
/* nome do curral/pasto no quadro verde: o maior que couber */
function caberSelos(){document.querySelectorAll('#gBox .gLoteV .gSelo b').forEach(b=>{if(!b.offsetParent||b.parentNode.clientWidth<30)return;  /* tela escondida (menu aberto): não mede agora, mede quando aparecer */
  b.style.fontSize='';let f=parseFloat(getComputedStyle(b).fontSize),w=b.parentNode.clientWidth-12;
  for(let i=0;i<30&&b.scrollWidth>w&&f>11;i++){f-=1;b.style.fontSize=f+'px';}});}
window.addEventListener('resize',()=>requestAnimationFrame(caberSelos));
try{const gb=document.getElementById('gBox');if(gb&&window.ResizeObserver)new ResizeObserver(()=>requestAnimationFrame(caberSelos)).observe(gb);}catch(e){}  // a tela apareceu (fechou o menu): acerta o tamanho do nome

/* Config. (todas as abas): cada quadro aparece só com o título (minimizado); tocar no título abre e fecha */
const gMinAb=new Set();
function cfgMinimizar(){const PS=document.querySelectorAll('#gBox section.panel'),so1=PS.length===1;PS.forEach(sec=>{const cab=sec.querySelector(':scope>.curhead')||sec.querySelector(':scope>h2');if(!cab)return;
  const hh=cab.matches('h2')?cab:cab.querySelector('h2');if(hh)hh.classList.remove('gTitDup','gTitDupN');   /* título que vira botão de abrir/fechar nunca some (senão o quadro fica vazio) */
  const k=(cab.querySelector('h2')||cab).textContent.trim();sec.classList.add('gMinz');sec.dataset.minK=k;cab.classList.add('gMinzCab');sec.classList.toggle('aberto',so1||gMinAb.has(k));});}   // um quadro só: já abre
document.addEventListener('click',e=>{const c=e.target.closest('#gBox .gMinz>.gMinzCab');if(!c)return;const sec=c.parentNode,k=sec.dataset.minK;
  gMinAb.has(k)?gMinAb.delete(k):gMinAb.add(k);sec.classList.toggle('aberto',gMinAb.has(k));const d=c.querySelector('.gGrpDica');if(d)d.textContent=gMinAb.has(k)?'clique para fechar':'clique para abrir';});
const SEN_TIPOS=[['trato','🚜 Senha do Operacional','entrar no Operacional (Leitura, Previsto, Carregar, Fornecer, Automação)'],['ver','👁 Senha do Visualizar','entrar no Visualizar'],['rel','📤 Senha dos Relatórios do dia','enviar os Relatórios do dia da tela inicial'],['gest','📊 Senha da Gestão / Configurações','entrar na Gestão e nas Configurações'],['acao','✏️ Senha de edição e exclusão','editar e apagar registros, carregamentos e cadastros, e restaurar cópia']];
function senhaGrava(k,v){const c=JSON.parse(JSON.stringify(gCfg())),s={trato:senhaDe('trato'),ver:senhaDe('ver'),rel:senhaDe('rel'),gest:senhaDe('gest'),acao:senhaDe('acao')};s[k]=v;c.senhas=s;gPut(c);}
let gResFil='S';const RES_OPS=[['S','✅ OK'],['T','Todos'],['N','⛔ NÃO']];   // finalizados: filtro do relatório (sempre começa em ✅ OK)
let gLoc='T',gLotCur='',gArqIni='',gArqFim='',gArqSel=false;const gArqDesm=new Set();   // gArqSel: modo de escolher lotes para o relatório; gArqDesm: lotes desmarcados
 // gArqIni/gArqFim: filtro da data de fechamento dos lotes arquivados ('' = sem limite) // filtro dos lotes: T todos, C confinamento, P pasto; curral ('' = todos)
const gLotAb=new Set(),gCurAb=new Set(); // lotes abertos (vários ao mesmo tempo) e grupos de currais abertos
/* barra de data com setas: ◀ dia anterior | data | dia seguinte ▶ */
const SEM=['dom.','seg.','ter.','qua.','qui.','sex.','sáb.'];
function navData(id,dia,rot){const hj=hojeKey(),[y,m,d]=dia.split('-').map(Number),sem=SEM[new Date(y,m-1,d).getDay()];
  const tag=dia===hj?'Hoje':dia===somaDias(hj,-1)?'Ontem':'';
  return `<div class="gCampo"><div class="hNavUm hNavB"><span class="hNavLbl">${rot||'Data'}</span><div class="gNavData">
    <button class="gSeta" data-g="dataPasso" data-alvo="${id}" data-n="-1" aria-label="Dia anterior">◀</button>
    <label class="gDataBox"><span>${sem} ${dB(dia).slice(0,6)+dB(dia).slice(8)}${tag?` <i>${tag}</i>`:''}</span><input type="date" id="${id}" value="${dia}"></label>
    <button class="gSeta" data-g="dataPasso" data-alvo="${id}" data-n="1" aria-label="Dia seguinte">▶</button></div></div>
    ${dia!==hj?`<button class="mini gHoje" data-g="dataHoje" data-alvo="${id}">Voltar para hoje</button>`:''}</div>`;}
/* ---------- custos extras do lote (sanidade, medicamento, mão de obra…) ---------- */
const custosDe=l=>gTodos('custo').filter(c=>c.lote===l.uid).sort(porDia);
const TIPOS_CUSTO=['Sanidade / vacina','Medicamento','Mão de obra','Frete','Outros'];
const SEXOS=[['','Selecione'],['M','Macho'],['F','Fêmea']];
const CATS_PADRAO=['Bezerros machos','Garrotes','Boi gordo','Bezerras fêmeas','Novilhas','Vacas'];
const CAT_PLURAL={'Bezerro':'Bezerros machos','Bezerro macho':'Bezerros machos','Bezerros macho':'Bezerros machos','Garrote':'Garrotes','Boi':'Boi gordo','Bois':'Boi gordo','Bezerra':'Bezerras fêmeas','Bezerra fêmea':'Bezerras fêmeas','Bezerras fêmea':'Bezerras fêmeas','Novilha':'Novilhas','Vaca':'Vacas','Touro':'Touros'};
const catNorm=c=>CAT_PLURAL[c]||(c||'');
/* categoria × sexo: escolhido o sexo, a lista de categorias mostra só as daquele sexo (categoria sem sexo definido aparece nos dois) */
const catSexo=c=>{const s=String(c||'').toLowerCase();if(/f[êe]mea|novilh|vaca|bezerra/.test(s))return 'F';if(/macho|garrote|boi|touro|bezerro/.test(s))return 'M';return '';};
function catFiltra(sx,cs){if(!sx||!cs)return;const v=sexoNorm(sx.value),cod=v==='M'||v==='F'?v:'';
  [...cs.options].forEach(o=>{const k=catSexo(o.value);o.hidden=!!(o.value&&cod&&k&&k!==cod);});
  const at=cs.options[cs.selectedIndex];if(at&&at.hidden){cs.value='';cs.dispatchEvent(new Event('change',{bubbles:true}));}}
const catPar=el=>{const m=/^gf_(sexo|cat)(E?)$/.exec(el&&el.id||'');if(!m)return null;return [document.getElementById('gf_sexo'+m[2]),document.getElementById('gf_cat'+m[2])];};
document.addEventListener('change',e=>{if(!/^gf_sexoE?$/.test(e.target&&e.target.id||''))return;const p=catPar(e.target);if(p)catFiltra(p[0],p[1]);});
['pointerdown','mousedown','touchstart','focusin','click'].forEach(t=>document.addEventListener(t,e=>{const el=e.target&&e.target.closest&&e.target.closest('select,.gDataBox');const s=el&&(el.tagName==='SELECT'?el:el.querySelector('select'));if(!s||!/^gf_catE?$/.test(s.id))return;const p=catPar(s);if(p)catFiltra(p[0],p[1]);},true));
const opCats=atual=>[['','Selecione']].concat(gCfg().cats.map(c=>[c,c])).concat(atual&&!gCfg().cats.includes(atual)?[[atual,atual]]:[]);
const SISTEMAS=[['Confinamento','🏠 Confinamento'],['Pasto com suplementação','🌿 Pasto']];
const tipoDoSistema=v=>v==='Pasto com suplementação'?'P':'C';
const opCurraisTipo=(tipo,atual)=>[['','Selecione']].concat(opCurrais(atual).filter(([n])=>n===atual||!window.curraisApi||curraisApi.info(n).tipo===tipo));
const RACAS_PADRAO=['Angus','Cruzado','Nelore','Variados'];
/* sexo: só Macho e Fêmea (lotes antigos com macho inteiro/castrado aparecem como Macho) */
/* sexos: cadastro em Configurações › Animais (Macho e Fêmea já vêm). Código fica no lote (M, F ou o nome de um sexo novo); mudar o nome não mexe nos lotes */
const SEXOS_PADRAO=[{c:'M',n:'Macho'},{c:'F',n:'Fêmea'}];
const sexosCad=()=>{try{const L=gCfg().sexos;return Array.isArray(L)&&L.length?L:SEXOS_PADRAO;}catch(e){return SEXOS_PADRAO;}};
const sexoNorm=v=>/^M[IC]?$/.test(v||'')?'M':v==='F'?'F':(v&&sexosCad().some(x=>x.c===v)?v:(v||''));
const sexoTxt=v=>{const c=sexoNorm(v);if(!c)return '';const x=sexosCad().find(z=>z.c===c)||SEXOS_PADRAO.find(z=>z.c===c);return x?x.n:c;};
const opSexos=cur=>{const L=sexosCad().slice(),c=sexoNorm(cur);if(c&&!L.some(x=>x.c===c))L.push({c,n:sexoTxt(c)});return [['','Selecione']].concat(L.map(x=>[x.c,x.n]));};

/* cálculo completo de um lote (usado no relatório do lote e no comparativo) */
/* venda estimada: animais que estão no lote × peso projetado × rendimento × preço da @ guardado na simulação (+ vendas já feitas). Arquivado: venda real. */
/* estimativa de venda detalhada (lote ativo): animais no lote × peso projetado × rendimento ÷ 15 × preço da @ (+ vendas já feitas) */
var SIMV=null;   // simulação de venda (tela Simulação): {uid,peso,rc,pr} no lugar da estimativa guardada no lote
function estVendaDet(l,C){C=C||calcLote(l);const S_=SIMV&&SIMV.uid===l.uid?SIMV:null,pr=S_?+S_.pr||0:+l.simPreco||0,rc=S_&&+S_.rc>0?+S_.rc:+l.rcPrev||+l.simRc||+gCfg().rc||52,peso=S_&&+S_.peso>0?+S_.peso:pesoEm(l,C.ate),arrCab=peso*rc/100/15,arrTot=C.cabAt*arrCab;
  const ip=S_&&+S_.impP>0?+S_.impP/100:0,imp=pr>0?Math.round(arrTot*pr*ip*100)/100:0;   // simulação: impostos (Funrural) sobre a venda simulada
  const rec=pr>0?arrTot*pr-imp+C.receita:NaN,res=rec+(C.resInt||0)-C.custo-(C.perd||0),arrProd=C.arrV+arrTot-(C.cabV+C.cabAt)*C.pesoE/30;
  return {pr,rc,peso,arrCab,arrTot,imp,impP:ip*100,rec,res,resCab:cabRes(C)>0?res/cabRes(C):NaN,margem:res/C.custo*100,pontoEq:C.proj&&C.arrV>0?(C.custo+(C.perd||0)-(C.resInt||0))/C.arrV:arrTot>0?(C.custo+(C.perd||0)-C.receita-(C.resInt||0))/arrTot/(1-ip):NaN,custoArr:arrProd>0?C.prod/arrProd:NaN,arrProd,ganho:peso-C.pesoE};}
const UNID_TXT={arroba:'R$ por @',cab:'R$ por cabeça',kg:'R$ por kg vivo'};
function dadosLotePares(l,C){const e=l.ent||{},hj=hojeKey(),r=racaoEm(l,C.ate),rcC=+e.rcC||50;
  const pvC=(+e.cab||0)*(+(e.pesoC||e.peso)||0)+entradasDe(l).reduce((a,x)=>a+(+x.cab||0)*(+x.peso||0),0),arrC=e.unid==='arroba'||!e.unid?pvC*rcC/100/15:e.unid==='arrV'?pvC/30:NaN;
  return [['Local',l.sistema&&/Pasto/.test(l.sistema)?'Pasto':linhaDe(curralEm(l,C.ate))==='P'?'Pasto':'Confinamento'],['Curral / pasto',curralEm(l,C.ate)||'—'],
    ['Animais',[sexoTxt(l.sexo),l.raca,catNorm(l.cat)].filter(Boolean).join(' · ')||'—'],['Ração atual',r?r.nome:'sem ração'],
    ['Entrada',`${dB(e.dia)} · ${nf(C.cabE)} cab · ${nf(C.pesoE,1)} kg`],['Cabeças hoje',nf(C.cabAt)+(C.cabV?` (vendidas ${nf(C.cabV)})`:'')+(C.mortes?` · mortes ${nf(C.mortes)}`:'')],
    ['Peso projetado hoje',`${nf(pesoEm(l,C.ate),1)} kg (+${nf(pesoEm(l,C.ate)-C.pesoE,1)} kg)`],['Ganho por dia (meta)',nf(+l.gmd||0,2)+' kg/cab/dia'],
    ...(e.unid==='transf'?[['Veio de transferência',`${esc((G.it[e.deLote]||{}).nome||'—')} em ${dB(e.dia)} · ${nf(e.cab)} cab · ${nf(e.peso,1)} kg`],[e.vi?'Compra (venda interna)':'Custo trazido',`${rs(+e.preco||0)} (${rs((+e.preco||0)/(+e.cab||1))} por cab)${e.vi?'':' · proporcional ao peso'}`]]:l.apDe?[['Veio da apartação',`${esc((G.it[l.apDe]||{}).nome||'—')} em ${dB(e.dia)} · ${nf(e.cab)} cab · ${nf(e.peso,1)} kg`],['Custo trazido da apartação',`${rs(C.compra)} (${rs(C.compra/C.cabE)} por cab) · proporcional ao peso`]]:[['Compra',`${UNID_TXT[e.unid||'arroba']}: ${rs(+e.preco||0)}${(e.unid||'arroba')==='arroba'?` · rendimento ${nf(rcC,1)}% (${nf(arrC,1)} @)`:''}${+e.outros?` · frete/outros ${rs(+e.outros)}`:''}`],
    ['Valor da compra',`${rs(C.compra)} (${rs(C.compra/C.cabE)} por cab)`]])];}
/* cabeças que contam para o resultado por cabeça: entraram − transferidas a custo + vendidas internamente − sumidas (mesma base do lucro/cab) */
const cabRes=C=>(C.cabE||0)-(C.cabT||0)+(C.cabTV||0)-(C.faltas||0);
function vendaEst(l,C){C=C||calcLote(l);if(C.fim)return {venda:C.receita,res:C.lucro,real:true};
  const pr=+l.simPreco||0;if(!(pr>0))return {venda:NaN,res:NaN};
  const rc=+l.rcPrev||+l.simRc||+gCfg().rc||52,peso=pesoEm(l,C.ate),v=C.cabAt*peso*rc/100/15*pr+C.receita;return {venda:v,res:v+(C.resInt||0)-C.custo-(C.perd||0)};}
/* relatório de resultado: opção de calcular a compra pelo preço médio da @ vendida (peso de entrada × rendimento da compra ÷ 15 × R$/@ vendida) */
var RELCMP=null;
/* base da compra fixada no lote (l.cmpFix): 'venda' = pelo preço da @ vendida (padrão), 'lanc' = preço real lançado, 'dig' = @ de compra digitada (pr) */
function cmpFixDe(l){const f=l&&l.cmpFix,rc=f&&+f.rc>0?+f.rc:((l&&l.ent&&+l.ent.rcC)||50);return f&&['venda','lanc','dig'].includes(f.m)&&(f.m!=='dig'||+f.pr>0)?{m:f.m,pr:+f.pr||0,rc}:{m:'venda',pr:0,rc};}   // rc: rendimento da compra (padrão: o da entrada, 50%)
function relcmpDe(uid,m,pr,rc){const r=+rc>0?+rc:undefined;return m==='venda'?{uid,rc:r}:m==='dig'&&+pr>0?{uid,pr:+pr,rc:r}:null;}
const CMP_NOME={venda:'pelo preço da @ vendida',lanc:'pelo preço da @ lançado na entrada',dig:'preço @ da compra digitado'};
function cmpFixTxt(l){const f=cmpFixDe(l);return CMP_NOME[f.m]+(f.m==='dig'?` (${rs(f.pr)}/@)`:'')+(f.m!=='lanc'?` · rendimento ${pc(f.rc,2)}`:'');}
/* cálculo do lote pela base fixada (usado no resumo dos arquivados e nos cards) */
function calcLoteFix(l){const old=RELCMP,f=cmpFixDe(l);RELCMP=relcmpDe(l.uid,f.m,f.pr,f.rc);try{return calcLote(l);}finally{RELCMP=old;}}
/* rentabilidade ao mês: taxa mensal equivalente (composta) à do período */
function rentAM(r,dias){return ok(r)&&dias>0&&r>-100?(Math.pow(1+r/100,30/dias)-1)*100:NaN;}
const rentTx=(r,rm)=>ok(r)?pc(r,1)+(ok(rm)?` · ${pc(rm,2)} a.m.`:''):'—';
function compraPelaVenda(l,C,prFix,rcFix){const e=l.ent||{};if(e.unid==='transf'||l.apDe)return null;   // prFix: preço da @ de compra digitado no relatório
  const vendas=C.vendas,trsV=C.trs.filter(s=>+s.vi>0);
  const vArr=vendas.filter(s=>arrobaVenda(s)>0),arrV=vArr.reduce((a,s)=>a+arrobaVenda(s),0),brV=vArr.reduce((a,s)=>a+valorVenda(s)+(+s.desc||0),0);   // só vendas com @ (com rendimento)
  const arrI=trsV.reduce((a,s)=>a+(+s.cab||0)*(+s.peso||0)*((+s.rcV||50)/100)/15,0),brI=trsV.reduce((a,s)=>a+(+s.vi||0),0);
  const pV=prFix>0?prFix:(arrV+arrI>0?(brV+brI)/(arrV+arrI):NaN);if(!(pV>0))return null;
  const rc=(rcFix>0?rcFix:(+e.rcC||50))/100,kg=(+e.cab||0)*(+(e.pesoC||e.pesoE||e.peso)||0),ents=entradasDe(l).filter(x=>!x.de),kgE=ents.reduce((a,x)=>a+(+x.cab||0)*(+x.peso||0),0);
  const arrC=(kg+kgE)*rc/15,nova=arrC*pV+(+e.outros||0),lanc=valorCompra(l)-entradasDe(l).filter(x=>x.de).reduce((a,x)=>a+valEnt(x,precoSim(l)),0);
  return {pV,arrC,nova,lanc,delta:nova-lanc,fix:prFix>0,rc:rc*100};}
function calcLote(l){const C=calcLote0(l);if(!RELCMP||RELCMP.uid!==l.uid)return C;const A=compraPelaVenda(l,C,RELCMP.pr,RELCMP.rc);if(!A)return C;
  C.cmpAlt=A;C.compra+=A.delta;C.custo+=A.delta;const den=C.cabE-C.cabT+C.cabTV-C.faltas;
  if(C.fim&&!C.apart){C.lucro=C.receita+C.resInt-C.custo-(C.perd||0);C.lucroCab=den>0?C.lucro/den:NaN;C.lucroArr=C.arrProd>0?C.lucro/C.arrProd:NaN;C.rentab=C.custo?C.lucro/(C.custo+(C.perd||0))*100:NaN;C.rentabM=rentAM(C.rentab,C.dias);}
  return C;}
function calcLote0(l){
  const fim=fimLote(l),hj=hojeKey(),ate=fim||hj,R=resumoLote(l,ate),sd=saidasDe(l);
  const vendas=sd.filter(ehVenda),aps=sd.filter(s=>s.mot==='apart'),trs=sd.filter(s=>s.mot==='transf'),mortes=sd.filter(s=>s.mot==='morte').reduce((a,s)=>a+(+s.cab||0),0),faltas=sd.filter(s=>s.mot==='falta').reduce((a,s)=>a+(+s.cab||0),0);
  const cabE=cabEntTot(l),pesoE=pesoEntMed(l),compra=valorCompra(l);
  const outros=custosDe(l).filter(c=>c.dia<=ate).reduce((a,c)=>a+(+c.rs||0),0);
  const cabV=vendas.reduce((a,s)=>a+(+s.cab||0),0),arrV=vendas.reduce((a,s)=>a+arrobaVenda(s),0),receita=vendas.reduce((a,s)=>a+valorVenda(s),0);
  const pesoV=cabV?vendas.reduce((a,s)=>a+s.cab*s.peso,0)/cabV:NaN;
  const offE=cabE?(entradasDe(l).reduce((a,x)=>a+(+x.cab||0)*difDias(l.ent.dia,x.diaE||x.dia),0)+(l.ent.diaE?(+l.ent.cab||0)*difDias(l.ent.dia,l.ent.diaE):0))/cabE:0;   // transferência a custo: conta os dias desde a entrada original   // entrada de animais depois: média de dias a menos no cocho
  /* desempenho: animais que saíram pesados (vendidos e apartados) */
  const pes0=vendas.concat(aps),pes=pes0.length?pes0:trs,cabP=pes.reduce((a,s)=>a+(+s.cab||0),0);   // desempenho: vendidos (e apartados); transferidos ficam à parte (trP)
  const trP=pes0.length&&trs.length?(()=>{const cab=trs.reduce((a,s)=>a+(+s.cab||0),0),kg=trs.reduce((a,s)=>a+s.cab*s.peso,0),g=kg-trs.reduce((a,s)=>a+s.cab*(s.pesoER&&+s.pesoE>0?+s.pesoE:pesoE),0),cd=trs.reduce((a,s)=>a+s.cab*Math.max(1,difDias(l.ent.dia,s.dia)),0);return {cab,peso:cab?kg/cab:NaN,ganho:g,gCab:cab?g/cab:NaN,gmd:cd?g/cd:NaN};})():null;
  const ganhoV=pes.reduce((a,s)=>a+s.cab*(s.peso-(s.pesoER&&+s.pesoE>0?+s.pesoE:pesoE)),0),cabDiasV=pes.reduce((a,s)=>a+s.cab*Math.max(1,difDias(l.ent.dia,s.dia)-offE),0);
  /* transferências para outros lotes: tira o custo que os animais levaram (guardado no dia da transferência) */
  const fts=sd.filter(s=>s.mot==='falta'&&s.cst),tO=k=>trs.concat(fts).reduce((a,s)=>a+((k==='alim'||k==='op')&&s.mot==='transf'&&s.tc&&!(+s.vi>0)&&G.it[s.destino]&&!G.it[s.destino].del?0:(s.cst&&+s.cst[k]||0)),0),trOut=trs.reduce((a,s)=>a+(+s.custo||0),0),fOut=fts.reduce((a,s)=>a+(+s.custo||0),0),cabT=trs.reduce((a,s)=>a+(+s.cab||0),0);
  const alimB=R.custoR,opB=R.custoOp,outB=outros,trazido=custoHerdado(l)+(l.ent&&l.ent.unid==='transf'?+l.ent.preco||0:0)+(()=>{const sN=tcSaiNovo(l);return sN?tcLeva(sN):(+(l.ent&&l.ent.trz)||0);})()+entradasDe(l).filter(x=>x.de).reduce((a,x)=>{const t=x.tc&&x.transf&&G.it[x.transf];return a+(t&&!t.del&&t.cst?tcLeva(t):(+x.rs||0));},0);
  const alim=alimB-tO('alim'),op=opB-tO('op'),outrosL=outB-tO('outros'),compraL=compra-tO('compra')+vendas.filter(s=>s.cst&&+s.cr>0).reduce((a,s)=>a+(+s.cr)-(+s.cst.compra||0),0),prod=alim+op+outrosL,custo=compraL+prod,arrProd=(()=>{const cv=vendas.filter(s=>arrobaVenda(s)>0).reduce((a,s)=>a+(+s.cab||0),0);return cv?arrV-cv*pesoE/30:NaN;})();   // @ produzidas: só as vendas que têm @ (com rendimento)
  /* venda interna (transferência como compra e venda): o resultado desses animais entra no lucro deste lote */
  /* sumidos: saem do lote levando o custo completo deles (compra + trato) e esse custo fica separado até serem achados — não entra como prejuízo do lote */
  const perd=0,sumCusto=fts.reduce((a,s)=>a+(+s.custo||0)*faltaPend(s)/((+s.cab)||1),0);
  const trsV=trs.filter(s=>+s.vi>0),cabTV=trsV.reduce((a,s)=>a+(+s.cab||0),0),recInt=trsV.reduce((a,s)=>a+(+s.vi||0),0),resInt=trsV.reduce((a,s)=>a+resSai(s),0),
    trazVI=(l.ent&&l.ent.unid==='transf'&&l.ent.vi?+l.ent.preco||0:0)+entradasDe(l).filter(x=>x.de&&x.vi).reduce((a,x)=>a+(+x.rs||0),0);
  const apart=aps.length>0,cabA=aps.reduce((a,s)=>a+(+s.cab||0),0),kgA=aps.reduce((a,s)=>a+s.cab*s.peso,0),fimN=fim&&!apart;
  const arrPV=cabP?ganhoV/30:NaN;
  const cabRet=trs.filter(s=>s.retirada).reduce((a,s)=>a+(+s.cab||0),0);
  return {fim,ate,R,vendas,faltas,fOut,aps,trs,cabT,cabRet,trOut,trazido,cabTV,recInt,resInt,trazVI,resVd:vendas.reduce((a,s)=>a+(ok(resSai(s))?resSai(s):0),0),nVdR:vendas.filter(s=>ok(resSai(s))).length,apart,cabA,kgA,pesoA:cabA?kgA/cabA:NaN,mortes,cabE,pesoE,compra:compraL,outros:outrosL,cabV,cabVA:vendas.filter(s=>arrobaVenda(s)>0).reduce((a,s)=>a+(+s.cab||0),0),arrV,receita,pesoV,ganhoV,cabDiasV,cabP,alim,op,prod,custo,arrProd,
    dias:difDias(l.ent.dia,ate),cabAt:cabAtual(l),msCab:R.cabDiasMS?R.ms/R.cabDiasMS:NaN,mnCab:R.cabDiasMN?R.mn/R.cabDiasMN:NaN,pv:R.pesoCDMS>0?R.ms/R.pesoCDMS*100:(R.pvN?R.pvS/R.pvN:NaN),pesoMed:R.pesoCD>0?R.pesoCD/R.cabDias:NaN,   // IMS % PV = MS/dia ÷ peso vivo médio (ponderado por cabeças-dia), mesma base do MS/dia
    
    gmdV:cabDiasV?ganhoV/cabDiasV:NaN,custoArr:prod/arrProd,conv:R.cabDiasMS&&ganhoV>0?(R.ms/R.cabDiasMS)/(ganhoV/cabDiasV):NaN,   // CA = MS/dia ÷ GMD
    lucro:fimN?receita+resInt-custo-perd:NaN,perd,sumCusto,custoMortes:sd.filter(s=>s.mot==='morte').reduce((a,s)=>a+(+s.custo||0),0),custoCabDia:(alimB+opB)/R.cabDias,
    efic:R.ms&&cabDiasV&&R.cabDiasMS?(ganhoV/cabDiasV)/(R.ms/R.cabDiasMS):NaN,   // EA = GMD ÷ MS/dia
                                      // eficiência alimentar: kg de peso vivo ganho por kg de MS consumida
    arrPV,trP,                                                  // @ produzidas em peso vivo (ganho ÷ 30); trP: transferidos (fora do desempenho)
    custoArrPV:prod/arrPV,custoKg:prod/ganhoV,                  // custo da @ (peso vivo) e do kg ganho — usado na apartação
    diasMed:cabE?R.cabDias/cabE:NaN,                            // dias de consumo médios por animal (pondera entradas/saídas em datas diferentes)
    diaria:R.cabDias?(alimB+opB+outB)/R.cabDias:NaN,diaAlim:R.cabDias?alimB/R.cabDias:NaN,diaOp:R.cabDias?opB/R.cabDias:NaN,diaOut:R.cabDias?outB/R.cabDias:NaN,   // diária: todos os animais que passaram pelo lote
    precoArr:arrV?vendas.filter(s=>arrobaVenda(s)>0).reduce((a,s)=>a+valorVenda(s)+(+s.desc||0),0)/arrV:NaN,   // preço médio de venda da @ (bruto)
    mortPct:cabE?mortes/cabE*100:NaN,                           // % de mortalidade sobre as cabeças que entraram
    diasCocho:cabP?cabDiasV/cabP:NaN,                           // dias de cocho médios (ponderado por entradas/saídas em datas diferentes)
    lucroCab:fimN&&cabE-cabT+cabTV-faltas>0?(receita+resInt-custo-perd)/(cabE-cabT+cabTV-faltas):NaN,lucroArr:fimN&&arrProd>0?(receita+resInt-custo-perd)/arrProd:NaN,rentab:fimN&&custo?(receita+resInt-custo-perd)/(custo+perd)*100:NaN,rentabM:rentAM(fimN&&custo?(receita+resInt-custo-perd)/(custo+perd)*100:NaN,difDias(iniH(l,null),ate))};
}
/* na Gestão os currais/pastos vão sempre em ordem alfabética (nos Tratos continua a ordem definida) */
/* ordem alfabética; quando são currais, primeiro todos do Confinamento (A→Z) e depois os do Pasto (A→Z) */
const curRk=n=>{try{const s=String(n||'');if(!(S.cadastro||[]).includes(s))return 0;const t=linhaDe(s);return t==='C'?1:t==='P'?2:3;}catch(e){return 0;}};
const alfa=(a,b)=>(curRk(a)-curRk(b))||String(a||'').localeCompare(String(b||''),'pt-BR',{numeric:true,sensitivity:'base'});
const porCurral=(a,b)=>{const h=hojeKey();return alfa(curralEm(a,h),curralEm(b,h))||porNome(a,b);};
/* curral em destaque: "C-10" -> CURRAL / C-10 ; "P-REPRESA-1" -> PASTO / REPRESA-1 */
/* resumo de números do lote (médias de trato, custos, venda e resultado) — usado na tela do lote arquivado */
/* v574: peso de saída vivo/cab = média de TODAS as saídas com peso: vendidos + transferidos/vendidos para outros lotes (antes só os vendidos) */
function pSaiT(C){try{const pv=ok(C.ganhoV)&&C.cabP?C.pesoE+C.ganhoV/C.cabP:NaN,t=C.trP;if(t&&t.cab>0&&ok(t.peso)){if(!ok(pv))return t.peso;return (pv*C.cabP+t.peso*t.cab)/(C.cabP+t.cab);}return pv;}catch(e){return NaN;}}
function resumoNumsLote(l){const hj=hojeKey(),fim=fimLote(l),ref=fim&&fim<hj?fim:hj,m=mediaLote(l,gCtx()),C=calcLoteFix(l),V=vendaEst(l,C),dl=Math.max(0,difDias(l.ent.dia,ref)),pS=pSaiT(C);
  const rc=V.real&&ok(C.lucroCab)?C.lucroCab:NaN,rcd=ok(rc)&&dl?rc/dl:NaN,crc=v=>ok(v)?(v>=0?'pos':'neg'):'';
  return `<div class="gLoteNums4"><span><b>${nf(C.cabE)}</b> cab entrada</span><span><b>${nf(pesoEntMed(l)||0)}</b> kg entrada</span><span><b>${ok(pS)?nf(pS):'—'}</b> kg saída</span><span><b>${nf(dl)}</b> dias</span></div>
  <div class="gLoteNums4 gMed"><span><b>${m.n?nf(m.mn/m.n,1):'—'}</b> MN/cab</span><span><b>${m.nms?nf(m.ms/m.nms,2):'—'}</b> MS/cab</span><span><b>${m.nms?pc(m.pv/m.nms,2):'—'}</b> % IMS</span><span><b>${nf(m.n)}</b> dias c/ trato</span></div>
  <div class="gLoteNums4 gCus"><span><b>${ok(C.custoCabDia)?rs(C.custoCabDia):'—'}</b> custo/cab/dia</span><span><b>${C.cabE?rs((C.alim+C.op)/C.cabE):'—'}</b> custo/cab/total</span><span><b>${C.cabE?rs(C.compra/C.cabE):'—'}</b> custo/compra/cab</span><span><b>${rs(C.custo)}</b> custo/lote/total</span>
  <span><b>${ok(V.venda)?rs(V.venda):'—'}</b> venda</span><span class="${crc(V.res)}"><b>${ok(V.res)?rs(V.res):'—'}</b> resultado</span><span class="${crc(rc)}"><b>${ok(rc)?rs(rc):'—'}</b> resultado/cab/total</span><span class="${crc(rcd)}"><b>${ok(rcd)?rs(rcd):'—'}</b> resultado/cab/dia</span></div>
  <small class="gLoteDica">Médias de todos os tratos do lote · custo/cab/total = tratos por cabeça (sem a compra) · custo/lote/total inclui a compra · resultado/cab/dia = resultado/cab/total ÷ dias do lote</small>`;}
function seloCurral(c){const p=/^P-/.test(c)||(!!c&&typeof linhaDe==='function'&&linhaDe(c)==='P'),t=/^P-/.test(c)?c.replace(/^P-/,''):c;
  return `<div class="gSelo${p?' pasto':''}"><small${p?'':' class="lg"'}>${p?'Pasto':'Confinamento'}</small>${(()=>{/* nome comprido com hífen (ex.: APRISCO-ESTRADA): quebra em duas linhas no hífen para caber inteiro */
    const i=t.indexOf('-');if(t.length>10&&i>0&&i<t.length-1){const a1=t.slice(0,i+1),a2=t.slice(i+1),m=Math.max(a1.length,a2.length);
      return `<b class="t5 ${m<=6?'t2':m<=9?'t3':'t4'}">${esc(a1)}<br>${esc(a2).replace(/-/g,'\u2011')}</b>`;}
    return `<b class="${t.length<=4?'t1':t.length<=6?'t2':t.length<=9?'t3':'t4'}">${esc(t||'—').replace(/-/g,'\u2011')}</b>`;})()}</div>`;}

/* cartão padrão de um lote nos relatórios: selo do curral + nome + números em grade de 3 */
function cartaoLote(l,c,sub,pares,cls){return `<button class="gLoteRel ${cls||''}" data-g="lote" data-id="${l.uid}"><div class="gRelTopo">${seloCurral(c)}<div class="gLoteInfo"><b>${esc(l.nome)}</b>${sub?`<span>${sub}</span>`:''}</div></div>
  <div class="gLoteNums gRelNums">${pares.map(([v,r,k])=>`<span${k?` class="${k}"`:''}><b>${v}</b>${r}</span>`).join('')}</div></button>`;}
/* gráfico de evolução do lote: IMS, % PV e peso em 3 faixas com as mesmas datas (sem eixo duplo) */
function dadosEvol(l,fim,n){const X=gCtx(),pts=[],i0=iniH(l,X);for(let i=n-1;i>=0;i--){const d=somaDias(fim,-i);if(d<i0)continue;const x=diaLoteH(l,d,X);
  pts.push({d,ims:x&&x.mn>0?x.msCab:NaN,pv:x&&x.mn>0?x.pv:NaN,peso:x?x.peso:pesoEm(l,d),mn:x&&x.mn>0?x.mnCab:NaN});}return pts;}
function svgEvol(pts){if(!pts.length)return '<p class="note">Sem dias nesse período.</p>';
  const W=320,PH=74,GAP=20,L=8,Rr=8,top=4,n=pts.length,xs=i=>L+(n===1?(W-L-Rr)/2:i*(W-L-Rr)/(n-1));
  const faixas=[['ims','IMS · kg MS/cab/dia',2],['pv','% do peso vivo',2],['peso','Peso vivo projetado · kg',0]];
  let svg='';faixas.forEach(([k,rot,dec],f)=>{const y0=top+f*(PH+GAP),vs=pts.map(p=>p[k]).filter(ok);
    svg+=`<text x="${L}" y="${y0+11}" class="gEvRot">${rot}</text>`;
    if(!vs.length){svg+=`<text x="${W/2}" y="${y0+PH/2+8}" class="gEvVazio" text-anchor="middle">sem trato lançado</text>`;return;}
    let mn=Math.min(...vs),mx=Math.max(...vs);if(mx-mn<1e-9){mn-=1;mx+=1;}const pad=(mx-mn)*.15;mn-=pad;mx+=pad;
    const ys=v=>y0+18+(PH-24)*(1-(v-mn)/(mx-mn));
    svg+=`<line x1="${L}" x2="${W-Rr}" y1="${y0+PH}" y2="${y0+PH}" class="gEvBase"/>`;
    let dpath='',on=false;pts.forEach((p,i)=>{if(ok(p[k])){dpath+=(on?'L':'M')+xs(i).toFixed(1)+' '+ys(p[k]).toFixed(1);on=true;}else on=false;});
    svg+=`<path d="${dpath}" class="gEvLinha"/>`;
    pts.forEach((p,i)=>{if(ok(p[k])&&(n<=15||i===n-1))svg+=`<circle cx="${xs(i).toFixed(1)}" cy="${ys(p[k]).toFixed(1)}" r="${i===n-1?4:2.5}" class="gEvPto"/>`;});
    const ult=[...pts].reverse().find(p=>ok(p[k]));svg+=`<text x="${W-Rr}" y="${y0+11}" text-anchor="end" class="gEvUlt">${k==='pv'?pc(ult[k],2):nf(ult[k],dec)}</text>`;
    svg+=`<text x="${W-Rr}" y="${y0+PH+11}" text-anchor="end" class="gEvEixo">mín ${k==='pv'?pc(Math.min(...vs),2):nf(Math.min(...vs),dec)} · máx ${k==='pv'?pc(Math.max(...vs),2):nf(Math.max(...vs),dec)}</text>`;});
  const yb=top+3*(PH+GAP)-4,marcas=n<=7?pts.map((_,i)=>i):[0,Math.floor((n-1)/2),n-1];
  marcas.forEach(i=>svg+=`<text x="${xs(i)}" y="${yb}" text-anchor="${i===0?'start':i===n-1?'end':'middle'}" class="gEvEixo">${dB(pts[i].d).slice(0,5)}</text>`);
  svg+=`<line id="gEvCursor" x1="0" x2="0" y1="${top}" y2="${yb-12}" class="gEvCursor" visibility="hidden"/>`;
  pts.forEach((p,i)=>{const w=(W-L-Rr)/Math.max(1,n-1);svg+=`<rect x="${(xs(i)-w/2).toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${yb}" class="gEvHit" data-ev="${i}"/>`;});
  GT.evPts=pts;GT.evXs=pts.map((_,i)=>xs(i));
  return `<div class="gEvLeitura" id="gEvLeit">Toque no gráfico para ver o dia</div><svg class="gEvol" viewBox="0 0 ${W} ${yb+4}" role="img" aria-label="Evolução de IMS, % do peso vivo e peso">${svg}</svg>`;}
function evolMostrar(i){const p=GT.evPts&&GT.evPts[i];if(!p)return;const c=$('gEvCursor');if(c){c.setAttribute('x1',GT.evXs[i]);c.setAttribute('x2',GT.evXs[i]);c.setAttribute('visibility','visible');}
  $('gEvLeit').innerHTML=`<b>${dB(p.d).slice(0,5)}</b> · MS/cab <b>${ok(p.ims)?nf(p.ims,2)+' kg':'—'}</b> · <b>${pc(p.pv,2)}</b> IMS · <b>${nf(p.peso)} kg</b>${ok(p.mn)?` · MN ${nf(p.mn,1)} kg`:''}`;}
/* ---------- resumo ---------- */
var gResLoc='T';   /* filtro do resumo: T todos · C confinamento · P pasto */
function tHome(t){
  const hj=hojeKey(),dia=(t&&t.dia)||hj,dd=dB(dia).slice(0,5),X0=gCtx(),RL=gResLoc,noLoc=(l,d)=>RL==='T'||linhaDe(curralEm(l,d))===RL;GT.dia=dia;
  const X=RL==='T'?X0:Object.assign({},X0,{L:X0.L.filter(l=>noLoc(l,dia))});
  const A=gTodos('lote').filter(l=>cabPres(l,dia)>0&&noLoc(l,dia)).sort(porCurral),cabD=l=>cabEm(l,dia)||cabPres(l,dia);
  /* dia */
  let cab=0,mn=0,ms=0,cr=0,co=0,pvP=0,cabO=0,cabMs=0;const ins={};
  /* MS/cab e % IMS: só os lotes que têm MS no dia (sem MS não puxa a média para baixo) */
  A.forEach(l=>{cab+=cabD(l);const x=diaLote(l,dia,X);if(x&&x.mn>0){mn+=x.mn;if(ok(x.ms)){ms+=x.ms;pvP+=x.cab*x.peso;cabMs+=x.cab;}if(ok(x.custoR))cr+=x.custoR;co+=x.custoOp;cabO+=x.cab;somaInsumos(ins,x);}});
  const pesoM=cab?A.reduce((a,l)=>a+cabD(l)*pesoEm(l,dia),0)/cab:NaN,tem=cabO>0,cus=cr+co;
  /* acumulado do mês até a data */
  const ini=dia.slice(0,8)+'01';let mcd=0,mmn=0,mms=0,mcus=0,msan=0,mcr=0,mco=0;
  for(let d=ini,k=0;d<=dia&&k<40;d=somaDias(d,1),k++)X.L.forEach(l=>{const x=diaLote(l,d,X);if(!x)return;mcd+=x.cab;mmn+=x.mn;if(ok(x.ms))mms+=x.ms;mcus+=(ok(x.custoR)?x.custoR:0)+x.custoOp;mcr+=ok(x.custoR)?x.custoR:0;mco+=x.custoOp;});
  gTodos('custo').forEach(c=>{if(c.dia>=ini&&c.dia<=dia)msan+=+c.rs||0;});
  const mortes=gTodos('saida').filter(s=>s.mot==='morte'&&s.dia>=ini&&s.dia<=dia).reduce((a,s)=>a+(+s.cab||0),0);
  const vendas=gTodos('saida').filter(s=>ehVenda(s)&&s.dia>=ini&&s.dia<=dia).reduce((a,s)=>a+(+s.cab||0),0);
  /* rebanho */
  const conta=(f)=>{const m={};A.forEach(l=>{const k=f(l)||'Não informado';m[k]=(m[k]||0)+cabD(l);});return Object.entries(m).sort((a,b)=>b[1]-a[1]);};
  const locs=[['C','Confinamento'],['P','Pasto']].map(([k,n])=>{const L=A.filter(l=>linhaDe(curralEm(l,dia))===k),c=L.reduce((a,l)=>a+cabD(l),0);
    const sx=x=>L.filter(l=>sexoNorm(l.sexo)===x).reduce((a,l)=>a+cabD(l),0);
    return {n,lotes:L.length,mac:sx('M'),fem:sx('F'),cab:c,peso:c?L.reduce((a,l)=>a+cabD(l)*pesoEm(l,dia),0)/c:NaN};}).filter(o=>o.lotes);
  if(locs.length>1){const c=locs.reduce((a,o)=>a+o.cab,0);locs.push({n:'Total',tot:true,lotes:locs.reduce((a,o)=>a+o.lotes,0),mac:locs.reduce((a,o)=>a+o.mac,0),fem:locs.reduce((a,o)=>a+o.fem,0),cab:c,peso:c?locs.reduce((a,o)=>a+o.cab*(o.peso||0),0)/c:NaN});}
  const porSexo=conta(l=>sexoTxt(l.sexo)),porRaca=conta(l=>l.raca),porCat=conta(l=>catNorm(l.cat));
  /* operação do dia */
  const Cs=cochoCurrais(dia).filter(c=>RL==='T'||linhaDe(c)===RL),lidos=Cs.filter(c=>{const x=G.it[idLeit(dia,c)];return x&&!x.del;}),notas=lidos.map(c=>notaEf(G.it[idLeit(dia,c)]).nota);
  const bat=gTodos('carga').filter(c=>c.dia===dia&&(RL==='T'||c.local===RL)),bp=bat.reduce((a,c)=>a+c.itens.reduce((s,x)=>s+x.prev,0),0),br=bat.reduce((a,c)=>a+c.itens.reduce((s,x)=>s+(+x.real||0),0),0);
  /* alertas (sempre sobre hoje) */
  const alertas=[],AH=lotesAtivos().filter(l=>noLoc(l,hj));
  /* leitura de cocho: só do dia escolhido no filtro (com o filtro Local); se todas foram feitas, não aparece */
  const semLeit=Cs.filter(c=>{const x=G.it[idLeit(dia,c)];return !x||x.del;});if(semLeit.length)alertas.push(['warn',`Leitura de cocho ${dia===hj?'de hoje':'de '+dd} faltando: ${semLeit.join(', ')}`,'cocho']);
  AH.forEach(l=>{const cu=curralEm(l,hj),ln=cu?`${cu} · ${l.nome}`:l.nome;   // curral na frente: o nome do lote sozinho não diz onde está
    if(!racaoEm(l,hj))alertas.push(['bad',`${ln}: sem ração escolhida`,'lote',l.uid]);
    const pz=pesagensDe(l),ult=pz.length?pz[pz.length-1].dia:l.ent.dia,d2=difDias(ult,hj);
    /* peso de saída e dias de cocho: ficam nos Abates previstos (logo abaixo do resumo), não repetem aqui */});
  gTodos('insumo').forEach(i=>{if(!ok(precoIns(i,hj)))alertas.push(['bad',`Insumo ${i.nome} sem preço`,'insumos']);});
  const lista=(arr)=>arr.map(([k,v])=>`<div><span style="white-space:nowrap">${esc(k)}</span><b class="num">${nf(v)}</b></div>`).join('');   /* categoria e raça numa linha só (sem "cab") */
  const ABT=AH.map(l=>({l,a:projAbate(l,true)})).filter(o=>o.a).sort((x,y)=>x.a.dia.localeCompare(y.a.dia)||(x.l.nome||'').localeCompare(y.l.nome||'')),
    AB=ABT.filter(o=>o.a.dia<=somaDias(hj,60)),ABM=ABT.filter(o=>o.a.dia>somaDias(hj,60));   // sempre do que falta menos para o que falta mais
  window.resDados={dia,dd,A:A.length,cab,pesoM,tem,ms,cabO,cabMs,pvP,cus,mn,cr,co,mcd,mmn,mms,mcus,msan,mcr,mco,vendas,mortes,locs,porSexo,porRaca,porCat,lidos:lidos.length,Cs:Cs.length,notas,bat:bat.length,bp,br,ins,
    AB:AB.map(o=>({nome:o.l.nome,curral:curralEm(o.l,hj),cab:cabPres(o.l,hj),atual:o.a.atual,peso:o.a.peso,dia:o.a.dia,f:difDias(hj,o.a.dia),por:o.a.por})),alertas:alertas.map(a=>a[1])};
  const abLin=o=>{const f=difDias(hj,o.a.dia);return `<tr data-g="lote" data-id="${o.l.uid}" class="gClic"><td class="c">${esc(curralEm(o.l,hj)||'')}<small>${esc(o.l.nome)}</small></td><td>${nf(cabPres(o.l,hj))}</td><td>${nf(o.a.atual)}</td><td>${nf(o.a.peso)}</td><td>${dB(o.a.dia).slice(0,5)}</td><td class="${f<0?'bad':f<=15?'warn':''}">${f===0?'hoje':nf(f)}</td></tr>`;};
  const abCab='<thead><tr><th>Curral · lote</th><th>Qtd.</th><th>Peso atual</th><th>Peso abate</th><th>Abate</th><th>Faltam<br>dias</th></tr></thead>';
  const abHTML=ABT.length?card('Abates previstos nos próximos 60 dias',`${AB.length?`<div class="tablebox"><table class="gTab gAbTab">${abCab}<tbody>
    ${AB.map(abLin).join('')}
    <tr class="grp"><td>Total</td><td>${nf(AB.reduce((a,o)=>a+cabPres(o.l,hj),0))}</td><td></td><td></td><td></td><td></td></tr></tbody></table></div>`:'<p class="note">Nenhum lote com abate previsto nos próximos 60 dias.</p>'}
    ${ABM.length?`<div class="gMinz gAbMais${gMinAb.has('abMais')?' aberto':''}" data-min-k="abMais"><div class="gMinzCab"><b>Depois de 60 dias · mais ${ABM.length} lote(s)</b></div>
      <div class="tablebox"><table class="gTab gAbTab">${abCab}<tbody>${ABM.map(abLin).join('')}</tbody></table></div></div>`:''}
    <p class="note">Pesos em kg por cabeça. Previsão pelo peso desejado (com a meta de ganho por dia) ou pelos dias de cocho do lote. Faltam negativo = já passou da data. Toque no lote para abrir.</p>`):'';
  return `<section class="panel"><h2>Resumo do dia</h2>
    ${navData('gResDia',dia,'Data')}
    ${typeof selSetas==='function'&&window.LOC_OPS?`<div class="gCoLocNav">${selSetas('Local',LOC_OPS,Math.max(0,LOC_OPS.findIndex(o=>o[0]===RL)),'data-g="resLocP" data-n','data-reslsel')}</div>`:''}
    ${A.length?`<div class="row compart fz3 lotesExp"><button class="verde" data-g="resPdf">📄 PDF</button><button class="verde" data-g="resImg">🖼 Foto</button><button class="verde" data-g="resXls">📊 Excel</button></div>`:''}
    <div class="stat gStat3">${st('Lotes ativos',nf(A.length))}${st('Cabeças',nf(cab))}${st('Peso médio',nf(pesoM)+' kg')}
      ${st('MS/cab',tem?nf(ms/(cabMs||NaN),2)+' kg':'—')}${st('% IMS',tem?pc(pvP?ms/pvP*100:NaN,2):'—')}${st('Custo/cab',tem?rs(cus/cabO):'—')}</div>
    ${tem?'':`<p class="aviso warn">Ainda sem trato lançado em ${dd}. Toque em ◀ para ver o dia anterior.</p>`}
    ${A.length?'':'<p class="note">Nenhum lote ativo. Comece por Insumos → Rações → Lotes.</p>'}</section>
  ${abHTML}
  ${alertas.length?`<section class="panel"><h2>Atenção</h2>${alertas.map(a=>`<button class="gAlerta ${a[0]}" data-g="${a[2]==='lote'?'lote':'raiz'}" data-t="${a[2]}" data-id="${a[3]||''}">${esc(a[1])}</button>`).join('')}</section>`:''}
  ${tem?card(`Consumo e custo em ${dd}`,`<div class="stat gStat3">${st('MN total',nf(mn)+' kg')}${st('MS total',nf(ms)+' kg')}${st('MN/cab',nf(mn/cabO,2)+' kg')}
      ${st('Custo ração',rs(cr))}${st('Operacional',rs(co))}${st('Custo do dia',rs(cus))}</div>`):''}
  ${mcd?card(`Consumo e custo do mês: 01/${dia.slice(5,7)} até ${dd}`,`<div class="stat gStat3">${st('MN total',nf(mmn/1000,1)+' t')}${st('MS total',nf(mms/1000,1)+' t')}${st('MN/cab/dia',nf(mmn/mcd,2)+' kg')}
      ${st('Custo ração',rs(mcr))}${st('Operacional',rs(mco))}${st('Custo do mês',rs(mcus))}
      ${st('MS/cab/dia',nf(mms/mcd,2)+' kg')}${st('Custo/cab/dia',rs(mcus/mcd))}${st('Despesas lançadas',rs(msan))}</div>
    <p class="note">Mesmos dados do dia, somados de 01/${dia.slice(5,7)} até ${dd}. Médias por cab/dia = total ÷ (cabeças de cada dia somadas: ${nf(mcd)}). Despesas lançadas = sanidade, medicamento etc. dos lotes (fora do custo do mês).</p>
    ${vendas||mortes?`<p class="note">No mês: ${vendas?nf(vendas)+' cab vendidas':''}${vendas&&mortes?' · ':''}${mortes?nf(mortes)+' morte(s)':''}.</p>`:''}`):''}
  ${A.length?card('Rebanho',`${locs.length?`<div class="tablebox"><table class="gTab gRebTab"><thead><tr><th>Local</th><th>Lotes</th><th>Machos</th><th>Fêmeas</th><th>Total</th><th>Peso médio</th></tr></thead><tbody>${locs.map(o=>`<tr${o.tot?' class="grp"':''}><td class="c">${o.n}</td><td>${nf(o.lotes)}</td><td>${nf(o.mac)}</td><td>${nf(o.fem)}</td><td><b>${nf(o.cab)}</b></td><td>${nf(o.peso)} kg</td></tr>`).join('')}</tbody></table></div>`:''}
    <div class="gDuas"><div><h3>Categoria</h3><div class="gLinhas">${lista(porCat)}</div></div><div><h3>Raça</h3><div class="gLinhas">${lista(porRaca)}</div></div></div>`):''}
  ${A.length?card(`Operação em ${dd}`,`<div class="stat gStat3">${st('Leituras',`${nf(lidos.length)} de ${nf(Cs.length)}`)}${st('Nota média',notas.length?(()=>{const m=notas.reduce((a,b)=>a+b,0)/notas.length;return (m>0?'+':'')+nf(m,1);})():'—')}${st('Carregamentos',nf(bat.length))}</div>
    ${bat.length?`<p class="note">Vagão: previsto ${nf(bp)} kg · carregado ${nf(br)} kg (${br-bp>0?'+':''}${nf(br-bp)} kg).</p>`:''}
    ${Object.keys(ins).length?`<h3>Insumos gastos no dia</h3>${tabInsumos(ins)}`:''}`):''}
`;
}
/* ---------- Resumo: relatório (imagem ou PDF) ---------- */
function resSecoes(){const R=window.resDados;if(!R)return [];const S_=[];
  S_.push(kv('Rebanho e consumo',[['Lotes ativos',nf(R.A)],['Cabeças',nf(R.cab)],['Peso médio',nf(R.pesoM)+' kg'],['MS/cab',R.tem?nf(R.ms/((R.cabMs!=null?R.cabMs:R.cabO)||NaN),2)+' kg':'—'],['% IMS',R.tem?pc(R.pvP?R.ms/R.pvP*100:NaN,2):'—'],['Custo/cab no dia',R.tem?rs(R.cus/R.cabO):'—']]));
  if(R.tem)S_.push(kv(`Consumo e custo em ${R.dd}`,[['MN total',nf(R.mn)+' kg'],['MS total',nf(R.ms)+' kg'],['Custo ração',rs(R.cr)],['Operacional',rs(R.co)],['Custo do dia',rs(R.cus)]]));
  if(R.mcd)S_.push(kv(`Consumo e custo do mês até ${R.dd}`,[['MN total',nf(R.mmn/1000,1)+' t'],['MS total',nf(R.mms/1000,1)+' t'],['MN/cab/dia',nf(R.mmn/R.mcd,2)+' kg'],['MS/cab/dia',nf(R.mms/R.mcd,2)+' kg'],['Custo ração',rs(R.mcr)],['Operacional',rs(R.mco)],['Custo do mês',rs(R.mcus)],['Custo/cab/dia',rs(R.mcus/R.mcd)],['Despesas lançadas',rs(R.msan)],['Vendas no mês',nf(R.vendas)+' cab'],['Mortes no mês',nf(R.mortes)]]));
  if(R.locs.length)S_.push({cab:'Rebanho por local',cols:[['Local',200,'l'],['Lotes',100,'r'],['Machos',130,'r'],['Fêmeas',130,'r'],['Total',130,'r'],['Peso médio',150,'r']],linhas:R.locs.map(o=>[o.n,nf(o.lotes),nf(o.mac),nf(o.fem),nf(o.cab),nf(o.peso)+' kg'])});
  const tb=(t,a)=>a.length?{cab:t,cols:[['',560,'l'],['Cabeças',280,'r']],linhas:a.map(([k,v])=>[k,nf(v)])}:null;
  [tb('Categoria',R.porCat),tb('Raça',R.porRaca)].forEach(x=>{if(x)S_.push(x);});
  S_.push(kv(`Operação em ${R.dd}`,[['Leituras de cocho',`${nf(R.lidos)} de ${nf(R.Cs)}`],['Nota média',R.notas.length?nf(R.notas.reduce((a,b)=>a+b,0)/R.notas.length,1):'—'],['Carregamentos',nf(R.bat)],['Vagão previsto / carregado',R.bat?`${nf(R.bp)} / ${nf(R.br)} kg`:'—']]));
  if(R.AB.length)S_.push({cab:'Abates previstos nos próximos 60 dias',cols:[['Curral',140,'l'],['Lote',200,'l'],['Cab.',80,'r'],['Peso atual',120,'r'],['Peso abate',120,'r'],['Abate',100,'r'],['Faltam (dias)',120,'r']],
    linhas:R.AB.map(o=>[o.curral||'',o.nome,nf(o.cab),nf(o.atual)+' kg',nf(o.peso)+' kg',dB(o.dia).slice(0,5),o.f===0?'hoje':nf(o.f)])});
  if(R.alertas.length)S_.push({cab:'Atenção',cols:[['',840,'l']],linhas:R.alertas.map(a=>[a])});
  return S_;}
/* Excel do resumo: as mesmas seções da imagem, uma embaixo da outra */
function resXls(){const R=window.resDados;if(!R)return;const S_=resSecoes(),ls=[],larg=[];
  S_.forEach(sc=>{ls.push([{v:sc.cab,s:1}]);const temCab=sc.cols.some(c=>c[0]);if(temCab)ls.push(sc.cols.map(c=>({v:c[0],s:1})));
    (sc.linhas||[]).forEach(l=>ls.push(l.map(v=>xc(v))));if(sc.total)ls.push(sc.total.map(v=>({v:v==null?'':v,s:1})));ls.push([]);
    sc.cols.forEach((c,k)=>{larg[k]=Math.max(larg[k]||12,Math.min(40,Math.round(c[1]/9)));});});
  gExcel(`Resumo ${dB(R.dia).replace(/\//g,'-')}`,[['Resumo',[`Resumo do dia ${dB(R.dia)} · FJK Agropecuária`],ls,larg]]);}
function resImg(){const R=window.resDados;if(!R)return;enviarImg(`Resumo · ${dB(R.dia)}`,resSecoes(),`Resumo ${dB(R.dia).replace(/\//g,'-')}`);}
async function resPdf(){const R=window.resDados;if(!R)return;try{const b=await gImagem(`Resumo · ${dB(R.dia)} · FJK Agropecuária`,resSecoes());
  const im=await createImageBitmap(b),cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);x.drawImage(im,0,0);
  /* imagem comprida: corta em páginas no formato A4 */
  const ph=Math.round(cv.width*1.414),pags=[];for(let y=0;y<cv.height;y+=ph){const c2=document.createElement('canvas');c2.width=cv.width;c2.height=Math.min(ph,cv.height-y);const x2=c2.getContext('2d');x2.fillStyle='#fff';x2.fillRect(0,0,c2.width,c2.height);x2.drawImage(cv,0,-y);pags.push(c2);}
  await compartilharArquivo(fzPdf(pags),`Resumo ${dB(R.dia).replace(/\//g,'-')}.pdf`,'application/pdf');}catch(e){toast('Não consegui gerar o PDF');}}
/* ---------- lotes ---------- */
/* média de todos os dias com trato do lote: MN/cab, MS/cab e % IMS (MS ÷ peso vivo) */
function mediaLote(l,X){const ini=l.ent&&iniH(l,X),fim=fimLote(l)||hojeKey();const m={n:0,mn:0,ms:0,pv:0,nms:0};if(!ini||ini>fim)return m;
  for(let d=ini,i=0;d<=fim&&i<4000;d=somaDias(d,1),i++){const x=diaLoteH(l,d,X);if(!x||!(x.mn>0))continue;m.n++;m.mn+=x.mnCab;if(ok(x.msCab)&&ok(x.pv)){m.ms+=x.msCab;m.pv+=x.pv;m.nms++;}}
  return m;}
/* botões Todos / Confinamento / Pasto com o número de cada um (ex.: Pasto 0/11 ou Pasto 11) */
/* Rações por curral: um botão só — todos marcados mostra "Desmarcar todos", senão "Marcar todos" */
function rcMarcaBt(){const b=document.querySelector('[data-g=rcMarca]');if(!b)return;const X=[...document.querySelectorAll('[data-rc]:not(:disabled)')],todos=X.length&&X.every(x=>x.checked);
  b.dataset.v=todos?'0':'1';b.textContent=todos?'✕ Desmarcar todos':'✓ Marcar todos';}
document.addEventListener('change',e=>{if(e.target.matches&&e.target.matches('[data-rc]'))rcMarcaBt();});
/* filtro de local no padrão do sistema: Local ◀ [Todos / Confinamento / Pasto] ▶ (Todos primeiro) */
const LOC_SET={ntLoc:v=>{GT.ntLoc=v;},evLoc:v=>{GT.evLoc=v;},rcLoc:v=>{GT.loc=v;},filtroLoc:v=>{gLoc=v;}};
function locBotoes(attr,sel,conta,extra){const LO=window.LOC_OPS;if(typeof selSetas==='function'&&LO&&LOC_SET[attr])return `<div class="gCoLocNav">${selSetas('Local',LO,Math.max(0,LO.findIndex(o=>o[0]===(sel||'T'))),`data-g="locP" data-a="${attr}" data-v0="${sel||'T'}" data-n`,`data-locsel="${attr}"`)}</div>`;
  return locBotoesAnt(attr,sel,conta,extra);}
function locBotoesAnt(attr,sel,conta,extra){conta=null;return `<div class="linhas gFiltro">${[['T','Todos'],['C',ICO_C+' Confinamento'],['P','🌿 Pasto']].map(([k,r])=>{const n=conta?conta(k):null;return `<button data-g="${attr}" data-l="${k}" class="${sel===k?'sel':''}"${extra||''}>${r}${n!=null?`<small> ${n}</small>`:''}</button>`;}).join('')}</div>`;}
const doLocal=(k,c)=>k==='T'||linhaDe(c)===k;
/* Gestão › Animais: submenu com tudo dos lotes e da entrada/saída de animais */
function tAnimais(){const B=(c,ic,tx,at,cl)=>`<button type="button" style="--c:${c}"${cl?` class="${cl}"`:''} ${at}><span class="gIc">${ic}</span><span>${tx}</span></button>`;
  return `<section class="panel gAniPanel"><div class="gAniTiles">
    ${B('#3f80c4','➕','Novo lote','data-g="novoLote"')}${B('#24507f','🐂','Lotes ativos','data-g="ir" data-t="lotes"')}
    ${B('#2e8b3d','📥','Entrada de<br>animais','data-g="ir" data-t="entradas"')}${B('#c62828','📤','Saída de<br>animais','data-g="ir" data-t="saidas"')}
    ${B('#b8860b','⚖️','Pesagem','data-g="ir" data-t="pesNova"')}${B('#7b4fa0','🔒','Lotes<br>finalizados','data-g="ir" data-t="lotes" data-enc="1"')}
    ${B('#0f7c80','🧮','Simulação<br>de venda','data-g="ir" data-t="simul"')}${B('#24507f','📈','Relatórios','data-g="raiz" data-t="rels"')}
    ${(()=>{const n=typeof sispPend==='function'?sispPend().length:0;return B(n?'#e65100':'#5d6b77','🔄',`Do sistema${n?`<br><b>${n} pendente${n>1?'s':''}</b>`:''}`,'data-g="ir" data-t="sisPend"');})()}</div></section>`;}
/* resultado do lote: considerar ou desconsiderar (relatório feito só para ter média / lançamento, resultado fictício) */
const resDesc=l=>!!(l&&l.resDesc);
const resBts=(l,mini)=>{const d=resDesc(l);if(mini)return `<span class="gResTag ${d?'no':'ok'}">${d?'⛔ Relatório NÃO':'✅ Relatório OK'}</span>`;
  return `<label class="gResLin ${d?'no':'ok'}"><span>Considerar resultado deste relatório</span><select data-rescons="${l.uid}"><option value="1"${d?'':' selected'}>Sim</option><option value="0"${d?' selected':''}>Não</option></select></label>
  <div class="gResObs ${d?'no':'ok'}"><label for="gResObs">Observação deste relatório</label><textarea id="gResObs" data-resobs="${l.uid}" rows="2" placeholder="Escreva aqui alguma observação sobre este relatório">${esc(l.resObs||'')}</textarea></div>`;};
/* nome do lote e observação do relatório: sempre em letra MAIÚSCULA (já enquanto digita; teclado já abre em maiúscula) */
const ehMaiusc=x=>x&&x.matches&&(x.matches('textarea[data-resobs]')||/^(gf_\w*[Oo]bs\w*|fzObs|gResObs|gf_cnome)$/.test(x.id||'')||(x.id==='gf_nome'&&GT&&(GT.t==='loteForm'||GT.t==='entNova')));   // todo campo de observação + nome do lote
document.addEventListener('focusin',e=>{const x=e.target;if(!ehMaiusc(x))return;x.setAttribute('autocapitalize','characters');x.style.textTransform='uppercase';});
document.addEventListener('input',e=>{const x=e.target;if(!ehMaiusc(x))return;const v=x.value,u=v.toUpperCase();if(v===u)return;const a=x.selectionStart,b=x.selectionEnd;x.value=u;try{x.setSelectionRange(a,b);}catch(_){}});
document.addEventListener('change',e=>{const x=e.target;if(!x.matches||!x.matches('#gBox textarea[data-resobs]'))return;if(typeof bloqueado==='function'&&bloqueado()){gRender();return;}
  const l=G.it[x.dataset.resobs];if(!l)return;const v=x.value.trim().toUpperCase();if((l.resObs||'')===v)return;const c=JSON.parse(JSON.stringify(l));c.resObs=v;gPut(c);toast('Observação salva');});
document.addEventListener('change',e=>{const s_=e.target;if(!s_.matches||!s_.matches('#gBox select[data-rescons]'))return;if(typeof bloqueado==='function'&&bloqueado()){gRender();return;}
  const l=G.it[s_.dataset.rescons];if(!l)return;const c=JSON.parse(JSON.stringify(l)),d=s_.value==='0';if(!!c.resDesc===d)return;c.resDesc=d;gPut(c);toast(d?'Não considerar este relatório (fica em vermelho)':'Considerar este relatório');const y=window.scrollY;gRender();window.scrollTo({top:y});});
function tLotes(t){
  const hj=hojeKey(),X=gCtx(),loc=gLoc,noLocal=l=>loc==='T'||linhaDe(curralEm(l,fimLote(l)||hj))===loc;
  const curDe=l=>curralEm(l,fimLote(l)||hj),base0=gTodos('lote').filter(noLocal).filter(l=>t.enc?!ativo(l):ativo(l));
  const curOps=[['','Todos']].concat([...new Set(base0.map(curDe).filter(Boolean))].sort(alfa).map(n=>[n,n]));if(gLotCur&&!curOps.some(o=>o[0]===gLotCur))gLotCur='';
  const noPer=l=>{const f=fimLote(l)||'';return (!gArqIni||f>=gArqIni)&&(!gArqFim||f<=gArqFim);};   // arquivados: data do fechamento dentro do período
  const todosL=gTodos('lote').filter(noLocal).filter(l=>!gLotCur||curDe(l)===gLotCur).filter(l=>!t.enc||gResFil==='T'||(gResFil==='N')===resDesc(l)),lista=(t.enc?todosL.filter(l=>!ativo(l)&&noPer(l)).sort((a,b)=>(fimLote(b)||'').localeCompare(fimLote(a)||'')||porNome(a,b)):todosL.filter(ativo).sort(porCurral));
  const navCur=typeof selSetas==='function'?`<div class="gCoLocNav">${selSetas('Curral',curOps,Math.max(0,curOps.findIndex(o=>o[0]===gLotCur)),'data-g="lotCurP" data-n','data-lotcsel')}</div>${t.enc?`<div class="gCoLocNav">${selSetas('Relatório',RES_OPS,Math.max(0,RES_OPS.findIndex(o=>o[0]===gResFil)),'data-g="resFilP" data-n','data-resfsel')}</div>`:''}`:'';
  const cards=lista.map(l=>{const fim=fimLote(l),ref=fim&&fim<hj?fim:hj,cab=fim&&fim<hj?cabPres(l,ref):cabEm(l,ref),r=racaoEm(l,ref),c=curralEm(l,ref),m=mediaLote(l,X);
    const sub=[sexoTxt(l.sexo),l.raca,catNorm(l.cat)].filter(Boolean).join(' · ');
    const ab=gLotAb.has(l.uid);
    if(t.enc)return `<div class="gLote gLoteV gLoteMin gLoteArq${gArqSel&&gArqDesm.has(l.uid)?' gArqFora':''}${resDesc(l)?' gResDescL':''}"><div class="gLoteTopo">${gArqSel?`<label class="gArqChk"><input type="checkbox" data-arqchk="${l.uid}"${gArqDesm.has(l.uid)?'':' checked'}></label>`:''}<div class="gLoteSeloAb">${seloCurral(c)}<div class="gFechDt">🔒 Finalizado em <b>${fim?dB(fim):'—'}</b></div>${resBts(l,true)}<button type="button" class="lima gLoteAbrir" data-g="lote" data-id="${l.uid}">Abrir lote ›</button></div>
      <div class="gLoteInfo">${(()=>{const C=calcLoteFix(l),lu=C.lucro,sub2=[l.raca,catNorm(l.cat)].filter(Boolean).join(' · ');return `<span class="gArqLin1"><b class="gArqNome">${esc(l.nome)}</b></span>${sub2?`<span class="gArqLin1">${esc(sub2)}</span>`:''}<span class="gArqLin1"><span class="gRacLote">🌾 ${esc(r?r.nome:'sem ração')}</span></span><span class="gArqLin1 gLucLin">Ent ${dCurto(l.ent.dia)} · <b>${nf(Math.max(0,difDias(l.ent.dia,ref)))}</b> dias</span>
        <span class="gLoteResumo"><b>${nf(C.cabE)}</b> entradas${ok(C.pesoE)?` · <b style="white-space:nowrap">${nf(C.pesoE,0)} kg</b>`:''}</span><span class="gLoteResumo gLucLin" style="font-size:.93em">${vendTxt(l,C.cabV,'</span><span class="gLoteResumo gLucLin" style="font-size:.93em">')}${ok(C.pesoV)&&!(C.trP&&C.trP.cab>0)?` · <b style="white-space:nowrap">${nf(C.pesoV,0)} kg</b>`:''}</span>${C.trP&&C.trP.cab>0&&ok(pSaiT(C))?`<span class="gLoteResumo">saída média <b style="white-space:nowrap">${nf(pSaiT(C),0)} kg</b> <small>(vend. + transf.)</small></span>`:''}${C.mortes?`<span class="gLoteResumo"><b>${nf(C.mortes)}</b> mortes</span>`:''}${C.cabRet?`<span class="gLoteResumo"><b>${nf(C.cabRet)}</b> retirados</span>`:''}${C.cabT-(C.cabRet||0)>0&&C.faltas?`<span class="gLoteResumo gLucLin"><b>${nf(C.cabT-(C.cabRet||0))}</b> transf + <b>${nf(C.faltas)}</b> faltantes</span>`:C.cabT-(C.cabRet||0)>0?`<span class="gLoteResumo"><b>${nf(C.cabT-(C.cabRet||0))}</b> transferidos</span>`:C.faltas?`<span class="gLoteResumo"><b>${nf(C.faltas)}</b> animais faltantes</span>`:''}
        ${ok(C.diaria)&&C.diaria>0?`<span class="gLoteResumo gLucLin">Diária <b>${nf(C.diaria,2)}</b>/cab/dia</span>`:''}${ok(lu)?(()=>{const cor=`style="color:${lu>=0?'#2e7d32':'#c62828'}"`,P=lu>=0?'Lucro':'Prejuízo';return `<span class="gLoteResumo gLucLin" ${cor}>${P} <b>${nf(lu,2)}</b>/tot</span>${ok(C.lucroCab)?`<span class="gLoteResumo gLucLin" ${cor}>${P} <b>${nf(C.lucroCab,2)}</b>/cab</span>`:''}${ok(C.rentabM)?`<span class="gLoteResumo gLucLin" ${cor}>${P} <b>${pc(C.rentabM,2)}</b> a.m.</span>`:''}`;})():''}
        `;})()}</div></div>${(l.resObs||'').trim()?`<div class="gArqObs"><b>OBS:</b> ${esc(l.resObs.trim())}</div>`:''}</div>`;
    return `<div class="gLote gLoteV gLoteMin${ab?' aberto':''}" data-g="loteTog" data-id="${l.uid}" role="button" tabindex="0"><div class="gLoteTopo">${seloCurral(c)}
      <div class="gLoteInfo"><b>${esc(l.nome)}</b>${sub?`<span>${esc(sub)}</span>`:''}
      <span class="gRacLote">🌾 ${esc(r?r.nome:'sem ração')}</span>
      ${t.enc?(()=>{const C=calcLoteFix(l),lu=C.lucro;return `<span>Fechado em <b>${fim?dB(fim):'—'}</b> · entrada ${dCurto(l.ent.dia)}</span>
        <span class="gLoteResumo"><b>${nf(C.cabE)}</b> entradas · ${vendTxt(l,C.cabV)}${C.mortes?` · <b>${nf(C.mortes)}</b> mortes`:''}${C.cabRet?` · <b>${nf(C.cabRet)}</b> retirados`:''}${C.cabT-(C.cabRet||0)>0?` · <b>${nf(C.cabT-(C.cabRet||0))}</b> transferidos`:''}${C.faltas?` · <b>${nf(C.faltas)}</b> animais faltantes`:''} · <b>${nf(Math.max(0,difDias(l.ent.dia,ref)))}</b> dias</span>
        ${ok(lu)?`<span class="gLoteResumo" style="color:${lu>=0?'#2e7d32':'#c62828'}">${lu>=0?'Lucro':'Prejuízo'} <b>${rs(lu)}</b>${ok(C.lucroCab)?` · ${rs(C.lucroCab)}/cab`:''}${ok(C.rentab)?` · ${rentTx(C.rentab,C.rentabM)}`:''}</span>`:''}
        ${l.ent&&l.ent.unid!=='transf'&&!l.apDe?`<span class="gLoteResumo" style="opacity:.75">📌 Compra ${esc(cmpFixTxt(l))}</span>`:''}`;})()
      :`${l.ent.dia>hj?`<span>Entra em ${dB(l.ent.dia)}</span>`:''}
      <span class="gLoteResumo"><b>${nf(cab)}</b> cab · <b>${nf(Math.max(0,difDias(l.ent.dia,ref)))}</b> dias</span>`}</div><span class="gLoteSeta" aria-hidden="true">▼</span></div>${ab?`<div class="gLoteInfo gLoteBaixo">
      <div class="gLoteNums4"><span><b>${nf(cab)}</b> cab</span><span><b>${nf(pesoEntMed(l)||0)}</b> kg entrada</span><span><b>${nf(pesoEm(l,ref))}</b> kg projetado</span><span><b>${nf(Math.max(0,difDias(l.ent.dia,ref)))}</b> dias</span></div>
      ${(()=>{const A=ativo(l)?projAbate(l):null;if(!A)return `<div class="gLoteNums4 gAbate"><span><b>—</b> peso final projetado</span><span><b>—</b> previsão de abate</span><small>Para ver a previsão, coloque no lote o peso desejado ou os dias de cocho.</small></div>`;
        const f=difDias(hj,A.dia);return `<div class="gLoteNums4 gAbate"><span><b>${nf(A.peso)}</b> kg final projetado</span><span><b>${dB(A.dia).slice(0,5)}/${A.dia.slice(2,4)}</b> previsão de abate</span><span><b>${f<0?'atrasado':f===0?'hoje':nf(f)}</b> ${f<0?nf(-f)+' dias':f===0?'':'dias para o abate'}</span><span>previsão calculada pelo ${esc(A.por)}</span></div>`;})()}
      <div class="gLoteNums4 gMed"><span><b>${m.n?nf(m.mn/m.n,1):'—'}</b> MN/cab</span><span><b>${m.nms?nf(m.ms/m.nms,2):'—'}</b> MS/cab</span><span><b>${m.nms?pc(m.pv/m.nms,2):'—'}</b> % IMS</span><span><b>${nf(m.n)}</b> dias c/ trato</span></div>
      ${(()=>{const C=calcLoteFix(l),V=vendaEst(l,C),cr=ok(V.res)?(V.res>=0?'pos':'neg'):'',dl=Math.max(0,difDias(l.ent.dia,ref)),rc=V.real&&ok(C.lucroCab)?C.lucroCab:(ok(V.res)&&cabRes(C)>0?V.res/cabRes(C):NaN),   /* lote encerrado (0 cab): resultado por cabeça vendida */rcd=ok(rc)&&dl?rc/dl:NaN,crc=v=>ok(v)?(v>=0?'pos':'neg'):'';
        return `<div class="gLoteNums4 gCus"><span><b>${ok(C.custoCabDia)?rs(C.custoCabDia):'—'}</b> custo/cab/dia</span><span><b>${C.cabE?rs((C.alim+C.op)/C.cabE):'—'}</b> custo/cab/total</span><span><b>${C.cabE?rs(C.compra/C.cabE):'—'}</b> custo/compra/cab</span><span><b>${rs(C.custo)}</b> custo/lote/total</span>
        <span><b>${ok(V.venda)?rs(V.venda):'—'}</b> ${V.real?'venda':'venda estimada'}</span><span class="${cr}"><b>${ok(V.res)?rs(V.res):'—'}</b> ${V.real?'resultado':'resultado estimado'}</span><span class="${crc(rc)}"><b>${ok(rc)?rs(rc):'—'}</b> resultado/cab/total</span><span class="${crc(rcd)}"><b>${ok(rcd)?rs(rcd):'—'}</b> resultado/cab/dia</span></div>`;})()}
      <button type="button" class="lima gLoteAbrir" data-g="lote" data-id="${l.uid}">Abrir lote ›</button>
      <small class="gLoteDica">Médias de todos os tratos do lote · custo/cab/total = tratos por cabeça (sem a compra) · custo/lote/total inclui a compra · resultado/cab/dia = resultado/cab/total ÷ dias do lote · venda estimada = cabeças × peso projetado × rendimento × preço da @ (editar lote › Estimativa de venda) · toque no quadro para minimizar</small></div>`:''}</div>`;}).join('');
  return `${voltarAni()}<section class="panel"><div class="curhead gLotesTopo"><h2>${t.enc?'Lotes finalizados':'Lotes ativos'} <span class="note">${lista.length}</span></h2>
      <span class="gLotesBts">${t.enc?'':'<button type="button" class="mini lima" data-g="novoLote">+ Novo lote</button>'}</span></div>
    ${t.enc?`<div class="gForm gHistPer"><div class="gCampo meia"><label>Fechados de</label><input type="date" data-arqdt="ini" value="${gArqIni}"></div><div class="gCampo meia"><label>até</label><input type="date" data-arqdt="fim" value="${gArqFim}"></div></div>${gArqIni||gArqFim?'<div class="row"><button type="button" class="mini" data-g="arqLimpa">✕ Todas as datas</button></div>':''}`:''}
    ${typeof selSetas==='function'&&window.LOC_OPS?`<div class="gCoLocNav">${selSetas('Local',LOC_OPS,Math.max(0,LOC_OPS.findIndex(o=>o[0]===loc)),'data-g="lotLocP" data-n','data-lotlsel')}</div>`:locBotoes('filtroLoc',loc)}${navCur}
    ${!t.enc?`<div class="row gLotesAbre">${lista.length>1&&!t.enc?(lista.every(l=>gLotAb.has(l.uid))?`<button type="button" class="mini" data-g="lotTodos" data-v="0">▲ Minimizar todos</button>`:`<button type="button" class="mini" data-g="lotTodos" data-v="1">▼ Abrir todos</button>`):''}</div>`:''}
    ${t.enc&&lista.length?(()=>{const nS=lista.filter(l=>!gArqDesm.has(l.uid)).length;return `<div class="gArqSelBar"><button type="button" class="mini${gArqSel?' sel':''}" data-g="arqSel">☑ ${gArqSel?`Selecionando · ${nS} de ${lista.length} no relatório`:'Selecionar lotes para o relatório'}</button>${gArqSel?`<div class="gArqSelBts"><button type="button" class="mini" data-g="arqTodos">Marcar todos</button><button type="button" class="mini" data-g="arqNenhum" data-ids="${lista.map(l=>l.uid).join(',')}">Desmarcar todos</button><button type="button" class="mini dangerfill" data-g="arqSel">✕ Cancelar</button></div>`:''}</div>`;})():''}
    ${lista.length?`<div class="row compart fz3 lotesExp"><button class="verde" data-g="lotesPdf" data-enc="${t.enc?'1':''}">📄 PDF</button><button class="verde" data-g="lotesImg" data-enc="${t.enc?'1':''}">🖼 Foto</button><button class="verde" data-g="lotesXls" data-enc="${t.enc?'1':''}">📊 Excel</button></div>`:''}
    ${t.enc?'':painelFaltas()}
    ${cards||`<p class="note">${t.enc?'Nenhum lote finalizado.':'Nenhum lote ainda. Toque em “+ Novo lote”.'}</p>`}
</section>`;
}
/* animais que faltaram num fechamento: o custo fica separado até serem achados */
function gravarFalta(l,d,cab,peso,share,obs,modo){const K=custoAteDia(l,d),cst={};['compra','alim','op','outros'].forEach(k=>cst[k]=Math.round(K[k]*share*100)/100);
  gPut({uid:novoId('sai'),tipo:'saida',mot:'falta',lote:l.uid,dia:d,cab,peso:Math.round(peso*100)/100,pesoE:Math.round((modo==='entrada'?peso:pesoEntMed(l))*100)/100,fmodo:modo==='entrada'?'entrada':'atual',diaE:l.ent.diaE||l.ent.dia,cst,custo:Object.values(cst).reduce((a,v)=>a+v,0),achados:[],obs:obs||''});}
/* lançamento avulso de animais faltantes: saem do lote pendentes, levando a parte deles da compra e dos custos até a data (fora do resultado do lote) */
function tFaltaNova(t){const l=G.it[t.id];if(!l)return '';const hj=hojeKey();
  return `<section class="panel"><div class="gForm">${[{k:'nDia',l:'Data',t:'dia',v:hj,meia:1},{k:'nCab',l:'Quantidade',t:'num',meia:1},
    {k:'nPeso',l:'Peso médio',suf:'kg/cab',t:'num',meia:1,ph:'em branco = projetado'},{k:'nPesoT',l:'Peso total',suf:'kg',t:'num',meia:1},{k:'nObs',l:'Observação',ph:'ex.: brincos 1023, 1045'}].map(campo).join('')}</div>
    <div id="gFnRes" class="gApRes"></div>
    <p class="note">Ficam <b>pendentes</b>, com o custo separado, fora do relatório e do resultado do lote. Se forem achados, use “Achou ▸” em Lotes.</p>
    <button class="primary" data-g="salvaFaltaNova" data-id="${l.uid}">Lançar animais faltantes</button></section>`;}
function faltaNovaCalc(l,d,cab,peso){const tem=cabPres(l,d),pm=pesoEm(l,d),p=peso>0?peso:pm,K=custoAteDia(l,d),base=tem>0&&ok(pm)?tem*pm:0,cst={};
  ['compra','alim','op','outros'].forEach(k=>{const sh=k==='compra'?(tem>0?cab/tem:0):(base>0?cab*p/base:0);cst[k]=Math.round((+K[k]||0)*Math.min(1,sh)*100)/100;});
  return {tem,pm,p,cst,tot:Object.values(cst).reduce((a,v)=>a+v,0)};}
function fnPrevia(){const l=G.it[GT.id],box=$('gFnRes');if(!l||!box)return;const d=fv('nDia')||hojeKey(),cab=fn('nCab');if(!(cab>0)){box.innerHTML='';return;}
  const X=faltaNovaCalc(l,d,cab,fn('nPeso'));box.innerHTML=`<div class="stat gStat3">${st('Quantidade',`${nf(cab)} de ${nf(X.tem)}`,cab>X.tem?'bad':'')}${st('Peso',nf(X.p,1)+` kg<small>lote ${nf(X.pm,1)} kg</small>`)}${st('Custo separado',rs(X.tot))}</div>`;}
function salvaFaltaNova(id){const l=G.it[id];if(!l)return;const d=fv('nDia'),cab=fn('nCab'),peso=fn('nPeso');
  if(!d||!(cab>0))return toast('Coloque a data e a quantidade');if(d<l.ent.dia)return toast('A data é antes da entrada do lote');if(d>hojeKey())return toast('A data não pode ser depois de hoje');
  const X=faltaNovaCalc(l,d,cab,peso);if(cab>X.tem)return toast(`Nessa data o lote tem ${nf(X.tem)} animais`);
  gPut({uid:novoId('sai'),tipo:'saida',mot:'falta',lote:l.uid,dia:d,cab,peso:Math.round(X.p*100)/100,pesoE:Math.round(pesoEntMed(l)*100)/100,fmodo:'atual',diaE:l.ent.diaE||l.ent.dia,cst:X.cst,custo:X.tot,achados:[],obs:fv('nObs')||''});
  try{recalcCurral(curralEm(l,d),d);}catch(e){}toast(`${nf(cab)} animais faltantes lançados`);return gVoltar();}
/* ---------- relatório: animais faltantes (origem, data, pesos, custo separado e situação) ---------- */
function faltRelLinhas(ini,fim,sit){return gTodos('saida').filter(s=>s.mot==='falta'&&!s.del&&G.it[s.lote]&&!G.it[s.lote].del&&(!ini||s.dia>=ini)&&(!fim||s.dia<=fim))
  .map(s=>{const l=G.it[s.lote],p=faltaPend(s),ach=(s.achados||[]).map(a=>G.it[a]).filter(x=>x&&!x.del),cAch=(+s.cab||0)-p,FP=(()=>{try{return faltaPesos(s,l);}catch(e){return {};}})();
    const dests=[...new Set(ach.map(x=>{const d=G.it[x.lote];return d?d.nome:'';}).filter(Boolean))];
    return {s,l,c:curralEm(l,s.dia)||'—',p,cAch,pe:ok(FP.pe)?FP.pe:+s.pesoE,pAt:ok(FP.pAt)?FP.pAt:+s.peso,custo:+s.custo||0,custoP:(+s.custo||0)*p/(+s.cab||1),sit:p>0?(cAch>0?`pendente ${nf(p)} · achados ${nf(cAch)}`:'pendente'):`achados${dests.length?' → '+dests.join(', '):''}`};})
  .filter(x=>sit!=='P'||x.p>0).sort((a,b)=>a.s.dia<b.s.dia?1:a.s.dia>b.s.dia?-1:alfa(a.c,b.c));}
function faltRelExp(ini,fim,sit){const R=faltRelLinhas(ini,fim,sit);
  window.__hExp={nome:'Animais faltantes',per:ini||fim?`${ini?dB(ini):'início'} a ${fim?dB(fim):'hoje'}`:'todos',
    cols:[['Data',110,'l','dia'],['Lote de origem',240,'l'],['Curral',140,'l'],['Cab.',70,'r','int'],['Peso entrada (kg)',150,'r'],['Peso no dia (kg)',150,'r'],['Custo separado (R$)',170,'r','rs'],['Pendentes',100,'r','int'],['Situação',260,'l'],['Observação',220,'l']],
    linhas:R.map(x=>[x.s.dia,x.l.nome,x.c,+x.s.cab||0,ok(x.pe)?nf(x.pe,1):'—',ok(x.pAt)?nf(x.pAt,1):'—',x.custo,x.p,x.sit,x.s.obs||'']),
    total:['TOTAL','','',R.reduce((a,x)=>a+(+x.s.cab||0),0),'','',R.reduce((a,x)=>a+x.custo,0),R.reduce((a,x)=>a+x.p,0),'','']};return R.length;}
function tFaltRel(t){const hj=hojeKey(),f=GT.fF=Object.assign({ini:'',fim:'',sit:'T'},GT.fF||{}),R=faltRelLinhas(f.ini,f.fim,f.sit);faltRelExp(f.ini,f.fim,f.sit);
  const pend=R.reduce((a,x)=>a+x.p,0),cP=R.reduce((a,x)=>a+x.custoP,0);
  return `<section class="panel"><h2>Animais faltantes</h2>
    <div class="gForm"><div class="gCampo meia"><label for="gFrIni">De</label><input type="date" id="gFrIni" value="${f.ini}"></div><div class="gCampo meia"><label for="gFrFim">Até</label><input type="date" id="gFrFim" value="${f.fim}"></div>
    <div class="gCampo"><label for="gFrSit">Situação</label><select id="gFrSit"><option value="T"${f.sit!=='P'?' selected':''}>Todos</option><option value="P"${f.sit==='P'?' selected':''}>Só pendentes</option></select></div></div>
    ${R.length?`<div class="stat gStat3">${st('Lançamentos',nf(R.length))}${st('Pendentes',nf(pend)+' cab')}${st('Custo pendente',rs(cP))}</div>${histExpBts(R.length)}
    <div class="gFrLista">${R.map(x=>`<div class="gFrIt"><div class="gFrL1"><b>${dCurto(x.s.dia)}</b><a class="gLink" data-g="lote" data-id="${x.l.uid}">${esc(x.l.nome)}</a><span>${nf(+x.s.cab||0)} cab · ${rs(x.custo)}</span></div>
      <small>${esc(x.c)} · entrada ${ok(x.pe)?nf(x.pe,1):'—'} kg · no dia ${ok(x.pAt)?nf(x.pAt,1):'—'} kg${x.s.obs?' · '+esc(x.s.obs):''}</small>
      <div class="gFrL2"><span class="${x.p>0?'bad':'ok'}">${esc(x.sit)}</span>${x.p>0?`<button class="mini lima" data-g="ir" data-t="achouForm" data-id="${x.s.uid}">Achou ▸</button>`:''}</div></div>`).join('')}</div>`:'<p class="note">Nenhum animal faltante nesse filtro.</p>'}
  </section>`;}
/* editar um lançamento de "faltou / sumiu" */
function tFaltaForm(t){const s=G.it[t.sid],l=s&&G.it[s.lote];if(!s||s.del||!l)return '<section class="panel"><p class="note">Lançamento não encontrado.</p></section>';
  if((s.achados||[]).length)return `<section class="panel"><h2>Animais faltantes · ${esc(l.nome)}</h2><p class="aviso warn">Esses animais já foram achados e lançados em outro lote. Para alterar, apague antes a entrada deles lá.</p></section>`;
  return `<section class="panel"><h2>Animais faltantes · ${esc(l.nome)}</h2><div class="gForm">${[{k:'fDia',l:'Data',t:'dia',v:s.dia,meia:1},{k:'fCab',l:'Quantidade que faltou',t:'num',v:s.cab,meia:1},
    {k:'fPeso',l:'Peso médio',suf:'kg',t:'num',v:s.peso,meia:1},
    {k:'fObs',l:'Observação',v:s.obs||'',ph:'ex.: brincos 1023, 1045'}].map(campo).join('')}</div>
    <p class="note">O custo deles é refeito na mesma proporção do lançamento: mais animais ou mais peso levam mais custo.</p>
    <button class="primary" data-g="salvaFalta" data-id="${s.uid}">Salvar alteração</button></section>`;}
function salvaFalta(uid){const s=G.it[uid],l=s&&G.it[s.lote];if(!s||!l)return;const d=fv('fDia'),cab=fn('fCab'),peso=fn('fPeso'),modo=s.fmodo==='entrada'?'entrada':'atual';
  if(!d||!(cab>0)||!(peso>0))return toast('Coloque a data, a quantidade e o peso');if(d<l.ent.dia)return toast('A data é antes da entrada do lote');if(d>hojeKey())return toast('A data não pode ser depois de hoje');
  const tem=cabPres(l,d,saidasDe(l).filter(x=>x.uid!==uid));if(cab>tem)return toast(`Nessa data o lote tem ${nf(tem)} animais`);
  gDel(uid);   /* custo de antes calculado sem este lançamento (como quando foi lançado) */
  const K0=custoAteDia(l,s.dia),t0=['compra','alim','op','outros'].reduce((a,k)=>a+(+K0[k]||0),0),sh0=t0>0?(+s.custo||0)/t0:0,f=(cab*peso)/((+s.cab||1)*(+s.peso||peso)),share=Math.min(1,sh0*f);
  gravarFalta(l,d,cab,peso,share,fv('fObs'),modo);toast('Falta alterada');return gVoltar();}
const campoFaltas=(pre,F,attr)=>{const A=k=>attr?`data-fc="${k}"`:`id="${pre}${k}"`;return `<details class="gMais gFaltas"${gNum(F.falta)>0?' open':''}><summary><b>Animais faltantes</b> <small class="note">toque para abrir e lançar</small></summary><div class="gForm"><div class="gCampo meia"><label>Quantidade que faltou</label><input type="text" inputmode="decimal" ${A('falta')} value="${esc(F.falta||'')}" placeholder="0" autocomplete="off"></div>
  <div class="gCampo meia"><label>Calcular o custo pelo</label><select ${A('fmodo')}><option value="atual"${F.fmodo!=='entrada'?' selected':''}>Peso de agora / da venda</option><option value="entrada"${F.fmodo==='entrada'?' selected':''}>Peso de entrada</option></select></div>
  <div class="gCampo meia"><label>Peso médio <span class="gSuf">(kg)</span></label><input type="text" inputmode="numeric" class="gD2" ${A('fpeso')} value="${esc(f2(F.fpeso))}" placeholder="em branco = média do lote" autocomplete="off"></div>
  <div class="gCampo meia"><label>Peso total <span class="gSuf">(kg)</span></label><input type="text" inputmode="numeric" class="gD2" ${A('fpesoT')} value="${esc(f2(F.fpesoT))}" autocomplete="off"></div>
  <div class="gCampo"><label>Observação</label><textarea ${A('fobs')} rows="2" style="min-height:0;height:auto" placeholder="ex.: brincos 1023, 1045">${esc(F.fobs||'')}</textarea></div></div>
  <p class="note">Saem do lote levando o custo deles. <b>Peso de entrada</b>: o custo é a parte que eles eram do peso de entrada do lote. <b>Peso de agora/venda</b>: entra na conta junto com o peso dos vendidos e dos outros. O custo fica separado em Lotes › “Animais faltantes” até serem achados.</p></details>`;};
function faltaCalc(l,d,tem,F,pesoRef){const cab=Math.max(0,gNum(F.falta)||0),modo=F.fmodo==='entrada'?'entrada':'atual',pm=gNum(F.fpeso),pt=gNum(F.fpesoT);
  const pE=pesoEntMed(l),p=pm>0?pm:(pt>0&&cab>0?pt/cab:(modo==='entrada'?pE:(pesoRef>0?pesoRef:pesoEm(l,d))));
  if(modo==='entrada'){const base=tem*pE;return {cab,modo,p,kg:0,fixo:base>0?Math.min(1,cab*p/base):0};}
  return {cab,modo,p,kg:cab*(p>0?p:0),fixo:null};}
/* pesos dos animais que faltaram: peso de entrada e peso projetado no dia em que faltaram.
   Se o peso guardado é o de ENTRADA (modo "peso de entrada", ou igual ao peso de entrada de uma das compras do lote), o projetado = entrada + ganho/dia × dias até faltarem. */
function faltaPesos(s,o){const g=+o.gmd||0,proj=(pe,de)=>Math.round((pe+g*Math.max(0,difDias(de,s.dia)))*100)/100;
  if(s.fmodo==='entrada')return {pe:+s.peso,pAt:proj(+s.peso,s.diaE||o.ent.dia)};
  if(s.pesoE!=null)return {pe:+s.pesoE,pAt:+s.peso};
  const grupos=[{peso:+(o.ent.pesoE||o.ent.peso),dia:o.ent.diaE||o.ent.dia}].concat(entradasDe(o).map(x=>({peso:+(x.pesoE||x.peso),dia:x.diaE||x.dia}))),gm=grupos.find(x=>Math.abs(x.peso-(+s.peso))<0.6);
  if(gm)return {pe:gm.peso,pAt:proj(gm.peso,gm.dia)};
  return {pe:pesoEntMed(o),pAt:+s.peso};}
const faltaPend=s=>Math.max(0,(+s.cab||0)-(s.achados||[]).reduce((a,x)=>a+(+x.cab||0),0)-(s.excl?+s.excl.cab||0:0));   // excl = pendentes excluídos (não vão mais ser achados)
function faltasAbertas(){return gTodos('saida').filter(s=>s.mot==='falta'&&faltaPend(s)>0&&G.it[s.lote]&&!G.it[s.lote].del).sort(porDia);}
function painelFaltas(){const F=faltasAbertas();if(!F.length)return '';
  return `<div class="gApInfo gFaltas"><b>Animais faltantes</b>${F.map(s=>{const p=faltaPend(s),c=(+s.custo||0)*p/(+s.cab||1);return `<span class="gFaltaLin">${nf(p)} cab do <b>${esc(G.it[s.lote].nome)}</b> · ${dB(s.dia)} · ${rs(c)}${s.obs?` · ${esc(s.obs)}`:''}<button class="mini lima" data-g="ir" data-t="achouForm" data-id="${s.uid}">Achou ▸</button><button class="mini danger" data-g="faltaExcl" data-id="${s.uid}">✕ Excluir</button></span>`;}).join('')}</div>`;}
function tAchouForm(t){const s=G.it[t.id],o=G.it[s.lote],hj=hojeKey(),p=faltaPend(s),dest=lotesAtivos().sort(porCurral);t.dest=t.dest||'__novo';
  return `${voltar()}<section class="panel"><h2>Achou os animais · ${esc(o.nome)}</h2>
    <p class="note">Faltaram ${nf(+s.cab)} cab em ${dB(s.dia)} (${nf(s.peso,1)} kg cada, ${s.obs?esc(s.obs)+', ':''}custo separado ${rs(+s.custo||0)}). Ainda faltam ${nf(p)}.</p>
    <div class="gForm">${[{k:'aDest',l:'Vão para o lote',t:'sel',op:[['__novo','＋ Criar lote novo']].concat(dest.map(x=>[x.uid,`${curralEm(x,hj)} · ${x.nome} · ${nf(cabAtual(x))} cab`])),v:t.dest,busca:1},
      {k:'aDia',l:'Data',t:'dia',v:hj,meia:1},{k:'aCab',l:'Quantidade achada',t:'num',v:p,meia:1},{k:'aPeso',l:'Peso médio',suf:'kg',t:'num',v:Math.round(faltaPesos(s,o).pAt||0),meia:1,ajuda:`Vem o peso projetado do dia em que faltaram (${dB(s.dia)}). Se pesar agora, pode trocar.`}].map(campo).join('')}</div>
    <div id="gAchNovo"${t.dest==='__novo'?'':' hidden'}>${campoLoteNovo('id="gf_tN_',{nome:o.nome+' (achados)'},o)}</div>
    ${(()=>{const c=s.cst||{},tr=(+c.alim||0)+(+c.op||0)+(+c.outros||0),FP=faltaPesos(s,o),pe=FP.pe;return `<p class="note">Entram como <b>transferência sem venda</b>: levam o peso de entrada (${nf(pe,1)} kg), o peso projetado do dia em que faltaram (${nf(FP.pAt||0,1)} kg) e só o custo de alimentação, operacional e outros (${rs(tr/(+s.cab||1))} por cabeça). Não levam o custo de compra: no lote destino a compra deles é calculada pelo preço de simulação do lote.</p>`;})()}
    <button class="primary" data-g="salvaAchou" data-id="${s.uid}">✔ Lançar os achados</button></section>`;}
function salvaAchou(id){const s=JSON.parse(JSON.stringify(G.it[id])),o=G.it[s.lote],d=fv('aDia'),cab=fn('aCab'),peso=fn('aPeso')||faltaPesos(G.it[id],G.it[G.it[id].lote]).pAt||+s.peso,nv=fv('aDest')==='__novo',p=faltaPend(s);
  if(!d||!(cab>0))return toast('Coloque a data e a quantidade');if(cab>p)return toast(`Faltam só ${nf(p)} cabeças desse lote`);if(d<s.dia)return toast('A data é antes de terem faltado');
  /* achados = transferência sem venda: levam peso de entrada, peso projetado e só o custo dos tratos (alimentação, operacional, outros); a compra é a simulação do lote destino */
  const c=s.cst||{},fr=cab/(+s.cab||1),custo=Math.round((+s.custo||0)*fr*100)/100,tr=Math.round(((+c.alim||0)+(+c.op||0)+(+c.outros||0))*fr*100)/100,pe=Math.round(faltaPesos(s,o).pe*100)/100,diaE=s.diaE||o.ent.diaE||o.ent.dia,pA=Math.round(peso*100)/100;let dest;
  if(nv){const N={nome:fv('tN_nome'),c:fv('tN_c'),r:fv('tN_r'),obs:fv('tN_obs')||s.obs};if(!N.nome)return toast('Coloque o nome do lote novo');if(!nomeLivre(N.nome))return toast(`Já existe um lote chamado ${N.nome}`);if(!N.c)return toast('Escolha o curral');
    const P=precoSim(o),n={uid:novoId('lote'),tipo:'lote',nome:N.nome.trim(),curr:[{desde:d,c:N.c}],rac:N.r?[{desde:d,r:N.r}]:[],
      ent:{dia:d,cab,peso:pA,pesoE:pe,diaE,unid:P.unid,preco:Math.round(P.preco*100)/100,rcC:P.rc,outros:0,trz:tr,deLote:o.uid,tc:true,origem:'Achados de '+o.nome,gta:''},
      sistema:o.sistema,sexo:o.sexo,cat:o.cat,raca:o.raca,idade:o.idade,gmd:o.gmd,diasPrev:null,alvo:o.alvo,rcPrev:o.rcPrev,simPreco:o.simPreco,obs:(N.obs||'').trim()};gPut(n);dest=n.uid;}
  else{dest=fv('aDest');const B=G.it[dest];if(!B)return toast('Escolha o lote');if(d<B.ent.dia)return toast(`O ${B.nome} só começa em ${dB(B.ent.dia)}`);
    gPut({uid:novoId('entl'),tipo:'entlote',lote:dest,dia:d,cab,peso:pA,pesoE:pe,diaE,rs:tr,tc:true,de:o.uid,falta:s.uid,obs:`Achados do ${o.nome} (peso de entrada ${nf(pe,1)} kg)${s.obs?' · '+s.obs:''}`});}
  s.achados=(s.achados||[]).concat([{cab,dest,dia:d,custo}]);gPut(s);toast(`${nf(cab)} cab achados lançados`);gPilha.pop();GT={t:'lote',id:dest};gRender();}
function tLoteForm(t){
  const l=t.id?G.it[t.id]:null,e=(l&&l.ent)||{},hj=hojeKey(),novo=!l,v=k=>l?l[k]:'';
  const fs=[{k:'nome',l:t.emb?'Nome do lote novo':'Nome do lote',v:v('nome'),ph:'Ex.: Lote 1 - Nelore'}];
  const sis=l&&l.sistema==='Pasto com suplementação'?l.sistema:'Confinamento';
  if(novo&&!t.emb)fs.push({k:'sistema',l:'Local',t:'sel',op:SISTEMAS,v:sis});   /* editando: o local vem do cadastro do curral */
  if(novo&&!t.emb)fs.push({k:'curral',l:'Curral / pasto',t:'sel',op:opCurraisTipo(tipoDoSistema(sis)),v:'',ajuda:'Aparecem só os currais do local escolhido (Gestão › Currais).'});
  fs.push(
    {k:'sexo',l:'Sexo',t:'sel',op:opSexos(v('sexo')),v:sexoNorm(v('sexo')),meia:1},{k:'cat',l:'Categoria',t:'sel',op:opCats(l&&catNorm(l.cat)),v:catNorm(v('cat')),meia:1},
    {k:'raca',l:'Raça',t:'sel',op:[['','Selecione']].concat(gCfg().racas.concat(l&&l.raca&&!gCfg().racas.includes(l.raca)?[l.raca]:[]).sort(alfa).map(r=>[r,r])),v:v('raca'),meia:1},{k:'idade',l:'Idade',suf:'meses',t:'num',v:v('idade'),meia:1},
    {k:'dia',l:'Data de entrada',t:'dia',v:e.dia||hj,meia:1},{k:'cab',l:'Quantidade',t:'num',v:e.cab,meia:1},
    {k:'peso',l:'Peso de entrada médio',suf:'kg',t:'num',v:e.peso,meia:1},
    {k:'unid',l:'Preço de compra em',t:'sel',op:e.unid==='arroba'?UNID_C.concat([['arroba','R$/@ morto']]):UNID_C,v:e.unid||(l?'arroba':'')},{k:'preco',l:'Preço de compra',t:'rs',v:e.preco,meia:1},{k:'rcC',l:'Rendimento de carcaça na compra',suf:'%',t:'num',v:e.rcC||50,meia:1,ajuda:'Compra por @: peso × rendimento ÷ 15. 50% é o mesmo que peso vivo ÷ 30.'},{k:'cGrupo',l:'Compra na alteração em grupo',t:'sel',op:[['0','🔒 Bloqueada (não muda pela lista)'],['1','✓ Liberada (pode mudar pela lista)']],v:l&&l.compraGrupo===false?'0':'1'},
    {k:'outros',l:'Frete, comissão e outros da compra',suf:'total',t:'rs',v:e.outros,meia:1},{k:'vTotC',l:'Valor total da compra (entrada)',t:'rs',v:'',meia:1,ajuda:'Calculado pelo preço; digitando o valor total, o preço é calculado.'},
    );
  if(novo)fs.push({k:'racao',l:'Ração *',t:'sel',op:opRacoes(),v:''});
  fs.push({k:'gmd',l:'Ganho por dia (meta)',suf:'kg/cab/dia',t:'num',v:l?l.gmd:1.5,meia:1},{k:'diasPrev',l:'Dias de cocho previstos',t:'num',v:v('diasPrev'),meia:1},
    {k:'alvo',l:'Peso de saída desejado',suf:'kg',t:'num',v:v('alvo'),meia:1},{k:'rcPrev',l:'Estimativa de venda · rendimento de carcaça',suf:'%',t:'num',v:v('rcPrev')||'',meia:1},{k:'simPreco',l:'Estimativa de venda · preço da @',t:'rs',v:l&&l.simPreco?l.simPreco:'',meia:1},
    {k:'obs',l:'Observação',v:v('obs')});
  return `${t.emb?'':voltar()}<section class="panel">${t.emb?'<h2>Dados do lote novo e da entrada</h2>':novo?'<h2>Novo lote</h2>':`<div class="gLoteTopo">${seloCurral(curralEm(l,hj))}<div><h2>Editar lote</h2><p class="note"><b>${esc(l.nome)}</b></p></div></div>`}<div class="gForm">${fs.map(campo).join('')}</div>
    <div id="gLfTot" class="gApRes"></div>
    ${novo?'':'<p class="note">Curral e ração mudam pelos botões “Mudar curral” e “Mudar ração” do lote, com a data da mudança.</p>'}
    <button class="primary" data-g="salvaLote" data-id="${t.id||''}">Salvar</button></section>`;
}
/* ganho por dia × dias de cocho × peso de saída: digitando dois, o terceiro é calculado (a partir do peso de entrada) */
function lfTri(q){try{const pe=fn('pesoC')>0?fn('pesoC'):fn('peso'),g=fn('gmd'),d=fn('diasPrev'),a=fn('alvo'),eG=$('gf_gmd'),eD=$('gf_diasPrev'),eA=$('gf_alvo');
  if(!(pe>0)||!eG||!eD||!eA)return;const pA=v=>{if(ok(v)&&v>0)vSet(eA,Math.round(v*100)/100);},pD=v=>{if(ok(v)&&v>0)eD.value=String(Math.round(v));},pG=v=>{if(ok(v)&&v>0)vSet(eG,Math.round(v*100)/100);};
  if(q==='gmd'){if(!(g>0))return;if(d>0)pA(pe+g*d);else if(a>pe)pD((a-pe)/g);}
  else if(q==='diasPrev'){if(!(d>0))return;if(g>0)pA(pe+g*d);else if(a>pe)pG((a-pe)/d);}
  else if(q==='alvo'){if(!(a>pe))return;if(g>0)pD((a-pe)/g);else if(d>0)pG((a-pe)/d);}
  else{if(g>0&&d>0)pA(pe+g*d);else if(g>0&&a>pe)pD((a-pe)/g);}}catch(e){}}
/* editar lote: valor total da compra ↔ preço, e o total com as entradas de animais depois */
function lfCalc(q){const box=$('gLfTot');if(!box||!$('gf_preco'))return;const l=GT.id?G.it[GT.id]:null,cab=fn('cab'),peso=fn('pesoC')>0?fn('pesoC'):fn('peso'),u=fv('unid')||'arroba',rc=fn('rcC')>0?fn('rcC'):50;
  const base=u==='cab'?cab:u==='kg'?cab*peso:u==='arrV'?cab*peso/30:cab*peso*rc/100/15;
  if(base>0){if(q==='vTotC'){const v=fn('vTotC');if(v>0)$('gf_preco').value=rsIn(Math.round(v/base*100)/100);}else if(fn('preco')>0)$('gf_vTotC').value=rsIn(Math.round(base*fn('preco')*100)/100);}
  const ent=(fn('vTotC')||0)+(fn('outros')||0),E=l?entradasDe(l):[],eTot=E.reduce((a,x)=>a+(+x.rs||0),0),eCab=E.reduce((a,x)=>a+(+x.cab||0),0);
  box.innerHTML=`<div class="gLinhas">${lin(`Entrada · ${nf(cab)} cab${u==='arroba'?` · ${nf(base,2)} @`:''}`,rs(ent))}${E.length?lin(`Entradas depois · +${nf(eCab)} cab (${E.length}×)`,rs(eTot)):''}${lin(`<b>Total da compra do lote</b> · ${nf(cab+eCab)} cab`,rs(ent+eTot)+`<small> · ${rs((ent+eTot)/((cab+eCab)||1))}/cab</small>`)}</div>`;}
/* entrada do lote corrigida depois: refaz os custos (compra, alimentação, operacional, outros) que cada saída levou, na ordem das datas */
/* lançamento com data passada que muda quem estava num curral (lote novo, transferência, mudança de curral, entrada):
   refaz o custo guardado nas saídas de todos os lotes que passaram por esse curral desde a data (o trato daqueles dias passa a ser dividido de novo) */
function recalcCurral(c,d){if(!c||!d)return 0;const hj=hojeKey();let n=0;gTodos('lote').forEach(L=>{let x=d;for(let k=0;k<800&&x<=hj;k++,x=somaDias(x,1)){if(curralEm(L,x)===c&&cabPres(L,x)>0){n+=recalcSaidas(L)||0;break;}}});return n;}
function recalcSaidas(l){const sd=saidasDe(l).filter(s=>(s.cst||s.mot==='morte')&&s.mot!=='apart');if(!sd.length)return 0;
  const antes=new Map(sd.map(s=>[s.uid,JSON.stringify(s.cst)]));sd.forEach(s=>{s.cst=null;});
  const dias=[...new Set(sd.map(s=>s.dia))].sort(),r2=v=>Math.round(v*100)/100,CAT=['compra','alim','op','outros'];
  dias.forEach(d=>{const g=sd.filter(s=>s.dia===d),K=custoAteDia(l,d),tem=cabPres(l,d,saidasDe(l).filter(x=>!g.includes(x))),pm=pesoEm(l,d);
    const kg=s=>(+s.cab||0)*((+s.peso)>0?+s.peso:pm),cabG=g.reduce((a,s)=>a+(+s.cab||0),0),todos=cabG>=tem,base=g.reduce((a,s)=>a+kg(s),0)+Math.max(0,tem-cabG)*pm;
    const ult=todos?(g.find(s=>ehVenda(s))||g[g.length-1]):null,soma={compra:0,alim:0,op:0,outros:0};
    g.filter(s=>s!==ult).forEach(s=>{const sh=base>0?kg(s)/base:0,shC=tem>0?(+s.cab||0)/tem:0,c={};const cg=s.grp?compraDoGrupo(l,d,+s.cab||0,s.grp,s.uid):null;const fR=s.pesoER&&+s.pesoE>0?(+s.pesoE)/(pesoEntMedTodos(l)||+s.pesoE):1;CAT.forEach(k=>{c[k]=k==='compra'&&cg!=null?cg:r2(K[k]*(k==='compra'?shC*fR:sh));soma[k]+=c[k];});s.cst=c;});
    if(ult){const c={};CAT.forEach(k=>c[k]=r2(K[k]-soma[k]));ult.cst=c;}});
  let n=0;sd.forEach(s=>{if(JSON.stringify(s.cst)===antes.get(s.uid))return;n++;const x=JSON.parse(JSON.stringify(s));const tot=CAT.reduce((a,k)=>a+(+x.cst[k]||0),0);
    if(x.mot==='venda')x.custo=custoSai(x);else x.custo=r2(tot);
    gPut(x);if(x.mot==='transf'&&!(+x.vi>0)&&x.entl&&G.it[x.entl]){const e=JSON.parse(JSON.stringify(G.it[x.entl]));e.rs=r2(tot);gPut(e);}});
  return n;}
function salvaLote(id){
  const nome=fv('nome'),dia=fv('dia'),cab=fn('cab'),peso=fn('peso');
  if(!nome)return toast('Coloque o nome do lote');if(!dia)return toast('Coloque a data de entrada');
  if(!(cab>0))return toast('Coloque as cabeças');if(!(peso>0))return toast('Coloque o peso de entrada médio');
  if($('gf_unid')&&!fv('unid'))return toast('Escolha em que é o preço de compra');
  const l=id?JSON.parse(JSON.stringify(G.it[id])):{uid:novoId('lote'),tipo:'lote',curr:[],rac:[]};
  if(!id){const c=fv('curral');if(!c)return toast('Escolha o curral');const r=fv('racao');if(!r)return toast('Escolha a ração que o lote vai receber');l.curr=[{desde:dia,c}];l.rac=[{desde:dia,r}];}
  else{if(l.curr.length&&l.curr[0].desde>dia)l.curr[0].desde=dia;if(l.rac.length&&l.rac[0].desde>dia)l.rac[0].desde=dia;}
  const e0=l.ent||{};l.nome=nome.toUpperCase();l.ent={dia,cab,peso,pesoC:null,unid:fv('unid'),preco:fn('preco'),rcC:fn('rcC')||50,outros:fn('outros')||0,origem:e0.origem||'',gta:e0.gta||''};
  if($('gf_sexo')&&!fv('sexo'))return toast('Escolha o sexo do lote');if($('gf_sistema'))l.sistema=fv('sistema');l.sexo=fv('sexo');l.cat=fv('cat');l.raca=fv('raca');l.idade=fn('idade')||null;
  l.gmd=fn('gmd')||0;l.diasPrev=fn('diasPrev')||null;l.alvo=fn('alvo')||null;l.rcPrev=fn('rcPrev')||null;l.simPreco=fn('simPreco')||null;l.compraGrupo=fv('cGrupo')!=='0';l.obs=fv('obs');
  gPut(l);if(GT.t==='entNova'){recalcCurral(fv('curral'),dia);toast(`Lote ${l.nome} criado com ${nf(cab)} cab`);return gVoltar();}{const n=recalcSaidas(l);toast(n?`Lote salvo · custos de ${n} saída(s) refeitos`:'Lote salvo');}gPilha.pop();GT={t:'lote',id:l.uid};window.scrollTo({top:0});gRender();setTimeout(()=>{window.scrollTo({top:0});try{gRender();}catch(e){}},60);
}
/* previsão de abate do lote: pelo peso desejado (meta de ganho) ou pelos dias de cocho previstos */
/* passado=true (Resumo): se já passou do peso, a data volta para o dia em que atingiu (os dias que faltam ficam negativos) */
function projAbate(l,passado){try{const hj=hojeKey();if(fimLote(l)&&fimLote(l)<=hj)return null;const pj=pesoEm(l,hj);
  if(l.alvo&&l.gmd>0){const n=Math.ceil((l.alvo-pj)/l.gmd),d=somaDias(hj,passado?n:Math.max(0,n));return {dia:d,peso:passado?+l.alvo:Math.max(+l.alvo,pj),atual:pj,por:'peso desejado'};}
  if(l.diasPrev&&l.ent&&l.ent.dia){const d=somaDias(l.ent.dia,+l.diasPrev);return {dia:d,peso:d>hj||passado?pesoEm(l,d):pj,atual:pj,por:'dias de cocho'};}
  return null;}catch(e){return null;}}
/* ---------- Entrada de animais e Saída de animais (quadros próprios na Gestão; os formulários são os mesmos dos lotes) ---------- */
const PER_ES=[[30,'30 dias'],[90,'90 dias'],[365,'1 ano'],[0,'Tudo']];
const perBts=(g,per)=>`<div class="linhas">${PER_ES.map(([n,t])=>`<button data-g="${g}" data-n="${n}" class="${per===n?'sel':''}">${t}</button>`).join('')}</div>`;
function opLotesSel(comArq,hj){const at=lotesAtivos().sort(porCurral),arq=comArq?gTodos('lote').filter(l=>!ativo(l)).sort(porNome):[];
  return at.map(o=>[o.uid,`${curralEm(o,hj)||'—'} · ${o.nome} · ${nf(cabAtual(o))} cab`]).concat(arq.map(o=>[o.uid,`(arquivado) ${o.nome}`]));}
/* célula do lote nas entradas: em destaque o curral / pasto (na data), embaixo menor "Lote X · origem" */
const loteCel=(l,extra,dia)=>{if(!l)return '—';const c=curralEm(l,dia||fimLote(l)||hojeKey())||'';
  return `<a class="gLink" data-g="lote" data-id="${l.uid}">${esc(c||l.nome)}</a><small>${esc([c&&'Lote '+l.nome,extra].filter(Boolean).join(' · '))}</small>`;};
const dCurto=d=>dB(d).slice(0,6)+dB(d).slice(8);
/* filtro do histórico: local (Confinamento / Pasto) e curral, pelo curral em que o lote estava na data */
/* opções dos filtros do histórico (padrão do sistema: título na esquerda, ◀ quadrinho ▶) */
function hOps(t){const fl=t.fl||'T',A=window.curraisApi,cs=(A?A.lista():[]).filter(n=>fl==='T'||(A.info(n).tipo===fl)).sort(alfa);
  return {per:PER_ES.map(([n,tx])=>[String(n),tx]),tip:SAI_TIPOS.map(x=>[x[0],x[1]]),loc:(window.LOC_OPS||[['T','Todos'],['C','Confinamento'],['P','Pasto']]),cur:[['','Todos']].concat(cs.map(n=>[n,n]))};}
/* filtro por tipo de saída: os mesmos tipos dos botões de lançar (as vendas antigas do "venda + sobra" entram em Venda de animais) */
const SAI_TIPOS=[['','Todos',()=>true],['venda','Venda de animais',s=>ehVenda(s)&&!s.interno],['transf','Transferência',s=>s.mot==='transf'&&!(+s.vi>0)],['vi','Venda interna',s=>s.mot==='transf'&&+s.vi>0],['falta','Animais faltantes',s=>s.mot==='falta'],['apart','Apartar / dividir',s=>s.mot==='apart'],['morte','Morte',s=>s.mot==='morte'],['interno','Fechamento interno',s=>!!s.interno]];
const hVal=(t,k)=>k==='per'?String(t.per!=null?t.per:90):k==='tip'?(t.fTip||''):k==='loc'?(t.fl||'T'):(t.fc||'');
function filtroHist(t){const fl=t.fl||'T',fc=t.fc||'',O=hOps(t);
  const nav=(k,lbl)=>{const L=O[k],i=Math.max(0,L.findIndex(o=>o[0]===hVal(t,k)));return typeof selSetas==='function'?selSetas(lbl,L,i,`data-g="hNav" data-k="${k}" data-n`,`data-hsel="${k}"`):'';};
  const hj=hojeKey(),di=t.dIni||somaDias(hj,-30),df=t.dFim||hj;
  const html=`<div class="gForm gHistPer"><div class="gCampo meia"><label>Período: de</label><input type="date" data-hdt="ini" value="${di}"></div><div class="gCampo meia"><label>até</label><input type="date" data-hdt="fim" value="${df}"></div></div>
    <div class="gCoLocNav gHistFil">${t.t==='saidas'?nav('tip','Tipo'):''}${nav('loc','Local')}${nav('cur','Curral')}</div>`;
  const passa=(l,dia)=>{const c=curralEm(l,dia);if(fc)return c===fc;if(fl==='T')return true;return linhaDe(c)===fl;};
  return {html,passa};}
/* histórico de entradas / saídas de animais: PDF, foto ou Excel do que está filtrado na tela */
const histExpBts=n=>n?`<div class="row compart fz3 gHistExp"><button class="verde" data-g="histExp" data-f="pdf">📄 PDF</button><button class="verde" data-g="histExp" data-f="img">🖼 Foto</button><button class="verde" data-g="histExp" data-f="xls">📊 Excel</button></div>`:'';
/* medicamentos: relatório com o que está filtrado (datas + pesquisa) */
function medExp(f){const t=GT,L=medLista(t),per=t.de||t.ate?`${t.de?dB(t.de):'início'} a ${t.ate?dB(t.ate):dB(hojeKey())}`:'todas as datas';
  window.__hExp={nome:'Medicamentos',per:per+(t.q?` · pesquisa "${t.q}"`:''),cols:[['Data',110,'l','dia'],['Brinco',150,'l'],['Sintomas',380,'l'],['Ação realizada',560,'l']],
    linhas:L.map(x=>[x.dia,x.brinco||'—',(x.sint||'').replace(/\s+/g,' '),(x.acao||'').replace(/\s+/g,' ')]),total:['TOTAL',`${nf(L.length)} registro(s)`,'','']};return histExp(f);}
/* alteração de matéria seca: relatório com o que está filtrado (datas + insumo) */
function msExp(f){const F=GT.msF||{},H=msHistTodos().filter(x=>(!F.de||x.dia>=F.de)&&(!F.ate||x.dia<=F.ate)&&(!F.ins||x.uid===F.ins)),i=F.ins&&G.it[F.ins];
  const per=F.de||F.ate?`${F.de?dB(F.de):'início'} a ${F.ate?dB(F.ate):dB(hojeKey())}`:'todas as datas';
  window.__hExp={nome:'Alteração de matéria seca',per:per+(i?` · ${i.nome}`:''),cols:[['A partir de',120,'l','dia'],['Hora',80,'l'],['Produto',300,'l'],['MS de (%)',130,'r'],['MS para (%)',140,'r']],
    linhas:H.map(x=>[x.dia,x.hora||'',x.nome,x.ini?'inicial':pc(+x.de,1),pc(+x.para,1)]),total:['TOTAL','',`${nf(H.length)} alteração(ões)`,'','']};return histExp(f);}
function histExp(f){const H=window.__hExp;if(!H||!H.linhas.length)return toast('Nada nesse filtro');const d=dB(hojeKey()),nome=`${H.nome} ${H.per.replace(/\//g,'-')}`;
  const nada=v=>v==null||v===''||(typeof v==='number'&&!isFinite(v));
  const fx=(v,c)=>nada(v)?'—':c[3]==='dia'?dB(v):c[3]==='int'?nf(v):c[3]==='rs'?rs(v):String(v);
  if(f==='xls')return gExcel(nome,[[H.nome,H.cols.map(c=>c[0]),H.linhas.map(l=>l.map((v,k)=>xc(nada(v)?null:v,H.cols[k][3]))).concat([H.total.map((v,k)=>xc(nada(v)?null:v,typeof v==='number'?H.cols[k][3]:null))]),H.cols.map(c=>Math.round(c[1]/9))]]);
  window.__expPdf=f==='pdf';
  return enviarImg(`FJK - ${H.nome} - ${d}`,[{cab:`${H.nome} · ${H.per}`,cols:H.cols.map(c=>[c[0],c[1],c[2]]),linhas:H.linhas.map(l=>l.map((v,k)=>fx(v,H.cols[k]))),total:H.total.map((v,k)=>typeof v==='number'?(nada(v)?'':fx(v,H.cols[k])):v)}],nome);}
/* entradas no padrão das saídas: tipo · local (curral/pasto) · origem · qtd · peso · valor · lote */
/* nome de curral sem quebrar no hífen (P-CARRAPICHO-1) */
const nbh=t=>esc(t).replace(/-/g,'\u2011');
/* tipo na tabela: o ícone em cima do nome */
const tipoHtml=t=>{const m=String(t).match(/^(\S+)\s(.+)$/);return m?`<span class="gTpI">${m[1]}</span><br>${esc(m[2])}`:esc(t);};
const entTrNovo=l=>gTodos('saida').find(x=>x.mot==='transf'&&x.novoLote&&x.destino===l.uid);   /* lote criado por uma transferência / venda interna */
const entTipoH=r=>{if(r.k==='lote'){const e=r.l.ent||{},tn=entTrNovo(r.l);if(tn)return +tn.vi>0?'↔ Venda interna':'↔ Transferência';return e.unid==='transf'?(e.vi?'↔ Venda interna':'↔ Transferência'):r.l.apDe?'✂ Apartação':'📥 Compra';}
  const x=r.x;return x.falta?'📋 Animais achados':x.transf?(x.vi?'↔ Venda interna':'↔ Transferência'):'📥 Compra';};
/* lote de origem da entrada (transferência / venda interna / apartação) e o local de origem (curral do lote de origem; na compra, o fornecedor/observação) */
const entDeL=r=>{if(r.k==='lote'){const e=r.l.ent||{},tn=entTrNovo(r.l);if(tn)return G.it[tn.lote]||null;if(e.unid==='transf')return G.it[e.deLote]||null;return r.l.apDe?G.it[r.l.apDe]||null:null;}
  const tr=r.x.transf&&G.it[r.x.transf];return tr?G.it[tr.lote]||null:null;};
const entLocOri=r=>{const d=entDeL(r);if(d)return curralEm(d,somaDias(r.dia,-1))||curralEm(d,r.dia)||'—';if(r.k==='lote')return (r.l.ent||{}).origem||'—';return r.x.falta?'Animais achados':(r.x.obs||'—');};
const entOriH=r=>{const d=entDeL(r);return d?d.nome:entLocOri(r);};
function tEntradas(t){const hj=hojeKey(),desde=t.dIni||somaDias(hj,-30),ate=t.dFim||hj;
  const op=[['','Selecione'],['__novo','＋ Criar lote novo (escolher o curral)']].concat(opLotesSel(true,hj));
  const R=[];
  gTodos('lote').forEach(l=>{const e=l.ent;if(!e||!e.dia)return;const vi=valorCompra(l)-entCompra(l);
    R.push({k:'lote',dia:e.dia,l,cab:+e.cab||0,peso:+e.peso||0,rs:vi,orig:e.origem||(l.apDe?'Apartação':'Compra · lote novo')});});
  gTodos('entlote').forEach(x=>{const l=G.it[x.lote];if(!l||l.del)return;const tr=x.transf&&G.it[x.transf],de=tr&&G.it[tr.lote];
    R.push({k:'ent',x,dia:x.dia,l,cab:+x.cab||0,peso:+x.peso||0,rs:+x.rs||0,orig:x.falta?'Animais achados':de?(x.vi?'Compra (venda interna) de ':'Transferência de ')+de.nome:x.obs||'Compra',auto:!!(x.transf||x.falta)});});
  const FH=filtroHist(t);
  const L=R.filter(r=>r.dia>=desde&&r.dia<=ate&&FH.passa(r.l,r.dia)).sort((a,b)=>b.dia.localeCompare(a.dia)||(b.k==='lote')-(a.k==='lote'));
  const tot=L.reduce((a,r)=>a+r.cab,0);
  const linhas=L.map(r=>`<tr><td>${dCurto(r.dia)}<div class="gAcHist"><button class="mini" data-g="imgEnt" data-id="${r.l.uid}" data-eid="${r.k==='ent'?r.x.uid:''}" title="Foto desta entrada">🖼</button>${r.k==='lote'?`<button class="mini" data-g="ir" data-t="loteForm" data-id="${r.l.uid}" title="Alterar (editar lote)">✎</button>${(()=>{const tr=gTodos('saida').find(x=>x.mot==='transf'&&x.novoLote&&x.destino===r.l.uid);
        return tr?`<button class="mini danger" data-g="apaga" data-id="${tr.uid}" data-o="transferência (o lote ${esc(r.l.nome)} criado nela também é apagado e os animais voltam)" title="Desfazer a transferência">✕</button>`
          :`<button class="mini danger" data-g="apagaLote" data-id="${r.l.uid}" title="Apagar o lote">✕</button>`;})()}`
      :`${r.x.falta?'':r.x.transf?((()=>{const tr=G.it[r.x.transf];return tr&&!tr.del?`<button class="mini" data-g="ir" data-t="transfForm" data-id="${tr.lote}" data-old="${tr.uid}" title="Alterar a transferência">✎</button>`:'';})()):`<button class="mini" data-g="entEd" data-id="${r.l.uid}" data-eid="${r.x.uid}">✎</button>`}<button class="mini danger" data-g="apaga" data-id="${r.x.uid}" data-o="${r.x.transf?'entrada (apaga também a transferência)':'entrada de animais'}">✕</button>`}</div></td><td class="c"><b>${tipoHtml(entTipoH(r))}</b></td><td class="c">${nbh(curralEm(r.l,r.dia)||'—')}</td><td class="c">${nbh(entLocOri(r))}</td><td>${r.k==='ent'?'+':''}${nf(r.cab)}</td><td>${nf(r.peso)}</td><td style="white-space:nowrap">${r.rs>0?rs(r.rs):'—'}</td><td class="c" style="font-size:.78rem"><a class="gLink" data-g="lote" data-id="${r.l.uid}">${esc(r.l.nome)}</a></td><td class="c" style="font-size:.78rem">${(()=>{const d=entDeL(r);return d?`<a class="gLink" data-g="lote" data-id="${d.uid}">${esc(d.nome)}</a>`:'—';})()}</td></tr>`).join('');
  window.__hExp={nome:'Entrada de animais',per:`${dB(desde)} a ${dB(ate)}`,
    cols:[['Data',110,'l','dia'],['Tipo',170,'l'],['Local entrada',150,'l'],['Local origem',200,'l'],['Qtd.',90,'r','int'],['Peso (kg)',120,'r','int'],['Valor (R$)',160,'r','rs'],['Lote entrada',220,'l'],['Lote origem',220,'l']],
    linhas:L.map(r=>{const d=entDeL(r);return [r.dia,entTipoH(r).replace(/^\S+\s/,''),curralEm(r.l,r.dia)||'—',entLocOri(r),r.cab,r.peso||NaN,r.rs>0?r.rs:NaN,r.l.nome,d?d.nome:'—'];}),
    total:['TOTAL',`${nf(L.length)} entrada(s)`,'','',tot,NaN,L.reduce((a,r)=>a+(r.rs>0?r.rs:0),0),'','']};
  return `${voltarAni()}<section class="panel"><h2>📥 Entrada de animais</h2>
    <button class="primary" data-g="ir" data-t="entNova">＋ Nova entrada</button></section>
  <section class="panel"><h2>Histórico de entradas</h2>${FH.html}${histExpBts(L.length)}
    ${L.length?`<div class="tablebox"><table class="gTab gTabES"><thead><tr><th>Data</th><th>Tipo</th><th>Local entrada</th><th>Local origem</th><th>Qtd.</th><th>Peso</th><th>Valor</th><th>Lote entrada</th><th>Lote origem</th></tr></thead><tbody>${linhas}
    <tr class="grp"><td>Total</td><td colspan="3">${nf(L.length)} entrada(s)</td><td>${nf(tot)}</td><td></td><td style="white-space:nowrap">${rs(L.reduce((a,r)=>a+(r.rs>0?r.rs:0),0))}</td><td colspan="2"></td></tr></tbody></table></div>
    <p class="note">✎ altera · ✕ exclui. A primeira entrada de cada lote se altera em "Editar lote". Entradas que vieram de transferência se apagam junto com a transferência; animais achados, no lote de origem.</p>`:'<p class="note">Nenhuma entrada nesse período.</p>'}</section>`;}
/* Pesagem: escolhe o lote (com o curral) e vai para a pesagem dele */
function tPesNova(t){const hj=hojeKey();return `${voltar('Animais')}<section class="panel"><h2>⚖️ Pesagem</h2><p class="note">Escolha o lote que foi pesado (aparece o curral em que ele está).</p>
  <div class="gForm">${campo({k:'pnLote',l:'Lote',t:'sel',busca:1,op:[['','Selecione']].concat(opLotesSel(false,hj)),v:t.lote||''})}</div>
  <button class="primary" data-g="pesNovaOk">Continuar ▸</button>
  <button type="button" data-g="ir" data-t="pesagens" style="margin-top:10px;width:100%">📋 Ver as pesagens lançadas</button></section>`;}
/* Nova entrada: o lote de entrada é escolhido aqui; lote novo abre ao lado o local e o curral de entrada */
function tEntNova(t){const hj=hojeKey(),arq=gTodos('lote').filter(l=>!ativo(l));
  let sel=t.sel!=null?t.sel:(t.lote||'');if(sel&&G.it[sel]&&!ativo(G.it[sel])){t.arq=sel;sel=t.sel='__arq';}
  const opSel=[['','Selecione'],['__novo','＋ Criar lote novo']].concat(opLotesSel(false,hj)).concat(arq.length?[['__arq',`📦 Lotes finalizados (${arq.length})`]]:[]);
  let topo=campo({k:'enSel',l:'Lote de entrada',t:'sel',busca:1,op:opSel,v:sel}),corpo='';
  if(sel==='__arq'){const ca=l=>curralEm(l,fimLote(l)||hj)||'—';
    const opA=[['','Selecione']].concat(arq.slice().sort((a,b)=>alfa(ca(a),ca(b))||alfa(a.nome,b.nome)).map(l=>[l.uid,`${ca(l)} · ${l.nome}${fimLote(l)?' · saiu '+dCurto(fimLote(l)):''}`]));
    topo+=campo({k:'enArq',l:'Lote arquivado (módulo · lote)',t:'sel',busca:1,op:opA,v:t.arq||''});sel=t.arq||'';}
  if(sel==='__novo'){const sis=t.sis||'Confinamento';topo+=campo({k:'sistema',l:'Local de entrada',t:'sel',op:SISTEMAS,v:sis,meia:1})+campo({k:'curral',l:'Curral de entrada',t:'sel',busca:1,op:opCurraisTipo(tipoDoSistema(sis)),v:'',meia:1});corpo=tLoteForm({emb:1});}
  else if(sel&&G.it[sel]){const l=G.it[sel],cE=curralEm(l,ativo(l)?hj:(fimLote(l)||hj));topo+=`<div class="gCampo meia"><label>Local de entrada</label><div class="gInfoBox">${esc(linhaDe(cE)==='P'?'Pasto':'Confinamento')}</div></div><div class="gCampo meia"><label>Curral de entrada</label><div class="gInfoBox">${esc(cE||'—')}</div></div>`;GT.id=sel;corpo=tEntForm({id:sel,emb:1});}
  return `${voltar(t.vLab||(t.raiz==='lotes'?'Lotes':'Entrada de animais'))}<section class="panel"><h2>＋ Nova entrada de animais</h2><div class="gForm">${topo}</div>${sel?'':'<p class="note">Escolha o lote de entrada ou “＋ Criar lote novo”.</p>'}</section>${corpo}`;}
/* Nova saída: primeiro o tipo (botão), depois o lote de saída; o formulário do tipo abre embaixo */
const SAI_TIT={interno:'🔒 Fechamento interno',saiForm:'💲 Venda de animais',fechaForm:'💲 Venda + sobra',transfForm:'↔ Transferência',faltaNova:'📋 Animais faltantes',apartForm:'✂ Apartar / dividir',morte:'✝ Morte'};
const TR_TIPOS=[['real','Transferência com peso de ENTRADA dos animais (leva custos · sem venda)'],['custo','Transferência com peso MÉDIO de entrada do lote (leva custos · sem venda)'],['atual','Transferência com peso ATUAL dos animais, pesados hoje (leva custos · sem venda)'],['ret','Retirada de animal do lote com peso de ENTRADA (retira do sistema animal + custos)'],['vi','Venda interna (compra e venda)']];
function saiTopo(t){const hj=hojeKey(),l=t.id&&G.it[t.id],trT=t.ft==='transfForm';
  if(trT&&!t.tp)return `${voltar('Saída de animais')}<section class="panel"><h2>${SAI_TIT.transfForm}</h2><div class="gForm">${campo({k:'saTp',l:'Tipo de transferência',t:'sel',op:[['','— Selecione o tipo —']].concat(TR_TIPOS),v:''})}</div><p class="note">Escolha o tipo de transferência.</p></section>`;
  let h=(trT?campo({k:'saTp',l:'Tipo de transferência',t:'sel',op:TR_TIPOS,v:t.tp}):'')+campo({k:'saSel',l:'Lote de saída',t:'sel',busca:1,op:[['','Selecione']].concat(opLotesSel(false,hj)),v:l?l.uid:''});
  if(l){const c=curralEm(l,hj);h+=`<div class="gCampo meia"><label>Local de saída</label><div class="gInfoBox">${esc(linhaDe(c)==='P'?'Pasto':'Confinamento')}</div></div><div class="gCampo meia"><label>Curral de saída</label><div class="gInfoBox">${esc(c||'—')}</div></div>`;}
  return `${voltar('Saída de animais')}<section class="panel"><h2>${SAI_TIT[t.ft==='saiForm'&&(t.o==='morte'||t.o==='interno')?t.o:t.ft]||'Saída de animais'}</h2><div class="gForm">${h}</div>${l?'':'<p class="note">Escolha o lote de saída.</p>'}</section>`;}
const tSaiSel=t=>saiTopo(t);
/* "xx vendidos" ou "xx fech. interno" (fechamento interno não é venda de verdade) */
function vendTxt(l,cabV,sep){sep=sep||' · ';const V=saidasDe(l).filter(s=>ehVenda(s)),ci=V.filter(s=>s.interno).reduce((a,s)=>a+(+s.cab||0),0),cv=Math.max(0,(cabV||0)-ci);return ci>0?(cv>0?`<b>${nf(cv)}</b> vendidos${sep}<b>${nf(ci)}</b> fech. interno`:`<b>${nf(ci)}</b> fech. interno`):`<b>${nf(cabV||0)}</b> vendidos`;}
const tipoSai=s=>s.interno?'🔒 Fechamento interno':s.mot==='morte'?'✝ Morte':s.retirada?'🚑 Retirada':s.mot==='transf'?(+s.vi>0?'↔ Venda interna':'↔ Transferência'):s.mot==='apart'?'✂ Apartação':s.mot==='falta'?'📋 Animais faltantes':'💲 Venda';
function tSaidas(t){const hj=hojeKey(),desde=t.dIni||somaDias(hj,-30),ate=t.dFim||hj;
  const op=[['','Selecione']].concat(opLotesSel(false,hj));
  const FH=filtroHist(t);
  const fT=(SAI_TIPOS.find(x=>x[0]===(t.fTip||''))||SAI_TIPOS[0])[2];
  const L=gTodos('saida').filter(x=>G.it[x.lote]&&!G.it[x.lote].del&&x.dia>=desde&&x.dia<=ate&&FH.passa(G.it[x.lote],x.dia)&&fT(x)).sort((a,b)=>b.dia.localeCompare(a.dia));
  const lDest=s=>{const d=s.destino&&G.it[s.destino];return d&&!d.del?d:null;};
  const dest=s=>{const d=lDest(s);if(d)return d.nome;if(ehVenda(s))return nomeCpr(s)||'';return [s.causa,s.obs].filter(Boolean).join(' · ');};
  const linhas=L.map(s=>{const l=G.it[s.lote],v=ehVenda(s)?valorVenda(s):s.mot==='transf'&&+s.vi>0?+s.vi:NaN;
    return `<tr><td>${dCurto(s.dia)}<div class="gAcHist"><button class="mini" data-g="imgVenda" data-id="${s.uid}" title="Foto desta saída (sem resultado)">🖼</button>${s.mot==='transf'&&!s.novoLote&&s.entl?`<button class="mini" data-g="ir" data-t="transfForm" data-id="${l.uid}" data-old="${s.uid}" title="Alterar a transferência">✎</button>`:''}${s.mot==='falta'?`<button class="mini" data-g="ir" data-t="faltaForm" data-id="${l.uid}" data-sid="${s.uid}" title="Alterar">✎</button>`:''}${ehVenda(s)||s.mot==='morte'?`<button class="mini" data-g="ir" data-t="saiForm" data-id="${l.uid}" data-o="${s.mot==='morte'?'morte':s.interno?'interno':'venda'}" data-sid="${s.uid}">✎</button>`:''}${s.mot==='apart'?`<button class="mini" data-g="lote" data-id="${l.uid}" title="Desfazer no lote">▸</button>`:`<button class="mini danger" data-g="apaga" data-id="${s.uid}" data-o="${s.mot==='transf'?'transferência (volta os animais e o custo para o lote de origem)':'saída'}">✕</button>`}</div></td><td class="c"><b>${tipoHtml(tipoSai(s))}</b></td><td class="c">${nbh(curralEm(l,s.dia)||curralEm(l,fimLote(l)||hj)||'—')}</td><td class="c">${nbh(lDest(s)?(curralEm(lDest(s),s.dia)||'—'):(dest(s)||'—'))}</td><td>${nf(s.cab)}</td><td>${s.mot==='morte'?'—':nf(s.peso)}</td><td style="white-space:nowrap">${ok(v)&&v>0?rs(v):'—'}</td><td class="c" style="font-size:.78rem"><a class="gLink" data-g="lote" data-id="${l.uid}">${esc(l.nome)}</a></td><td class="c" style="font-size:.78rem">${lDest(s)?`<a class="gLink" data-g="lote" data-id="${lDest(s).uid}">${esc(lDest(s).nome)}</a>`:'—'}</td></tr>`;}).join('');
  const soma=f=>L.filter(f).reduce((a,s)=>a+(+s.cab||0),0);
  const B=(t2,o,ic,txt,cls)=>`<button class="${cls||''}" data-g="saiNova" data-t="${t2}"${o?` data-o="${o}"`:''}>${ic} ${txt}</button>`;
  {const vS=s=>ehVenda(s)?valorVenda(s):s.mot==='transf'&&+s.vi>0?+s.vi:NaN;
  window.__hExp={nome:'Saída de animais',per:`${dB(desde)} a ${dB(ate)}`,
    cols:[['Data',110,'l','dia'],['Tipo',190,'l'],['Local origem',150,'l'],['Local destino',200,'l'],['Qtd.',80,'r','int'],['Peso (kg)',120,'r','int'],['Valor (R$)',150,'r','rs'],['Lote origem',220,'l'],['Lote destino',220,'l']],
    linhas:L.map(s=>{const l=G.it[s.lote],d=lDest(s);return [s.dia,tipoSai(s).replace(/^\S+\s/,''),curralEm(l,s.dia)||curralEm(l,fimLote(l)||hj)||'—',d?(curralEm(d,s.dia)||'—'):(dest(s)||'—'),+s.cab||0,s.mot==='morte'?NaN:(+s.peso||NaN),vS(s)>0?vS(s):NaN,l.nome,d?d.nome:'—'];}),
    total:['TOTAL',`${nf(L.length)} saída(s)`,'','',soma(()=>true),NaN,L.reduce((a,s)=>a+(vS(s)>0?vS(s):0),0),'','']};}   /* total = soma das linhas (vendas e vendas internas) */
  return `${voltarAni()}<section class="panel"><h2>📤 Saída de animais</h2>
    <p class="note">Toque no tipo de saída; na próxima tela escolha o lote de saída.</p>
    <div class="gAcoes gSaiTipos">${B('saiForm','venda','💲','Venda de animais','lima')}${B('transfForm','','↔','Transferência')}${B('faltaNova','','📋','Animais faltantes')}${B('apartForm','','✂','Apartar / dividir')}${B('saiForm','morte','✝','Morte')}${B('saiForm','interno','🔒','Fechamento interno')}</div></section>
  <section class="panel"><h2>Histórico de saídas</h2>${FH.html}${histExpBts(L.length)}
    ${L.length?`<div class="tablebox"><table class="gTab gTabES"><thead><tr><th>Data</th><th>Tipo</th><th>Local origem</th><th>Local destino</th><th>Qtd.</th><th>Peso</th><th>Valor</th><th>Lote origem</th><th>Lote destino</th></tr></thead><tbody>${linhas}
    <tr class="grp"><td>Total</td><td colspan="3">${nf(L.length)} saída(s)</td><td>${nf(soma(()=>true))}</td><td></td><td style="white-space:nowrap">${rs(L.filter(ehVenda).reduce((a,s)=>a+valorVenda(s),0))}</td><td colspan="2"></td></tr></tbody></table></div>
    <p class="note">Vendidos ${nf(soma(ehVenda))} · transferidos ${nf(soma(s=>s.mot==='transf'))} · apartados ${nf(soma(s=>s.mot==='apart'))} · mortes ${nf(soma(s=>s.mot==='morte'))}${soma(s=>s.mot==='falta')?' · animais faltantes '+nf(soma(s=>s.mot==='falta')):''}. ✎ altera a venda · ✕ exclui (transferência volta os animais) · apartação se desfaz no lote (▸).</p>`:'<p class="note">Nenhuma saída nesse período.</p>'}</section>`;}
/* ---------- ficha de cada lote ---------- */
/* quadradinhos do topo do lote (tela do lote e Resultado até hoje: mesmo padrão em ativos e finalizados) */
function loteTiles(l){const hj=hojeKey(),cab=cabAtual(l),fim=fimLote(l),ref=fim||hj,r=racaoEm(l,ref),pj=pesoEm(l,ref),e=l.ent||{};
  let saiDia=null,saiPor='';if(!fim&&l.alvo&&l.gmd>0){saiDia=somaDias(hj,Math.max(0,Math.ceil((l.alvo-pj)/l.gmd)));saiPor=`peso ${nf(l.alvo)} kg`;}
  else if(!fim&&l.diasPrev){saiDia=somaDias(e.dia,l.diasPrev);saiPor=`${nf(l.diasPrev)} dias de cocho`;}
  return `<div class="stat gStat3">${fim?st('Cabeças',nf(cabEntTot(l))+'<small>entradas</small>'):st('Cabeças',nf(cab))}${st('Dias',nf(difDias(e.dia,ref)))}${st(fim?'Peso final':'Peso hoje',nf(pj)+' kg')}
      ${st('GMD meta',nf(l.gmd,2)+' kg')}${st('Ração',esc(r?r.nome:'—'))}${fim?st('Arquivado',dB(fim).slice(0,5)+`<small>${dB(fim).slice(6)}</small>`):st('Saída prevista',saiDia?dB(saiDia).slice(0,5)+`<small>${saiPor}</small>`:'—')}
      ${[['Local',l.sistema?`<span style="white-space:normal;line-height:1.2;display:block">${esc(l.sistema)}</span>`:''],['Entrada',`${dB(e.dia).slice(0,5)}<small>${nf(e.cab)} cab</small>`],['Peso de entrada',nf(pesoEntMed(l))+' kg'],['Peso de compra',e.pesoC?`${nf(e.pesoC)} kg<small>quebra ${pc((e.pesoC-e.peso)/e.pesoC*100,1)}</small>`:''],
        ['Compra / cab',rs(valorCompra(l)/cabEntTot(l))],['Idade',l.idade?nf(l.idade)+' meses':''],['Rend. esperado',l.rcPrev?pc(l.rcPrev,2):''],
        ['Dias previstos',l.diasPrev?`${nf(l.diasPrev)}<small>até ${dB(somaDias(e.dia,l.diasPrev))}</small>`:'']].filter(x=>x[1]).map(([a,b])=>st(a,b)).join('')}</div>`;}
function loteAvisos(l,C){const R_=(C||calcLote(l)).R||{};return [R_.semPreco?`${R_.semPreco} dia(s) com ração sem preço ou sem matéria seca completa.`:'',R_.semReg?`${R_.semReg} dia(s) sem trato lançado no curral do lote.`:''].filter(Boolean).map(a=>`<p class="aviso warn">${a}</p>`).join('');}
function tLote(t){
  const l=G.it[t.id];if(!l||l.del)return `${voltar()}<p class="note">Lote não encontrado.</p>`;
  const hj=hojeKey(),cab=cabAtual(l),fim=fimLote(l),ref=fim||hj,X=gCtx(),dRef=t.dia||(fim||hj);GT.dia=dRef;const x=diaLote(l,dRef,X),dd=dB(dRef).slice(0,5);
  const r=racaoEm(l,ref),pz=pesagensDe(l),sd=saidasDe(l),cs=custosDe(l),pj=pesoEm(l,ref),e=l.ent;
  /* saída prevista: pelo peso desejado (meta de ganho) ou pelos dias de cocho previstos */
  let saiDia=null,saiPor='';if(!fim&&l.alvo&&l.gmd>0){saiDia=somaDias(hj,Math.max(0,Math.ceil((l.alvo-pj)/l.gmd)));saiPor=`peso ${nf(l.alvo)} kg`;}
  else if(!fim&&l.diasPrev){saiDia=somaDias(e.dia,l.diasPrev);saiPor=`${nf(l.diasPrev)} dias de cocho`;}
  let ant={dia:e.dia,peso:+e.peso};
  const lp=pz.map((p,ip)=>{const d2=difDias(ant.dia,p.dia),pr=pesoEm(l,p.dia,pz.slice(0,ip)),g=d2>0?(+l.gmd||0)+(p.peso-pr)/d2:NaN;ant=p;   // com entrada de animais no meio, compara com o peso já misturado
    return `<div class="gPesC"><button class="mini danger" data-g="apaga" data-id="${p.uid}" data-o="pesagem">✕</button><small>${dB(p.dia)}</small><b>${nf(p.peso)} kg</b><small>${p.cab?nf(p.cab)+' cab · ':''}GMD ${nf(g,3)}${p.proj?` · <span class="${p.peso>=p.proj?'ok':'bad'}">proj. ${nf(p.proj)}</span>`:''}</small></div>`;}).join('');
  const tipoS=s=>s.mot==='morte'?['✝ Morte','mo']:s.retirada?['🚑 Retirada','mo']:s.mot==='transf'?(+s.vi>0?['↔ Venda interna','vi']:['↔ Transferência','tr']):s.mot==='apart'?['✂ Apartação','ap']:s.mot==='falta'?['📋 Animais faltantes','mo']:s.interno?['🔒 Fechamento interno','ve']:['💲 Venda','ve'];
  const destS=s=>{const d=s.destino&&G.it[s.destino];if(d&&!d.del)return d.nome+(curralEm(d,s.dia)?' · '+curralEm(d,s.dia):'');if(ehVenda(s))return nomeCpr(s)||'—';return [s.causa,s.obs].filter(Boolean).join(' · ')||'—';};
  const valS=s=>s.mot==='transf'&&+s.vi>0?+s.vi:ehVenda(s)?valorVenda(s):NaN;
  const ls=sd.slice().sort((a,b)=>(b.dia||'').localeCompare(a.dia||'')||(b.ts||0)-(a.ts||0)).map(s=>{const [tx,cl]=tipoS(s),r=resSai(s),v=valS(s),det=ok(r)?`compra ${rs(crDe(s))} + custos ${rs(custoSai(s)-crDe(s))} = ${rs(custoSai(s))} · <b class="${r>=0?'ok':'bad'}">${r>=0?'lucro':'prejuízo'} ${rs(r)}</b>`:s.mot==='transf'?`levou ${rs(+s.custo||0)} de custo para o lote de destino`:s.mot==='falta'?`custo ${rs(+s.custo||0)} separado${(s.achados||[]).length?` · achados ${nf((s.achados||[]).reduce((a,x)=>a+(+x.cab||0),0))}`:''}${s.excl?` · excluídos ${nf(+s.excl.cab||0)}`:''}`:s.mot==='morte'&&+s.custo>0?`prejuízo ${rs(+s.custo)} (compra + trato até o dia)`:'';
    const ac=`<span class="gSaiAc" onclick="event.preventDefault()"><button class="mini" data-g="imgVenda" data-id="${s.uid}" title="Foto desta saída (sem resultado)">🖼</button>${s.mot==='falta'?`<button class="mini" data-g="ir" data-t="faltaForm" data-id="${l.uid}" data-sid="${s.uid}">✎</button>`:''}${s.mot==='transf'&&!s.novoLote&&s.entl?`<button class="mini" data-g="ir" data-t="transfForm" data-id="${l.uid}" data-old="${s.uid}" title="Alterar a transferência">✎</button>`:''}${ehVenda(s)||s.mot==='morte'?`<button class="mini" data-g="ir" data-t="saiForm" data-id="${l.uid}" data-o="${s.mot==='morte'?'morte':s.interno?'interno':'venda'}" data-sid="${s.uid}" title="Alterar">✎</button>`:''}${s.mot==='apart'?'':`<button class="mini danger" data-g="apaga" data-id="${s.uid}" data-o="${s.mot==='transf'?'transferência (volta os animais e o custo para este lote)':'saída'}">✕</button>`}</span>`;
    return `<details class="gSaiLin"><summary><span class="d">${dB(s.dia)}</span><span><span class="gSaiTp ${cl}">${tx}</span></span><span class="ds">${esc(destS(s))}</span><span class="n cb">${nf(s.cab)}<i> cab</i></span><span class="n ps">${s.mot==='morte'||!(+s.peso>0)?'—':nf(s.peso)+'<i> kg</i>'}</span><span class="n">${ok(v)&&v>0?rs(v):'—'}</span><span class="n r ${ok(r)?(r>=0?'ok':'bad'):''}">${ok(r)?rs(r):'—'}</span>${ac}</summary>${det?`<div class="gSaiDet">${det}</div>`:''}</details>`;}).join('');
  /* entradas de animais: mesma lista das saídas (data · tipo · origem · cab · peso · valores) */
  const entTp=x=>!x?['📥 Entrada do lote','ve']:x.de?(x.vi?['↔ Venda interna','vi']:['↔ Transferência','tr']):['📥 Entrada','ve'];
  const entOri=x=>{if(!x)return 'Entrada do lote';const o=x.de&&G.it[x.de];return o&&!o.del?'de '+o.nome:(x.obs||'—');};
  const entLin=(o,v1,v2,det)=>{const [tx,cl]=entTp(o.x),ac=`<span class="gSaiAc" onclick="event.preventDefault()"><button class="mini" data-g="imgEnt" data-id="${l.uid}" data-eid="${o.x?o.x.uid:''}" title="Foto desta entrada">🖼</button>${!o.x?`<button class="mini" data-g="ir" data-t="loteForm" data-id="${l.uid}" title="Alterar (editar lote)">✎</button>${(()=>{const tr=gTodos('saida').find(x=>x.mot==='transf'&&x.novoLote&&x.destino===l.uid);
      return tr?`<button class="mini danger" data-g="apaga" data-id="${tr.uid}" data-o="transferência (o lote ${esc(l.nome)} criado nela também é apagado e os animais voltam)" title="Desfazer a transferência">✕</button>`
        :`<button class="mini danger" data-g="apagaLote" data-id="${l.uid}" title="Apagar o lote">✕</button>`;})()}`
      :`${o.x.falta?'':o.x.transf?((()=>{const tr=G.it[o.x.transf];return tr&&!tr.del?`<button class="mini" data-g="ir" data-t="transfForm" data-id="${tr.lote}" data-old="${tr.uid}" title="Alterar a transferência">✎</button>`:'';})()):`<button class="mini" data-g="entEd" data-id="${l.uid}" data-eid="${o.x.uid}" title="Alterar a entrada">✎</button>`}<button class="mini danger" data-g="apaga" data-id="${o.x.uid}" data-o="${o.x.transf?'entrada (apaga também a transferência)':'entrada de animais'}">✕</button>`}</span>`;
    return `<details class="gSaiLin"><summary><span class="d">${dB(o.dia)}</span><span><span class="gSaiTp ${cl}">${tx}</span></span><span class="ds">${esc(entOri(o.x))}</span><span class="n cb">${nf(o.cab)}<i> cab</i></span><span class="n ps">${o.peso>0?nf(o.peso)+'<i> kg</i>':'—'}</span><span class="n">${v1}</span><span class="n r">${v2}</span>${ac}</summary>${det?`<div class="gSaiDet">${det}</div>`:''}</details>`;};
  const entCab=(a,b)=>`<div class="gSaiCab"><span>Data</span><span>Tipo</span><span>Origem</span><span class="n">Cab.</span><span class="n">Peso</span><span class="n">${a}</span><span class="n">${b}</span><span></span></div>`;
  const lc=cs.map(c=>`<tr><td>${dB(c.dia)}</td><td>${esc(c.cat)}${c.desc?`<small>${esc(c.desc)}</small>`:''}</td><td>${rs(+c.rs)}</td><td class="acoes"><button class="mini danger" data-g="apaga" data-id="${c.uid}" data-o="despesa">✕</button></td></tr>`).join('');
  const hist=(arr,fmt,o)=>(arr||[]).map((h,i)=>`<tr><td>${dB(h.desde)}</td><td>${esc(fmt(h))}</td><td class="acoes">${i?`<button class="mini danger" data-g="apagaHist" data-id="${l.uid}" data-o="${o}" data-i="${i}">✕</button>`:''}</td></tr>`).join('');
  const N=GT.evN===0&&fim?Math.max(1,difDias(l.ent.dia,dRef)+1):(GT.evN||15),pts=dadosEvol(l,dRef,N);   // 0 = histórico completo (lote arquivado)
  const tabDias=pts.slice().reverse().map(p=>{const y=diaLote(l,p.d,X),lt=y?G.it[idLeit(p.d,y.c)]:null;return `<tr><td>${dB(p.d).slice(0,5)}</td><td>${y?nf(y.mn):'—'}</td><td>${nf(p.ims,2)}</td><td>${pc(p.pv,2)}</td><td>${lt&&!lt.del?notaTxt(lt.nota):'—'}</td></tr>`;}).join('');
  const ficha=[['Local',l.sistema],['Sexo',sexoTxt(l.sexo)],['Raça',l.raca],['Categoria',catNorm(l.cat)],['Idade',l.idade?nf(l.idade)+' meses':''],
    ['Entrada',`${dB(e.dia)} · ${nf(e.cab)} cab · ${nf(e.peso)} kg`],['Peso de compra',e.pesoC?`${nf(e.pesoC)} kg · quebra ${pc((e.pesoC-e.peso)/e.pesoC*100,1)}`:''],
    ['Entradas depois',entradasDe(l).length?`${entradasDe(l).length}× · +${nf(cabEntTot(l)-(+e.cab||0))} cab · total ${nf(cabEntTot(l))} cab`:''],
    ['Compra',`${rs(valorCompra(l))} (${rs(valorCompra(l)/cabEntTot(l))}/cab)`],['Peso desejado',l.alvo?nf(l.alvo)+' kg':''],['Dias de cocho previstos',l.diasPrev?`${nf(l.diasPrev)} (até ${dB(somaDias(e.dia,l.diasPrev))})`:''],
    ['Rendimento esperado',l.rcPrev?pc(l.rcPrev,2):'']].filter(x=>x[1]);
  const projTxt=fim?'':[30,60,90].map(n=>`+${n} dias: <b>${nf(pesoEm(l,somaDias(hj,n)))} kg</b>`).join(' · ');
  const lt=x?G.it[idLeit(dRef,x.c)]:null,cusDia=x?((ok(x.custoR)?x.custoR:0)+x.custoOp):NaN;
  const P_dia=()=>`  <section class="panel gDiaBox">${navData('gRefDia',dRef,'Consumo do dia')}
    ${x?(()=>{const t=x.mn>0,v=(s)=>t?s:'—';return `<div class="stat gStat3">${st('MN no cocho',v(nf(x.mn)+' kg'))}${st('MN/cab',v(nf(x.mnCab,2)+' kg'))}${st('MS/cab',v(nf(x.msCab,2)+' kg'))}
      ${st('% do peso vivo',v(pc(x.pv,2)))}${st('Custo/cab',rs(cusDia/x.cab))}${st('Nota leitura',lt&&!lt.del?notaLt(lt):'—')}</div>`;})()+`
    ${x.mn>0?'':`<p class="aviso warn">Sem trato lançado no ${esc(x.c)} em ${dd}.</p>`}`:`<p class="note">O lote não estava no cocho em ${dd}.</p>`}
  </section>
`,P_evol=()=>`  ${`<section class="panel"><details class="gMais gTopo" data-evol${GT.evolAb?' open':''}><summary>Evolução do consumo</summary>`+`<div class="linhas">${[7,15,30].map(n=>`<button data-g="evolN" data-n="${n}" class="${N===n?'sel':''}">${n} dias</button>`).join('')}</div>${svgEvol(pts)}
    <details class="gMais"><summary>Ver os ${pts.length} dias em tabela</summary><div class="tablebox"><table class="gTab"><thead><tr><th>Dia</th><th>MN kg</th><th>MS/cab</th><th>% IMS</th><th>Nota</th></tr></thead><tbody>${tabDias}</tbody></table></div></details><div class="row compart fz3 gEvBts"><button class="verde mini" data-g="evolExp" data-tp="pdf" data-id="${l.uid}">📄 PDF</button><button class="verde mini" data-g="evolExp" data-tp="img" data-id="${l.uid}">🖼 Foto</button><button class="verde mini" data-g="evolExp" data-tp="xls" data-id="${l.uid}">📊 Excel</button></div>`+'</details></section>'}
`,P_pes=()=>`  ${card('Pesagens',`<div class="gPesFx"><div class="gPesC ent"><small>${dB(e.dia)} · entrada</small><b>${nf(e.peso)} kg</b><small>${nf(e.cab)} cab</small></div>${lp}</div>${projTxt?`<p class="note">Projeção: ${projTxt}</p>`:''}`)}
`,P_ent=()=>`  ${card('Entradas de animais',(()=>{const L=[{dia:e.dia,cab:+e.cab||0,peso:+e.peso||0,x:null}].concat(entradasDe(l).map(x=>({dia:x.dia,cab:+x.cab||0,peso:+x.peso||0,x}))).sort((a,b)=>(b.dia||'').localeCompare(a.dia||''));
    const cabT=L.reduce((a,o)=>a+o.cab,0),kgT=L.reduce((a,o)=>a+o.cab*o.peso,0),rsT=entradasDe(l).reduce((a,x)=>a+(+x.rs||0),0),v0=(()=>{try{return valorCompra(l)-entCompra(l);}catch(_){return NaN;}})(),vT=(ok(v0)&&v0>0?v0:0)+rsT;
    return `<div class="gSaiRes5"><div><small>Cabeças</small><b>${nf(cabEntTot(l))} cab</b></div><div><small>Peso de entrada médio</small><b>${nf(pesoEntMed(l))} kg</b></div><div><small>Peso total</small><b>${nf(kgT)} kg</b></div><div><small>Entradas</small><b>${nf(L.length)}</b></div><div><small>${e.unid==='transf'||l.apDe||!(v0>0)?'Valor trazido':rsT>0?'Valor (compra + trazido)':'Valor da compra'}</small><b>${vT>0?rs(vT):'—'}</b></div></div>
    <div class="gSaiLista">${entCab('Peso total','Valor')}${L.map(o=>entLin(o,o.cab*o.peso>0?nf(o.cab*o.peso)+' kg':'—',o.x?(+o.x.rs>0?rs(+o.x.rs):'—'):(ok(v0)&&v0>0?rs(v0):'—'),[o.x&&o.x.de?(o.x.vi?'compra (venda interna)':'custo trazido do outro lote')+(+o.x.rs>0?' '+rs(+o.x.rs):''):'',o.x&&o.x.obs?esc(o.x.obs):''].filter(Boolean).join(' · '))).join('')}</div>
    <p class="note">${entradasDe(l).length?'O custo já lançado continua no lote e passa a ser dividido por todas as cabeças. ':''}Toque na linha para ver os detalhes.</p>`;})())}
`,P_cus=()=>`  ${cs.length?card('Outros custos',`<div class="tablebox"><table class="gTab"><thead><tr><th>Data</th><th>Tipo</th><th>Valor</th><th></th></tr></thead><tbody>${lc}</tbody></table></div><p class="note">Total: ${rs(cs.reduce((a,c)=>a+(+c.rs||0),0))}</p>`):card('Outros custos',`<p class="note">Nenhum outro custo lançado neste lote${fim?'':' (vacina, frete, remédio…). Lance em 💉 Outros custos, lá em cima'}.</p>`)}
`,P_sai=()=>`  ${sd.length?card('Saídas',(()=>{const sm=f=>sd.filter(f).reduce((a,s)=>a+(+s.cab||0),0),rec=sd.reduce((a,s)=>a+(ok(valS(s))?valS(s):0),0),res=sd.reduce((a,s)=>a+(ok(resSai(s))?resSai(s):0),0),temR=sd.some(s=>ok(resSai(s)));
    return `<div class="gSaiRes5"><div><small>Vendidos</small><b>${nf(sm(ehVenda))} cab</b></div><div><small>Transferidos</small><b>${nf(sm(s=>s.mot==='transf'))} cab</b></div><div><small>Mortes / faltas</small><b>${nf(sm(s=>s.mot==='morte'||s.mot==='falta'))} cab</b></div><div><small>Receita</small><b>${rs(rec)}</b></div><div class="${temR?(res>=0?'pos':'neg'):''}"><small>Resultado das saídas</small><b>${temR?rs(res):'—'}</b></div></div>
    <div class="gSaiLista"><div class="gSaiCab"><span>Data</span><span>Tipo</span><span>Destino / comprador</span><span class="n">Cab.</span><span class="n">Peso</span><span class="n">Valor</span><span class="n">Resultado</span><span></span></div>${ls}</div><p class="note">Toque na linha para ver compra + custos de cada saída.</p>`;})()):card('Saídas','<p class="note">Nenhuma saída neste lote ainda (venda, transferência, morte…).</p>')}
`,P_fic=()=>`  <section class="panel"><details class="gMais gTopo" open><summary>Ficha do lote</summary><div class="gFichaQ">${ficha.map(([a,b])=>`<div><small>${a}</small><b>${esc(b)}</b></div>`).join('')}</div>${l.obs?`<p class="note">${esc(l.obs)}</p>`:''}</details></section>`;
  /* lote arquivado: entradas com compra (lançada e pela base fixada), evolução só em tabela */
  const P_entArq=()=>{const f=cmpFixDe(l),A=f.m==='lanc'?null:compraPelaVenda(l,calcLote0(l),f.m==='dig'?f.pr:undefined,f.rc),pV=A?A.pV:NaN,rcC=f.m==='lanc'?(+e.rcC||50):f.rc,kg0=+(e.pesoC||e.peso)||0;
    const arr0=(+e.cab||0)*kg0*rcC/100/15,v0=valorCompra(l)-entCompra(l),L=[{dia:e.dia,cab:+e.cab||0,peso:kg0,arr:arr0,lanc:v0,base:ok(pV)?arr0*pV+(+e.outros||0):v0,obs:'entrada do lote',x:null}]
      .concat(entradasDe(l).map(x=>{const a=(+x.cab||0)*(+x.peso||0)*rcC/100/15;return {dia:x.dia,cab:+x.cab||0,peso:+x.peso||0,arr:x.de?NaN:a,lanc:valEnt(x,precoSim(l)),base:x.de||!ok(pV)?valEnt(x,precoSim(l)):a*pV,obs:(x.obs||'')+(x.de?(x.vi?' · venda interna':' · custo trazido'):''),x};}));
    const T=k=>L.reduce((a,o)=>a+(ok(o[k])?o[k]:0),0),cabT=T('cab'),kgT=L.reduce((a,o)=>a+o.cab*o.peso,0);
    return card('Entradas de animais',`<p class="note">📌 Compra ${esc(cmpFixTxt(l))}${ok(pV)&&f.m!=='dig'?` · <b>${rs(pV)}/@</b>`:''}${f.m==='lanc'?` · rendimento de entrada ${pc(rcC,2)}`:''}</p>
      <div class="gSaiRes5"><div><small>Cabeças</small><b>${nf(cabT)} cab</b></div><div><small>Peso médio</small><b>${cabT?nf(kgT/cabT):'—'} kg</b></div><div><small>@ de entrada</small><b>${nf(T('arr'),2)}</b></div><div><small>Compra lançada</small><b>${rs(T('lanc'))}</b></div><div class="pos"><small>Pela base fixada</small><b>${rs(T('base'))}</b></div></div>
      <div class="gSaiLista">${entCab('Compra lançada','Pela base fixada')}${L.slice().sort((a,b)=>(b.dia||'').localeCompare(a.dia||'')).map(o=>entLin(o,rs(o.lanc),`<b>${rs(o.base)}</b>`,[`peso total ${nf(o.cab*o.peso)} kg`,ok(o.arr)?`${nf(o.arr,2)} @ · ${o.arr>0?rs(o.lanc/o.arr)+'/@ lançado':''}`:'',o.obs&&o.obs!=='entrada do lote'?esc(o.obs):''].filter(Boolean).join(' · '))).join('')}</div>
      <p class="note">Toque na linha para ver peso total, @ e observação.</p>`);};
  /* lote arquivado: custos do período (alimentação, operacional, outros) e consumo total */
  const P_cusArq=()=>{const C=calcLote(l),R=C.R,cabR=C.cabE-(C.cabT||0)-(C.faltas||0),cd=R.cabDias||NaN,dl=R.dias||NaN,tS=(C.alim||0)+(C.op||0)+(C.outros||0);let mnT=R.mn,msT=R.ms;
    const t_=(r,v)=>`<div><small>${r}</small><b>${v}</b></div>`,ton=v=>ok(v)?nf(v/1000,1)+' t':'—';
    const lin=(n,tot,gB,cls)=>`<tr class="${cls||''}"><td>${n}</td><td style="white-space:nowrap">${rs(tot)}</td><td>${tS?pc(tot/tS*100,1):'—'}</td><td style="white-space:nowrap">${rs(cabR?tot/cabR:NaN)}</td><td style="white-space:nowrap">${rs(gB/cd)}</td><td style="white-space:nowrap">${rs(gB/dl)}</td></tr>`;
    const gA=R.custoR||0,gO=R.custoOp||0,gU=custosDe(l).filter(c=>c.dia<=C.ate).reduce((a,c)=>a+(+c.rs||0),0);
    const fB=gA>0&&ok(C.alim)?C.alim/gA:1;mnT=mnT*fB;msT=msT*fB;   // consumo na mesma base do custo de alimentação (sem a parte dos transferidos)
    return card('Custos',`<div class="gSaiRes5">${t_('Consumo total · MN',ton(mnT))}${t_('Consumo total · MS',ton(msT))}${t_('MN por cab/dia',nf(C.mnCab,2)+' kg')}${t_('MS por cab/dia',nf(C.msCab,2)+' kg')}${t_('Dias no lote',nf(R.dias))}</div>
      <div class="gSaiRes5">${t_('Preço médio · R$/kg MN',rs(mnT>0?(C.alim||0)/mnT:NaN,3))}${t_('Preço médio · R$/kg MS',rs(msT>0?(C.alim||0)/msT:NaN,3))}${t_('Custo total · alimentação',rs(C.alim))}${t_('Custo por dia · lote',rs((gA+gO+gU)/dl))}${t_('Diária total · cab/dia',rs(C.diaria))}</div>
      <div class="tablebox"><table class="gTab"><thead><tr><th>Custo</th><th>Total</th><th>% do total</th><th>Por cabeça</th><th>Por cab/dia</th><th>Por dia (lote)</th></tr></thead><tbody>
      ${lin('Alimentação',C.alim||0,gA)}${lin('Operacional',C.op||0,gO)}${lin('Outros custos',C.outros||0,gU)}${lin('<b>Total (sem a compra)</b>',tS,gA+gO+gU,'grp')}</tbody></table></div>
      ${cs.length?`<h3 class="gSubT">Outros custos lançados</h3><div class="tablebox"><table class="gTab"><thead><tr><th>Data</th><th>Tipo</th><th>Valor</th><th></th></tr></thead><tbody>${lc}</tbody></table></div>`:`<p class="note">Nenhum outro custo lançado${fim?'':' (vacina, frete, remédio…): lance em 💉 Outros custos, lá em cima'}.</p>`}
      <p class="note">Sem a compra dos animais. Por cab/dia e por dia usam todos os animais que passaram pelo lote${C.cabT?`; total e por cabeça já sem o custo dos ${nf(C.cabT)} cab transferidos`:''}.</p>`);};
  const P_evolArq=()=>`<section class="panel"><details class="gMais gTopo" data-evol${GT.evolAb?' open':''}><summary>Evolução do consumo</summary>`+(`<div class="linhas">${[7,15,30].map(n=>`<button data-g="evolN" data-n="${n}" class="${GT.evN===n?'sel':''}">${n} dias</button>`).join('')}<button data-g="evolN" data-n="0" class="${GT.evN===0?'sel':''}">Desde o início</button></div>
    <div class="tablebox"><table class="gTab"><thead><tr><th>Dia</th><th>MN kg</th><th>MS/cab</th><th>% IMS</th><th>Nota</th></tr></thead><tbody>${tabDias}</tbody></table></div><p class="note">${nf(pts.length)} dia(s) · do mais recente para o mais antigo</p><div class="row compart fz3 gEvBts"><button class="verde mini" data-g="evolExp" data-tp="pdf" data-id="${l.uid}">📄 PDF</button><button class="verde mini" data-g="evolExp" data-tp="img" data-id="${l.uid}">🖼 Foto</button><button class="verde mini" data-g="evolExp" data-tp="xls" data-id="${l.uid}">📊 Excel</button></div>`)+'</details></section>';
  /* histórico de curral e ração (já aberto) e, separado embaixo de tudo, o botão de apagar o lote */
  const P_hist=()=>`<section class="panel"><details class="gMais gTopo" data-hist${GT.histAb?' open':''}><summary>Histórico de curral e ração</summary><div class="tablebox"><table class="gTab"><thead><tr><th>Desde</th><th>Curral</th><th></th></tr></thead><tbody>${hist(l.curr,h=>h.c,'curr')}</tbody></table></div>
    <div class="tablebox"><table class="gTab"><thead><tr><th>Desde</th><th>Ração</th><th></th></tr></thead><tbody>${hist(l.rac,h=>{const rr=G.it[h.r];return rr&&!rr.del?rr.nome:'(apagada)';},'rac')||'<tr><td colspan="3">Sem ração escolhida</td></tr>'}</tbody></table></div></details></section>`;
  const P_apaga=()=>`<section class="panel gApagaLote"><button class="dangerfill" data-g="apagaLote" data-id="${l.uid}">Apagar lote</button></section>`;
  const TILES=()=>loteTiles(l);
  /* lote ativo: Resultado até hoje (só a base da compra e os arquivos PDF/Foto/Excel: os dados ficam no relatório) e Simular venda, no fim da tela, minimizados */
  const P_res=()=>{if(partesApart(l).length)return '';const T={t:'rel',id:l.uid,emb:1,embSim:1,cmp:GT.cmp,cmpPr:GT.cmpPr,cmpRc:GT.cmpRc,
      embExtra:`<div class="gRelTit"><b>📊 Resultado até hoje</b><div class="gRelTitBts"><button class="verde mini" data-g="pdfLote" data-id="${l.uid}">📄 PDF</button><button class="verde mini" data-g="imgLote" data-id="${l.uid}">🖼 Foto</button><button class="verde mini" data-g="xlsLote" data-id="${l.uid}">📊 Excel</button></div></div>`};
    let h='';try{h=tRelLote(T);}catch(e){console.error(e);return '';}if(!GT.cmp)GT.cmp=T.cmp;if(!GT.cmpRc)GT.cmpRc=T.cmpRc;
    const sub=s=>s.replace(/<section class="panel/g,'<div class="gResSub').replace(/<\/section>/g,'</div>');
    return `<section class="panel"><details class="gMais gTopo" data-resab${GT.resAb?' open':''}><summary>📊 Resultado até hoje</summary>${sub(h)}</details></section>
      ${T.simOut?`<section class="panel"><details class="gMais gTopo" data-simab${GT.simAb?' open':''}><summary>🧮 Simular venda hoje</summary>${sub(T.simOut).replace(/<h2>Simular venda hoje<\/h2>/,'')}</details></section>`:''}`;};
  const RESTO_LOTE=()=>fim?P_entArq()+P_sai()+P_pes()+P_cusArq()+P_evolArq()+P_hist()+P_apaga():P_dia()+P_ent()+P_sai()+P_pes()+P_cusArq()+P_evol()+P_hist()+P_res()+P_apaga();   // ordem: entradas, saídas, pesagens, custos, evolução, histórico de curral e ração; apagar lote separado no fim
  const relEmb=fim&&!partesApart(l).length;   // lote arquivado: o relatório final aparece na própria tela do lote
  if(relEmb)return `${voltar('Lotes')}<section class="panel${resDesc(l)?' gResDescL':''}"><div class="gLoteTopo">${seloCurral(curralEm(l,ref))}<div><h2>${esc(l.nome)}</h2><span class="pill">Arquivado em ${dB(fim)}</span>
      ${(()=>{const t=[sexoTxt(l.sexo),l.raca,catNorm(l.cat)].filter(x=>x&&x!=='—').join(' · ');return t?`<p class="note">${esc(t)}</p>`:'';})()}${l.obs?`<p class="note">📝 ${esc(l.obs)}</p>`:''}</div></div>
    ${TILES()}
    ${loteAvisos(l)}
    <div class="gAcoes"><button data-g="ir" data-t="loteForm" data-id="${l.uid}">✎ Editar dados</button></div></section>
  ${(()=>{GT.emb=1;GT.embExtra=`<div class="gRelTit"><b>📊 Relatório final</b><div class="gRelTitBts"><button class="verde mini" data-g="pdfLote" data-id="${l.uid}">📄 PDF</button><button class="verde mini" data-g="imgLote" data-id="${l.uid}">🖼 Foto</button><button class="verde mini" data-g="xlsLote" data-id="${l.uid}">📊 Excel</button></div></div>${resBts(l)}`;try{return tRelLote(GT);}finally{delete GT.emb;delete GT.embExtra;}})()}
  ${RESTO_LOTE()}`;
  return `${voltar('Lotes')}<section class="panel"><div class="gLoteTopo">${seloCurral(curralEm(l,ref))}<div><h2>${esc(l.nome)}</h2><span class="pill${fim?'':' done'}">${fim?'Arquivado em '+dB(fim):'Ativo'}</span>
      ${(()=>{const t=[sexoTxt(l.sexo),l.raca,catNorm(l.cat)].filter(x=>x&&x!=='—').join(' · ');return t?`<p class="note">${esc(t)}</p>`:'';})()}${l.obs?`<p class="note">📝 ${esc(l.obs)}</p>`:''}</div></div>
    ${TILES()}
    <div class="gAcoes">
      <button data-g="ir" data-t="loteForm" data-id="${l.uid}">✎ Editar dados</button>${fim?'':`
      <button data-g="ir" data-t="custoForm" data-id="${l.uid}">💉 Outros custos</button>`}
    </div>
    ${apInfo(l)}${fim||partesApart(l).length?`<button class="primary" data-g="ir" data-t="rel" data-id="${l.uid}">📊 ${partesApart(l).length?'Relatório da apartação':'Relatório final'}</button>`:''}</section>
  ${RESTO_LOTE()}`;
}
function tPesForm(t){const l=G.it[t.id];GT.pesLote=l.uid;
  return `${voltar()}<section class="panel"><h2>Pesagem · ${esc(l.nome)}</h2><div class="gForm">${[
    {k:'dia',l:'Data da pesagem',t:'dia',v:hojeKey()}].map(campo).join('')}</div>
    <div class="gPesBox"><div><small>Peso projetado</small><b id="gPesProj">—</b><span id="gPesProjInfo"></span></div></div>
    <div class="gForm">${[{k:'peso',l:'Peso pesado (atual)',suf:'kg, média por cabeça',t:'num'}].map(campo).join('')}</div>
    <div class="stat" id="gPesRes"></div>
    <div class="gForm">${[{k:'cab',l:'Quantidade pesada (opcional)',t:'num',meia:1},{k:'obs',l:'Observação',meia:1}].map(campo).join('')}</div>
    <p class="note">Depois de salvar, a projeção do peso passa a partir desta pesagem.</p>
    <button class="primary" data-g="salvaPes" data-id="${l.uid}">Salvar pesagem</button></section>`;}
/* GMD real de uma pesagem: o mesmo cálculo da projeção (dia seguinte à entrada, animais que entraram no meio contam só os dias deles).
   A projeção é linear no GMD: peso = A + GMD × D  →  GMD = (pesado − A) ÷ D  (D = dias médios de ganho dos animais) */
function gmdPesagem(l,dia,peso,pz){try{const A=pesoEm(Object.assign({},l,{gmd:0}),dia,pz),B=pesoEm(Object.assign({},l,{gmd:1}),dia,pz),D=B-A;
  return {gmd:D>0?(+peso-A)/D:NaN,base:A,dm:D};}catch(e){return {gmd:NaN,base:NaN,dm:NaN};}}
function calcPes(){const l=G.it[GT.pesLote];if(!l||!$('gPesProj'))return;const dia=fv('dia')||hojeKey();
  const pz=pesagensDe(l).filter(p=>p.dia<dia);const ant=pz.length?pz[pz.length-1]:{dia:l.ent.dia,peso:+l.ent.peso,ent:1};
  const proj=pesoEm(l,dia,pz);$('gPesProj').textContent=nf(proj)+' kg';
  $('gPesProjInfo').textContent=`${ant.ent?'entrada':'última pesagem'} ${dB(ant.dia)}: ${nf(ant.peso)} kg + ${nf(l.gmd,2)} kg/dia × ${nf(difDias(ant.dia,dia))} dias`+(entradasDe(l).some(x=>x.dia>ant.dia&&x.dia<=dia)?' · com a entrada de animais no meio (peso misturado)':'');
  const p=fn('peso'),box=$('gPesRes');if(!(p>0)){box.innerHTML='';return;}
  const dif=p-proj,gmd=gmdPesagem(l,dia,p,pz).gmd,cls=dif>=0?'ok':'bad';
  box.innerHTML=st('Diferença do projetado',`<span class="${cls}">${dif>0?'+':''}${nf(dif)} kg (${dif>0?'+':''}${nf(dif/proj*100,1)}%)</span>`)+st('GMD real no período',`<span class="${gmd>=(l.gmd||0)?'ok':'bad'}">${nf(gmd,3)} kg/dia</span>`);}
function tCustoForm(t){const l=G.it[t.id];
  return `${voltar()}<section class="panel"><h2>Outros custos · ${esc(l.nome)}</h2><div class="gForm">${[
    {k:'dia',l:'Data',t:'dia',v:hojeKey(),meia:1},{k:'cat',l:'Tipo',t:'sel',op:TIPOS_CUSTO.map(x=>[x,x]),v:TIPOS_CUSTO[0],meia:1},
    {k:'desc',l:'Descrição',ph:'Ex.: Vacina aftosa + vermífugo'},{k:'rs',l:'Valor total do lote',t:'rs',meia:1}].map(campo).join('')}</div>
    <p class="note">Entra no custo do lote e no custo da @ produzida.</p>
    <button class="primary" data-g="salvaCusto" data-id="${l.uid}">Salvar</button></section>`;}
/* ---------- ✂ apartação (dividir o lote) ---------- */
function tApartForm(t){const l=G.it[t.id],hj=hojeKey();t.dia=t.dia||hj;
  if(!t.g){const r=racaoEm(l,hj),c=curralEm(l,hj);t.g=['A','B'].map(x=>({nome:`${l.nome} ${x}`,cab:'',peso:'',c,r:r?r.uid:''}));}
  const opC=opCurrais(''),opR=opRacoes('');
  const grupos=t.g.map((g,i)=>`<div class="gApGr"><div class="gApTop"><b>Lote novo ${i+1}</b>${t.g.length>2?`<button class="mini danger" data-g="apRm" data-i="${i}">✕</button>`:''}</div>
    <div class="gForm"><div class="gCampo"><label>Nome do lote</label><input type="text" data-ap="${i}|nome" value="${esc(g.nome)}" autocomplete="off"></div>
    <div class="gCampo meia"><label>Quantidade</label><input type="text" inputmode="decimal" data-ap="${i}|cab" value="${esc(g.cab)}" autocomplete="off"></div>
    <div class="gCampo meia"><label>Peso médio na pesagem <span class="gSuf">(kg)</span></label><input type="text" inputmode="numeric" class="gD2" data-ap="${i}|peso" value="${esc(f2(g.peso))}" autocomplete="off"></div>
    <div class="gCampo meia"><label>Curral / pasto</label><select data-ap="${i}|c">${opC.map(([a,b])=>`<option value="${esc(a)}"${a===g.c?' selected':''}>${esc(b)}</option>`).join('')}</select></div>
    <div class="gCampo meia"><label>Ração</label><select data-ap="${i}|r">${opR.map(([a,b])=>`<option value="${esc(a)}"${a===g.r?' selected':''}>${esc(b)}</option>`).join('')}</select></div>
    <div class="gCampo"><label>Observação do lote</label><input type="text" data-ap="${i}|obs" value="${esc(g.obs||'')}" autocomplete="off" placeholder="ex.: brincos 1023, 1045"></div></div></div>`).join('');
  return `${voltar()}<section class="panel"><h2>✂ Apartar / dividir · ${esc(l.nome)}</h2>
    <p class="note">O lote <b>${esc(l.nome)}</b> fecha na data da apartação com o ganho de peso medido na pesagem (relatório da apartação). Cada lote novo leva os custos até aqui <b>proporcionais ao peso</b> (cabeças × peso médio): quem pesa mais leva mais custo.</p>
    <div class="gForm"><div class="gCampo meia"><label for="gApDia">Data da apartação (pesagem)</label><input type="date" id="gApDia" value="${t.dia}"></div></div>
    ${grupos}<button data-g="apAdd">＋ Mais um lote</button>
    ${campoFaltas('gAp',t)}
    <div id="gApRes" class="gApRes"></div>
    <button class="primary" data-g="salvaApart" data-id="${l.uid}">✂ Confirmar apartação</button></section>`;}
/* prévia: cabeças, peso e quanto de custo cada lote novo leva */
function apPrevia(){const t=GT,l=G.it[t.id],box=$('gApRes');if(!box||!l)return null;const d=t.dia,tem=cabPres(l,d);
  const ant=somaDias(d,-1),R=resumoLote(l,ant<l.ent.dia?l.ent.dia:ant),outros=custosDe(l).filter(c=>c.dia<=d).reduce((a,c)=>a+(+c.rs||0),0);
  const custo=custoAteDia(l,d).total,G_=t.g.map(g=>({...g,cab:gNum(g.cab),peso:gNum(g.peso)}));
  const kgL0=G_.reduce((a,g)=>a+(g.cab>0&&g.peso>0?g.cab*g.peso:0),0),cabL0=G_.reduce((a,g)=>a+(g.cab>0?g.cab:0),0),FC=faltaCalc(l,d,tem,t,cabL0?kgL0/cabL0:0),cabF=FC.cab,pF=FC.p,kgF=FC.kg;
  const cab=cabL0+cabF,kgL=kgL0,kg=kgL+kgF,shF=FC.fixo!=null?FC.fixo:(kg?kgF/kg:0),fL=k=>kgL?(1-shF)*k/kgL:0;
  const cabL=cab-cabF,pesoM=cabL?kgL/cabL:NaN,pE=pesoEntMed(l),ganho=kgL-cabL*pE,dias=difDias(l.ent.dia,d);
  const lin=G_.map(g=>{const k=g.cab>0&&g.peso>0?g.cab*g.peso:0;return `<tr><td>${esc(g.nome||'—')}</td><td>${nf(g.cab)}</td><td>${nf(g.peso,1)}</td><td>${pc(fL(k)*100,1)}</td><td>${rs(custo*fL(k))}<small>${rs(g.cab?custo*fL(k)/g.cab:NaN)}/cab</small></td></tr>`;}).join('')+(cabF?`<tr><td>Faltaram<small>custo fica separado</small></td><td>${nf(cabF)}</td><td>${nf(pF,1)}<small>${t.fmodo==='entrada'?'entrada':'agora'}</small></td><td>${pc(shF*100,1)}</td><td>${rs(custo*shF)}</td></tr>`:'');
  box.innerHTML=`<div class="stat gStat3">${st('Cabeças',`${nf(cab)} de ${nf(tem)}`,cab===tem?'':'bad')}${st('Peso médio',nf(pesoM,1)+' kg')}${st('Ganho (GMD)',cabL?nf(ganho/cabL/Math.max(1,dias),2)+' kg/dia':'—')}</div>
    ${cab!==tem?`<p class="aviso warn">Em ${dB(d)} o lote tem ${nf(tem)} cabeças: a soma dos lotes novos precisa dar ${nf(tem)} (${cab<tem?'faltam '+nf(tem-cab):'sobram '+nf(cab-tem)}).</p>`:''}
    <div class="tablebox"><table><thead><tr><th>Lote novo</th><th>Qtd.</th><th>Peso</th><th>% do peso</th><th>Custo que leva</th></tr></thead><tbody>${lin}</tbody></table></div>
    <p class="note">Custo do lote até a apartação: <b>${rs(custo)}</b> (compra + alimentação + operacional + outros). GMD estimado = (peso da pesagem − peso de entrada ${nf(pE,1)} kg) ÷ ${nf(dias)} dias.</p>`;
  return {tem,cab,G_,d,cabF,pF,shF};}
function apLer(){document.querySelectorAll('[data-ap]').forEach(e=>{const [i,k]=e.dataset.ap.split('|');if(GT.g&&GT.g[i])GT.g[i][k]=e.value;});const d=$('gApDia');if(d&&d.value)GT.dia=d.value;['falta','fmodo','fpeso','fpesoT','fobs'].forEach(k=>{const e=$('gAp'+k);if(e)GT[k]=e.value;});}
function salvaApart(id){apLer();const l=G.it[id],P=apPrevia();if(!P)return;const {d,tem,cab,G_,cabF,pF,shF}=P;
  if(d<l.ent.dia)return toast('A data é antes da entrada do lote');if(d>hojeKey())return toast('A data não pode ser depois de hoje');
  if(G_.some(g=>!g.nome.trim()))return toast('Coloque o nome de cada lote novo');
  if(G_.some(g=>!(g.cab>0)||!(g.peso>0)))return toast('Coloque cabeças e peso médio de cada lote novo');
  if(G_.some(g=>!g.c))return toast('Escolha o curral de cada lote novo');
  if(cab!==tem)return toast(`A soma precisa dar ${nf(tem)} cabeças`);
  const nomes=G_.map(g=>g.nome.trim().toLowerCase());if(new Set(nomes).size<nomes.length)return toast('Os lotes novos estão com o mesmo nome');
  if(gTodos('lote').some(o=>nomes.includes(String(o.nome||'').trim().toLowerCase())))return toast('Já existe um lote com esse nome');
  if(saidasDe(l).some(s=>s.dia>=d)||entradasDe(l).some(x=>x.dia>d)||pesagensDe(l).some(p=>p.dia>d))return toast('O lote tem lançamentos depois dessa data: apague-os antes de apartar');
  if(!confirm(`Apartar ${l.nome} em ${dB(d)}?\n\n${G_.map(g=>`• ${g.nome}: ${nf(g.cab)} cab · ${nf(g.peso,1)} kg → ${g.c}`).join('\n')}${cabF?`\n• Faltaram ${nf(cabF)} cab (custo fica separado)`:''}\n\nO ${l.nome} fecha nessa data e cada lote novo leva os custos proporcionais ao peso.`))return;
  const ap=novoId('ap');if(cabF>0)gravarFalta(l,d,cabF,pF,shF,GT.fobs,GT.fmodo);
  G_.forEach(g=>{const n={uid:novoId('lote'),tipo:'lote',nome:g.nome.trim(),apDe:l.uid,apId:ap,curr:[{desde:d,c:g.c}],rac:g.r?[{desde:d,r:g.r}]:[],
      ent:{dia:d,cab:g.cab,peso:g.peso,unid:'apart',preco:0,rcC:50,outros:0,origem:'Apartação de '+l.nome,gta:''},
      sistema:l.sistema,sexo:l.sexo,cat:l.cat,raca:l.raca,idade:l.idade,gmd:l.gmd,diasPrev:null,alvo:l.alvo,rcPrev:l.rcPrev,simPreco:l.simPreco,obs:(g.obs||'').trim()};
    gPut(n);gPut({uid:novoId('sai'),tipo:'saida',mot:'apart',apId:ap,lote:l.uid,destino:n.uid,dia:d,cab:g.cab,peso:g.peso,obs:'Apartação → '+n.nome});});
  toast(`${l.nome} apartado em ${G_.length} lotes`);gPilha.pop();GT={t:'rel',id:l.uid};gRender();window.scrollTo({top:0});}
/* desfazer: só se os lotes novos ainda não têm lançamentos próprios */
function desfazerApart(id){const l=G.it[id],ps=partesApart(l),fs=ps.map(s=>G.it[s.destino]).filter(x=>x&&!x.del);
  const uso=fs.filter(f=>saidasDe(f).length||pesagensDe(f).length||custosDe(f).length||entradasDe(f).length||partesApart(f).length);
  if(uso.length)return toast(`Não dá para desfazer: ${uso.map(f=>f.nome).join(', ')} já tem lançamentos (venda, pesagem, custo…)`);
  if(!confirm(`Desfazer a apartação de ${l.nome}? Os lotes ${fs.map(f=>f.nome).join(', ')} serão apagados e o ${l.nome} volta a ficar ativo.`))return;
  fs.forEach(f=>gDel(f.uid));ps.forEach(s=>gDel(s.uid));toast('Apartação desfeita');gRender();}
/* quadro no lote: de onde veio / para onde foi */
function apInfo(l){const ps=partesApart(l);let h='';
  if(ps.length){const kgT=ps.reduce((a,s)=>a+s.cab*s.peso,0);h+=`<div class="gApInfo"><b>✂ Apartado em ${dB(ps[0].dia)}</b> em ${ps.length} lotes:${ps.map(s=>{const f=G.it[s.destino];return f&&!f.del?`<button class="mini" data-g="lote" data-id="${f.uid}">${esc(f.nome)} · ${nf(s.cab)} cab · ${nf(s.peso)} kg · ${pc(s.cab*s.peso/kgT*100,1)} do custo</button>`:'';}).join('')}
    <button class="mini danger" data-g="apDesfaz" data-id="${l.uid}">↩ Desfazer apartação</button></div>`;}
  if(l.apDe){const o=G.it[l.apDe];if(o&&!o.del)h+=`<div class="gApInfo"><b>Veio da apartação</b> de <button class="mini" data-g="lote" data-id="${o.uid}">${esc(o.nome)}</button> em ${dB(l.ent.dia)} · trouxe ${rs(valorCompra(l))} de custo (proporcional ao peso)</div>`;}
  return h;}
/* ---------- ↔ transferir animais para outro lote (outro curral), levando o custo proporcional ao peso ---------- */
/* custo do lote até o dia (antes de transferir), por categoria, já tirando o que outras transferências levaram */
function custoAteDia(l,d,excl){const ant=somaDias(d,-1),R=ant>=l.ent.dia?resumoLote(l,ant):{custoR:0,custoOp:0};
  const o={compra:valorCompra(l)-entradasDe(l).filter(x=>x.dia>d).reduce((a,x)=>a+valEnt(x,precoSim(l)),0),alim:R.custoR||0,op:R.custoOp||0,outros:custosDe(l).filter(c=>c.dia<=d).reduce((a,c)=>a+(+c.rs||0),0)};
  saidasDe(l).filter(s=>s.mot!=='apart'&&s.uid!==excl&&s.dia<=d&&s.cst).forEach(s=>['compra','alim','op','outros'].forEach(k=>o[k]-=+s.cst[k]||0));
  o.total=o.compra+o.alim+o.op+o.outros;return o;}
/* grupos de compra do lote (compra inicial + cada entrada até o dia), com o que ainda resta de cabeças e de valor depois das saídas anteriores.
   saída marcada com o grupo (s.grp) tira daquele grupo; sem grupo, tira de todos na proporção das cabeças (cada um pelo seu preço) */
function gruposCompra(l,d,excl){const e=l.ent||{},E=entradasDe(l),PS=precoSim(l),eTot=E.reduce((a,x)=>a+valEnt(x,PS),0);
  const G0=[{id:'ent',dia:e.dia,cab:+e.cab||0,rs:valorCompra(l)-eTot,nome:l.apDe?'Apartação':e.unid==='transf'?'Entrada (transferência)':'Compra inicial'}]
    .concat(E.filter(x=>x.dia<=d).map(x=>{const tr=x.transf&&G.it[x.transf],de=tr&&G.it[tr.lote];return {id:x.uid,dia:x.dia,cab:+x.cab||0,rs:valEnt(x,PS),nome:x.falta?'Animais achados':de?'De '+de.nome:(x.obs||'Compra')};}));
  saidasDe(l).filter(s=>s.mot!=='apart'&&s.uid!==excl&&s.dia<d&&s.cst).slice().sort(porDia).forEach(s=>{const c=+s.cab||0,g=s.grp&&G0.find(x=>x.id===s.grp);
    if(g&&g.cab>0){const q=Math.min(c,g.cab);g.rs-=Math.min(g.rs,+s.cst.compra||0);g.cab-=q;return;}
    const tot=G0.reduce((a,x)=>a+Math.max(0,x.cab),0);if(tot<=0)return;const f=Math.min(1,c/tot);G0.forEach(x=>{if(x.cab>0){x.rs-=x.rs*f;x.cab-=x.cab*f;}});});
  return G0;}
/* compra dos animais que saem: pelo preço do grupo escolhido (cabeças × valor que resta do grupo ÷ cabeças que restam) */
function compraDoGrupo(l,d,cab,grp,excl){if(!grp||grp==='media')return null;const g=gruposCompra(l,d,excl).find(x=>x.id===grp);if(!g||!(g.cab>0.5)||cab>g.cab+0.5)return null;return Math.round(cab*g.rs/g.cab*100)/100;}
/* opções do campo "Animais de qual compra" (só aparece quando o lote tem mais de uma compra/entrada) */
function opGrupos(l,d){const G1=gruposCompra(l,d||hojeKey()).filter(g=>g.cab>0.5);if(G1.length<2)return null;
  return [['media','Média do lote (todas as compras)']].concat(G1.map(g=>[g.id,`${g.nome}${g.dia?' '+dCurto(g.dia):''} · ${nf(Math.round(g.cab))} cab · ${rs(g.rs/g.cab)}/cab`]));}
/* parte do custo que sai com os animais: compra pelas cabeças (todos entraram com o mesmo peso de compra), o resto pelo peso; levando todos, leva o que sobrou */
function saiCalc(l,d,cab,peso,excl,grp){const sd=saidasDe(l).filter(x=>x.uid!==excl),tem=cabPres(l,d,sd),pm=pesoEm(l,d),p=peso>0?peso:pm,base=tem*pm,tudo=cab>0&&cab>=tem,sh=tudo?1:(base>0?Math.min(1,cab*p/base):0),shC=tudo?1:(tem>0?Math.min(1,cab/tem):0),K=custoAteDia(l,d,excl);
  const cst={};['compra','alim','op','outros'].forEach(k=>cst[k]=Math.round(K[k]*(k==='compra'?shC:sh)*100)/100);let porGrupo=false;if(grp){const cg=compraDoGrupo(l,d,cab,grp,excl);if(cg!=null){cst.compra=cg;porGrupo=true;}}const total=Object.values(cst).reduce((a,v)=>a+v,0);
  return {tem,pm,p,sh,shC,K,cst,total,porGrupo,porCab:cab>0?total/cab:NaN};}
const transfCalc=(l,d,cab,peso,grp,excl)=>saiCalc(l,d,cab,peso,excl||null,grp);
/* peso de entrada dos animais que vão sair: da compra escolhida, ou a média do lote */
function pesoEntTr(l,grp){if(grp&&grp!=='media'){if(grp==='ent'){const p=+(l.ent.pesoE||l.ent.peso);if(p>0)return p;}else{const x=entradasDe(l).find(e=>e.uid===grp),p=x&&+(x.pesoE||x.peso);if(p>0)return p;}}return pesoEntMed(l);}
function tTransfForm(t){const l=G.it[t.id],hj=hojeKey(),O=t.old&&G.it[t.old]&&!G.it[t.old].del?G.it[t.old]:null,dest=lotesAtivos().filter(o=>o.uid!==l.uid||(O&&o.uid===O.destino)).filter(o=>o.uid!==l.uid).sort(porCurral);
  if(O&&!t.dest)t.dest=O.destino;if(O&&G.it[O.destino]&&!dest.includes(G.it[O.destino]))dest.unshift(G.it[O.destino]);
  const ov=(k,d)=>O&&O[k]!=null&&O[k]!==''?O[k]:d;
  return `${voltar()}<section class="panel"><h2>↔ ${O?'Alterar transferência':'Transferir animais'} · ${esc(l.nome)}</h2>${O?'<p class="aviso">Alterando: ao confirmar, a transferência antiga é trocada por esta (os animais e o custo são refeitos nos dois lotes).</p>':''}
    ${true?`<div class="gForm"${t.nova&&!O?' hidden':''}>${campo({k:'tTipo',l:'Tipo de transferência',t:'sel',op:[['','— Selecione o tipo —']].concat(TR_TIPOS),v:O?(+O.vi>0?'vi':O.pesoAt?'atual':O.pesoER?'real':'custo'):(t.tp||'')})}</div>
    <div id="gTrCorpo"${O?'':' hidden'}>
    <p class="note" id="gTrNotaC"><b>Transferência</b>: os animais levam <b>tudo</b> o que tiveram neste lote: peso de entrada original, peso atual, a <b>compra real</b>, o <b>consumo</b> (kg de MN e MS, dia a dia), os <b>custos</b> de alimentação, operacional e outros e as cabeças-dia. Não tem venda: no lote destino tudo entra na média, como se sempre estivessem juntos, e o resultado sai só na venda.</p>
    <p class="note" id="gTrNotaV" hidden>Passa animais deste lote para outro lote como uma <b>compra e venda</b>: aqui fica registrada a compra real desses animais, os custos que tiveram até o dia anterior e o valor da venda interna (o resultado deles entra no lucro deste lote). O outro lote recebe os animais como <b>compra</b> por esse valor.</p>
    <div class="gForm">${campo({k:'tDest',l:'Lote destino',t:'sel',op:[['','— Selecione —'],['__novo','＋ Criar lote novo']].concat(dest.map(o=>[o.uid,`${curralEm(o,hj)} · ${o.nome} · ${nf(cabAtual(o))} cab`])),v:t.dest||'',busca:1,meia:1})}
      <div class="gCampo meia" id="gTrCur"${t.dest==='__novo'?'':' hidden'}><label>Curral / pasto onde vai entrar</label>${selCurNovo('id="gf_tN_',{})}</div></div>
      <div id="gTrNovo"${t.dest==='__novo'?'':' hidden'}>${campoLoteNovo('id="gf_tN_',{},l,true)}</div>
      <div class="gForm">${[{k:'tDia',l:'Data',t:'dia',v:ov('dia',t.tDia||hj),meia:1},{k:'tCab',l:'Quantidade',t:'num',v:ov('cab',t.tCab||'')},...(()=>{const og=opGrupos(l,ov('dia',hj));return og?[{k:'tGrp',l:'Animais de qual compra',t:'sel',op:og,v:ov('grp','')||'media'}]:[];})(),{k:'tPesoER',l:'Peso de entrada médio',suf:'kg/cab',t:'num',v:O&&O.pesoER&&!O.pesoAt?O.pesoE:'',meia:1},{k:'tPesoERT',l:'Peso de entrada total',suf:'kg',t:'num',v:O&&O.pesoER&&!O.pesoAt&&O.cab?Math.round(O.pesoE*O.cab*100)/100:'',meia:1},{k:'tPeso',l:'Peso médio vivo',suf:'kg',t:'num',v:O&&O.pesado?O.peso:'',meia:1},{k:'tPesoT',l:'Peso total vivo',suf:'kg',t:'num',meia:1},{k:'tObs',l:'Observação',v:ov('obs',''),ph:'ex.: brinco 1234, refugo'}].map(campo).join('')}</div>
    <p class="note" id="gTrNotaPeso">Peso em branco: usa o peso projetado do lote.</p>
    <div id="gTrVenda" hidden><h3 class="gSubT">💲 Venda para o outro lote</h3><div class="gForm">${[{k:'tCarcM',l:'Peso médio de carcaça',suf:'kg',t:'num',meia:1},{k:'tCarcT',l:'Peso total de carcaça',suf:'kg',t:'num',v:ov('carcT',''),meia:1},{k:'tArr',l:'Total de arrobas (carcaça)',suf:'@',t:'num',meia:1},{k:'tRc',l:'Rendimento de carcaça',suf:'%',t:'num',v:O&&+O.rcV>0&&+O.rcV!==50?O.rcV:(O&&+O.rcV===50?50:''),ph:'digite o rendimento',meia:1},
      {k:'tUnid',l:'Preço em',t:'sel',op:UNID_V,v:ov('vUnid','arroba')},{k:'tPr',l:'Preço da venda',t:'rs',v:ov('vPr',''),meia:1},{k:'tVi',l:'Valor total da venda',t:'rs',v:ov('vi',''),meia:1}].map(campo).join('')}</div></div><div id="gTrRes" class="gApRes"></div><button class="primary" data-g="salvaTransf" data-id="${l.uid}">↔ Confirmar transferência</button></div><button class="danger" data-g="trCanc">✕ Cancelar transferência</button>`:'<p class="aviso warn">Não há outro lote ativo para receber os animais.</p>'}</section>`;}
function trPrevia(){const box=$('gTrRes'),l=G.it[GT.id];if(!box||!l)return;const d=fv('tDia')||hojeKey(),cab=fn('tCab'),peso=fn('tPeso'),nv=fv('tDest')==='__novo',B=nv?{nome:(fv('tN_nome')||'lote novo')}:G.it[fv('tDest')];if($('gTrNovo'))$('gTrNovo').hidden=!nv;if($('gTrCur'))$('gTrCur').hidden=!nv;
  const tp=fv('tTipo')||'',ret=tp==='ret',tc=tp==='custo'||tp==='real'||tp==='atual'||ret,real=tp==='real'||tp==='atual'||ret,atu=tp==='atual';
  /* 🚑 Retirada: não tem lote destino (os animais saem do sistema) */
  {const dw=$('gf_tDest')&&$('gf_tDest').closest('.gCampo');if(dw)dw.hidden=ret;if(ret){if($('gTrNovo'))$('gTrNovo').hidden=true;if($('gTrCur'))$('gTrCur').hidden=true;}const bt=document.querySelector('[data-g="salvaTransf"]');if(bt)bt.textContent=ret?'🚑 Confirmar retirada':'↔ Confirmar transferência';const bc=document.querySelector('[data-g="trCanc"]');if(bc)bc.textContent=ret?'✕ Cancelar retirada':'✕ Cancelar transferência';}
  /* peso de ENTRADA: puxa sozinho o peso de entrada dos animais (da compra escolhida ou a média do lote); se a pessoa digitar, vale o digitado */
  if(tp==='real'||ret){const eM=$('gf_tPesoER'),eT=$('gf_tPesoERT');if(eM&&(eM.value===''||eM.dataset.auto)){const pe=pesoEntTr(l,fv('tGrp'));if(pe>0){vSet(eM,Math.round(pe*100)/100);eM.dataset.auto='1';if(eT){if(cab>0)vSet(eT,Math.round(pe*cab*100)/100);else eT.value='';eT.dataset.auto='1';}}}}['tPesoER','tPesoERT'].forEach(k=>{const c=$('gf_'+k);const w=c&&c.closest('.gCampo');if(w)w.hidden=!(tp==='real'||ret);});{
    /* peso de ENTRADA: não precisa do peso de hoje (o atual sai da entrada + ganho do lote) */
    /* só o que precisa: ENTRADA = peso de entrada · MÉDIO = só a quantidade · ATUAL = peso médio de hoje */
    const esc_={tPeso:tp==='real'||tp==='custo'||ret,tPesoT:tp==='real'||tp==='custo'||ret};
    ['tPeso','tPesoT'].forEach(k=>{const e=$('gf_'+k),wr=e&&e.closest('.gCampo');if(wr){wr.hidden=!!esc_[k];if(esc_[k]&&e.value)e.value='';}});
    const lb=$('gf_tPeso')&&$('gf_tPeso').closest('.gCampo')&&$('gf_tPeso').closest('.gCampo').querySelector('label');if(lb&&tp==='atual')lb.innerHTML='Peso médio de hoje <span class="gSuf">(kg/cab)</span>';
    const np=$('gTrNotaPeso');if(np){np.hidden=tp==='real'||tp==='custo'||tp==='atual'||ret;}
    const nc=$('gTrNotaC');if(nc&&tc)nc.innerHTML=ret?'<b>Retirada</b>: os animais saem do confinamento e do sistema (não vão para outro lote). Levam o <b>peso de entrada</b>, a compra, o consumo e os custos até a data; a média de entrada de quem fica é refeita.':tp==='real'?'Levam o <b>peso de entrada</b> informado, a compra, o consumo e os custos até a data. A média de quem fica é refeita.':tp==='custo'?'Levam a <b>média do lote</b>: peso de entrada, peso projetado, compra, consumo e custos até a data.':'Pesados hoje: o peso de entrada deles = peso de hoje − ganho do lote. Levam compra, consumo e custos até a data. A média de quem fica é refeita.';}if($('gTrCorpo'))$('gTrCorpo').hidden=!tp;if(!tp){box.innerHTML='';return;}[['gTrVenda',tc],['gTrNotaV',tc],['gTrNotaC',!tc]].forEach(([i,h])=>{const e=$(i);if(e)e.hidden=h;});
  if(!(cab>0)){box.innerHTML='';return;}
  if(tc){const T=transfCalc(l,d,cab,peso,fv('tGrp'),GT.old),tr=T.cst.alim+T.cst.op+T.cst.outros,pM=pesoEntMed(l),pR=atu?(peso>0?peso-((ok(T.pm)?T.pm:T.p)-pM):NaN):fn('tPesoER'),pe=real&&pR>0?pR:pM;
    if(atu&&!(peso>0)){box.innerHTML='<p class="note">Coloque o <b>peso médio vivo de hoje</b> desses animais (pesados agora). O peso de entrada deles sai dele menos o ganho médio do lote.</p>';return;}
    if(real&&!(pR>0)){box.innerHTML='<p class="note">Coloque o <b>peso de entrada</b> desses animais.</p>';return;}
    if(real){const pT=peso>0?peso:T.p-pM+pe,k=cabEntTot(l),fica=k-cab>0?(k*pesoEntMedTodos(l)-cab*pe)/(k-cab):NaN;
      box.innerHTML=`<div class="stat gStat3">${st('Quantidade',`${nf(cab)} de ${nf(T.tem)}`,cab>T.tem?'bad':'')}${st('Peso de entrada',nf(pe,1)+` kg<small>${atu?`${nf(peso,1)} hoje − ${nf((ok(T.pm)?T.pm:T.p)-pM,1)} ganho do lote`:`média do lote ${nf(pM,1)} kg`}</small>`)}${st('Peso atual',nf(pT,1)+' kg')}</div>
      <div class="gLinhas">${lin('· alimentação',rs(T.cst.alim))}${lin('· operacional',rs(T.cst.op))}${lin('· outros custos',rs(T.cst.outros))}${lin('Custo dos tratos que vai junto',rs(tr))}${lin('Compra que vai junto (pelo peso de entrada deles)',rs(T.cst.compra*pe/(pesoEntMedTodos(l)||pe)))}</div>
      <p class="note">No <b>${esc(l.nome)}</b> a média de entrada dos que ficam passa de ${nf(pM,1)} kg para <b>${nf(fica,1)} kg</b>.${B&&!ret?` No <b>${esc(B.nome)}</b> eles entram com ${nf(pe,1)} kg de entrada.`:''}</p>`;return;}
    box.innerHTML=`<div class="stat gStat3">${st('Quantidade',`${nf(cab)} de ${nf(T.tem)}`,cab>T.tem?'bad':'')}${st('Peso de entrada',nf(pe,1)+' kg')}${st('Peso atual',nf(T.p,1)+` kg<small>lote ${nf(T.pm)} kg</small>`)}</div>
    <div class="gLinhas">${lin('· alimentação',rs(T.cst.alim))}${lin('· operacional',rs(T.cst.op))}${lin('· outros custos',rs(T.cst.outros))}${lin('Custo dos tratos que vai junto',rs(tr))}${lin('Por cabeça',rs(tr/cab))}</div>
    ${B?`<p class="note">Entram no <b>${esc(B.nome)}</b> em ${dB(d)} sem venda: peso de entrada ${nf(pe,1)} kg e custo ${rs(tr)} somam na média do lote, junto com a compra real (${rs(T.cst.compra)}) e o consumo deles dia a dia.</p>`:''}`;return;}
  const T=transfCalc(l,d,cab,peso,fv('tGrp'),GT.old),cus=T.total,vi=fn('tVi')||viCalc(cab,T.p,fn('tPr'),fn('tRc'),fv('tUnid')),r=vi-cus;
  box.innerHTML=`<div class="stat gStat3">${st('Quantidade',`${nf(cab)} de ${nf(T.tem)}`,cab>T.tem?'bad':'')}${st('Peso',nf(T.p,1)+` kg<small>lote ${nf(T.pm)} kg</small>`)}${st('% do peso do lote',pc(T.sh*100,2))}</div>
    <div class="gLinhas">${lin(T.porGrupo?'· compra (pelo preço do grupo escolhido)':'· compra (proporcional às cabeças)',rs(T.cst.compra))}${lin('· alimentação',rs(T.cst.alim))}${lin('· operacional',rs(T.cst.op))}${lin('· outros custos',rs(T.cst.outros))}
    ${lin('Custo desses animais',rs(cus))}${lin('Venda',vi>0?rs(vi):'—')}${lin(r>=0?'Lucro desses animais':'Prejuízo desses animais',vi>0?rs(r):'—',vi>0?(r>=0?'ok':'bad'):'')}</div>
    ${B?`<p class="note">Entra no <b>${esc(B.nome)}</b> em ${dB(d)} como <b>compra</b> de ${vi>0?rs(vi):'(coloque o valor da venda interna)'}; o peso médio do lote é refeito.</p>`:''}`;}
/* alterar transferência: tira a antiga (as duas pontas), lança a nova; se a nova não passar, a antiga volta como estava */
function salvaTransfEd(id){const O=G.it[GT.old];if(!O||O.del)return salvaTransf(id);const E=O.entl&&G.it[O.entl]?JSON.parse(JSON.stringify(G.it[O.entl])):null,O2=JSON.parse(JSON.stringify(O));
  gDel(O.uid);if(E)gDel(E.uid);const n0=gTodos('saida').length,t0=GT;salvaTransf(id);
  if(gTodos('saida').length===n0){delete O2.del;gPut(O2);if(E){delete E.del;gPut(E);}GT=t0;return;}
  [O2.lote,O2.destino].forEach(u=>{const L=G.it[u];if(L&&!L.del)recalcSaidas(L);});}
function salvaTransf(id){if(fv('tTipo')==='ret')return salvaRetirada(id);const l=G.it[id],d=fv('tDia'),cab=fn('tCab'),peso=fn('tPeso'),nv=fv('tDest')==='__novo',N={nome:fv('tN_nome'),c:fv('tN_c'),r:fv('tN_r'),obs:fv('tN_obs')},B=nv?{nome:N.nome,ent:{dia:d}}:G.it[fv('tDest')];
  if(nv){if(!N.nome)return toast('Coloque o nome do lote novo');if(!nomeLivre(N.nome))return toast(`Já existe um lote chamado ${N.nome}`);if(!N.c)return toast('Escolha o curral do lote novo');}
  if(!B)return toast('Escolha o lote que vai receber');if(!d||!(cab>0))return toast('Coloque a data e a quantidade');
  if(d<l.ent.dia)return toast('A data é antes da entrada deste lote');if(d<B.ent.dia)return toast(`O ${B.nome} só começa em ${dB(B.ent.dia)}`);if(d>hojeKey())return toast('A data não pode ser depois de hoje');
  const grp=fv('tGrp')&&fv('tGrp')!=='media'?fv('tGrp'):null,T=transfCalc(l,d,cab,peso,grp);if(cab>T.tem)return toast(`Nessa data o lote tem ${nf(T.tem)} animais`);
  if(!fv('tTipo'))return toast('Escolha o tipo de transferência');
  if(fv('tTipo')==='custo'||fv('tTipo')==='real'||fv('tTipo')==='atual'){const atu=fv('tTipo')==='atual',real=fv('tTipo')==='real'||atu;if(atu&&!(peso>0))return toast('Coloque o peso de hoje desses animais');
    const pR=atu?peso-((ok(T.pm)?T.pm:T.p)-pesoEntMed(l)):fn('tPesoER');if(real&&!(pR>0))return toast('Coloque o peso de entrada desses animais');
    const cst={};Object.keys(T.cst).forEach(k=>cst[k]=Math.round(T.cst[k]*100)/100);const pM=pesoEntMed(l);if(real)cst.compra=Math.round(T.cst.compra*pR/(pesoEntMedTodos(l)||pR)*100)/100;
    const tot=Object.values(cst).reduce((a,v)=>a+v,0),tr=Math.round((cst.alim+cst.op+cst.outros)*100)/100,pe=Math.round((real?pR:pM)*100)/100,pA=Math.round((real&&!(peso>0)?T.p-pM+pe:T.p)*100)/100,diaE=l.ent.diaE||l.ent.dia,ER=real?(atu?{pesoER:true,pesoAt:true}:{pesoER:true}):{};
    if(!confirm(`Transferir ${nf(cab)} animais de ${l.nome} para ${B.nome} em ${dB(d)}?\n\nLevam: peso de entrada ${nf(pe,1)} kg · peso atual ${nf(pA,1)} kg · custo dos tratos ${rs(tr)}.\nSem venda: levam também a compra real, o consumo e as cabeças-dia; no lote destino tudo entra na média e o resultado sai na venda.`))return;
    const sU=novoId('sai'),eU=novoId('entl'),obs=fv('tObs');
    if(nv){const P=precoSim(l),n={uid:novoId('lote'),tipo:'lote',nome:N.nome.trim(),curr:[{desde:d,c:N.c}],rac:N.r?[{desde:d,r:N.r}]:[],
        ent:{dia:d,cab,peso:pA,pesoE:pe,diaE,unid:P.unid,preco:Math.round(P.preco*100)/100,rcC:P.rc,outros:0,trz:tr,deLote:l.uid,tc:true,origem:'Transferência de '+l.nome,gta:''},
        sistema:l.sistema,sexo:l.sexo,cat:l.cat,raca:l.raca,idade:l.idade,gmd:l.gmd,diasPrev:null,alvo:l.alvo,rcPrev:l.rcPrev,simPreco:l.simPreco,obs:(N.obs||'').trim()};gPut(n);
      gPut({uid:sU,tipo:'saida',mot:'transf',tc:true,lote:l.uid,destino:n.uid,novoLote:true,dia:d,cab,peso:pA,pesoE:pe,pesado:peso>0,cst,custo:tot,obs,grp,...ER});recalcCurral(N.c,d);toast(`Lote ${N.nome} criado com ${nf(cab)} cab`);return gVoltar();}
    gPut({uid:sU,tipo:'saida',mot:'transf',tc:true,lote:l.uid,destino:B.uid,dia:d,cab,peso:pA,pesoE:pe,pesado:peso>0,cst,custo:tot,entl:eU,obs,grp,...ER});
    gPut({uid:eU,tipo:'entlote',lote:B.uid,dia:d,cab,peso:pA,pesoE:pe,diaE,rs:tr,tc:true,de:l.uid,transf:sU,obs:`Transferido de ${l.nome} (peso de entrada ${atu?'pelo peso de hoje ':real?'real ':''}${nf(pe,1)} kg)${obs?' · '+obs:''}`});
    recalcCurral(curralEm(B,d),d);toast(`${nf(cab)} cab transferidos para ${B.nome}`);return gVoltar();}
  if((fv('tUnid')||'arroba')==='arroba'&&!(fn('tRc')>0&&fn('tRc')<100)&&!(fn('tCarcT')>0)&&!(fn('tCarcM')>0))return toast('Preço em R$/@ morto: coloque o rendimento de carcaça (ou o peso de carcaça)');
  const cr=null,pr=fn('tPr')>0?fn('tPr'):null,rcV=fn('tRc')>0&&fn('tRc')<100?fn('tRc'):50,vUnid=fv('tUnid')||'arroba',vi=Math.round((fn('tVi')||viCalc(cab,T.p,pr,rcV,vUnid))*100)/100;if(!(vi>0))return toast('Coloque o preço da venda (ou o valor total)');
  const cus=T.total;
  if(!confirm(`Venda de ${nf(cab)} animais (${nf(T.p,1)} kg) de ${l.nome} para ${B.nome} em ${dB(d)}?\n\nCusto deles ${rs(cus)} · venda ${rs(vi)} · ${vi-cus>=0?'lucro':'prejuízo'} ${rs(vi-cus)}\n\n${B.nome} recebe como compra de ${rs(vi)}.`))return;
  const sU=novoId('sai'),eU=novoId('entl'),obs=fv('tObs'),cst={};Object.keys(T.cst).forEach(k=>cst[k]=Math.round(T.cst[k]*100)/100);const tot=Object.values(cst).reduce((a,v)=>a+v,0);
  if(nv){const nu=criarLoteTransf(l,d,cab,Math.round(T.p*100)/100,vi,N,true);gPut({uid:sU,tipo:'saida',mot:'transf',lote:l.uid,destino:nu,novoLote:true,dia:d,cab,peso:Math.round(T.p*100)/100,pesado:peso>0,cst,custo:tot,vPr:pr,vUnid,rcV,carcT:fn('tCarcT')||null,vi,obs,grp});recalcCurral(N.c,d);toast(`Lote ${N.nome} criado com ${nf(cab)} cab`);return gVoltar();}
  gPut({uid:sU,tipo:'saida',mot:'transf',lote:l.uid,destino:B.uid,dia:d,cab,peso:Math.round(T.p*100)/100,pesado:peso>0,cst,custo:tot,vPr:pr,vUnid,rcV,carcT:fn('tCarcT')||null,vi,entl:eU,obs,grp});
  gPut({uid:eU,tipo:'entlote',lote:B.uid,dia:d,cab,peso:Math.round(T.p*100)/100,rs:vi,vi:true,de:l.uid,transf:sU,obs:`Comprado de ${l.nome} (venda interna)${obs?' · '+obs:''}`});
  recalcCurral(curralEm(B,d),d);toast(`${nf(cab)} cab transferidos para ${B.nome}`);return gVoltar();}
/* 🚑 retirada de animal do confinamento: sai do lote pelo PESO DE ENTRADA e leva compra, consumo e custos até a data; não vai para nenhum lote (sai do sistema) */
function salvaRetirada(id){const l=G.it[id],d=fv('tDia'),cab=fn('tCab');if(!d||!(cab>0))return toast('Coloque a data e a quantidade');
  if(d<l.ent.dia)return toast('A data é antes da entrada deste lote');if(d>hojeKey())return toast('A data não pode ser depois de hoje');
  const grp=fv('tGrp')&&fv('tGrp')!=='media'?fv('tGrp'):null,T=transfCalc(l,d,cab,NaN,grp);if(cab>T.tem)return toast(`Nessa data o lote tem ${nf(T.tem)} animais`);
  const pR=fn('tPesoER');if(!(pR>0))return toast('Coloque o peso de entrada desses animais');
  const cst={};Object.keys(T.cst).forEach(k=>cst[k]=Math.round(T.cst[k]*100)/100);cst.compra=Math.round(T.cst.compra*pR/(pesoEntMedTodos(l)||pR)*100)/100;
  const tot=Object.values(cst).reduce((a,v)=>a+v,0),tr=Math.round((cst.alim+cst.op+cst.outros)*100)/100,pM=pesoEntMed(l),pe=Math.round(pR*100)/100,pA=Math.round((T.p-pM+pe)*100)/100;
  if(!confirm(`Retirar ${nf(cab)} animais de ${l.nome} em ${dB(d)}?\n\nSaem do confinamento e do sistema (não vão para outro lote).\nLevam: peso de entrada ${nf(pe,1)} kg · compra ${rs(cst.compra)} · custo dos tratos ${rs(tr)}.`))return;
  const sU=GT.old&&G.it[GT.old]&&G.it[GT.old].retirada?GT.old:novoId('sai');
  gPut({uid:sU,tipo:'saida',mot:'transf',retirada:true,tc:true,lote:l.uid,destino:null,dia:d,cab,peso:pA,pesoE:pe,pesado:false,cst,custo:tot,obs:fv('tObs'),grp,pesoER:true});
  const c0=curralEm(l,d);if(c0)recalcCurral(c0,d);toast(`${nf(cab)} cab retirados de ${l.nome}`);return gVoltar();}
/* mudar de curral juntando com o lote do destino: transferência com peso de ENTRADA de todos os animais (levam compra, consumo e custos), sem passar pela tela de transferência */
function transfJunta(l,B,d,obs){if(d>somaDias(hojeKey(),1))return toast('A data pode ser no máximo amanhã');   /* amanhã: o dia de hoje fica completo no curral antigo e o lote junto começa amanhã */
  const T=transfCalc(l,d,1,NaN,null),cab=Math.round(T.tem);if(!(cab>0))return toast(`Nessa data o ${l.nome} não tem animais`);
  const T2=transfCalc(l,d,cab,NaN,null),pR=pesoEntMed(l),cst={};Object.keys(T2.cst).forEach(k=>cst[k]=Math.round(T2.cst[k]*100)/100);cst.compra=Math.round(T2.cst.compra*pR/(pesoEntMedTodos(l)||pR)*100)/100;
  const tot=Object.values(cst).reduce((a,v)=>a+v,0),tr=Math.round((cst.alim+cst.op+cst.outros)*100)/100,pe=Math.round(pR*100)/100,pA=Math.round(T2.p*100)/100,diaE=l.ent.diaE||l.ent.dia;
  if(!confirm(`Juntar os ${nf(cab)} animais de ${l.nome} no lote ${B.nome} em ${dB(d)}?\n\nLevam: peso de entrada ${nf(pe,1)} kg · peso atual ${nf(pA,1)} kg · custo dos tratos ${rs(tr)}, a compra e o consumo. Daí para frente é um resultado só.`))return;
  const sU=novoId('sai'),eU=novoId('entl');
  gPut({uid:sU,tipo:'saida',mot:'transf',tc:true,lote:l.uid,destino:B.uid,dia:d,cab,peso:pA,pesoE:pe,pesado:false,cst,custo:tot,entl:eU,obs,grp:null,pesoER:true});
  gPut({uid:eU,tipo:'entlote',lote:B.uid,dia:d,cab,peso:pA,pesoE:pe,diaE,rs:tr,tc:true,de:l.uid,transf:sU,obs:`Transferido de ${l.nome} (mudança de curral · peso de entrada ${nf(pe,1)} kg)${obs?' · '+obs:''}`});
  recalcCurral(curralEm(B,d),d);const c0=curralEm(l,d);if(c0)recalcCurral(c0,d);toast(`${nf(cab)} cab juntados no ${B.nome}`);return gVoltar();}
/* ---------- 🏁 fechar o lote: venda + os que sobraram vão para outros lotes (custo proporcional ao peso) ---------- */
/* lote novo criado na transferência / fechamento: entra com os animais e o custo que trouxeram; o resto do cadastro copia do lote de origem (dá para completar depois em ✎ Editar dados) */
function criarLoteTransf(o,d,cab,peso,custo,nv,vi){const n={uid:novoId('lote'),tipo:'lote',nome:nv.nome.trim(),curr:[{desde:d,c:nv.c}],rac:nv.r?[{desde:d,r:nv.r}]:[],
    ent:{dia:d,cab,peso,unid:'transf',preco:Math.round(custo*100)/100,deLote:o.uid,rcC:50,outros:0,origem:(vi?'Compra (venda interna) de ':'Transferência de ')+o.nome,gta:'',vi:vi?true:undefined},
    sistema:o.sistema,sexo:o.sexo,cat:o.cat,raca:o.raca,idade:o.idade,gmd:o.gmd,diasPrev:null,alvo:o.alvo,rcPrev:o.rcPrev,simPreco:o.simPreco,obs:(nv.obs||'').trim()};gPut(n);return n.uid;}
/* campos do lote novo (nome, curral, ração) */
/* curral do lote novo: começa em branco (escolher), ativos primeiro */
const selCurNovo=(attr,g)=>`<select ${attr}c" data-busca>${[['','Selecione']].concat(opCurrais('',false),opCurrais('',true).filter(([n])=>window.curraisApi&&curraisApi.info(n).inativo)).map(([a,b])=>`<option value="${esc(a)}"${a===(g.c||'')?' selected':''}>${esc(b)}</option>`).join('')}</select>`;
function campoLoteNovo(attr,g,o,semCurral){const hj=hojeKey(),r=racaoEm(o,hj);return `<div class="gForm gCprNovo"><div class="gCampo"><label>Nome do lote novo</label><input type="text" ${attr}nome" value="${esc(g.nome||'')}" autocomplete="off" placeholder="ex.: ${esc(o.nome)} B"></div>
  ${semCurral?'':`<div class="gCampo meia"><label>Curral / pasto onde vai entrar</label>${selCurNovo(attr,g)}</div>`}
  <div class="gCampo meia"><label>Ração</label><select ${attr}r">${opRacoes('').map(([a,b])=>`<option value="${esc(a)}"${a===(g.r!=null?g.r:(r?r.uid:''))?' selected':''}>${esc(b)}</option>`).join('')}</select></div>
  <div class="gCampo"><label>Observação do lote</label><input type="text" ${attr}obs" value="${esc(g.obs||'')}" autocomplete="off" placeholder="ex.: brincos 1023, 1045, 1102"></div>
  <p class="note" style="grid-column:1/-1">Pode ser o mesmo curral de outro lote: o trato do curral é dividido entre os lotes pelo peso vivo de cada um.</p></div>`;}
function nomeLivre(nm){return nm&&!gTodos('lote').some(o=>String(o.nome||'').trim().toLowerCase()===nm.trim().toLowerCase());}
function tFechaForm(t){const l=G.it[t.id],hj=hojeKey(),cfg=gCfg();
  if(!t.f)t.f={dia:hj,cab:'',falta:'',fobs:'',peso:'',pesoT:'',pesoL:'',rc:'',unid:'arroba',preco:'',desc:'',comp:'',obs:'',tr:[{dest:'',cab:'',peso:'',pesoT:''}]};const F=t.f;
  const dest=lotesAtivos().filter(o=>o.uid!==l.uid).sort(porCurral),opD=[['','Selecione'],['__novo','＋ Criar lote novo']].concat(dest.map(o=>[o.uid,`${curralEm(o,hj)} · ${o.nome} · ${nf(cabAtual(o))} cab`]));
  const inp=(k,lab,v,num,suf,ph)=>{const din=/^R\$/.test(suf||'');  /* valor em dinheiro: máscara R$ 1.234,56 */
    return `<div class="gCampo meia"><label>${lab}${suf&&!din?` <span class="gSuf">(${suf})</span>`:suf&&din&&suf!=='R$'?` <span class="gSuf">(${suf.replace(/^R\$\s*/,'')})</span>`:''}</label><input type="text"${din?' inputmode="numeric" class="gRs"':num&&D2SUF.test(suf||'')?' inputmode="numeric" class="gD2"':num?' inputmode="decimal"':''} data-fc="${k}" value="${esc(din?rsIn(gNum(v)):num&&D2SUF.test(suf||'')?f2(v):v)}" placeholder="${esc(din?'R$ 0,00':(ph||''))}" autocomplete="off"></div>`;};
  const trs=F.tr.map((g,i)=>`<div class="gApGr"><div class="gApTop"><b>Vai para outro lote ${i+1}</b><button class="mini danger" data-g="fcRm" data-i="${i}">✕</button></div><div class="gForm">
    <div class="gCampo"><label>Lote que recebe</label><select data-ft="${i}|dest" data-busca>${opD.map(([a,b])=>`<option value="${esc(a)}"${a===g.dest?' selected':''}>${esc(b)}</option>`).join('')}</select></div>
    ${g.dest==='__novo'?campoLoteNovo(`data-ft="${i}|`,g,l):''}
    <div class="gCampo"><label>Quantidade</label><input type="text" inputmode="decimal" data-ft="${i}|cab" value="${esc(g.cab)}" autocomplete="off"></div>
    <div class="gCampo meia"><label>Peso médio <span class="gSuf">(kg)</span></label><input type="text" inputmode="numeric" class="gD2" data-ft="${i}|peso" value="${esc(f2(g.peso))}" autocomplete="off"></div>
    <div class="gCampo meia"><label>Peso total <span class="gSuf">(kg)</span></label><input type="text" inputmode="numeric" class="gD2" data-ft="${i}|pesoT" value="${esc(f2(g.pesoT))}" autocomplete="off"></div>
    <div class="gCampo"><label>Rendimento de carcaça <span class="gSuf">(%)</span></label><input type="text" inputmode="numeric" class="gD2" data-ft="${i}|rc" value="${esc(f2(g.rc))}" placeholder="em branco = igual aos vendidos" autocomplete="off"></div>
    <div class="gCampo meia"><label>Preço da venda <span class="gSuf">(mesma unidade dos vendidos)</span></label><input type="text" inputmode="numeric" class="gRs" data-ft="${i}|pr" value="${esc(rsIn(gNum(g.pr)))}" placeholder="R$ 0,00" autocomplete="off"></div>
    <div class="gCampo meia"><label>Valor total da venda</label><input type="text" inputmode="numeric" class="gRs" data-ft="${i}|vi" value="${esc(rsIn(gNum(g.vi)))}" placeholder="R$ 0,00" autocomplete="off"></div></div></div>`).join('');
  return `${voltar()}<section class="panel"><h2>💲 Venda + sobra · ${esc(l.nome)}</h2>
    <p class="note">Venda de parte dos animais e os que sobraram vão para um ou mais lotes. O lote fecha nessa data. Os que sobraram são uma <b>venda interna</b>: fica registrada a compra real deles, os custos até o dia anterior e o valor de venda; o outro lote recebe como compra por esse valor. O resto da compra e dos custos fica com os vendidos.</p>
    <div class="gForm"><div class="gCampo meia"><label>Data da venda</label><input type="date" data-fc="dia" value="${esc(F.dia)}"></div>
      ${inp('pesoL','Peso total do lote inteiro',F.pesoL,1,'kg · opcional','se pesou todos juntos')}</div>
    <h3 class="gSubT">💲 Vendidos</h3><div class="gForm"><div class="gCampo"><label>Quantidade vendida</label><input type="text" inputmode="decimal" data-fc="cab" value="${esc(F.cab)}" autocomplete="off"></div>
      ${inp('peso','Peso médio vendido',F.peso,1,'kg')}${inp('pesoT','Peso total vendido',F.pesoT,1,'kg')}
      ${inp('carcM','Peso médio abatido',F.carcM||'',1,'kg')}${inp('carcT','Peso total abatido',F.carcT||'',1,'kg')}
      ${inp('arrT','Total de arrobas abatidas',F.arrT||'',1,'@')}
      <div class="gCampo"><label>Rendimento de carcaça <span class="gSuf">(%)</span></label><input type="text" inputmode="numeric" class="gD2" data-fc="rc" value="${esc(f2(F.rc))}" placeholder="digite o rendimento" autocomplete="off"></div>
      <div class="gCampo"><label>Preço de venda em</label><select data-fc="unid">${UNID_V.map(([a,b])=>`<option value="${a}"${a===F.unid?' selected':''}>${esc(b)}</option>`).join('')}</select></div>
      ${inp('preco','Preço de venda',F.preco,1,'R$')}${inp('vTot','Valor total da venda',F.vTot||'',1,'R$')}
      ${inp('desc','Descontos (frete, impostos)',F.desc,1,'R$ total')}${inp('vLiq','Valor total líquido',F.vLiq||'',1,'R$')}
      <div class="gCampo"><label>Comprador</label><select data-fc="comp">${opCompradores().map(([a,b])=>`<option value="${esc(a)}"${a===F.comp?' selected':''}>${esc(b)}</option>`).join('')}</select></div>
      <div class="gForm gCprNovo" id="gFcNovo"${F.comp==='__novo'?'':' hidden'}><div class="gCampo meia"><label>Nome do novo comprador</label><input type="text" id="gf_cprNome" data-fc="cprNome" value="${esc(F.cprNome||'')}" autocomplete="off"></div>
        <div class="gCampo meia"><label>Tipo</label><select id="gf_cprCat" data-fc="cprCat">${TIPOS_CPR.map(x=>`<option${x===F.cprCat?' selected':''}>${esc(x)}</option>`).join('')}</select></div></div>
      <div class="gCampo"><label>Observação</label><textarea data-fc="obs" rows="2" style="min-height:0;height:auto">${esc(F.obs)}</textarea></div></div>
    <h3 class="gSubT">↔ Os que sobraram</h3>${trs}<button data-g="fcAdd">＋ Mais um lote</button>
    ${campoFaltas('',F,1)}
    <div id="gFcRes" class="gApRes"></div>
    <button class="primary" data-g="salvaFecha" data-id="${l.uid}">💲 Confirmar venda + sobra</button>
    <button class="danger" data-g="vendaCanc">✕ Cancelar venda</button></section>`;}
function fcLer(){const F=GT.f;if(!F)return;document.querySelectorAll('[data-fc]').forEach(e=>F[e.dataset.fc]=e.value);let mudou=false;document.querySelectorAll('[data-ft]').forEach(e=>{const [i,k]=e.dataset.ft.split('|');if(F.tr[i]){if(k==='dest'&&(F.tr[i].dest==='__novo')!==(e.value==='__novo'))mudou=true;F.tr[i][k]=e.value;}});
  if(mudou)setTimeout(()=>{gRender();},0);
  const n=$('gFcNovo');if(n)n.hidden=F.comp!=='__novo';}
/* contas do fechamento: pesos de cada grupo, custo que cada lote leva e o que fica com os vendidos */
function fcCalc(l,F){const d=F.dia||hojeKey(),tem=cabPres(l,d),cabV=gNum(F.cab)||0;
  const T=F.tr.map(g=>{const c=gNum(g.cab)||0,pt=gNum(g.pesoT),pm=gNum(g.peso);const p=pm>0?pm:(pt>0&&c>0?pt/c:NaN);const nv=g.dest==='__novo';return {dest:g.dest,nv,nome:g.nome||'',c:g.c,r:g.r,obs:g.obs||'',rcR:g.rc,pr:g.pr,viT:g.vi,l:nv?{nome:(g.nome||'').trim()||'(lote novo)',ent:{dia:'0000'}}:G.it[g.dest],cab:c,peso:p,kg:c>0&&p>0?c*p:0};});
  const kgT=T.reduce((a,g)=>a+g.kg,0),pL=gNum(F.pesoL);let pV=gNum(F.peso);if(!(pV>0)&&gNum(F.pesoT)>0&&cabV>0)pV=gNum(F.pesoT)/cabV;
  let deLote=false;if(!(pV>0)&&pL>0&&cabV>0&&pL>kgT){pV=(pL-kgT)/cabV;deLote=true;}
  const FC=faltaCalc(l,d,tem,F,pV),cabF=FC.cab,pF=FC.p,kgF=FC.kg;
  const kgV=cabV>0&&pV>0?cabV*pV:0,kgTot=kgV+kgT+kgF,K=custoAteDia(l,d),fixo=FC.fixo!=null?FC.fixo:0,resto=1-fixo;
  T.forEach(g=>{g.sh=kgTot?g.kg/kgTot*resto:0;g.shC=tem>0?Math.min(1,g.cab/tem):0;g.cst={};['compra','alim','op','outros'].forEach(k=>g.cst[k]=K[k]*(k==='compra'?g.shC:g.sh));g.custo=Object.values(g.cst).reduce((a,v)=>a+v,0);
    g.cr=NaN;g.rcV=gNum(g.rcR)>0&&gNum(g.rcR)<100?gNum(g.rcR):(gNum(F.rc)>0&&gNum(F.rc)<100?gNum(F.rc):50);g.cus=g.custo;g.vi=gNum(g.viT)>0?gNum(g.viT):viCalc(g.cab,g.peso,gNum(g.pr),g.rcV,F.unid);g.res=g.vi>0?g.vi-g.cus:NaN;});
    const extraD=0;  /* dia da venda/sobra não tem consumo (sai cedo): custo, diárias e dias vão até o dia anterior */
  const cabTot=cabV+cabF+T.reduce((a,g)=>a+g.cab,0),shF=FC.fixo!=null?fixo:(kgTot?kgF/kgTot:0),custoF=K.total*shF,cstF={};['compra','alim','op','outros'].forEach(k=>cstF[k]=K[k]*shF);const custoV=K.total-T.reduce((a,g)=>a+g.custo,0)-custoF+extraD,cstV={};['compra','alim','op','outros'].forEach(k=>cstV[k]=K[k]-T.reduce((a,g)=>a+g.cst[k],0)-cstF[k]);
  const crV=NaN,custoVR=(crV>0?crV:cstV.compra)+cstV.alim+cstV.op+cstV.outros;
  const rc=gNum(F.rc)>0&&gNum(F.rc)<100?gNum(F.rc):50,s={cab:cabV,peso:pV,rc,unid:F.unid,preco:gNum(F.preco)||0,desc:gNum(F.desc)||0,vTot:gNum(F.vTot)||0},rec=valorVenda(s);
  return {d,tem,cabV,cabF,pF,shF,custoF,cstF,pV,deLote,kgV,T,kgTot,K,cabTot,custoV,cstV,crV,custoVR,rc,rec,res:rec-custoVR};}
/* resumo da venda + sobra: um quadro por destino (cabe na tela do celular) */
const fcL=(nome,sub,q,p,pct,cu,dest)=>`<div class="fcItem${dest?' fcVend':''}"><div class="fcNome"><b>${esc(nome)}</b>${sub?`<small>${esc(sub)}</small>`:''}<span>${nf(q)} animais · ${ok(p)&&p>0?nf(p,1)+' kg':'— kg'} · ${pc(pct,1)} do peso</span></div><div class="fcCusto"><b>${rs(cu)}</b><small>${rs(q?cu/q:NaN)}/cab</small></div></div>`;
function fcPrevia(){const box=$('gFcRes'),l=G.it[GT.id];if(!box||!l||!GT.f)return;const X=fcCalc(l,GT.f);
  box.innerHTML=`<div class="stat gStat3">${st('Quantidade',`${nf(X.cabTot)} de ${nf(X.tem)}`,X.cabTot===X.tem?'':'bad')}${st('Peso dos vendidos',X.pV>0?nf(X.pV,1)+` kg<small>${X.deLote?'pelo peso do lote inteiro':'média'}</small>`:'—')}${st('Peso total',nf(X.kgTot)+' kg')}</div>
    ${X.cabTot!==X.tem?`<p class="aviso warn">Em ${dB(X.d)} o lote tem ${nf(X.tem)} animais: vendidos + os que vão para outros lotes + os que faltaram precisam dar ${nf(X.tem)} (${X.cabTot<X.tem?'faltam '+nf(X.tem-X.cabTot):'sobram '+nf(X.cabTot-X.tem)}).</p>`:''}
    <div class="fcLista">${fcL('Vendidos','',X.cabV,X.pV,X.kgTot?X.kgV/X.kgTot*100*(1-(GT.f.fmodo==='entrada'?X.shF:0)):NaN,X.custoV,1)}
    ${X.cabF?fcL('Faltaram',`custo fica separado · peso ${GT.f.fmodo==='entrada'?'de entrada':'de agora'}`,X.cabF,X.pF,X.shF*100,X.custoF):''}
    ${X.T.map(g=>fcL(g.l?g.l.nome:'(escolha o lote)','vai para este lote',g.cab,g.peso,g.sh*100,g.custo)).join('')}</div>
    ${X.T.length?`<h3 class="gSubT">🧾 Venda interna (os que sobraram)</h3><div class="gLinhas">${X.T.map(g=>`${lin(`<b>${esc(g.l?g.l.nome:'(escolha o lote)')}</b> · venda interna`,g.vi>0?rs(g.vi):'—')}${lin('· compra (proporcional às cabeças)',rs(g.cst.compra))}${lin('· custos até o dia anterior',rs(g.cst.alim+g.cst.op+g.cst.outros))}${g.vi>0?lin(g.res>=0?'· lucro':'· prejuízo',rs(g.res),g.res>=0?'ok':'bad'):''}`).join('')}</div>`:''}
    <h3 class="gSubT">💲 Vendidos</h3><div class="gLinhas">${lin('Custo do lote até a data',rs(X.K.total))}${lin('Compra dos vendidos (o que sobrou da compra)',rs(X.cstV.compra))}${lin('Custo dos vendidos',rs(X.custoVR))}${lin('Receita da venda',X.rec>0?rs(X.rec):'—')}${lin(X.res>=0?'Lucro (vendidos)':'Prejuízo (vendidos)',X.rec>0?rs(X.res):'—',X.rec>0?(X.res>=0?'ok':'bad'):'')}
    ${(()=>{const ri=X.T.reduce((a,g)=>a+(g.res||0),0),tot=(X.rec>0?X.res:0)+ri;return X.T.length&&(X.rec>0||ri)?lin(tot>=0?'Lucro deste fechamento (vendidos + venda interna)':'Prejuízo deste fechamento (vendidos + venda interna)',rs(tot),tot>=0?'ok':'bad'):'';})()}</div>`;}
function salvaFecha(id){fcLer();const l=G.it[id],F=GT.f,X=fcCalc(l,F),d=X.d;
  if(!F.dia)return toast('Coloque a data');if(d<l.ent.dia)return toast('A data é antes da entrada do lote');if(d>hojeKey())return toast('A data não pode ser depois de hoje');
  if(saidasDe(l).some(s=>s.dia>d)||entradasDe(l).some(x=>x.dia>d))return toast('O lote tem lançamentos depois dessa data');
  if(X.cabTot!==X.tem)return toast(`Vendidos + transferidos + faltaram precisam dar ${nf(X.tem)} animais`);
  if(X.cabV>0&&!(X.pV>0))return toast('Coloque o peso dos vendidos (médio, total ou o peso do lote inteiro)');
  {const rcOk=gNum(F.rc)>0&&gNum(F.rc)<100;if(F.unid==='arroba'&&!rcOk&&(X.cabV>0||X.T.some(g=>!(gNum(g.rcR)>0)&&!(gNum(g.viT)>0))))return toast('Preço em R$/@ morto: coloque o rendimento de carcaça');}
  for(const g of X.T){if(!(g.cab>0))return toast('Coloque a quantidade de cada lote que recebe (ou tire a linha)');if(!g.l)return toast('Escolha o lote que recebe');
    if(g.nv){if(!g.nome.trim())return toast('Coloque o nome do lote novo');if(!nomeLivre(g.nome))return toast(`Já existe um lote chamado ${g.nome}`);if(!g.c)return toast('Escolha o curral do lote novo');}if(!(g.peso>0))return toast(`Coloque o peso dos que vão para ${g.l.nome}`);if(!(g.vi>0))return toast(`Coloque o preço da @ viva ou o valor da venda interna para ${g.l.nome}`);if(g.l.ent.dia>d)return toast(`O ${g.l.nome} só começa em ${dB(g.l.ent.dia)}`);}
  {const ds=X.T.filter(g=>!g.nv).map(g=>g.dest),ns=X.T.filter(g=>g.nv).map(g=>g.nome.trim().toLowerCase());if(new Set(ds).size<ds.length||new Set(ns).size<ns.length)return toast('O mesmo lote está em duas linhas: junte numa só');}
  if(X.cabV>0&&!F.comp)return toast('Escolha o comprador');   // comprador é obrigatório na venda
  let cp=F.comp;if(cp==='__novo'){const nm=(($('gf_cprNome')||{}).value||'').trim();if(!nm)return toast('Digite o nome do novo comprador');const ja=gTodos('comprador').find(c=>alfa(c.nome,nm)===0);if(ja)cp=ja.uid;else{cp=novoId('cpr');gPut({uid:cp,tipo:'comprador',nome:nm,cat:$('gf_cprCat').value});}}
  if(X.cabV>0&&!(gNum(F.preco)>0)&&!confirm('Salvar a venda sem o preço?'))return;
  if(!confirm(`Fechar ${l.nome} em ${dB(d)}?\n\n${X.cabV?`• Venda: ${nf(X.cabV)} cab · ${nf(X.pV,1)} kg\n`:''}${X.T.map(g=>`• ${nf(g.cab)} cab (${nf(g.peso,1)} kg) → ${g.l.nome} · venda interna ${rs(g.vi)} (${g.res>=0?'lucro':'prejuízo'} ${rs(g.res)})`).join('\n')}${X.cabF?`\n• Faltaram ${nf(X.cabF)} cab (${nf(X.pF,1)} kg) levando ${rs(X.custoF)} (fica separado até serem achados)`:''}`))return;
  /* transferências primeiro (gravam o custo que levam), depois a venda */
  X.T.forEach(g=>{const sU=novoId('sai'),eU=novoId('entl'),cst={};Object.keys(g.cst).forEach(k=>cst[k]=Math.round(g.cst[k]*100)/100);const tot=Object.values(cst).reduce((a,v)=>a+v,0),p=Math.round(g.peso*100)/100;
    const vi=Math.round(g.vi*100)/100,VI={vPr:gNum(g.pr)>0?gNum(g.pr):null,vUnid:F.unid||'arroba',rcV:g.rcV,vi};
    if(g.nv){const nu=criarLoteTransf(l,d,g.cab,p,vi,g,true);gPut(Object.assign({uid:sU,tipo:'saida',mot:'transf',lote:l.uid,destino:nu,novoLote:true,dia:d,cab:g.cab,peso:p,pesado:true,cst,custo:tot,obs:'Fechamento do lote',fech:true},VI));return;}
    gPut(Object.assign({uid:sU,tipo:'saida',mot:'transf',lote:l.uid,destino:g.dest,dia:d,cab:g.cab,peso:p,pesado:true,cst,custo:tot,entl:eU,obs:'Fechamento do lote',fech:true},VI));
    gPut({uid:eU,tipo:'entlote',lote:g.dest,dia:d,cab:g.cab,peso:p,rs:vi,vi:true,de:l.uid,transf:sU,obs:`Comprado de ${l.nome} (venda interna · fechamento)`});});
  if(X.cabF>0){const cst={};Object.keys(X.cstF).forEach(k=>cst[k]=Math.round(X.cstF[k]*100)/100);gPut({uid:novoId('sai'),tipo:'saida',mot:'falta',lote:l.uid,dia:d,cab:X.cabF,peso:Math.round(X.pF*100)/100,pesoE:Math.round((F.fmodo==='entrada'?X.pF:pesoEntMed(l))*100)/100,fmodo:F.fmodo==='entrada'?'entrada':'atual',diaE:l.ent.diaE||l.ent.dia,cst,custo:Object.values(cst).reduce((a,v)=>a+v,0),achados:[],obs:F.fobs||'',fech:true});}
  if(X.cabV>0)gPut({uid:novoId('sai'),tipo:'saida',mot:'venda',lote:l.uid,dia:d,cab:X.cabV,peso:Math.round(X.pV*100)/100,rc:X.rc,pesoVT:X.kgV?Math.round(X.kgV*100)/100:null,carcT:gNum(F.carcT)>0?gNum(F.carcT):(gNum(F.carcM)>0?Math.round(gNum(F.carcM)*X.cabV*100)/100:null),unid:F.unid,preco:gNum(F.preco)||0,vTot:gNum(F.vTot)||null,desc:gNum(F.desc)||0,comp:cp||'',obs:F.obs||'',fech:true,cst:(()=>{const o={};Object.keys(X.cstV).forEach(k=>o[k]=Math.round(X.cstV[k]*100)/100);return o;})()});
  toast(`${l.nome} fechado`);gPilha.pop();GT={t:'rel',id:l.uid};gRender();window.scrollTo({top:0});}
/* entrada proporcional: os animais entram como se fossem do lote desde o começo (mesmo peso de entrada, peso de hoje e custo dos tratos por cabeça) — não muda o resultado por cabeça */
/* proporcional: cada animal novo leva o que UM animal do lote gastou por dia, desde a entrada até o dia anterior (soma do custo do dia ÷ cabeças do dia),
   como se estivesse no lote desde o começo — não mistura o custo que animais transferidos trouxeram de outros lotes */
function entPropCalc(l,d,n){const tem=cabPres(l,d),X=gCtx(),sd=X.sd.get(l.uid),k={alim:0,op:0,outros:0},oc=new Map();
  custosDe(l).filter(c=>c.dia<d).forEach(c=>oc.set(c.dia,(oc.get(c.dia)||0)+(+c.rs||0)));
  for(let x=l.ent.dia,i=0;x<d&&i<4000;x=somaDias(x,1),i++){const y=diaLote(l,x,X);if(y&&y.cab){k.alim+=(ok(y.custoR)?y.custoR:0)/y.cab;k.op+=(+y.custoOp||0)/y.cab;}
    if(oc.has(x)){const c=cabPres(l,x,sd);if(c>0)k.outros+=oc.get(x)/c;}}
  const porCab=k.alim+k.op+k.outros;
  return {tem,pe:pesoEntMed(l),pA:pesoEm(l,d),tr:porCab*n,alim:k.alim*n,op:k.op*n,outros:k.outros*n,porCab};}
function entPropPrevia(){const box=$('gEntProp'),l=G.it[GT.entLote];if(!box||!l)return;const d=fv('dia')||hojeKey(),n=fn('cab');if(!(n>0)){box.innerHTML='';return;}const P=entPropCalc(l,d,n);
  box.innerHTML=`<div class="stat gStat3">${st('Peso de entrada',nf(P.pe,1)+' kg')}${st('Peso hoje',nf(P.pA,1)+' kg')}${st('Custo tratos/cab',rs(P.porCab))}</div>
    <div class="gLinhas">${lin('· alimentação',rs(P.alim))}${lin('· operacional',rs(P.op))}${lin('· outros custos',rs(P.outros))}${lin(`Custo dos tratos que entra com os ${nf(n)}`,rs(P.tr))}</div>
    <p class="note">O lote passa de ${nf(P.tem)} para ${nf(P.tem+n)} cabeças com o mesmo peso de entrada, o mesmo peso de hoje e o mesmo custo por cabeça. A compra deles é calculada pelo preço de simulação do lote, igual aos outros.</p>`;}
function tEntForm(t){const l=G.it[t.id];GT.entLote=l.uid;const E=t.eid&&G.it[t.eid]&&!G.it[t.eid].del?G.it[t.eid]:null,V=(k,d)=>E&&E[k]!=null&&E[k]!==''?E[k]:d;
  const tipo=E?'compra':(GT.enTipo||'');
  const cab=`<h2>${E?'✎ Alterar entrada':t.emb?'Dados da entrada':'＋ Entrada de animais'} · ${esc(l.nome)}${curralEm(l,hojeKey())?' <small>('+esc(curralEm(l,hojeKey()))+')</small>':''}</h2><p class="note">Quantidade no lote agora: ${nf(cabAtual(l))} · peso projetado hoje ${nf(pesoEm(l,hojeKey()))} kg${sexoTxt(l.sexo)?` · <b>${esc(sexoTxt(l.sexo))}</b> (o lote inteiro é do mesmo sexo)`:''}.</p>
    ${E?'':`<div class="gForm">${campo({k:'enTipo',l:'Tipo de entrada',t:'sel',op:[['','— Selecione o tipo —'],['compra','Compra / animais novos (peso e preço próprios)'],['prop','Proporcional (mesmo peso de entrada e custo/cab do lote)']],v:tipo})}</div>`}`;
  if(!tipo)return `${t.emb?'':voltar()}<section class="panel">${cab}</section>`;
  if(tipo==='prop')return `${t.emb?'':voltar()}<section class="panel">${cab}
    <p class="note"><b>Proporcional</b>: os animais entram como se estivessem no lote desde ${dB(l.ent.diaE||l.ent.dia)} — com o peso de entrada do lote, o peso projetado de hoje e o custo dos tratos por cabeça. O custo por cabeça, o consumo e o resultado por cabeça continuam os mesmos.</p>
    <div class="gForm">${[{k:'dia',l:'Data da entrada',t:'dia',v:hojeKey(),meia:1},{k:'cab',l:'Quantidade de animais',t:'num',v:'',meia:1},{k:'obs',l:'Observação (de onde veio, etc.)',v:''}].map(campo).join('')}</div>
    <div id="gEntProp" class="gApRes"></div>
    <button class="primary" data-g="salvaEntProp" data-id="${l.uid}">Salvar entrada proporcional</button></section>`;
  return `${t.emb?'':voltar()}<section class="panel">${cab}
    <div class="gForm">${[{k:'dia',l:'Data da entrada',t:'dia',v:V('dia',hojeKey()),meia:1},{k:'cab',l:'Quantidade de animais',t:'num',v:V('cab',''),meia:1},
      {k:'peso',l:'Peso médio individual',suf:'kg',t:'num',v:V('peso',''),meia:1},{k:'pesoT',l:'Peso total',suf:'kg',t:'num',v:E&&+E.cab>0&&+E.peso>0?Math.round(E.cab*E.peso*100)/100:'',meia:1},
      {k:'prA',l:'Preço da compra (@)',t:'rs',v:V('preco',(!l.ent.unid||l.ent.unid==='arroba')&&+l.ent.preco>0?+l.ent.preco:''),meia:1},{k:'rcE',l:'Rendimento na compra',suf:'%',t:'num',v:V('rcC',+l.ent.rcC||50),meia:1},
      {k:'rs',l:'Valor total da compra',t:'rs',v:V('rs',''),ajuda:'Preço da @ × arrobas (peso total × rendimento ÷ 15). Digitando o valor total, o preço da @ é calculado.'},{k:'sexoE',l:'Sexo',t:'sel',op:opSexos(V('sexo',l.sexo)),v:sexoNorm(V('sexo',l.sexo)),meia:1},{k:'catE',l:'Categoria',t:'sel',op:opCats(catNorm(V('cat',l.cat))),v:catNorm(V('cat',l.cat)),meia:1},
      {k:'racaE',l:'Raça',t:'sel',op:[['','Selecione']].concat(gCfg().racas.concat(V('raca',l.raca)&&!gCfg().racas.includes(V('raca',l.raca))?[V('raca',l.raca)]:[]).sort(alfa).map(r=>[r,r])),v:V('raca',l.raca||''),meia:1},{k:'idadeE',l:'Idade',suf:'meses',t:'num',v:V('idade',l.idade||''),meia:1},
      {k:'obs',l:'Observação (de onde veio, etc.)',v:V('obs','')}].map(campo).join('')}</div>
    <p class="note" id="gEntRes"></p>
    <p class="note">Os animais entram no mesmo lote e no mesmo curral. O peso médio do lote passa a ser a média dos que já estavam com os que chegaram. O custo que o lote já teve continua; daqui pra frente ele é dividido por mais cabeças.</p>
    <button class="primary" data-g="salvaEnt" data-id="${l.uid}"${E?` data-eid="${E.uid}"`:''}>${E?'Salvar alteração':'Salvar entrada'}</button></section>`;}
function calcEnt(qual){if(!$('gf_peso'))return;const c=gNum($('gf_cab')&&$('gf_cab').value),pi=gNum($('gf_peso').value),pt=gNum($('gf_pesoT').value),res=$('gEntRes');
  if(c>0&&qual==='peso'&&pi>0)vSet($('gf_pesoT'),Math.round(c*pi*100)/100);
  else if(c>0&&qual==='pesoT'&&pt>0)vSet($('gf_peso'),Math.round(pt/c*100)/100);
  else if(c>0&&qual==='cab'){if(pi>0)vSet($('gf_pesoT'),Math.round(c*pi*100)/100);else if(pt>0)vSet($('gf_peso'),Math.round(pt/c*100)/100);}
  {const P2=gNum($('gf_peso').value),rc=gNum($('gf_rcE')&&$('gf_rcE').value),arr=c>0&&P2>0&&rc>0?c*P2*rc/100/15:NaN,pr=fn('prA'),vt=fn('rs');   /* preço da @ ↔ valor total da compra */
    if(arr>0){if(qual==='rs'){if(vt>0)$('gf_prA').value=rsIn(Math.round(vt/arr*100)/100);}else if(pr>0)$('gf_rs').value=rsIn(Math.round(arr*pr*100)/100);}}
  const l=G.it[GT.entLote],P=gNum($('gf_peso').value),d=fv('dia')||hojeKey();if(!res||!l)return;
  if(c>0&&P>0&&!(GT.eid)){const a=cabEm(l,somaDias(d,-1)),pA=pesoEm(l,d),m=(a*pA+c*P)/(a+c);res.innerHTML=`Depois da entrada: <b>${nf(a+c)} cab</b> · peso médio do lote <b>${nf(m)} kg</b> (antes ${nf(pA)} kg).`;}else res.textContent='';}
/* venda: peso total vendido (vivo) e abatido (carcaça) → rendimento de carcaça sozinho; total ↔ peso médio pelas cabeças */
/* venda: médio ↔ total (vivo e abatido), rendimento ↔ abatido, @ abatidas, preço ↔ valor total e valor líquido */
function vendaAuto(q,g,p,ps){const c=g('cab');
  if(q==='vt'){if(c>0&&g('vt')>0)p('vm',g('vt')/c);}else if((q==='vm'||q==='cab')&&c>0&&g('vm')>0)p('vt',c*g('vm'));
  if(q==='arr'&&g('arr')>0)p('ct',g('arr')*15);
  if(q==='ct'||q==='arr'){if(c>0&&g('ct')>0)p('cm',g('ct')/c);}else if((q==='cm'||q==='cab')&&c>0&&g('cm')>0)p('ct',c*g('cm'));
  const vt=g('vt')||(c>0&&g('vm')>0?c*g('vm'):NaN),vm=g('vm');
  if(q==='rc'){const r=g('rc');if(r>0&&r<100){if(vt>0)p('ct',vt*r/100);if(vm>0)p('cm',vm*r/100);}}
  else if(['cab','vm','vt','cm','ct','arr'].includes(q)){const ct=g('ct'),cm=g('cm'),rc=vt>0&&ct>0?ct/vt*100:vm>0&&cm>0?cm/vm*100:NaN;if(ok(rc)&&rc>0&&rc<100)p('rc',rc);}
  let ct=g('ct');if(!(ct>0)){const r=g('rc');if(vt>0&&r>0&&r<100)ct=vt*r/100;}
  if(q!=='arr'&&ct>0)p('arr',ct/15,2);
  const u=g('unid'),base=u==='cab'?c:u==='kg'?vt:u==='arrV'?vt/30:(ct>0?ct/15:NaN);
  if(q==='vTot'){if(base>0&&g('vTot')>0)ps('preco',g('vTot')/base);}else if(q!=='vLiq'&&base>0&&g('preco')>0)ps('vTot',base*g('preco'));
  const vT=g('vTot');if(vT>0&&q!=='vLiq')ps('vLiq',vT-(g('desc')||0));}
const VENDA_K={cab:'cab',vm:'peso',cm:'carcM',ct:'carcT',arr:'arrT',rc:'rc',unid:'unid',preco:'preco',vTot:'vTot',desc:'desc',vLiq:'vLiq'};
function vendaLiga(el,campo,qDe){const g=k=>{const e=el(k);if(!e)return k==='unid'?'arroba':NaN;return k==='unid'?e.value:gNum(e.value);},
  p=(k,v,d)=>{const e=el(k);if(e&&ok(v)&&v>0)vSet(e,Math.round(v*Math.pow(10,d||2))/Math.pow(10,d||2));},ps=(k,v)=>{const e=el(k);if(e&&ok(v))e.value=rsIn(Math.round(v*100)/100);};
  try{vendaAuto(qDe,g,p,ps);}catch(x){}}
function calcSai(q){const M=Object.assign({},VENDA_K,{vt:'pesoVT'}),R={};Object.keys(M).forEach(k=>R[M[k]]=k);vendaLiga(k=>$('gf_'+M[k]),null,R[q]);impAtual(q);arrVAtual();}
/* impostos (Funrural): % fixo das configurações sobre o valor total; mudar o R$ recalcula o %; desmarcado não desconta */
function impAtual(q){const on=$('gf_impOn'),pe=$('gf_impP'),ie=$('gf_imp'),le=$('gf_vLiq');if(!on||!pe||!ie)return;const vT=gNum(($('gf_vTot')||{}).value);
  ie.closest('.gImpBox').classList.toggle('off',!on.checked);pe.disabled=ie.disabled=!on.checked;
  if(on.checked){if(q==='imp'){const v=gNum(ie.value);if(vT>0&&ok(v))vSet(pe,Math.round(v/vT*10000)/100);}else if(vT>0){const p=gNum(pe.value);if(ok(p))ie.value=rsIn(Math.round(vT*p)/100);}}
  if(le&&vT>0)le.value=rsIn(Math.round((vT-descForm())*100)/100);}
function descForm(){if(!$('gf_descV'))return fn('desc')||0;const on=$('gf_impOn');return Math.round(((fn('descV')||0)+(on&&on.checked?fn('imp')||0:0))*100)/100;}
function tSaiForm(t){const l=G.it[t.id],m=t.o==='morte',I=t.o==='interno',cfg=gCfg(),E=t.sid?G.it[t.sid]:null,V=(k,d)=>E&&E[k]!=null&&E[k]!==''?E[k]:d,SG=I&&!E?sugInterno():{};
  const fs=m?[{k:'dia',l:'Data',t:'dia',v:V('dia',hojeKey()),meia:1},{k:'cab',l:'Quantidade',t:'num',v:V('cab',''),ph:'quantos morreram',meia:1},...(()=>{const og=opGrupos(l,V('dia',hojeKey()));return og?[{k:'grp',l:'Animal de qual compra',t:'sel',op:og,v:V('grp','')||'media'}]:[];})(),{k:'causa',l:'Causa',v:V('causa',''),ph:'ex.: pneumonia, timpanismo, acidente, não identificada',lista:'gCausas'},{k:'obs',l:'Observação',v:V('obs',''),ph:'ex.: brinco 1234'}]:
   [{k:'tpV',l:'Tipo de venda',t:'sel',op:TP_VENDA,v:E?tpVendaDe(E):I?'morto':''},{k:'dia',l:I?'Data do fechamento':'Data da venda',t:'dia',v:V('dia',hojeKey()),meia:1},{k:'cab',l:'Quantidade',t:'num',v:V('cab',cabAtual(l)),meia:1},...(()=>{const og=opGrupos(l,V('dia',hojeKey()));return og?[{k:'grp',l:'Animais de qual compra',t:'sel',op:og,v:V('grp','')||'media',ajuda:'A compra desses animais sai pelo preço do grupo escolhido. Em "Média do lote" sai pela média de todas as compras.'}]:[];})(),
    {k:'peso',l:'Peso de saída médio',suf:'kg',t:'num',v:V('peso',Math.round(pesoEm(l,hojeKey()))),meia:1},{k:'pesoVT',l:'Peso de saída total',suf:'kg',t:'num',v:V('pesoVT',''),meia:1},{k:'arrVT',l:'Total de arrobas (vivo)',suf:'@ · peso ÷ 30',t:'num',v:'',meia:1},
    {k:'carcM',l:'Peso médio abatido (carcaça)',suf:'kg',t:'num',v:V('carcM',''),meia:1},{k:'carcT',l:'Peso total abatido (carcaça)',suf:'kg',t:'num',v:V('carcT',''),meia:1,ajuda:'Preencha o rendimento ou o peso abatido: o outro é calculado sozinho.'},{k:'arrT',l:'Total de arrobas abatidas',suf:'@',t:'num',v:V('carcT','')?Math.round(+V('carcT',0)/15*100)/100:'',meia:1},{k:'rc',l:I?'Rendimento de carcaça (sugerido)':'Rendimento de carcaça',suf:'%',t:'num',v:V('rc',I&&SG.rc?SG.rc:''),ph:'digite o rendimento',meia:1,ajuda:'Preço em R$/@ morto: coloque o rendimento ou o peso de carcaça. Em R$/@ vivo, R$/cabeça ou R$/kg pode ficar em branco.'},
    {k:'unid',l:'Preço de venda em',t:'sel',op:[['','Selecione']].concat((()=>{const tp=E?tpVendaDe(E):I?'morto':'';return tp==='vivo'?UNID_VV:tp==='morto'?UNID_VM:UNID_V;})()),v:E?V('unid','arroba'):I?'arroba':''},{k:'preco',l:I?'Preço sugerido (como se fosse vender)':'Preço de venda',t:'rs',v:V('preco',I&&SG.preco?SG.preco:''),meia:1,ajuda:I&&SG.n?`Sugestão: média das ${nf(SG.n)} vendas reais dos últimos 90 dias (R$ ${nf(SG.preco,2)}/@ · ${pc(SG.rc,2)}). Mude se o mercado estiver diferente.`:''},{k:'vTot',l:'Valor total bruto',t:'rs',v:V('vTot',''),meia:1},
    {k:'descV',l:'Descontos',t:'rs',v:E&&E.descV!=null?E.descV:V('desc',''),meia:1},{k:'imp',t:'imp',on:E?!!E.impOn:!I,pct:E&&E.impP!=null?E.impP:cfg.funrural,v:E&&E.impOn?E.imp:''},{k:'vLiq',l:'Valor total líquido',t:'rs',v:V('vTot','')?(+V('vTot',0))-(+V('desc',0)):''},
    ...(I?[]:[{k:'comp',l:'Comprador',t:'sel',op:opCompradores(),v:V('comp','')}]),{k:'obs',l:'Observação',v:V('obs','')}];
  const novo=m||I?'':`<div class="gForm gCprNovo" id="gCprNovo" style="grid-column:1/-1;flex:1 1 100%;width:100%;margin:0" hidden><div class="gCampo meia"><label for="gf_cprNome">Nome do novo comprador</label><input type="text" id="gf_cprNome" autocomplete="off"></div>
    <div class="gCampo meia"><label for="gf_cprCat">Tipo</label><select id="gf_cprCat">${TIPOS_CPR.map(x=>`<option>${esc(x)}</option>`).join('')}</select></div></div>`;
  const causas=m?[...new Set(['Pneumonia','Timpanismo','Acidente / trauma','Tristeza parasitária','Clostridiose','Intoxicação','Não identificada'].concat(gTodos('saida').filter(x=>x.mot==='morte'&&x.causa).map(x=>x.causa)))]:[];
  return `${voltar()}<section class="panel"><h2>${E?'Editar ':''}${m?'✝ Morte':I?'🔒 Fechamento interno':'Venda de animais'} · ${esc(l.nome)}${curralEm(l,hojeKey())?' <small>('+esc(curralEm(l,hojeKey()))+')</small>':''}</h2><p class="note">Quantidade no lote agora: ${nf(cabAtual(l))}.</p>${I?'<p class="note">🔒 <b>Fechamento interno</b>: fecha o resultado do lote nesse período (dieta, consumo e custos) como se vendesse, pelo preço e rendimento abaixo. Não tem comprador e não entra no relatório de vendas.</p><div class="gForm"><div class="gCampo"><label>Destino dos animais</label><div class="gInfoBox">Somente fechar o lote</div><p class="note">Para passar os animais para outro lote, use ↔ Transferência.</p></div></div>':''}
    ${!m&&E&&E.conj?`<p class="avisoJa">🔗 Esta venda é parte de uma venda conjunta (${nf(E.conj.lotes.length)} lotes pesados juntos, ${nf(E.conj.cabT)} cab). Alterar aqui muda só este lote.</p>`:''}<div class="gForm">${fs.map(f=>campo(f)+(f.k==='comp'?novo:'')).join('')}</div>${!m&&!E?conjHTML(l):''}${m?`<datalist id="gCausas">${causas.map(c=>`<option value="${esc(c)}">`).join('')}</datalist>`:''}${m?'':`<h3 class="gSubT">📊 Resultado desses animais</h3>
    <p class="note">Compra proporcional às cabeças (peso de entrada ${nf(pesoEntMed(l),1)} kg) e custos de alimentação, operacional e outros até o dia anterior. No relatório de resultado dá para recalcular a compra pelo preço da @ vendida.</p><div id="gVdRes" class="gApRes"></div>`}${!m&&!E?campoFaltas('gf_v',{}):''}<button class="primary" data-g="salvaSai" data-id="${l.uid}" data-o="${m?'morte':I?'interno':'venda'}"${E?` data-sid="${E.uid}"`:''}>${I?'🔒 Fechar o lote':'Salvar'}</button>${m||E?'':'<button class="danger" data-g="vendaCanc">✕ Cancelar venda</button>'}</section>${m?(()=>{const ms=saidasDe(l).filter(x=>x.mot==='morte').sort((a,b)=>a.dia<b.dia?1:-1),tot=ms.reduce((a,x)=>a+(+x.cab||0),0);
    return `<section class="panel"><h2>✝ Mortes neste lote</h2>${ms.length?`<div class="tablebox"><table class="gTab"><thead><tr><th>Data</th><th>Qtd.</th><th>Causa / observação</th><th></th></tr></thead><tbody>${ms.map(x=>`<tr><td>${dB(x.dia)}</td><td>${nf(x.cab)}</td><td>${esc([x.causa,x.obs].filter(Boolean).join(' · ')||'—')}</td><td class="acoes"><button class="mini danger" data-g="apaga" data-id="${x.uid}" data-o="morte">✕</button></td></tr>`).join('')}</tbody></table></div>
      <p class="note">Total: <b>${nf(tot)} cab</b> · ${pc(cabEntTot(l)?tot/cabEntTot(l)*100:NaN,2)} das entradas.</p>`:'<p class="note">Nenhuma morte lançada neste lote.</p>'}</section>`;})():''}`;}
/* fechamento interno: preço e rendimento sugeridos = média ponderada (pelas @) das vendas reais dos últimos 90 dias */
function sugInterno(){const de=somaDias(hojeKey(),-90),V=gTodos('saida').filter(s=>ehVenda(s)&&!s.interno&&!s.del&&s.dia>=de&&(s.unid||'arroba')==='arroba'&&+s.preco>0);let a=0,p=0,rc=0,kg=0;
  V.forEach(s=>{const ar=arrobaVenda(s),pv=+s.pesoVT>0?+s.pesoVT:(+s.cab||0)*(+s.peso||0);if(ar>0){a+=ar;p+=ar*(+s.preco);}if(pv>0&&+s.rc>0){kg+=pv;rc+=pv*(+s.rc);}});
  return {n:V.length,preco:a?Math.round(p/a*100)/100:null,rc:kg?Math.round(rc/kg*100)/100:50};}
/* ---------- venda conjunta: lotes pesados e vendidos juntos. Os totais do formulário são de todos; divide pela quantidade de cada lote ---------- */
function conjHTML(l){const hj=hojeKey(),L=gTodos('lote').filter(o=>o.uid!==l.uid&&cabPres(o,hj)>0).sort((a,b)=>alfa(curralEm(a,hj),curralEm(b,hj))||porNome(a,b));if(!L.length)return '';
  const it=(o,fixo)=>`<label class="gConjIt${fixo?' gConjEste':''}">${fixo?'<span class="gConjMk">✓</span>':`<input type="checkbox" data-conj="${o.uid}">`}<span><b>${esc(curralEm(o,hj)||'—')} · ${esc(o.nome)}</b><small>${nf(cabPres(o,hj))} cab no lote${fixo?' · este lote':''}</small></span><input type="text" inputmode="numeric" class="gConjCab" data-conjcab="${o.uid}" value="${cabPres(o,hj)}"${fixo?'':' disabled'} aria-label="Quantidade ${esc(o.nome)}"></label>`;
  return `<details class="gMais gConj" id="gConjBox"><summary><b>🔗 Pesou e vendeu junto com outro lote?</b></summary>
    <p class="note">Marque os lotes que foram pesados e vendidos juntos e a quantidade de cada um. Aí a <b>Quantidade</b>, o <b>peso total</b>, o <b>peso abatido</b>, o <b>valor</b> e os <b>descontos</b> acima são do <b>total</b>. O app divide entre os lotes pela quantidade de cada um: todos ficam com o mesmo peso médio, rendimento e preço.</p>
    <div class="gConjLista"><div id="gConjEste" hidden>${it(l,true)}</div>${L.map(o=>it(o,false)).join('')}</div></details>`;}
function conjLer(){const b=$('gConjBox');if(!b)return null;const ps=[...b.querySelectorAll('input[data-conj]')].filter(i=>i.checked).map(i=>i.dataset.conj);if(!ps.length)return null;
  const q=u=>{const e=b.querySelector(`[data-conjcab="${u}"]`);return e?Math.round(gNum(e.value)||0):0;};return [GT.id].concat(ps).map(u=>({l:G.it[u],cab:q(u)}));}
function conjAtual(){const b=$('gConjBox');if(!b)return;const P=conjLer(),ce=$('gf_cab'),lab=document.querySelector('label[for="gf_cab"]'),este=b.querySelector(`[data-conjcab="${GT.id}"]`);
  b.querySelectorAll('input[data-conj]').forEach(i=>{const e=b.querySelector(`[data-conjcab="${i.dataset.conj}"]`);if(e)e.disabled=!i.checked;i.closest('.gConjIt').classList.toggle('sel',i.checked);});
  const eh=$('gConjEste');if(eh){if(P&&eh.hidden&&este&&ce)este.value=ce.value||este.value;eh.hidden=!P;}
  if(ce){if(P){const t=P.reduce((a,p)=>a+p.cab,0);ce.value=t?String(t):'';ce.readOnly=true;ce.classList.add('gConjTot');}else if(ce.readOnly){ce.readOnly=false;ce.classList.remove('gConjTot');if(este)ce.value=este.value;}}
  if(lab)lab.textContent=P?'Quantidade total (todos os lotes)':'Quantidade';try{calcSai('cab');}catch(e){}vdPrevia();}
/* divide os totais pela quantidade de cada lote (o último fica com a sobra do arredondamento: a soma bate exato) */
function conjPartes(P){const T=P.reduce((a,p)=>a+p.cab,0),peso=fn('peso'),r2=v=>Math.round(v*100)/100;let rc=fn('rc'),pesoVT=fn('pesoVT')||0,carcT=fn('carcT')||0;const carcM=fn('carcM')||0;
  if(!(pesoVT>0)&&peso>0)pesoVT=peso*T;if(!(carcT>0)&&carcM>0)carcT=carcM*T;if(pesoVT>0&&carcT>0)rc=carcT/pesoVT*100;
  const unid=fv('unid'),preco=fn('preco')||0,desc=descForm(),vTot=fn('vTot')||0,rest={pv:pesoVT,ct:carcT,vt:vTot,ds:desc};
  const out=P.map((p,i)=>{const ult=i===P.length-1,f=T?p.cab/T:0,tk=(k,tot)=>{const v=ult?r2(rest[k]):r2(tot*f);rest[k]-=v;return v;};
    const pt=tk('pv',pesoVT),ct=carcT>0?tk('ct',carcT):null,vt=vTot>0?tk('vt',vTot):null,ds=tk('ds',desc);
    return {l:p.l,cab:p.cab,peso:p.cab?r2(pt/p.cab):peso,pesoVT:pt,carcT:ct,carcM:ct&&p.cab?r2(ct/p.cab):null,rc:rc>0&&rc<100?r2(rc):50,unid,preco,desc:ds,vTot:vt};});
  return {T,peso,pesoVT,carcT,rc,out};}
function salvaConj(){const P=conjLer(),dia=fv('dia');if(!dia)return toast('Coloque a data');if($('gf_tpV')&&!fv('tpV'))return toast('Escolha o tipo de venda: peso vivo ou abate');if($('gf_unid')&&!fv('unid'))return toast('Escolha em que é o preço de venda');
  for(const p of P){const nm=p.l?(curralEm(p.l,dia)||p.l.nome):'';if(!p.l)return toast('Lote não encontrado');if(!(p.cab>0))return toast(`Coloque a quantidade do ${nm}`);if(dia<p.l.ent.dia)return toast(`A data é antes da entrada do lote ${nm}`);
    const tem=cabPres(p.l,dia);if(p.cab>tem)return toast(`${nm}: nessa data o lote tem ${nf(tem)} animais`);}
  if(fn('vfalta')>0)return toast('Na venda conjunta, lance a falta separado no lote');
  if(!(fn('peso')>0)&&!(fn('pesoVT')>0))return toast('Coloque o peso de saída');
  const D=conjPartes(P);if(fv('unid')==='arroba'&&!(fn('rc')>0&&fn('rc')<100)&&!(D.carcT>0))return toast('Preço em R$/@ morto: coloque o rendimento de carcaça (ou o peso de carcaça)');
  const INT=GT.o==='interno';if(!INT&&!fv('comp'))return toast('Escolha o comprador');
  let cp=INT?'':fv('comp');if(cp==='__novo'){const nm=(($('gf_cprNome')||{}).value||'').trim();if(!nm)return toast('Digite o nome do novo comprador');
    const ja=gTodos('comprador').find(c=>alfa(c.nome,nm)===0);if(ja)cp=ja.uid;else{cp=novoId('cpr');gPut({uid:cp,tipo:'comprador',nome:nm,cat:$('gf_cprCat').value});}}
  if(!(fn('preco')>0)&&!confirm('Salvar sem o preço de venda?'))return;
  const cid=novoId('conj'),gp=fv('grp')&&fv('grp')!=='media'?fv('grp'):null,obs=fv('obs'),info={id:cid,lotes:P.map(p=>p.l.uid),cabT:D.T,pesoVT:Math.round(D.pesoVT*100)/100,carcT:D.carcT>0?Math.round(D.carcT*100)/100:null};
  D.out.forEach((x,i)=>{const s={uid:novoId('sai'),tipo:'saida',mot:'venda',lote:x.l.uid,dia,cab:x.cab,obs,peso:x.peso,rc:x.rc,pesoVT:x.pesoVT,carcT:x.carcT,carcM:x.carcM,unid:x.unid,preco:x.preco,desc:x.desc,vTot:x.vTot,comp:cp,conj:info,grp:i===0?gp:null};if(INT)s.interno=true;
    const K=saiCalc(x.l,dia,x.cab,s.peso,null,s.grp);s.cst=K.cst;s.custo=custoSai(s);gPut(s);});
  toast(INT?`🔒 Fechamento interno: ${nf(D.T)} cab em ${P.length} lotes`:`Venda conjunta lançada: ${nf(D.T)} cab em ${P.length} lotes`);return gVoltar();}
/* venda: compra real, custos embutidos e resultado desses animais (ao vivo) */
function vdPrevia(){{const P=conjLer();if(P)return conjPrevia(P);}const box=$('gVdRes'),l=G.it[GT.id];if(!box||!l)return;const d=fv('dia')||hojeKey(),cab=fn('cab'),peso=fn('peso');if(!(cab>0)){box.innerHTML='';return;}
  const gp=fv('grp')&&fv('grp')!=='media'?fv('grp'):null,T=saiCalc(l,d,cab,peso,GT.sid,gp),cus=T.total,rc=fn('rc'),
    v=valorVenda({cab,peso:peso>0?peso:T.p,rc:rc>0&&rc<100?rc:50,unid:fv('unid'),preco:fn('preco')||0,desc:descForm(),vTot:fn('vTot')||0}),r=v-cus;
  box.innerHTML=`<div class="gLinhas">${lin(T.porGrupo?'· compra (pelo preço do grupo escolhido)':'· compra (proporcional às cabeças)',rs(T.cst.compra))}${lin('· alimentação',rs(T.cst.alim))}${lin('· operacional',rs(T.cst.op))}${lin('· outros custos',rs(T.cst.outros))}
    ${lin('Custo desses animais',rs(cus))}${lin('Venda líquida',v>0?rs(v):'—')}${lin(r>=0?'Lucro desses animais':'Prejuízo desses animais',v>0?rs(r):'—',v>0?(r>=0?'ok':'bad'):'')}</div>
    ${T.shC>=1?'<p class="note">Saem todos os animais: a compra prevista é o que sobrou da compra do lote.</p>':''}`;}
function conjPrevia(P){const box=$('gVdRes');if(!box)return;const d=fv('dia')||hojeKey(),D=conjPartes(P),gp=fv('grp')&&fv('grp')!=='media'?fv('grp'):null;let tc=0,tv=0;
  const kg=v=>v>0?nf(v)+' kg':'—';
  const rows=D.out.map((x,i)=>{const nm=curralEm(x.l,d)||x.l.nome,K=x.cab>0?saiCalc(x.l,d,x.cab,x.peso,null,i===0?gp:null):null,v=x.cab>0?valorVenda({cab:x.cab,peso:x.peso,rc:x.rc,unid:x.unid,preco:x.preco,desc:x.desc,vTot:x.vTot||0,carcT:x.carcT}):0,cu=K?K.total:0,r=v-cu;tc+=cu;tv+=v;
    return `<tr><td><b>${esc(nm)} · ${nf(x.cab)} cab</b><small>vivo ${kg(x.pesoVT)} · carcaça ${kg(x.carcT)}</small><small>custo ${rs(cu)}</small></td><td style="white-space:nowrap;text-align:right">${v>0?rs(v):'—'}<small class="${v>0?(r>=0?'ok':'bad'):''}" style="font-weight:700">${v>0?(r>=0?'lucro ':'prejuízo ')+rs(Math.abs(r)):''}</small></td></tr>`;}).join('');
  box.innerHTML=`<div class="tablebox"><table class="gTab"><thead><tr><th>Lote</th><th style="text-align:right">Venda líquida</th></tr></thead><tbody>${rows}
    <tr class="grp"><td>Total · ${nf(D.T)} cab<small>vivo ${kg(D.pesoVT)} · carcaça ${kg(D.carcT)}</small><small>custo ${rs(tc)}</small></td><td style="white-space:nowrap;text-align:right">${tv>0?rs(tv):'—'}<small class="${tv>0?(tv-tc>=0?'ok':'bad'):''}" style="font-weight:700">${tv>0?(tv-tc>=0?'lucro ':'prejuízo ')+rs(Math.abs(tv-tc)):''}</small></td></tr></tbody></table></div>
    <p class="note">Cada lote fica com ${D.T&&D.pesoVT>0?`<b>${nf(D.pesoVT/D.T,1)} kg</b> vivo por cabeça`:'o mesmo peso médio'}${D.rc>0&&D.rc<100?` e <b>${pc(D.rc,2)}</b> de rendimento`:''}. O custo de cada lote é a compra e o trato do próprio lote.</p>`;}
/* ---------- compradores ---------- */
const TIPOS_CPR=['Frigorífico','Corretor','Pecuarista / recria','Leilão','Outro'];
const opCompradores=()=>[['','Selecione']].concat(gTodos('comprador').sort(porNome).map(c=>[c.uid,c.nome+(c.cat?' · '+c.cat:'')]),[['__novo','＋ Cadastrar novo comprador…']]);
const nomeCpr=s=>{if(s.interno)return 'Fechamento interno';const c=s.comp&&G.it[s.comp];return c&&!c.del?c.nome:(s.obs?s.obs+' (sem cadastro)':'(sem comprador)');};
const catCpr=s=>{const c=s.comp&&G.it[s.comp];return c&&!c.del?(c.cat||'Outro'):'(sem cadastro)';};
function tCompradores(){const L=gTodos('comprador').sort(porNome),vs=gTodos('saida').filter(s=>ehVenda(s)&&!s.interno);
  const rows=L.map(c=>{const v=vs.filter(s=>s.comp===c.uid),cab=v.reduce((a,s)=>a+(+s.cab||0),0);
    return `<tr><td><b>${esc(c.nome)}</b><small>${esc([c.cat,c.cidade].filter(Boolean).join(' · '))}</small></td><td>${nf(v.length)}</td><td>${nf(cab)}</td><td class="acoes"><button class="mini" data-g="ir" data-t="cprForm" data-id="${c.uid}">✎</button><button class="mini danger" data-g="apagaCpr" data-id="${c.uid}">✕</button></td></tr>`;}).join('');
  return `${voltar('Relatórios')}<section class="panel"><h2>Compradores</h2>
    <button class="verde" data-g="ir" data-t="cprForm">＋ Novo comprador</button>
    ${rows?`<div class="tablebox"><table><thead><tr><th>Comprador</th><th>Vendas</th><th>Qtd.</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="note">Nenhum comprador cadastrado. Também dá para cadastrar direto na tela da venda.</p>'}</section>`;}
function tCprForm(t){const c=t.id?G.it[t.id]:{};
  return `${voltar()}<section class="panel"><h2>${t.id?'Editar comprador':'Novo comprador'}</h2><div class="gForm">${[{k:'nome',l:'Nome / frigorífico',v:c.nome||''},{k:'cat',l:'Tipo',t:'sel',op:TIPOS_CPR.map(x=>[x,x]),v:c.cat||TIPOS_CPR[0],meia:1},{k:'cidade',l:'Cidade / planta',v:c.cidade||'',meia:1},{k:'obs',l:'Observação',v:c.obs||''}].map(campo).join('')}</div>
    <button class="primary" data-g="salvaCpr"${t.id?` data-id="${t.id}"`:''}>Salvar</button></section>`;}
/* venda com os números já calculados (preço bruto e líquido por @, por kg vivo e por cabeça) */
function vendaInfo(s){const l=G.it[s.lote],arr=arrobaVenda(s),liq=valorVenda(s),bruto=liq+(+s.desc||0),cab=+s.cab||0,kg=cab*(+s.peso||0);
  return {s,l,lote:l?l.nome:'—',cpr:nomeCpr(s),cat:catCpr(s),sexo:l?sexoTxt(l.sexo)||'—':'—',raca:l&&l.raca||'—',catA:l?catNorm(l.cat)||'—':'—',cab,kg,arr,bruto,liq,desc:+s.desc||0,rc:+s.rc||0};}
const AGRUP_V=[['cpr','Comprador'],['cat','Tipo de comprador'],['sexo','Sexo'],['raca','Raça'],['catA','Categoria']];
function vendasFiltradas(t){return gTodos('saida').filter(s=>ehVenda(s)&&!s.interno&&!s.del&&G.it[s.lote]&&!G.it[s.lote].del&&(!t.ini||s.dia>=t.ini)&&(!t.fim||s.dia<=t.fim)&&(!t.cpr||s.comp===t.cpr)).sort((a,b)=>a.dia<b.dia?1:-1).map(vendaInfo);}
function gruposVenda(V,por){const g={};V.forEach(v=>{const k=v[por];const o=g[k]=g[k]||{nome:k,n:0,cab:0,kg:0,arr:0,bruto:0,liq:0,desc:0,rcP:0,kgR:0,cabA:0,brA:0,lqA:0};
  o.n++;o.cab+=v.cab;o.kg+=v.kg;o.arr+=v.arr;o.bruto+=v.bruto;o.liq+=v.liq;o.desc+=v.desc;
  /* rendimento e preço da @: só as vendas que têm rendimento/@ (venda por cabeça ou por kg sem rendimento não entra nessas médias) */
  if(v.rc>0&&v.kg>0){o.rcP+=v.rc*v.kg;o.kgR+=v.kg;}if(v.arr>0){o.cabA+=v.cab;o.brA+=v.bruto;o.lqA+=v.liq;}});
  return Object.values(g).map(o=>Object.assign(o,{peso:o.cab?o.kg/o.cab:NaN,rc:o.kgR?o.rcP/o.kgR:NaN,arrCab:o.cabA?o.arr/o.cabA:NaN,prB:o.arr?o.brA/o.arr:NaN,prL:o.arr?o.lqA/o.arr:NaN,rsKg:o.kg?o.liq/o.kg:NaN,rsCab:o.cab?o.liq/o.cab:NaN}))
    .sort((a,b)=>(b.rsKg||0)-(a.rsKg||0));}
function tVendas(t){const hj=hojeKey();t.ini=t.ini||somaDias(hj,-365);t.fim=t.fim||hj;t.por=t.por||'cpr';GT.vF=t;
  const V=vendasFiltradas(t),G_=gruposVenda(V,t.por),T=gruposVenda(V.map(v=>Object.assign({},v,{tudo:'Total'})),'tudo')[0];
  const melhorRc=G_.length>1?Math.max(...G_.map(o=>o.rc).filter(ok)):NaN,melhorKg=G_.length>1?G_[0].rsKg:NaN;
  const cards=G_.map(o=>`<div class="gLoteRel gVendaG"><div class="gLoteInfo"><b>${esc(o.nome)}</b><span>${nf(o.n)} venda(s) · ${nf(o.cab)} cab · ${nf(o.peso)} kg vivo</span></div>
    <div class="gLoteNums gRelNums"><span class="${o.rc===melhorRc?'ok':''}"><b>${pc(o.rc,2)}</b>rendimento</span><span><b>${nf(o.arrCab,2)}</b>@/cab</span><span><b>${rs(o.prB)}</b>@ bruta</span>
    <span><b>${rs(o.prL)}</b>@ líquida</span><span class="${o.rsKg===melhorKg?'ok':''}"><b>${rs(o.rsKg)}</b>R$/kg vivo</span><span><b>${rs(o.rsCab)}</b>R$/cab líq.</span></div></div>`).join('');
  const lista=V.map(v=>`<tr><td>${dB(v.s.dia)}</td><td>${esc(v.cpr)}<small>${esc(v.lote)}</small></td><td>${nf(v.cab)}</td><td>${nf(v.s.peso)}<small>${pc(v.rc,2)}</small></td><td>${rs(v.arr?v.bruto/v.arr:NaN)}<small>líq. ${rs(v.cab?v.liq/v.cab:NaN)}/cab</small></td><td class="acoes"><button class="mini" data-g="ir" data-t="saiForm" data-id="${v.s.lote}" data-o="venda" data-sid="${v.s.uid}">✎</button></td></tr>`).join('');
  return `${voltar('Relatórios')}<section class="panel"><h2>Vendas por comprador</h2>
    <div class="gForm"><div class="gCampo meia"><label for="gVenIni">De</label><input type="date" id="gVenIni" value="${t.ini}"></div><div class="gCampo meia"><label for="gVenFim">Até</label><input type="date" id="gVenFim" value="${t.fim}"></div>
    <div class="gCampo meia"><label for="gVenCpr">Comprador</label><select id="gVenCpr"><option value="">Todos</option>${gTodos('comprador').sort(porNome).map(c=>`<option value="${c.uid}"${t.cpr===c.uid?' selected':''}>${esc(c.nome)}</option>`).join('')}</select></div>
    <div class="gCampo meia"><label for="gVenPor">Comparar por</label><select id="gVenPor">${AGRUP_V.map(([k,n])=>`<option value="${k}"${t.por===k?' selected':''}>${n}</option>`).join('')}</select></div></div>
    ${T?`<div class="stat gStat3">${st('Cabeças vendidas',nf(T.cab))}${st('Rendimento médio',pc(T.rc,2))}${st('@ por cabeça',nf(T.arrCab,2))}${st('@ bruta média',rs(T.prB))}${st('@ líquida média',rs(T.prL))}${st('Receita líquida',rs(T.liq))}</div>`:''}
    ${cards||'<p class="note">Nenhuma venda nesse filtro.</p>'}
    <p class="note">Ordenado pelo <b>R$ por kg vivo líquido</b> (o que mais pagou pelo boi no peso da fazenda). Rendimento médio ponderado pelo peso. @ líquida = (valor − descontos) ÷ @ de carcaça. Em verde: melhor rendimento e melhor R$/kg vivo.</p>
    ${V.length?`<div class="row compart fz3"><button class="verde" data-g="pdfVendas">📄 PDF</button><button class="verde" data-g="imgVendas">🖼 Foto</button><button class="verde" data-g="xlsVendas">📊 Excel</button></div>`:''}</section>
    ${lista?card('Vendas',`<div class="tablebox"><table><thead><tr><th>Data</th><th>Comprador · lote</th><th>Qtd.</th><th>Peso · rend.</th><th>@ bruta</th><th></th></tr></thead><tbody>${lista}</tbody></table></div><p class="note">✎ para colocar ou trocar o comprador de uma venda já lançada.</p>`):''}`;}
/* ---------- Pesagens dos lotes (pesagem de controle — não muda o relatório final, que é sempre pela entrada e pela saída) ---------- */
function pesagensFiltradas(t){const X=gCtx(),out=[];
  gTodos('pesagem').forEach(p=>{if(p.del)return;const l=G.it[p.lote];if(!l||l.del||!l.ent)return;if(t.ini&&p.dia<t.ini)return;if(t.fim&&p.dia>t.fim)return;
    const c=curralEm(l,p.dia),lc=typeof linhaDe==='function'?linhaDe(c):'';if(t.loc&&t.loc!=='T'&&lc!==t.loc)return;if(t.cur&&c!==t.cur)return;
    const pz=pesagensDe(l),ip=pz.findIndex(x=>x.uid===p.uid),ant=t.desde==='ant'&&ip>0?pz[ip-1]:null;
    const ref=ant?{dia:ant.dia,peso:+ant.peso,txt:'pesagem'}:{dia:l.ent.dia,peso:+pesoEntMed(l)||+l.ent.peso,txt:'entrada'};
    const dias=difDias(ref.dia,p.dia),cab=+p.cab||cabPres(l,p.dia)||cabEm(l,p.dia),g=+p.peso-ref.peso;
    /* GMD igual ao da tela da pesagem: conta os dias de ganho de cada animal (quem entrou no meio só os dias dele) */
    const GP=gmdPesagem(l,p.dia,+p.peso,ant?pz.slice(0,ip):pz.filter(x=>x.dia<p.dia&&!x.uid)),gmdR=ok(GP.gmd)?GP.gmd:(dias>0?g/dias:NaN),dm=ok(GP.dm)&&GP.dm>0?GP.dm:dias;
    /* consumo do período (do dia da referência até a véspera da pesagem): MS por cabeça por dia e % do peso vivo */
    let ms=0,mn=0,cd=0,pv=0,cu=0,cdT=0;for(let d=ref.dia;d<p.dia;d=somaDias(d,1)){const x=diaLote(l,d,X);if(!x)continue;cu+=(ok(x.custoR)?x.custoR:0)+(ok(x.custoOp)?x.custoOp:0);cdT+=x.cab;if(!x.tem)continue;if(ok(x.ms)){ms+=x.ms;pv+=x.ms/x.peso*100;}mn+=x.mn;cd+=x.cab;}
    out.push({p,l,c,lc,ref,dias,cab,peso:+p.peso,g,gArr:g/30,gmd:gmdR,dm,gT:g*cab,gTArr:g*cab/30,msCab:cd?ms/cd:NaN,mnCab:cd?mn/cd:NaN,pvP:cd?pv/cd:NaN,conv:cd&&g>0&&gmdR>0?(ms/cd)/gmdR:NaN,custo:cu,custoDia:cdT?cu/cdT:NaN,custoCab:cdT&&dias>0?cu/cdT*dias:NaN});});
  return out.sort((a,b)=>a.p.dia<b.p.dia?1:a.p.dia>b.p.dia?-1:alfa(a.c,b.c));}
function pesTotais(R){const cab=R.reduce((a,x)=>a+x.cab,0),gT=R.reduce((a,x)=>a+(ok(x.gT)?x.gT:0),0),cd=R.reduce((a,x)=>a+(x.dias>0?x.cab*(x.dm||x.dias):0),0);
  return {n:R.length,cab,gT,gTArr:gT/30,gmd:cd?R.reduce((a,x)=>a+(x.dias>0&&ok(x.gT)?x.gT:0),0)/cd:NaN,gCab:cab?gT/cab:NaN};}
function tPesagens(t){const hj=hojeKey();const f=GT.pF=Object.assign({ini:(t&&t.ini)||somaDias(hj,-90),fim:(t&&t.fim)||hj,loc:'T',cur:'',desde:'ent'},GT.pF||{});
  const R=pesagensFiltradas(f),T=pesTotais(R);
  const cs=[...new Set(gTodos('pesagem').filter(p=>!p.del&&G.it[p.lote]).map(p=>curralEm(G.it[p.lote],p.dia)).filter(Boolean))].sort(alfa);
  const LO=window.LOC_OPS||[['T','Todos'],['C','Confinamento'],['P','Pasto']];
  const cards=R.map(x=>`<div class="gLoteRel gPesRel"><div class="gRelTopo">${seloCurral(x.c)}<div class="gLoteInfo"><b>${esc(x.l.nome)}</b><span>${nf(x.cab)} cab · ${nf(x.dias)} dias · ${x.ref.txt} ${dB(x.ref.dia)} <b>${nf(x.ref.peso,1)} kg</b> → pesagem ${dB(x.p.dia)} <b>${nf(x.peso,1)} kg</b></span></div></div>
    <div class="gLoteNums gRelNums"><span class="${x.g>=0?'ok':'bad'}"><b>${nf(x.g,1)} kg</b>ganho kg/cab</span><span><b>${nf(x.gArr,2)} @</b>ganho @/cab</span><span><b>${nf(x.gmd,3)}</b>GMD kg/dia</span>
    <span><b>${nf(x.gT)} kg</b>ganho kg/lote</span><span><b>${nf(x.gTArr,1)} @</b>ganho @/lote</span></div></div>`).join('');
  return `${voltar('Relatórios')}<section class="panel"><h2>⚖️ Pesagens dos lotes</h2>
    <div class="gForm"><div class="gCampo"><label for="gPsIni">De</label><input type="date" id="gPsIni" value="${f.ini}"></div><div class="gCampo"><label for="gPsFim">Até</label><input type="date" id="gPsFim" value="${f.fim}"></div></div>
    ${(()=>{const CO=[['','Todos']].concat(cs.map(c=>[c,c])),DO=[['ent','Entrada do lote'],['ant','Pesagem anterior']],nav=(lbl,O,v,k)=>typeof selSetas==='function'?`<div class="gCoLocNav">${selSetas(lbl,O,Math.max(0,O.findIndex(o=>o[0]===v)),`data-g="psP" data-k="${k}" data-n`,`data-pssel="${k}"`)}</div>`:'';
      return nav('Local',LO,f.loc||'T','loc')+nav('Curral',CO,f.cur||'','cur')+nav('Ganho desde',DO,f.desde==='ant'?'ant':'ent','desde');})()}
    ${R.length?`<div class="stat gStat3">${st('Pesagens',nf(T.n))}${st('Cabeças pesadas',nf(T.cab))}${st('GMD médio',nf(T.gmd,3)+' kg')}${st('Ganho médio/cab',nf(T.gCab,1)+' kg')}${st('Ganho total',nf(T.gT)+' kg')}${st('Ganho total',nf(T.gTArr,1)+' @')}</div>
    <div class="row compart fz3"><button class="verde" data-g="pdfPes">📄 PDF</button><button class="verde" data-g="imgPes">🖼 Foto</button><button class="verde" data-g="xlsPes">📊 Excel</button></div>`:''}
    <p class="note">Pesagem de controle: <b>não muda o relatório final do lote</b>, que é sempre calculado pelo peso de entrada e pelo peso de saída. @ vivo = kg ÷ 30.</p></section>
    ${cards||'<section class="panel"><p class="note">Nenhuma pesagem nesse filtro.</p></section>'}`;}
const pesCols=f=>[['Curral',130,'c'],['Lote',230,'c'],['Cab.',65,'c'],['Dias',65,'c'],[(f.desde==='ant'?'Referência':'Entrada')+'\ndata · kg',150,'c'],['Pesagem\ndata · kg',150,'c'],['Ganho\nkg/cab',95,'c'],['Ganho\n@/cab',85,'c'],['GMD\nkg/dia',85,'c'],['Ganho\nkg/lote',110,'c'],['Ganho\n@/lote',95,'c'],['% IMS\nmédio',85,'c'],['MS/cab/dia\nmédio',110,'c'],['MN/cab/dia\nmédio',110,'c'],['Custo diária\nR$/cab',115,'c'],['Custo acumulado\nR$/cab',140,'c']];
function imgPesagens(){const P=pesImgDados();return enviarImg(P[0],P[1],P[2]);}
function pesImgDados(){const f=GT.pF||{},R=pesagensFiltradas(f),T=pesTotais(R),lo=(window.LOC_OPS||[]).find(o=>o[0]===f.loc);
  return [`Pesagens dos lotes · ${dB(f.ini)} a ${dB(f.fim)}${f.loc&&f.loc!=='T'&&lo?' · '+lo[1]:''}${f.cur?' · '+f.cur:''}`,[
    {cab:'Resumo',cols:[['Pesagens',120,'c'],['Cabeças',120,'c'],['GMD médio',130,'c'],['Ganho médio/cab',170,'c'],['Ganho total kg',160,'c'],['Ganho total @',150,'c']],linhas:[[nf(T.n),nf(T.cab),nf(T.gmd,3),nf(T.gCab,1)+' kg',nf(T.gT),nf(T.gTArr,1)]]},
    {cab:`Pesagens (ganho desde ${f.desde==='ant'?'a pesagem anterior':'a entrada'})`,cols:pesCols(f),linhas:R.map(x=>[x.c,x.l.nome,nf(x.cab),nf(x.dias),dB(x.ref.dia).slice(0,5)+' · '+nf(x.ref.peso,1),dB(x.p.dia).slice(0,5)+' · '+nf(x.peso,1),nf(x.g,1),nf(x.gArr,2),nf(x.gmd,3),nf(x.gT),nf(x.gTArr,1),ok(x.pvP)?pc(x.pvP,2):'—',ok(x.msCab)?nf(x.msCab,2):'—',ok(x.mnCab)?nf(x.mnCab,2):'—',ok(x.custoDia)?rs(x.custoDia):'—',ok(x.custoCab)?rs(x.custoCab):'—'])}],`Pesagens ${dB(f.fim).replace(/\//g,'-')}`];}
window.pesImgDados=pesImgDados;
function xlsPesagens(){const f=GT.pF||{},R=pesagensFiltradas(f);
  gExcel(`Pesagens ${dB(f.ini).replace(/\//g,'-')} a ${dB(f.fim).replace(/\//g,'-')}`,[['Pesagens',['Data da pesagem','Lote','Curral','Local','Cabeças','Dias do período','Consumo MN/cab/dia','Consumo MS/cab/dia','% IMS (PV)','Conversão (kg MS/kg ganho)',f.desde==='ant'?'Data de referência':'Data de entrada',f.desde==='ant'?'Peso de referência':'Peso de entrada','Peso na pesagem','Ganho kg/cab','Ganho @ vivo/cab','GMD (kg/dia)','Ganho total kg/lote','Ganho total @/lote','Custo diária médio (R$/cab/dia)','Custo acumulado (R$/cab)','Obs.'],
    R.map(x=>[xc(x.p.dia,'dia'),xc(x.l.nome),xc(x.c),xc(x.lc==='P'?'Pasto':x.lc==='C'?'Confinamento':''),xc(x.cab,'int'),xc(x.dias,'int'),xc(x.mnCab,'dec'),xc(x.msCab,'dec'),xc(ok(x.pvP)?x.pvP/100:NaN,'pct'),xc(x.conv,'dec'),xc(x.ref.dia,'dia'),xc(x.ref.peso,'dec'),xc(x.peso,'dec'),xc(x.g,'dec'),xc(x.gArr,'dec'),xc(x.gmd,'dec'),xc(x.gT,'dec'),xc(x.gTArr,'dec'),xc(x.custoDia,'rs'),xc(x.custoCab,'rs'),xc(x.p.obs||'')])]]);}
function imgVendas(){const t=GT.vF||{},V=vendasFiltradas(t),por=t.por||'cpr',G_=gruposVenda(V,por),nomePor=(AGRUP_V.find(x=>x[0]===por)||[])[1];
  enviarImg(`Vendas por ${String(nomePor).toLowerCase()} · ${dB(t.ini)} a ${dB(t.fim)}`,[{cab:'Comparativo',cols:[[nomePor,230,'l'],['Cab.',70,'r'],['Peso',80,'r'],['Rend.',85,'r'],['@/cab',85,'r'],['@ bruta',120,'r'],['@ líq.',120,'r'],['R$/kg vivo',115,'r']],
    linhas:G_.map(o=>[o.nome,nf(o.cab),nf(o.peso),pc(o.rc,2),nf(o.arrCab,2),rs(o.prB),rs(o.prL),rs(o.rsKg)])},
    {cab:'Vendas',cols:[['Data',110,'l'],['Comprador',220,'l'],['Lote',150,'l'],['Cab.',60,'r'],['Peso',75,'r'],['Rend.',80,'r'],['@ bruta',115,'r']],linhas:V.map(v=>[dB(v.s.dia),v.cpr,v.lote,nf(v.cab),nf(v.s.peso),pc(v.rc,2),rs(v.arr?v.bruto/v.arr:NaN)])}],`Vendas ${dB(t.fim).replace(/\//g,'-')}`);}
function xlsVendas(){const t=GT.vF||{},V=vendasFiltradas(t),por=t.por||'cpr',G_=gruposVenda(V,por),nomePor=(AGRUP_V.find(x=>x[0]===por)||[])[1];
  gExcel(`Vendas ${dB(t.ini).replace(/\//g,'-')} a ${dB(t.fim).replace(/\//g,'-')}`,[
    ['Comparativo',[nomePor,'Vendas','Cabeças','Peso vivo médio','Rendimento','@/cab','@ total','Preço @ bruto','Preço @ líquido','R$/kg vivo líq.','R$/cab líq.','Descontos','Receita líquida'],G_.map(o=>[xc(o.nome),xc(o.n,'int'),xc(o.cab,'int'),xc(o.peso,'int'),xc(o.rc/100,'pct'),xc(o.arrCab,'dec'),xc(o.arr,'dec'),xc(o.prB,'rs'),xc(o.prL,'rs'),xc(o.rsKg,'rs'),xc(o.rsCab,'rs'),xc(o.desc,'rs'),xc(o.liq,'rs')])],
    ['Vendas',['Data','Comprador','Tipo','Lote','Sexo','Raça','Categoria','Cabeças','Peso vivo','Rendimento','@ total','Preço @ bruto','Descontos','Receita líquida','R$/cab líq.','Obs.'],V.map(v=>[xc(v.s.dia,'dia'),xc(v.cpr),xc(v.cat),xc(v.lote),xc(v.sexo),xc(v.raca),xc(v.catA),xc(v.cab,'int'),xc(+v.s.peso,'int'),xc(v.rc/100,'pct'),xc(v.arr,'dec'),xc(v.arr?v.bruto/v.arr:NaN,'rs'),xc(v.desc,'rs'),xc(v.liq,'rs'),xc(v.cab?v.liq/v.cab:NaN,'rs'),xc(v.s.obs||'')])]]);}
/* ---------- Rações por curral: muda a ração de um, de alguns ou de todos os currais (vale para os lotes que estão neles) ---------- */
const lotesNoCur=(n,d)=>gTodos('lote').filter(l=>cabPres(l,d)>0&&curralEm(l,d)===n).sort(porNome);
function tRacCur(t){const A=window.curraisApi,hj=hojeKey(),loc=t.loc||'T';if(!A)return '';
  const L=A.lista().filter(n=>!A.info(n).inativo&&(loc==='T'||A.info(n).tipo===loc)).sort(alfa);
  const linhas=L.map(n=>{const ls=lotesNoCur(n,hj),rac=ls.map(l=>{const r=racaoEm(l,hj);return r?r.nome:'sem ração';});
    return `<label class="gRcLin${ls.length?'':' gInativa'}"><input type="checkbox" data-rc="${esc(n)}"${ls.length?'':' disabled'}><b>${esc(n)}</b><span>${ls.length?esc(ls.map(l=>l.nome).join(' + ')):'sem lote'}</span><em>${esc([...new Set(rac)].join(' / ')||'—')}</em></label>`;}).join('');
  return `${voltar('Rações')}<section class="panel"><h2>🌾 Rações por curral</h2>
    ${locBotoes('rcLoc',loc)}
    <div class="row"><button class="mini" data-g="rcMarca" data-v="1">✓ Marcar todos</button></div>
    <div class="gRcLista"><div class="gRcLin gRcCab"><span></span><b>Curral</b><span>Lote</span><em>Ração agora</em></div>${linhas||'<p class="note">Nenhum curral.</p>'}</div>
    <div class="gForm">${[{k:'rcDesde',l:'A partir de',t:'dia',v:hj,meia:1},{k:'rcRac',l:'Nova ração',t:'sel',op:opRacoes(''),v:'',meia:1}].map(campo).join('')}</div>
    <button class="primary" data-g="salvaRacCur">Mudar a ração dos currais marcados</button>
    <p class="note">A ração muda para o lote que está em cada curral marcado, a partir da data escolhida. O que já foi tratado antes dessa data continua com a ração antiga.</p></section>`;}
/* ---------- Mudar animais de curral: o lote inteiro vai para outro curral e leva tudo (custos, pesagens, histórico) ---------- */
/* lotes do curral de origem: todos já marcados (move tudo); desmarque para mover só um */
/* data da mudança: a escolhida na tela; ao abrir, amanhã se os tratos de hoje já foram todos finalizados */
/* curral que já teve trato no dia: a mudança não pode valer nesse dia (o trato fica com o lote que estava lá), só a partir do dia seguinte */
const mcTratou=(d,...cs)=>cs.find(c=>c&&(typeof HIST!=='undefined'?HIST:[]).some(r=>r.dia===d&&r.curral===c))||'';
document.addEventListener('change',e=>{const id=e.target&&e.target.id;if(id!=='gf_mcO'&&id!=='gf_mcD'&&id!=='gf_mcDia')return;const di=$('gf_mcDia');if(!di||!di.value)return;
  const tc=mcTratou(di.value,($('gf_mcO')||{}).value,($('gf_mcD')||{}).value);if(!tc)return;const nd=somaDias(di.value,1);if(nd>somaDias(hojeKey(),1))return;
  di.value=nd;{const sp=di.parentElement&&di.parentElement.querySelector("span");if(sp){sp.textContent=dB(nd);sp.classList.remove("vazio");}}di.dispatchEvent(new Event('change',{bubbles:true}));toast(`O ${tc} já teve trato nesse dia: a mudança passa a valer a partir de ${dB(nd)}`);});
const mcDia=()=>(($('gf_mcDia')||{}).value)||GT.mcD0||hojeKey();
function mcLotesHTML(o){if(!o)return '';const ls=lotesNoCur(o,mcDia());if(!ls.length)return '<p class="note">Nenhum lote nesse curral.</p>';
  return `<label>Lotes que vão mudar</label>${ls.map(l=>`<label style="display:flex;align-items:center;gap:8px;padding:6px 0;font-weight:600"><input type="checkbox" data-mclote="${l.uid}" checked style="width:20px;height:20px"> ${esc(l.nome)} · ${nf(cabAtual(l))} cab${sexoTxt(l.sexo)?' · '+esc(sexoTxt(l.sexo)):''}</label>`).join('')}${ls.length>1?'<p class="note">Todos marcados: o curral inteiro muda. Desmarque o lote que deve ficar.</p>':''}`;}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='gf_mcO'){const w=$('mcLotes');if(w)w.innerHTML=mcLotesHTML(e.target.value);}if(e.target&&e.target.id==='gf_mcD'){const w=$('mcJunta');if(w)w.innerHTML=mcJuntaHTML(e.target.value);}if(e.target&&e.target.id==='gf_mcDia'){const w=$('mcJunta'),w2=$('mcLotes');if(w)w.innerHTML=mcJuntaHTML(fv('mcD'));if(w2)w2.innerHTML=mcLotesHTML(fv('mcO'));}});
/* destino ocupado: pergunta se junta com o lote que já está lá (vira transferência) ou se os lotes ficam separados no mesmo curral */
function mcJuntaHTML(de){if(!de)return '';const ls=lotesNoCur(de,mcDia());if(!ls.length)return '';
  return campo({k:'mcJ',l:'Juntar com o lote que já está no curral?',t:'sel',op:[['nao','Não: os lotes ficam separados no mesmo curral']].concat(ls.map(l=>[l.uid,`Sim: juntar no lote ${l.nome} (${nf(cabAtual(l))} cab)`])),v:'nao',
    ajuda:'Sim: os animais entram no lote do destino por transferência, levando compra e custos, e daí para frente é um resultado só. Não: cada lote continua com o seu resultado e o trato do curral é dividido pelo peso vivo.'});}
/* ---------- ⇄ Inverter lotes entre currais: os lotes do curral A vão para o B e os do B para o A, na mesma data, sem passar pelo mesmo curral ---------- */
const tcLotesTxt=(c,d)=>{if(!c)return '';const ls=lotesNoCur(c,d);return ls.length?`<p class="note">${esc(c)}: ${ls.map(l=>`<b>${esc(l.nome)}</b> (${nf(cabEm(l,d))} cab)`).join(' + ')}</p>`:`<p class="note">${esc(c)}: nenhum lote nessa data.</p>`;};
function tTrocaCur(t){const A=window.curraisApi,hj0=hojeKey();if(!A)return '';
  const ms=typeof msStatus==='function'?(()=>{try{return msStatus();}catch(e){return null;}})():null,am=!!(ms&&!ms.bloq&&ms.amanha),hj=am?somaDias(hj0,1):hj0;
  const com=A.lista().filter(n=>lotesNoCur(n,hj).length).sort(alfa),op=[['','Selecione']].concat(com.map(n=>[n,`${n} · ${lotesNoCur(n,hj).map(l=>l.nome).join(' + ')}`]));
  return `${voltar('Currais')}<section class="panel"><h2>⇄ Inverter lotes entre currais</h2>
    <div class="gForm">${campo({k:'tcA',l:'Primeiro curral',t:'sel',busca:1,op,v:''})}<div class="gCampo" id="tcAL"></div>
      ${campo({k:'tcB',l:'Segundo curral',t:'sel',busca:1,op,v:''})}<div class="gCampo" id="tcBL"></div>
      ${campo({k:'tcDia',l:'A partir de',t:'dia',v:hj,ajuda:am&&hj!==hj0?'✓ Tratos de hoje finalizados: a inversão vale a partir de amanhã. Hoje fica como foi tratado.':''})}
      <div class="gCampo"><label for="gf_tcObs">Observação</label><textarea id="gf_tcObs" rows="2" placeholder="Ex.: motivo da inversão" style="width:100%;box-sizing:border-box;resize:vertical;font:inherit"></textarea></div></div>
    <button class="primary" data-g="salvaTroca">⇄ Inverter lotes</button>
    <p class="note">Os lotes do primeiro curral passam para o segundo e os do segundo passam para o primeiro, na mesma data. Os lotes não se misturam: cada um leva tudo o que já tem (entrada, custos, pesagens, ração). Se algum dos currais já teve trato no dia, a inversão vale a partir do dia seguinte.</p></section>`;}
const tcDia=()=>(($('gf_tcDia')||{}).value)||hojeKey();
document.addEventListener('change',e=>{const id=e.target&&e.target.id;if(id!=='gf_tcA'&&id!=='gf_tcB'&&id!=='gf_tcDia')return;const di=$('gf_tcDia');
  if(di&&di.value){const tc=mcTratou(di.value,($('gf_tcA')||{}).value,($('gf_tcB')||{}).value),nd=somaDias(di.value,1);
    if(tc&&nd<=somaDias(hojeKey(),1)){di.value=nd;const sp=di.parentElement&&di.parentElement.querySelector('span');if(sp){sp.textContent=dB(nd);sp.classList.remove('vazio');}toast(`O ${tc} já teve trato nesse dia: a inversão passa a valer a partir de ${dB(nd)}`);}}
  const a=$('tcAL'),b=$('tcBL');if(a)a.innerHTML=tcLotesTxt(($('gf_tcA')||{}).value,tcDia());if(b)b.innerHTML=tcLotesTxt(($('gf_tcB')||{}).value,tcDia());});
document.addEventListener('click',async e=>{const bt=e.target.closest('#gBox [data-g="salvaTroca"]');if(!bt)return;e.preventDefault();e.stopPropagation();
  const ca=fv('tcA'),cb=fv('tcB'),d=fv('tcDia'),obs=(($('gf_tcObs')||{}).value||'').trim();
  if(!ca||!cb||!d)return toast('Escolha os dois currais e a data');if(ca===cb)return toast('Escolha dois currais diferentes');if(d>somaDias(hojeKey(),1))return toast('A data pode ser no máximo amanhã');
  {const tc=mcTratou(d,ca,cb);if(tc)return toast(`O ${tc} já teve trato em ${dB(d)}: a inversão só pode valer a partir de ${dB(somaDias(d,1))}`);}
  const LA=lotesNoCur(ca,d),LB=lotesNoCur(cb,d);if(!LA.length||!LB.length)return toast(`O ${!LA.length?ca:cb} não tem lote nessa data: use Mudar animais de curral`);
  const ant=LA.concat(LB).find(l=>d<l.ent.dia);if(ant)return toast(`A data é antes da entrada do ${ant.nome}`);
  const nm=L=>L.map(l=>l.nome).join(' + ');
  const sim=await confirmaVermelho('Inverter os lotes?',`${nm(LA)}: ${ca} → ${cb}\n${nm(LB)}: ${cb} → ${ca}\n\nA partir de ${dB(d)}.`,'Sim, inverter','Cancelar',true);if(sim!==true)return;
  const ts=Date.now();
  LA.forEach(l0=>{const l=JSON.parse(JSON.stringify(l0));l.curr=l.curr||[];setHist(l.curr,d,{c:cb,de:ca,ts,obs:`Inversão com ${cb}`+(obs?' · '+obs:'')});gPut(l);});
  LB.forEach(l0=>{const l=JSON.parse(JSON.stringify(l0));l.curr=l.curr||[];setHist(l.curr,d,{c:ca,de:cb,ts,obs:`Inversão com ${ca}`+(obs?' · '+obs:'')});gPut(l);});
  recalcCurral(ca,d);recalcCurral(cb,d);toast(`Lotes invertidos: ${nm(LA)} → ${cb} · ${nm(LB)} → ${ca}`);gVoltar();},true);
function tMudCur(t){const A=window.curraisApi,hj0=hojeKey();if(!A)return '';
  const ms=typeof msStatus==='function'?(()=>{try{return msStatus();}catch(e){return null;}})():null,am=!!(ms&&!ms.bloq&&ms.amanha);if(!GT.mcD0)GT.mcD0=am?somaDias(hj0,1):hj0;const hj=GT.mcD0;
  const com=A.lista().filter(n=>lotesNoCur(n,hj).length).sort(alfa);
  const opO=[['','Selecione']].concat(com.map(n=>{const ls=lotesNoCur(n,hj);return [n,`${n} · ${ls.map(l=>l.nome+' ('+nf(cabAtual(l))+' cab)').join(' + ')}`];}));
  const tD=opCurrais('',true).map(([n])=>{const ls=lotesNoCur(n,hj);return [n,n+(ls.length?` (ocupado: ${ls.map(l=>l.nome).join(' + ')})`:' (vazio)'),ls.length];});
  const opD=[['','Selecione']].concat(tD.filter(x=>!x[2]),tD.filter(x=>x[2])).map(x=>[x[0],x[1]]);   /* livres primeiro (inclusive os inativos), depois os ocupados */
  return `${voltar('Currais')}<section class="panel"><h2>↔ Mudar animais de curral</h2>
    <div class="gForm">${[{k:'mcO',l:'Curral de origem',t:'sel',busca:1,op:opO,v:t.ori||''}].map(campo).join('')}
      <div class="gCampo" id="mcLotes">${mcLotesHTML(t.ori||'')}</div>
      ${campo({k:'mcD',l:'Curral de destino',t:'sel',busca:1,op:opD,v:''})}<div class="gCampo" id="mcJunta"></div>${campo({k:'mcDia',l:'A partir de',t:'dia',v:hj,ajuda:am&&hj!==hj0?'✓ Tratos de hoje finalizados: a mudança vale a partir de amanhã. Hoje fica como foi tratado.':''})}
      <div class="gCampo"><label for="gf_mcObs">Observação</label><textarea id="gf_mcObs" rows="2" placeholder="Ex.: motivo da mudança" style="width:100%;box-sizing:border-box;resize:vertical;font:inherit"></textarea></div></div>
    <button class="primary" data-g="salvaMudCur">Mudar de curral</button>
    <p class="note">O lote vai inteiro para o curral de destino com tudo o que já tem (entrada, custos, pesagens, ração). Os tratos de cada dia contam para o lote que estava no curral naquele dia: o que foi tratado antes da data continua no curral antigo, e um lote que já saiu (arquivado) não recebe nada novo.</p></section>`;}
/* ---------- ajuste de curral ou ração de um lote ---------- */
function tMudForm(t){const l=G.it[t.id],c=t.o==='curr';
  return `${voltar()}<section class="panel"><h2>${c?'Mudar curral':'Mudar ração'} · ${esc(l.nome)}</h2><div class="gForm">${[
    {k:'desde',l:'A partir de',t:'dia',v:hojeKey()},
    c?{k:'val',l:'Novo curral / pasto',t:'sel',op:opCurrais(curralEm(l,hojeKey())),v:curralEm(l,hojeKey())}:{k:'val',l:'Nova ração',t:'sel',op:opRacoes((vig(l.rac,hojeKey())||{}).r),v:(vig(l.rac,hojeKey())||{}).r||''}].map(campo).join('')}</div>
    <button class="primary" data-g="salvaMud" data-id="${l.uid}" data-o="${t.o}">Salvar</button></section>`;}

/* ---------- relatório do lote ---------- */
/* relatório da apartação (lote que foi dividido): ganho até a pesagem da apartação, custos e para onde foi cada parte */
function tRelApart(l,C){const R=C.R,cabE=C.cabE,cabR=C.cabE-(C.cabT||0)-(C.faltas||0),F=filhosApart(l,C),d=C.aps[0].dia;
  const res=[];const add=(a,b)=>res.push([a,b]);
  add('Lote',l.nome);add('Período',`${dB(l.ent.dia)} a ${dB(d)} (${nf(C.dias)} dias)`);add('Entrada',`${nf(cabE)} cab · ${nf(C.pesoE,1)} kg`);add('Mortes',`${nf(C.mortes)} (${pc(C.mortPct,2)})`);
  add('Apartados',`${nf(C.cabA)} cab · ${nf(C.pesoA,1)} kg`);add('GMD real',nf(C.gmdV,3)+' kg/dia');add('Ganho total',nf(C.ganhoV)+' kg');add('@ produzidas (peso vivo)',nf(C.arrPV,2));
  add('MS/cab/dia',nf(C.msCab,2)+' kg');add('% do peso vivo',pc(C.pv,2));add('Conversão alimentar',nf(C.conv,2));add('Peso de entrada (vivo)',nf(C.pesoE,1)+' kg');add('Peso de saída (vivo)',nf(pSaiT(C),1)+' kg');add('Dias de cocho (média ponderada)',nf(C.diasCocho,1)+' dias');
  linhasCompra(l,C).forEach(([a,v])=>add(a,rs(v)));if(C.cabT)add('Transferidos para outros lotes',`${nf(C.cabT)} cab · levaram ${rs(C.trOut)}`);if(C.cabTV)add('Venda interna (para outros lotes)',`${nf(C.cabTV)} cab · ${rs(C.recInt)} · resultado ${rs(C.resInt)}`);add('Custos de alimentação',rs(C.alim));add('Custo operacional',rs(C.op));add('Outros custos',rs(C.outros));add('Custo total até a apartação',rs(C.custo));
  add('Diária média',rs(C.diaria)+' por cab/dia');add('Custo da @ produzida (peso vivo)',rs(C.custoArrPV));add('Custo do kg ganho',rs(C.custoKg));
  F.forEach(f=>add('→ '+f.nome,`${nf(f.cab)} cab · ${nf(f.peso,1)} kg · ${pc(f.pct,1)} do peso · leva ${rs(f.custo)}`));
  if(ok(F.res))add(F.todos?'Resultado do grupo':'Resultado do grupo (parcial/estimado)',rs(F.res)+(ok(F.rentab)?` · ${pc(F.rentab,1)}`:''));
  GT.relRes=res;
  const cd=R.cabDias||1;
  return `${voltar()}<section class="panel"><div class="gLoteTopo">${seloCurral(curralEm(l,C.ate))}<div><h2>${esc(l.nome)}</h2><span class="pill">Relatório da apartação</span>
      <p class="note">${dB(l.ent.dia)} a ${dB(d)} · ${nf(C.dias)} dias · ${nf(cabE)} cab · entrada ${nf(C.pesoE,1)} kg</p></div></div>
    <div class="gHero"><small>Custo até a apartação</small><b>${rs(C.custo)}</b><span>${rs(C.custo/cabR)} por cabeça · dividido em ${C.aps.length} lotes pelo peso</span></div>
    <div class="row compart fz3"><button class="verde" data-g="pdfLote" data-id="${l.uid}">📄 PDF</button><button class="verde" data-g="imgLote" data-id="${l.uid}">🖼 Foto</button><button class="verde" data-g="xlsLote" data-id="${l.uid}">📊 Excel</button></div></section>
  ${card('Ganho até a apartação',`<div class="stat gStat2">${st('GMD real',nf(C.gmdV,2)+' kg<small>pela pesagem da apartação</small>')}${st('Peso na apartação',nf(C.pesoA,1)+` kg<small>entrada ${nf(C.pesoE,1)} kg · +${nf(C.pesoA-C.pesoE,1)} kg</small>`)}${st('Ganho total',nf(C.ganhoV)+' kg<small>'+nf(C.arrPV,2)+' @ peso vivo</small>')}${st('Dias de cocho',nf(C.diasCocho,1)+' dias<small>média ponderada</small>')}${st('MS por cab/dia',nf(C.msCab,2)+` kg<small>${pc(C.pv,2)} do peso vivo</small>`)}${st('Conversão alimentar',nf(C.conv,2)+`<small>eficiência ${nf(C.efic,3)}</small>`)}${st('Mortes',nf(C.mortes)+`<small>${pc(C.mortPct,2)}</small>`)}${st('Apartados',nf(C.cabA)+' cab')}</div>`)}
  ${card('Custos até a apartação',`<div class="tablebox"><table class="gCustos"><thead><tr><th>Custo</th><th>Total</th><th>Por cabeça</th></tr></thead><tbody>
    ${[...linhasCompra(l,C).map(([a,v])=>[a,v,0]),['Custos de alimentação',C.alim,1],['Operacional',C.op,1],['Outros custos',C.outros,1]].map(([a,v,dd])=>`<tr><td>${a}<small>${pc(C.custo?v/C.custo*100:NaN,1)} do total</small></td><td>${rs(v)}</td><td>${rs(v/cabR)}${dd?`<small>${rs(v/cd)} cab/dia</small>`:''}</td></tr>`).join('')}
    <tr class="grp"><td>Total</td><td>${rs(C.custo)}</td><td>${rs(C.custo/cabR)}<small>${rs(C.diaria)} cab/dia</small></td></tr></tbody></table></div>
    <div class="stat gStat2">${st('Custo da @ produzida',rs(C.custoArrPV)+'<small>custos sem compra ÷ @ peso vivo</small>')}${st('Custo do kg ganho',rs(C.custoKg)+'<small>custos sem compra ÷ kg ganhos</small>')}</div>`)}
  ${card('Divisão na apartação · '+dB(d),`<div class="tablebox"><table><thead><tr><th>Lote novo</th><th>Qtd.</th><th>Peso</th><th>% peso</th><th>Custo que levou</th></tr></thead><tbody>
    ${F.map(f=>`<tr><td><button class="mini" data-g="lote" data-id="${f.uid}">${esc(f.nome)}</button></td><td>${nf(f.cab)}</td><td>${nf(f.peso,1)}</td><td>${pc(f.pct,1)}</td><td>${rs(f.custo)}<small>${rs(f.custo/f.cab)}/cab</small></td></tr>`).join('')}</tbody></table></div>
    <p class="note">Cada lote novo leva o custo total × (cabeças × peso médio dele) ÷ peso total apartado. Quem pesa mais leva mais custo.</p>`)}
  ${card('Resultado do grupo',`<div class="gLinhas">${F.map(f=>lin(`${esc(f.nome)}<small> · ${esc(f.sit)}</small>`,ok(f.res)?rs(f.res)+(f.est?' (est.)':''):'—',ok(f.res)?(f.res>=0?'ok':'bad'):'')).join('')}</div>
    <div class="gHero ${ok(F.res)?(F.res>=0?'pos':'neg'):''}"><small>${F.todos?'Resultado do grupo':'Resultado do grupo (parcial / estimado)'}</small><b>${ok(F.res)?rs(F.res):'—'}</b><span>${ok(F.rentab)?'rentabilidade '+pc(F.rentab,1):'soma o lucro dos lotes novos (já incluem o custo trazido)'}</span></div>`)}`;}
function tRelLote(t){
  const fx0=cmpFixDe(G.it[t.id]);if(!t.cmp){t.cmp=fx0.m;if(fx0.m==='dig')t.cmpPr=fx0.pr;}if(!(+t.cmpRc>0))t.cmpRc=fx0.rc;   // abre na base fixada no lote
  const cmpM=t.cmp||'venda';RELCMP=relcmpDe(t.id,cmpM,t.cmpPr,t.cmpRc);   // 'venda' = preço da @ vendida; 'dig' = @ de compra digitada
  const l=G.it[t.id],C=calcLote(l),R=C.R,hj=hojeKey(),cfg=gCfg(),fim=C.fim,cabE=C.cabE,cabR=C.cabE-(C.cabT||0)-(C.faltas||0);if(C.apart)return tRelApart(l,C);
  const avisos=[R.semPreco?`${R.semPreco} dia(s) com ração sem preço ou sem matéria seca completa.`:'',R.semReg?`${R.semReg} dia(s) sem trato lançado no curral do lote.`:''].filter(Boolean);
  const gmd=C.cabV?C.gmdV:NaN;
  const res=[];const add=(a,b)=>res.push([a,b]);
  add('Lote',l.nome);add('Período',`${dB(l.ent.dia)} a ${dB(C.ate)} (${nf(C.dias)} dias)`);add('Entrada',`${nf(cabE)} cab · ${nf(C.pesoE)} kg`);
  add('MS/cab/dia',nf(C.msCab,2)+' kg');add('MN/cab/dia',nf(C.mnCab,2)+' kg');add('% do peso vivo',pc(C.pv,2));
  add('Dias de consumo (média)',nf(C.diasMed,1)+' dias');if(C.cabV)add('Dias de cocho (média ponderada)',nf(C.diasCocho,1)+' dias');add('Mortes',`${nf(C.mortes)} (${pc(C.mortPct,2)} de mortalidade)`);if(C.faltas)add('Animais faltantes',`${nf(C.faltas)} cab · levaram ${rs(C.fOut)} de custo (aguardando serem achados)`);
  linhasCompra(l,C).forEach(([a,v])=>add(a,rs(v)));if(C.cabT)add('Transferidos para outros lotes',`${nf(C.cabT)} cab · levaram ${rs(C.trOut)}`);if(C.cabTV)add('Venda interna (para outros lotes)',`${nf(C.cabTV)} cab · ${rs(C.recInt)} · resultado ${rs(C.resInt)}`);add('Custos de alimentação',rs(C.alim));add('Custo operacional',rs(C.op));add('Outros custos',rs(C.outros));add('Custo total',rs(C.custo));add('Custo por cabeça',rs(C.custo/cabR));
  add('Diária média (total)',rs(C.diaria)+' por cab/dia');add('Diária · alimentação / operacional / outros',`${rs(C.diaAlim)} / ${rs(C.diaOp)} / ${rs(C.diaOut)}`);add('Custo total de alimentação',rs(C.alim));if(C.cabV)add('Custo da @ produzida',vendaViva(l,C)?rs(C.custoArrPV)+' (peso vivo)':rs(C.custoArr));
  if(C.cabV){add('Vendidos',`${nf(C.cabV)} cab · ${nf(C.pesoV)} kg`);add('Receita líquida',rs(C.receita));add('Preço de venda da @',rs(C.precoArr));add('GMD real',nf(gmd,3)+' kg/dia');add('@ produzidas (peso vivo)',nf(C.arrPV,2));if(!vendaViva(l,C))add('@ produzidas (carcaça)',nf(C.arrProd,2));add('Peso de entrada (vivo)',nf(C.pesoE,1)+' kg');add('Peso de saída (vivo)',nf(pSaiT(C),1)+' kg');
    const F=efLote(C),k3=v=>ok(v)&&v>0?nf(v,3)+' kg':'—',k1=v=>ok(v)&&v>0?nf(v,1)+' kg':'—',d2=v=>ok(v)&&v>0?nf(v,2):'—';   // mesmos números do relatório final (PDF/foto)
    add('@ de entrada (vivo/cab)',nf(C.pesoE/30,2));add('@ de saída (vivo/cab)',d2(F.pSai/30));add('@ produzidas (vivo/cab)',d2(F.arrPVc));add('Ganho de peso (vivo/cab)',k1(ok(F.pSai)?F.pSai-C.pesoE:NaN));
    const VV=vendaViva(l,C);if(!VV){add('Rendimento de carcaça',pc(F.rcM,2));add('@ de saída (carcaça/cab)',d2(F.arrSC));add('@ produzidas (carcaça/cab)',d2(F.arrPC));add('GMC',k3(F.gmc));}
    add('IMS % PV',pc(C.pv,2));add('Conversão alimentar · vivo (MS/dia ÷ GMD)',d2(C.conv));add('Eficiência alimentar · vivo (GMD ÷ MS/dia)',k3(F.eaV));
    if(!VV){add('Conversão alimentar · carcaça (MS/dia ÷ GMC)',d2(F.caC));add('Eficiência alimentar · carcaça (GMC ÷ MS/dia)',k3(F.eaC));add('Eficiência biológica · carcaça (kg MS por @ carcaça)',k1(F.ebC));add('RG · rendimento do ganho (GMC ÷ GMD)',ok(F.gmc)&&F.gmc>0&&C.gmdV>0?pc(F.gmc/C.gmdV*100,2):'—');}}
  if(fim){add(C.lucro>=0?'LUCRO':'PREJUÍZO',rs(C.lucro));add('Lucro por cabeça',rs(C.lucroCab));add('Lucro por @ produzida (carcaça)',rs(C.lucroArr));add('Rentabilidade',rentTx(C.rentab,C.rentabM)+' (lucro ÷ compra + custos)');}
  const E=fim?null:estVendaDet(l,C);
  if(E&&E.pr>0){add('Venda estimada',`${rs(E.rec)} (${nf(E.arrCab,2)} @/cab × ${rs(E.pr)} · rend. ${nf(E.rc,2)}%)`);add(E.res>=0?'Resultado estimado':'Prejuízo estimado',`${rs(E.res)} (${rs(E.resCab)}/cab · ${pc(E.margem,1)})`);add('Preço da @ para empatar',rs(E.pontoEq));}
  const DL=dadosLotePares(l,C);res.splice(1,0,...DL.filter(x=>!/Entrada/.test(x[0])));
  GT.relRes=res;
  const hero=fim?`<div class="gHero ${C.lucro>=0?'pos':'neg'}"><small>${C.lucro>=0?'Lucro':'Prejuízo'}</small><b>${rs(C.lucro)}</b><span>${rs(C.lucroCab)} por cabeça · ${rs(C.lucroArr)} por @ produzida (carcaça) · rentabilidade ${rentTx(C.rentab,C.rentabM)} sobre compra + custos</span></div>`
    :`<div class="gHero"><small>Custo até hoje</small><b>${rs(C.custo)}</b><span>${rs(C.custo/cabR)} por cabeça · ${rs(C.custoCabDia)} por cab/dia (ração + operacional)</span></div>`;
  const cd=R.cabDias||1,linC=(a,v,cls,dia)=>`<tr class="${cls||''}"><td>${a}<small>${pc(C.custo?v/C.custo*100:NaN,1)} do total</small></td><td>${rs(v)}</td><td>${rs(v/cabR)}${dia?`<small>${rs(dia===2?C.custoCabDia:v/cd)} cab/dia</small>`:''}</td></tr>`;
  const custos=`<div class="tablebox"><table class="gCustos"><thead><tr><th>Custo</th><th>Total</th><th>Por cabeça</th></tr></thead><tbody>
    ${linhasCompra(l,C).map(([a,v])=>linC(a,v)).join('')}${linC('Custos de alimentação',C.alim,'',1)}${linC('Operacional',C.op,'',1)}${linC('Outros custos',C.outros,'',1)}${linC('Total',C.custo,'grp',2)}</tbody></table></div>
    <div class="stat gStat2">${st('Diária média (total)',rs(C.diaria)+'<small>R$ por cab/dia no período todo · alimentação + operacional + outros</small>')}${st('Separação da diária',`<small>alimentação</small> ${rs(C.diaAlim)}<br><small>operacional</small> ${rs(C.diaOp)}<br><small>outros</small> ${rs(C.diaOut)}`)}${st('Custo total de alimentação',rs(C.alim)+`<small>${rs(C.alim/cabR)} por cabeça</small>`)}</div>
    ${C.cabV?`<div class="stat gStat2">${st('Custo da @ produzida',rs(C.custoArr)+'<small>alimentação + operacional + outros ÷ @ produzidas (carcaça)</small>')}</div>`:''}
    ${notaTransf(C)?`<p class="aviso">${notaTransf(C)}</p>`:''}<p class="note"><b>Compra</b>: cabeças × peso × rendimento ÷ 15 × preço da @ (+ frete/outros). <b>Alimentação</b>: kg fornecidos no curral × custo do kg da ração no dia (se tem mais de um lote no curral, divide pelas cabeças). <b>Operacional</b>: taxa da Config. × cabeças × dias. <b>Cab/dia</b>: ração e operacional divididos por ${nf(cd)} cabeças-dia (no total, sem a compra).</p>`;
  const desemp=`<div class="stat gStat2">${st('MS por cab/dia',nf(C.msCab,2)+' kg')}${st('% do peso vivo',pc(C.pv,2))}${st('MN por cab/dia',nf(C.mnCab,2)+' kg')}${st(C.cabV?'GMD real':'GMD meta',nf(C.cabV?gmd:l.gmd,2)+' kg')}</div>
    <div class="stat gStat2">${st('Dias de consumo',nf(C.diasMed,1)+' dias<small>média por animal</small>')}${C.cabV?st('Dias de cocho',nf(C.diasCocho,1)+' dias<small>média ponderada dos vendidos</small>'):''}${st('Mortes',nf(C.mortes)+`<small>${pc(C.mortPct,2)} de mortalidade${C.faltas?` · ${nf(C.faltas)} animais faltantes`:''}</small>`)}${C.cabP?st('Peso de entrada · saída',`${nf(C.pesoE,1)} → ${nf(pSaiT(C),1)} kg<small>vivo, média por cabeça</small>`):''}</div>
    ${C.cabV?`<div class="stat gStat2">${st('Conversão alimentar',nf(C.conv,2))}${st('@ produzidas · peso vivo',nf(C.arrPV,2)+`<small>${nf(C.arrPV/C.cabV,2)} por cab</small>`)}${st('@ produzidas · carcaça',nf(C.arrProd,2)+`<small>${nf(C.arrProd/C.cabV,2)} por cab</small>`)}</div>`:''}
    <p class="note">Médias de ${nf(R.dias)} dia(s) com animais no lote${R.semReg?` (${nf(R.semReg)} sem trato lançado)`:''}. MS = matéria seca (MN × % MS da ração). % do peso vivo = MS por cabeça ÷ peso projetado do dia.</p>`;
  const venda=C.cabV?card(fim?'Venda':'Vendas até agora',`<div class="stat gStat2">${st('Cabeças vendidas',nf(C.cabV)+(C.mortes?` <small>+${nf(C.mortes)} morte(s)</small>`:''))}${st('Peso vivo médio',nf(C.pesoV)+' kg')}${st('@ por cabeça',nf(C.arrV/C.cabV,2))}${st('Receita líquida',rs(C.receita))}</div>
    <div class="gLinhas">${lin('Preço de venda da @',rs(C.precoArr))}${lin('Receita por cabeça',rs(C.receita/C.cabV))}${C.nVdR?lin(C.resVd>=0?'Lucro dos vendidos (compra real + custos)':'Prejuízo dos vendidos (compra real + custos)',rs(C.resVd),C.resVd>=0?'ok':'bad'):''}</div>
    ${fim?'':'<p class="note">O lote ainda tem animais: o lucro final aparece quando sair o último.</p>'}`):'';
  const est=fim?'':card('Estimativa de venda hoje',E&&E.pr>0?`<div class="gHero ${E.res>=0?'pos':'neg'}"><small>${E.res>=0?'Resultado estimado':'Prejuízo estimado'}</small><b>${rs(E.res)}</b><span>${rs(E.resCab)} por cabeça · ${pc(E.margem,1)} sobre o custo</span></div>
    <div class="gLinhas">${lin('Cabeças no lote',nf(C.cabAt))}${lin('Peso projetado hoje',nf(E.peso,1)+' kg')}${lin('Rendimento de carcaça',pc(E.rc,2))}${lin('@ por cabeça',nf(E.arrCab,2))}${lin('@ total',nf(E.arrTot,1))}${lin('Preço da @',rs(E.pr))}
    ${C.receita?lin('Vendas já feitas',rs(C.receita)):''}${C.resInt?lin('Resultado das vendas internas',rs(C.resInt)):''}${lin('Venda estimada',rs(E.rec))}${lin('Custo total até hoje',rs(C.custo))}${lin('Preço da @ para empatar',rs(E.pontoEq))}${ok(E.custoArr)?lin('Custo da @ produzida (estim.)',rs(E.custoArr)):''}</div>
    <p class="note">Conta: cabeças × peso projetado × rendimento ÷ 15 × preço da @ (+ vendas já feitas) − custo total. Preço e rendimento vêm do cadastro do lote (Estimativa de venda) ou de Config. › Custo/Venda.</p>`
    :'<p class="note">Sem preço da @ de venda neste lote. Coloque em editar lote › Estimativa de venda, ou em Config. › Custo/Venda, ou na simulação abaixo.</p>');
  const dados=card('Dados do lote',`<div class="gLinhas">${dadosLotePares(l,C).map(([a,b])=>lin(a,esc(b))).join('')}</div>`);
  const sim=fim?'':card('Simular venda hoje',`<div class="gForm">${[
    {k:'sPeso',l:'Peso vivo',suf:'kg',t:'num',v:Math.round(pesoEm(l,hj)),meia:1},{k:'sRc',l:'Rendimento',suf:'%',t:'num',v:l.rcPrev||l.simRc||cfg.rc,meia:1},
    {k:'sPreco',l:'Preço da @',t:'rs',v:l.simPreco||'',meia:1}].map(campo).join('')}</div><div id="gSimRes"></div>`);
  GT.calc={uid:l.uid,cab:C.cabAt,pesoE:C.pesoE,prod:C.prod,custo:C.custo,receita:C.receita,cabE,cabV:C.cabV,arrV:C.arrV,ms:R.ms,ganhoV:C.ganhoV};
  return `${t.emb?'':voltar()}<section class="panel">${t.emb?'':`<div class="gLoteTopo">${seloCurral(curralEm(l,C.ate))}<div><h2>${esc(l.nome)}</h2><span class="pill${fim?'':' done'}">${fim?'Relatório final':'Resultado até hoje'}</span>
      ${(()=>{const tx=[sexoTxt(l.sexo),l.raca,catNorm(l.cat)].filter(x=>x&&x!=='—').join(' · ');return tx?`<p class="note">${esc(tx)}</p>`:'';})()}</div></div>${loteTiles(l)}${loteAvisos(l,C)}`}
    ${t.emb&&!t.embA?'':hero}
    ${(()=>{const e=l.ent||{};if(e.unid==='transf'||l.apDe)return '';const A=C.cmpAlt||compraPelaVenda(l,calcLote0(l)),m=t.cmp||'venda',B=(o,tx)=>`<button type="button" class="mini${m===o?' sel':''}" data-g="cmpModo" data-o="${o}">${tx}</button>`;
      const nota=false?`<p class="note">Compra recalculada: ${nf(A.arrC,2)} @ de entrada (peso de entrada × rendimento ${pc(A.rc||50,2)} ÷ 15) × <b>${rs(A.pV)}/@</b> (${A.fix?'preço @ da compra digitado':'média da @ vendida'}) = <b>${rs(A.nova)}</b> · preço real lançado ${rs(A.lanc)} (${A.delta>=0?'+':''}${rs(A.delta)}).</p>`:'';
      return `<div class="gCmpOp"><span>Compra dos animais</span><div class="row gRelAtalhos gCmp3">${B('venda','Preço da @ vendida')}${B('lanc','Preço da @ lançado na entrada')}<span class="gCmpDig${m==='dig'?' sel':''}">${B('dig','Preço @ da compra =')}<input type="text" inputmode="decimal" id="gf_cmpPr" value="${+t.cmpPr>0?rsIn(+t.cmpPr):''}" placeholder="R$/@" autocomplete="off"></span></div>
        <div class="gCmpRc"><label for="gf_cmpRc">Rendimento da compra</label><input type="text" inputmode="decimal" id="gf_cmpRc" value="${nf(+t.cmpRc||50,2)}" autocomplete="off"><span>%</span>${m==='lanc'?'<small>não muda a compra lançada (usa o valor em R$ da entrada)</small>':''}</div>
        ${m==='dig'&&!(+t.cmpPr>0)?'<p class="note">Digite o preço da @ de compra ao lado: a compra dos animais é recalculada por ele (peso de entrada × rendimento ÷ 15 × preço).</p>':''}
        ${nota}${(()=>{const f=cmpFixDe(l),igual=f.m===m&&(m!=='dig'||Math.abs(f.pr-(+t.cmpPr||0))<0.005)&&(m==='lanc'||Math.abs(f.rc-(+t.cmpRc||50))<0.005),podeFix=true;   // em 'dig' o botão lê o preço digitado na hora (mesmo sem sair do campo)
          return `<div class="gCmpFix${igual?' ok':''}"><span>📌 Base fixada no lote: <b>${esc(cmpFixTxt(l))}</b></span>${igual?'<small>o resumo dos lotes arquivados usa esta base</small>':podeFix?`<button type="button" class="mini lima" data-g="cmpFixar">📌 Fixar esta base no lote</button>`:''}</div>`;})()}</div>`;})()}
    ${t.emb?(t.embExtra||''):`<div class="gRelTit"><b>📊 ${fim?'Relatório final':'Resultado até hoje'}</b><div class="gRelTitBts"><button class="verde mini" data-g="pdfLote" data-id="${l.uid}">📄 PDF</button><button class="verde mini" data-g="imgLote" data-id="${l.uid}">🖼 Foto</button><button class="verde mini" data-g="xlsLote" data-id="${l.uid}">📊 Excel</button></div></div>`}</section>
  ${t.embSim?(t.simOut=sim,''):''}${t.emb?'':`${card('Desempenho',desemp)}
  ${card('Custos',custos)}
  ${venda}${est}${sim}`}
  ${avisos.length&&false?`<section class="panel">${avisos.map(a=>`<p class="aviso warn">${a}</p>`).join('')}</section>`:''}`;
}
const lin=(a,b,c)=>`<div class="${c||''}"><span>${a}</span><b class="num">${b}</b></div>`;
/* ---------- simulação de venda de um lote (Animais › Simulação): preço/rendimento da compra + peso, preço e rendimento da venda ---------- */
function tSimul(t){const hj=hojeKey(),cfg=gCfg();
  if(t.sid&&!t.pre){const S_=G.it[t.sid];if(S_&&!S_.del){t.o=S_.modo;t.id=S_.lote||'';Object.assign(t,S_.in||{});t.pre=1;t.preL=S_.lote||'';}}
  if(!t.o){const SV=gTodos('simul').sort((a,b)=>(b.dia||'').localeCompare(a.dia||'')||(b.ts||0)-(a.ts||0));
    const it=s=>{const l=s.lote&&G.it[s.lote],r=s.res||{},pos=!(+r.lucro<0);return `<div class="gSimSv"><button type="button" class="gSimSvB" data-g="ir" data-t="simul" data-o="${s.modo}" data-sid="${s.uid}">
      <span class="gSimSvD">${dB(s.dia).slice(0,5)}</span><span class="gSimSvN"><b>${esc(s.modo==='lote'?(l?l.nome:'lote apagado'):(s.in&&s.in.nome)||'Sem lote')}</b><small>${s.modo==='lote'?'🐂 '+esc(l?(curralEm(l,hj)||'')+' · com lote':'—'):'📝 sem lote'}${+(s.in||{}).cab>0||s.modo==='lote'?` · ${nf(+r.cab||+(s.in||{}).cab||0)} cab`:''}</small></span>
      <span class="gSimSvR ${pos?'pos':'neg'}"><b>${ok(+r.lucro)?rs(+r.lucro):'—'}</b><small>${ok(+r.lucroCab)?rs(+r.lucroCab)+'/cab':''}</small></span></button><button type="button" class="gSimDel" data-g="simApaga" data-id="${s.uid}" title="Apagar">🗑</button></div>`;};
    return `<section class="panel"><h2>🧮 Simulação de venda</h2><p class="note">É só simulação: não muda nada nos lotes nem nos relatórios. As salvas ficam guardadas só aqui.</p>
      <div class="row gSimEsc"><button class="primary" data-g="ir" data-t="simul" data-o="lote">🐂 Com lote</button><button class="primary" data-g="ir" data-t="simul" data-o="livre">📝 Sem lote</button></div></section>
      <section class="panel"><h2>Simulações salvas</h2>${SV.length?SV.map(it).join(''):'<p class="note">Nenhuma simulação salva ainda.</p>'}</section>`;}
  const salvar=`<button class="primary" data-g="simSalva">💾 ${t.sid?'Salvar alterações':'Salvar simulação'}</button><button class="dangerfill" data-g="simCancela">✕ Cancelar</button>${t.sid?`<p class="note">Salva em ${dB((G.it[t.sid]||{}).dia||hj)}. Os custos do lote são recalculados com os dados de hoje.</p>`:''}`;
  if(t.o==='livre'){if(!t.pre){t.pre=1;t.cRc=t.cRc||50;t.vRc=t.vRc||+cfg.rc||52;}
    const f=(k,l,suf,ty,v)=>campo({k,l,suf,t:ty,v,meia:1});
    return `<section class="panel"><h2>📝 Simulação sem lote</h2><div class="gForm">${campo({k:'simNome',l:'Descrição',v:t.nome||'',ph:'ex.: garrotes nelore da fazenda X'})}${campo({k:'simTpV',l:'Tipo de venda',t:'sel',op:TP_VENDA,v:t.tpV||''})}
      ${f('simCab','Cabeças','','num',t.cab||'')}${f('simPE','Peso de entrada','kg','num',t.pE||'')}
      ${f('simCPr','Preço de compra','R$/@','rs',t.cPr||'')}${f('simCRc','Rendimento da compra','%','num',t.cRc)}
      ${f('simDiaria','Custo da diária','R$ por cab/dia · ração + operacional','rs',t.diaria||'')}${f('simDias','Dias de trato','','num',t.dias||'')}
      ${f('simGmd','GMD','kg/dia','num',t.gmd||'')}${f('simVPeso','Peso vivo de venda','kg','num',t.vPeso||'')}
      ${f('simOut','Outros custos (total)','frete, vacinas…','rs',t.outros||'')}
      ${f('simVPr','Preço de venda','R$/@','rs',t.vPr||'')}${f('simVRc','Rendimento da venda','%','num',t.vRc)}${simImpCampo(t)}</div>
      <div id="gSimBox">${simLivreRes(t)}</div>${salvar}</section>`;}
  const L=gTodos('lote').filter(l=>ativo(l)&&cabAtual(l)>0).sort(porCurral);
  if(t.id&&!L.some(l=>l.uid===t.id))t.id='';const l=t.id?G.it[t.id]:null;
  const ops=[['','— escolha o lote —']].concat(L.map(x=>[x.uid,(curralEm(x,hj)||'—')+' · '+x.nome+' · '+nf(cabAtual(x))+' cab']));
  let corpo='<p class="note">Escolha o lote para simular a venda dos animais que estão nele hoje.</p>';
  if(l){const e=l.ent||{},C0=calcLote0(l),tr=e.unid==='transf'||!!l.apDe;
    if(!t.pre||t.preL!==l.uid){t.pre=1;t.preL=l.uid;const f=cmpFixDe(l);t.cPr=f.m==='dig'?f.pr:(e.unid==='arroba'||e.unid==='arrV'||!e.unid)&&+e.preco>0?+e.preco:'';t.cRc=f.rc||(e.unid==='arrV'?50:+e.rcC||50);t.vPeso=Math.round(pesoEm(l,hj));t.vPr=+l.simPreco||'';t.vRc=+l.rcPrev||+l.simRc||+cfg.rc||52;}
    corpo=`<div class="gForm">${campo({k:'simTpV',l:'Tipo de venda',t:'sel',op:TP_VENDA,v:t.tpV||''})}
      ${tr?`<p class="note gLarga">Lote formado por transferência/apartação: a compra é o custo trazido (não muda pelo preço de compra).</p>`:campo({k:'simCPr',l:'Preço de compra',suf:'R$/@',t:'rs',v:t.cPr,meia:1})+campo({k:'simCRc',l:'Rendimento da compra',suf:'%',t:'num',v:t.cRc,meia:1})}
      <div class="gCampo meia"><label for="gf_simPEL">Peso de entrada <span class="gSuf">(kg · média)</span></label><input type="text" id="gf_simPEL" value="${nf(C0.pesoE,2)}" disabled></div>${campo({k:'simVPeso',l:'Peso vivo de venda',suf:'kg',t:'num',v:t.vPeso,meia:1})}
      ${campo({k:'simVPr',l:'Preço de venda',suf:'R$/@',t:'rs',v:t.vPr,meia:1})}${campo({k:'simVRc',l:'Rendimento da venda',suf:'%',t:'num',v:t.vRc,meia:1})}${simImpCampo(t)}</div>
      <div id="gSimBox">${simRes(t)}</div>${salvar}`;}
  return `<section class="panel"><h2>🐂 Simulação com lote</h2><div class="gForm">${campo({k:'simLote',l:'Lote',t:'sel',op:ops,v:l?l.uid:''})}</div>${corpo}</section>`;}
/* simulação sem lote: compra + diária × dias + outros; venda = cab × peso × rendimento ÷ 15 × preço */
/* impostos na simulação: igual à venda (caixinha + % prefixado das Configurações; mudar o R$ recalcula o %) */
function simImpCampo(t){if(t.impOn==null){t.impOn=true;t.impP=+gCfg().funrural||1.63;}return campo({k:'imp',t:'imp',on:!!t.impOn,pct:t.impP,v:''});}
const simImpP=t=>t.impOn&&+t.impP>0?+t.impP:0;
function simImpMostra(bruto){const e=$('gf_imp');if(e&&document.activeElement!==e)e.value=ok(bruto)&&bruto>0&&+GT.impP>0?rsIn(Math.round(bruto*(+GT.impP))/100):'';}
function simLivreCalc(t){const cab=+t.cab||0,pE=+t.pE||0,pV=+t.vPeso||0,dias=+t.dias||0,rcC=(+t.cRc||50)/100,rcV=(t.tpV==='vivo'?50:+t.vRc||0)/100;
  if(!(cab>0&&pE>0&&+t.cPr>0&&pV>0&&+t.vPr>0&&rcV>0))return null;
  const arrC=pE*rcC/15,compra=cab*arrC*(+t.cPr),dia=cab*dias*(+t.diaria||0),out=+t.outros||0,custo=compra+dia+out,arrS=pV*rcV/15,bruto=cab*arrS*(+t.vPr),imp=Math.round(bruto*simImpP(t))/100,rec=bruto-imp,lucro=rec-custo,arrP=arrS-pE/30,rent=custo?lucro/custo*100:NaN;
  return {cab,pE,pV,dias,arrC,compra,dia,out,custo,arrS,bruto,imp,rec,lucro,lucroCab:lucro/cab,arrP,lucroArr:arrP>0?lucro/(cab*arrP):NaN,custoArr:arrP>0?(dia+out)/(cab*arrP):NaN,gmd:dias>0?(pV-pE)/dias:NaN,eq:arrS>0?custo/(cab*arrS)/(1-simImpP(t)/100):NaN,rent,rentM:rentAM(rent,dias)};}
function simLivreLinhas(t,R){return [['Simulação de venda (sem lote)',t.nome||'—'],['Cabeças',nf(R.cab)],['Peso de entrada',nf(R.pE,2)+' kg'],['Preço de compra',`${rs(+t.cPr)}/@ · rendimento ${pc(+t.cRc||50,2)}`],['Custo da diária',+t.diaria>0?rs(+t.diaria)+' por cab/dia':'—'],['Dias de trato',R.dias?nf(R.dias):'—'],
  ['Peso vivo de venda',nf(R.pV,2)+' kg'],['Tipo de venda',t.tpV==='vivo'?'peso vivo':'abate · rendimento '+pc(+t.vRc,2)],['Preço de venda',rs(+t.vPr)+(t.tpV==='vivo'?'/@ vivo':'/@')],
  ['Compra dos animais',rs(R.compra)],['Diárias (custo da diária × cab × dias)',rs(R.dia)],['Outros custos',rs(R.out)],['Custo total',rs(R.custo)],['Venda bruta',rs(R.bruto)],[`Impostos (Funrural ${pc(+t.impP||0,2)})`,R.imp>0?'− '+rs(R.imp):'não descontado'],['Receita líquida da venda',rs(R.rec)],
  [R.lucro>=0?'LUCRO':'PREJUÍZO',rs(R.lucro)],['Lucro por cabeça',rs(R.lucroCab)],[t.tpV==='vivo'?'Lucro por @ produzida':'Lucro por @ produzida (carcaça)',rs(R.lucroArr)],['Rentabilidade',rentTx(R.rent,R.rentM)],['Preço da @ para empatar',rs(R.eq)],
  ['@ de entrada (vivo/cab)',nf(R.pE/30,2)],[t.tpV==='vivo'?'@ de saída (vivo/cab)':'@ de saída (carcaça/cab)',nf(R.arrS,2)],[t.tpV==='vivo'?'@ produzidas (vivo/cab)':'@ produzidas (carcaça/cab)',nf(R.arrP,2)],['Custo da @ produzida',rs(R.custoArr)],['Ganho de peso (vivo/cab)',nf(R.pV-R.pE,1)+' kg'],['GMD',ok(R.gmd)?nf(R.gmd,3)+' kg/dia':'—']];}
function simLivreRes(t){const R=simLivreCalc(t);GT.simR=R;if(!R){GT.relRes=null;return '<p class="note">Preencha cabeças, peso de entrada, preço de compra, peso, preço e rendimento da venda. O custo da diária × dias de trato entra no custo.</p>';}
  const res=simLivreLinhas(t,R);GT.relRes=res;const linR=([a,b])=>lin(a,b);simImpMostra(R.bruto);
  return `<div class="gHero ${R.lucro>=0?'pos':'neg'}"><small>${R.lucro>=0?'Lucro simulado':'Prejuízo simulado'}</small><b>${rs(R.lucro)}</b><span>${rs(R.lucroCab)} por cabeça · ${rs(R.lucroArr)} por @ produzida · rentabilidade ${rentTx(R.rent,R.rentM)}</span></div>
    <div class="stat gStat2">${st('@ de saída/cab',nf(R.arrS,2)+`<small>${t.tpV==='vivo'?'vivo':'carcaça'}</small>`)}${st('Receita',rs(R.rec))}${st('Custo total',rs(R.custo))}${st('@ para empatar',rs(R.eq))}</div>
    <h3 class="gSubT">Custos e venda</h3><div class="gLinhas">${res.slice(9,16).map(linR).join('')}</div><h3 class="gSubT">Desempenho</h3><div class="gLinhas">${res.slice(20).map(linR).join('')}</div>
    <div class="row compart fz3"><button class="verde" data-g="simArq" data-o="pdf">📄 PDF</button><button class="verde" data-g="simArq" data-o="img">🖼 Foto</button><button class="verde" data-g="simArq" data-o="xls">📊 Excel</button></div>`;}
async function simArq(o){const t=GT,R=simLivreCalc(t);if(!R)return toast('Preencha a simulação');const res=simLivreLinhas(t,R),nome=nomeArq(`Simulacao sem lote ${t.nome||''} - ${dB(hojeKey()).replace(/\//g,'-')}`);
  if(o==='xls')return gExcel(nome,[['Simulação',['Item','Valor'],res.map(([a,b])=>[xc(a),xc(b)]),[36,40]]]);
  const L=[['Cabeças',nf(R.cab)+' cab'],['Dias',R.dias?nf(R.dias)+' dias':'—'],['Peso de entrada',nf(R.pE,1)+' kg'],['Peso de venda',nf(R.pV,1)+' kg'],['Compra',`${rs(+t.cPr)}/@ · ${pc(+t.cRc||50,1)}`],['Venda',`${rs(+t.vPr)}/@ · ${pc(+t.vRc,1)}`],
    ['Compra dos animais',rs(R.compra)],['Diárias + outros',rs(R.dia+R.out)],['Custo total',rs(R.custo)],[`Impostos (${pc(+t.impP||0,2)})`,R.imp>0?'− '+rs(R.imp):'—'],['Receita líquida',rs(R.rec)],['Lucro por cabeça',rs(R.lucroCab)],['Rentabilidade',rentTx(R.rent,R.rentM)],
    ['@ produzidas/cab',nf(R.arrP,2)],['Custo da @ produzida',rs(R.custoArr)],['@ para empatar',rs(R.eq)],['GMD',ok(R.gmd)?nf(R.gmd,3)+' kg':'—']];
  const cv=fichaCanvas({l:{nome:t.nome||''},dia:hojeKey(),TIT:'Simulação de venda',BOX:['SIMULAÇÃO SEM LOTE',t.nome||'Sem lote'],L,liq:R.lucro,valTit:R.lucro>=0?'LUCRO SIMULADO':'PREJUÍZO SIMULADO',cur:''});
  try{if(o==='pdf')return await compartilharArquivo(fzPdf([cv]),nome+'.pdf','application/pdf');await compartilharArquivo(await new Promise(k=>cv.toBlob(k,'image/png')),nome+'.png','image/png');}catch(e){console.error(e);toast('Não consegui gerar o arquivo');}}
function simSalva(){const t=GT;if(!t||t.t!=='simul'||!t.o)return;simLer();let r={};
  if(t.o==='livre'){const R=simLivreCalc(t);if(!R)return toast('Preencha a simulação antes de salvar');r={lucro:R.lucro,lucroCab:R.lucroCab,cab:R.cab};}
  else{const l=G.it[t.id];if(!l)return toast('Escolha o lote');const C=calcLote(l),E=estVendaDet(l,C);if(!ok(E.res))return toast('Preencha a simulação antes de salvar');r={lucro:E.res,lucroCab:E.resCab,cab:C.cabAt};}
  const K=t.o==='livre'?['nome','cab','pE','cPr','cRc','dias','diaria','gmd','outros','vPeso','vPr','vRc','tpV','impOn','impP']:['cPr','cRc','vPeso','vPr','vRc','tpV','impOn','impP'],inp={};K.forEach(k=>{if(t[k]!==undefined&&t[k]!==''&&t[k]!==null)inp[k]=t[k];});
  const old=t.sid&&G.it[t.sid];gPut({uid:old?old.uid:novoId('sim'),tipo:'simul',dia:old?old.dia:hojeKey(),modo:t.o,lote:t.o==='lote'?t.id:'',in:inp,res:r});
  toast(old?'Simulação atualizada':'Simulação salva');gPilha.pop();GT={t:'simul'};gRender();window.scrollTo({top:0});}
function simRes(t){const l=G.it[t.id];if(!l)return '';const e=l.ent||{},tr=e.unid==='transf'||!!l.apDe;
  RELCMP=!tr&&+t.cPr>0?relcmpDe(l.uid,'dig',+t.cPr,+t.cRc||50):null;SIMV={uid:l.uid,peso:+t.vPeso||0,rc:t.tpV==='vivo'?50:+t.vRc||0,pr:+t.vPr||0,impP:simImpP(t),tpV:t.tpV||''};
  if(!(SIMV.peso>0&&SIMV.rc>0&&SIMV.pr>0)){GT.relRes=null;return '<p class="note">Coloque o peso vivo, o preço e o rendimento da venda para ver o resultado.</p>';}
  const C=calcLote(l),E=estVendaDet(l,C),P=calcLoteProj(l,C),cabR=cabRes(P);if(!P.proj)return '<p class="aviso warn">Não consegui simular este lote.</p>';
  const F=efLote(P),arrE=P.pesoE/30,arrS=SIMV.peso*SIMV.rc/100/15,lucro=E.res,lCab=E.resCab,lArr=E.arrProd>0?E.res/E.arrProd:NaN,rent=C.custo?E.res/C.custo*100:NaN,rentM=rentAM(rent,C.dias);
  const res=[['Simulação de venda',l.nome],['Curral',curralEm(l,P.ate)||'—'],['Período',`${dB(l.ent.dia)} a ${dB(P.ate)} (${nf(P.dias)} dias)`],['Cabeças',nf(C.cabAt)+' no lote'+(C.cabV?` · ${nf(C.cabV)} já vendidas`:'')],
    ['Preço de compra',tr?'custo trazido':+t.cPr>0?`${rs(+t.cPr)}/@ · rendimento ${pc(+t.cRc||50,2)}`:'compra lançada'],['Peso de entrada',nf(P.pesoE,1)+' kg'],['Peso vivo de venda',nf(SIMV.peso,1)+' kg'],['Tipo de venda',t.tpV==='vivo'?'peso vivo':'abate · rendimento '+pc(SIMV.rc,2)],['Preço de venda',rs(SIMV.pr)+'/@'],
    ...linhasCompra(l,P).map(([a,v])=>[a,rs(v)]),['Custos de alimentação',rs(P.alim)],['Custo operacional',rs(P.op)],['Outros custos',rs(P.outros)],['Custo total',rs(C.custo)],['Venda simulada bruta',rs(E.arrTot*E.pr)],[`Impostos (Funrural ${pc(+t.impP||0,2)})`,E.imp>0?'− '+rs(E.imp):'não descontado'],['Receita líquida'+(C.receita?' (+ vendas feitas)':''),rs(E.rec)],
    [lucro>=0?'LUCRO':'PREJUÍZO',rs(lucro)],['Lucro por cabeça',rs(lCab)],[t.tpV==='vivo'?'Lucro por @ produzida':'Lucro por @ produzida (carcaça)',rs(lArr)],['Rentabilidade',rentTx(rent,rentM)],['Preço da @ para empatar',rs(E.pontoEq)],
    ['@ de entrada (vivo/cab)',nf(arrE,2)],[t.tpV==='vivo'?'@ de saída (vivo/cab)':'@ de saída (carcaça/cab)',nf(arrS,2)],[t.tpV==='vivo'?'@ produzidas (vivo/cab)':'@ produzidas (carcaça/cab)',nf(F.arrPC,2)],['Custo da @ produzida',rs(t.tpV==='vivo'?P.custoArrPV:P.custoArr)],['Ganho de peso (vivo/cab)',nf(SIMV.peso-P.pesoE,1)+' kg'],['GMD',nf(P.gmdV,3)+' kg/dia'],['Conversão alimentar',nf(P.conv,2)]];
  GT.relRes=res;const linR=([a,b])=>lin(a,b);simImpMostra(E.arrTot*E.pr);
  return `<div class="gHero ${lucro>=0?'pos':'neg'}"><small>${lucro>=0?'Lucro simulado':'Prejuízo simulado'}</small><b>${rs(lucro)}</b><span>${rs(lCab)} por cabeça · ${rs(lArr)} por @ produzida · rentabilidade ${rentTx(rent,rentM)}</span></div>
    <div class="stat gStat2">${st('@ de saída/cab',nf(arrS,2)+`<small>${t.tpV==='vivo'?'vivo':'carcaça'}</small>`)}${st('Receita',rs(E.rec))}${st('Custo total',rs(C.custo))}${st('@ para empatar',rs(E.pontoEq))}</div>
    <div class="gLinhas">${res.slice(4,9).map(linR).join('')}</div><h3 class="gSubT">Custos</h3><div class="gLinhas">${res.slice(9,res.findIndex(x=>/^Receita líquida/.test(x[0]))+1).map(linR).join('')}</div>
    <h3 class="gSubT">Desempenho</h3><div class="gLinhas">${res.slice(-8).map(linR).join('')}</div>
    <p class="note">Venda de todos os animais que estão no lote hoje pelo peso, rendimento e preço digitados; custos até hoje. Nada é gravado no lote.</p>
    <div class="row compart fz3"><button class="verde" data-g="pdfLote" data-id="${l.uid}">📄 PDF</button><button class="verde" data-g="imgLote" data-id="${l.uid}">🖼 Foto</button><button class="verde" data-g="xlsLote" data-id="${l.uid}">📊 Excel</button></div>`;}
function simLer(){const t=GT;if(!t||t.t!=='simul'||!t.o)return;const g=k=>{const e=$('gf_'+k);return e?gNum(e.value):NaN;},gv=(k,i)=>{if($('gf_'+i))t[k]=g(i)||'';};
  gv('cPr','simCPr');gv('cRc','simCRc');gv('vPeso','simVPeso');gv('vPr','simVPr');gv('vRc','simVRc');gv('cab','simCab');gv('pE','simPE');gv('dias','simDias');gv('diaria','simDiaria');gv('outros','simOut');gv('gmd','simGmd');
  /* dias de trato, GMD e peso de venda se calculam entre si: os dois últimos digitados calculam o terceiro (precisa do peso de entrada) */
  if(t.o==='livre'){const q=GT.simQ,M={simDias:'dias',simGmd:'gmd',simVPeso:'vPeso'};t.ult=Array.isArray(t.ult)?t.ult:[];
    if(M[q]){t.ult=[M[q]].concat(t.ult.filter(x=>x!==M[q])).slice(0,2);}
    if((M[q]||q==='simPE')&&+t.pE>0){const fz=['dias','gmd','vPeso'].find(k=>!t.ult.includes(k))||'vPeso';
      if(fz==='vPeso'&&+t.dias>0&&+t.gmd>0){t.vPeso=Math.round((+t.pE+t.gmd*t.dias)*100)/100;vSet($('gf_simVPeso'),t.vPeso);}
      else if(fz==='gmd'&&+t.dias>0&&+t.vPeso>0){t.gmd=Math.round((t.vPeso-t.pE)/t.dias*1000)/1000;vSet($('gf_simGmd'),Math.round(t.gmd*100)/100);}
      else if(fz==='dias'&&+t.gmd>0&&+t.vPeso>t.pE){t.dias=Math.round((t.vPeso-t.pE)/t.gmd);vSet($('gf_simDias'),t.dias);}}}if($('gf_simNome'))t.nome=$('gf_simNome').value.trim();
  if($('gf_impOn')){t.impOn=$('gf_impOn').checked;if(GT.simQ==='imp'){const v=gNum($('gf_imp').value),br=t.o==='livre'?(simLivreCalc(Object.assign({},t,{impOn:false}))||{}).bruto:(+t.vPeso||0)*(+t.vRc||0)/1500*(+t.vPr||0)*cabAtual(G.it[t.id]||{});if(br>0&&ok(v)){t.impP=v/br*100;vSet($('gf_impP'),Math.round(t.impP*100)/100);}}else if(GT.simQ==='impP'||!(+t.impP>0))t.impP=gNum($('gf_impP').value)||0;
    const box=$('gf_imp').closest('.gImpBox');box.classList.toggle('off',!t.impOn);$('gf_imp').disabled=$('gf_impP').disabled=!t.impOn;}
  if(!t.cRc)t.cRc=50;const b=$('gSimBox');if(b)b.innerHTML=t.o==='livre'?simLivreRes(t):simRes(t);}
function calcSimul(){const box=$('gSimRes');if(!box)return;const c=GT.calc,peso=fn('sPeso'),rc=fn('sRc'),pr=fn('sPreco');
  clearTimeout(GT.simT);GT.simT=setTimeout(()=>{const l=G.it[c.uid];if(!l||(typeof bloqueado==='function'&&modoVer))return;const np=pr>0?pr:null,nr=rc>0?rc:null;
    if((l.simPreco||null)!==np||(l.rcPrev||null)!==nr){const x=JSON.parse(JSON.stringify(l));x.simPreco=np;x.rcPrev=nr;gPut(x);}},900);
  if(!(peso>0&&rc>0&&pr>0)){box.innerHTML='<p class="note">Coloque o preço da @ para ver o resultado estimado com os animais que estão no lote. O preço e o rendimento ficam guardados no lote (Estimativa de venda) e aparecem na lista de lotes.</p>';return;}
  const arr=c.cab*peso*rc/100/15,rec=arr*pr+c.receita,lucro=rec-c.custo;
  const arrProd=c.arrV+arr-(c.cabV+c.cab)*c.pesoE/30,ganho=c.ganhoV+c.cab*(peso-c.pesoE);
  box.innerHTML=`<div class="gHero ${lucro>=0?'pos':'neg'}"><small>${lucro>=0?'Lucro estimado':'Prejuízo estimado'}</small><b>${rs(lucro)}</b><span>${rs(lucro/c.cabE)} por cabeça</span></div>
    <div class="stat gStat2">${st('@ por cabeça',nf(peso*rc/100/15,2))}${st('Receita estimada',rs(rec))}${st('Custo da @ produzida',rs(c.prod/arrProd))}${st('Conversão alimentar',nf(c.ms/ganho,2))}</div>`;}
function textoRel(){const r=GT.relRes||[];return r.map(([a,b],i)=>i===0?`*${b}*`:`${a}: ${b}`).join('\n');}

/* ---------- leitura de cocho ---------- */
const idLeit=(dia,c)=>'lc-'+dia+'-'+chave(c);
/* v551: fornecido antes da leitura de cocho do dia → registra sem previsto (prev 0); o previsto de ontem só serve de guia */
let prevRegCache={k:'',set:null,res:null};   /* v556: decide uma vez na abertura do fornecimento (quem está sem leitura fica sem previsto até fechar esse fornecimento); fora do fornecimento, só refaz quando os dados mudam (G_VER) */
window.prevRegistro=(c,pv,dia)=>{try{dia=dia||hojeKey();if(dia!==hojeKey()||!gOk())return pv;const f=typeof S!=='undefined'&&S&&S.forn,k=f&&f.ativo&&f.dia===dia?'F'+f.ts0:dia+'|'+G_VER;
  if(prevRegCache.k!==k||!prevRegCache.set)prevRegCache={k,set:new Set(cochoCurrais(dia)),res:new Map()};if(!prevRegCache.set.has(c))return pv;
  if(!prevRegCache.res.has(c)){const x=G.it[idLeit(dia,c)];prevRegCache.res.set(c,!(x&&!x.del));}return prevRegCache.res.get(c)?0:pv;}catch(e){return pv;}};
function cochoCurrais(dia){const set=new Set();const A=gTodos('lote').filter(l=>cabPres(l,dia)>0);A.forEach(l=>set.add(curralEm(l,dia)));
  return [...set].filter(Boolean).sort(alfa);}
const prevTotal=c=>Object.values(S.prev||{}).reduce((a,m)=>a+(typeof m[c]==='number'?m[c]:0),0);
const notaTxt=n=>n==null||n===''?'IMS':(n>0?'+':'')+nf(n,0);   // leitura só por % IMS (sem nota)
/* % digitado (quadro livre): vira nota — além do % da nota +4 = +5; abaixo do −4 = −5; no meio, a nota de % mais perto */
function notaLivDe(p){p=+p||0;const N=((typeof gCfg==='function'&&gCfg().notas)||[]).filter(o=>ok(+o.p));if(!N.length)return p>0?5:p<0?-5:0;
  const mx=Math.max(...N.map(o=>+o.p)),mn=Math.min(...N.map(o=>+o.p));if(p>mx)return 5;if(p<mn)return -5;
  return N.reduce((a,o)=>Math.abs(+o.p-p)<Math.abs(+a.p-p)?o:a).n;}
const notaEf=x=>x&&x.pctLiv&&x.nota==null?Object.assign({},x,{nota:notaLivDe(x.pct)}):x;
const notaLt=x=>x&&x.semTrato?'0 kg':x&&x.pctLiv&&x.nota==null?notaTxt(notaLivDe(x.pct)):notaTxt(x&&x.nota);   // leitura salva com 0 kg = sem trato no dia
/* notas em duas linhas: em cima 0, +1, +2… ; embaixo −1, −2… (cada uma debaixo da sua positiva) */
function gradeNotas(notas,nota,c,pp,trv){const cima=notas.filter(x=>x.n>=0).sort((a,b)=>a.n-b.n),baixo=notas.filter(x=>x.n<0).sort((a,b)=>b.n-a.n);
  const tem0=cima.length&&cima[0].n===0,cols=Math.max(cima.length,baixo.length+(tem0?1:0),1);
  const bt=x=>`<button class="${x.n===nota?'sel':''} ${x.p>0?'mais':x.p<0?'menos':''}" data-g="nota" data-c="${esc(c)}" data-n="${x.n}" title="${esc(x.t)}">${notaTxt(x.n)}<small>${x.p>0?'+':''}${nf(x.p,0)}%</small></button>`;
  /* o 0 ocupa a 1ª coluna nas duas linhas e fica no meio, na altura entre positivos e negativos */
  const z=tem0?bt(cima[0]).replace('<button class="','<button style="grid-column:1;grid-row:1 / span 2;align-self:center" class="gZero '):'',pos=tem0?cima.slice(1):cima;
  /* v525: último quadrado de cada linha: digita o % livre (em cima aumenta, embaixo diminui) */
  const n1=cols-(tem0?1:0),inp=(sg)=>{const v=pp!=null&&(sg>0?pp>0:pp<0)?nf(Math.abs(pp),0):'';return `<label class="gPLiv ${sg>0?'mais':'menos'}${v?' sel':''}"><input class="cell num" inputmode="none" readonly data-tecg="${sg>0?'pmais':'pmenos'}" data-pc="${esc(c)}"${trv?' data-trava="1"':''} value="${v?(sg>0?'+':'−')+v:''}" placeholder="${sg>0?'+':'−'} %"><small>${sg>0?'aumentar':'diminuir'}</small></label>`;};
  return `<div class="gNotas" style="grid-template-columns:repeat(${cols+1},1fr)">${z}${pos.map(bt).join('')}${'<span></span>'.repeat(Math.max(0,n1-pos.length))}${inp(1)}${baixo.map(bt).join('')}${'<span></span>'.repeat(Math.max(0,n1-baixo.length))}${inp(-1)}</div>`;}
/* leitura: hoje edita; amanhã libera quando o trato de hoje terminar; leituras antigas não mudam */
function leitPode(dia){const hj=hojeKey();if(dia===hj)return {ok:true};
  if(dia===somaDias(hj,1)){if(window.prevApi&&prevApi.diaFinalizado(hj))return {ok:true};const lb=G.it['libleit_'+hj];if(lb&&!lb.del)return {ok:true};
    const F=window.prevApi&&prevApi.faltaDia?prevApi.faltaDia(hj):[],por={};F.forEach(x=>(por[x.trato]=por[x.trato]||[]).push(x.curral));
    return {ok:false,lib:true,falta:Object.keys(por).map(k=>`Trato ${k}: ${por[k].join(', ')}`),msg:'A leitura de amanhã libera quando o trato de hoje terminar (todos os tratos registrados).'};}
  if(dia<hj)return {ok:false,msg:'Leitura de dia que já passou: só consulta, não muda.',ver:true};
  return {ok:false,msg:'Só dá para fazer a leitura de hoje ou de amanhã.'};}
/* liberar a leitura de amanhã mesmo com curral sem registro hoje (vale para todos os aparelhos, só para o dia) */
async function libLeitura(){const hj=hojeKey(),F=window.prevApi&&prevApi.faltaDia?prevApi.faltaDia(hj):[];
  if(!await pedirSenhaAcao('Senha para liberar a leitura'))return;
  if(F.length&&!confirm(`Liberar a leitura de amanhã sem registrar:\n${F.map(x=>`• Trato ${x.trato} · ${x.curral}`).join('\n')}\n\nEsses tratos continuam podendo ser registrados depois.`))return;
  gPut({uid:'libleit_'+hj,tipo:'libleit',dia:hj,falta:F.map(x=>x.trato+'|'+x.curral),ts0:Date.now()});toast('Leitura de amanhã liberada');gRender();}
/* ordem da leitura: Alfabética (confinamento primeiro, depois pasto) ou Sequência do trato (Ordem de trato) */
const CO_ORD_OPS=[['A','Alfabética'],['S','Sequência do trato']];
function coOrdAtual(){if(!GT.coOrd){try{GT.coOrd=localStorage.getItem('fjkCoOrd')||'A';}catch(e){GT.coOrd='A';}}return GT.coOrd==='S'?'S':'A';}
function coOrdena(L){const o=coOrdAtual();if(o==='S'){const cad=S.cadastro||[],ix=c=>{const i=cad.indexOf(c);return i<0?9999:i;};return L.slice().sort((a,b)=>ix(a)-ix(b)||alfa(a,b));}
  return L.slice().sort((a,b)=>(linhaDe(a)==='P'?1:0)-(linhaDe(b)==='P'?1:0)||alfa(a,b));}
function coOrdSet(v){document.querySelectorAll('#gBox .gCocho').forEach(el=>{const i=el.querySelector('input[data-kg]'),c=el.dataset.c;if(i&&GT.sel&&GT.sel[c]&&i.value)GT.sel[c].kg=gNum(i.value);});GT.coOrd=v==='S'?'S':'A';try{localStorage.setItem('fjkCoOrd',GT.coOrd);}catch(e){}gRender();}
document.addEventListener('click',e=>{const b=e.target.closest('#gBox [data-g="coOrdP"]');if(!b)return;e.preventDefault();e.stopPropagation();const L=CO_ORD_OPS.map(o=>o[0]),i=L.indexOf(coOrdAtual());coOrdSet(L[Math.max(0,Math.min(L.length-1,i+(+b.dataset.n)))]);},true);
document.addEventListener('change',e=>{const t=e.target;if(t&&t.matches&&t.matches('#gBox select[data-coosel]'))coOrdSet(t.value);});
function tCocho(t){
  const lc=GT.coLoc||'T',dia=t.dia||hojeKey(),ont=somaDias(dia,-1),ix=gIndice(),cfg=gCfg(),CsT=cochoCurrais(dia).filter(c=>typeof curralAtivo!=='function'||curralAtivo(c,dia)),Cs=coOrdena(CsT.filter(c=>lc==='T'||linhaDe(c)===lc)),hoje=dia===hojeKey(),pode=leitPode(dia),amanha=dia===somaDias(hojeKey(),1);
  const notas=cfg.notas.slice().sort((a,b)=>a.n-b.n);
  GT.dia=dia;GT.sel=GT.sel||{};
  const rows=Cs.map(c=>{const L=gTodos('lote').filter(l=>curralEm(l,dia)===c&&cabPres(l,dia)>0);
    const hC=d=>histCur(c,d,dia,ix),ontem=hC(ont).kg,pt=prevTotal(c),cab=L.reduce((a,l)=>a+cabPres(l,dia),0);
    let base=ontem,orig=dia===hojeKey()?'realizado ontem':ont===hojeKey()?'realizado de hoje':'realizado do dia anterior';
    /* base escolhida à mão (o dia anterior não serve de referência): outra data, previsto ou digitada */
    const lt0=G.it[idLeit(dia,c)],bs0=(GT.base||{})[c]||(lt0&&!lt0.del&&lt0.baseM&&lt0.baseM!=='ontem'?{m:lt0.baseM,d:lt0.baseDia,kg:lt0.base}:null),bs=bs0&&bs0.m!=='ontem'?bs0:null;
    if(bs&&bs.m==='dia'&&bs.d){base=hC(bs.d).kg;orig='realizado de '+diaBR(bs.d).slice(0,5);}
    else if(bs&&bs.m==='prev'){base=window.prevApi?(prevApi.totalDia||prevApi.totalCurral)(c,prevApi.prevDoDia(ont),ont):0;orig='previsto de '+(ont===hojeKey()?'hoje':diaBR(ont).slice(0,5));}
    else if(bs&&bs.m==='kg'&&ok(bs.kg)){base=+bs.kg;orig='base digitada';}
    /* sem trato no dia anterior: a base é o realizado do primeiro dia anterior que teve trato */
    let dBase=ont;if(!bs&&!ontem){for(let i=2;i<=30;i++){const d=somaDias(dia,-i),v=hC(d).kg;if(v){base=v;dBase=d;orig=`realizado de ${diaBR(d).slice(0,5)}, último dia com trato`;break;}}}
    const bm=bs?bs.m:'ontem';
    /* MS da ração mudou entre o dia da base e o dia da leitura: a base (kg de matéria natural) é convertida para dar a mesma matéria seca */
    /* base de um dia real (ontem ou data escolhida): mantém o MESMO % IMS daquele dia com os animais de hoje — peso projetado, cabeças e MS da ração de hoje.
       Assim a nota 0 = mesmo % IMS (o kg sobe um pouco porque o gado ganhou peso) e as notas ±% mexem no % IMS. Sem dados para o % → mesma matéria seca (fator de MS). */
    let msFator=1,msMS=1;{const dB_=bm==='kg'?null:bm==='dia'&&bs?bs.d:dBase,real=bm!=='prev';try{const fm=dB_?fatorMS(c,dB_,dia):1;if(ok(fm))msMS=fm;}catch(e){}   /* v566: fator só da MS (separado do ajuste pelo peso de hoje) */
      const biB=dB_&&real?histCur(c,dB_,dia).bi:null,biH=dB_?baseIms(c,dia):null,fI=biB>0&&biH>0?biH/biB:NaN;
      if(base&&ok(fI)&&Math.abs(fI-1)>0.0005){base=base*fI;msFator=fI;   /* sem arredondar a base: só o kg final é arredondado → a nota dá a % exata (−3% = −3,0%) */orig+=` · mesmo % IMS (${pc(base/biH,2)}) com o peso de hoje`;}
      else if(base&&!ok(fI)){const fx=dB_?fatorMS(c,dB_,dia):1;if(ok(fx)&&Math.abs(fx-1)>0.0005){const a=msRacCurral(c,dB_),b=msRacCurral(c,dia);base=Math.round(base*fx);msFator=fx;orig+=` · ajustado pela MS da ração ${pc(a,1)} → ${pc(b,1)}`;}}}
    const chips=[1,2,3].map(i=>{const d=somaDias(dia,-i),v=hC(d).kg;return `<button type="button" class="mini${bm==='dia'&&bs&&bs.d===d?' sel':''}" data-g="baseDia" data-c="${esc(c)}" data-d="${d}"${v?'':' disabled'}>${diaBR(d).slice(0,5)}<small>${v?nf(v)+' kg':'sem trato'}</small></button>`;}).join('');
    const opB=(m,txt)=>`<button type="button" class="gBaseBt${bm===m?' sel':''}" data-g="baseM" data-c="${esc(c)}" data-m="${m}">${txt}</button>`;
    if(!base&&!bs&&pt){base=pt;orig='previsto atual';}
    if(!base&&!bs){base=Math.round(sugLoteNovo(c,dia));orig=`sugestão ${nf(pvSug(c),1)}% PV`;}
    if(lt0&&!lt0.del&&ok(+lt0.base)&&leitTravada(dia,c)){base=+lt0.base;orig='usada na leitura';}
    const lt=G.it[idLeit(dia,c)];
    /* leitura já salva pela nota (sem kg digitado à mão): recalcula o kg com a base de agora (mesmo % IMS com o peso de hoje) em vez de repetir o kg antigo */
    const ltAuto=lt&&!lt.del&&lt.nota!=null&&!(+lt.ims>0)&&!lt.semTrato&&!(Array.isArray(lt.split)&&lt.split.length)&&(!lt.baseM||lt.baseM==='ontem'||lt.baseM==='dia')&&!leitTravada(dia,c)&&ok(+lt.base)&&+lt.base>0&&Math.abs(+lt.novo-(+lt.base)*(1+(+lt.pct||0)/100))<=10;
    const sel=GT.sel[c]||(lt&&!lt.del?(lt.pctLiv&&lt.nota==null?{n:null,pp:+lt.pct,kg:leitTravada(dia,c)?lt.novo:undefined}:ltAuto?{n:lt.nota}:{n:lt.nota,kg:lt.novo,ims:lt.ims}):null);
    const nota=sel&&sel.n!=null?sel.n:null,cn=notas.find(x=>x.n===nota)||(sel&&sel.n==null&&sel.pp!=null&&ok(+sel.pp)?{n:null,p:+sel.pp,liv:true}:null);
    const sug=cn?arred(base*(1+cn.p/100),cfg.arred,cn.p<0?-1:1):null,kg=sel&&ok(sel.kg)?sel.kg:sug;
    const ant=[3,2,1].map(i=>{const x=hC(somaDias(dia,-i)).lx;return x?notaLt(x):'·';}).join('  ');
    const pvT=L.reduce((a,l)=>a+cabPres(l,dia)*pesoEm(l,dia),0),msF=(()=>{let w=0,t=0;L.forEach(l=>{const r=racaoEm(l,dia),cp=r&&compRacao(r,dia);if(cp){w+=cabPres(l,dia);t+=cabPres(l,dia)*cp.ms/100;}});return w?t/w:NaN;})();
    /* IMS de ontem: com a MS e o peso do PRÓPRIO dia de ontem (MS alterada depois do trato só vale a partir do dia seguinte) */
    const pvO=L.reduce((a,l)=>a+cabPres(l,ont)*pesoEm(l,ont),0),msO=(()=>{let w=0,t=0;L.forEach(l=>{const r=racaoEm(l,ont),cp=r&&compRacao(r,ont);if(cp){w+=cabPres(l,ont);t+=cabPres(l,ont)*cp.ms/100;}});return w?t/w:NaN;})();
    const imsOnt=ontem&&pvO&&ok(msO)?ontem*msO/pvO*100:NaN;
    const baseOp=`<details class="gBaseOp"${bs?' open':''}><summary>Base: <b>${nf(base)} kg</b> <small>(${orig})</small> <span class="gMudarBt">✎ mudar</span></summary><div class="gBaseF">
      ${opB('ontem','Realizado do dia anterior')}${opB('prev','Previsto do dia anterior')}${opB('dia','Igual ao trato de uma data')}
      ${bm==='dia'?`<div class="gBaseChips">${chips}</div>`:''}</div></details>`;
    const trv=leitTravada(dia,c);if(trv&&GT.sel)delete GT.sel[c];
    /* últimos 3 dias: leitura, kg/dia e % IMS de cada dia · tocar repete a matéria seca daquele dia */
    const podeRep=pode.ok&&!trv,repD=sel&&sel.rep;
    const ult3=`<div class="gUlt3">${[3,2,1].map(i=>{const d=somaDias(dia,-i),h=hC(d),lx=h.lx,kgd=h.kg,bi=h.bi,im=kgd&&bi?kgd/bi:NaN;
      const cn_=lx&&lx.nota!=null?notas.find(o=>o.n===+lx.nota):null,[bg,fg]=['#eceff1','#11253d'];   /* histórico dos 3 dias: sempre cinza; o escolhido ganha a borda preta e a nota aproximada fica verde embaixo */
      return `<button type="button" class="gU3${repD===d?' sel':''}" style="background:${bg};color:${fg}"${podeRep&&kgd?` data-g="repDia" data-c="${esc(c)}" data-d="${d}"`:' disabled'}><small>${diaBR(d).slice(0,5)}</small><b class="gU3P">${ok(im)?pc(im,2):'—'}</b><i>${kgd?nf(kgd)+' kg':lx&&lx.semTrato?'0 kg':'sem trato'}</i></button>`;}).join('')}</div>`;
    /* ＋ ao lado dos 3 dias: abre na própria tela o gráfico dos últimos 7 dias (nota, kg e % IMS de cada dia) */
    const grOn=true;   /* gráfico dos 7 dias sempre aberto na leitura (sem os 3 quadradinhos e sem o ＋) */
    const ult3L=`<div class="gUlt3Lin">${ult3}<button type="button" class="gCoGrafMais${grOn?' sel':''}" data-g="coGraf" data-c="${esc(c)}" aria-label="${grOn?'Fechar gráfico':'Gráfico dos últimos 7 dias'}">${grOn?'−':'＋'}</button></div>`;
    const graf7=grOn?(()=>{
      /* já tem a leitura do dia da tela: ele entra como último dia, com o PREVISTO (kg da leitura); depois que o dia acaba, passa a mostrar o realizado */
      /* nota marcada agora (ainda sem salvar) já mostra o previsto do dia; mudou a nota, a barra azul acompanha */
      /* % IMS do previsto pela nota = % IMS da base × (1 + %nota), sem o arredondamento do kg (curral pequeno: 1 kg pesa mais) */
      const biHj=baseIms(c,dia),imsNota=cn&&!(sel&&ok(sel.kg))&&base>0&&biHj>0?base*(1+cn.p/100)/biHj:null;
      const ltD=sel&&(sel.n!=null||sel.ims>0||sel.pp!=null)&&ok(kg)&&kg>0?{novo:kg,nota:sel.n,ims:sel.ims>0?+sel.ims:imsNota}:lt&&!lt.del?lt:null,comHj=!!ltD,ds=[];for(let i=comHj?6:7;i>=(comHj?0:1);i--)ds.push(somaDias(dia,-i));
      const D=ds.map(d=>{const h=hC(d),lx=h.lx,bi=h.bi;
        if(d===dia&&ltD&&dia>=hojeKey()){const kp=+ltD.novo||0;return {d,ms:h.ms,nota:notaEf(ltD).nota!=null?+notaEf(ltD).nota:null,kg:kp,ims:ltD.ims>0?+ltD.ims:(kp&&bi?kp/bi:NaN),prev:true};}
        const kgd=h.kg;return {d,ms:h.ms,nota:lx&&notaEf(lx).nota!=null?+notaEf(lx).nota:null,kg:kgd,ims:kgd&&bi?kgd/bi:NaN};});
      /* altura da barra = % IMS (progressão da matéria seca), não o kg: menor % do período = 45%, maior = 100% */
      const IM=D.filter(x=>x.kg&&ok(x.ims)).map(x=>x.ims),imMin=IM.length?Math.min(...IM):0,imMax=IM.length?Math.max(...IM):0,mx=Math.max(1,...D.map(x=>x.kg));
      /* variação do consumo de MS de um dia para o outro (relativa, como os botões +3%/+6%): a 1ª barra compara com o dia anterior a ela */
      /* variação = consumo de MATÉRIA SECA em kg (kg do trato × MS da dieta), não a % IMS: mesmo kg e mesma MS = 0% (a % IMS cai sozinha porque o peso projetado sobe) */
      /* variação do % IMS de um dia para o outro (com a nota 0 o % IMS se mantém → 0%) */
      const ims0=(()=>{const h=hC(somaDias(ds[0],-1));return h.kg&&h.bi?h.kg/h.bi:NaN;})();
      const r2=v=>Math.round(v*100)/100;   /* compara a % IMS como aparece na tela (2 casas): 2,75% → 2,75% = 0% */
      D.forEach((x,i)=>{const a=i?D[i-1].ims:ims0;x.var=x.kg&&ok(x.ims)&&ok(a)&&a>0?(r2(x.ims)===r2(a)?0:(x.ims/a-1)*100):NaN;   /* igual na tela = 0,0%; senão a variação exata (nota −1 = −3,0%) */});
      const varTxt=v=>!ok(v)?'':Math.abs(v)<0.05?'<i class="gCoG7Var eq">0,0%</i>':`<i class="gCoG7Var ${v>0?'up':'dn'}">${v>0?'▲ +':'▼ '}${v.toFixed(1).replace('.',',')}%</i>`;
      const alt=x=>ok(x.ims)&&imMax>0?(imMax>imMin?Math.round(55+(x.ims-imMin)/(imMax-imMin)*45):100):Math.max(55,Math.round(x.kg/mx*100));
      return `<div class="gCoG7"><div class="gCoG7Tit">Últimos 7 dias · kg e % IMS</div><div class="gCoG7Bars" style="padding-top:${(()=>{   /* só o espaço que o ▲/▼ e o "previsto" da barra mais alta precisam (área de 175px) */
          let p=2;D.forEach(x=>{if(!x.kg)return;const fol=(100-alt(x))/100*175,need=(ok(x.var)?14:0)+(x.prev?13:0);p=Math.max(p,need-fol+2);});return Math.round(p);})()}px!important">${D.map(x=>{const h=x.kg?alt(x):0,cl=x.nota==null?'':x.nota>0?' pos':x.nota<0?' neg':' zero';
        const rp=podeRep&&x.kg&&!x.prev&&x.d!==dia;   /* tocar na barra repete a matéria seca daquele dia (igual aos 3 quadradinhos) */
        return `<div class="gCoG7Col${rp?' rep':''}${repD===x.d?' sel':''}"${rp?` data-g="repDia" data-c="${esc(c)}" data-d="${x.d}" role="button"`:''}><div class="gCoG7Area">${x.kg&&ok(x.var)?`<span class="gCoG7VarW" style="bottom:calc(${h}% + 3px)">${varTxt(x.var)}</span>`:''}${x.prev?`<small class="gCoG7Pv" style="bottom:calc(${x.kg?h:100}% + ${ok(x.var)?17:2}px)">previsto</small>`:''}<div class="gCoG7Bar${x.kg?'':' vazio'}${x.prev?' gCoG7Prev':''}" style="height:${x.kg?h:100}%">${x.kg?`<div class="gCoBx gCoBxIms"><small>IMS</small><b>${ok(x.ims)?pc(x.ims,2):'—'}</b></div><div class="gCoBx gCoBxKg"><small>KG</small><b>${nf(x.kg)}</b></div>`:'<span>sem<br>trato</span>'}</div></div><small>${diaBR(x.d).slice(0,5)}</small></div>`;}).join('')}</div>
        </div>`;})():'';
    if(trv&&!(lt&&!lt.del))return `<div class="gCochoMin gCoTrav" data-c="${esc(c)}">${seloCurral(c)}<span><b>Sem leitura</b><small>🔒 já teve trato neste dia · a leitura não pode ser feita</small></span></div>`;
    if(lt&&!lt.del&&!(GT.coAberto||{})[c])return `<button class="gCochoMin${trv?' gCoTrav':''}" data-g="coAbre" data-c="${esc(c)}">${seloCurral(c)}<span><b>${lt.semTrato?'Sem trato neste dia':''}${lt.nota!=null?'Nota '+notaTxt(lt.nota):''}${lt.ims>0?(lt.nota!=null?' · ':'')+'IMS '+pc(+lt.ims,2):''}</b>${ok(+lt.novo)?nf(+lt.novo)+' kg':'—'}<small>${trv?'✓ feita · 🔒 já teve trato · toque para ver':'✓ feita · toque para alterar'}</small></span><em class="gMinBase">${(()=>{const h=lt.hora||(lt.ts?new Date(+lt.ts).toTimeString().slice(0,5):'');return h?`<i class="gMinHora">🕒 ${esc(h)}</i>`:'';})()}</em></button>`;  // feita: fica recolhida
    return `<div class="gCocho${lt&&!lt.del?' feito':''}${trv?' gCoRO':''}" data-c="${esc(c)}" data-base="${base}" data-msf="${msFator}" data-msms="${msMS}">
      <div class="gCoTopo">${seloCurral(c)}<div><span>${(()=>{const pm=cab?L.reduce((a,l)=>a+cabPres(l,dia)*pesoEm(l,dia),0)/cab:NaN,cats=[...new Set(L.map(l=>catNorm(l.cat)||l.nome).filter(Boolean))].join(', '),rcs=[...new Set(L.map(l=>l.raca).filter(Boolean))].join(', ');
      /* quantidade · categoria · raça · peso projetado */
      /* padrão em 2 linhas: 1ª quantidade e categoria · 2ª raça e peso projetado */
      const l1=[cab?`${nf(cab)} cab`:'',cats?esc(cats):''].filter(Boolean).join(' · '),l2=[rcs?esc(rcs):'',ok(pm)&&pm>0?nf(pm)+' kg proj.':''].filter(Boolean).join(' · ');
      return `<b class="gCoL1">${l1}</b>${l2?`<span class="gCoL2">${l2}</span>`:''}`;})()}</span></div>${lt&&!lt.del&&(GT.coAberto||{})[c]?`<button type="button" class="mini gCoFecha" data-g="coFecha" data-c="${esc(c)}" aria-label="Recolher">▲</button>`:''}</div>${graf7}
      ${trv?'<p class="gCoROtxt">🔒 Trato feito neste dia: não pode alterar.</p>':''}
      ${gradeNotas(notas,nota,c,sel&&sel.pp!=null?+sel.pp:null,trv)}
      <div class="gCoNovo"><b class="gCoPct">% IMS</b><input class="cell num gCoImsIn" inputmode="none" readonly data-tecg="ims" data-ims="${esc(c)}"${trv?' data-trava="1"':''} value="${sel&&sel.ims>0?nf(+sel.ims,2):''}" placeholder="${(()=>{const q=ok(kg)&&window.gImsDe?gImsDe(c,dia,kg):null;return q?nf(q,2):'%';})()}"><input class="cell num" inputmode="none" readonly data-tecg="kg" data-kg="${esc(c)}" value="${kg!=null?kg:''}" placeholder="kg/dia"${trv?' data-trava="1"':''}>${pode.ok&&!trv&&coTrN(c)>1?`<button type="button" class="gCoTrBt${GT.coTr&&GT.coTr[c]?' on':''}" data-g="coTratos" data-c="${esc(c)}" aria-label="Dividir entre os tratos"><svg width="26" height="26" viewBox="0 0 30 30" fill="none" stroke="#2e6b2f" stroke-width="2.6" stroke-linecap="round" aria-hidden="true" style="vertical-align:middle"><g fill="#2e6b2f" stroke="none" font-size="8" font-weight="800" font-family="system-ui,sans-serif"><text x="3" y="10.5">1</text><text x="3" y="18.5">2</text><text x="3" y="26.5">3</text></g><line x1="11" y1="8" x2="27" y2="8"/><line x1="11" y1="16" x2="22" y2="16"/><line x1="11" y1="24" x2="18" y2="24"/></svg></button>`:''}${pode.ok&&!trv?`<button type="button" class="gCoSalva" data-g="salvaCocho1" data-c="${esc(c)}" aria-label="Salvar este curral">💾</button>`:''}</div>${pode.ok&&!trv&&GT.coTr&&GT.coTr[c]?coTrHTML(c,kg):''}</div>`;}).join('');
  return `<section class="panel"><h2 class="gH2Bt"><span>Leitura de cocho</span>${rows&&pode.ok?'<button type="button" class="gSalvaTop" data-g="salvaCocho">💾 Salvar leitura de cocho</button>':''}</h2>
    ${navData('gCoDia',dia,'')}
    ${typeof selSetas==='function'&&window.LOC_OPS?`<div class="gCoLocNav">${selSetas('Local',LOC_OPS,Math.max(0,LOC_OPS.findIndex(o=>o[0]===lc)),'data-g="coLocP" data-n','data-colsel')}</div>`:locBotoes('coLoc',lc)}${typeof selSetas==='function'?`<div class="gCoLocNav">${selSetas('Ordem',CO_ORD_OPS,Math.max(0,CO_ORD_OPS.findIndex(o=>o[0]===coOrdAtual())),'data-g="coOrdP" data-n','data-coosel')}</div>`:''}
    <div class="gCoGrafRow"><button class="verde gCoGrafBt" data-g="ir" data-t="cochoGraf" data-o="nota">📈 Gráfico de notas</button><button class="verde gCoGrafBt" data-g="ir" data-t="cochoGraf" data-o="ims">📈 Gráfico de %IMS</button></div>
    <details class="gLeg"><summary class="note">Ver as notas</summary>${notas.map(x=>`<p class="note"><b>${notaTxt(x.n)}</b> — ${esc(x.t)}: ${x.p>0?'+':''}${nf(x.p,0)}%</p>`).join('')}<p class="note">Para mudar as notas: Config.</p></details>
    ${pode.ok?'':`<p class="aviso">${esc(pode.msg)}${pode.falta&&pode.falta.length?`<br><b>Ainda sem registro hoje:</b><br>${pode.falta.map(esc).join('<br>')}`:''}</p>
      ${pode.lib?`<p class="note">Se algum desses currais não vai ser tratado hoje (ex.: pasto, curral vazio), libere a leitura assim mesmo.</p><button class="lima" data-g="libLeit">🔓 Liberar a leitura de amanhã</button>`:''}`}
    <div class="${pode.ok?'':'gLeitTrava'}">${rows||'<p class="note">Nenhum lote ativo nesta data. Cadastre os lotes primeiro.</p>'}</div>
    ${rows&&pode.ok?`<button class="primary" data-g="salvaCocho">💾 Salvar leitura de cocho</button>
    <p class="note">O total do dia de cada curral (realizado de ontem ± a nota) é dividido nos tratos pela quantidade de tratos do curral e pela divisão em % do Config.${amanha?' O previsto de amanhã fica guardado e passa a valer quando virar o dia.':''}</p>`:''}
</section>`;
}
/* leitura travada: o curral já recebeu trato no dia da leitura (não pode mudar o previsto do dia no meio) */
const leitTravada=(dia,c)=>(typeof HIST!=='undefined'?HIST:[]).some(r=>r.dia===dia&&nAt(r.curral)===c);
/* ---------- Conferência da batida (Config › Balança): batida + trato que veio depois, com os saltos da balança ---------- */
function confBatDados(dia){const H=(typeof HIST!=='undefined'?HIST:[]).filter(r=>r.dia===dia).slice().sort((a,b)=>(a.ts||0)-(b.ts||0));
  const tsH=(h)=>{const [x,y]=String(h||'0:0').split(':').map(Number);const [Y,M,D]=dia.split('-').map(Number);return new Date(Y,M-1,D,x||0,y||0).getTime();};
  const B=gTodos('carga').filter(c=>c.dia===dia).map(c=>({c,ts:+c.ts0||tsH(c.hora)})).sort((a,b)=>a.ts-b.ts);
  const loc=c=>typeof linhaDe==='function'?linhaDe(c):'';const G_=[];
  B.forEach((b,i)=>{const lc=b.c.local||'',prox=B.slice(i+1).find(x=>(x.c.local||'')===lc||!lc||!(x.c.local));
    G_.push({b:b.c,ts:b.ts,regs:H.filter(r=>(!lc||loc(r.curral)===lc)&&(r.ts||0)>=b.ts&&(!prox||(r.ts||0)<prox.ts))});});
  const usados=new Set(G_.flatMap(g=>g.regs.map(r=>r.uid)));const sobra=H.filter(r=>!usados.has(r.uid));
  if(sobra.length)G_.push({b:null,ts:sobra[0].ts||0,regs:sobra});G_.sort((a,b)=>a.ts-b.ts);
  const Z=G_.map(g=>{const its=(g.b&&g.b.itens||[]).map(x=>Array.isArray(x)?{nome:x[0],prev:+x[1],real:+x[2],ini:null,fim:null,hora:''}:{nome:x.nome+(x.man?' (manual)':''),prev:+x.prev,real:ok(+x.real)?+x.real:null,ini:ok(+x.ini)?+x.ini:null,fim:ok(+x.fim)?+x.fim:null,hora:x.hora&&x.hora!=='manual'?x.hora:'',ts:x.hora&&x.hora!=='manual'?tsH(x.hora)+59000:null});
    its.forEach((x,i)=>{const a=its[i-1];x.salto=i&&a&&ok(a.fim)&&ok(x.ini)?x.ini-a.fim:null;});
    const fimC=[...its].reverse().find(x=>ok(x.fim)),fimCarga=fimC?fimC.fim:null;
    /* "Não fornecer" (0 kg, sem balança): não tem início/fim nem salto; o próximo curral compara com o último que foi fornecido */
    const naoF=r=>r.origem==='nao_forneceu'||(!(+r.forn)&&!(+r.ini)&&!(+r.fim));
    let antF=null,pri=true;const rs=g.regs.map(r=>{const nf=naoF(r);const ini=!nf&&ok(+r.ini)?+r.ini:null,fim=!nf&&ok(+r.fim)?+r.fim:null;
      let sal=null;if(!nf){sal=!pri?(antF&&ok(+antF.fim)&&ok(ini)?ini-(+antF.fim):null):(ok(fimCarga)&&ok(ini)?ini-fimCarga:null);antF=r;pri=false;}
      return {hora:r.hora||'',nome:r.curral+(nf?' (não fornecido)':''),curral:r.curral,naoF:nf,trato:r.trato,prev:+r.prev||0,real:+r.forn||0,ini,fim,salto:sal,ts:+r.ts||(r.hora?tsH(r.hora)+59000:null)};});
    const soma=(L,k)=>L.reduce((a,x)=>a+(ok(x[k])?x[k]:0),0);
    const sProd=soma(its,'salto'),rF=rs.filter(x=>!x.naoF),s1=rF.length&&ok(rF[0].salto)?rF[0].salto:0,sCur=soma(rF.slice(1),'salto'),ult=[...rs].reverse().find(x=>ok(x.fim));
    return {b:g.b,ts:g.ts,its,rs,ini0:its[0]&&ok(its[0].ini)?its[0].ini:null,carregado:soma(its,'real'),fimCarga,ini1:rF[0]?rF[0].ini:null,s1,sProd,sCur,fornecido:soma(rs,'real'),
      prevForn:soma(rs,'prev'),fimFinal:ult?ult.fim:null,apareceu:sProd+s1+sCur,tratos:[...new Set(rs.map(r=>r.trato))].sort(),lc:g.b?(g.b.local||''):(g.regs[0]?loc(g.regs[0].curral):'')};});
  /* salto entre o fim do último curral (do vagão anterior) e o começo desta batida */
  Z.forEach((g,i)=>{g.sAnt=null;g.antTxt='';if(!g.b||!g.its.length||!ok(g.ini0))return;
    /* o "último" é o que o MESMO vagão (mesmo aparelho) fez antes, seja no Confinamento ou no Pasto (antes só olhava o mesmo local e pegava o curral da manhã) */
    const ap=x=>x&&x.uid?String(x.uid).split('-')[1]||'':'';
    for(let j=i-1;j>=0;j--){const a=Z[j];if(a.b&&ap(a.b)&&ap(g.b)&&ap(a.b)!==ap(g.b))continue;if(!a.b&&g.lc&&a.lc&&a.lc!==g.lc)continue;const u=[...a.rs].reverse().find(x=>ok(x.fim))||(!a.rs.length?[...a.its].reverse().find(x=>ok(x.fim)):null);
      if(u){g.sAnt=g.ini0-u.fim;g.antTxt=u.nome;g.its[0].salto=g.sAnt;g.apareceu+=g.sAnt;}break;}});
  /* balanço do vagão: o que já tinha + carregado − fornecido = o que DEVIA sobrar; comparado com o que a balança mostrou no fim.
     A diferença se explica pelos saltos (entre produtos, da carga ao 1º curral, entre currais) e pelo que foi registrado diferente da balança. */
  /* dois carregamentos seguidos sem fornecer entre eles (ex.: 07:47 e 08:06 para o mesmo trato) contam como um só no balanço */
  const apG=x=>x&&x.uid?String(x.uid).split('-')[1]||'':'';let pend={};
  Z.forEach(g=>{g.dev=null;g.dif=null;g.outros=null;g.junto=false;g.iniR=g.ini0;g.carR=g.carregado;g.sProdR=g.sProd;g.nCar=1;if(!g.b)return;
    const k=apG(g.b)+'|'+(g.b.local||''),a=pend[k];
    if(a&&ok(a.iniR)){g.iniR=a.iniR;g.carR=a.carR+g.carregado;g.sProdR=a.sProdR+g.sProd+(g.sAnt||0);g.nCar=a.nCar+1;a.junto=true;}
    pend[k]=g.rs.length?null:g;
    if(!ok(g.iniR)||!g.rs.length||!ok(g.fimFinal))return;
    g.dev=g.iniR+g.carR-g.fornecido;g.dif=g.fimFinal-g.dev;
    /* de onde vem a diferença: carregamento (balança subiu mais que o registrado), trajeto (carga → 1º curral e entre currais) e fornecimento (registrado ≠ o que a balança mostrou saindo) */
    g.entR=ok(g.fimCarga)?g.fimCarga-g.iniR:null;g.difCar=g.entR!=null?g.entR-g.carR:null;
    g.fornBal=g.rs.reduce((a,x)=>a+(ok(x.ini)&&ok(x.fim)?x.ini-x.fim:x.real||0),0);g.difForn=g.fornecido-g.fornBal;
    g.outros=g.dif-((g.difCar||0)+(g.s1||0)+g.sCur+g.difForn);});
  return Z;}
/* linhas do balanço (tela, foto e Excel): [texto, valor, éSalto] */
function confBalLinhas(g){const L=[];if(g.sAnt!=null)L.push([g.nCar>1?`Salto: carregamento anterior → este (${g.antTxt})`:`Salto: último (${g.antTxt}) → este carregamento`,g.sAnt,1]);
  if(g.junto){L.push(['Já estava no vagão antes de carregar',g.ini0],['+ Carregado (registrado)',g.carregado],['Balança no fim da carga',g.fimCarga],['O fornecimento foi junto com o carregamento seguinte',null]);return L.filter(x=>x[1]!=null||/seguinte/.test(x[0]));}
  L.push([(g.iniR>100?'⚠ ':'')+'Já estava no vagão antes de carregar'+(g.nCar>1?` (antes do 1º dos ${g.nCar} carregamentos)`:''),g.iniR]);if(g.b)L.push([g.nCar>1?`+ Carregado nos ${g.nCar} carregamentos (registrado)`:'+ Carregado (registrado)',g.carR]);
  if(g.dev==null){L.push(['Balança no fim da carga',g.fimCarga]);if(g.rs.length)L.push(['Fornecido (registrado)',g.fornecido],['Sobra no vagão (fim)',g.fimFinal]);return L.filter(x=>x[1]!=null);}
  L.push(['− Fornecido (registrado)',g.fornecido],['= Devia sobrar no vagão',g.dev],['Sobrou de verdade (balança no fim)',g.fimFinal]);
  if(g.difCar)L.push([`↳ carregamento: a balança subiu ${nf(g.entR)}, o registrado foi ${nf(g.carR)}`,g.difCar,1]);
  if(g.s1)L.push(['↳ trajeto: do fim da carga ao 1º curral',g.s1,1]);if(g.sCur)L.push(['↳ trajeto: entre os currais',g.sCur,1]);
  if(g.difForn)L.push([`↳ fornecimento: registrado ${nf(g.fornecido)}, a balança mostrou sair ${nf(g.fornBal)}`,g.difForn,1]);
  if(Math.abs(g.outros||0)>=5)L.push(['↳ outros',g.outros,1]);return L;}
/* resumo por carregamento (para o dia ou vários dias) */
function confResumo(dias){const R=[];dias.forEach(d=>{const Z=confBatDados(d);Z.forEach((g,i)=>{if(!g.b||g.junto)return;
  const hs=Z.filter(x=>x.b&&(x===g||(x.junto&&Z.indexOf(x)<i&&(x.b.local||'')===(g.b.local||'')))).slice(-(g.nCar||1)).map(x=>x.b.hora||'');
  const uI=[...g.its].reverse().find(x=>x.hora);
  R.push({dia:d,hora:hs[0]+(hs.length>1?` (+${hs.length-1})`:''),hIni:hs[0],hFim:(()=>{const uR=[...g.rs].reverse().find(x=>x.hora);return uR?uR.hora:(g.b.horaF||(uI?uI.hora:''));})(),noVag:ok(g.iniR)&&ok(g.carR)?g.iniR+g.carR:null,naBal:g.fimCarga,loc:g.b.local==='P'?'Pasto':g.b.local==='C'?'Conf.':'',rac:g.b.racNome||'',ini0:g.iniR,car:g.carR,forn:g.rs.length?g.fornecido:null,dev:g.dev,fim:g.rs.length?g.fimFinal:null,dif:g.dif,sProd:g.difCar,s1:g.s1,sCur:g.sCur,dForn:g.difForn});});});return R;}
/* divide o fornecimento em trechos seguidos do mesmo trato (ex.: Trato 2 e depois Trato 3 com a sobra) */
const runsT=rs=>{const o=[];rs.forEach(x=>{const u=o[o.length-1];if(u&&u[0].trato===x.trato)u.push(x);else o.push([x]);});return o;};
const sg_=v=>v==null||!ok(v)?'':(v>0?'+':'')+nf(v);
function confBatHTML(){const dia=GT.cbDia||hojeKey(),D=confBatDados(dia);
  const tab=(cab,L,ehC)=>`<div class="tablebox"><table class="gTab gCbTab"><thead><tr><th>Hora</th><th>${ehC?'Curral':'Produto'}</th><th>Prev.</th><th>Real.</th><th>Início</th><th>Final</th><th>Salto</th></tr></thead><tbody>${L.map(x=>`<tr><td>${esc(x.hora||'')}</td><td class="c">${esc(x.nome)}${ehC&&x.trato?` <small>T${x.trato}</small>`:''}</td><td>${ok(x.prev)?nf(x.prev):''}</td><td><b>${ok(x.real)?nf(x.real):'—'}</b></td><td>${ok(x.ini)?nf(x.ini):'—'}</td><td>${ok(x.fim)?nf(x.fim):'—'}</td><td class="${x.salto>0?'gCbMais':x.salto<0?'gCbMenos':''}">${sg_(x.salto)}</td></tr>`).join('')}</tbody></table></div>`;
  const bloco=g=>{const b=g.b,t=b?`🚜 Carregamento ${esc(b.hora||'')} · ${esc(b.racNome||'')} · ${b.local==='P'?'Pasto':b.local==='C'?'Confinamento':''}${b.avulso?' · avulsa':''}`:'Tratos sem carregamento antes (vagão já carregado)';
    const res=[...(g.sAnt!=null?[[`↳ salto do último (${esc(g.antTxt)}) → este carregamento`,g.sAnt,1]]:[]),['Balança antes de carregar',g.ini0],['Carregado (registrado)',b?g.carregado:null],['Balança no fim da carga',g.fimCarga],['Balança no 1º curral',g.ini1],['↳ diferença carga → 1º curral',g.s1,1],['Saltos entre produtos',g.sProd,1],['Saltos entre currais',g.sCur,1],['Fornecido (registrado)',g.fornecido],['Previsto dos currais',g.prevForn],['Balança no fim (sobra no vagão)',g.fimFinal]].filter(x=>x[1]!=null&&(x[2]?x[1]!==0||x[0].startsWith('↳'):true));
    return `<div class="gCbBloco"><h3 class="gSubT">${t}</h3>${b&&g.its.length?tab('',g.its,false):''}${g.rs.length?runsT(g.rs).map(L=>`<p class="note"><b>${L[0].hora||''} · Fornecimento · Trato ${L[0].trato}</b>${g.b?'':' (sem carregamento antes)'}</p>`+tab('',L,true)).join(''):'<p class="note">Nenhum trato registrado depois deste carregamento.</p>'}
      <div class="gCbRes">${res.map(x=>`<span>${x[0]}</span><b class="${x[2]?(x[1]>0?'gCbMais':x[1]<0?'gCbMenos':''):''}">${x[2]?sg_(x[1]):nf(x[1])}</b>`).join('')}
      <span><b>Balança “ganhou” sem carregar</b></span><b class="${g.apareceu>0?'gCbMais':g.apareceu<0?'gCbMenos':''}">${sg_(g.apareceu)||'0'} kg</b></div></div>`;};
  return `<section class="panel gCfgP"><h2>Conferência do carregamento</h2>
    <p class="note">Cada carregamento e o trato feito logo depois, com o peso da balança no início e no final de cada produto e curral. <b>Salto</b> = quanto a balança mudou entre o fim de um e o começo do próximo (sem carregar nem descarregar).</p>
    ${navData('gCbDia',dia,'Data')}
    ${D.length?`<div class="row compart fz3"><button class="verde" data-g="cbExp" data-o="pdf">📄 PDF</button><button class="verde" data-g="cbExp" data-o="img">🖼 Foto</button><button class="verde" data-g="cbExp" data-o="xls">📊 Excel</button></div><p class="note">${D.filter(g=>g.b).length} carregamento(s) e ${D.reduce((x,g)=>x+g.rs.length,0)} curral(is) tratados nesse dia. Os dados aparecem no PDF, na Foto e no Excel.</p>${confResumoTela(confResumo([dia]))}`:'<p class="note">Nenhum carregamento nem trato nesse dia.</p>'}
    <h3 class="gSubT">Vários dias (até a data escolhida)</h3>
    <div class="row gRelAtalhos">${[7,15,30].map(n=>`<button type="button" class="mini${(GT.cbN||7)===n?' sel':''}" data-g="cbN" data-n="${n}">${n} dias</button>`).join('')}</div>
    <p class="note"><b>Balanço do vagão</b>: uma linha por carregamento (já tinha, carregado, fornecido, devia sobrar, sobrou e a mais).</p>
    <div class="row compart fz3"><button class="verde" data-g="cbRes" data-o="pdf">📄 PDF</button><button class="verde" data-g="cbRes" data-o="img">🖼 Foto</button><button class="verde" data-g="cbRes" data-o="xls">📊 Excel</button></div>
    <p class="note"><b>Saltos da balança por curral</b>: em quais currais a balança mais sobe ou desce no trajeto, sem descarregar.</p>
    <div class="row compart fz3"><button class="verde" data-g="cbSal" data-o="pdf">📄 PDF</button><button class="verde" data-g="cbSal" data-o="img">🖼 Foto</button><button class="verde" data-g="cbSal" data-o="xls">📊 Excel</button></div>
    <p class="note"><b>Conferência dia a dia</b>: a conferência completa de cada dia (uma página por dia).</p>
    <div class="row compart fz3"><button class="verde" data-g="cbPer" data-o="pdf">📄 PDF</button><button class="verde" data-g="cbPer" data-o="img">🖼 Foto</button><button class="verde" data-g="cbPer" data-o="xls">📊 Excel</button></div>
    <p class="note">Também ficam em Gestão › Relatórios (por dia e por período).</p></section>`;}
function confResumoTela(RS){if(!RS.length)return '';const n=v=>v==null||!ok(v)?'—':nf(v);
  return `<h3 class="gSubT">Balanço do vagão · neste dia</h3><div class="tablebox"><table class="gTab gCbTab"><thead><tr><th>Início</th><th>Fim</th><th>Carregamento</th><th>Já tinha</th><th>Carreg.</th><th>No vagão</th><th>Na balança</th><th>Forn.</th><th>Devia sobrar</th><th>Sobrou</th><th>A mais</th></tr></thead><tbody>${RS.map(x=>`<tr><td>${esc(x.hora)}</td><td>${esc(x.hFim||'—')}</td><td class="c">${esc(x.loc)}<small> ${esc(x.rac)}</small></td><td class="${x.ini0>100?'gCbMais':''}">${n(x.ini0)}</td><td>${n(x.car)}</td><td>${n(x.noVag)}</td><td>${n(x.naBal)}</td><td>${n(x.forn)}</td><td>${n(x.dev)}</td><td>${n(x.fim)}</td><td class="${x.dif>=100?'gCbMais':x.dif<=-100?'gCbMenos':''}"><b>${x.dif==null?'—':sg_(x.dif)||'0'}</b></td></tr>`).join('')}</tbody></table></div>
  <p class="note"><b>Já tinha</b> = ração que estava no vagão antes de carregar (se não usar ⚖ No vagão no Carregar, ela vai a mais). <b>A mais</b> = sobrou de verdade − devia sobrar: vem da balança subindo entre os currais, da carga até o 1º curral ou de produto que entrou sem registrar. Detalhes no PDF/Foto.</p>`;}
/* balança sem sinal (registro do tablet): quando caiu, quando voltou, o peso antes de cair e o primeiro peso quando voltou */
function sinaisDia(dia){const out=[],[Y,M,D]=dia.split('-').map(Number),tms=t=>{const [h,m,x]=String(t||'0:0:0').split(':').map(Number);return new Date(Y,M-1,D,h||0,m||0,x||0).getTime();};
  gTodos('diag').filter(x=>x.dia===dia).forEach(it=>{const ap=it.aparelho||String(it.uid).split('-').pop();let ab=null;const fecha=()=>{if(ab)out.push(ab);ab=null;};
    (it.ev||[]).forEach(e=>{const ts=tms(e.t);
      if(e.tipo==='sem_peso'||e.tipo==='reconectando'){if(ab&&ab.fimTs&&ts-ab.fimTs>20000)fecha();if(!ab)ab={ap,ts,t0:e.t,antes:ok(e.peso)?+e.peso:null,depois:null,fim:'',fimTs:0,hold:e.hold};}
      else if(e.tipo==='reconectou'&&ab){ab.fim=e.t;ab.fimTs=ts;}
      else if(e.tipo==='peso_voltou'){if(!ab)ab={ap,ts,t0:e.t,antes:null};if(ab.antes==null&&ok(e.antes))ab.antes=+e.antes;ab.depois=ok(e.peso)?+e.peso:null;ab.fim=e.t;ab.fimTs=ts;fecha();}});
    fecha();});
  return out.sort((a,b)=>a.ts-b.ts);}
/* encaixa cada queda de sinal antes da linha (produto ou curral) registrada logo depois dela; o que vier depois do último fica no fim */
/* batida aberta (▶ Iniciar carregamento) que ainda não virou carregamento registrado (em andamento ou cancelada) */
function aberturasDia(dia,D){const [Y,M,Dd]=dia.split('-').map(Number),tms=t=>{const [h,m,x]=String(t||'0:0:0').split(':').map(Number);return new Date(Y,M-1,Dd,h||0,m||0,x||0).getTime();};
  const cs=D.filter(g=>g.b).map(g=>g.ts),out=[];
  gTodos('diag').filter(x=>x.dia===dia).forEach(it=>{const ap=it.aparelho||String(it.uid).split('-').pop();
    (it.ev||[]).forEach(e=>{if(e.tipo!=='batida_prev')return;const ts=tms(e.t);if(cs.some(t=>Math.abs(t-ts)<180000))return;
      if(out.some(x=>x.ap===ap&&Math.abs(x.ts-ts)<180000))return;out.push({ap,ts,t:e.t,local:e.local||'',tratos:e.tratos||[],total:e.total});});});
  return out.sort((a,b)=>a.ts-b.ts);}
function sinaisDoBloco(D,g,S,AB){const ap=x=>x&&x.uid?String(x.uid).split('-')[1]||'':'',a=ap(g.b);
  const prox=D.find(x=>x!==g&&x.ts>g.ts&&(!a||!x.b||ap(x.b)===a));
  /* a partir do momento em que abriu a próxima batida, os avisos da balança ficam nela (não no fornecimento anterior) */
  const ab=(AB||[]).find(x=>x.ts>(g.ts||0)&&(!a||x.ap===a)),lim=Math.min(prox?prox.ts:Infinity,ab?ab.ts:Infinity);
  const E=S.filter(e=>(!a||e.ap===a)&&e.ts>=(g.ts||0)&&e.ts<lim);
  const L=[...g.its,...g.rs],antes=new Map(),fim=[];
  E.forEach(e=>{const r=L.find(x=>x.ts&&x.ts>=e.ts);if(r){if(!antes.has(r))antes.set(r,[]);antes.get(r).push(e);}else fim.push(e);});
  return {antes,fim};}
function sinaisAbertura(D,a,S,AB){const ap=x=>x&&x.uid?String(x.uid).split('-')[1]||'':'';
  const prox=D.find(x=>x.ts>a.ts&&(!x.b||ap(x.b)===a.ap)),pa=AB.find(x=>x!==a&&x.ts>a.ts&&x.ap===a.ap),lim=Math.min(prox?prox.ts:Infinity,pa?pa.ts:Infinity);
  return S.filter(e=>e.ap===a.ap&&e.ts>=a.ts&&e.ts<lim);}
const abTit=a=>`${String(a.t).slice(0,5)} · Carregamento aberto${a.local==='P'?' · Pasto':a.local==='C'?' · Confinamento':''}${a.tratos&&a.tratos.length?' · Trato '+a.tratos.join(' e '):''} (ainda não finalizado)`;
const sinalTxt=e=>`Balança sem sinal ${String(e.t0).slice(0,8)}${e.fim?' → voltou '+String(e.fim).slice(0,8):''}`;
/* modo: 'blob' devolve a imagem (para juntar vários dias); 'rows' devolve as linhas do Excel */
async function confBatExp(o,diaArg,modo){const dia=diaArg||GT.cbDia||hojeKey(),D=confBatDados(dia);if(!D.length)return modo?null:toast('Nada nesse dia');
  const nome=`FJK - Conferência do carregamento - ${dB(dia).replace(/\//g,'-')}`;
  if(o==='xls'){const H=t=>({v:t,s:1}),rows=[[H('Carregamento'),H('Tipo'),H('Hora'),H('Produto / curral'),H('Trato'),H('Previsto'),H('Realizado'),H('Balança início'),H('Balança final'),H('Salto')]];
    const num=v=>ok(v)?{v,s:4}:{v:''},SS=sinaisDia(dia),AB=aberturasDia(dia,D);
    const abXls=g=>{const nx=D[D.indexOf(g)+1];AB.filter(a=>a.ts>(g?g.ts:-Infinity)&&(!nx||a.ts<nx.ts)).forEach(a=>sinaisAbertura(D,a,SS,AB).forEach(e=>rows.push([{v:String(a.t).slice(0,5)+' aberto'},{v:'Sem sinal'},{v:String(e.t0).slice(0,5)},{v:sinalTxt(e)},{v:''},{v:''},{v:''},num(e.antes),num(e.depois),ok(e.antes)&&ok(e.depois)?num(e.depois-e.antes):{v:''}])));};
    if(D.length)AB.filter(a=>a.ts<D[0].ts).forEach(a=>sinaisAbertura(D,a,SS,AB).forEach(e=>rows.push([{v:String(a.t).slice(0,5)+' aberto'},{v:'Sem sinal'},{v:String(e.t0).slice(0,5)},{v:sinalTxt(e)},{v:''},{v:''},{v:''},num(e.antes),num(e.depois),ok(e.antes)&&ok(e.depois)?num(e.depois-e.antes):{v:''}])));
    D.forEach(g=>{const bt=g.b?`${g.b.hora||''} ${g.b.racNome||''}`:'sem carregamento',SB=sinaisDoBloco(D,g,SS,AB);
      const sin=e=>rows.push([{v:bt},{v:'Sem sinal'},{v:String(e.t0).slice(0,5)},{v:sinalTxt(e)},{v:''},{v:''},{v:''},num(e.antes),num(e.depois),ok(e.antes)&&ok(e.depois)?num(e.depois-e.antes):{v:''}]);
      g.its.forEach(x=>{(SB.antes.get(x)||[]).forEach(sin);rows.push([{v:bt},{v:'Carregamento'},{v:x.hora||''},{v:x.nome},{v:''},num(x.prev),num(x.real),num(x.ini),num(x.fim),num(x.salto)]);});
      g.rs.forEach(x=>{(SB.antes.get(x)||[]).forEach(sin);rows.push([{v:bt},{v:'Fornecimento'},{v:x.hora||''},{v:x.nome},{v:x.trato||''},num(x.prev),num(x.real),num(x.ini),num(x.fim),num(x.salto)]);});
      SB.fim.forEach(sin);
      confBalLinhas(g).forEach(x=>rows.push([{v:bt,s:9},{v:'Balanço',s:9},{v:'',s:9},{v:x[0],s:9},{v:'',s:9},{v:'',s:9},{v:'',s:9},{v:'',s:9},{v:'',s:9},x[1]==null?{v:'',s:9}:{v:x[1],s:7}]));
      rows.push([{v:bt,s:9},{v:'Balanço',s:9},{v:'',s:9},{v:g.dif!=null?'SOBROU A MAIS DO QUE DEVIA':'Balança ganhou sem carregar',s:9},{v:'',s:9},{v:'',s:9},{v:'',s:9},{v:'',s:9},{v:'',s:9},{v:g.dif!=null?g.dif:g.apareceu,s:7}]);abXls(g);});
    if(modo==='rows')return rows.slice(1).map(r=>{r[0]={v:dB(dia).slice(0,5)+' '+r[0].v,s:r[0].s};return r;});
    return compartilharArquivo(montarXlsx([['Conferência',rows,[18,14,8,24,7,11,11,13,13,10]]]),nome+'.xlsx',XT);}
  const cols=[['Hora',90,'c'],['Produto / curral',230,'c'],['Previsto',120,'r'],['Realizado',130,'r'],['Dif.',100,'r'],['Início',130,'r'],['Final',130,'r'],['Salto',110,'r']];
  const lin=x=>{const dif=ok(x.real)&&ok(x.prev)?x.real-x.prev:null;return {v:[x.hora||'',x.nome+(x.trato?' · T'+x.trato:''),ok(x.prev)?nf(x.prev):'',ok(x.real)?nf(x.real):'—',dif==null?'':sg_(dif),ok(x.ini)?nf(x.ini):'—',ok(x.fim)?nf(x.fim):'—',sg_(x.salto)],prev:x.prev,dif,neg:[1,3]};};
  const SS=sinaisDia(dia),corP=v=>v>=50?'#b3261e':v<=-50?'#1565c0':'#6b7a8f';
  /* caiu no meio de um produto ou curral (o peso já tinha saído do início dele): a diferença é o que estava entrando/saindo, não é salto */
  const linS=(e,x)=>{const d=ok(e.antes)&&ok(e.depois)?e.depois-e.antes:null,carr=x&&x.trato==null,
      meio=e.hold===false&&x&&ok(x.ini)&&ok(x.fim)&&ok(e.antes)&&(carr?e.antes>x.ini+20&&e.antes<=x.fim+20:e.antes<x.ini-20&&e.antes>=x.fim-20),
      tx=meio?(carr?' (carregando '+x.nome+')':' (descarregando no '+x.nome+')'):'';
    return {v:[String(e.t0).slice(0,5),'📶 '+sinalTxt(e)+tx,'','','',ok(e.antes)?nf(e.antes):'—',ok(e.depois)?nf(e.depois):'—',d==null||meio?'':sg_(d)||'0'],neg:[],
    cor:['#6b7a8f','#6b7a8f',null,null,null,'#6b7a8f','#6b7a8f',d==null||meio?'#6b7a8f':corP(d)]};};
  const comS=(L,SB)=>L.flatMap(x=>[...(SB.antes.get(x)||[]).map(e=>linS(e,x)),lin(x)]);
  const AB=aberturasDia(dia,D),secAb=a=>{const L=sinaisAbertura(D,a,SS,AB);secs.push({cab:abTit(a),cols,linhas:L.length?L.map(e=>linS(e,null)):[{v:['','Nenhum aviso da balança','','','','','',''],neg:[],cor:['#6b7a8f','#6b7a8f']}],total:['CARREGAMENTO EM ANDAMENTO','','','','','','','']});};
  const secs=[];if(D.length)AB.filter(a=>a.ts<D[0].ts).forEach(secAb);
  D.forEach((g,iD)=>{const SB=sinaisDoBloco(D,g,SS,AB),b=g.b,cb=b?`Carregamento ${b.hora||''} · ${b.racNome||''}${b.local==='P'?' · Pasto':b.local==='C'?' · Confinamento':''}`:'Tratos sem carregamento antes';
    if(b&&g.its.length)secs.push({cab:`${b.hora||''} · Carregamento · `+cb.replace(/^Carregamento [^·]*· /,''),cols,linhas:comS(g.its,SB).concat(g.rs.length?[]:SB.fim.map(linS)),total:['CARREGADO','',nf(g.its.reduce((a,x)=>a+(x.prev||0),0)),nf(g.carregado),'','',ok(g.fimCarga)?nf(g.fimCarga):'',g.sProd?sg_(g.sProd):'']});
    runsT(g.rs).forEach((L,iR,RR)=>{const pv=L.reduce((a,x)=>a+(x.prev||0),0),fo=L.reduce((a,x)=>a+(x.real||0),0),sl=L.reduce((a,x)=>a+(ok(x.salto)?x.salto:0),0),uf=[...L].reverse().find(x=>ok(x.fim));
      secs.push({cab:`${L[0].hora||''} · Fornecimento · Trato ${L[0].trato}`+(g.b?` (carregamento das ${g.b.hora||''})`:' (sem carregamento antes)'),cols,linhas:comS(L,SB).concat(iR===RR.length-1?SB.fim.map(linS):[]),total:['FORNECIDO','',nf(pv),nf(fo),sg_(fo-pv),'',uf?nf(uf.fim):'',sl?sg_(sl):'']});});
    const corS=v=>v>=50?'#b3261e':v<=-50?'#1565c0':null;
    secs.push({cab:cb+' · balanço do vagão',cols,linhas:confBalLinhas(g).map(x=>({v:['',x[0],'','','','','',x[1]==null?'':x[2]?sg_(x[1]):nf(x[1])],neg:[1],cor:x[2]?[null,null,null,null,null,null,null,corS(x[1])]:x[0].startsWith('⚠')?[null,'#b3261e',null,null,null,null,null,'#b3261e']:null})),
      total:g.dif!=null?['SOBROU A MAIS DO QUE DEVIA','','','','','','',(sg_(g.dif)||'0')+' kg']:g.junto?['BALANÇO NO CARREGAMENTO SEGUINTE','','','','','','','']:['BALANÇA GANHOU SEM CARREGAR','','','','','','',(sg_(g.apareceu)||'0')+' kg']});{const nx=D[iD+1];AB.filter(a=>a.ts>g.ts&&(!nx||a.ts<nx.ts)).forEach(secAb);}});
  /* resumo do dia no topo: uma linha por carregamento */
  const RS=confResumo([dia]);if(RS.length)secs.unshift(secResumo(RS,'Resumo do dia · balanço de cada carregamento',false));
  const blob=await desenharTabela(secs,`FJK - Conferência do carregamento - ${dB(dia)}`);if(modo==='blob')return blob;
  if(o==='pdf')return compartilharArquivo(await pngsParaPdf([blob]),nome+'.pdf','application/pdf');
  return compartilharVarios([blob],[nome+'.png']);}
/* Início = hora que começou a batida; Fim = hora do último curral do fornecimento (sem fornecimento: fim do carregamento);
   No vagão = já tinha + carregado (o que devia ter); Na balança = o que a balança mostrou no fim do carregamento */
function secResumo(RS,cab,comDia){const fixas=[['Já tinha',80,'r'],['Carregado',95,'r'],['No vagão',90,'r'],['Na balança',95,'r'],['Fornecido',95,'r'],['Devia sobrar',105,'r'],['Sobrou',80,'r'],['A mais',80,'r']];
  const cols=(comDia?[['Início',110,'c'],['Fim',65,'c'],['Carregamento',145,'c']]:[['Início',70,'c'],['Fim',70,'c'],['Carregamento',180,'c']]).concat(fixas);
  const n=v=>v==null||!ok(v)?'—':nf(v),soma=k=>RS.reduce((a,x)=>a+(ok(x[k])?x[k]:0),0);
  return {cab,cols,tit:cols.map(c=>c[0]),
    linhas:RS.map(x=>({v:[(comDia?dB(x.dia).slice(0,5)+' ':'')+x.hora,x.hFim||'—',`${x.loc} · ${x.rac}`,n(x.ini0),n(x.car),n(x.noVag),n(x.naBal),n(x.forn),n(x.dev),n(x.fim),x.dif==null?'—':sg_(x.dif)||'0'],neg:[5,10],
      cor:[null,null,null,x.ini0>100?'#b3261e':null,null,null,ok(x.naBal)&&ok(x.noVag)&&Math.abs(x.naBal-x.noVag)>=50?'#b3261e':null,null,null,null,x.dif>=100?'#b3261e':x.dif<=-100?'#1565c0':'#5f7a00']})),
    total:['TOTAL','','','',nf(soma('car')),'','',nf(soma('forn')),'','',(sg_(RS.reduce((a,x)=>a+(ok(x.dif)?x.dif:0),0))||'0')+' kg']};}
/* resumo de vários dias: foto/PDF/Excel com uma linha por carregamento */
const diasEntre=(a,b)=>{const L=[];let d=a;for(let i=0;i<400&&d<=b;i++){L.push(d);d=somaDias(d,1);}return L;};
async function confResumoExp(o,nd){const hj=GT.cbDia||hojeKey();return confResumoPer(o,somaDias(hj,-(nd-1)),hj);}
async function confResumoPer(o,ini,fim){const dias=diasEntre(ini,fim);
  const RS=confResumo(dias);if(!RS.length)return toast('Nenhum carregamento nesses dias');const rot=ini===fim?dB(ini):`${dB(dias[0])} a ${dB(dias[dias.length-1])}`,nome=`FJK - Balanço do vagão - ${rot.replace(/\//g,'-')}`;
  if(o==='xls'){const H=t=>({v:t,s:1}),num=v=>ok(v)?{v,s:4}:{v:''};
    const rows=[[H('Dia'),H('Início'),H('Fim (último curral)'),H('Local'),H('Ração'),H('Já tinha no vagão'),H('Carregado'),H('No vagão (já tinha + carregado)'),H('Na balança (fim do carregamento)'),H('Fornecido'),H('Devia sobrar'),H('Sobrou (balança)'),H('A mais'),H('No carregamento'),H('Carga → 1º curral'),H('Entre currais'),H('No fornecimento')]];
    RS.forEach(x=>rows.push([{v:dB(x.dia)},{v:x.hora},{v:x.hFim||''},{v:x.loc},{v:x.rac},num(x.ini0),num(x.car),num(x.noVag),num(x.naBal),num(x.forn),num(x.dev),num(x.fim),num(x.dif),num(x.sProd),num(x.s1),num(x.sCur),num(x.dForn)]));
    return compartilharArquivo(montarXlsx([['Balanço do vagão',rows,[11,11,11,8,16,12,11,14,14,11,12,13,9,14,13,11,13]]]),nome+'.xlsx',XT);}
  const blob=await desenharTabela([secResumo(RS,`Balanço do vagão · ${rot}`,ini!==fim)],`FJK - Balanço do vagão - ${rot}`);
  if(o==='pdf')return compartilharArquivo(await pngsParaPdf([blob]),nome+'.pdf','application/pdf');return compartilharVarios([blob],[nome+'.png']);}
window.confResumoExp=confResumoExp;
/* conferência completa de cada dia do período: PDF com uma página por dia, fotos ou um Excel só */
async function confBalPer(o,ini,fim){const dias=diasEntre(ini,fim).filter(d=>confBatDados(d).length);if(!dias.length)return toast('Nenhum carregamento nesses dias');
  const rot=ini===fim?dB(ini):`${dB(ini)} a ${dB(fim)}`,nome=`FJK - Conferência da balança - ${rot.replace(/\//g,'-')}`;
  if(o==='xls'){const H=t=>({v:t,s:1}),rows=[[H('Carregamento'),H('Tipo'),H('Hora'),H('Produto / curral'),H('Trato'),H('Previsto'),H('Realizado'),H('Balança início'),H('Balança final'),H('Salto')]];
    for(const d of dias){const r=await confBatExp('xls',d,'rows');if(r)rows.push(...r);}
    return compartilharArquivo(montarXlsx([['Conferência',rows,[22,14,8,24,7,11,11,13,13,10]]]),nome+'.xlsx',XT);}
  const B=[];for(const d of dias){const b=await confBatExp('img',d,'blob');if(b)B.push(b);}
  if(o==='pdf')return compartilharArquivo(await pngsParaPdf(B),nome+'.pdf','application/pdf');
  return compartilharVarios(B,dias.map(d=>`FJK - Conferência da balança - ${dB(d).replace(/\//g,'-')}.png`));}
/* saltos da balança por curral: quanto a balança mudou entre o fim do curral anterior (ou da carga) e o começo deste — sem descarregar */
function saltosDados(ini,fim){const M={},C1={n:0,s:0,mx:0,mn:0,m50:0};
  diasEntre(ini,fim).forEach(d=>confBatDados(d).forEach(g=>g.rs.filter(r=>!r.naoF).forEach((r,i)=>{if(!ok(r.salto))return;const v=r.salto,pri=i===0&&!!g.b,k=(pri?'1|':'')+r.nome,o=M[k]=M[k]||{n:0,s:0,mx:0,mn:0,m50:0,loc:g.lc,nome:r.nome,pri,hm:0,nh:0};if(pri){C1.n++;C1.s+=v;}if(r.ts){const h=new Date(r.ts);o.hm+=h.getHours()*60+h.getMinutes();o.nh++;}
    o.n++;o.s+=v;o.mx=Math.max(o.mx,v);o.mn=Math.min(o.mn,v);if(v>=50)o.m50++;})));
  /* na ordem do horário em que acontece (média da hora do dia em que o curral foi tratado); o 1º curral aparece como "Fim da carga → C-10" */
  const L=Object.values(M).map(o=>Object.assign({c:o.pri?'Carregamento → '+o.nome:o.nome},o)).sort((a,b)=>(a.nh?a.hm/a.nh:1e9)-(b.nh?b.hm/b.nh:1e9)||(b.pri-a.pri));return {L,C1};}
async function saltosPer(o,ini,fim){const {L}=saltosDados(ini,fim);if(!L.length)return toast('Nenhum trato com balança nesses dias');
  const rot=ini===fim?dB(ini):`${dB(ini)} a ${dB(fim)}`,nome=`FJK - Saltos da balança - ${rot.replace(/\//g,'-')}`;
  /* hora em que o curral foi tratado (em vários dias: a hora média) */
  const hTx=x=>{if(!x.nh)return '';const m=Math.round(x.hm/x.nh);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
  const umDia=ini===fim,tira=o=>{if(!umDia){o.v.shift();o.neg=o.neg.map(k=>k-1);o.cor.shift();}return o;};
  const lin=(nm,lc,x)=>tira({v:[hTx(x),lc==='P'?'Pasto':lc==='C'?'Conf.':'',nm,nf(x.n),sg_(Math.round(x.s/x.n))||'0',sg_(x.mx)||'0',sg_(x.mn)||'0',sg_(x.s)||'0',nf(x.m50)],neg:[2,7],
    cor:[null,null,null,null,x.s/x.n>=30?'#b3261e':x.s/x.n<=-30?'#1565c0':null,null,null,x.s>=100?'#b3261e':x.s<=-100?'#1565c0':null,x.m50?'#b3261e':null]});
  if(o==='xls'){const H=t=>({v:t,s:1}),num=v=>({v,s:4}),rows=[[...(umDia?[H('Hora')]:[]),H('Local'),H('Curral'),H('Vezes'),H('Salto médio (kg)'),H('Maior subida'),H('Maior descida'),H('Soma (kg)'),H('Vezes com +50 ou mais')]];
    L.forEach(x=>rows.push([...(umDia?[{v:hTx(x)}]:[]),{v:x.loc==='P'?'Pasto':x.loc==='C'?'Conf.':''},{v:x.c},num(x.n),num(Math.round(x.s/x.n)),num(x.mx),num(x.mn),num(x.s),num(x.m50)]));
    return compartilharArquivo(montarXlsx([['Saltos',rows,[...(umDia?[10]:[]),8,24,8,14,12,12,11,18]]]),nome+'.xlsx',XT);}
  const cols=umDia?[['Hora',90,'c'],['Local',80,'c'],['Curral',250,'c'],['Vezes',80,'r'],['Média',100,'r'],['Maior +',100,'r'],['Maior −',100,'r'],['Soma',110,'r'],['+50 ou mais',130,'r']]:[['Local',90,'c'],['Curral',260,'c'],['Vezes',90,'r'],['Média',110,'r'],['Maior +',110,'r'],['Maior −',110,'r'],['Soma',120,'r'],['+50 ou mais',150,'r']];
  const tit=cols.map(c=>c[0]);
  const secs=[{cab:'Antes de cada curral (o 1º conta desde o fim da carga)',cols,tit,linhas:L.map(x=>lin(x.c,x.loc,x)),total:[...(umDia?['TOTAL','']:['TOTAL']),'','','','','',(sg_(L.reduce((a,x)=>a+x.s,0))||'0')+' kg','']}];
  const blob=await desenharTabela(secs,`FJK - Saltos da balança - ${rot}`);
  if(o==='pdf')return compartilharArquivo(await pngsParaPdf([blob]),nome+'.pdf','application/pdf');return compartilharVarios([blob],[nome+'.png']);}
window.confBalPer=confBalPer;window.saltosPer=saltosPer;window.confResumoPer=confResumoPer;
/* arredonda pelo kg inteiro, de 5 em 5: PARA CIMA (411…414 = 415 · 416…419 = 420); com dir<0 (nota negativa) PARA BAIXO (411…414 = 410) */
const arred=(v,a,dir)=>{const k=Math.round(v);return a>0?(dir<0?Math.floor(k/a):Math.ceil(k/a))*a:k;};
/* % de MS da ração do curral num dia (média pelas cabeças, com a MS dos insumos que valia naquele dia) */
function msRacCurral(c,dia){let w=0,t=0;gTodos('lote').forEach(l=>{if(curralEm(l,dia)!==c)return;const cb=cabPres(l,dia);if(!(cb>0))return;const r=racaoEm(l,dia),cp=r&&compRacao(r,dia);if(cp&&cp.ms>0){w+=cb;t+=cb*cp.ms;}});return w?t/w:NaN;}
/* quanto a matéria natural muda para dar a mesma matéria seca: MS do dia da base ÷ MS do dia da leitura */
/* histórico de um curral na leitura de cocho, seguindo os ANIMAIS que estão nele no dia da leitura (mudança de curral leva o histórico junto).
   Para cada dia d antes da leitura: kg = o que esses lotes comeram (o trato de cada curral onde estavam, na parte do peso vivo deles),
   bi = base do % IMS deles (peso projetado e MS da ração de cada lote), ms = MS média, lx = leitura do curral de onde veio a maior parte do peso.
   Vários lotes vindos de currais diferentes: soma o consumo e o peso de todos. Sem lote no curral → o histórico do próprio curral. */
let _hcM={k:'',m:new Map()};
function histCur(c,d,dia,ix){ix=ix||gIndice();const lt=x=>{const r=G.it[idLeit(d,x)];return r&&!r.del?r:null;};
  const pr=()=>({kg:ix.get(d+'|'+c)||0,bi:baseIms(c,d),ms:msRacCurral(c,d),lx:lt(c)});
  if(!c||!d||!dia||d>=dia)return pr();
  if(_hcM.k!==dia){_hcM={k:dia,m:new Map()};setTimeout(()=>{_hcM.k='';},0);}   /* cache só durante um desenho da tela */
  const ck=c+'|'+d;if(_hcM.m.has(ck))return _hcM.m.get(ck);
  let L=_hcM.m.get(c);if(!L){L=gTodos('lote').filter(l=>curralEm(l,dia)===c&&cabPres(l,dia)>0);_hcM.m.set(c,L);}
  let R;if(!L.length)R=pr();else{
    /* animais que chegaram por transferência entre d e dia (ex.: juntou dois currais em um): o trato deles no dia d estava no curral de origem → entra na base */
    const XT=[];L.forEach(B=>entradasDe(B).forEach(x=>{if(x.dia>d&&x.dia<=dia&&x.de&&x.transf){const o=G.it[x.de];if(o&&!o.del)XT.push({l:o,cab:+x.cab||0});}}));
    const pv=l=>cabPres(l,d)*(pesoEm(l,d)||0),G1=L.filter(l=>cabPres(l,d)>0),por=new Map();
    G1.forEach(l=>{const o=curralEm(l,d);if(o)por.set(o,(por.get(o)||0)+pv(l));});
    XT.forEach(x=>{const o=curralEm(x.l,d);if(o)por.set(o,(por.get(o)||0)+x.cab*(pesoEm(x.l,d)||0));});
    let kg=0,bi=0,tb=false,w=0,t=0,mx=-1,src=null;
    por.forEach((pvG,o)=>{const pvT=gTodos('lote').filter(l=>curralEm(l,d)===o&&cabPres(l,d)>0).reduce((a,l)=>a+pv(l),0),kgo=ix.get(d+'|'+o)||0;
      kg+=pvT>0?kgo*Math.min(1,pvG/pvT):0;if(pvG>mx){mx=pvG;src=o;}});
    G1.map(l=>({l,cab:cabPres(l,d)})).concat(XT).forEach(({l,cab})=>{const r=racaoEm(l,d),cp=r&&compRacao(r,d);if(!cp||!(cp.ms>0))return;bi+=cab*(pesoEm(l,d)||0)/100/(cp.ms/100);tb=true;w+=cab;t+=cab*cp.ms;});
    R={kg:Math.round(kg),bi:tb?bi:null,ms:w?t/w:NaN,lx:src?lt(src):null};}
  _hcM.m.set(ck,R);return R;}
function fatorMS(c,dBase,dia){const a=histCur(c,dBase,dia).ms,b=msRacCurral(c,dia);return ok(a)&&ok(b)&&b>0?a/b:1;}
/* mudou a MS de um insumo: as leituras de hoje (se o curral ainda não foi tratado) e de amanhã são refeitas com a MS nova,
   e o previsto desses dias acompanha. Para trás não muda nada. */
/* v564: divisão da leitura por trato (ex.: T1 = 0) acompanha o total quando o kg muda (ajuste de MS etc.): reparte a diferença na proporção, zero continua zero */
function splitEscala(sp,novo,fix){try{if(!Array.isArray(sp)||!sp.length||!ok(+novo))return null;const tot=sp.reduce((a,v)=>a+(+v||0),0);novo=Math.round(+novo);if(Math.round(tot)===novo)return sp.slice();if(!(tot>0))return null;
  /* v565: os tratos que a pessoa digitou (fix) ficam como ela colocou; só os que o sistema dividiu sozinho absorvem a diferença. Zero continua zero. */
  const F=new Set((Array.isArray(fix)?fix:[]).map(Number)),livres=sp.map((v,i)=>i).filter(i=>!F.has(i)&&(+sp[i]||0)>0);
  if(F.size&&livres.length){const fixo=sp.reduce((a,v,i)=>a+(F.has(i)||!((+v||0)>0)?(+v||0):0),0),sl=livres.reduce((a,i)=>a+(+sp[i]||0),0),alvo=novo-fixo;
    if(alvo>=0&&sl>0){const r=sp.map(v=>Math.round(+v||0));let resto=alvo;livres.forEach((i,n)=>{const x=n===livres.length-1?resto:Math.round((+sp[i]||0)*alvo/sl);r[i]=Math.max(0,x);resto-=r[i];});return r;}}
  const r=sp.map(v=>Math.round((+v||0)*novo/tot));let d=novo-r.reduce((a,v)=>a+v,0);for(let i=r.length-1;i>=0&&d!==0;i--){if(r[i]>0||(+sp[i]||0)>0){r[i]+=d;d=0;}}return r;}catch(e){return null;}}
window.splitEscala=splitEscala;
function ajustarLeiturasMS(){try{if(typeof modoVer!=='undefined'&&modoVer)return 0;if(!window.prevApi)return 0;const hj=hojeKey(),am=somaDias(hj,1),cfg=gCfg();let n=0,mudHoje=false;const objs={};
  gTodos('leitura').forEach(lt=>{if(lt.dia!==hj&&lt.dia!==am)return;if(!ok(+lt.novo)||!(+lt.novo>0)||lt.baseM==='kg')return;
    const c=nAt(lt.curral),dBase=lt.baseM==='dia'&&lt.baseDia?lt.baseDia:somaDias(lt.dia,-1),fNow=fatorMS(c,dBase,lt.dia),fOld=ok(+lt.msMS)&&+lt.msMS>0?+lt.msMS:NaN;
    if(!ok(fOld))return;   /* v566: leitura sem o fator só da MS (msF misturava o ajuste pelo peso de hoje): não mexe — antes desfazia o ajuste do peso e o total caía uns kg, perdendo a divisão por trato */
    if(!ok(fNow)||Math.abs(fNow/fOld-1)<0.0005)return;
    if(lt.dia===hj&&(typeof HIST!=='undefined'?HIST:[]).some(r=>r.dia===hj&&nAt(r.curral)===c))return;  // já começou a tratar o curral hoje: não mexe
    const novo=arred(+lt.novo*fNow/fOld,cfg.arred),sp2=Array.isArray(lt.split)?splitEscala(lt.split,novo,lt.splitFix):lt.split,x=Object.assign({},lt,{novo,split:sp2,base:Math.round((+lt.base||0)*fNow/fOld),msF:(ok(+lt.msF)&&+lt.msF>0?+lt.msF:1)*fNow/fOld,msMS:fNow,msAjuste:Date.now()});gPut(x);n++;
    if(lt.dia===hj){aplicaPrev(c,novo,S.prev);if(Array.isArray(sp2))coTrAplica(c,S.prev,sp2,hj);mudHoje=true;}else{if(!objs[lt.dia])objs[lt.dia]=JSON.parse(JSON.stringify(prevApi.prevGuardado(lt.dia)||{}));aplicaPrev(c,novo,objs[lt.dia]);if(Array.isArray(sp2))coTrAplica(c,objs[lt.dia],sp2,lt.dia);}});
  Object.keys(objs).forEach(d=>prevApi.guardarPrevDia(d,objs[d]));if(mudHoje){if(typeof marcarPrev==='function')marcarPrev();if(typeof render==='function')render();}
  return n;}catch(e){console.error(e);return 0;}}
window.ajustarLeiturasMS=ajustarLeiturasMS;
/* ---------- previsto só com leitura de cocho ----------
   O curral só tem previsto no dia quando a leitura de cocho dele está lançada.
   Exceção: lote novo (entra no dia, curral vazio no dia anterior) — o previsto sai sozinho pela sugestão em % do PV
   (Confinamento 2%, Pasto 1,2% em MS; Config › Leitura), gravado como uma leitura automática (nota 0) que pode ser trocada. */
const pvSug=c=>{const cfg=gCfg();return (typeof linhaDe==='function'&&linhaDe(c)==='P')?(+cfg.pvIniP||1.2):(+cfg.pvIniC||2);};
function sugLoteNovo(c,dia){const pv=pvSug(c);let t=0;gTodos('lote').forEach(l=>{if(curralEm(l,dia)!==c)return;const cb=cabPres(l,dia);if(!(cb>0))return;
  const r=racaoEm(l,dia),cp=r&&compRacao(r,dia);if(cp&&cp.ms>0)t+=cb*pesoEm(l,dia)*pv/100/(cp.ms/100);});return t;}
/* lote novo: entrou no dia (ou no dia anterior e ainda não recebeu trato — ex.: entrou depois do último trato) num curral que estava vazio */
function ehLoteNovo(c,dia){const ont=somaDias(dia,-1),L=gTodos('lote'),H=typeof HIST!=='undefined'?HIST:[];
  const nv=L.filter(l=>l.ent&&(l.ent.dia===dia||l.ent.dia===ont)&&curralEm(l,dia)===c&&cabPres(l,dia)>0);if(!nv.length)return false;
  const e0=nv.reduce((a,l)=>l.ent.dia<a?l.ent.dia:a,dia),antes=somaDias(e0,-1);
  if(L.some(l=>curralEm(l,antes)===c&&cabPres(l,antes)>0))return false;
  if(e0===ont&&H.some(r=>r.dia===ont&&nAt(r.curral)===nAt(c)))return false;
  /* entrou hoje e a pergunta é sobre amanhã: só vale (leitura automática de amanhã) depois que o trato de hoje terminar sem ter tratado esse curral;
     se teve trato no dia da entrada, a leitura do dia seguinte é manual (26/11/2026: C-8 e MODULO-6 ganharam leitura automática de 27/11 às 06:16) */
  if(e0===ont&&ont>=hojeKey()&&!(window.prevApi&&prevApi.diaFinalizado&&prevApi.diaFinalizado(ont)))return false;
  return true;}
/* quantos tratos para o lote novo: o da Config/histórico do curral; se não tiver, o mais comum entre os currais do mesmo local no último dia com trato */
function nTrLoteNovo(c,obj){const H0=typeof HIST!=='undefined'?HIST:[],tem=(typeof ntMapa==='function'&&+ntMapa()[c]>=1)||[1,2,3,4,5,6,7,8].some(k=>+((obj[k]||{})[c])>0)||H0.some(r=>nAt(r.curral)===nAt(c)&&r.dia<hojeKey());
  if(tem)return prevApi.nTratos(c,obj);let n=0;try{const lc=typeof linhaDe==='function'?linhaDe(c):'',H1=H0.filter(r=>r.dia<hojeKey()),Hl=H1.filter(r=>!lc||linhaDe(r.curral)===lc),H=Hl.length?Hl:H1;
  if(H.length){const u=H.reduce((a,x)=>x.dia>a?x.dia:a,''),m={};H.filter(x=>x.dia===u).forEach(x=>{(m[x.curral]=m[x.curral]||new Set()).add(+x.trato);});const f={};Object.values(m).forEach(st=>f[st.size]=(f[st.size]||0)+1);
    n=+Object.keys(f).sort((a,b)=>f[b]-f[a])[0];}}catch(e){}return n>=1?n:1;}
/* lote novo: o volume vai só nos tratos que ainda faltam no dia (no local dele). Ex.: já fizeram T1 e T2 → tudo no T3 */
function trFaltam(c,obj,d){const n=nTrLoteNovo(c,obj),ks=(typeof tratosAtivos==='function'?tratosAtivos():[1,2,3]).slice(0,n),lc=typeof linhaDe==='function'?linhaDe(c):'';
  const mx=(typeof HIST!=='undefined'?HIST:[]).filter(r=>r.dia===d&&(!lc||linhaDe(r.curral)===lc)).reduce((a,r)=>Math.max(a,+r.trato||0),0);return {n,ks,rem:ks.filter(k=>k>mx)};}
function distLoteNovo(c,kg,obj,d){const {n,ks}=trFaltam(c,obj,d);let {rem}=trFaltam(c,obj,d);if(rem.length===ks.length)return prevApi.distribuir(c,kg,n,obj);if(!rem.length)rem=[ks[ks.length-1]];
  const pc=prevApi.divisao(rem.length),ar=prevApi.arredPrev;let resto=ar(kg);for(let k=1;k<=(prevApi.MAXT||8);k++){if(obj[String(k)])delete obj[String(k)][c];}
  rem.forEach((k,i)=>{const v=i===rem.length-1?resto:Math.max(0,ar(kg*pc[i]/100));(obj[String(k)]=obj[String(k)]||{})[c]=v;resto-=v;});return obj;}
function regraLeitura(){try{if(typeof modoVer!=='undefined'&&modoVer)return;if(!gOk()||!window.prevApi||typeof S==='undefined'||!S)return;
  /* só depois de receber da nuvem as leituras E os registros de trato: aparelho recém-aberto, sem o trato de ontem, achava que era
     lote novo e criava leitura automática pela sugestão de %PV (20/11/2026: MILHO 380 kg em vez de 255, APRISCO-DIREITA 200 em vez de 225) */
  if(!window.gPuxouOk||!window.regPuxouOk)return;
  const hj=hojeKey(),cfg=gCfg(),H=typeof HIST!=='undefined'?HIST:[],MX=prevApi.MAXT||8;
  [hj,somaDias(hj,1)].forEach(d=>{const hoje=d===hj,g=hoje?null:prevApi.prevGuardado(d);let obj=hoje?S.prev:(g?JSON.parse(JSON.stringify(g)):null),mud=false;
    const temLt=c=>{const lt=G.it[idLeit(d,c)];return !!(lt&&!lt.del);},trat=c=>H.some(r=>r.dia===d&&nAt(r.curral)===nAt(c));
    /* 1) uma vez por dia: tira do previsto o curral sem leitura (que ainda não começou a ser tratado no dia) */
    /* só depois de puxar os dados da nuvem: aparelho recém-aberto ainda sem as leituras tirava currais com leitura (19/11/2026: C-3 e C-10) */
    const fl='regraleit_'+d;if(obj&&!G.it[fl]&&window.gPuxouOk&&gTodos('leitura').some(x=>x.dia===d)){const rem=new Set();
      for(let k=1;k<=MX;k++){const m=obj[String(k)];if(!m||typeof m!=='object')continue;Object.keys(m).forEach(c=>{if(temLt(c)||ehLoteNovo(c,d)||trat(c))return;delete m[c];rem.add(c);mud=true;});}
      gPut({uid:fl,tipo:'regraleit',dia:d,rem:[...rem],ts0:Date.now()});}
    /* 2) lote novo sem leitura: leitura automática com a sugestão (% do PV) e previsto */
    cochoCurrais(d).forEach(c=>{if(typeof curralAtivo==='function'&&!curralAtivo(c,d))return;if(G.it[idLeit(d,c)]||!ehLoteNovo(c,d)||trat(c))return;
      /* todos os tratos do dia já foram feitos (ex.: pasto com 1 trato já feito): não entra hoje — a sugestão vai para o dia seguinte */
      if(hoje&&!trFaltam(c,obj||{},d).rem.length)return;
      const s=sugLoteNovo(c,d);if(!(s>0))return;const kg=arred(s,cfg.arred);
      gPut({uid:idLeit(d,c),tipo:'leitura',dia:d,curral:c,nota:0,ims:null,hora:new Date().toTimeString().slice(0,5),pct:0,base:kg,baseM:'ontem',baseDia:null,novo:kg,msF:1,auto:'lote_novo'});
      if(!obj)obj={};distLoteNovo(c,kg,obj,d);mud=true;});
    if(mud){if(hoje){marcarPrev();if(typeof render==='function')render();}else prevApi.guardarPrevDia(d,obj);}});
  }catch(e){console.error(e);}}
window.regraLeitura=regraLeitura;setTimeout(regraLeitura,15000);setInterval(regraLeitura,3*60000);
setTimeout(ajustarLeiturasMS,9000);setInterval(ajustarLeiturasMS,5*60000);
/* ---------- 🍽️ dividir o kg da leitura entre os tratos do curral (em % ou kg) ----------
   GT.coTr[c] = {alvo, kg:[...]} (um valor por trato). Só salva se a soma dos tratos for igual ao total da leitura. */
const coTrKs=c=>{try{return tratosAtivos().map(Number).slice(0,coTrN(c));}catch(e){return [1];}};
function coTrN(c){try{return prevApi.nTratos(c);}catch(e){return 1;}}
function coTrPadrao(c,alvo){const ks=coTrKs(c),pc=prevApi.divisao(ks.length);let resto=Math.max(0,Math.round(alvo||0));
  return ks.map((k,i)=>{const v=i===ks.length-1?resto:Math.min(resto,Math.max(0,prevApi.arredPrev(alvo*pc[i]/100)));resto-=v;return v;});}
const coTrAlvo=c=>{const i=document.querySelector(`#gBox input[data-kg="${CSS.escape(c)}"]`);const v=i?gNum(i.value):NaN;return ok(v)&&v>0?Math.round(v):0;};
function coTrAjusta(c,alvo){const s=GT.coTr[c];if(!s)return null;if(!s.kg||s.alvo!==alvo){   /* total da leitura mudou: mantém a proporção de cada trato */
    if(!s.kg||!(s.alvo>0))s.kg=coTrPadrao(c,alvo);else{const r=splitEscala(s.kg,alvo,s.fix);if(r)s.kg=r;else{const f=alvo/s.alvo;let resto=alvo;s.kg=s.kg.map((v,i,a)=>{const x=i===a.length-1?resto:Math.round(v*f);resto-=x;return Math.max(0,x);});}}s.alvo=alvo;}return s;}
function coTrHTML(c,kg){const alvo=ok(kg)&&kg>0?Math.round(kg):coTrAlvo(c);if(!(alvo>0))return `<div class="gCoTr"><p class="note">Marque a nota ou digite o kg do dia para dividir entre os tratos.</p></div>`;
  const s=coTrAjusta(c,alvo),ks=coTrKs(c);
  return `<div class="gCoTr" data-cotr="${esc(c)}"><div class="gCoTrCab"><span>Trato</span><span>%</span><span>kg</span></div>
    ${ks.map((k,i)=>`<div class="gCoTrLin"><b>${k}º trato</b><input class="cell num" inputmode="decimal" data-trp="${esc(c)}|${i}" value="${alvo>0?nf(s.kg[i]/alvo*100,1):''}"><input class="cell num" inputmode="numeric" data-trk="${esc(c)}|${i}" value="${s.kg[i]}"></div>`).join('')}
    <div class="gCoTrTot" data-cotrtot="${esc(c)}">${coTrTotTxt(c)}</div>
    <div class="row gCoTrBts"><button type="button" class="mini" data-g="coTrPad" data-c="${esc(c)}">↺ Divisão padrão</button><button type="button" class="mini dangerfill" data-g="coTratos" data-c="${esc(c)}">✕ Cancelar</button></div></div>`;}
function coTrTotTxt(c){const s=GT.coTr&&GT.coTr[c];if(!s||!s.kg)return '';const tot=s.kg.reduce((a,v)=>a+(+v||0),0),d=tot-s.alvo;
  return d===0?`<span class="ok">✓ Total ${nf(tot)} kg = leitura ${nf(s.alvo)} kg</span>`:`<span class="bad">Total ${nf(tot)} kg · leitura ${nf(s.alvo)} kg · ${d>0?'sobram':'faltam'} <b>${nf(Math.abs(d))} kg</b></span>`;}
/* digitou % ou kg de um trato: atualiza o outro campo e o total (sem redesenhar a tela) */
/* fecha a conta sozinho: a diferença do trato mudado vai para os próximos tratos (pelo % de cada um); no último, muda o total da leitura */
document.addEventListener('focusin',e=>{const x=e.target;if(!x.matches||!x.matches('#gBox [data-trp],#gBox [data-trk]'))return;const c=(x.dataset.trp||x.dataset.trk).split('|')[0],s=GT.coTr&&GT.coTr[c];if(s&&s.kg)s.snap=s.kg.slice();});
document.addEventListener('input',e=>{const x=e.target;if(!x.matches||!x.matches('#gBox [data-trp],#gBox [data-trk]'))return;const ehP=x.matches('[data-trp]'),[c,i0]=(ehP?x.dataset.trp:x.dataset.trk).split('|'),i=+i0,s=GT.coTr&&GT.coTr[c];if(!s)return;
  s.fix=Array.from(new Set((s.fix||[]).concat(i)));const base=s.snap||s.kg.slice(),v=gNum(x.value);let nv=ehP?(ok(v)&&v>=0?Math.round(s.alvo*v/100):0):(ok(v)&&v>=0?Math.round(v):0);nv=Math.min(nv,s.alvo);
  const kg=base.slice();kg[i]=nv;let dif=base[i]-nv;
  const alvos=kg.map((_,j)=>j).filter(j=>j>i);   // último trato: não repassa, muda o total da leitura
  const sb=alvos.reduce((a,j)=>a+base[j],0);let resto=dif;
  alvos.forEach((j,n)=>{const parte=n===alvos.length-1?resto:Math.round(dif*(sb>0?base[j]/sb:1/alvos.length));const x2=Math.max(0,base[j]+parte);resto-=(x2-base[j]);kg[j]=x2;});
  s.kg=kg;if(!alvos.length){const tot=kg.reduce((a,v)=>a+(+v||0),0);s.alvo=tot;const ki=document.querySelector(`#gBox input[data-kg="${CSS.escape(c)}"]`);if(ki){ki.value=String(tot);ki.dispatchEvent(new Event('input',{bubbles:true}));}}
  kg.forEach((q,j)=>{const ek=document.querySelector(`#gBox [data-trk="${CSS.escape(c)}|${j}"]`),ep=document.querySelector(`#gBox [data-trp="${CSS.escape(c)}|${j}"]`);
    if(ek&&ek!==x)ek.value=q;if(ep&&ep!==x)ep.value=s.alvo>0?nf(q/s.alvo*100,1):'';});
  const tt=document.querySelector(`#gBox [data-cotrtot="${CSS.escape(c)}"]`);if(tt)tt.innerHTML=coTrTotTxt(c);});
/* divisão escolhida nos tratos (só os que ainda não foram feitos) */
function coTrAplica(c,obj,kgs,dia){const ks=coTrKs(c),feitos=new Set((typeof HIST!=='undefined'?HIST:[]).filter(r=>r.dia===dia&&r.curral===c).map(r=>+r.trato));
  ks.forEach((k,i)=>{if(feitos.has(k))return;const m=(obj[String(k)]=obj[String(k)]||{});const v=Math.max(0,Math.round(+kgs[i]||0));if(v>0)m[c]=v;else delete m[c];});}
function salvaCocho(so){
  const dia=GT.dia,hoje=dia===hojeKey(),cfg=gCfg();let n=0,ap=0,rm=0;
  const pode=leitPode(dia);if(!pode.ok)return toast(pode.msg);
  /* todos os currais da lista já tiveram trato neste dia: não tem leitura nova para salvar */
  {const els=[...document.querySelectorAll('#gBox .gCocho[data-c],#gBox .gCochoMin[data-c]')].filter(el=>!so||el.dataset.c===so);
    if(els.length&&els.every(el=>leitTravada(dia,el.dataset.c)))return toast(so?`🔒 Não é possível salvar nova leitura: o ${so} já teve trato neste dia`:'🔒 Não é possível salvar nova leitura: todos os currais já tiveram trato neste dia');}
  const amanha=dia===somaDias(hojeKey(),1),obj=hoje?S.prev:JSON.parse(JSON.stringify(prevApi.prevGuardado(dia)||{}));  /* dia seguinte: começa vazio — só entra no previsto o curral que tiver leitura */
  /* curral com a divisão por trato aberta: o total dos tratos tem que ser igual ao da leitura */
  for(const c of Object.keys(GT.coTr||{})){if(so&&c!==so)continue;const alvo=coTrAlvo(c),s=coTrAjusta(c,alvo);if(!s||!(alvo>0))continue;const tot=s.kg.reduce((a,v)=>a+(+v||0),0);
    if(tot!==alvo)return toast(`${c}: o total dos tratos (${nf(tot)} kg) tem que ser igual à leitura (${nf(alvo)} kg)`);}
  const feitosC=new Set();document.querySelectorAll('#gBox .gCocho').forEach(el=>{const c=el.dataset.c,s=GT.sel[c];if(so&&c!==so)return;if(leitTravada(dia,c))return;feitosC.add(c);const inp=el.querySelector('input[data-kg]');const kg=gNum(inp.value);
    const lt=G.it[idLeit(dia,c)];
    /* 0 kg digitado: o curral fica sem trato neste dia (salva a leitura com 0 e tira o curral dos tratos que ainda não foram feitos) */
    if(s&&s.zero){gPut({uid:idLeit(dia,c),tipo:'leitura',dia,curral:c,nota:null,ims:null,hora:new Date().toTimeString().slice(0,5),pct:0,base:+el.dataset.base||0,baseM:'ontem',baseDia:null,novo:0,msF:1,split:null,semTrato:true});n++;
      const feitos=new Set((typeof HIST!=='undefined'?HIST:[]).filter(r=>r.dia===dia&&r.curral===c).map(r=>+r.trato));
      for(let k=1;k<=(prevApi.MAXT||8);k++){if(feitos.has(k))continue;const m=obj[String(k)];if(m&&c in m){delete m[c];ap++;}}return;}
    if(s&&s.n==null&&!(s.ims>0)&&!(s.pp!=null&&ok(+s.pp))){if(lt&&!lt.del){gDel(lt.uid);rm++;
      /* apaga também o previsto que a leitura gerou (só dos tratos que ainda não foram fornecidos) */
      const feitos=new Set((typeof HIST!=='undefined'?HIST:[]).filter(r=>r.dia===dia&&r.curral===c).map(r=>+r.trato));
      for(let k=1;k<=(prevApi.MAXT||8);k++){if(feitos.has(k))continue;const m=obj[String(k)];if(m&&c in m){delete m[c];ap++;}}}return;}const nota=s?s.n:(lt&&!lt.del?lt.nota:null),ims=s?(s.ims>0?+s.ims:null):(lt&&!lt.del&&lt.ims>0?+lt.ims:null),pLiv=nota==null&&!ims?(s?(s.pp!=null&&ok(+s.pp)?+s.pp:null):(lt&&!lt.del&&lt.pctLiv?+lt.pct:null)):null;if(nota==null&&!ims&&pLiv==null)return;
    const cn=cfg.notas.find(x=>x.n===nota);
    const bs=(GT.base||{})[c]||(lt&&!lt.del&&lt.baseM?{m:lt.baseM,d:lt.baseDia}:null)||{m:'ontem'};
    const spFix=GT.coTr&&GT.coTr[c]&&GT.coTr[c].kg?(GT.coTr[c].fix||[]):(lt&&!lt.del&&Array.isArray(lt.splitFix)?lt.splitFix:[]);const sp=GT.coTr&&GT.coTr[c]&&GT.coTr[c].kg&&ok(kg)&&kg>0?GT.coTr[c].kg.slice():(lt&&!lt.del&&Array.isArray(lt.split)&&ok(kg)&&kg>0?splitEscala(lt.split,kg,spFix):null);
    gPut({uid:idLeit(dia,c),tipo:'leitura',dia,curral:c,nota,ims,hora:new Date().toTimeString().slice(0,5),pct:cn?cn.p:pLiv!=null?pLiv:0,pctLiv:pLiv!=null?true:null,notaLiv:pLiv!=null?notaLivDe(pLiv):null,base:+el.dataset.base||0,baseM:bs.m,baseDia:bs.m==='dia'?bs.d:null,novo:ok(kg)?kg:null,msF:+el.dataset.msf||1,msMS:ok(+el.dataset.msms)&&+el.dataset.msms>0?+el.dataset.msms:1,split:sp||null,splitFix:sp&&spFix.length?spFix:null});n++;
    if(ok(kg)&&kg>0){const antes=JSON.stringify(Object.keys(obj).map(k=>(obj[k]||{})[c]));aplicaPrev(c,kg,obj);if(sp)coTrAplica(c,obj,sp,dia);if(JSON.stringify(Object.keys(obj).map(k=>(obj[k]||{})[c]))!==antes)ap++;}});
  /* botão geral: salva tudo — também reaplica no previsto as leituras já salvas (currais recolhidos) */
  let nSalvas=0;if(!so){gTodos('leitura').forEach(lt=>{if(lt.dia!==dia||lt.del)return;const c=nAt(lt.curral);if(feitosC.has(c)||leitTravada(dia,c))return;if(typeof curralAtivo==='function'&&!curralAtivo(c,dia))return;
    nSalvas++;if(ok(+lt.novo)&&+lt.novo>0){const antes=JSON.stringify(Object.keys(obj).map(k=>(obj[k]||{})[c]));aplicaPrev(c,+lt.novo,obj);{const spz=splitEscala(lt.split,+lt.novo,lt.splitFix);if(spz)coTrAplica(c,obj,spz,dia);}if(JSON.stringify(Object.keys(obj).map(k=>(obj[k]||{})[c]))!==antes)ap++;}});}
  if(!so&&(n||nSalvas)){if(ap){if(hoje){marcarPrev();if(typeof render==='function')render();}else prevApi.guardarPrevDia(dia,obj);}
    GT.sel={};GT.base={};GT.coAberto={};GT.coTr={};window.scrollTo({top:0,behavior:'smooth'});
    toast(`✓ Leitura salva · previsto ${hoje?'de hoje':'de amanhã'} ${ap?`atualizado em ${ap} curral(is)`:'já estava atualizado'}${rm?` · ${rm} apagada(s)`:''}`);return gRender();}
  if(!n&&!rm)return toast(so?'Marque a nota ou o % de IMS do '+so:'Marque a nota ou o % de IMS de pelo menos um curral');
  if(so){if(ap){if(hoje){marcarPrev();if(typeof render==='function')render();}else prevApi.guardarPrevDia(dia,obj);}
    [GT.sel,GT.base,GT.coAberto,GT.coTr].forEach(o=>{if(o)delete o[so];});const y=window.scrollY;gRender();window.scrollTo({top:y});
    return toast(n?`${so}: leitura salva · previsto ${hoje?'de hoje':'de amanhã'} ${ap?'ajustado':'já estava assim'}`:`${so}: leitura apagada`);}if(!n){if(ap){if(hoje){marcarPrev();if(typeof render==='function')render();}else prevApi.guardarPrevDia(dia,obj);}GT.sel={};GT.base={};GT.coAberto={};GT.coTr={};window.scrollTo({top:0,behavior:'smooth'});toast(`${rm} leitura(s) apagada(s) junto com o previsto que tinham gerado`);return gRender();}
  if(ap){if(hoje){marcarPrev();if(typeof render==='function')render();}else prevApi.guardarPrevDia(dia,obj);}
  GT.sel={};GT.base={};GT.coAberto={};GT.coTr={};window.scrollTo({top:0,behavior:'smooth'});toast(`${n} leitura(s) salva(s) · previsto ${hoje?'de hoje':'de amanhã'} ${ap?`mudou em ${ap} curral(is)`:'já estava com esses valores'}${rm?` · ${rm} apagada(s)`:''}`);gRender();
}
function aplicaPrev(c,total,obj){obj=obj||S.prev;const antes=JSON.stringify([1,2,3,4,5,6].map(k=>(obj[k]||{})[c]));
  const hj=hojeKey();if(obj===S.prev&&typeof ajustarTotalCurral==='function'&&!(typeof HIST!=='undefined'?HIST:[]).some(r=>r.dia===hj&&r.curral===c)){ajustarTotalCurral(c,total,obj,hj);}   /* hoje: respeita os tratos que já passaram */
  else prevApi.distribuir(c,total,prevApi.nTratos(c,obj),obj);return JSON.stringify([1,2,3,4,5,6].map(k=>(obj[k]||{})[c]))!==antes;}
/* % IMS: kg de matéria natural do curral para um % de IMS (peso projetado do lote × cabeças ÷ %MS da ração) */
function baseIms(c,dia){const L=gTodos('lote').filter(l=>curralEm(l,dia)===c&&cabPres(l,dia)>0);let b=0,tem=false;
  L.forEach(l=>{const r=racaoEm(l,dia),cp=r&&compRacao(r,dia);if(!cp||!(cp.ms>0))return;b+=cabPres(l,dia)*pesoEm(l,dia)/100/(cp.ms/100);tem=true;});return tem?b:null;}
window.gMnIms=(c,pct,dia)=>{const b=baseIms(c,dia||hojeKey());return b==null?null:b*pct;};
window.gImsDe=(c,dia,mn)=>{const b=baseIms(c,dia||hojeKey());return b&&mn>0?mn/b:null;};

/* ---------- gráfico da leitura de cocho (10 dias) ---------- */
/* cores divergentes: azul = aumentar, vermelho = diminuir, cinza = manter (o número vai escrito em cada quadro) */
const COR_MAIS=['#dbe9f8','#a9c9ef','#6ea4e3','#2a78d6'],COR_MENOS=['#f9dcdb','#f1aaa9','#ea7877','#e34948'],COR_ZERO='#f0efec';
function corNota(pct){if(!ok(pct)||pct===0)return ['#e9ecef','#11253d'];return pct>0?['#dff3dc','#1b5e20']:['#fde3e1','#b3261e'];}   /* gráfico de notas: aumentou = verde claro, diminuiu = vermelho claro, manteve = cinza */
let gLocG='T',gGrafOff=new Set();
function dadosGraf(fim){const dias=[];for(let i=gGrafN-1;i>=0;i--)dias.push(somaDias(fim,-i));
  const set=new Set();gTodos('leitura').forEach(x=>{if(x.dia>=dias[0]&&x.dia<=fim)set.add(x.curral);});dias.forEach(d=>cochoCurrais(d).forEach(c=>set.add(c)));
  const todos=[...set].filter(c=>(gLocG==='T'||linhaDe(c)===gLocG)&&(typeof curralAtivo!=='function'||curralAtivo(c))).sort(alfa);   // só currais ativos
  const linhas=todos.filter(c=>!gGrafOff.has(c)).map(c=>({c,cel:dias.map(d=>{const x=G.it[idLeit(d,c)];return x&&!x.del?notaEf(x):null;})}));
  return {dias,todos,linhas};}
/* quantos dias os gráficos mostram (7, 10 ou 15) */
var gGrafN=10;
/* marcar / desmarcar todos: os dois botões sempre no mesmo lugar (não trocam de posição ao tocar) e afastados dos currais */
const grafTodosBts=D=>D.todos.length>1?`<div class="row gGrafTodos" style="gap:12px;margin:12px 0 14px"><button type="button" class="mini gTodosOn" data-g="grafTodos" data-v="1"${D.todos.every(c=>!gGrafOff.has(c))?' disabled':''}>✓ Marcar todos</button><button type="button" class="mini gTodosOff" data-g="grafTodos" data-v="0"${D.todos.every(c=>gGrafOff.has(c))?' disabled':''}>✕ Desmarcar todos</button></div>`:'';
/* dias do gráfico: atalhos 7/10/15/30 ou período livre (De … até o dia escolhido), até 90 dias */
const grafNBts=(fim,semPer)=>{fim=fim||hojeKey();const at=[7,10,15,30],de=somaDias(fim,-(gGrafN-1));
  return `<div class="row gRelAtalhos gGrafNBts">${at.map(n=>`<button type="button" class="mini${gGrafN===n?' sel':''}" data-g="grafN" data-n="${n}">${n} dias</button>`).join('')}</div>
  ${semPer?'':`<div class="gPerDatas gGrafPer"><label>Período: de<input type="date" data-grafde value="${de}" max="${fim}" min="${somaDias(fim,-89)}"></label><label>até<input type="date" value="${fim}" disabled></label></div>`}`;};
/* filtro de Local dos gráficos: igual ao da Leitura (◀ Local ▶) */
function grafLocNav(){return typeof selSetas==='function'&&window.LOC_OPS?`<div class="gCoLocNav">${selSetas('Local',LOC_OPS,Math.max(0,LOC_OPS.findIndex(o=>o[0]===gLocG)),'data-g="grafLocP" data-n','data-grafsel')}</div>`:`<div class="gForm gGrafFil">${campo({k:'grafLocF',l:'Local',t:'sel',op:[['T','Todos'],['C','Confinamento'],['P','Pasto']],v:gLocG,meia:1})}</div>`;}
/* gráfico de % IMS realizado: o que o curral comeu no dia (realizado, em MS) ÷ peso vivo — dia a dia, para acompanhar o consumo */
function dadosGrafIms(fim){const dias=[];for(let i=gGrafN-1;i>=0;i--)dias.push(somaDias(fim,-i));const ix=gIndice(),set=new Set();
  (typeof HIST!=='undefined'?HIST:[]).forEach(r=>{if(r.dia>=dias[0]&&r.dia<=fim)set.add(nAt(r.curral));});dias.forEach(d=>cochoCurrais(d).forEach(c=>set.add(c)));
  const todos=[...set].filter(c=>(gLocG==='T'||linhaDe(c)===gLocG)&&(typeof curralAtivo!=='function'||curralAtivo(c))).sort(alfa);   // só currais ativos
  const linhas=todos.filter(c=>!gGrafOff.has(c)).map(c=>{let ant=NaN;const cel=dias.map(d=>{const kg=ix.get(d+'|'+c)||0,bi=kg?baseIms(c,d):0,im=kg&&bi?kg/bi:NaN;
      if(!ok(im))return null;const ch=ok(ant)&&ant>0?(im-ant)/ant*100:0,dif=ok(ant)?Math.round(im*100)/100-Math.round(ant*100)/100:0;ant=im;return {im,kg,ch,dif};});
    const v=cel.filter(Boolean),med=v.length?v.reduce((a,x)=>a+x.im,0)/v.length:NaN;
    /* dias sem trato com animais no curral (antes de hoje): no gráfico de linhas contam como 0 */
    const zero=dias.map((d,i)=>!cel[i]&&d<hojeKey()&&baseIms(c,d)>0);return {c,cel,med,zero};});
  return {dias,todos,linhas};}
const gImsTxt=v=>nf(v,2);
/* gráfico de %IMS: só duas cores — subiu do dia anterior = verde claro, baixou = vermelho claro (igual ou 1º dia = sem cor) */
/* variação pequena fica cinza: só muda de cor quando o %IMS sobe ou desce IMS_LIM ou mais em relação ao dia anterior */
const IMS_LIM=0.06;   /* acima de 0,05: só 0,06 ou mais (números com 2 casas) */
const corIms=d=>d>=IMS_LIM-0.005?['#dff3dc','#1b5e20']:d<=-IMS_LIM+0.005?['#fde3e1','#b3261e']:['#e9ecef','#11253d'];
/* gráfico de linhas do %IMS: mesmos dias, mesmo local e só os currais marcados nos botões de cima */
const COR_LIN=['#2e7d32','#1565c0','#c62828','#ef6c00','#6a1b9a','#00838f','#ad1457','#5d4037','#9e9d24','#283593','#00695c','#d84315','#4e342e','#7b1fa2','#0277bd','#558b2f','#e65100','#37474f'];
/* opções do gráfico de linhas: %IMS (o='ims') ou notas de cocho */
const linOpc=()=>GT.o==='ims'?{D:dadosGrafIms(GT.dia),val:x=>x.im,fmt:gImsTxt,eixo:v=>nf(v,2),tit:'%IMS por dia',arq:'IMS',nota:'Um curral com %IMS muito diferente (ex.: MANGUEIRA) achata as outras linhas: desmarque ele para ver melhor.'}
  :{D:dadosGraf(GT.dia),val:x=>+x.nota,fmt:notaTxt,eixo:v=>nf(v,1),tit:'Notas de cocho por dia',arq:'notas',nota:'Nota de cada leitura de cocho por dia.'};
function linhasImsSVG(D,O){O=O||linOpc();const val=O.val;const L=D.linhas.filter(o=>o.cel.some(Boolean)).map(o=>o.zero&&O.arq==='IMS'?Object.assign({},o,{cel:o.cel.map((x,i)=>x||(o.zero[i]?{im:0,kg:0,dif:0}:null))}):o);if(!L.length)return '';
  const vs=L.flatMap(o=>o.cel.filter(Boolean).map(val)).filter(v=>ok(v));if(!vs.length)return '';let mn=Math.min(...vs),mx=Math.max(...vs);if(mx-mn<0.2){mn-=0.1;mx+=0.1;}const pad=(mx-mn)*0.08,neg=mn<0;mn=neg?mn-pad:Math.max(0,mn-pad);mx+=pad;
  const W=640,H=340,E=70,Dt=24,T=16,B=46,n=D.dias.length,xw=(W-E-Dt)/Math.max(1,n-1),X=i=>E+(n>1?i*xw:(W-E-Dt)/2),Y=v=>T+(H-T-B)*(1-(v-mn)/(mx-mn||1));
  let g='';for(let k=0;k<=4;k++){const v=mn+(mx-mn)*k/4,y=Y(v);g+=`<line x1="${E}" x2="${W-Dt}" y1="${y}" y2="${y}" stroke="#e3e8e3"/><text x="${E-8}" y="${y+6}" text-anchor="end" font-size="19" fill="#6b7a6b">${O.eixo(v)}</text>`;}
  const passo=Math.ceil(n/6);D.dias.forEach((d,i)=>{if(i%passo&&i!==n-1)return;g+=`<text x="${X(i)}" y="${H-B+28}" text-anchor="middle" font-size="19" fill="#6b7a6b">${d.slice(8)}/${d.slice(5,7)}</text>`;});
  const ls=L.map((o,k)=>{const cor=COR_LIN[k%COR_LIN.length];let dPath='',pts='';o.cel.forEach((x,i)=>{if(!x||!ok(val(x)))return;const v=val(x);dPath+=(dPath&&o.cel[i-1]&&ok(val(o.cel[i-1]))?'L':'M')+X(i).toFixed(1)+','+Y(v).toFixed(1);pts+=`<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="5" fill="${cor}"><title>${esc(o.c)} · ${dB(D.dias[i]).slice(0,5)} · ${O.fmt(v)}</title></circle>`;});
    return `<path d="${dPath}" fill="none" stroke="${cor}" stroke-width="3.5" stroke-linejoin="round"/>${pts}`;}).join('');
  const leg=L.map((o,k)=>`<span><i style="background:${COR_LIN[k%COR_LIN.length]}"></i>${esc(o.c.replace(/^P-/,''))}</span>`).join('');
  return `<h3 class="gSubT">📈 ${O.tit} (linhas)</h3><div class="row compart fz3"><button class="verde" data-g="pdfLinIms">📄 PDF</button><button class="verde" data-g="imgLinIms">🖼 Foto</button><button class="verde" data-g="xlsLinIms">📊 Excel</button></div><div class="gLinIms"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Gráfico de linhas">${g}${ls}</svg></div><div class="gLinLeg">${leg}</div>
    <p class="note">Mostra só os currais marcados nos botões de cima. ${O.nota}</p>`;}
/* PDF / Foto do gráfico de linhas: desenha o mesmo SVG numa imagem com título e legenda */
function imagemLinIms(pdf){const fim=GT.dia,O=linOpc(),D=O.D,h=linhasImsSVG(D,O),m=h.match(/<svg[\s\S]*<\/svg>/);if(!m)return toast('Nada para mostrar');
  const L=D.linhas.filter(o=>o.cel.some(Boolean)),svg=m[0].replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="680" font-family="Arial" ').replace(/<title>[^<]*<\/title>/g,'');
  const img=new Image();img.onload=()=>{const W=1320,top=96,lgH=Math.ceil(L.length/5)*34+20,H=top+680+lgH+20,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#11253d';x.fillRect(0,0,W,72);x.fillStyle='#a7bc09';x.fillRect(0,72,W,5);
    x.fillStyle='#fff';x.font='bold 28px Arial';x.fillText(`${O.tit} · ${D.dias.length} dias`,20,36);x.fillStyle='#c8dd1e';x.font='bold 17px Arial';x.fillText(`${dB(D.dias[0])} a ${dB(D.dias[D.dias.length-1])} · Gestão de Tratos · FJK`,20,62);
    x.drawImage(img,20,top);let lx=30,ly=top+700;L.forEach((o,k)=>{if(k&&k%5===0){lx=30;ly+=34;}x.fillStyle=COR_LIN[k%COR_LIN.length];x.fillRect(lx,ly-6,26,6);x.fillStyle='#11253d';x.font='bold 18px Arial';x.fillText(o.c.replace(/^P-/,''),lx+34,ly);lx+=250;});
    cv.toBlob(async b=>{const n=`Grafico de linhas ${O.arq} ${dB(fim).replace(/\//g,'-')}`;try{if(pdf)return await compartilharArquivo(await pngsParaPdf([b]),n+'.pdf','application/pdf');await compartilharArquivo(b,n+'.png','image/png');}catch(e){toast(pdf?'Não consegui gerar o PDF':'Não consegui gerar a imagem');}},'image/png');};
  img.onerror=()=>toast('Não consegui gerar a imagem');img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);}
function xlsLinIms(){const O=linOpc(),D=O.D,L=D.linhas.filter(o=>o.cel.some(Boolean));const cab=['Curral'].concat(D.dias.map(d=>dB(d).slice(0,5)),['Média']);
  const med=o=>{const v=o.cel.filter(x=>x&&ok(O.val(x))).map(O.val);return v.length?v.reduce((a,b)=>a+b,0)/v.length:NaN;};
  gExcel(`Grafico linhas ${O.arq} ate ${dB(GT.dia).replace(/\//g,'-')}`,[[O.tit,cab,L.map(o=>[xc(o.c)].concat(o.cel.map(x=>x&&ok(O.val(x))?xc(O.val(x),'dec'):xc('')),[xc(med(o),'dec')])),[16].concat(D.dias.map(()=>8),[9])]]);}
function tCochoGrafIms(fim){const D=dadosGrafIms(fim);setTimeout(()=>{const t=document.querySelector('#gBox .gHeatIms');const bx=t&&t.closest('.tablebox');if(bx)bx.scrollLeft=bx.scrollWidth;},30);   // abre mostrando os dias mais recentes
  const cab=D.dias.map(d=>`<th>${d.slice(8)}<small>${d.slice(5,7)}</small></th>`).join('');
  const rows=D.linhas.map(o=>`<tr><th class="gHc${/^P-/.test(o.c)?' p':''}" title="${esc(o.c)}">${esc(o.c.replace(/^P-/,''))}</th>${o.cel.map((x,i)=>{if(!x)return `<td class="vazio" data-g="celGraf" data-c="${esc(o.c)}" data-d="${D.dias[i]}">·</td>`;const [bg,fg]=corIms(x.dif);
      return `<td class="gHims" style="background:${bg};color:${fg}" data-g="celGraf" data-c="${esc(o.c)}" data-d="${D.dias[i]}">${gImsTxt(x.im)}</td>`;}).join('')}<td class="gHm">${ok(o.med)?gImsTxt(o.med):'—'}</td></tr>`).join('');
  const cw=Math.max(5,Math.min(18,Math.max(...D.linhas.map(o=>o.c.replace(/^P-/,'').length),4)+1));
  return `${voltar('Leitura de cocho')}<section class="panel"><h2>Gráfico de %IMS · ${gGrafN} dias</h2>
    ${navData('gGrafDia',fim,'Até o dia')}
    ${grafLocNav()}
    ${grafNBts(fim)}
    ${rows?`<div class="row compart fz3"><button class="verde" data-g="pdfGraf">📄 PDF</button><button class="verde" data-g="imgGraf">🖼 Foto</button><button class="verde" data-g="xlsGraf">📊 Excel</button></div>`:''}
    ${grafTodosBts(D)}
    <div class="gChips">${D.todos.map(c=>`<button data-g="grafCur" data-c="${esc(c)}" class="${gGrafOff.has(c)?'':'sel'}">${esc(c)}</button>`).join('')}</div>
    ${rows?`<div class="tablebox"><table class="gHeat gHeatIms" style="--cw:${cw}ch"><colgroup><col class="cC">${D.dias.map(()=>'<col class="cD">').join('')}<col class="cM"></colgroup><thead><tr><th class="gHc">Local</th>${cab}<th class="gHm">Méd.</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">% IMS = matéria seca realizada no dia ÷ peso vivo projetado × 100. Verde = subiu mais de 0,05 em relação ao dia anterior · vermelho = desceu mais de 0,05 · cinza = variação menor · ponto = sem trato. Toque num quadro para ver os kg.</p>${linhasImsSVG(D)}`:'<p class="note">Nenhum trato nesse período.</p>'}</section>`;}
function imagemGrafIms(pdf){const fim=GT.dia,D=dadosGrafIms(fim);if(!D.linhas.length)return toast('Nada para mostrar');
  const mc=document.createElement('canvas').getContext('2d');mc.font='bold 15px Arial';const esq=Math.max(120,Math.ceil(Math.max(...D.linhas.map(o=>mc.measureText(o.c).width)))+30),cw=52,ch=34,top=112,W=esq+cw*gGrafN+70+20,H=top+ch*D.linhas.length+80,cv=document.createElement('canvas'),s=2;cv.width=W*s;cv.height=H*s;
  const x=cv.getContext('2d');x.scale(s,s);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#11253d';x.fillRect(0,0,W,72);x.fillStyle='#a7bc09';x.fillRect(0,72,W,5);
  x.fillStyle='#fff';x.font='bold 22px Arial';x.fillText(`Gráfico de %IMS · ${gGrafN} dias`,16,32);x.font='bold 13px Arial';x.fillStyle='#c8dd1e';x.fillText(`${dB(D.dias[0])} a ${dB(fim)} · Gestão de Tratos · FJK`,16,56);
  x.textAlign='center';x.font='bold 13px Arial';D.dias.forEach((d,i)=>{x.fillStyle='#5d6b7a';x.fillText(d.slice(8)+'/'+d.slice(5,7),esq+cw*i+cw/2,top-10);});x.fillText('Média',esq+cw*gGrafN+35,top-10);
  D.linhas.forEach((o,r)=>{const y=top+ch*r;x.textAlign='left';x.fillStyle='#11253d';x.font='bold 15px Arial';x.fillText(o.c,16,y+ch/2+5);
    o.cel.forEach((c,i)=>{const cx=esq+cw*i;if(c){const [bg,fg]=corIms(c.dif);x.fillStyle=bg;x.beginPath();x.roundRect?x.roundRect(cx+2,y+2,cw-4,ch-4,5):x.rect(cx+2,y+2,cw-4,ch-4);x.fill();x.fillStyle=fg;x.font='bold 14px Arial';}else{x.fillStyle='#c4ccd5';x.font='15px Arial';}
      x.textAlign='center';x.fillText(c?gImsTxt(c.im):'·',cx+cw/2,y+ch/2+5);});
    x.fillStyle='#11253d';x.font='bold 15px Arial';x.fillText(ok(o.med)?gImsTxt(o.med):'—',esq+cw*gGrafN+35,y+ch/2+5);});
  x.textAlign='left';x.fillStyle='#5d6b7a';x.font='12px Arial';const ly=top+ch*D.linhas.length+26;
  x.fillText('% IMS = MS realizada no dia ÷ peso vivo projetado × 100',16,ly);x.fillText('Verde = subiu mais de 0,05 em relação ao dia anterior · vermelho = desceu mais de 0,05 · cinza = variação menor · ponto = sem trato',16,ly+18);
  cv.toBlob(async b=>{const n=`Gráfico de IMS ${dB(fim).replace(/\//g,'-')}`;try{if(pdf)return await compartilharArquivo(await pngsParaPdf([b]),n+'.pdf','application/pdf');await compartilharArquivo(b,n+'.png','image/png');}catch(e){toast(pdf?'Não consegui gerar o PDF':'Não consegui gerar a imagem');}},'image/png');}
function xlsGrafIms(){const D=dadosGrafIms(GT.dia);const cab=['Curral'].concat(D.dias.map(d=>dB(d).slice(0,5)),['Média']);
  gExcel(`IMS realizado ate ${dB(GT.dia).replace(/\//g,'-')}`,[['% IMS',cab,D.linhas.map(o=>[xc(o.c)].concat(o.cel.map(x=>x?xc(x.im,'dec'):xc('')),[xc(o.med,'dec')])),[16].concat(D.dias.map(()=>8),[9])],
    ['Kg realizado',cab.slice(0,-1),D.linhas.map(o=>[xc(o.c)].concat(o.cel.map(x=>x?xc(x.kg,'int'):xc('')))),[16].concat(D.dias.map(()=>9))]]);}
/* v539: Gráfico de consumo kg e % IMS (barras, igual ao da leitura de cocho) — um gráfico por curral, 7/10/15/30 dias ou período (até 90) */
function dadosGrafBar(fim){const B=dadosGrafIms(fim),ix=gIndice(),hj=hojeKey(),r2=v=>Math.round(v*100)/100;
  const cur=B.linhas.map(o=>{const c=o.c;let ant=(()=>{const d0=somaDias(B.dias[0],-1),kg=ix.get(d0+'|'+c)||0,bi=kg?baseIms(c,d0):0;return kg&&bi?kg/bi:NaN;})();
    const D=B.dias.map(d=>{let kg=ix.get(d+'|'+c)||0,bi=baseIms(c,d),ims=kg&&bi?kg/bi:NaN,prev=false;
      if(d>=hj){const lt=G.it[idLeit(d,c)];if(lt&&!lt.del&&+lt.novo>0){kg=+lt.novo;ims=lt.ims>0?+lt.ims:(bi?kg/bi:NaN);prev=true;}}
      const v=kg&&ok(ims)&&ok(ant)&&ant>0?(r2(ims)===r2(ant)?0:(ims/ant-1)*100):NaN;if(kg&&ok(ims))ant=ims;return {d,kg,ims,var:v,prev};});
    const L=gTodos('lote').filter(l=>curralEm(l,fim)===c&&cabPres(l,fim)>0),cab=L.reduce((a,l)=>a+cabPres(l,fim),0),cats=[...new Set(L.map(l=>catNorm(l.cat)||l.nome).filter(Boolean))].join(', ');
    const V=D.filter(x=>x.kg&&ok(x.ims)&&!x.prev);
    return {c,D,info:[cab?nf(cab)+' cab':'',cats].filter(Boolean).join(' · '),mKg:V.length?V.reduce((a,x)=>a+x.kg,0)/V.length:NaN,mIms:V.length?V.reduce((a,x)=>a+x.ims,0)/V.length:NaN};}).filter(o=>o.D.some(x=>x.kg));
  return {dias:B.dias,todos:B.todos,linhas:cur};}
const barAlt=D=>{const IM=D.filter(x=>x.kg&&ok(x.ims)).map(x=>x.ims),mn=IM.length?Math.min(...IM):0,mx=IM.length?Math.max(...IM):0,mk=Math.max(1,...D.map(x=>x.kg));
  return x=>ok(x.ims)&&mx>0?(mx>mn?Math.round(55+(x.ims-mn)/(mx-mn)*45):100):Math.max(55,Math.round(x.kg/mk*100));};
const barVarTxt=v=>!ok(v)?'':Math.abs(v)<0.05?'<i class="gCoG7Var eq">0,0%</i>':`<i class="gCoG7Var ${v>0?'up':'dn'}">${v>0?'▲ +':'▼ '}${v.toFixed(1).replace('.',',')}%</i>`;
function barCurralHTML(o){const D=o.D,alt=barAlt(D),n=D.length;
  return `<div class="gCoG7 gBarCur"><div class="gCoG7Tit">${esc(o.c)}${o.info?` <span class="gBarInfo">· ${esc(o.info)}</span>`:''}${ok(o.mKg)?` <span class="gBarMed">média ${nf(o.mKg)} kg · ${pc(o.mIms,2)}</span>`:''}</div>
    <div class="gBarRol"><div class="gCoG7Bars" style="grid-template-columns:repeat(${n},minmax(${n>10?54:0}px,1fr));${n>10?`min-width:${n*58}px;`:''}padding-top:34px!important">${D.map(x=>{const h=x.kg?alt(x):0;
      return `<div class="gCoG7Col"><div class="gCoG7Area">${x.kg&&ok(x.var)?`<span class="gCoG7VarW" style="bottom:calc(${h}% + 3px)">${barVarTxt(x.var)}</span>`:''}${x.prev?`<small class="gCoG7Pv" style="bottom:calc(${h}% + ${ok(x.var)?17:2}px)">previsto</small>`:''}<div class="gCoG7Bar${x.kg?'':' vazio'}${x.prev?' gCoG7Prev':''}" style="height:${x.kg?h:100}%">${x.kg?`<div class="gCoBx gCoBxIms"><small>IMS</small><b>${ok(x.ims)?pc(x.ims,2):'—'}</b></div><div class="gCoBx gCoBxKg"><small>KG</small><b>${nf(x.kg)}</b></div>`:'<span>sem<br>trato</span>'}</div></div><small>${diaBR(x.d).slice(0,5)}</small></div>`;}).join('')}</div></div></div>`;}
function tCochoGrafBar(fim){const D=dadosGrafBar(fim);setTimeout(()=>document.querySelectorAll('#gBox .gBarRol').forEach(b=>{b.scrollLeft=b.scrollWidth;}),30);
  return `${voltar('Leitura de cocho')}<section class="panel"><h2>Gráfico de consumo kg e % IMS · ${gGrafN} dias</h2>
    ${navData('gGrafDia',fim,'Até o dia')}
    ${grafLocNav()}
    ${grafNBts(fim)}
    ${D.linhas.length?`<div class="row compart fz3"><button class="verde" data-g="pdfGraf">📄 PDF</button><button class="verde" data-g="imgGraf">🖼 Foto</button><button class="verde" data-g="xlsGraf">📊 Excel</button></div>`:''}
    ${grafTodosBts(D)}
    <div class="gChips">${D.todos.map(c=>`<button data-g="grafCur" data-c="${esc(c)}" class="${gGrafOff.has(c)?'':'sel'}">${esc(c)}</button>`).join('')}</div>
    ${D.linhas.length?D.linhas.map(barCurralHTML).join('')+`<p class="note">Barra = kg realizado no dia, com o % IMS (MS ÷ peso vivo projetado). ▲/▼ = variação do % IMS em relação ao dia anterior. Azul tracejado = previsto de hoje (leitura de cocho).</p>`:'<p class="note">Nenhum trato nesse período.</p>'}</section>`;}
/* imagem: um bloco por curral; muitos currais ou muitos dias viram mais de uma página */
async function imagemGrafBar(pdf){const fim=GT.dia,D=dadosGrafBar(fim);if(!D.linhas.length)return toast('Nada para mostrar');
  const n=D.dias.length,cw=n<=10?96:n<=15?74:62,esq=20,W=Math.max(820,esq*2+cw*n),bh=290,top=92,s0=2,maxPx=14e6;
  const s=(W*s0*(top+bh)*s0)>maxPx?1:s0,porPag=Math.max(1,Math.floor(maxPx/(W*s*bh*s))-1),pags=[];for(let i=0;i<D.linhas.length;i+=porPag)pags.push(D.linhas.slice(i,i+porPag));
  const rr=(x,a,b,w,h,r)=>{x.beginPath();x.roundRect?x.roundRect(a,b,w,h,r):x.rect(a,b,w,h);};
  const blobs=[];for(let p=0;p<pags.length;p++){const P=pags[p],H=top+bh*P.length+40,cv=document.createElement('canvas');cv.width=W*s;cv.height=H*s;const x=cv.getContext('2d');x.scale(s,s);
    x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#11253d';x.fillRect(0,0,W,72);x.fillStyle='#a7bc09';x.fillRect(0,72,W,5);
    x.textAlign='left';x.fillStyle='#fff';x.font='bold 22px Arial';x.fillText(`Gráfico de consumo kg e % IMS · ${n} dias`,16,32);x.font='bold 13px Arial';x.fillStyle='#c8dd1e';x.fillText(`${dB(D.dias[0])} a ${dB(fim)} · Gestão de Tratos · FJK${pags.length>1?` · página ${p+1} de ${pags.length}`:''}`,16,56);
    P.forEach((o,r)=>{const y0=top+bh*r,alt=barAlt(o.D),aT=y0+70,aH=170;
      x.textAlign='left';x.fillStyle='#2e6b2f';x.font='bold 17px Arial';x.fillText(o.c,esq,y0+24);const w0=x.measureText(o.c).width;
      x.fillStyle='#5d6b7a';x.font='13px Arial';x.fillText([o.info,ok(o.mKg)?`média ${nf(o.mKg)} kg · ${pc(o.mIms,2)}`:''].filter(Boolean).join(' · '),esq+w0+10,y0+24);
      o.D.forEach((d,i)=>{const cx=esq+cw*i,bw=cw-8,bx=cx+4,h=d.kg?alt(d)/100*aH:aH,by=aT+aH-h;
        if(!d.kg){x.fillStyle='#eeeeee';rr(x,bx,aT,bw,aH,6);x.fill();x.fillStyle='#888';x.font='11px Arial';x.textAlign='center';x.fillText('sem trato',bx+bw/2,aT+aH/2);}
        else{x.fillStyle=d.prev?'#90caf9':'#2e6b2f';rr(x,bx,by,bw,h,6);x.fill();if(d.prev){x.setLineDash([5,4]);x.strokeStyle='#1565c0';x.lineWidth=2;rr(x,bx,by,bw,h,6);x.stroke();x.setLineDash([]);}
          const bxw=bw-10,bxx=bx+5;x.fillStyle='#fff';rr(x,bxx,by+6,bxw,34,5);x.fill();x.fillStyle=d.prev?'#1565c0':'#2e6b2f';x.textAlign='center';x.font='bold 9px Arial';x.fillText('IMS',bx+bw/2,by+17);x.font=`bold ${cw<70?12:14}px Arial`;x.fillText(ok(d.ims)?pc(d.ims,2):'—',bx+bw/2,by+34);
          x.fillStyle='#dde3e8';rr(x,bxx,by+44,bxw,34,5);x.fill();x.fillStyle='#11253d';x.font='bold 9px Arial';x.fillText('KG',bx+bw/2,by+55);x.font=`bold ${cw<70?12:14}px Arial`;x.fillText(nf(d.kg),bx+bw/2,by+72);
          let ty=by-6;if(ok(d.var)){const v=d.var,eq=Math.abs(v)<0.05;x.fillStyle=eq?'#1565c0':v>0?'#2e7d32':'#c62828';x.font=`bold ${cw<70?10:12}px Arial`;x.fillText(eq?'0,0%':(v>0?'▲ +':'▼ ')+v.toFixed(1).replace('.',',')+'%',bx+bw/2,ty);ty-=14;}
          if(d.prev){x.fillStyle='#1565c0';x.font='bold 10px Arial';x.fillText('PREVISTO',bx+bw/2,ty);}}
        x.fillStyle='#5d6b7a';x.font='12px Arial';x.textAlign='center';x.fillText(diaBR(d.d).slice(0,5),bx+bw/2,aT+aH+18);});
      x.strokeStyle='#e3e8dc';x.lineWidth=1;x.beginPath();x.moveTo(esq,y0+bh-8);x.lineTo(W-esq,y0+bh-8);x.stroke();});
    x.textAlign='left';x.fillStyle='#5d6b7a';x.font='12px Arial';x.fillText('Barra = kg realizado no dia, com o % IMS (MS ÷ peso vivo projetado) · ▲/▼ = variação do % IMS em relação ao dia anterior · azul tracejado = previsto de hoje',16,H-16);
    blobs.push(await new Promise(r=>cv.toBlob(r,'image/png')));}
  const nm=`Grafico de barras consumo kg e IMS ${dB(fim).replace(/\//g,'-')}`;
  try{if(pdf)return await compartilharArquivo(await pngsParaPdf(blobs),nm+'.pdf','application/pdf');await compartilharVarios(blobs,blobs.map((b,i)=>nm+(blobs.length>1?` (${i+1})`:'')+'.png'));}catch(e){toast(pdf?'Não consegui gerar o PDF':'Não consegui gerar a imagem');}}
function xlsGrafBar(){const D=dadosGrafBar(GT.dia),L=[];D.linhas.forEach(o=>o.D.forEach(x=>{if(x.kg)L.push([xc(o.c),xc(x.d,'dia'),xc(x.prev?'Previsto':'Realizado'),xc(x.kg,'int'),xc(x.ims,'dec'),xc(ok(x.var)?x.var/100:NaN,'pct')]);}));
  gExcel(`Consumo kg e IMS ate ${dB(GT.dia).replace(/\//g,'-')}`,[['Consumo kg e % IMS',['Curral','Data','Tipo','Kg','% IMS','Variação % IMS'],L,[16,11,11,10,9,14]]]);}
function tCochoGraf(t){if(!t._ini){t._ini=1;gGrafOff.clear();}   /* ao abrir o gráfico, todos os currais começam marcados */
  if(t.o)GT.o=t.o;const fim=t.dia||GT.dia||hojeKey();GT.dia=fim;if(GT.o==='ims')return tCochoGrafIms(fim);if(GT.o==='bar')return tCochoGrafBar(fim);const D=dadosGraf(fim);
  const cab=D.dias.map(d=>`<th>${d.slice(8)}<small>${d.slice(5,7)}</small></th>`).join('');
  const rows=D.linhas.map(o=>{const ns=o.cel.filter(x=>x&&x.nota!=null&&!x.semTrato),med=ns.length?ns.reduce((a,x)=>a+x.nota,0)/ns.length:NaN;
    return `<tr><th class="gHc${/^P-/.test(o.c)?' p':''}" title="${esc(o.c)}">${esc(o.c.replace(/^P-/,''))}</th>${o.cel.map((x,i)=>{if(!x)return `<td class="vazio" data-g="celGraf" data-c="${esc(o.c)}" data-d="${D.dias[i]}">·</td>`;const [bg,fg]=corNota(x.pct);
      return `<td style="background:${bg};color:${fg}" data-g="celGraf" data-c="${esc(o.c)}" data-d="${D.dias[i]}">${notaLt(x)}</td>`;}).join('')}<td class="gHm">${ok(med)?(med>0?'+':'')+nf(med,1):'—'}</td></tr>`;}).join('');
  const notas=gCfg().notas.slice().sort((a,b)=>a.n-b.n);
  const cw=Math.max(5,Math.min(18,Math.max(...D.linhas.map(o=>o.c.replace(/^P-/,'').length),4)+1));
  return `${voltar('Leitura de cocho')}<section class="panel"><h2>Gráfico de notas · ${gGrafN} dias</h2>
    ${navData('gGrafDia',fim,'Até o dia')}
    ${grafLocNav()}
    ${grafNBts(fim)}
    ${rows?`<div class="row compart fz3"><button class="verde" data-g="pdfGraf">📄 PDF</button><button class="verde" data-g="imgGraf">🖼 Foto</button><button class="verde" data-g="xlsGraf">📊 Excel</button></div>`:''}
    ${grafTodosBts(D)}
    <div class="gChips">${D.todos.map(c=>`<button data-g="grafCur" data-c="${esc(c)}" class="${gGrafOff.has(c)?'':'sel'}">${esc(c)}</button>`).join('')}</div>
    ${rows?`<div class="tablebox"><table class="gHeat" style="--cw:${cw}ch"><colgroup><col class="cC">${D.dias.map(()=>'<col class="cD">').join('')}<col class="cM"></colgroup><thead><tr><th class="gHc">Local</th>${cab}<th class="gHm">Méd.</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="gLegNota">${notas.map(x=>{const [bg,fg]=corNota(x.p);return `<span style="background:${bg};color:${fg}">${notaTxt(x.n)}<small>${x.p>0?'+':''}${nf(x.p,0)}%</small></span>`;}).join('')}</div>
    <p class="note">Verde = aumentou o trato · vermelho = diminuiu · cinza = manteve · ponto = sem leitura. Toque num quadro para ver os kg.</p>${linhasImsSVG(D)}`:'<p class="note">Nenhuma leitura nesse período.</p>'}</section>`;}
function imagemGraf(pdf){const fim=GT.dia,D=dadosGraf(fim);if(!D.linhas.length)return toast('Nada para mostrar');
  const mc=document.createElement('canvas').getContext('2d');mc.font='bold 15px Arial';const esq=Math.max(120,Math.ceil(Math.max(...D.linhas.map(o=>mc.measureText(o.c).width)))+30),cw=46,ch=34,top=112,W=esq+cw*gGrafN+70+20,H=top+ch*D.linhas.length+110,cv=document.createElement('canvas'),s=2;cv.width=W*s;cv.height=H*s;
  const x=cv.getContext('2d');x.scale(s,s);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#11253d';x.fillRect(0,0,W,72);x.fillStyle='#a7bc09';x.fillRect(0,72,W,5);
  x.fillStyle='#fff';x.font='bold 22px Arial';x.fillText(`Gráfico de notas · ${gGrafN} dias`,16,32);x.font='bold 13px Arial';x.fillStyle='#c8dd1e';x.fillText(`${dB(D.dias[0])} a ${dB(fim)} · Gestão de Tratos · FJK`,16,56);
  x.textAlign='center';x.font='bold 13px Arial';D.dias.forEach((d,i)=>{x.fillStyle='#5d6b7a';x.fillText(d.slice(8)+'/'+d.slice(5,7),esq+cw*i+cw/2,top-10);});x.fillText('Média',esq+cw*gGrafN+35,top-10);
  D.linhas.forEach((o,r)=>{const y=top+ch*r;x.textAlign='left';x.fillStyle='#11253d';x.font='bold 15px Arial';x.fillText(o.c,16,y+ch/2+5);
    o.cel.forEach((c,i)=>{const cx=esq+cw*i;if(c){const [bg,fg]=corNota(c.pct);x.fillStyle=bg;x.beginPath();x.roundRect?x.roundRect(cx+2,y+2,cw-4,ch-4,5):x.rect(cx+2,y+2,cw-4,ch-4);x.fill();x.fillStyle=fg;x.font='bold 15px Arial';}else{x.fillStyle='#c4ccd5';x.font='15px Arial';}
      x.textAlign='center';x.fillText(c?notaLt(c):'·',cx+cw/2,y+ch/2+5);});
    const ns=o.cel.filter(c=>c&&c.nota!=null),m=ns.length?ns.reduce((a,c)=>a+c.nota,0)/ns.length:NaN;x.fillStyle='#11253d';x.font='bold 15px Arial';x.fillText(ok(m)?(m>0?'+':'')+nf(m,1):'—',esq+cw*gGrafN+35,y+ch/2+5);});
  const ns=gCfg().notas.slice().sort((a,b)=>a.n-b.n),ly=top+ch*D.linhas.length+30,lw=Math.min(54,(W-32)/ns.length);
  ns.forEach((n,i)=>{const [bg,fg]=corNota(n.p),lx=16+lw*i;x.fillStyle=bg;x.fillRect(lx,ly,lw-3,30);x.fillStyle=fg;x.textAlign='center';x.font='bold 13px Arial';x.fillText(notaTxt(n.n),lx+lw/2-1,ly+14);x.font='10px Arial';x.fillText((n.p>0?'+':'')+nf(n.p,0)+'%',lx+lw/2-1,ly+26);});
  x.textAlign='left';x.fillStyle='#5d6b7a';x.font='12px Arial';x.fillText('Verde = aumentou o trato · vermelho = diminuiu · cinza = manteve · ponto = sem leitura',16,ly+52);
  cv.toBlob(async b=>{const n=`Gráfico de notas ${dB(fim).replace(/\//g,'-')}`;try{if(pdf)return await compartilharArquivo(await pngsParaPdf([b]),n+'.pdf','application/pdf');await compartilharArquivo(b,n+'.png','image/png');}catch(e){toast(pdf?'Não consegui gerar o PDF':'Não consegui gerar a imagem');}},'image/png');}

/* ---------- Excel ---------- */
const XS={int:4,dec:11,rs:12,pct:14,dia:2};
const xc=(v,f)=>(v==null||(typeof v==='number'&&!isFinite(v)))?{v:''}:(f?{v:f==='dia'?diaSer(v):v,s:XS[f]}:{v});
const diaSer=k=>{const [y,m,d]=k.split('-').map(Number);return (Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/864e5;};
async function gExcel(nome,abas){
  try{const ws=abas.map(([n,cab,ls,w])=>[n.slice(0,31),[cab.map(t=>({v:t,s:1})),...ls],w||cab.map(()=>14)]);
    const blob=montarXlsx(ws);await compartilharArquivo(blob,nome.replace(/[\\/:*?"<>|]/g,'-')+'.xlsx',blob.type);}
  catch(e){toast('Não consegui gerar o Excel');}
}
/* insumos que entraram no cocho (pela fórmula da ração do lote naquele dia) */
function somaInsumos(acc,x){if(!x||!x.cp||!(x.mn>0))return;x.cp.itens.forEach(i=>{const k=i.nome,o=acc[k]||(acc[k]={kg:0,rs:0});const kg=x.mn*i.pMN/100;o.kg+=kg;if(ok(i.preco))o.rs+=kg*i.preco/1000;});}
const tabInsumos=acc=>{const e=Object.entries(acc).sort((a,b)=>b[1].kg-a[1].kg);if(!e.length)return '';const tk=e.reduce((a,[,o])=>a+o.kg,0),tr=e.reduce((a,[,o])=>a+o.rs,0);
  return `<div class="tablebox"><table class="gInsTab"><thead><tr><th>Insumo</th><th>kg (MN)</th><th>Custo</th></tr></thead><tbody>${e.map(([n,o])=>`<tr><td>${esc(n)}</td><td>${nf(o.kg)}</td><td>${rs(o.rs)}</td></tr>`).join('')}
  <tr class="grp"><td>Total</td><td>${nf(tk)}</td><td>${rs(tr)}</td></tr></tbody></table></div>`;};

/* ---------- imagens dos relatórios (mesmo padrão das imagens dos tratos) ----------
   secoes: [{cab:'título', cols:[[nome,largura,'l'|'c'|'r'],...], linhas:[[...]], total:[...]|null, cores:[[...]]}] */
function gImagem(titulo,secoes){
  const W0=Math.max(...secoes.map(s=>s.cols.reduce((a,c)=>a+c[1],0))),M=30,W=M*2+W0,RH=44,esc0=2,F='-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
  let H=120;const todas=[...secoes,...(secoes.depois||[])];todas.forEach(s=>{H+=50+(s.cols.some(c=>c[0])?40:6)+RH*s.linhas.length+(s.total?52:0)+24;});H+=20+(secoes.totalGeral?(secoes.depois?96:70):0);
  /* o iPhone não desenha canvas com mais de ~16,7 milhões de pixels: relatório comprido baixa a resolução; comprido demais avisa */
  const esc=Math.min(esc0,Math.sqrt(15e6/(W*H)));if(esc<0.7){const e=new Error('grande');e.grande=true;throw e;}
  const cv=document.createElement('canvas');cv.width=Math.floor(W*esc);cv.height=Math.floor(H*esc);const c=cv.getContext('2d');c.scale(esc,esc);
  c.fillStyle='#ffffff';c.fillRect(0,0,W,H);c.fillStyle='#11253d';c.fillRect(0,0,W,90);c.fillStyle='#a7bc09';c.fillRect(0,90,W,6);
  c.textBaseline='middle';c.fillStyle='#ffffff';let fs=30;c.font=`700 ${fs}px ${F}`;while(c.measureText(titulo).width>W-2*M&&fs>18){fs--;c.font=`700 ${fs}px ${F}`;}const umaL=secoes.umaLinha;c.fillText(titulo,M,umaL?46:40);
  if(!umaL){c.font=`600 16px ${F}`;c.fillStyle='#c8dd1e';c.fillText('Gestão de Tratos · FJK',M,70);}
  /* sem 'Gerado em' no canto (pedido) */
  let y=120,tgFeito=false;
  /* total geral (soma de todas as seções): azul escuro, destacado no fim */
  const desTG=()=>{tgFeito=true;const TG=secoes.totalGeral;if(TG){const cols=TG.cols,px=(k,a)=>{let x=M;for(let i=0;i<k;i++)x+=cols[i][1];const w=cols[k][1];return a==='l'?x+8:a==='c'?x+w/2:x+w-8;};
    c.fillStyle='#11253d';c.fillRect(M,y,W-2*M,56);c.fillStyle='#a7bc09';c.fillRect(M,y,W-2*M,4);c.font=`800 22px ${F}`;
    TG.v.forEach((v,k)=>{if(v==null||v===''||!cols[k])return;const a=cols[k][2];c.textAlign=a==='l'?'left':a==='c'?'center':'right';c.fillStyle=/^(Carregado|Realizado)$/.test(cols[k][0])?'#c8dd1e':'#ffffff';c.fillText(String(v),k===0?M+12:px(k,a),y+31);});y+=56+30;}};
  todas.forEach((s,iS)=>{if(iS===secoes.length&&!tgFeito)desTG();const cols=s.cols,px=(k,a)=>{let x=M;for(let i=0;i<k;i++)x+=cols[i][1];const w=cols[k][1];return a==='l'?x+8:a==='c'?x+w/2:x+w-8;};
    const al=a=>a==='l'?'left':a==='c'?'center':'right';
    c.fillStyle='#f3f7dc';c.fillRect(M,y,W-2*M,44);c.fillStyle='#a7bc09';c.fillRect(M,y,6,44);c.fillStyle='#11253d';c.font=`700 22px ${F}`;c.textAlign='left';c.fillText(s.cab,M+16,y+22);y+=50;
    if(cols.some(x=>x[0])){c.font=`700 14px ${F}`;c.fillStyle='#5d6b7a';cols.forEach(([t,w,a],k)=>{c.textAlign=al(a);const ln=String(t).toUpperCase().split('\n');ln.forEach((tx,q)=>c.fillText(tx,px(k,a),ln.length>1?y+11+q*17:y+20));});y+=40;c.fillStyle='#dde3ea';c.fillRect(M,y-2,W-2*M,2);}else y+=6;
    s.linhas.forEach((l,i)=>{if(i%2){c.fillStyle='#f7f9fb';c.fillRect(M,y,W-2*M,RH);}
      l.forEach((v,k)=>{if(!cols[k])return;const a=cols[k][2];c.textAlign=al(a);c.font=(k===0?'700 ':'500 ')+'19px '+F;c.fillStyle=(s.cores&&s.cores[i]&&s.cores[i][k])||'#11253d';
        let t=String(v??''),f=19;while(c.measureText(t).width>cols[k][1]-12&&f>11){f--;c.font=(k===0?'700 ':'500 ')+f+'px '+F;}c.fillText(t,px(k,a),y+RH/2);});
      y+=RH;c.fillStyle='#dde3ea';c.fillRect(M,y-1,W-2*M,1);});
    if(s.total){c.fillStyle=s.sub?'#4a7fbf':'#11253d';c.fillRect(M,y+6,W-2*M,44);c.font=`700 19px ${F}`;
      s.total.forEach((v,k)=>{if(v==null||v===''||!cols[k])return;c.textAlign=k===0?'left':al(cols[k][2]);c.fillStyle=s.sub?(/^(Carregado|Realizado)$/.test(cols[k][0])?'#eef7b0':'#ffffff'):(k===0?'#ffffff':'#c8dd1e');const tv=String(v);let f=19;c.font=`700 ${f}px ${F}`;if(k>0)while(c.measureText(tv).width>cols[k][1]-10&&f>10){f--;c.font=`700 ${f}px ${F}`;}c.fillText(tv,k===0?M+12:px(k,cols[k][2]),y+28);});y+=52;}  // total: diminui a letra até caber na coluna
    y+=24;});
  if(!tgFeito)desTG();
  return new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(new Error('toBlob')),'image/png'));
}
/* PDF comprido: quebra as linhas em páginas (até 'max' linhas por página); o total de cada seção fica na última parte dela */
function paginarSecoes(secoes,max=45){const tot=secoes.reduce((a,s)=>a+s.linhas.length,0)+(secoes.depois||[]).reduce((a,s)=>a+s.linhas.length,0);if(tot<=max+10)return [secoes];
  const P=[];let cur=[],n=0;const fecha=()=>{if(cur.length){P.push(cur);cur=[];n=0;}};
  secoes.forEach(s=>{const L=s.linhas;if(!L.length){cur.push(s);n+=3;return;}let i=0;
    while(i<L.length){if(n>=max-3)fecha();const k=Math.min(L.length-i,max-n);cur.push(Object.assign({},s,{cab:i?s.cab+' (continuação)':s.cab,linhas:L.slice(i,i+k),cores:s.cores?s.cores.slice(i,i+k):s.cores,total:i+k>=L.length?s.total:null}));n+=k+3;i+=k;}});
  fecha();const ult=P[P.length-1];if(secoes.depois)ult.depois=secoes.depois;if(secoes.totalGeral)ult.totalGeral=secoes.totalGeral;P.forEach(p=>{p.umaLinha=secoes.umaLinha;});return P;}
const nomeArq=s=>s.replace(/[\\/:*?"<>|]/g,'-');
/* nome do arquivo do resultado do lote: Resultado (curral) lote - data em que fechou (ou a data de hoje, se ainda ativo) */
const nomeRes=(l,C)=>nomeArq(`${C&&C.sim?'Simulacao':'Resultado'} (${curralEm(l,C.ate)||'—'}) ${l.nome} - ${dB(C.ate).replace(/\//g,'-')}`);
async function enviarImg(titulo,secoes,nome){if(!secoes.some(s=>s.linhas.length))return toast('Nada para mostrar');
  const pdf=window.__expPdf;window.__expPdf=false;
  try{if(pdf){const P=paginarSecoes(secoes),B=[];for(let k=0;k<P.length;k++)B.push(await gImagem(P.length>1?`${titulo} · pág. ${k+1}/${P.length}`:titulo,P[k]));
      return await compartilharArquivo(await pngsParaPdf(B),nomeArq(nome)+'.pdf','application/pdf');}
    const b=await gImagem(titulo,secoes);await compartilharArquivo(b,nomeArq(nome)+'.png','image/png');}
  catch(e){console.error(e);toast(e&&e.grande?'Muitas linhas para uma foto só: use o PDF (sai em páginas) ou diminua o período':pdf?'Não consegui gerar o PDF':'Não consegui gerar a imagem');}}
/* imagens (png) → um PDF, uma imagem por página */
async function pngsParaPdf(blobs){const cvs=[];for(const b of blobs){const im=await createImageBitmap(b),cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);x.drawImage(im,0,0);cvs.push(cv);}return fzPdf(cvs);}
window.pngsParaPdf=pngsParaPdf;
const kv=(cab,pares)=>({cab,cols:[['',360,'l'],['',300,'r']],linhas:pares.map(([a,b])=>[a,b])});
const corV='#5f7a00',corR='#b3261e';
function imgDia(d){const dia=d||$('gDiaDia').value,ls=linhasDia(dia),ins={};let T={cab:0,mn:0,ms:0,c:0};
  const L=ls.map(({l,x})=>{somaInsumos(ins,x);const t=(ok(x.custoR)?x.custoR:0)+x.custoOp;T.cab+=x.cab;T.mn+=x.mn;if(ok(x.ms)&&x.mn>0){T.ms+=x.ms;T.cabMs=(T.cabMs||0)+x.cab;}T.c+=t;
    return [x.c,l.nome,nf(x.cab),nf(x.peso),nf(x.mn),nf(x.msCab,2),pc(x.pv,2),rs(t)];});
  const ie=Object.entries(ins).sort((a,b)=>b[1].kg-a[1].kg);
  return enviarImg(`Relatório do dia · ${dB(dia)}`,[{cab:'Consumo e custo por lote',cols:[['Curral',110,'l'],['Lote',190,'l'],['Cab',70,'r'],['Peso',80,'r'],['MN kg',100,'r'],['MS/cab',90,'r'],['% IMS',85,'r'],['Custo',140,'r']],linhas:L,
    total:['TOTAL','',nf(T.cab),'',nf(T.mn),nf(T.cabMs?T.ms/T.cabMs:NaN,2),'',rs(T.c)]},
    ...(ie.length?[{cab:'Insumos usados no dia',cols:[['Insumo',420,'l'],['kg (MN)',220,'r'],['Custo',225,'r']],linhas:ie.map(([n,o])=>[n,nf(o.kg),rs(o.rs)]),total:['TOTAL',nf(ie.reduce((a,[,o])=>a+o.kg,0)),rs(ie.reduce((a,[,o])=>a+o.rs,0))]}]:[])],
    `Relatorio do dia ${dB(dia).replace(/\//g,'-')}`);}
function imgPer(){const ini=GT.ini,fim=GT.fim,D=periodoDados(ini,fim);let T={cd:0,mn:0,ms:0,c:0};
  const L=D.lotes.map(o=>{const t=o.cr+o.co+o.out;T.cd+=o.cabDias;T.mn+=o.mn;T.ms+=o.ms;T.c+=t;
    return [curralEm(o.l,fim),o.l.nome,nf(o.dias),nf(o.mn),nf(o.ms/(o.cdMS||NaN),2),pc(o.pk>0?o.ms/o.pk*100:NaN,2),rs(t),rs((o.cr+o.co)/o.cabDias)];});
  const ie=Object.entries(D.ins).sort((a,b)=>b[1].kg-a[1].kg);
  enviarImg(`Relatório de ${dB(ini)} a ${dB(fim)}`,[{cab:'Por lote',cols:[['Curral',110,'l'],['Lote',180,'l'],['Dias',65,'r'],['MN kg',105,'r'],['MS/cab/d',95,'r'],['% IMS',80,'r'],['Custo',140,'r'],['R$/cab/d',105,'r']],linhas:L,
    total:['TOTAL','','',nf(T.mn),nf(T.cd?T.ms/T.cd:NaN,2),'',rs(T.c),'']},
    ...(ie.length?[{cab:'Insumos usados no período',cols:[['Insumo',430,'l'],['kg (MN)',230,'r'],['Custo',220,'r']],linhas:ie.map(([n,o])=>[n,nf(o.kg),rs(o.rs)]),total:['TOTAL',nf(ie.reduce((a,[,o])=>a+o.kg,0)),rs(ie.reduce((a,[,o])=>a+o.rs,0))]}]:[])],
    `Relatorio ${dB(ini).replace(/\//g,'-')} a ${dB(fim).replace(/\//g,'-')}`);}
function imgComp(){const todosL=gTodos('lote').filter(l=>GT.compEnc?!ativo(l):true).sort(porCurral);const cores=[];
  const L=todosL.map(l=>{const C=calcLoteFix(l),V=vendaEst(l,C);cores.push([null,null,null,null,null,null,null,ok(V.res)?(V.res>=0?corV:corR):null]);
    return [l.nome,C.fim?'Arquivado':curralEm(l,hojeKey()),nf(C.dias),nf(C.cabV?C.gmdV:l.gmd,2)+(C.cabV?'':' (meta)'),nf(C.msCab,2),rs(C.custo/C.cabE),ok(V.venda)?rs(V.venda/C.cabE):'—',ok(V.res)?rs(V.res/cabRes(C))+(C.fim?'':' est.'):'—'];});
  enviarImg('Comparativo de lotes',[{cab:GT.compEnc?'Lotes finalizados':'Todos os lotes',cols:[['Lote',190,'l'],['Curral',130,'l'],['Dias',60,'r'],['GMD',110,'r'],['MS/cab',85,'r'],['Custo/cab',130,'r'],['Venda/cab',130,'r'],['Result./cab',150,'r']],linhas:L,cores}],'Comparativo de lotes');}
/* formato antigo (tabelas) — guardado */
function imgLoteTab(id){const l=G.it[id],C=calcLote(l),cabE=C.cabE;
  const sec=[kv('Lote',[['Lote',l.nome],['Período',`${dB(l.ent.dia)} a ${dB(C.ate)} (${nf(C.dias)} dias)`],['Situação',C.fim?'Encerrado':'Ativo'],...dadosLotePares(l,C)]),
    kv('Desempenho',[['MS por cab/dia',nf(C.msCab,2)+' kg'],['% do peso vivo',pc(C.pv,2)],['MN por cab/dia',nf(C.mnCab,2)+' kg'],[C.cabV?'GMD real':'GMD meta',nf(C.cabV?C.gmdV:l.gmd,2)+' kg/dia'],['Dias de consumo (média)',nf(C.diasMed,1)+' dias'],['Mortes',`${nf(C.mortes)} (${pc(C.mortPct,2)})`],...(C.cabV?[['Dias de cocho (média ponderada)',nf(C.diasCocho,1)+' dias'],['Conversão alimentar',nf(C.conv,2)],['Peso de entrada (vivo)',nf(C.pesoE,1)+' kg'],['Peso de saída (vivo)',nf(pSaiT(C),1)+' kg'],['@ produzidas · peso vivo',`${nf(C.arrPV,2)} (${nf(C.arrPV/C.cabV,2)}/cab)`],['@ produzidas · carcaça',`${nf(C.arrProd,2)} (${nf(C.arrProd/C.cabV,2)}/cab)`]]:[])]),
    {cab:'Custos (cab/dia = diária)',cols:[['Custo',230,'l'],['Total',170,'r'],['Por cabeça',140,'r'],['Cab/dia',120,'r']],linhas:[['Compra',rs(C.compra),rs(C.compra/cabE),'—'],['Custos de alimentação',rs(C.alim),rs(C.alim/cabE),rs(C.diaAlim)],['Operacional',rs(C.op),rs(C.op/cabE),rs(C.diaOp)],['Outros custos',rs(C.outros),rs(C.outros/cabE),rs(C.diaOut)]],total:['TOTAL · diária média',rs(C.custo),rs(C.custo/cabE),rs(C.diaria)]}];
  if(C.cabV)sec.push(kv('Custo de produção',[['Custo da @ produzida',rs(C.custoArr)],['@ produzidas (carcaça)',nf(C.arrProd,2)],['Custo de produção (sem a compra)',rs(C.prod)]]));
  if(!C.fim){const E=estVendaDet(l,C);if(E.pr>0){const s=kv('Estimativa de venda hoje',[['Peso projetado',nf(E.peso,1)+' kg'],['Rendimento · preço da @',`${nf(E.rc,1)}% · ${rs(E.pr)}`],['@ por cabeça',nf(E.arrCab,2)],['Venda estimada',rs(E.rec)],[E.res>=0?'RESULTADO ESTIMADO':'PREJUÍZO ESTIMADO',rs(E.res)],['Por cabeça',rs(E.resCab)],['Sobre o custo',pc(E.margem,1)],['Preço da @ para empatar',rs(E.pontoEq)]]);s.cores=s.linhas.map((x,i)=>[null,i>=4&&i<=6?(E.res>=0?corV:corR):null]);sec.push(s);}}
  if(C.cabV)sec.push(kv('Venda',[['Vendidos',`${nf(C.cabV)} cab · ${nf(C.pesoV)} kg`],['@ por cabeça',nf(C.arrV/C.cabV,2)],['Preço de venda da @',rs(C.precoArr)],['Receita líquida',rs(C.receita)]]));
  if(C.fim){const s=kv('Resultado',[[C.lucro>=0?'LUCRO':'PREJUÍZO',rs(C.lucro)],['Lucro por cabeça',rs(C.lucroCab)],['Lucro por @ produzida (carcaça)',rs(C.lucroArr)],['Rentabilidade (lucro ÷ compra + custos)',rentTx(C.rentab,C.rentabM)]]);s.cores=s.linhas.map(()=>[null,C.lucro>=0?corV:corR]);sec.push(s);}
  enviarImg(`${C.fim?'Relatório final':'Resultado até hoje'} · ${l.nome}`,sec,`Lote ${l.nome} ${dB(C.ate).replace(/\//g,'-')}`);}
/* relatório do lote em formato de painel (foto/PDF): resultado no topo, depois animais, desempenho, custos (com barra), venda e a conta do resultado */
/* desempenho e eficiência com as mesmas fórmulas do relatório final (canvasLote) — usado no Excel */
function efLote(C){const rcM=rcMedVendas(C.vendas);
  const gCab=C.cabP&&ok(C.ganhoV)?C.ganhoV/C.cabP:NaN,pSai=pSaiT(C),dGmd=ok(gCab)&&C.gmdV>0?gCab/C.gmdV:NaN;
  const cVA=C.cabVA!=null?C.cabVA:C.cabV,arrSC=cVA?C.arrProd/cVA+C.pesoE/30:NaN,gmc=cVA&&dGmd>0?C.arrProd/cVA*15/dGmd:NaN,cab_=cVA||C.cabP||0,arrPC=cab_?C.arrProd/cab_:NaN;
  const dCo=ok(C.diasCocho)?C.diasCocho:C.dias,msPer=C.msCab*dCo,arrPVc=C.cabP?C.arrPV/C.cabP:NaN,okm=C.msCab>0;
  return {rcM,gCab,pSai,arrSC,gmc,arrPC,arrPVc,eaV:ok(C.conv)&&C.conv>0?1/C.conv:NaN,ebV:arrPVc>0&&msPer>0?msPer/arrPVc:NaN,
    caC:gmc>0&&okm?C.msCab/gmc:NaN,eaC:gmc>0&&okm?gmc/C.msCab:NaN,ebC:arrPC>0&&msPer>0?msPer/arrPC:NaN};}
function canvasLote(l,C){
  const W=1000,M=36,F='-apple-system,"Segoe UI",Roboto,Arial,sans-serif',ESC=2,AZ='#11253d',LI='#a7bc09',CI='#5d6b7a',VD='#3f7d20',VM='#b3261e';
  const cv=document.createElement('canvas');cv.width=W*ESC;cv.height=4200*ESC;const c=cv.getContext('2d');c.scale(ESC,ESC);c.textBaseline='middle';
  c.fillStyle='#fff';c.fillRect(0,0,W,4200);
  const fonte=(p,s)=>c.font=`${p} ${s}px ${F}`;
  const txt=(t,x,y,p,s,cor,al,max)=>{t=String(t??'');fonte(p,s);if(max)while(c.measureText(t).width>max&&s>10){s--;fonte(p,s);}c.fillStyle=cor||AZ;c.textAlign=al||'left';c.fillText(t,x,y);};
  const borda=(x,y,w,h,r)=>{c.strokeStyle='#b8c4d0';c.lineWidth=1.5;c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();c.stroke();};   // contorno das tabelas
  const ret=(x,y,w,h,r,cor)=>{c.fillStyle=cor;c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();c.fill();};
  const fim=C.fim,cabE=C.cabE,cabR=C.cabE-(C.cabT||0)-(C.faltas||0),vendas=C.vendas,kgV=vendas.reduce((a,s)=>a+s.cab*s.peso,0),rcM=rcMedVendas(vendas);
  const E=fim?null:estVendaDet(l,C);
  /* cabeçalho */
  c.fillStyle=AZ;c.fillRect(0,0,W,108);c.fillStyle=LI;c.fillRect(0,108,W,6);
  const AP=C.apart,FI=AP?filhosApart(l,C):null;
  /* topo: local e curral/pasto em destaque; embaixo a categoria (sexo · raça · categoria) e, menor, o nome do lote */
  const curT=curralEm(l,C.ate)||'',locT=linhaDe(curT)==='P'?'Pasto':'Confinamento',r=racaoEm(l,C.ate),tipoRel=AP?'Relatório da apartação':fim?'Relatório final':C.sim?'Simulação de venda':C.proj?'Resultado até hoje (projetado)':'Resultado até hoje';
  txt(`Gestão de Tratos FJK - ${tipoRel}`,M,44,'800',30,'#fff','left',W-2*M-250);
  txt(`${dB(l.ent.dia)} a ${dB(C.ate)}`,W-M,36,'600',14,'#dfe6ee','right',240);txt(`${nf(C.dias)} dias`,W-M,56,'600',14,'#dfe6ee','right',240);   // período pequeno no canto direito
  txt([[sexoTxt(l.sexo),l.raca].filter(x=>x&&x!=='—').join(' '),catNorm(l.cat),'Lote '+l.nome,r&&('Ração '+r.nome)].filter(Boolean).join(' · '),M,82,'700',19,'#c8dd1e','left',W-2*M);
  let y=140;
  /* quadro com o local e o curral/pasto, em destaque logo abaixo do cabeçalho */
  {const tl=`${locT} · ${curT}`;let fs=44;fonte('800',fs);while(c.measureText(tl).width>W-2*M-48&&fs>20){fs--;fonte('800',fs);}
    var PS_=[y,tl];ret(M,y,W-2*M,84,14,'#c8dd1e');txt(tl,M+24,y+44,'800',fs,AZ,'left',W-2*M-48);y+=108;}
  /* resultado em destaque (no relatório com "Como chegou no resultado" ele vai logo acima desse bloco) */
  const lucro=AP?NaN:fim?C.lucro:(E&&E.pr>0?E.res:NaN),pos=!(lucro<0),corH=ok(lucro)?(pos?VD:VM):AZ;
  const heroDesenha=()=>{ret(M,y,W-2*M,104,14,corH);   // quadro do resultado (mais baixo)
  const rotH=AP?'CUSTO ATÉ A APARTAÇÃO':fim?(pos?'LUCRO DO LOTE':'PREJUÍZO DO LOTE'):ok(lucro)?(C.sim?(pos?'RESULTADO SIMULADO':'PREJUÍZO SIMULADO'):pos?'RESULTADO ESTIMADO HOJE':'PREJUÍZO ESTIMADO HOJE'):'CUSTO ATÉ HOJE';
  txt(rotH,M+24,y+26,'700',15,'rgba(255,255,255,.85)');txt(rs(ok(lucro)?lucro:C.custo),M+24,y+62,'800',34,'#fff','left',400);
  if(AP)txt(`dividido em ${C.aps.length} lotes, proporcional ao peso`,M+24,y+90,'500',12,'rgba(255,255,255,.85)','left',400);
  else if(!fim)txt(ok(lucro)?(C.sim?(vendaViva(l,C)?'simulação: peso de venda ÷ 30 × preço da @ digitados':'simulação: peso de venda × rendimento × preço da @ digitados'):'estimativa: peso projetado × rendimento × preço da @'):'sem preço da @ de venda no lote',M+24,y+90,'500',12,'rgba(255,255,255,.85)','left',400);
  const hb=AP?[['GMD real',nf(C.gmdV,2)+' kg'],['custo @ produzida',rs(C.custoArrPV)],['custo por cabeça',rs(C.custo/cabR)]]:fim?[['lucro por cabeça',rs(C.lucroCab)],['rentabilidade total',ok(C.rentab)?pc(C.rentab,1):'—'],['rentabilidade mensal',ok(C.rentabM)?pc(C.rentabM,2)+' a.m.':'—']]:ok(lucro)?[['por cabeça',rs(E.resCab)],['sobre o custo',pc(E.margem,1)],['@ p/ empatar',rs(E.pontoEq)]]:[['por cabeça',rs(C.custo/cabR)],['diária',rs(C.diaria)],['cabeças',nf(C.cabAt)]];
  const bw=(W-2*M-470)/3;hb.forEach(([a,b],i)=>{const x=M+450+i*(bw+6);ret(x,y+12,bw,80,10,'rgba(255,255,255,.14)');txt(b,x+bw/2,y+42,'800',22,'#fff','center',bw-12);txt(a,x+bw/2,y+72,'600',13,'rgba(255,255,255,.85)','center',bw-12);});
  y+=128;};
  const heroEmbaixo=!AP&&(fim||(E&&E.pr>0));if(!heroEmbaixo)heroDesenha();
  /* título de bloco e quadrinhos */
  const YB={},bloco=(n,t)=>{YB[n]=y;ret(M,y,40,40,10,AZ);txt(n,M+20,y+21,'800',20,'#fff','center');txt(t,M+54,y+21,'800',24,AZ);y+=56;};   // sem comentário ao lado do título
  const tiles=(arr,cols,pesos)=>{const g=12,w=(W-2*M-g*(cols-1))/cols,h=104;   // pesos: largura relativa de cada coluna (opcional)
    const pT=pesos?pesos.reduce((a,b)=>a+b,0):0,wC=i=>pesos?(W-2*M-g*(cols-1))*pesos[i%cols]/pT:w,xC=i=>{let x=M;for(let k=0;k<i%cols;k++)x+=wC(k)+g;return x;};while(arr.length&&!arr[arr.length-1])arr.pop();
    let fsT=14;arr.forEach((t,i)=>{if(!t)return;fonte('700',fsT);while(c.measureText(t.r).width>wC(i)-30&&fsT>10){fsT--;fonte('700',fsT);}});   // títulos dos quadros todos do mesmo tamanho
    arr.forEach((t,i)=>{if(!t)return;const w=wC(i),x=xC(i),yy=y+Math.floor(i/cols)*(h+g);
      ret(x,yy,w,h,12,t.cor||'#f3f6f9');c.fillStyle=t.barra||LI;c.fillRect(x,yy+14,4,h-28);
      txt(t.r,x+18,yy+24,'700',fsT,CI,'left',w-30);txt(t.v,x+18,yy+58,'800',28,t.vc||AZ,'left',w-30);if(t.s)txt(t.s,x+18,yy+88,'500',13,CI,'left',w-30);});
    y+=Math.ceil(arr.length/cols)*(h+g)+22;};
  /* 1. animais */
  bloco('1','Animais e desempenhos','ponderado pelas datas de entrada e saída');
  tiles([{r:'ENTRADAS',v:nf(cabE)+' cab'},AP?{r:'APARTADOS',v:nf(C.cabA)+' cab'}:C.proj?{r:C.sim?'SIMULADOS':'PROJETADOS HOJE',v:nf(C.cabV)+' cab',s:C.sim?'venda pelo peso digitado':'saída pelo peso projetado'}:{r:'VENDIDOS',v:nf(C.cabV)+' cab',s:C.cabT?`${nf(C.cabT)} transferido${C.cabT>1?'s':''}`:''},
    {r:'MORTES',v:nf(C.mortes),s:`${pc(C.mortPct,2)} de mortalidade`+(C.faltas?` · ${nf(C.faltas)} animais faltantes`:''),barra:C.mortes||C.faltas?VM:LI},{r:'PERÍODO',v:nf(C.dias)+' dias',s:`${dB(l.ent.dia).slice(0,5)} a ${dB(C.ate).slice(0,5)}`},{r:'DIAS DE CONSUMO',v:nf(Math.max(0,(C.R.diasL||0)-(C.R.semRegL||0)))+' dias',s:'dias com trato lançado'}],5);y-=22;   // desempenho colado nos animais
  /* 2. desempenho */
  const pSai=pSaiT(C);
  const gCab=C.cabP&&ok(C.ganhoV)?C.ganhoV/C.cabP:NaN,T_=(r,v,s)=>({r,v,s});
  const tGmd=T_(C.cabP?'GMD DO PERÍODO':'GMD META',nf(C.cabP?C.gmdV:l.gmd,3)+' kg','ganho por cabeça por dia'),tPvC=T_('@ PROD. · VIVO/CAB',C.cabP?nf(C.arrPV/C.cabP,2):'—','ganho por cabeça ÷ 30'),tPvL=T_('@ PROD. · VIVO/LOTE',nf(C.arrPV,2),'ganho do lote ÷ 30');
  const dGmd=ok(gCab)&&C.gmdV>0?gCab/C.gmdV:NaN,arrSC=C.cabV?C.arrProd/C.cabV+C.pesoE/30:NaN,gmc=C.cabV&&dGmd>0?C.arrProd/C.cabV*15/dGmd:NaN;   // GMC: ganho de carcaça por dia (mesmos dias do GMD)
  const TP=C.trP,VV=vendaViva(l,C);tiles([T_('PESO DE ENTRADA · VIVO/CAB',nf(C.pesoE,1)+' kg','média por cabeça'),T_('@ DE ENTRADA · VIVO/CAB',nf(C.pesoE/30,2),'peso de entrada ÷ 30'),
    null,null,null,
    T_('PESO DE SAÍDA · VIVO/CAB',ok(pSai)?nf(pSai,1)+' kg':'—',ok(pSai)?(C.sim?'peso de venda digitado':C.proj?'peso projetado hoje':TP?'vendidos + transferidos':'média por cabeça'):'aparece após a venda'),T_('@ DE SAÍDA · VIVO/CAB',ok(pSai)?nf(pSai/30,2):'—','peso de saída ÷ 30'),
    tPvC,tGmd,T_('GANHO DE PESO · VIVO/CAB',ok(pSai)?nf(pSai-C.pesoE,1)+' kg':'—','saída − entrada'),
    ...(AP||VV?[]:[T_('RENDIMENTO DE CARCAÇA',pc(rcM,2),C.sim?'da simulação':C.proj?'da estimativa de venda':'média das vendas'),T_('@ DE SAÍDA · CARCAÇA/CAB',ok(arrSC)?nf(arrSC,2):'—','@ vendida por cabeça'),T_('@ PROD. · CARCAÇA/CAB',C.cabV?nf(C.arrProd/C.cabV,2):'—','@ vendida − @ de entrada'),T_('GMC DO PERÍODO',ok(gmc)?nf(gmc,3)+' kg':'—','ganho de carcaça por cab/dia'),null]),
    T_('GANHO TOTAL · VIVO/LOTE',nf(C.ganhoV)+' kg',TP?`${nf(C.cabP)} vendidos (sem os transferidos)`:'todos os animais'),tPvL,AP||VV?null:T_('@ PROD. · CARCAÇA/LOTE',nf(C.arrProd,2),'@ vendidas − @ de entrada'),null,null,
    ...(AP?[T_('PESO NA APARTAÇÃO',nf(C.pesoA,1)+' kg',`+${nf(C.pesoA-C.pesoE,1)} kg desde a entrada`),T_('CUSTO DO KG GANHO',rs(C.custoKg),'custos sem compra ÷ kg')]
      :[])],5);
  /* 3. eficiência: quanto comeu e quanto converteu */
  bloco('2','Eficiência','quanto o boi comeu');
  const cab_=C.cabV||C.cabP||0,arrPC=cab_?C.arrProd/cab_:NaN,dCo=ok(C.diasCocho)?C.diasCocho:C.dias,msPer=C.msCab*dCo,arrPV1=C.cabP?C.arrPV/C.cabP:NaN;   // eficiência biológica: kg de MS no período (por cab) ÷ @ produzidas (carcaça, por cab)
  tiles([T_('IMS % PV',pc(C.pv,2),ok(C.pesoMed)?`MS/dia ÷ peso vivo médio (${nf(C.pesoMed,1)} kg)`:'MS ÷ peso vivo médio'),T_('CONSUMO - MS/DIA',nf(C.msCab,2)+' kg','matéria seca por cab/dia'),T_('CONSUMO - MN/DIA',nf(C.mnCab,2)+' kg','matéria natural por cab/dia'),
    T_('CONVERSÃO ALIMENTAR · VIVO',ok(C.conv)&&C.conv>0?nf(C.conv,2):'—','kg de MS ÷ kg de ganho vivo (GMD)'),T_('EFICIÊNCIA ALIMENTAR · VIVO',ok(C.conv)&&C.conv>0?nf(1/C.conv,3)+' kg':'—','kg de ganho vivo por kg de MS'),...(VV?[T_('EFICIÊNCIA BIOLÓGICA · VIVO',ok(arrPV1)&&arrPV1>0&&msPer>0?nf(msPer/arrPV1,1)+' kg':'—','kg de MS por @ viva produzida')]:[]),...(VV?[]:[T_('EFICIÊNCIA BIOLÓGICA · CARCAÇA',ok(arrPC)&&arrPC>0&&msPer>0?nf(msPer/arrPC,1)+' kg':'—','kg de MS por @ carcaça produzida'),
    T_('CONVERSÃO ALIMENTAR · CARCAÇA',ok(gmc)&&gmc>0&&C.msCab>0?nf(C.msCab/gmc,2):'—','kg de MS ÷ kg de carcaça (GMC)'),T_('EFICIÊNCIA ALIMENTAR · CARCAÇA',ok(gmc)&&gmc>0&&C.msCab>0?nf(gmc/C.msCab,3)+' kg':'—','kg de carcaça por kg de MS'),T_('RG',ok(gmc)&&gmc>0&&C.gmdV>0?pc(gmc/C.gmdV*100,2):'—','rendimento do ganho (GMC ÷ GMD)')])],3);
  /* 4. custos com barra de composição */
  bloco('3','Custos',`custo total ${rs(C.custo)}`);
  const partes=[...linhasCompra(l,C).map(([a,v],i)=>[a,v,i?'#7a4fbf':'#11253d']),['Alimentação',C.alim,'#a7bc09',C.diaAlim],['Operacional',C.op,'#4a7fbf',C.diaOp],['Outros custos',C.outros,'#e0912f',C.diaOut]],tot=C.custo||1;
  const bwT=W-2*M,CAB_T='#e3ecbf';   // cabeçalho das tabelas: faixa verde-clara com título escuro
  const yT0=y-4;ret(M,y-4,bwT,36,8,AZ);txt('DESCRIÇÃO',M+30,y+14,'800',13,'#fff');txt('TOTAL',M+480,y+14,'800',13,'#fff','right');txt('% DO TOTAL',M+600,y+14,'800',13,'#fff','right');txt('POR CABEÇA',W-M-130,y+14,'800',13,'#fff','right');txt('CAB/DIA',W-M-8,y+14,'800',13,'#fff','right');y+=40;
  partes.forEach(([n,v,cor,dia_],i)=>{const nP=n.split(' · '),h2=nP.length>1?56:44,dy=nP.length>1?6:2;if(i%2){c.fillStyle='#f7f9fb';c.fillRect(M,y,bwT,h2);}y+=dy;ret(M+6,y+12,16,16,4,cor);txt(nP[0],M+30,y+20,'700',19,AZ,'left',330);if(nP.length>1)txt(nP.slice(1).join(' · '),M+30,y+42,'600',15,CI,'left',450);   /* descrição em 2 linhas: não encosta no valor */txt(rs(v),M+480,y+20,'600',19,AZ,'right');txt(pc(v/tot*100,1),M+600,y+20,'600',19,CI,'right');
    txt(rs(v/cabR),W-M-130,y+20,'600',19,AZ,'right');txt(dia_!=null?rs(dia_):'—',W-M-8,y+20,'600',19,AZ,'right');y+=h2-dy;});y+=4;
  ret(M,y+4,bwT,46,10,AZ);txt('TOTAL',M+16,y+27,'800',19,'#fff');txt(rs(C.custo),M+480,y+27,'800',19,'#c8dd1e','right');txt("100%",M+600,y+27,'700',18,'#fff','right');txt(rs(C.custo/cabR),W-M-130,y+27,'800',19,'#c8dd1e','right');txt(rs(C.diaria),W-M-8,y+27,'800',19,'#c8dd1e','right');borda(M,yT0,bwT,y+50-yT0,10);y+=72;
  if(notaTransf(C)){fonte('600',14);const ws=notaTransf(C).split(' ');let ln='';const L=[];ws.forEach(w=>{const t=ln?ln+' '+w:w;if(c.measureText(t).width>bwT&&ln){L.push(ln);ln=w;}else ln=t;});if(ln)L.push(ln);
    L.forEach((t,i)=>txt(t,M,y-8+i*20,'600',14,CI));y+=18+(L.length-1)*20;}   /* nota em várias linhas (não corta) */
  const mnL=C.R.custoR>0&&ok(C.alim)?C.R.mn*C.alim/C.R.custoR:C.R.mn;   // MN na mesma base do custo de alimentação (sem a parte levada pelos transferidos)
  const cSC=(C.alim||0)+(C.op||0)+(C.outros||0);   // custo sem a compra (alimentação + operacional + outros)
  tiles([{r:'CONSUMO TOTAL · MN',v:ok(mnL)?nf(mnL/1000,1)+' t':'—',s:C.cabT?'sem a parte dos transferidos':'matéria natural do lote'},{r:'PREÇO MÉDIO · R$/KG MN',v:rs(mnL>0?C.alim/mnL:NaN,3),s:'custo alimentação ÷ kg MN'},{r:'CUSTO ALIMENTAÇÃO/LOTE',v:rs(C.alim),s:C.cabT?'sem a parte dos transferidos':'ração fornecida'},{r:'CUSTO TOTAL (SEM A COMPRA)',v:rs(cSC),s:'alim. + operac. + outros'}],4);y-=14;
  tiles([{r:'DIÁRIA · ALIMENTAÇÃO/CAB',v:rs(C.diaAlim),s:'alimentação ÷ cabeças-dia (todos)'},{r:'DIÁRIA · TOTAL/CAB',v:rs(C.diaria),s:'total ÷ cabeças-dia (todos)'},{r:'CUSTO TOTAL/CABEÇA',v:rs(cabR?cSC/cabR:NaN),s:'custo total ÷ cabeças'},AP||VV?{r:'CUSTO DA @ PRODUZIDA',v:rs(C.custoArrPV),s:'sem compra ÷ @ vivo'}:{r:'CUSTO DA @ PRODUZIDA',v:rs(C.custoArr),s:'sem compra ÷ @ carcaça'}],4);
  /* apartação: como o custo foi dividido e como estão os lotes novos */
  if(AP){bloco('4','Divisão na apartação',`${dB(C.aps[0].dia)} · proporcional ao peso`);
    const cores=['#11253d','#a7bc09','#4a7fbf','#e0912f','#7a4fbf','#3f7d20'];let xx=M;FI.forEach((f,i)=>{const w=f.pct/100*bwT;c.fillStyle=cores[i%6];c.fillRect(xx,y,w,30);if(w>60)txt(pc(f.pct,1),xx+w/2,y+16,'800',14,'#fff','center');xx+=w;});y+=48;
    txt('LOTE NOVO',M+30,y,'700',13,CI);txt('CAB.',M+380,y,'700',13,CI,'right');txt('PESO',M+480,y,'700',13,CI,'right');txt('% DO PESO',M+600,y,'700',13,CI,'right');txt('CUSTO QUE LEVOU',W-M-140,y,'700',13,CI,'right');txt('POR CAB.',W-M-8,y,'700',13,CI,'right');y+=16;
    FI.forEach((f,i)=>{if(i%2){c.fillStyle='#f7f9fb';c.fillRect(M,y,bwT,38);}ret(M+6,y+11,16,16,4,cores[i%6]);txt(f.nome,M+30,y+19,'700',17,AZ,'left',300);txt(nf(f.cab),M+380,y+19,'600',17,AZ,'right');txt(nf(f.peso,1)+' kg',M+480,y+19,'600',17,AZ,'right');txt(pc(f.pct,1),M+600,y+19,'600',17,CI,'right');txt(rs(f.custo),W-M-140,y+19,'700',17,AZ,'right');txt(rs(f.custo/f.cab),W-M-8,y+19,'600',17,AZ,'right');y+=38;});
    y+=26;bloco('5','Resultado do grupo',FI.todos?'todos os lotes novos fechados':'lotes novos ainda em andamento');
    txt('LOTE NOVO',M+30,y,'700',13,CI);txt('SITUAÇÃO',M+400,y,'700',13,CI);txt('RESULTADO',W-M-8,y,'700',13,CI,'right');y+=16;
    FI.forEach((f,i)=>{if(i%2){c.fillStyle='#f7f9fb';c.fillRect(M,y,bwT,38);}txt(f.nome,M+30,y+19,'700',17,AZ,'left',340);txt(f.sit,M+400,y+19,'600',15,CI,'left',260);txt(ok(f.res)?rs(f.res)+(f.est?' (est.)':''):'—',W-M-8,y+19,'800',17,ok(f.res)?(f.res>=0?VD:VM):CI,'right');y+=38;});
    ret(M,y+4,bwT,50,10,ok(FI.res)?(FI.res>=0?VD:VM):AZ);txt(FI.todos?'RESULTADO DO GRUPO':'RESULTADO DO GRUPO (parcial / estimado)',M+16,y+29,'800',18,'#fff');txt(ok(FI.res)?rs(FI.res)+(ok(FI.rentab)?` · ${pc(FI.rentab,1)}`:''):'—',W-M-14,y+29,'800',20,'#fff','right');y+=80;}
  /* 4. venda */
  const trsVI=C.trs.filter(s=>+s.vi>0),sumi=saidasDe(l).filter(s=>s.mot==='falta'&&faltaPend(s)>0);
  if((C.cabV||trsVI.length)&&!AP&&!C.proj){bloco('4','Vendas',`${vendas.length} venda(s)${vendas.some(s=>s.interno)?' · 🔒 fechamento interno (sem venda: preço e rendimento sugeridos)':''}${vendas.some(s=>s.conj)?' · conjunta (pesados junto com outro lote: peso médio igual)':''}${trsVI.length?` · ${trsVI.length} venda(s) para outros lotes`:''}${sumi.length?` · ${nf(sumi.reduce((a,s)=>a+faltaPend(s),0))} animal(is) faltante(s)`:''}`);
    const arrI=trsVI.reduce((a,s)=>a+(+s.cab||0)*(+s.peso||0)*(+s.rcV||50)/100/15,0),recI=trsVI.reduce((a,s)=>a+(+s.vi||0),0),cabI=trsVI.reduce((a,s)=>a+(+s.cab||0),0),brV=vendas.reduce((a,s)=>a+valorVenda(s)+(+s.desc||0),0);
    const recT=C.receita+recI,arrT=C.arrV+arrI,cabT2=C.cabV+cabI;   /* vendas para outros lotes entram junto */
    const rcMed=C.arrV&&C.cabV?C.arrV*15/(C.cabV*C.pesoV)*100:NaN,pArr=arrT?(brV+recI)/arrT:NaN,recPerd=s=>{const p=faltaPend(s),pv=ok(C.pesoV)?C.pesoV:+s.peso;return p*pv*(ok(rcMed)?rcMed:50)/100/15*(ok(pArr)?pArr:0);};
    GT.recPerd=sumi.reduce((a,s)=>a+recPerd(s),0);
    tiles([{r:'VENDIDOS',v:nf(cabT2)+' cab',s:`${vendas.length+trsVI.length} venda(s)`},{r:'@ CABEÇA/VENDIDO',v:nf(cabT2?arrT/cabT2:NaN,2),s:'@ por cabeça'},{r:'@ TOTAL/VENDIDO',v:nf(arrT,1),s:'@ vendidas'},
      {r:'PREÇO MÉDIO DA @',v:rs(arrT?(brV+recI)/arrT:NaN),s:'bruto, média ponderada'},{r:'RECEITA TOTAL LÍQUIDA',v:rs(recT),s:recI?`frigorífico + outros lotes`:'frete e impostos descontados'}],5,[0.8,0.85,0.9,1.05,1.4]);
    const X1=M+8,X2=M+112,X3=M+320,X4=M+440,X5=M+565,X6=M+640,X6b=M+750,X7=W-M-8,lin1=(i,cor,dia,cpr,cab,pv,pa,rc,arr,val)=>{if(i%2){c.fillStyle='#f7f9fb';c.fillRect(M,y,bwT,40);}txt(dia,X1,y+20,'600',16,cor);txt(cpr,X2,y+20,'700',16,cor,'left',X3-X2-34);txt(cab,X3,y+20,'600',16,cor,'right');txt(pv,X4,y+20,'600',16,cor,'right');txt(pa,X5,y+20,'600',16,cor,'right');txt(rc,X6,y+20,'600',16,cor,'right');txt(arr,X6b,y+20,'600',16,cor,'right');txt(val,X7,y+20,'700',16,cor,'right');y+=40;};
    y+=12;const yV0=y-22;ret(M,y-22,bwT,44,8,AZ);txt('DATA',X1,y,'800',13,'#fff');txt('COMPRADOR',X2,y,'800',13,'#fff');txt('CAB.',X3,y,'800',13,'#fff','right');txt('PESO TOTAL',X4,y-8,'800',13,'#fff','right');txt('VIVO',X4,y+8,'800',13,'#fff','right');txt('PESO TOTAL',X5,y-8,'800',13,'#fff','right');txt('ABATIDO',X5,y+8,'800',13,'#fff','right');txt('REND.',X6,y,'800',13,'#fff','right');txt('PREÇO/@',X6b,y,'800',13,'#fff','right');txt('VALOR TOTAL',X7,y,'800',13,'#fff','right');y+=26;let k=0,sPV=0,sPA=0;
    const kg=v=>ok(v)&&v>0?nf(v)+' kg':'—';y+=4;
    vendas.forEach(s=>{const a=arrobaVenda(s),pv=+s.pesoVT>0?+s.pesoVT:(+s.cab||0)*(+s.peso||0),pa=+s.carcT>0?+s.carcT:a*15;sPV+=pv;sPA+=pa;lin1(k++,AZ,dB(s.dia),nomeCpr(s)+(s.conj?' · conjunta':''),nf(s.cab),kg(pv),kg(pa),pv>0?pc(pa/pv*100,2):'—',rs(a?(valorVenda(s)+(+s.desc||0))/a:NaN),rs(valorVenda(s)));});
    trsVI.forEach(s=>{const rcV=+s.rcV||50,pv=(+s.cab||0)*(+s.peso||0),pa=+s.carcT>0?+s.carcT:pv*rcV/100,a=pa/15,d=G.it[s.destino];sPV+=pv;sPA+=pa;lin1(k++,AZ,dB(s.dia),'→ '+(d?curralEm(d,s.dia)||d.nome:'outro lote')+' (venda interna)',nf(s.cab),kg(pv),kg(pa),pv>0?pc(pa/pv*100,2):'—',rs(a?(+s.vi)/a:NaN),rs(+s.vi));});
    saidasDe(l).filter(s=>s.mot==='morte').forEach(s=>lin1(k++,VM,dB(s.dia),`✝ Morte${s.causa?' · '+s.causa:''} · prejuízo ${rs(+s.custo||0)}`,nf(s.cab),'—','—','—','—','—'));
    ret(M,y+4,bwT,40,10,AZ);txt('TOTAL VENDIDO',X1+8,y+24,'800',16,'#fff');txt(nf(cabT2),X3,y+24,'800',16,'#fff','right');txt(kg(sPV),X4,y+24,'700',15,'#fff','right');txt(kg(sPA),X5,y+24,'700',15,'#fff','right');txt(sPV>0?pc(sPA/sPV*100,2):'—',X6,y+24,'700',15,'#fff','right');txt(rs(arrT?(brV+recI)/arrT:NaN),X6b,y+24,'700',15,'#fff','right');txt(rs(recT),X7,y+24,'800',16,'#c8dd1e','right');borda(M,yV0,bwT,y+44-yV0,10);y+=50;
    /* animais faltantes: separados, embaixo do total (não entram no vendido) */
    if(sumi.length){y+=8;const yF0=y;k=0;sumi.forEach(s=>{const p=faltaPend(s);lin1(k++,VM,dB(s.dia),'Animais faltantes (custo separado)'+(s.obs?' · '+s.obs:''),nf(p),kg(p*(+s.peso||0)),'—','—','—','—');});borda(M,yF0,bwT,y-yF0,8);y+=6;}
    y+=26;}
  /* 5. a conta do resultado */
  const nRes=C.cabV&&!C.proj?5:4;if(heroEmbaixo){y+=6;bloco(String(nRes),fim?'Resultado final':C.sim?'Resultado simulado':'Resultado estimado');heroDesenha();}
  if(!AP&&(fim||(E&&E.pr>0))){if(heroEmbaixo)y+=14;else bloco(String(nRes),fim?'Como chegou no resultado':'Como chegou na estimativa');
    const cTr=(C.recInt||0)-(C.resInt||0),cT=C.custo+cTr+(C.perd||0),rec=(fim?C.receita:E.rec)+(C.recInt||0),linhas=[[fim?(C.recInt?'Receita total':'Receita'):'Receita estimada',rec,VD,'+'],['Custo total',-cT,VM,'−'],[fim?(pos?'Lucro':'Prejuízo'):'Resultado',lucro,corH,'=']],mx=Math.max(Math.abs(rec),cT,Math.abs(lucro))||1;
    linhas.forEach(([n,v,cor,s],i)=>{txt(s,M+10,y+20,'800',24,cor,'center');txt(n,M+34,y+20,'700',18,AZ);const w=Math.abs(v)/mx*(bwT-460);ret(M+250,y+6,Math.max(4,w),28,6,cor);txt(rs(Math.abs(v)),W-M-8,y+20,'800',20,cor,'right');y+=44;
      if(i===1){c.fillStyle=AZ;c.fillRect(M,y-2,bwT,2);y+=6;}});
    /* observações abaixo do lucro retiradas do relatório (v286) */
    y+=20;}
  y+=4;
  const out=document.createElement('canvas');out.width=W*ESC;out.height=y*ESC;out.getContext('2d').drawImage(cv,0,0);out.__yb=typeof PS_!=='undefined'&&PS_?Object.assign(YB,{ps:PS_[0],pt:PS_[1]}):YB;out.__esc=ESC;return out;}
/* relatório final em paisagem: cabeçalho na largura toda; 1 e 2 à esquerda, 3 em diante à direita */
function canvasLotePais(l,C){const P=canvasLote(l,C),E=P.__esc||2,W=P.width,H=P.height,yb=P.__yb||{},hdr=114*E,G=30*E,cut=yb['3']?yb['3']*E-6*E:Math.round(H/2);
  const hL=cut-hdr,hR=H-cut,TW=W*2+G,CH=280*E,TH=hdr+Math.max(hL+CH,hR)+10*E,   // CH: espaço mínimo garantido para o gráfico de MS/dia na esquerda
    cv=document.createElement('canvas');cv.width=TW;cv.height=TH;const c=cv.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,TW,TH);c.fillStyle='#11253d';c.fillRect(0,0,TW,108*E);c.fillStyle='#a7bc09';c.fillRect(0,108*E,TW,6*E);
  const cx=Math.round(W*0.7);c.drawImage(P,0,0,cx,hdr,0,0,cx,hdr);c.drawImage(P,cx,0,W-cx,hdr,TW-(W-cx),0,W-cx,hdr);   // título à esquerda, período no canto direito
  /* quadro verde do pasto/curral no cabeçalho (centro, um pouco à direita); a coluna da esquerda sobe */
  const y1=yb['1']!=null&&yb.ps!=null?yb['1']*E-12*E:hdr,hL1=cut-y1;
  if(yb.pt&&y1>hdr){const bx=Math.round(TW*0.37),bw=Math.round(TW*0.30),by=16*E,bh=76*E;c.fillStyle='#c8dd1e';c.beginPath();c.roundRect?c.roundRect(bx,by,bw,bh,12*E):c.rect(bx,by,bw,bh);c.fill();
    let fs=40;const F='-apple-system,"Segoe UI",Roboto,Arial,sans-serif';c.font=`800 ${fs*E}px ${F}`;while(c.measureText(yb.pt).width>bw-40*E&&fs>18){fs--;c.font=`800 ${fs*E}px ${F}`;}
    c.fillStyle='#11253d';c.textAlign='center';c.textBaseline='middle';c.fillText(yb.pt,bx+bw/2,by+bh/2+E);}
  c.drawImage(P,0,y1,W,hL1,0,hdr+12*E,W,hL1);c.drawImage(P,0,cut,W,hR,W+G,hdr+8*E,W,hR);
  c.fillStyle='#d2dae2';c.fillRect(W+G/2-E,hdr+16*E,2*E,TH-hdr-32*E);
  /* gráfico do consumo de MS/dia (kg/cab) dia a dia (1º ao último dia de trato) no espaço livre embaixo da eficiência */
  const gy=hdr+12*E+hL1+10*E,gh=Math.min(TH-gy-24*E,480*E);if(gh>160*E){const fim=C.ate||fimLote(l)||hojeKey(),X_=gCtx(),pts=dadosEvol(l,fim,Math.max(1,difDias(l.ent.dia,fim)+1)).filter(p=>diaLoteH(l,p.d,X_)).map(p=>({d:p.d,ims:ok(p.ims)&&p.ims>0?p.ims:0,tr:ok(p.ims)&&p.ims>0})),nTr=pts.filter(p=>p.tr).length;   // dias sem trato entram como zero (mesma base do quadro MS/dia)
    const M=36*E,x0=M+52*E,x1=W-M-10*E,yT=gy+64*E,yB=gy+gh-40*E,F='-apple-system,"Segoe UI",Roboto,Arial,sans-serif',t=(s,x,y,p,z,cor,al)=>{c.font=`${p} ${z*E}px ${F}`;c.fillStyle=cor;c.textAlign=al||'left';c.textBaseline='middle';c.fillText(s,x,y);};
    c.fillStyle='#f3f6f9';c.beginPath();c.roundRect?c.roundRect(M,gy,W-2*M,gh,14*E):c.rect(M,gy,W-2*M,gh);c.fill();
    t('Evolução do consumo de MS/dia',M+18*E,gy+24*E,'800',20,'#11253d');t('kg de matéria seca por cabeça · dias sem trato lançado contam como zero',M+18*E,gy+46*E,'500',13,'#5d6b7a');
    if(nTr<2)t('Sem dias com trato lançado para o gráfico.',M+18*E,gy+gh/2,'600',15,'#5d6b7a');
    else{const v=pts.map(p=>p.ims),mn=Math.max(0,Math.floor(Math.min(...v)-0.5)),mx=Math.ceil(Math.max(...v)+0.5),sy=q=>yB-(q-mn)/(mx-mn||1)*(yB-yT),sx=i=>x0+i*(x1-x0)/(pts.length-1),md=ok(C.msCab)?C.msCab:v.reduce((a,b)=>a+b,0)/v.length;   // média = quadro CONSUMO - MS/DIA
      for(let k=0;k<=4;k++){const q=mn+(mx-mn)*k/4,yy=sy(q);c.fillStyle='#dde3ea';c.fillRect(x0,yy,x1-x0,E);t(nf(q,1),x0-8*E,yy,'600',12,'#5d6b7a','right');}
      c.strokeStyle='#e0912f';c.lineWidth=2*E;c.setLineDash([8*E,6*E]);c.beginPath();c.moveTo(x0,sy(md));c.lineTo(x1,sy(md));c.stroke();c.setLineDash([]);
      t(`média ${nf(md,2)} kg`,x1,sy(md)-12*E,'800',13,'#e0912f','right');
      c.strokeStyle='#2e7d32';c.lineWidth=3*E;c.lineJoin='round';c.beginPath();pts.forEach((p,i)=>i?c.lineTo(sx(i),sy(p.ims)):c.moveTo(sx(i),sy(p.ims)));c.stroke();
      if(pts.length<=60){c.fillStyle='#2e7d32';pts.forEach((p,i)=>{c.beginPath();c.arc(sx(i),sy(p.ims),3.5*E,0,7);c.fill();});}
      const nl=Math.min(8,pts.length),pa=(pts.length-1)/(nl-1);for(let k=0;k<nl;k++){const i=Math.round(k*pa);t(dB(pts[i].d).slice(0,5),sx(i),yB+20*E,'600',12,'#5d6b7a',k===0?'left':k===nl-1?'right':'center');}
      t(`${nf(pts.length)} dias · ${nf(nTr)} com trato · de ${dB(pts[0].d)} a ${dB(pts[pts.length-1].d)}`,W-M-18*E,gy+24*E,'600',13,'#5d6b7a','right');}}
  return cv;}
/* lotes novos de uma apartação: quanto de custo levou cada um e como está (real se fechou, estimado se ainda tem animais) */
function filhosApart(l,C){C=C||calcLote(l);const kgT=C.kgA||1;let res=0,custo=0,todos=true,algum=false;
  const F=C.aps.map(s=>{const f=G.it[s.destino],pct=s.cab*s.peso/kgT*100,o={nome:f?f.nome:'(apagado)',uid:s.destino,cab:+s.cab,peso:+s.peso,pct,custo:C.custo*pct/100,res:NaN,est:false,sit:'—'};
    if(f&&!f.del){const Cf=calcLote(f);if(Cf.apart){const sub=filhosApart(f,Cf);o.res=sub.res;o.est=!sub.todos;o.sit=`apartado de novo (${Cf.aps.length} lotes)`;if(!sub.todos)todos=false;o.cst=sub.custo;}
      else if(Cf.fim){o.res=Cf.lucro;o.sit=`fechado em ${dB(Cf.fim)}`;o.cst=Cf.custo;}else{const V=vendaEst(f,Cf);o.res=V.res;o.est=true;todos=false;o.sit=`ativo · ${nf(Cf.cabAt)} cab`;o.cst=Cf.custo;}}else todos=false;
    if(ok(o.res)){res+=o.res;algum=true;custo+=o.cst||0;}else todos=false;return o;});
  F.todos=todos;F.res=algum?res:NaN;F.custo=custo;F.rentab=todos&&custo?res/custo*100:NaN;return F;}
/* lote em andamento: o relatório sai preenchido como se todos os animais presentes saíssem hoje pelo PESO PROJETADO,
   com o rendimento e o preço da @ da estimativa de venda (uma venda de mentira só para a conta — não é gravada) */
function calcLoteProj(l,C){C=C||calcLote(l);if(C.fim||C.apart||!(C.cabAt>0))return C;const E=estVendaDet(l,C),peso=E.peso;if(!(peso>0))return C;
  const id='__proj_'+l.uid,old=G.it[id];G.it[id]={uid:id,tipo:'saida',lote:l.uid,dia:somaDias(C.ate,1),cab:C.cabAt,peso,rc:E.rc,preco:E.pr>0?E.pr:0,unid:'arroba',mot:'venda',proj:true,desc:E.imp||0};
  let P;try{P=calcLote(l);}catch(e){console.error(e);P=null;}finally{if(old)G.it[id]=old;else delete G.it[id];}
  if(!P)return C;P.fim=false;P.proj=true;P.sim=!!(SIMV&&SIMV.uid===l.uid);P.cabAtR=C.cabAt;P.cabAt=0;return P;}
/* foto de UMA venda: só os dados da venda (comprador, quantidade, pesos, rendimento, @, preço e valores) — sem custo nem resultado */
function canvasVenda(sv){const l=G.it[sv.lote]||{},W=900,M=36,F='-apple-system,"Segoe UI",Roboto,Arial,sans-serif',ESC=2,AZ='#11253d',LI='#a7bc09',CI='#5d6b7a';
  const cab=+sv.cab||0,peso=+sv.peso||0,kgV=+sv.pesoVT>0?+sv.pesoVT:cab*peso,vend=ehVenda(sv),vi=sv.mot==='transf'&&+sv.vi>0,tr=sv.mot==='transf';
  const TIT=sv.interno?'Fechamento interno':vend?'Relatório de venda':vi?'Relatório de venda interna':tr?'Relatório de transferência':sv.mot==='falta'?'Animais faltantes':sv.mot==='morte'?'Relatório de morte':sv.mot==='apart'?'Relatório de apartação':'Relatório de saída';
  const de=tr&&G.it[sv.destino],curD=de?(curralEm(de,sv.dia)||''):'',curO=l.uid?(curralEm(l,somaDias(sv.dia,-1))||curralEm(l,sv.dia)||''):'';
  const L=[['Data',dB(sv.dia)],['Quantidade',nf(cab)+' cab']];let liq=NaN,desc=0,BOX;
  if(vend){const arr=arrobaVenda(sv),carcT=+sv.carcT>0?+sv.carcT:(ok(arr)&&arr>0&&!(sv.unid==='cab'||sv.unid==='kg'||sv.unid==='arrV')?arr*15:NaN),carcM=cab&&ok(carcT)?carcT/cab:NaN,
      rc=ok(carcT)&&kgV>0?carcT/kgV*100:+sv.rc,un=(UNID_V.find(u=>u[0]===sv.unid)||UNID_V[0])[1];liq=valorVenda(sv);desc=+sv.desc||0;const bruto=liq+desc;BOX=['COMPRADOR',nomeCpr(sv)];
    L.push(['Peso vivo médio',nf(peso,2)+' kg'],['Peso vivo total',nf(kgV,2)+' kg']);
    if(ok(carcT)&&carcT>0)L.push(['Peso médio de carcaça',nf(carcM,2)+' kg'],['Peso total de carcaça',nf(carcT,2)+' kg']);
    if(ok(rc)&&rc>0)L.push(['Rendimento de carcaça',nf(rc,2)+'%']);
    if(ok(arr)&&arr>0)L.push(['Total de arrobas',nf(arr,2)+' @'],['Arrobas por cabeça',nf(arr/cab,2)+' @']);
    if(+sv.preco>0)L.push(['Preço',`${rs(+sv.preco)} · ${un}`]);
    L.push(['Valor bruto',rs(bruto)]);if(+sv.imp>0){if(+sv.descV>0)L.push(['Descontos','− '+rs(+sv.descV)]);L.push([`Impostos (Funrural ${nf(+sv.impP||0,2)}%)`,'− '+rs(+sv.imp)]);}else if(desc>0)L.push(['Descontos','− '+rs(desc)]);L.push(['Valor por cabeça',cab?rs(liq/cab):'—']);}
  else if(tr){BOX=['LOTE DE DESTINO',(de&&!de.del?de.nome:'—')+(curD?' · '+curD:'')];
    /* pares lado a lado: tipo | (valor por cabeça na venda interna) · peso de entrada | peso atual (o que não tiver fica em branco) · curral de origem | curral de destino */
    if(vi)liq=+sv.vi;
    L.push(['Tipo',vi?'Venda interna':sv.pesoAt?'Com peso atual':sv.pesoER?'Com peso de entrada':'Com peso médio de entrada'],vi?['Valor por cabeça',cab?rs(liq/cab):'—']:['','']);
    L.push(['Peso de entrada médio',+sv.pesoE>0?nf(+sv.pesoE,2)+' kg':''],['Peso atual médio',peso>0?nf(peso,2)+' kg':'']);
    L.push(['Curral de origem',curO||''],['Curral de destino',curD||'']);}
  else if(sv.mot==='morte'){BOX=['CAUSA',sv.causa||sv.obs||'—'];if(peso>0)L.push(['Peso',nf(peso,2)+' kg']);if(curO)L.push(['Curral',curO]);}
  else{BOX=[sv.mot==='falta'?'ANIMAIS FALTANTES':'SAÍDA',sv.mot==='falta'?(nf(cab)+(cab===1?' animal':' animais')):tipoSai(sv)];if(peso>0)L.push(['Peso médio',nf(peso,2)+' kg'],['Peso total',nf(cab*peso,2)+' kg']);if(curO)L.push(['Curral',curO]);}
  const obsT=sv.obs&&!(sv.mot==='morte'&&!sv.causa)&&!(vend&&!sv.comp)?sv.obs:'';
  const cur=l.uid?(curralEm(l,sv.dia)||curralEm(l,somaDias(sv.dia,-1))||''):'';   /* curral / pasto onde os animais estavam na saída */
  return fichaCanvas({l,dia:sv.dia,TIT,BOX,L,liq,valTit:desc>0?'VALOR TOTAL LÍQUIDO DA VENDA':'VALOR TOTAL DA VENDA',obsT,cur});}
/* desenho comum das fotos de saída e de entrada: cabeçalho, quadro de destaque, quadrinhos de dados e o valor (se tiver) */
function fichaCanvas(o){const {l,TIT,BOX,L,liq,valTit,obsT,cur}=o,W=900,M=36,F='-apple-system,"Segoe UI",Roboto,Arial,sans-serif',ESC=2,AZ='#11253d',LI='#a7bc09',CI='#5d6b7a',temV=ok(liq);
  const lin=Math.ceil(L.length/2),H=114+28+96+24+lin*92+24+(temV?120:0)+(obsT?60:0)+50;
  const cv=document.createElement('canvas');cv.width=W*ESC;cv.height=H*ESC;const c=cv.getContext('2d');c.scale(ESC,ESC);c.textBaseline='middle';c.fillStyle='#fff';c.fillRect(0,0,W,H);
  const fonte=(p,z)=>c.font=`${p} ${z}px ${F}`,txt=(t,x,y,p,z,cor,al,max)=>{t=String(t??'');fonte(p,z);if(max)while(c.measureText(t).width>max&&z>10){z--;fonte(p,z);}c.fillStyle=cor||AZ;c.textAlign=al||'left';c.fillText(t,x,y);};
  const ret=(x,y,w,h,r,cor,brd)=>{c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();if(cor){c.fillStyle=cor;c.fill();}if(brd){c.strokeStyle=brd;c.lineWidth=1.5;c.stroke();}};
  c.fillStyle=AZ;c.fillRect(0,0,W,108);c.fillStyle=LI;c.fillRect(0,108,W,6);
  txt('Gestão de Tratos FJK - '+TIT,M,44,'800',28,'#fff','left',W-2*M-150);txt(dB(o.dia),W-M,44,'700',18,'#dfe6ee','right',150);
  txt([cur&&`${linhaDe(cur)==='P'?'Pasto':'Confinamento'} ${cur}`,[sexoTxt(l.sexo),l.raca].filter(x=>x&&x!=='—').join(' '),catNorm(l.cat),l.nome&&'Lote '+l.nome].filter(Boolean).join(' · '),M,82,'700',18,'#c8dd1e','left',W-2*M);
  let y=142;ret(M,y,W-2*M,84,14,'#c8dd1e');txt(BOX[0],M+24,y+24,'700',13,AZ);txt(BOX[1],M+24,y+56,'800',32,AZ,'left',W-2*M-48);y+=108;
  const cw=(W-2*M-16)/2;L.forEach(([k,v],i)=>{if(!k)return;const x=M+(i%2)*(cw+16),yy=y+Math.floor(i/2)*92;ret(x,yy,cw,78,12,'#f4f7fa','#d5dde5');txt(k.toUpperCase(),x+18,yy+24,'700',12,CI,'left',cw-36);txt(v,x+18,yy+54,'800',26,AZ,'left',cw-36);});
  y+=lin*92+12;if(temV){ret(M,y,W-2*M,96,14,'#3f7d20');txt(valTit,M+24,y+28,'700',14,'rgba(255,255,255,.85)');txt(rs(liq),M+24,y+64,'800',36,'#fff','left',W-2*M-48);y+=120;}
  if(obsT){txt('Observação: '+obsT,M,y+10,'500',16,CI,'left',W-2*M);y+=60;}
  txt('Gerado em '+dB(hojeKey())+' · Gestão de Tratos FJK',W/2,H-24,'500',12,'#9aa6b2','center');
  return cv;}
/* foto de uma ENTRADA de animais (entrada do lote ou entrada depois), sem custo de tratos nem resultado */
function canvasEntrada(lid,eid){const l=G.it[lid];if(!l)return null;const x=eid?G.it[eid]:null,e=x||l.ent||{},cab=+e.cab||0,peso=+e.peso||0;
  const tr=x&&x.transf&&G.it[x.transf],eT=!x&&e.unid==='transf',de=tr?G.it[tr.lote]:eT?G.it[e.deLote]:null,vi=!!(x?x.vi:eT&&e.vi),cur=curralEm(l,e.dia)||'',dOri=tr?tr.dia:e.dia;
  const tipo=x?(x.falta?'Animais achados':de?(vi?'Venda interna':'Transferência'):'Compra'):eT?(vi?'Venda interna':'Transferência'):(l.apDe?'Apartação':'Compra');
  const L=[['Data',dB(e.dia)],['Quantidade',nf(cab)+' cab'],['Tipo',tipo]];
  if(peso>0)L.push(['Peso de entrada médio',nf(peso,2)+' kg'],['Peso de entrada total',nf(cab*peso,2)+' kg']);
  if(peso>0)L.push(['Arrobas (peso vivo)',nf(cab*peso/30,2)+' @']);
  if(de)L.push(['Lote de origem',de.nome+((()=>{const c=curralEm(de,somaDias(dOri,-1))||'';return c?' · '+c:'';})())]);
  if(cur)L.push([linhaDe(cur)==='P'?'Pasto':'Curral',cur]);
  let liq=NaN;
  if(eT){if(vi&&+e.preco>0){liq=+e.preco;L.push(['Valor por cabeça',cab?rs(liq/cab):'—']);}}
  else if(!x&&!l.apDe){const v=valorCompra(l)-entCompra(l);if(v>0){liq=v;L.push(['Valor por cabeça',cab?rs(v/cab):'—']);if(peso>0)L.push(['Valor por @ vivo',rs(v/(cab*peso/30))]);}}
  else if(x&&!de&&!x.falta&&+x.rs>0){liq=+x.rs;L.push(['Valor por cabeça',cab?rs(liq/cab):'—']);}
  else if(vi&&+x.rs>0){liq=+x.rs;L.push(['Valor por cabeça',cab?rs(liq/cab):'—']);}
  const obs=x?(!de&&!x.falta?x.obs:''):eT?'':(e.origem||'');
  return fichaCanvas({l,dia:e.dia,TIT:'Entrada de animais',BOX:['LOTE',l.nome+(cur?' · '+cur:'')],L,liq,valTit:vi?'VALOR DA VENDA INTERNA':'VALOR DA COMPRA',obsT:obs,cur});}
async function imgEntrada(lid,eid){const l=G.it[lid];if(!l)return;const x=eid&&G.it[eid],d=(x||l.ent||{}).dia;
  try{const cv=canvasEntrada(lid,eid);await compartilharArquivo(await new Promise(ok=>cv.toBlob(ok,'image/png')),`Entrada ${l.nome} ${dB(d).replace(/\//g,'-')}`.replace(/[\\:*?"<>|]/g,'')+'.png','image/png');}catch(e){console.error(e);toast('Não consegui gerar a imagem');}}
async function imgVenda(id){const sv=G.it[id];if(!sv)return;const l=G.it[sv.lote]||{};const nome=`${ehVenda(sv)?'Venda':tipoSai(sv).replace(/^\S+\s/,'')} ${(ehVenda(sv)?nomeCpr(sv):'').replace(/[\\/:*?"<>|]/g,'')} ${l.nome||''} ${dB(sv.dia).replace(/\//g,'-')}`.replace(/\s+/g,' ').trim();
  try{const cv=canvasVenda(sv);await compartilharArquivo(await new Promise(ok=>cv.toBlob(ok,'image/png')),nome+'.png','image/png');}catch(e){console.error(e);toast('Não consegui gerar a imagem');}}
async function imgLote(id,pdf){const l=G.it[id],C=calcLoteProj(l,calcLote(l)),nome=nomeRes(l,C);pdf=pdf||window.__expPdf;window.__expPdf=false;
  try{const cv=canvasLotePais(l,C);if(pdf)return await compartilharArquivo(fzPdf([cv]),nome+'.pdf','application/pdf');
    await compartilharArquivo(await new Promise(ok=>cv.toBlob(ok,'image/png')),nome+'.png','image/png');}catch(e){console.error(e);toast(pdf?'Não consegui gerar o PDF':'Não consegui gerar a imagem');}}
function xlsGraf(){const D=dadosGraf(GT.dia);const cab=['Curral'].concat(D.dias.map(d=>dB(d).slice(0,5)),['Média']);
  gExcel(`Leitura de cocho ate ${dB(GT.dia).replace(/\//g,'-')}`,[['Notas',cab,D.linhas.map(o=>{const ns=o.cel.filter(c=>c&&c.nota!=null);return [xc(o.c)].concat(o.cel.map(x=>x?(x.pctLiv&&x.nota==null?xc(notaLt(x)):xc(x.nota,'int')):xc('')),[xc(ns.length?ns.reduce((a,x)=>a+x.nota,0)/ns.length:NaN,'dec')]);}),[16].concat(D.dias.map(()=>8),[9])],
    ['Kg do dia',cab.slice(0,-1),D.linhas.map(o=>[xc(o.c)].concat(o.cel.map(x=>x&&ok(x.novo)?xc(x.novo,'int'):xc('')))),[16].concat(D.dias.map(()=>9))]]);}

/* ---------- relatórios ---------- */
const REL_ABRE={relDia:'dia',indices:'indices',perLote:'periodo',vendas:'vendas',comp:'comp',pesagens:'pesagens',faltRel:'faltRel'};
/* relatórios por período (De … Até) */
const REL_PER=[
  ['tratosPC','Tratos do período por curral','soma de cada curral no período (previsto, realizado e diferença)'],
  ['tratosPJ','Tratos do período dia a dia','todos os tratos de cada dia do período'],
  ['batidasP','Carregamentos do vagão','carregamentos do período com os insumos e o total'],
  ['efFab','Eficiência de fabricação','acerto do carregado em relação ao previsto, dia a dia: total e cada insumo'],
  ['efForn','Eficiência de fornecimento','acerto do fornecido em relação ao previsto, dia a dia: total e cada curral'],
  ['grafNota','Gráfico de notas','notas da leitura de cocho de cada curral, dia a dia no período (até 90 dias)'],
  ['perLote','Consumo e custo por lote','MN, MS/cab/dia, % IMS e custo de cada lote; insumos usados'],
  ['grafBar','Gráfico de consumo kg e %IMS','kg realizado e % IMS de cada curral em barras, dia a dia no período (até 90 dias)'],
  ['grafIms','Gráfico de %IMS','% IMS realizado de cada curral, dia a dia no período (até 90 dias)'],
  ['comp','Comparativo de lotes','todos os lotes lado a lado (não depende da data)'],
  ['estMov','Estoque · movimentações','entradas, saídas e consumo de cada produto no período'],
  ['vendas','Vendas por comprador','vendas do período: preço, rendimento e R$/cab'],
  ['pesagens','Pesagens dos lotes','pesagens lançadas no período: dias, consumo, ganho por cabeça e do lote, GMD'],
  ['faltRel','Animais faltantes','origem, data, quantidade, pesos, custo separado e situação (pendente / achados)']];
function relModo(){return GT&&GT.relModo==='per'?'per':'dia';}
/* Config › Conf. balança: a mesma lista de relatórios, só com os da balança */
const REL_BAL_DIA=[
  ['confBal','Conferência da balança','carregamentos e tratos com a balança no início e no fim, e o balanço do vagão'],
  ['confRes','Balanço do vagão','uma linha por carregamento: já tinha, carregado, fornecido, devia sobrar, sobrou e a mais'],
  ['saltos','Saltos da balança por curral','quanto a balança subiu ou desceu antes de cada curral, sem descarregar']];
const REL_BAL_PER=[
  ['confResP','Balanço do vagão','uma linha por carregamento do período: já tinha, carregado, fornecido, devia sobrar, sobrou e a mais'],
  ['saltosP','Saltos da balança por curral','em quais currais a balança mais sobe ou desce no trajeto (média, maior, soma)'],
  ['confBalP','Conferência da balança dia a dia','a conferência completa de cada dia do período (uma página por dia)']];
function relBal(){return !!(GT&&GT.t==='cfg'&&GT.cfgSel==='confbal');}
function relLista(){return relBal()?(relModo()==='per'?REL_BAL_PER:REL_BAL_DIA):relModo()==='per'?REL_PER:REL_DIA;}
function relSelK(){return (relBal()?'relExpB':'relExp')+(relModo()==='per'?'P':'');}
function relFaixa(){const hj=hojeKey(),b=GT.rFim||hj,a=GT.rIni||somaDias(b,-6);return a<=b?[a,b]:[b,a];}
function relExpSel(){const ks=new Set(relLista().map(x=>x[0]));return relExpSel0().filter(x=>ks.has(x));}
function relExpSel0(){const per=relModo()==='per',k=relSelK();if(window.__relExpVer&&window.__relExpVer[k])return window.__relExpVer[k];const c=gCfg();return Array.isArray(c[k])?c[k]:relBal()?relLista().map(x=>x[0]):(per?['tratosPC','perLote']:['tratosC','indices','estoque']);}
/* lista de relatórios (fora da seleção): todos juntos, cada um abre com os filtros que precisa */
const REL_LISTA=['tratosPJ','tratosPC','batidasP','efFab','efForn','grafNota','fezes','resumo','indices','grafBar','grafIms','perLote','lotes','comp','pesagens','faltRel','estoque','insumos','estMov','vendas'];
/* datas de cada relatório: só por período · só por dia · sem data (o resto: por dia ou por período) */
const REL_SO_PER=new Set(['tratosPJ','tratosPC','batidasP','efFab','efForn','grafBar','grafIms','grafNota','faltRel','perLote','pesagens','vendas','estMov']),REL_SO_DIA=new Set(['resumo','indices','fezes','estoque']),REL_SEM_DATA=new Set(['lotes','insumos','comp']);
function tRels(t){const per=relModo()==='per',dia=(t&&t.dia)||hojeKey(),[ini,fim]=relFaixa(),sel=relExpSel(),selM=!!(t&&t.relSel),ab=t&&t.relAb,bal0=relBal(),LST=!selM&&!bal0?REL_LISTA.map(k=>REL_DIA.concat(REL_PER).find(x=>x[0]===k)).filter(Boolean):relLista(),ck=per?ini+'|'+fim:dia;
  if(ab&&!selM&&relBal()&&relVerCache.k!==ab+'|'+ck+relGrafSig(ab))setTimeout(relVerCarregar,60);
  const abre=k=>REL_ABRE[k]?`<button type="button" class="mini gRelAbre" data-g="ir" data-t="${REL_ABRE[k]}"${per?` data-ini="${ini}" data-fim="${fim}"`:` data-dia="${dia}"`}>abrir a tela completa ›</button>`:'';
  const grpT=(k,ix)=>{if(relBal()||typeof REL_GRP==='undefined')return '';const g=REL_GRP[k],gA=ix?REL_GRP[LST[ix-1][0]]:null;return g&&g!==gA?`<h3 class="gRelGrp">${g}</h3>`:'';};
  const lista=selM?LST.map(([k,tt,d],ix)=>grpT(k,ix)+`<label class="gRelIt"><input type="checkbox" data-relx="${k}"${sel.includes(k)?' checked':''}><span><b>${tt}</b><small>${d}</small></span></label>`).join('')
    :!relBal()?LST.map(([k,tt,d],ix)=>grpT(k,ix)+`<div class="gRelBloco"><button type="button" class="gRelIt gRelVerBt" data-g="relAbre" data-k="${k}"><span><b>${tt}</b><small>${d}</small></span><i>›</i></button></div>`).join('')
    :LST.map(([k,tt,d],ix)=>grpT(k,ix)+`<div class="gRelBloco${ab===k?' ab':''}"><button type="button" class="gRelIt gRelVerBt" data-g="relVer" data-k="${k}"><span><b>${tt}</b><small>${ab===k?'toque para fechar':d}</small></span><i>${ab===k?'▲':'▼'}</i></button>
      ${ab===k&&relGrafSig(k)?relGrafCtl(k,dia):''}${ab===k?`<div class="gRelVer" id="gRelVer" title="Toque para ver em tela cheia">${relVerCache.k===k+'|'+ck+relGrafSig(k)?relVerCache.h:'<p class="note">Carregando o relatório…</p>'}</div>`:''}</div>`).join('');
  const atalho=(n,r)=>`<button type="button" class="mini" data-g="relAtalho" data-n="${n}">${r}</button>`;
  const bal=relBal();
  return `<section class="panel"><h2>${bal?'Conferência da balança':'Relatórios'}</h2>${bal?'<p class="note">Relatórios para conferir a balança e o vagão: o que entrou, o que saiu e o que sobrou, e onde a balança sobe ou desce sem carregar.</p>':''}
  ${selM||bal?`<div class="gRelModo"><button type="button" class="${per?'':'on'}" data-g="relModo" data-m="dia">📅 Por dia</button><button type="button" class="${per?'on':''}" data-g="relModo" data-m="per">📆 Por período</button></div>
  ${per?`<div class="row gRelAtalhos">${atalho(7,'7 dias')}${atalho(15,'15 dias')}${atalho(30,'30 dias')}${atalho('mes','Este mês')}</div>
    <div class="gPerDatas gRelDatas"><label>De<input type="date" id="gRelIni" value="${ini}"></label><label>Até<input type="date" id="gRelFim" value="${fim}"></label></div>`:navData('gRelDia',dia,'Data')}`:''}
  <button type="button" class="gRelSelBt${selM?' on':''}" data-g="relSel">${selM?'✕ Cancelar seleção':'☑ Selecionar para exportar'}</button>
  ${selM?`<div class="row compart fz3 expTopo gRelExpBts"><button class="verde" data-g="relExp" data-o="pdf">📄 PDF</button><button class="verde" data-g="relExp" data-o="img">🖼 Foto</button><button class="verde" data-g="relExp" data-o="xls">📊 Excel</button></div>
  <p class="note">Marque os relatórios e toque em <b>PDF</b>, <b>Foto</b> ou <b>Excel</b>: sai tudo junto, ${per?'do período escolhido':'da data escolhida'}. <b id="gRelN">${sel.length} marcado(s)</b></p>`
  :`<p class="note">${relBal()?'Toque num relatório para ver aqui embaixo.':'Toque num relatório para abrir: filtros, exportar e a visualização.'} Para enviar vários juntos, use <b>Selecionar para exportar</b>.</p>`}
  <div class="gRelLista gRelExpL">${lista}</div>
  ${bal?'':`<button type="button" class="mini gRelCpr" data-g="ir" data-t="compradores">🤝 Cadastro de compradores</button>
  <p class="note">O relatório de um lote fica dentro do lote: Lotes → escolha o lote → Resultado.</p>`}</section>`;}
/* tela de um relatório: filtros → botões de exportar → visualização (igual à imagem exportada) */
/* o mesmo relatório por dia e por período */
const REL_PAR={tratosC:'tratosPC',tratosJ:'tratosPJ',batidas:'batidasP',relDia:'perLote',grafIms:'grafIms',grafNota:'grafNota',faltRel:'faltRel'};
const relParDe=(k,m)=>m==='per'?(REL_PAR[k]||null):(Object.keys(REL_PAR).find(x=>REL_PAR[x]===k)||null);
function tRelTela(t){{const k0=t.relAb||'';if(REL_SO_PER.has(k0))t.relModo='per';else if(REL_SO_DIA.has(k0)||REL_SEM_DATA.has(k0))t.relModo='dia';}const k=t.relAb,per=relModo()==='per',dia=t.dia||hojeKey(),[ini,fim]=relFaixa(),it=relLista().find(x=>x[0]===k)||REL_DIA.concat(REL_PER).find(x=>x[0]===k)||[k,k,''],ck=per?ini+'|'+fim+(GT&&GT.faltTodos&&k==='faltRel'?'|T':''):dia;
  if(relVerCache.k!==k+'|'+ck+relGrafSig(k))setTimeout(relVerCarregar,60);
  const hj=hojeKey(),nP=fim===hj?difDias(ini,fim)+1:0,mesP=fim===hj&&ini===hj.slice(0,8)+'01';
  const tds=k==='faltRel'&&!!t.faltTodos,atalho=(n,r)=>`<button type="button" class="mini${!tds&&(n==='mes'?mesP:nP===n&&!mesP)?' sel':''}" data-g="relAtalho" data-n="${n}">${r}</button>`;
  const graf=!!relGrafSig(k),fixo=REL_SO_PER.has(k)||REL_SO_DIA.has(k)||REL_SEM_DATA.has(k),doisModos=!fixo&&!!(relParDe(k,'per')||relParDe(k,'dia'));
  const modo=doisModos?`<div class="gRelModo"><button type="button" class="${per?'':'on'}" data-g="relModoT" data-m="dia">📅 Por dia</button><button type="button" class="${per?'on':''}" data-g="relModoT" data-m="per">📆 Por período</button></div>`:'';
  const hojeAt=atalho(1,'Hoje');   /* atalhos em sequência: Hoje · 7 · 15 · 30 dias · Este mês */
  const datas=REL_SEM_DATA.has(k)?'':per?`<div class="row gRelAtalhos">${hojeAt}${atalho(7,'7 dias')}${atalho(15,'15 dias')}${atalho(30,'30 dias')}${atalho('mes','Este mês')}${k==='faltRel'?`<button type="button" class="mini${tds?' sel':''}" data-g="relAtalho" data-n="todos">Todos</button>`:''}</div>
    ${GT.rUm&&ini===fim?navData('gRelUm',ini,'Data'):`<div class="gPerDatas gRelDatas"><label>De<input type="date" id="gRelIni" value="${ini}"></label><label>Até<input type="date" id="gRelFim" value="${fim}"></label></div>`}`:navData('gRelDia',dia,'Data');   /* v569: "Hoje" abre uma data só, com as setinhas para voltar e passar os dias */
  const semXls=k==='estoque';
  const abre=REL_ABRE[k]?`<button type="button" class="mini gRelAbre" data-g="ir" data-t="${REL_ABRE[k]}"${per?` data-ini="${ini}" data-fim="${fim}"`:` data-dia="${dia}"`}>abrir a tela completa ›</button>`:'';
  return `<section class="panel"><h2>${esc(it[1])}</h2>
  ${modo}${datas}${/^ef(Fab|Forn)$/.test(k)?efCtl(k,ini,fim):relGrafSig(k)?relGrafCtl(k,per?fim:dia):''}
  ${relGrafSig(k)&&!/^ef(Fab|Forn)$/.test(k)?'':`<div class="row compart fz3 expTopo gRelExpBts"><button class="verde" data-g="relTelaExp" data-o="pdf">📄 PDF</button><button class="verde" data-g="relTelaExp" data-o="img">🖼 Foto</button>${semXls?'':'<button class="verde" data-g="relTelaExp" data-o="xls">📊 Excel</button>'}</div>`}
  ${abre}
  <div class="gRelVer" id="gRelVer" title="Toque para ver em tela cheia">${relVerCache.k===k+'|'+ck+relGrafSig(k)?relVerCache.h:'<p class="note">Carregando o relatório…</p>'}</div></section>`;}
function linhasDia(dia){const X=gCtx();return X.L.map(l=>({l,x:diaLote(l,dia,X)})).filter(o=>o.x).sort((a,b)=>porCurral(a.l,b.l));}
function tDia(t){
  const dia=t.dia||hojeKey(),ls=linhasDia(dia),T={cab:0,mn:0,ms:0,cr:0,co:0,pvP:0},ins={};
  const rows=ls.map(({l,x})=>{T.cab+=x.cab;T.mn+=x.mn;if(ok(x.ms)&&x.mn>0){T.ms+=x.ms;T.pvP+=x.cab*x.peso;T.cabMs=(T.cabMs||0)+x.cab;}if(ok(x.custoR))T.cr+=x.custoR;T.co+=x.custoOp;somaInsumos(ins,x);
    const tot=(ok(x.custoR)?x.custoR:0)+x.custoOp;const lt=G.it[idLeit(dia,x.c)];
    return cartaoLote(l,x.c,`${esc(x.rac)}${lt&&!lt.del?' · nota de cocho '+notaLt(lt):''}`,[[nf(x.cab),'cab'],[nf(x.peso),'kg proj.'],[nf(x.mn),'kg MN'],[nf(x.msCab,2),'MS/cab'],[pc(x.pv,2),'% IMS'],[rs(tot/x.cab),'custo/cab']]);}).join('');
  const tot=T.cr+T.co;
  return `${voltar('Relatórios')}<section class="panel"><h2>Relatório do dia</h2>
    ${navData('gDiaDia',dia,'Data')}
    <div class="stat gStat3">${st('Cabeças',nf(T.cab))}${st('MN total',nf(T.mn)+' kg')}${st('MS/cab',nf(T.cabMs?T.ms/T.cabMs:NaN,2)+' kg')}
      ${st('% peso vivo',pc(T.pvP?T.ms/T.pvP*100:NaN,2))}${st('Custo total',rs(tot))}${st('Custo/cab',rs(T.cab?tot/T.cab:NaN))}</div>
    <p class="note">Ração ${rs(T.cr)} + operacional ${rs(T.co)}.</p>
    ${rows||'<p class="note">Nenhum lote nesta data.</p>'}
    <p class="note">Peso = projetado pela última pesagem e a meta de ganho. MN = trato realizado no curral (dividido por cabeça se houver mais de um lote).</p>
    ${rows?'<div class="row compart"><button class="verde" data-g="imgDia">🖼 Foto</button><button class="verde" data-g="xlsDia">📊 Excel</button></div>':''}</section>
  ${Object.keys(ins).length?card('Insumos usados no dia',tabInsumos(ins)+'<p class="note">Calculado pelo trato realizado em cada curral × fórmula da ração do dia.</p>'):''}
  ${batidasDiaCard(dia)}`;
}
/* batidas (carregamentos do vagão) do dia: previsto × carregado de cada uma; o realizado é o que sai do estoque */
function batidasDiaCard(dia){const B=gTodos('carga').filter(c=>c.dia===dia).sort((a,b)=>(a.ts0||0)-(b.ts0||0));if(!B.length)return '';
  const kg=(c,k)=>(c.itens||[]).reduce((a,x)=>a+(k==='real'?(ok(+x.real)&&x.real!==null?+x.real:0):(+x.prev||0)),0);
  const rows=B.map(c=>{const p=kg(c,'prev'),r=kg(c,'real');return `<tr><td class="hora">${esc(c.hora||'')}</td><td class="c">${c.avulso?'Avulso':'Trato '+esc((c.tratos||[c.trato]).join('+'))}<small>${esc(c.racNome||'')}</small></td><td>${nf(p)}</td><td><b>${r?nf(r):'—'}</b></td><td class="${r?classeDesv(r-p,p):''}">${r?sgn(r-p):''}</td></tr>`;}).join('');
  const tp=B.reduce((a,c)=>a+kg(c,'prev'),0),tr=B.reduce((a,c)=>a+kg(c,'real'),0);
  return card('Carregamentos do dia',`<div class="tablebox"><table class="gTab"><thead><tr><th>Hora</th><th>Carregamento</th><th>Previsto</th><th>Carregado</th><th>Dif.</th></tr></thead><tbody>${rows}<tr class="grp"><td></td><td>Total · ${B.length} carregamento(s)</td><td>${nf(tp)}</td><td>${nf(tr)}</td><td>${tr?sgn(tr-tp):''}</td></tr></tbody></table></div>
    <p class="note">Carregado = soma do realizado de cada produto no carregamento. É o que sai do Estoque.</p>`);}
function textoDia(){const dia=$('gDiaDia').value,ls=linhasDia(dia);
  let cab=0,mn=0,ms=0,c=0;const linhas=ls.map(({l,x})=>{cab+=x.cab;mn+=x.mn;ms+=ok(x.ms)?x.ms:0;const t=(ok(x.custoR)?x.custoR:0)+x.custoOp;c+=t;
    return `*${x.c}* · ${l.nome} · ${nf(x.cab)} cab · ${nf(x.peso)} kg\n  MN ${nf(x.mn)} kg (${nf(x.mnCab,1)}/cab) · MS ${nf(x.msCab,2)} kg/cab · IMS ${pc(x.pv,2)}\n  Custo ${rs(t)} (${rs(t/x.cab)}/cab)`;});
  return `*Relatório do dia ${dB(dia)}*\n\n${linhas.join('\n\n')}\n\n*Total:* ${nf(cab)} cab · MN ${nf(mn)} kg · MS ${nf(ms)} kg · ${rs(c)}`;}
function xlsDia(d){const dia=d||$('gDiaDia').value,ls=linhasDia(dia),ins={};
  const r=ls.map(({l,x})=>{somaInsumos(ins,x);const t=(ok(x.custoR)?x.custoR:0)+x.custoOp;
    return [xc(dia,'dia'),xc(x.c),xc(l.nome),xc(x.rac),xc(x.cab,'int'),xc(x.peso,'int'),xc(x.mn,'int'),xc(x.ms,'int'),xc(x.mnCab,'dec'),xc(x.msCab,'dec'),xc(x.pv/100,'pct'),xc(x.custoR,'rs'),xc(x.custoOp,'rs'),xc(t,'rs'),xc(t/x.cab,'rs')];});
  gExcel(`Relatório do dia - ${dB(dia).replace(/\//g,'-')}`,[['Por lote',['Data','Curral','Lote','Ração','Cabeças','Peso proj. (kg)','MN (kg)','MS (kg)','MN/cab','MS/cab','% IMS','Custo ração','Custo operacional','Custo total','Custo/cab'],r,[11,10,18,14,9,10,10,10,9,9,8,13,13,13,11]],
    ['Insumos',['Insumo','kg (MN)','Custo'],Object.entries(ins).map(([n,o])=>[xc(n),xc(o.kg,'int'),xc(o.rs,'rs')]),[22,12,14]]]);}

function periodoDados(ini,fim){
  const X=gCtx(),por=new Map(),diario=[],ins={};
  for(let d=ini,i=0;d<=fim&&i<1500;d=somaDias(d,1),i++){X.L.forEach(l=>{const x=diaLote(l,d,X);if(!x)return;
    let o=por.get(l.uid);if(!o){o={l,cabDias:0,mn:0,ms:0,cr:0,co:0,pvS:0,pvN:0,dias:0,cab:0};por.set(l.uid,o);}
    o.dias++;o.cabDias+=x.cab;o.mn+=x.mn;if(ok(x.ms))o.ms+=x.ms;if(x.mn>0){o.cdMN=(o.cdMN||0)+x.cab;if(ok(x.ms)){o.cdMS=(o.cdMS||0)+x.cab;if(ok(x.peso))o.pk=(o.pk||0)+x.cab*x.peso;}}   /* médias ponderadas: só dias com trato */if(ok(x.custoR))o.cr+=x.custoR;o.co+=x.custoOp;if(ok(x.pv)&&x.mn>0){o.pvS+=x.pv;o.pvN++;}o.cab=x.cab;
    somaInsumos(ins,x);diario.push({d,l,x});});}
  por.forEach(o=>{o.out=custosDe(o.l).filter(c=>c.dia>=ini&&c.dia<=fim).reduce((a,c)=>a+(+c.rs||0),0);});
  return {lotes:[...por.values()].sort((a,b)=>porCurral(a.l,b.l)),diario,ins};
}
function tPeriodo(t){
  const hj=hojeKey(),fim=t.fim||hj,ini=t.ini||somaDias(fim,-6);GT.ini=ini;GT.fim=fim;
  const D=periodoDados(ini,fim),T={cd:0,mn:0,ms:0,cr:0,co:0,out:0};
  const rows=D.lotes.map(o=>{T.cd+=o.cabDias;T.mn+=o.mn;T.ms+=o.ms;T.cr+=o.cr;T.co+=o.co;T.out+=o.out;const tot=o.cr+o.co+o.out;
    return cartaoLote(o.l,curralEm(o.l,fim),`${nf(o.dias)} dias no período · ${nf(o.cabDias/o.dias)} cab em média`,[[nf(o.mn),'kg MN'],[nf(o.ms/(o.cdMS||NaN),2),'MS/cab/dia'],[pc(o.pk>0?o.ms/o.pk*100:NaN,2),'% IMS'],[rs(tot),'custo total'],[rs((o.cr+o.co)/o.cabDias),'R$/cab/dia'],[rs(o.out),'outros custos']]);}).join('');
  const tot=T.cr+T.co+T.out;
  const atalho=(n,r)=>`<button class="mini" data-g="perAtalho" data-n="${n}">${r}</button>`;
  return `${voltar('Relatórios')}<section class="panel"><h2>Relatório por período</h2>
    <div class="gForm"><div class="gCampo"><label for="gPerIni">De</label><input type="date" id="gPerIni" value="${ini}"></div><div class="gCampo"><label for="gPerFim">Até</label><input type="date" id="gPerFim" value="${fim}"></div></div>
    <div class="row">${atalho(7,'7 dias')}${atalho(15,'15 dias')}${atalho(30,'30 dias')}${atalho('mes','Este mês')}</div>
    <div class="stat gStat3">${st('Cab-dia',nf(T.cd))}${st('MN total',nf(T.mn)+' kg')}${st('MS/cab/dia',nf(T.cd?T.ms/T.cd:NaN,2)+' kg')}
      ${st('Custo total',rs(tot))}${st('R$/cab/dia',rs(T.cd?(T.cr+T.co)/T.cd:NaN))}${st('Outros custos',rs(T.out))}</div>
    <p class="note">Ração ${rs(T.cr)} + operacional ${rs(T.co)}${T.out?` + outros custos ${rs(T.out)}`:''}.</p>
    ${rows||'<p class="note">Nada nesse período.</p>'}
    ${rows?'<div class="row compart"><button class="verde" data-g="imgPer">🖼 Foto</button><button class="verde" data-g="xlsPer">📊 Excel</button></div>':''}</section>
  ${Object.keys(D.ins).length?card('Insumos usados no período',tabInsumos(D.ins)):''}`;
}
function xlsPer(){const ini=GT.ini,fim=GT.fim,D=periodoDados(ini,fim);
  const r1=D.lotes.map(o=>[xc(curralEm(o.l,fim)),xc(o.l.nome),xc(o.dias,'int'),xc(o.cabDias,'int'),xc(o.mn,'int'),xc(o.ms,'int'),xc(o.mn/(o.cdMN||NaN),'dec'),xc(o.ms/(o.cdMS||NaN),'dec'),xc(o.pk>0?o.ms/o.pk:NaN,'pct'),xc(o.cr,'rs'),xc(o.co,'rs'),xc(o.out,'rs'),xc(o.cr+o.co+o.out,'rs'),xc((o.cr+o.co)/o.cabDias,'rs')]);
  const r2=D.diario.map(({d,l,x})=>[xc(d,'dia'),xc(x.c),xc(l.nome),xc(x.rac),xc(x.cab,'int'),xc(x.peso,'int'),xc(x.mn,'int'),xc(x.ms,'int'),xc(x.msCab,'dec'),xc(x.pv/100,'pct'),xc(x.custoR,'rs'),xc(x.custoOp,'rs')]);
  gExcel(`Relatório ${dB(ini).replace(/\//g,'-')} a ${dB(fim).replace(/\//g,'-')}`,[
    ['Por lote',['Curral','Lote','Dias','Cab-dia','MN (kg)','MS (kg)','MN/cab/dia','MS/cab/dia','% IMS médio','Custos de alimentação','Custo operacional','Outros custos','Custo total','Ração+oper./cab/dia'],r1,[10,18,7,9,11,11,10,10,9,13,13,13,13,12]],
    ['Por dia',['Data','Curral','Lote','Ração','Cabeças','Peso proj.','MN (kg)','MS (kg)','MS/cab','% IMS','Custo ração','Custo operacional'],r2,[11,10,18,14,9,10,10,10,9,8,13,13]],
    ['Insumos',['Insumo','kg (MN)','Custo'],Object.entries(D.ins).map(([n,o])=>[xc(n),xc(o.kg,'int'),xc(o.rs,'rs')]),[22,12,14]]]);}

function tComp(t){
  const todosL=gTodos('lote').filter(l=>t.enc?!ativo(l):true).sort(porCurral);
  const Cs=todosL.map(l=>({l,C:calcLoteFix(l)}));   /* mesma base dos cards dos lotes */GT.compEnc=!!t.enc;
  const rows=Cs.map(({l,C})=>cartaoLote(l,curralEm(l,C.ate),`${C.fim?'Arquivado em '+dB(C.fim):'Ativo'} · ${nf(C.dias)} dias${[sexoTxt(l.sexo),l.raca].filter(Boolean).length?' · '+esc([sexoTxt(l.sexo),l.raca].filter(Boolean).join(' · ')):''}`,
    [[nf(C.cabV?C.gmdV:l.gmd,2),C.cabV?'GMD real':'GMD meta'],[nf(C.msCab,2),'MS/cab/dia'],[pc(C.pv,2),'% IMS'],[ok(C.conv)?nf(C.conv,2):'—','conversão'],[ok(C.custoArr)?rs(C.custoArr):'—','R$/@ prod.'],(()=>{const V=vendaEst(l,C);return [ok(V.res)?rs(V.res/cabRes(C)):'—',C.fim?'lucro/cab':'result./cab (est.)',ok(V.res)?(V.res>=0?'ok':'bad'):''];})()])).join('');
  return `${voltar('Relatórios')}<section class="panel"><h2>Comparativo de lotes</h2>
    <div class="row"><button class="mini${t.enc?'':' sel'}" data-g="ir" data-t="comp">Todos</button><button class="mini${t.enc?' sel':''}" data-g="ir" data-t="comp" data-enc="1">Só arquivados</button></div>
    ${rows||'<p class="note">Nenhum lote.</p>'}
    <p class="note">Conversão e custo da @ produzida aparecem depois das vendas. Lote arquivado: lucro real. Lote ativo: resultado estimado (peso projetado × rendimento × preço da @ do lote − custo); fica — se o lote não tem preço da @ de venda.</p>
    ${rows?'<div class="row compart fz3"><button class="verde" data-g="pdfComp">📄 PDF</button><button class="verde" data-g="imgComp">🖼 Foto</button><button class="verde" data-g="xlsComp">📊 Excel</button></div>':''}</section>`;
}
function xlsComp(){const todosL=gTodos('lote').filter(l=>GT.compEnc?!ativo(l):true).sort(porCurral);
  const r=todosL.map(l=>{const C=calcLoteFix(l),e=l.ent;return [xc(l.nome),xc(C.fim?'Arquivado':'Ativo'),xc(curralEm(l,C.ate)),xc(sexoTxt(l.sexo)),xc(l.raca||''),xc(e.dia,'dia'),xc(C.fim||'','dia'),xc(C.dias,'int'),xc(C.cabE,'int'),xc(C.cabV,'int'),xc(C.mortes,'int'),
    xc(C.pesoE,'int'),xc(C.pesoV,'int'),xc(C.gmdV,'dec'),xc(l.gmd,'dec'),xc(C.msCab,'dec'),xc(C.pv/100,'pct'),xc(C.conv,'dec'),xc(C.compra,'rs'),xc(C.alim,'rs'),xc(C.op,'rs'),xc(C.outros,'rs'),xc(C.custo,'rs'),xc(C.receita,'rs'),xc(C.arrProd,'dec'),xc(C.custoArr,'rs'),xc(C.lucro,'rs'),xc(ok(C.lucroCab)?C.lucroCab:C.lucro/cabRes(C),'rs'),...(()=>{const E=C.fim?null:estVendaDet(l,C);return E&&E.pr>0?[xc(E.pr,'rs'),xc(E.rc/100,'pct'),xc(E.rec,'rs'),xc(E.res,'rs'),xc(E.resCab,'rs'),xc(E.pontoEq,'rs')]:[xc(''),xc(''),xc(''),xc(''),xc(''),xc('')];})(),xc(C.compra/C.cabE,'rs'),xc((C.alim+C.op)/C.cabE,'rs'),xc(C.custoCabDia,'rs')];});
  gExcel('Comparativo de lotes',[['Lotes',['Lote','Situação','Curral','Sexo','Raça','Entrada','Saída','Dias','Cab. entrada','Cab. vendidas','Mortes','Peso entrada','Peso saída','GMD real','GMD meta','MS/cab/dia','% IMS','Conversão','Compra','Custos de alimentação','Operacional','Outros custos','Custo total','Receita','@ produzidas','Custo @ produzida','Lucro','Lucro/cab','Preço @ venda (est.)','Rendimento venda','Venda estimada','Resultado estimado','Resultado est./cab','Preço @ p/ empatar','R$/cab compra','R$/cab tratos','R$/cab/dia'],r]]);}
/* evolução do consumo: exporta os dias do período escolhido na tela (7/15/30/desde o início) */
function evolExp(id,tp){const l=G.it[id];if(!l)return;const X=gCtx(),fim=fimLote(l),dRef=GT.dia||fim||hojeKey(),N=GT.evN===0&&fim?Math.max(1,difDias(iniH(l,X),dRef)+1):(GT.evN||15);
  const L=dadosEvol(l,dRef,N).slice().reverse().map(p=>{const y=diaLoteH(l,p.d,X),lt=y?G.it[idLeit(p.d,y.c)]:null;return {p,y,nota:lt&&!lt.del?lt.nota:null};});
  if(!L.length)return toast('Nada para mostrar');
  const V=L.filter(o=>o.y&&o.y.mn>0),md=k=>V.length?V.reduce((a,o)=>a+(+o.y[k]||0),0)/V.length:NaN,mdp=k=>{const v=V.map(o=>o.p[k]).filter(ok);return v.length?v.reduce((a,b)=>a+b,0)/v.length:NaN;};
  const rot=`${esc(l.nome)} · ${dB(L[L.length-1].p.d)} a ${dB(L[0].p.d)} (${nf(L.length)} dias)`,nome=`Evolucao consumo ${l.nome} ${dB(dRef).replace(/\//g,'-')}`;
  if(tp==='xls')return gExcel(nome,[['Evolução do consumo',['Data','Curral','Cabeças','MN lote (kg)','MS lote (kg)','MN/cab (kg)','MS/cab (kg)','% IMS','Peso proj. (kg)','Nota cocho'],
    L.map(o=>[xc(o.p.d,'dia'),xc(o.y?o.y.c:''),xc(o.y?o.y.cab:'',o.y?'int':undefined),xc(o.y&&o.y.mn>0?o.y.mn:'',o.y&&o.y.mn>0?'int':undefined),xc(o.y&&o.y.mn>0?o.y.ms:'',o.y&&o.y.mn>0?'int':undefined),xc(ok(o.p.mn)?o.p.mn:'',ok(o.p.mn)?'dec':undefined),xc(ok(o.p.ims)?o.p.ims:'',ok(o.p.ims)?'dec':undefined),xc(ok(o.p.pv)?o.p.pv/100:'',ok(o.p.pv)?'pct':undefined),xc(ok(o.p.peso)?o.p.peso:'',ok(o.p.peso)?'int':undefined),xc(o.nota==null?'':o.nota)])
    .concat([[xc('Média'),xc(''),xc(''),xc(md('mn'),'int'),xc(md('ms'),'int'),xc(mdp('mn'),'dec'),xc(mdp('ims'),'dec'),xc(mdp('pv')/100,'pct'),xc(''),xc('')]]),[11,10,9,12,12,11,11,9,12,10]]]);
  window.__expPdf=tp==='pdf';
  return enviarImg(`Evolução do consumo · ${l.nome}`,[{cab:`${dB(L[L.length-1].p.d)} a ${dB(L[0].p.d)} · ${nf(L.length)} dias · médias: MS/cab ${nf(mdp('ims'),2)} kg · MN/cab ${nf(mdp('mn'),2)} kg · IMS ${pc(mdp('pv'),2)}`,
    cols:[['Dia',110,'l'],['MN kg',110,'r'],['MS/cab',110,'r'],['% IMS',110,'r'],['Nota',90,'r']],
    linhas:L.map(o=>[dB(o.p.d),o.y&&o.y.mn>0?nf(o.y.mn):'—',ok(o.p.ims)?nf(o.p.ims,2):'—',ok(o.p.pv)?pc(o.p.pv,2):'—',o.nota==null?'—':notaTxt(o.nota)])}],nome);}
function xlsLote(id){const l=G.it[id],C=SIMV&&SIMV.uid===id?calcLoteProj(l,calcLote(l)):calcLote(l),X=gCtx(),r=[];
  for(let d=iniH(l,X),i=0;d<=C.ate&&i<4000;d=somaDias(d,1),i++){const x=diaLoteH(l,d,X);if(!x)continue;const lt=G.it[idLeit(d,x.c)];
    r.push([xc(d,'dia'),xc(x.c),xc(x.rac),xc(x.cab,'int'),xc(x.peso,'int'),xc(x.mn,'int'),xc(x.ms,'int'),xc(x.mnCab,'dec'),xc(x.msCab,'dec'),xc(x.pv/100,'pct'),xc(lt&&!lt.del?lt.nota:''),xc(x.custoR,'rs'),xc(x.custoOp,'rs')]);}
  const res=(GT.relRes||[]).map(([a,b])=>[xc(a),xc(b)]);
  gExcel(nomeRes(l,C),[['Resumo',['Item','Valor'],res,[36,40]],['Dia a dia',['Data','Curral','Ração','Cabeças','Peso proj.','MN (kg)','MS (kg)','MN/cab','MS/cab','% IMS','Nota cocho','Custo ração','Custo operacional'],r,[11,10,14,9,10,10,10,9,9,8,9,13,13]],
    ['Vendas e mortes',['Data','Tipo','Comprador','Cabeças','Peso vivo','Rendimento','@ total','Preço @ bruto','Descontos','Receita líquida','Obs.'],saidasDe(l).map(s=>{const m=s.mot!=='venda'&&ehVenda(s)===false,a=m?NaN:arrobaVenda(s);return [xc(s.dia,'dia'),xc(s.interno?'Fechamento interno':s.mot==='transf'&&+s.vi>0?'Venda interna':{morte:'Morte',falta:'Animais faltantes',transf:'Transferência',apart:'Apartação'}[s.mot]||'Venda'),xc(m?'':nomeCpr(s)),xc(+s.cab,'int'),xc(m?'':+s.peso,'int'),xc(m?'':(+s.rc||0)/100,'pct'),xc(m?'':a,'dec'),xc(m||!a?'':(valorVenda(s)+(+s.desc||0))/a,'rs'),xc(m?'':+s.desc||0,'rs'),xc(m?'':valorVenda(s),'rs'),xc(s.obs||'')];}),[11,8,22,9,10,10,10,12,12,14,22]]]);}

/* ---------- rações ---------- */
function tRacoes(){
  const hj=hojeKey(),Rt=gTodos('racao').sort(porNome),R=Rt.filter(r=>!r.inativa),Ri=Rt.filter(r=>r.inativa);
  const card=r=>{const cp=compRacao(r,hj);const usam=lotesAtivos().filter(l=>{const x=racaoEm(l,hj);return x&&x.uid===r.uid;}).length;
    return `<button class="gItem gRacItem${r.inativa?' gInativa':''}" data-g="ir" data-t="racForm" data-id="${r.uid}"><div class="gItemTopo"><b>${esc(r.nome)}</b><span class="pill${usam?' done':''}">${r.inativa?'inativa':usam?usam+' lote(s)':'sem lote'}</span></div>
      ${cp?`<div class="gMini3"><div><small>MS</small><b>${pc(cp.ms)}</b></div><div><small>R$/kg MN</small><b>${rs(cp.custoMN,3)}</b></div><div><small>R$/kg MS</small><b>${rs(cp.custoMS,3)}</b></div></div>
      <div class="gComp"><div class="gCompCab"><span>Insumo</span><span>% MS</span><span>% MN</span></div>${cp.itens.map(i=>`<div><span>${esc(i.nome)}<i style="width:${Math.max(2,Math.min(100,i.pMN||0)).toFixed(1)}%"></i></span><b>${nf(i.pMS,1)}</b><b>${nf(i.pMN,1)}</b></div>`).join('')}</div>`:'<p class="note">sem fórmula</p>'}</button>`;};
  const cards=R.map(card).join('');
  return `<section class="panel"><div class="curhead gLotesTopo"><h2>Rações ativas</h2><span class="gLotesBts"><button type="button" class="mini lima" data-g="ir" data-t="racForm">+ Nova ração</button></span></div>
    <button class="primary" data-g="ir" data-t="racCur">🌾 Rações por curral (mudar a ração)</button>${cards||'<p class="note">Nenhuma ração ativa. Cadastre os insumos primeiro e depois a ração.</p>'}</section>
    ${Ri.length?`<section class="panel"><h2>Rações inativas</h2><p class="note">Não aparecem no Carregar, no Fornecer nem nos lotes. Os registros antigos continuam.</p>${Ri.map(card).join('')}</section>`:''}`;
}
/* ordem de carregamento da ração (r.ordem = lista de insumos); o que não está na lista vai no fim, na ordem da fórmula */
function ordenarRac(r,L,f){const o=(r&&Array.isArray(r.ordem))?r.ordem:[];if(!o.length)return L.slice();f=f||(i=>i.ins);const p=x=>{const k=o.indexOf(f(x));return k<0?1e6:k;};return L.map((x,j)=>[x,j]).sort((a,b)=>p(a[0])-p(b[0])||a[1]-b[1]).map(z=>z[0]);}
function tRacForm(t){
  const r=t.id?G.it[t.id]:null,hj=hojeKey(),v=r?vig(r.versoes,hj):null;
  if(!GT.itens)GT.itens=v?ordenarRac(r,v.itens).map(i=>({ins:i.ins,pMS:i.pMS})):[{ins:'',pMS:''}];
  const ops=opInsumos();
  if(!ops.length)return `${voltar()}<section class="panel"><h2>Nova ração</h2><p class="note">Cadastre os insumos primeiro (silagem, DDG, núcleo…).</p><button class="lima" data-g="ir" data-t="insForm">+ Novo insumo</button></section>`;
  const linhas=GT.itens.map((i,k)=>`<div class="gRacLin"><select data-ri="${k}"><option value="">Selecione</option>${ops.map(([a,b])=>`<option value="${a}"${a===i.ins?' selected':''}>${esc(b)}</option>`).join('')}</select>
    <input class="cell num" inputmode="decimal" data-rp="${k}" value="${esc(vIn(gNum(i.pMS)))}" placeholder="%MS"><input class="cell num" inputmode="decimal" data-rn="${k}" value="${esc(vIn(gNum(i.pMN)))}" placeholder="%MN"><span class="gRacOrd"><button type="button" class="mini" data-g="racUp" data-i="${k}"${k?'':' disabled'} aria-label="Subir">▲</button><button type="button" class="mini" data-g="racDn" data-i="${k}"${k<GT.itens.length-1?'':' disabled'} aria-label="Descer">▼</button></span><button class="mini danger" data-g="racRm" data-i="${k}">✕</button></div>`).join('');
  const vers=r?(r.versoes||[]).slice().sort((a,b)=>a.desde<b.desde?1:-1).map(x=>`<div class="gVers"><b>${x.desde<='2000-01-01'?'Fórmula inicial':'Desde '+dB(x.desde)}</b><span>${x.itens.map(i=>{const n=G.it[i.ins];return `${esc(n?n.nome:'?')} ${nf(+i.pMS,1)}%`;}).join(' · ')}</span></div>`).join(''):'';
  return `${voltar()}<section class="panel"><h2>${r?'Ração':'Nova ração'}</h2>
    <div class="gForm">${campo({k:'nome',l:'Nome da ração',v:GT.nome!=null?GT.nome:(r?r.nome:''),ph:'Ex.: Terminação'})}${campo({k:'desde',l:'Fórmula vale a partir de',t:'dia',v:GT.desde||hj,ajuda:r?'Mudou a fórmula? Os dias antes dessa data continuam com a fórmula antiga.':''})}</div>
    <label>Insumos da fórmula · na ordem de carregamento</label><p class="note">Use ▲ ▼ para mudar a ordem: o vagão é carregado de cima para baixo. Preencha %MS ou %MN: o outro é calculado.</p><div class="gRacLin gRacCab"><span>%MS</span><span>%MN</span><span>Ordem</span></div>${linhas}
    <button data-g="racAdd">+ Adicionar insumo</button>
    <div id="gRacCalc"></div>
    <button class="primary" data-g="salvaRac" data-id="${t.id||''}">Salvar ração</button></section>
    <section class="panel"><h2>Receita do vagão</h2><div class="gCampo"><label for="gVag">Total a misturar (kg de matéria natural)</label><input id="gVag" type="text" class="num" inputmode="decimal" value="${GT.vag||1000}"></div><div id="gVagRes"></div></section>
    ${r?`<section class="panel"><h2>Situação</h2><p class="note">${r.inativa?'<b>Inativa</b>: não aparece no Carregar, no Fornecer nem nos lotes. Os registros antigos continuam.':'<b>Ativa</b>: aparece no Carregar, no Fornecer e nos lotes.'}</p>
      <button class="${r.inativa?'lima':'danger'}" data-g="racAtiva" data-id="${r.uid}">${r.inativa?'✓ Reativar ração':'⏸ Inativar ração (não vai usar mais)'}</button></section>
    <section class="panel"><h2>Histórico da fórmula</h2>${vers}<button class="dangerfill" data-g="apagaRac" data-id="${r.uid}">Apagar ração</button></section>`:''}`;
}
function lerItensRac(){if($('gf_nome'))GT.nome=$('gf_nome').value;if($('gf_desde'))GT.desde=$('gf_desde').value;document.querySelectorAll('#gBox [data-ri]').forEach(s=>{const k=+s.dataset.ri;if(GT.itens&&GT.itens[k])GT.itens[k].ins=s.value;});
  document.querySelectorAll('#gBox [data-rp]').forEach(s=>{const k=+s.dataset.rp;if(GT.itens[k])GT.itens[k].pMS=s.value;});
  document.querySelectorAll('#gBox [data-rn]').forEach(s=>{const k=+s.dataset.rn;if(GT.itens[k])GT.itens[k].pMN=s.value;});}
/* %MS ↔ %MN: a coluna que foi digitada por último (GT.racModo) calcula a outra */
function racSync(){const hj=hojeKey(),it=GT.itens||[],msI=i=>{const n=i.ins&&G.it[i.ins];return n&&!n.del?msEm(n,hj):NaN;},r2=x=>Math.round(x*100)/100;
  if(GT.racModo==='mn'){const w=it.map(i=>{const m=msI(i),p=gNum(i.pMN);return ok(m)&&m>0&&p>0?p*m:0;}),s=w.reduce((a,b)=>a+b,0);it.forEach((i,k)=>{i.pMS=s>0&&w[k]>0?String(r2(w[k]/s*100)):'';});}
  else{const w=it.map(i=>{const m=msI(i),p=gNum(i.pMS);return ok(m)&&m>0&&p>0?p/m:0;}),s=w.reduce((a,b)=>a+b,0);it.forEach((i,k)=>{i.pMN=s>0&&w[k]>0?String(r2(w[k]/s*100)):'';});}
  const at=document.activeElement,cl=GT.racModo==='mn'?'rp':'rn',f=GT.racModo==='mn'?'pMS':'pMN';
  document.querySelectorAll(`#gBox [data-${cl}]`).forEach(s=>{const i=it[+s.dataset[cl]];if(i&&s!==at)s.value=vIn(gNum(i[f]));});}
function calcRacao(){
  const box=$('gRacCalc');if(!box)return;lerItensRac();racSync();const hj=hojeKey();
  const somaMN=GT.racModo==='mn'?GT.itens.filter(i=>i.ins).reduce((a,i)=>a+(gNum(i.pMN)||0),0):100,okN=Math.abs(somaMN-100)<0.05;
  const its=GT.itens.filter(i=>i.ins&&gNum(i.pMS)>0).map(i=>({ins:i.ins,pMS:gNum(i.pMS)}));
  const cp=its.length?compRacao({versoes:[{desde:'2000-01-01',itens:its}]},hj):null;
  if(!cp){box.innerHTML='<p class="note">Escolha os insumos e a % de cada um na matéria seca (soma 100%).</p>';$('gVagRes').innerHTML='';return;}
  const soma=cp.somaMS,okS=Math.abs(soma-100)<0.05;
  box.innerHTML=`<div class="tablebox"><table class="gTab gRacTab"><thead><tr><th>Insumo</th><th>% MS</th><th>% MN</th></tr></thead><tbody>
    ${cp.itens.map(i=>`<tr><td class="c">${esc(i.nome)}<small>MS ${pc(i.ms,1)} · ${rs(i.preco)}/t</small></td><td>${nf(i.pMS,1)}</td><td>${nf(i.pMN,1)}</td></tr>`).join('')}
    <tr class="grp"><td>Total</td><td class="${okS?'ok':'bad'}">${nf(soma,1)}</td><td class="${okN?'':'bad'}">${nf(somaMN,1)}</td></tr></tbody></table></div>
    ${!okN?`<p class="aviso bad">A soma na matéria natural está em ${nf(somaMN,1)}%. Precisa dar 100%.</p>`:okS?'':`<p class="aviso bad">A soma na matéria seca está em ${nf(soma,1)}%. Precisa dar 100%.</p>`}
    <div class="stat gStat2">${st('MS da ração',pc(cp.ms))}${st('Custo por kg MN',rs(cp.custoMN,3))}${st('Custo por kg MS',rs(cp.custoMS,3))}${st('Custo por tonelada MN',rs(cp.custoMN*1000))}</div>`;
  const tot=gNum(($('gVag')||{}).value);GT.vag=($('gVag')||{}).value;
  $('gVagRes').innerHTML=tot>0?`<div class="tablebox"><table class="gTab"><thead><tr><th>Insumo</th><th>% MN</th><th>kg no vagão</th></tr></thead><tbody>${cp.itens.map(i=>`<tr><td class="c">${esc(i.nome)}</td><td>${nf(i.pMN,1)}</td><td><b>${nf(tot*i.pMN/100)}</b></td></tr>`).join('')}
    <tr class="grp"><td>Total</td><td>100,0</td><td>${nf(tot)}</td></tr></tbody></table></div><div class="stat">${st('Custo desta mistura',rs(tot*cp.custoMN))}${st('Matéria seca',nf(tot*cp.ms/100)+' kg')}</div>`:'';
}
function salvaRac(id){
  lerItensRac();const nome=fv('nome'),desde=fv('desde')||hojeKey();if(!nome)return toast('Coloque o nome da ração');
  const its=GT.itens.filter(i=>i.ins&&gNum(i.pMS)>0).map(i=>({ins:i.ins,pMS:gNum(i.pMS)}));
  if(!its.length)return toast('Coloque os insumos');
  if(GT.racModo==='mn'){const sN=GT.itens.filter(i=>i.ins).reduce((a,i)=>a+(gNum(i.pMN)||0),0);if(Math.abs(sN-100)>=0.05)return toast(`A soma na MN está em ${nf(sN,1)}%. Precisa dar 100%`);}
  const soma=its.reduce((a,i)=>a+i.pMS,0);if(Math.abs(soma-100)>=0.05)return toast(`A soma na MS está em ${nf(soma,1)}%. Precisa dar 100%`);
  const r=id?JSON.parse(JSON.stringify(G.it[id])):{uid:novoId('rac'),tipo:'racao',versoes:[]};
  r.nome=nome;const srt=L=>JSON.stringify(L.slice().sort((a,b)=>String(a.ins).localeCompare(String(b.ins)))),v=vig(r.versoes,desde),igual=v&&srt(v.itens)===srt(its);r.ordem=its.map(i=>i.ins);  // só mudou a ordem: não cria fórmula nova
  if(!igual)setHist(r.versoes,desde,{itens:its});
  gPut(r);toast('Ração salva');GT.itens=null;GT.nome=null;GT.desde=null;GT.racModo=null;gVoltar();
}

/* ---------- insumos ---------- */
function tInsumos(){
  const hj=hojeKey(),I=gTodos('insumo').sort(porNome);
  const rows=I.map(i=>{const p=precoIns(i,hj),e=estoqueIns(i);return `<tr data-g="ir" data-t="insForm" data-id="${i.uid}" class="gClic"><td class="c">${esc(i.nome)}${i.inativo?' <span class="pill">inativo</span>':''}<small>${e.saldo==null?'estoque: sem lançamento':'estoque: '+nf(e.saldo)+' kg'}</small>${i.obs?`<small>📝 ${esc(i.obs)}</small>`:''}</td><td>${pc(+i.ms,1)}</td><td>${rs(p)}<small>${rs(p/1000/(i.ms/100),3)}/kg MS</small></td></tr>`;}).join('');
  return `<section class="panel"><div class="curhead gLotesTopo"><h2>Insumos <span class="note">${I.length}</span></h2>
      <span class="gLotesBts"><button type="button" class="mini lima" data-g="ir" data-t="insForm">+ Novo insumo</button><button type="button" class="mini" data-g="ir" data-t="insMS">💧 Matéria seca</button></span></div>
    ${I.length?`<div class="row compart fz3 lotesExp"><button class="verde" data-g="insPdf">📄 PDF</button><button class="verde" data-g="insImg">🖼 Foto</button><button class="verde" data-g="insXls">📊 Excel</button></div>`:''}
    <div class="tablebox"><table class="gTab"><thead><tr><th>Insumo</th><th>MS</th><th>Preço por tonelada</th></tr></thead><tbody>${rows||'<tr><td colspan="3">Nenhum insumo ainda.</td></tr>'}</tbody></table></div>
    <p class="note">Preço por tonelada como comprado (matéria natural). Toque no insumo para mudar o preço.</p></section>`;
}
/* exportar a lista de insumos (PDF, foto ou Excel) */
function insLinhas(){const hj=hojeKey();return gTodos('insumo').sort(porNome).map(i=>{const p=precoIns(i,hj),e=estoqueIns(i);return {nome:i.nome,ms:+i.ms,p,pms:ok(p)&&+i.ms>0?p/1000/(i.ms/100):NaN,est:e.saldo,obs:i.obs||''};});}
function insExp(tipo){const L=insLinhas();if(!L.length)return toast('Nenhum insumo');const d=dB(hojeKey()),nome=`Insumos ${d.replace(/\//g,'-')}`;
  if(tipo==='xls')return gExcel(nome,[['Insumos',['Insumo','MS (%)','Preço por tonelada (R$)','R$/kg de MS','Estoque (kg)','Observação'],L.map(x=>[xc(x.nome),xc(x.ms,'dec'),xc(x.p,'rs'),xc(x.pms,'rs'),xc(x.est,'int'),xc(x.obs)]),[26,9,18,13,13,40]]]);
  const temObs=L.some(x=>x.obs);
  window.__expPdf=tipo==='pdf';
  return enviarImg(`FJK - Insumos - ${d}`,[{cab:`Insumos · ${L.length}`,cols:[['Insumo',300,'l'],['MS',100,'c'],['Preço por tonelada',200,'r'],['R$/kg de MS',160,'r'],['Estoque',160,'r']].concat(temObs?[['Observação',380,'l']]:[]),
    linhas:L.map(x=>[x.nome,pc(x.ms,1),rs(x.p),ok(x.pms)?rs(x.pms,3):'—',x.est==null?'—':nf(x.est)+' kg'].concat(temObs?[x.obs||'—']:[]))}],nome);}
function msHistTodos(){const L=[];gTodos('insumo').forEach(i=>{const h=Array.isArray(i.msHist)?i.msHist:[];
    const hh=h.length?h:(i.msDia&&i.msAnt!=null?[{dia:i.msDia,ts:0,de:+i.msAnt,para:+i.ms}]:[]);hh.forEach(x=>L.push({nome:i.nome,uid:i.uid,...x}));
    const pri=hh.slice().sort((a,b)=>(a.dia||'').localeCompare(b.dia||'')||(a.ts||0)-(b.ts||0))[0];
    L.push({nome:i.nome,uid:i.uid,dia:'2026-01-01',ts:-1,de:null,para:pri?+pri.de:+i.ms,ini:true});});
  return L.sort((a,b)=>(b.dia||'').localeCompare(a.dia||'')||(b.ts||0)-(a.ts||0));}
/* quando pode alterar a MS: com trato do dia em andamento NÃO; terminou todos os tratos do dia → vale de amanhã; ainda não tratou hoje → vale de hoje */
function msStatus(){const hj=hojeKey(),H=typeof HIST!=='undefined'?HIST:[],P=(typeof S!=='undefined'&&S&&S.prev)||{};
  const feitoHoje=H.filter(r=>r.dia===hj);
  /* conta trato por trato só os currais que estão naquele trato (mesma regra do Fornecer) */
  const ks=(typeof tratosAtivos==='function'?tratosAtivos():[1,2]).map(Number),ativo=c=>typeof curralAtivo!=='function'||curralAtivo(c);
  const porT=ks.map(k=>{const m=P[String(k)]||{};const cs=(S.cadastro||[]).filter(c=>ativo(c)&&typeof m[c]==='number'&&m[c]>0);
    const fc=cs.filter(c=>!feitoHoje.some(r=>+r.trato===k&&r.curral===c));return {k,tot:cs.length,falta:fc.length,fc};}).filter(x=>x.tot);
  const pend=feitoHoje.length?porT.reduce((a,x)=>a+x.falta,0):0;
  /* com trato de hoje em andamento (currais pendentes) a alteração é aceita, mas só vale a partir de amanhã */
  const dia=feitoHoje.length?somaDias(hj,1):hj,leit=gTodos('leitura').some(l=>l.dia===dia);return {bloq:false,dia,leit,amanha:dia!==hj,pend,porT};}
/* a última alteração de MS de um produto pode ser editada enquanto nenhum trato foi registrado a partir do dia em que ela vale */
function msUltEditavel(uid){try{const i=G.it[uid];const h=i&&Array.isArray(i.msHist)?i.msHist:[];if(!h.length)return null;
  const u=h.slice().sort((a,b)=>(a.dia||'').localeCompare(b.dia||'')||(a.ts||0)-(b.ts||0)).pop();if(!u||!u.dia||!(u.ts>0))return null;
  const H=typeof HIST!=='undefined'?HIST:[];if(H.some(r=>(r.dia||'')>=u.dia))return null;return u;}catch(e){return null;}}
function msAvisoHTML(){const m=msStatus();
  const pen=m.pend?`⚠ Ainda há currais pendentes no trato de hoje: ${m.porT.filter(x=>x.falta).map(x=>`<b>Trato ${x.k}</b>: ${x.fc.join(', ')}`).join(' · ')}. Os tratos restantes de hoje seguem com a MS atual.<br>`:'';
  return `<div class="gMsAviso${m.leit||m.pend?' atencao':''}">${pen}${m.amanha&&!m.pend?'✓ Tratos de hoje finalizados. ':''}A nova MS vale a partir de <b>${dB(m.dia)}</b>${m.amanha?' (amanhã)':' (hoje)'}: leitura, previsto, rações e carregamentos desse dia em diante. Os dias anteriores ficam como estão.${m.leit?`<br>⚠ A leitura de ${dB(m.dia)} já foi feita com a MS antiga: depois de alterar, refaça a leitura para recalcular o previsto.`:''}</div>`;}
function tInsMS(t){const I=gTodos('insumo').sort(porNome),H0=msHistTodos(),sel=(t&&t.ins)||'',iS=sel&&G.it[sel];
  /* filtros do histórico (tela inicial): data De/Até e insumo */
  const F=GT.msF=GT.msF||{de:'',ate:'',ins:''},filtra=!GT.msAberto&&(F.de||F.ate||F.ins),H=GT.msAberto?H0:H0.filter(x=>(!F.de||x.dia>=F.de)&&(!F.ate||x.dia<=F.ate)&&(!F.ins||x.uid===F.ins));
  const IO=[['','Todos']].concat([...new Map(H0.map(x=>[x.uid,x.nome])).entries()].filter(e=>e[0]).sort((a,b)=>alfa(a[1],b[1])));
  const filtrosMS=`<style>#gBox .mdDatas .gCampo,#gBox .mdDatas .gDataBox,#gBox .mdDatas input{width:100%!important;min-width:0!important;max-width:none!important;flex:1 1 auto!important}</style><div class="gForm"><div class="mdDatas" style="display:flex;gap:10px;width:100%;grid-column:1/-1"><div style="flex:1 1 0;min-width:0"><div class="gCampo"><label for="gMsDe">Data de</label><input type="date" id="gMsDe" value="${F.de||''}"></div></div><div style="flex:1 1 0;min-width:0"><div class="gCampo"><label for="gMsAte">Até</label><input type="date" id="gMsAte" value="${F.ate||''}"></div></div></div></div>
    ${typeof selSetas==='function'?`<div class="gCoLocNav">${selSetas('Insumo',IO,Math.max(0,IO.findIndex(o=>o[0]===(F.ins||''))),'data-g="msFP" data-n','data-msfsel="1"')}</div>`:''}
    ${filtra?'<button class="mini" data-g="msFLimpa">Limpar filtros</button>':''}
    <div class="row compart fz3 gHistExp" style="margin-top:10px"><button class="verde" data-g="msExp" data-f="pdf">📄 PDF</button><button class="verde" data-g="msExp" data-f="img">🖼 Foto</button><button class="verde" data-g="msExp" data-f="xls">📊 Excel</button></div>`;
  let vis=0;const linhas=H.map(x=>{const v=(!sel||x.uid===sel)&&(filtra||vis<7);if(v)vis++;const ed=!x.ini&&!(typeof modoVer!=='undefined'&&modoVer)&&(u=>u&&u.ts===x.ts)(msUltEditavel(x.uid));return `<tr data-msh="${esc(x.uid||'')}"${v?'':' hidden'}><td>${dB(x.dia)}${x.hora?`<small>${esc(x.hora)}</small>`:''}</td><td>${esc(x.nome)}</td><td>${x.ini?'inicial':pc(+x.de,2)}</td><td><b>${pc(+x.para,2)}</b>${ed?`<button class="mini" data-g="msEdita" data-id="${esc(x.uid)}" aria-label="Editar a última alteração de ${esc(x.nome)}">✎ Editar</button>`:''}</td></tr>`;}).join('');
  if(!GT.msAberto)return `${t&&t.t==='ms'?'':voltar()}<section class="panel"><h2>💧 Matéria seca</h2>
    <button class="primary" data-g="msAbre">💧 Alterar matéria seca</button></section>
    <section class="panel"><h2 id="gMsHTit">Últimas alterações</h2>${filtrosMS}
    <div class="tablebox"${H.length?'':' hidden'}><style>#gBox .gMsTab{width:100%;table-layout:auto}#gBox .gMsTab th,#gBox .gMsTab td{text-align:center!important;padding:8px 4px;white-space:normal}#gBox .gMsTab td:first-child{white-space:nowrap}#gBox .gMsTab td small{display:block;margin:2px 0 0!important;font-size:.8em;opacity:.75}#gBox .gMsTab td:nth-child(2){font-size:.85em;line-height:1.2;word-break:normal}#gBox .gMsTab td:nth-child(3),#gBox .gMsTab td:nth-child(4){white-space:nowrap}#gBox .gMsTab td button.mini{display:block;margin:6px auto 0;padding:4px 8px}</style><table class="gTab gMsTab"><thead><tr><th>A partir de</th><th>Produto</th><th>De</th><th>Para</th></tr></thead><tbody>${linhas}</tbody></table></div>
    <p class="note"${H.length?' hidden':''}>${filtra?'Nenhuma alteração nesse filtro.':'Nenhuma alteração de matéria seca ainda.'}</p>${!filtra&&H.length>7?`<p class="note">Mostrando as 7 últimas — use os filtros para ver as outras.</p>`:''}</section>`;
  const E=GT.msEdit&&GT.msEdit.uid===sel?msUltEditavel(sel):null;if(GT.msEdit&&!E)GT.msEdit=null;
  return `${t&&t.t==='ms'?'':voltar()}<section class="panel"><h2>💧 ${E?'Editar a última alteração de matéria seca':'Alterar matéria seca'}</h2>
    <p class="note">${E?`Alteração de ${dB(E.dia)}: de <b>${pc(+E.de,1)}</b> para <b>${pc(+E.para,1)}</b>. Ainda não houve trato com essa MS, por isso ela pode ser corrigida. Digite a % de MS correta (digitando ${pc(+E.de,1)}, a alteração é desfeita).`:'Escolha o produto e digite a nova % de MS.'}</p>
    <label>Produto<select id="gMsIns" onchange="msFiltrar(this.value)">
      <option value=""${sel?'':' selected'} disabled>Escolha o produto</option>${I.map(i=>`<option value="${i.uid}"${i.uid===sel?' selected':''} data-ms="${nf(+i.ms,1)}">${esc(i.nome)}</option>`).join('')}</select></label>
    <div class="gMsLinha"><div><span>MS atual</span><b id="gMsAtual">${iS?pc(+iS.ms,1):'—'}</b></div>
      <label>Nova MS (%)<input type="text" inputmode="none" readonly data-tecg="ms" data-kg="ms" autocomplete="off" id="gMsNova" placeholder="ex.: 35,50"></label></div>
    ${E?'':msAvisoHTML()}
    <button class="primary" data-g="salvaMS">${E?'Salvar a correção':'Alterar matéria seca'}</button><button class="danger" data-g="msCancela">✕ Cancelar</button></section>
    <section class="panel"><h2 id="gMsHTit">${iS?'Últimas alterações · '+esc(iS.nome):'Últimas alterações'}</h2>
    <div class="tablebox"${H.length?'':' hidden'}><style>#gBox .gMsTab{width:100%;table-layout:auto}#gBox .gMsTab th,#gBox .gMsTab td{text-align:center!important;padding:8px 4px;white-space:normal}#gBox .gMsTab td:first-child{white-space:nowrap}#gBox .gMsTab td small{display:block;margin:2px 0 0!important;font-size:.8em;opacity:.75}#gBox .gMsTab td:nth-child(2){font-size:.85em;line-height:1.2;word-break:normal}#gBox .gMsTab td:nth-child(3),#gBox .gMsTab td:nth-child(4){white-space:nowrap}#gBox .gMsTab td button.mini{display:block;margin:6px auto 0;padding:4px 8px}</style><table class="gTab gMsTab"><thead><tr><th>A partir de</th><th>Produto</th><th>De</th><th>Para</th></tr></thead><tbody>${linhas}</tbody></table></div>
    <p class="note" id="gMsVazio"${H.some(x=>!sel||x.uid===sel)?' hidden':''}>Nenhuma alteração de matéria seca${iS?' desse produto':''} ainda.</p></section>`;}
/* escolheu o produto: mostra a MS atual e só as alterações dele */
window.msFiltrar=uid=>{const i=G.it[uid];if(GT&&GT.msEdit&&GT.msEdit.uid!==uid){GT.msEdit=null;GT.ins=uid;return gRender();}if(GT&&(GT.t==='ms'||GT.t==='insMS'))GT.ins=uid;
  const a=document.getElementById('gMsAtual');if(a)a.textContent=i?pc(+i.ms,1):'—';
  const t=document.getElementById('gMsHTit');if(t)t.textContent='Últimas alterações'+(i?' · '+i.nome:'');let n=0;
  document.querySelectorAll('#gBox tr[data-msh]').forEach(r=>{const v=(!uid||r.dataset.msh===uid)&&n<7;r.hidden=!v;if(v)n++;});
  const tb=document.querySelector('#gBox tr[data-msh]');if(tb)tb.closest('.tablebox').hidden=!n;
  const z=document.getElementById('gMsVazio');if(z){z.hidden=!!n;z.textContent='Nenhuma alteração de matéria seca'+(i?' desse produto':'')+' ainda.';}
  const nv=document.getElementById('gMsNova');if(nv){nv.value='';nv.focus();}};
function salvaMS(){
  if(GT.msEdit){const sel0=document.getElementById('gMsIns'),i0=sel0&&G.it[sel0.value],E=i0&&GT.msEdit.uid===i0.uid?msUltEditavel(i0.uid):null;
    if(!E){GT.msEdit=null;toast('Essa alteração não pode mais ser editada: já houve trato com essa MS');return gRender();}
    const v=Math.round(gNum(document.getElementById('gMsNova').value)*100)/100;if(!(v>0&&v<=100))return toast('A MS deve ficar entre 1 e 100%');
    const x=JSON.parse(JSON.stringify(i0)),h=x.msHist,k=h.findIndex(e=>e.ts===E.ts&&e.dia===E.dia);if(k<0)return toast('Alteração não encontrada');
    let msg;if(Math.abs(v-(+E.de))<1e-9){h.splice(k,1);x.ms=+E.de;const u=h.slice().sort((a,b)=>(a.dia||'').localeCompare(b.dia||'')||(a.ts||0)-(b.ts||0)).pop();
        x.msAnt=u?+u.de:null;x.msDia=u?u.dia:null;msg=`${i0.nome}: alteração de ${dB(E.dia)} desfeita · MS volta a ${pc(+E.de,1)}`;}
    else{h[k]=Object.assign({},h[k],{para:v,editado:Date.now()});x.ms=v;msg=`${i0.nome}: alteração de ${dB(E.dia)} corrigida · ${pc(+E.de,1)} → ${pc(v,1)}`;}
    gPut(x);const nAj=ajustarLeiturasMS();toast(msg+(nAj?` · leitura e previsto ajustados em ${nAj} curral(is)`:''));GT.msEdit=null;GT.ins=i0.uid;GT.msAberto=false;return gRender();}
  const st_=msStatus();const sel=document.getElementById('gMsIns'),i=sel&&G.it[sel.value];if(!i)return toast('Escolha o produto');
  const v=Math.round(gNum(document.getElementById('gMsNova').value)*100)/100;if(!(v>0&&v<=100))return toast('A MS deve ficar entre 1 e 100%');
  if(Math.abs(v-(+i.ms))<1e-9)return toast('Essa já é a MS atual de '+i.nome);
  const x=JSON.parse(JSON.stringify(i)),d=new Date(),hist=Array.isArray(x.msHist)?x.msHist:(x.msDia&&x.msAnt!=null?[{dia:x.msDia,ts:0,de:+x.msAnt,para:+x.ms}]:[]);
  hist.push({dia:st_.dia,ts:Date.now(),hora:String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'),de:+i.ms,para:v});
  x.msHist=hist.length>200?[hist[0]].concat(hist.slice(-199)):hist;   /* guarda o começo: o 1º registro diz a MS antes de todas as mudanças */x.msAnt=+i.ms;x.ms=v;x.msDia=st_.dia;gPut(x);
  const nAj=ajustarLeiturasMS();toast(`${i.nome}: MS ${pc(+i.ms,1)} → ${pc(v,1)} a partir de ${dB(st_.dia)}${nAj?` · leitura e previsto ajustados em ${nAj} curral(is)`:''}`);GT.ins=i.uid;GT.msAberto=false;gRender();}
function tInsForm(t){const i=t.id?G.it[t.id]:null,hj=hojeKey(),PMH=i?precoMedioHist(i.uid):[];
  const hist=i?(i.precos||[]).slice().reverse().map((p,k,a)=>`<tr><td>${dB(p.desde)}</td><td>${rs(+p.rs,2)}</td><td class="acoes">${a.length>1?`<button class="mini danger" data-g="insPrecoRm" data-id="${i.uid}" data-d="${p.desde}">✕</button>`:''}</td></tr>`).join(''):'';
  return `${voltar()}<section class="panel"><h2>${i?'Insumo':'Novo insumo'}</h2><div class="gForm">${[
    {k:'nome',l:'Nome',v:i?i.nome:'',ph:'Ex.: Silagem de milho'},{k:'ms',l:'Matéria seca',suf:'%',t:'num',v:i?i.ms:'',meia:1},
    ...(PMH.length?[]:[{k:'preco',l:'Preço por tonelada',suf:'R$/t',t:'rs',v:i?precoIns(i,hj):'',meia:1,ajuda:'Só até lançar a primeira entrada com valor no Estoque (manual ou NF). Depois o preço passa a ser o preço médio automático.'},
    {k:'desde',l:'Preço vale a partir de',t:'dia',v:hj,ajuda:i?'Se mudar o preço, os dias antes dessa data continuam com o preço antigo.':''}]),
    {k:'estMin',l:'Estoque mínimo (opcional)',suf:'kg',t:'num',v:i&&+i.estMin>0?+i.estMin:'',meia:1,ajuda:'Abaixo disso o estoque avisa que está acabando.'},
    {k:'fixo',l:'No carregamento',t:'sel',op:[['0','Registra o que a balança marcar'],['1','Registra sempre o previsto']],v:i&&i.fixo?'1':'0',ajuda:'Use "sempre o previsto" para produto de quantidade pequena (ex.: núcleo), em que a variação da balança atrapalha. A balança só ajuda a ver quanto colocar; ao registrar, passar para o próximo ou finalizar, fica o previsto.'},
    {k:'obs',l:'Observação',v:i&&i.obs?i.obs:'',ph:'Ex.: fornecedor, frete, umidade...'}].map(campo).join('')}</div>
    <button class="primary" data-g="salvaIns" data-id="${t.id||''}">Salvar</button></section>
    ${i?pmHTML(i,PMH):''}
    ${i&&!PMH.length?`<section class="panel"><h2>Histórico de preço (manual)</h2><div class="tablebox"><table><thead><tr><th>Desde</th><th>R$/t</th><th></th></tr></thead><tbody>${hist}</tbody></table></div>
    </section>`:''}${i?`<section class="panel"><h2>Situação</h2><p class="note">${i.inativo?'<b>Inativo</b>: não aparece no estoque nem nas entradas. Os registros antigos continuam.':'<b>Ativo</b>: aparece no estoque e nas entradas.'}</p>
      <button class="${i.inativo?'lima':'danger'}" data-g="insAtiva" data-id="${i.uid}">${i.inativo?'✓ Reativar insumo':'⏸ Inativar insumo (não vai usar mais)'}</button>
      <button class="dangerfill" data-g="apagaIns" data-id="${i.uid}">Apagar insumo</button></section>`:''}`;}
function pmHTML(i,H){const hj=hojeKey(),p=precoIns(i,hj);
  if(!H.length)return `<section class="panel"><h2>Preço médio (automático)</h2><p class="note">Ainda não tem entrada com valor no Estoque. Quando lançar a primeira entrada com valor (Estoque › Entrada ou NF), o preço deste produto passa a ser calculado sozinho e vai direto para o custo das rações.</p></section>`;
  return `<section class="panel"><h2>Preço médio (automático)</h2>
    <div class="stat gStat3">${st('Preço médio hoje',rs(p,2)+'/t')}${st('Por kg',rs(p/1000,4))}${st('Última entrada',`${rs(H[H.length-1].pNota,2)}/t`)}</div>
    <p class="note">Calculado pelas entradas do Estoque. Vale qualquer entrada com valor (manual ou pela NF). <b>Estoque zerado</b> e entra produto: o preço passa a ser o dessa entrada. <b>Ainda tem estoque</b>: média ponderada (o que tem no estoque pelo preço médio + a entrada nova). Entrada sem valor só soma no estoque e não muda o preço. Vai sozinho para o custo das rações; não precisa mexer aqui.</p>
    <div class="tablebox"><table class="gTab"><thead><tr><th>Dia</th><th>Entrada</th><th>Estoque antes</th><th>Preço médio</th></tr></thead><tbody>
    ${H.slice().reverse().map(x=>`<tr><td class="hora">${dB(x.desde).slice(0,5)}</td><td class="c">${nf(x.kg)} kg · ${rs(x.nota)}<small>${rs(x.pNota,2)}/t${x.obs?' · '+esc(x.obs):''}${x.varias?' · mais de uma entrada no dia':''}</small></td><td>${x.q>0?nf(x.q)+' kg'+(ok(x.ant)?`<small>${rs(x.ant,2)}/t</small>`:''):'zerado'}</td><td><b>${rs(x.rs,2)}</b>/t</td></tr>`).join('')}</tbody></table></div></section>`;}
function salvaIns(id){const nome=fv('nome'),ms=Math.round(fn('ms')*10)/10,preco=fn('preco'),desde=fv('desde')||hojeKey();
  if(!nome)return toast('Coloque o nome');if(!(ms>0&&ms<=100))return toast('Matéria seca entre 1 e 100%');
  /* produto já cadastrado: a MS muda pela tela Matéria seca (fica no histórico a partir do dia certo; aqui mudaria os dias passados) */
  if(id&&G.it[id]&&Math.abs(ms-(+G.it[id].ms))>1e-9)return toast('Para mudar a matéria seca use Produtos › Matéria seca (fica registrado a partir do dia)');const temPM=!!(id&&precoMedioHist(id).length);if(!temPM&&!(preco>=0))return toast('Coloque o preço por tonelada');
  const i=id?JSON.parse(JSON.stringify(G.it[id])):{uid:novoId('ins'),tipo:'insumo',precos:[]};
  i.nome=nome;i.ms=ms;i.obs=(fv('obs')||'').trim();{const em=fn('estMin');if(em>0)i.estMin=em;else delete i.estMin;}if(fv('fixo')==='1')i.fixo=true;else delete i.fixo;if(!temPM){const v=vig(i.precos,desde);if(!v||+v.rs!==preco)setHist(i.precos,desde,{rs:preco});}
  gPut(i);toast('Insumo salvo');gVoltar();}

/* ---------- configurações ---------- */
/* Config. da Gestão separado em botões: Custo · Notas · Raça · Tratos · Balança */
const gCfgGrpAb=new Set(),CFG_ICO={confbal:'📊',rels:'📤',custo:'💲',venda:'🏷',notas:'📝',raca:'🐂',tratos:'🌾',balanca:'⚖️',senha:'🔑',usuarios:'👤',logs:'📜',backup:'💾'};
/* ordem e cor dos quadrados: pelo tipo do menu */
const CFG_TILES=['notas','tratos','balanca','custo','venda','raca','rels','confbal','usuarios','logs','senha','backup'];
const CFG_TIPO={notas:['Tratos','#4f9a52'],tratos:['Tratos','#3d8442'],balanca:['Tratos','#2e7d32'],custo:['Gestão','#b8860b'],venda:['Gestão','#946a0c'],raca:['Gestão','#8a6a4a'],rels:['Relatórios','#3f80c4'],confbal:['Relatórios','#2c6aa8'],senha:['Sistema','#5f6b73'],usuarios:['Sistema','#3d5a73'],logs:['Sistema','#34495e'],backup:['Sistema','#455a64']};
const CFG_ABAS=[['custo','Custo'],['venda','Venda'],['notas','Leitura de cocho'],['raca','Animais'],['tratos','Tratos'],['balanca','Balança'],['senha','Senha'],['usuarios','Usuários'],['logs','Log de usuários'],['rels','Relatórios'],['backup','Backup'],['confbal','Conf. balança']];
function tCfg(){const c=gCfg(),hj=hojeKey(),tx=vig(c.taxa,hj),txP=vig(c.taxaP||[],hj),ab=GT.cab||'custo';
  if(!GT.racasEd)GT.racasEd=c.racas.slice().sort(alfa);if(!GT.sexosEd)GT.sexosEd=c.sexos.map(x=>Object.assign({},x));if(!GT.catsEd)GT.catsEd=c.cats.slice();
  if(!GT.notasEd)GT.notasEd=c.notas.slice().sort((a,b)=>a.n-b.n).map(x=>Object.assign({},x));
  const salvar='<button class="primary" data-g="salvaCfg">Salvar</button>';
  let tudo='';for(const [ab,titAba] of CFG_ABAS){if(ab!==GT.cfgSel)continue;let h='';
  if(ab==='custo')h=`<section class="panel gCfgP"><h2>Custo operacional</h2>
    <h3 class="gSubT">🏠 Confinamento</h3><div class="gForm">${[
    {k:'taxa',l:'Taxa operacional',suf:'por cabeça por dia',t:'rs',v:tx?tx.rs:'',meia:1},{k:'tdesde',l:'Vale a partir de',t:'dia',v:tx?hj:'2000-01-01',meia:1}].map(campo).join('')}</div>
    ${(c.taxa||[]).length?`<p class="note">${c.taxa.map(x=>`Desde ${dB(x.desde)}: ${rs(+x.rs)}`).join(' · ')}</p>`:''}
    <h3 class="gSubT">🌿 Pasto</h3><div class="gForm">${[
    {k:'taxaP',l:'Taxa operacional',suf:'por cabeça por dia',t:'rs',v:txP?txP.rs:'',ph:tx?nf(+tx.rs,2):'',meia:1},{k:'tdesdeP',l:'Vale a partir de',t:'dia',v:hj,meia:1}].map(campo).join('')}</div>
    <p class="note">${(c.taxaP||[]).length?c.taxaP.map(x=>`Desde ${dB(x.desde)}: ${rs(+x.rs)}`).join(' · '):'Sem taxa própria: o pasto usa a mesma do confinamento. Preencha se for diferente.'}</p>
    <h3 class="gSubT">🧾 Impostos na venda</h3><div class="gForm">${campo({k:'funrural',l:'Fundo rural (Funrural)',suf:'%',t:'num',v:c.funrural,meia:1})}</div>
    <p class="note">Já vem marcado e calculado sobre o valor total na venda de animais. Dá para mudar o % ou desmarcar em cada venda.</p>${salvar}</section>`;
  if(ab==='venda')h=tEstVenda();
  if(ab==='notas')h=`<section class="panel gCfgP"><h2>Notas da leitura de cocho</h2>
    <div class="gNotaCfg gNotaCab"><span>Nota</span><span>Descrição</span><span>Ajuste %</span><span></span></div>
    ${GT.notasEd.map((x,k)=>`<div class="gNotaCfg"><input class="cell num" inputmode="text" data-nn="${k}" value="${esc(vIn(x.n))}"><input type="text" data-nt="${k}" value="${esc(x.t)}"><input class="cell num" inputmode="text" data-np="${k}" value="${esc(vIn(x.p))}"><button class="mini danger" data-g="notaRm" data-i="${k}">✕</button></div>`).join('')}
    <div class="row"><button data-g="notaAdd">+ Adicionar nota</button><button data-g="notaPadrao">Voltar ao padrão (−4 a +4)</button></div>
    <p class="note">Nota positiva aumenta o trato, negativa diminui. O ajuste é em cima do realizado do dia anterior. Use o sinal de menos (−) para diminuir.</p>
    <div class="gForm">${campo({k:'pvIniC',l:'Lote novo · Confinamento',suf:'% do PV em MS',t:'num',v:c.pvIniC,meia:1,ajuda:'Previsto do dia da entrada (sem leitura) e sugestão da leitura quando o curral ainda não tem trato.'})}${campo({k:'pvIniP',l:'Lote novo · Pasto',suf:'% do PV em MS',t:'num',v:c.pvIniP,meia:1})}</div>${salvar}</section>`;
  if(ab==='raca')h=`<section class="panel gCfgP"><h2>Sexos</h2>
    <div class="gEdLista">${GT.sexosEd.map((r,k)=>`<div><span>${esc(r.n)}</span><button class="mini" data-g="sexoEd" data-i="${k}">✎ Editar</button><button class="mini danger" data-g="sexoRm" data-i="${k}">✕ Excluir</button></div>`).join('')}</div>
    <div class="gRacaAdd"><input type="text" id="gNovoSexo" placeholder="Novo sexo" autocomplete="off"><button class="lima" data-g="sexoAdd">+ Incluir</button></div>
    <p class="note">Aparecem no lote (novo lote e entrada de animais), nos relatórios e nas listas. Depois de mexer, toque em Salvar.</p></section>
  <section class="panel gCfgP"><h2>Raças</h2>
    <div class="gEdLista">${GT.racasEd.map((r,k)=>`<div><span>${esc(r)}</span><button class="mini" data-g="racaEd" data-i="${k}">✎ Editar</button><button class="mini danger" data-g="racaRm" data-i="${k}">✕ Excluir</button></div>`).join('')}</div>
    <div class="gRacaAdd"><input type="text" id="gNovaRaca" placeholder="Nova raça" autocomplete="off"><button class="lima" data-g="racaAdd">+ Incluir</button></div>
    <p class="note">Aparecem na ficha do lote. Depois de mexer, toque em Salvar.</p></section>
  <section class="panel gCfgP"><h2>Categorias</h2>
    <div class="gEdLista">${GT.catsEd.map((r,k)=>`<div><span>${esc(r)}</span><button class="mini" data-g="catEd" data-i="${k}">✎ Editar</button><button class="mini danger" data-g="catRm" data-i="${k}">✕ Excluir</button></div>`).join('')}</div>
    <div class="gRacaAdd"><input type="text" id="gNovaCat" placeholder="Nova categoria" autocomplete="off"><button class="lima" data-g="catAdd">+ Incluir</button></div>
    <p class="note">Aparecem na ficha do lote (junto com sexo e raça). Depois de mexer, toque em Salvar.</p>${salvar}</section>`;
  if(ab==='tratos'){const P=window.prevApi,lt=GT.ntLoc||'T',cads=(S.cadastro||[]).filter(n=>(typeof curralAtivo!=='function'||curralAtivo(n))&&(lt==='T'||linhaDe(n)===lt)).sort(alfa);
    const TC=tratosCad();
    h=`<section class="panel gCfgP"><h2>Tratos</h2>
    <p class="note">Só os tratos ativos aparecem nas telas que perguntam o trato (Carregar, Fornecer, Previsto). O nome é opcional (ex.: Manhã, 7h).</p>
    <div class="gEdLista gTrLista">${TC.map(t=>`<div class="${t.ativo?'':'gInativa'}"><span><b>Trato ${t.k}</b>${t.nome?' · '+esc(t.nome):''} <span class="pill${t.ativo?' done':''}">${t.ativo?'ativo':'inativo'}</span></span><button class="mini" data-g="trEd" data-k="${t.k}">✎ Editar</button><button class="mini${t.ativo?' danger':''}" data-g="trAt" data-k="${t.k}">${t.ativo?'Desativar':'Ativar'}</button></div>`).join('')}</div>
    ${(()=>{const ina=TC.find(t=>!t.ativo);return ina?`<button class="lima" data-g="trAdd">+ Novo trato (Trato ${ina.k})</button>`:TC.length<tratosApi.MAXT?`<button class="lima" data-g="trAdd">+ Novo trato (Trato ${TC.length+1})</button>`:'';})()}</section>
  <section class="panel gCfgP"><h2>Divisão do trato (%)</h2>
    <p class="note">Quando o curral tem 2 ou mais tratos, o total do dia é dividido assim. 1 trato = 100% no Trato 1.</p>
    ${tratosAtivos().map((_,i)=>i+1).filter(n=>n>1).map(n=>{const v=P?P.divisao(n):[];return `<div class="gDiv"><b>${n} tratos</b><div class="gDivIn">${v.map((x,k)=>`<label><small>T${tratosAtivos()[k]}</small><input class="cell" inputmode="decimal" data-div="${n}" value="${String(x).replace('.',',')}"></label>`).join('')}</div><small class="gDivSoma" data-divsoma="${n}">${nf(v.reduce((a,b)=>a+b,0),1)}%</small></div>`;}).join('')}
    <button class="primary" data-g="salvaDiv">Salvar divisão</button></section>
  <section class="panel gCfgP"><h2>Compensar nos próximos tratos</h2>
    <p class="note">O que for a mais ou a menos num trato é dividido entre os tratos que faltam do curral, na proporção de cada um, para fechar o total do dia. Ex.: total 3.000 (1.000 + 1.000 + 1.000); tratou 700 no 1º → o 2º e o 3º viram 1.150 cada. Se no 2º for 1.000, o 3º vira 1.300.</p>
    <select id="cfgComp"><option value="1"${c.compensa===false?'':' selected'}>Ligado (recomendado)</option><option value="0"${c.compensa===false?' selected':''}>Desligado</option></select></section>
  <section class="panel gCfgP"><h2>Arredondamento</h2><div class="gForm">${campo({k:'arred',l:'Arredondar o previsto de',suf:'kg',t:'num',v:c.arred,meia:1})}</div>${salvar}</section>`;}
  if(ab==='balanca')h='<div id="cfgBalHost"></div>';
  if(ab==='confbal')h=tRels(GT);
  if(ab==='senha'){const tu=c.senhaTurno===true;
    h=`<section class="panel gCfgP"><h2>Senha para entrar</h2>
    <div class="linhas gFiltro"><button data-g="senhaTurno" data-v="0" class="${tu?'':'sel'}">Pedir sempre</button><button data-g="senhaTurno" data-v="1" class="${tu?'sel':''}">1 vez de manhã e 1 vez à tarde</button></div>
    <p class="note"><b>1 vez de manhã e 1 vez à tarde:</b> em cada celular, a senha é pedida na primeira entrada da manhã (até 11:59) e na primeira entrada depois do meio-dia. Nas outras vezes do mesmo turno, entra direto. Vale para cada botão da tela inicial (Operacional, Visualizar, Relatórios do dia e Gestão), cada um com a sua senha. Um celular que ainda não colocou a senha naquele turno não entra.<br>Editar e apagar registros e carregamentos continuam pedindo a senha de alterar e excluir toda vez.</p></section>
    ${modoVer?'':`<section class="panel gCfgP gMinzSim"><h2>🔑 Alterar senhas</h2>
    <p class="note">Só números, de 4 a 8. Quem está aqui nas configurações pode cadastrar, alterar ou tirar. <b>Sem senha</b> = entra ou altera direto, sem pedir.</p>
    ${SEN_TIPOS.map(([k,t,aj])=>{const v=senhaDe(k),ed=GT.snEd===k,ver=GT.snVer===k;
      return `<div class="gSenLin"><div><b>${t}</b><small>${aj}</small><span class="pill${v?' done':''}">${v?(ver?esc(v):'●'.repeat(v.length))+' · cadastrada':'sem senha'}</span></div>
      ${ed?`<div class="gSenIn"><input type="password" id="gSenNova" inputmode="numeric" maxlength="8" autocomplete="new-password" placeholder="Nova senha"><input type="password" id="gSenConf" inputmode="numeric" maxlength="8" autocomplete="new-password" placeholder="Repita"></div>
        <div class="gSenBts"><button class="primary" data-g="senSalva" data-k="${k}">Salvar senha</button><button class="danger" data-g="senCanc">✕ Cancelar</button></div>`
      :`<div class="gSenBts"><button class="lima" data-g="senEd" data-k="${k}">✎ ${v?'Alterar':'Cadastrar'}</button>${v?`<button data-g="senVer" data-k="${k}">${ver?'🙈 Esconder':'👁 Mostrar'}</button><button class="danger" data-g="senTira" data-k="${k}">✕ Tirar senha</button>`:''}</div>`}</div>`;}).join('')}</section>`}`;}
  if(ab==='rels'){const sel=relDiaSel();
    h=`<section class="panel gCfgP"><h2>Relatórios do dia</h2>
    <div class="gRelFmt"><b>Enviar em:</b>${[['pdf','📄 PDF'],['img','🖼 Foto'],['xls','📊 Excel']].map(([v,t])=>`<button type="button" class="${relDiaFmt()===v?'sel':''}" data-g="relDiaFmt" data-v="${v}">${t}</button>`).join('')}</div>
    <p class="note">Marque os relatórios que vão no botão <b>📤 Relatórios do dia</b> da tela inicial. Ao tocar no botão (com o dia finalizado), o app gera os relatórios marcados no formato escolhido acima e abre o compartilhar do celular para escolher o WhatsApp e a conversa ou o grupo. Salva sozinho ao marcar.</p>
    <div class="gRelLista">${REL_DIA.map(([k,t,d])=>`<label class="gRelIt"><input type="checkbox" data-reld="${k}"${sel.includes(k)?' checked':''}><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</div></section>`;}
  if(ab==='usuarios')h=window.usuCfgHTML?usuCfgHTML():'<p class="note">Carregando…</p>';
  if(ab==='logs')h=window.usuLogHTML?usuLogHTML():'<p class="note">Carregando…</p>';
  if(ab==='backup'){const I=window.bkApi?bkApi.info():{};
    h=`<section class="panel gCfgP"><h2>Backup</h2>
    <p class="note"><b>Automático:</b> todo dia às 2h da manhã, no Google Drive (pasta FJK - GESTAO DE TRATOS). Ficam os 20 mais novos.<br>
    <b>Manual:</b> no botão abaixo. Ficam os 20 mais novos.<br>Cada backup guarda o banco de dados em <b>BACKUP BANCO DE DADOS</b> (a cópia do sistema, para restaurar, e a planilha geral com tudo separado em abas) e os códigos do sistema em <b>CODIGOS DO SISTEMA</b>.<br>
    A cada 10 dias os 2 arquivos do automático vão por e-mail para alexandre@grupofjk.com.br.</p>
    <p class="note">${I.ult?'Último backup manual feito por este celular: '+esc(I.ult)+'.':''}${I.pend?' Tem backup esperando sinal de internet.':''}</p>
    <button class="lima" data-g="bkAgora">✋ Fazer backup manual agora</button>
    <button data-g="bkRest">↩ Restaurar cópia</button></section>
    <section class="panel gCfgP"><h2>Cópias guardadas</h2><div id="gBkLista"><p class="note">Buscando…</p></div></section>`;
    setTimeout(gBkLista,0);}
  if(ab===GT.cfgSel)tudo+=h;}
  /* quadrados por tipo (Tratos · Gestão · Relatórios · Sistema); tocou num, abre só ele */
  const sel=CFG_ABAS.find(o=>o[0]===GT.cfgSel);
  if(!sel)return `<div class="gCfgTiles">${CFG_TILES.map(k=>{const [,t]=CFG_ABAS.find(o=>o[0]===k),[g,cor]=CFG_TIPO[k];
    return `<button type="button" data-g="cfgSel" data-k="${k}" style="--c:${cor}"><small>${g}</small><span class="gIc">${CFG_ICO[k]||''}</span><span>${k==='senha'?'Senhas':t}${k==='usuarios'&&window.usuPendentes&&usuPendentes()?` <em style="font-style:normal;background:#c62828;color:#fff;border-radius:99px;padding:0 8px">${usuPendentes()}</em>`:''}</span></button>`;}).join('')}</div>`;
  return tudo;}   // o caminho (Gestão › Configurações › …) fica só na barrinha verde de cima
/* ---------- batidas retroativas: uma batida por dia × trato × ração com o realizado dos tratos ---------- */
let RETRO=null;
async function retroCalc(){const box=document.getElementById('gRetro');if(box)box.innerHTML='<p class="note">Buscando os tratos na nuvem…</p>';
  let regs=[];try{const r=await fetch(apiUrl()+'?acao=listar&desde=2026-07-31',{cache:'no-store'});const j=await r.json();if(j&&j.ok)regs=(j.registros||[]).map(x=>({uid:String(x.uid),dia:String(x.dia),trato:+x.trato||1,hora:x.hora,curral:String(x.curral),forn:+x.forn||0,ts:+x.ts||0}));}catch(e){}
  const vistos=new Set(regs.map(x=>x.uid));(typeof HIST!=='undefined'?HIST:[]).forEach(x=>{if(!vistos.has(String(x.uid)))regs.push({uid:String(x.uid),dia:x.dia,trato:+x.trato,hora:x.hora,curral:x.curral,forn:+x.forn||0,ts:+x.ts||0});});
  regs=regs.filter(x=>x.forn>0&&x.dia&&x.dia<=hojeKey());if(!regs.length){if(box)box.innerHTML='<p class="aviso warn">Não achei tratos (sem internet?).</p>';return;}
  const grupos=new Map(),semRac=new Set();
  regs.forEach(x=>{const c=nAt(x.curral),rac=racaoDoCurral(c,x.dia);if(!rac){semRac.add(x.dia+' '+c);return;}const loc=linhaDe(c)||'',k=x.dia+'|'+rac+'|'+loc;  // uma batida por dia para cada ração (e local)
    const g=grupos.get(k)||{dia:x.dia,trs:new Set(),rac,loc,kg:0,ts:Infinity,hora:'',n:0};g.trs.add(+x.trato);g.kg+=x.forn;g.n++;if(x.ts&&x.ts<g.ts){g.ts=x.ts;g.hora=x.hora||'';}grupos.set(k,g);});
  const C=gTodos('carga').filter(c=>!c.retro);  // todas as batidas lançadas serão substituídas
  const novas=[...grupos.values()].sort((a,b)=>a.dia.localeCompare(b.dia)||(a.loc||'').localeCompare(b.loc||''));
  const ins={};let tot=0,semF=0;
  const lista=novas.map(g=>{const r=G.it[g.rac],cp=r&&compRacao(r,g.dia);if(!cp||!cp.itens.length){semF++;return null;}
    const itens=cp.itens.filter(i=>i.ins&&i.pMN>0).map(i=>{const kg=Math.round(g.kg*i.pMN/100);ins[i.nome]=(ins[i.nome]||0)+kg;return {ins:i.ins.uid,nome:i.nome,pMN:i.pMN,prev:kg,ini:null,fim:null,real:kg,hora:''};});
    tot+=g.kg;return {g,r,itens};}).filter(Boolean);
  RETRO=lista;const dias=[...new Set(regs.map(x=>x.dia))].sort();
  box.innerHTML=`<p class="note">Tratos na nuvem: de <b>${dB(dias[0])}</b> a <b>${dB(dias[dias.length-1])}</b> (${nf(dias.length)} dias).</p>
    <div class="stat gStat3">${st('Carregamentos a criar',nf(lista.length))}${st('Total (kg)',nf(tot))}${st('Carregamentos atuais (serão apagados)',nf(C.length))}</div>
    ${Object.keys(ins).length?`<div class="tablebox"><table class="gTab"><thead><tr><th>Produto</th><th>kg</th></tr></thead><tbody>${Object.entries(ins).sort((a,b)=>b[1]-a[1]).map(([n,k])=>`<tr><td class="c">${esc(n)}</td><td>${nf(k)}</td></tr>`).join('')}</tbody></table></div>`:''}
    ${semRac.size?`<p class="aviso warn">${nf(semRac.size)} trato(s) de curral sem lote/ração cadastrado no dia ficaram de fora.</p>`:''}${semF?`<p class="aviso warn">${semF} sem fórmula da ração no dia.</p>`:''}
    ${lista.length?`<button class="lima" data-g="retroGera">✓ Apagar os ${nf(C.length)} carregamentos atuais e lançar ${nf(lista.length)} carregamentos (1 por dia por ração)</button>`:'<p class="note">Nada para lançar.</p>'}`;}
async function retroGera(){if(!RETRO||!RETRO.length)return;
  const C=gTodos('carga').filter(c=>!c.retro),R0=gTodos('carga').filter(c=>c.retro);
  if(!await confirmaVermelho(`Apagar ${C.length} carregamentos e lançar ${RETRO.length}?`,'Os carregamentos lançados hoje e antes são trocados por um carregamento por dia por ração com o realizado dos tratos. Os apagados ficam guardados para o Desfazer.','Sim, continuar','Não'))return;
  const ant=(G.it['retro-apagadas']&&!G.it['retro-apagadas'].del&&G.it['retro-apagadas'].itens)||[];
  gPut({uid:'retro-apagadas',tipo:'retroBk',ts:Date.now(),itens:ant.concat(C.map(c=>JSON.parse(JSON.stringify(c))))});
  C.forEach(c=>gDel(c.uid));R0.forEach(c=>gDel(c.uid));
  RETRO.forEach(({g,r,itens},k)=>{const ts0=(isFinite(g.ts)?g.ts:Date.parse(g.dia+'T06:00:00'))-30*60000;
    const trs=[...g.trs].sort((a,b)=>a-b);
    gPut({uid:'carga-retro-'+g.dia+'-'+g.rac+'-'+(g.loc||'x'),tipo:'carga',dia:g.dia,local:g.loc,avulso:false,trato:trs[0],tratos:trs,racao:g.rac,racNome:r.nome,total:itens.reduce((a,i)=>a+i.prev,0),ts0,
      hora:new Date(ts0).toTimeString().slice(0,5),itens,origem:'retroativa',retro:true});});
  toast(`${RETRO.length} carregamentos retroativos lançados`);RETRO=null;gRender();}
async function retroApaga(){const L=gTodos('carga').filter(c=>c.retro);if(!L.length)return;const bk=G.it['retro-apagadas'],V=bk&&!bk.del&&bk.itens||[];
  if(!await confirmaVermelho(`Desfazer?`,`Apaga os ${L.length} carregamentos retroativos e devolve os ${V.length} carregamentos que estavam antes.`,'Sim, desfazer','Não'))return;
  L.forEach(c=>gDel(c.uid));V.forEach(c=>{const x=Object.assign({},c);delete x.del;gPut(x);});if(bk)gDel(bk.uid);toast('Pronto: carregamentos de antes devolvidos');gRender();}
function lerNotasEd(){(GT.notasEd||[]).forEach((x,k)=>{const n=document.querySelector(`#gBox [data-nn="${k}"]`),t=document.querySelector(`#gBox [data-nt="${k}"]`),p=document.querySelector(`#gBox [data-np="${k}"]`);
  if(n)x.n=gNum(n.value);if(t)x.t=t.value.trim();if(p)x.p=gNum(p.value);});}
function salvaDiv(){const c=JSON.parse(JSON.stringify(gCfg()));c.div=c.div||{};let ruim=[];
  [...new Set([...document.querySelectorAll('#gBox [data-div]')].map(i=>+i.dataset.div))].forEach(n=>{const v=[...document.querySelectorAll(`#gBox [data-div="${n}"]`)].map(i=>gNum(i.value));  // só as linhas que aparecem (tratos ativos)
    if(v.length!==n||v.some(x=>!ok(x)||x<0)||Math.abs(v.reduce((a,b)=>a+b,0)-100)>0.5){ruim.push(n);return;}c.div[n]=v;});
  if(ruim.length)return toast(`A soma precisa dar 100% (confira: ${ruim.map(n=>n+' tratos').join(', ')})`);
  gPut(c);toast('Divisão dos tratos salva');gRender();}
function salvaCfg(){const c=JSON.parse(JSON.stringify(gCfg()));const t=fn('taxa'),d=fv('tdesde')||hojeKey();
  if(ok(t)){const v=vig(c.taxa,d);if(!v||+v.rs!==t)setHist(c.taxa,d,{rs:t});}
  {const tP=document.getElementById('gf_taxaP')?fn('taxaP'):NaN,dP=fv('tdesdeP')||hojeKey();if(!Array.isArray(c.taxaP))c.taxaP=[];if(ok(tP)){const v=vig(c.taxaP,dP);if(!v||+v.rs!==tP)setHist(c.taxaP,dP,{rs:tP});}}
  lerNotasEd();const ns=GT.notasEd.filter(x=>ok(x.n)&&ok(x.p));
  if(new Set(ns.map(x=>x.n)).size!==ns.length)return toast('Tem nota repetida');if(!ns.length)return toast('Coloque pelo menos uma nota');
  c.racas=(GT.racasEd||c.racas).slice();GT.racasEd=null;if(GT.sexosEd&&GT.sexosEd.length)c.sexos=GT.sexosEd.map(x=>({c:x.c,n:x.n}));GT.sexosEd=null;c.cats=(GT.catsEd||c.cats).slice();GT.catsEd=null;c.notas=ns.map(x=>({n:x.n,t:x.t||(x.p>0?'Aumentar':x.p<0?'Diminuir':'Manter'),p:x.p})).sort((a,b)=>a.n-b.n);c.notasV=NOTAS_VER;
  const a=fn('arred'),rc=fn('rc'),pvC=fn('pvIniC'),pvP=fn('pvIniP');if(ok(a)&&a>=0)c.arred=a;if(rc>0)c.rc=rc;if(document.getElementById('gf_funrural')){const fr=fn('funrural');if(ok(fr)&&fr>=0)c.funrural=fr;}if(pvC>0)c.pvIniC=pvC;if(pvP>0)c.pvIniP=pvP;
  const rR=GT.renR||{},rC=GT.renC||{};GT.renR=null;GT.renC=null;
  gTodos('lote').forEach(l=>{let mud=false;const x=JSON.parse(JSON.stringify(l));if(rR[x.raca]){x.raca=rR[x.raca];mud=true;}const cn=catNorm(x.cat);if(rC[cn]){x.cat=rC[cn];mud=true;}if(mud)gPut(x);});
  gPut(c);GT.notasEd=null;toast('Configurações salvas');gRender();}

/* =====================================================================================
   EVENTOS
   ===================================================================================== */
const SO_VER=new Set(['estAtPdf','estAtImg','estAtXls','imgVenda','imgEnt','coGraf','msFP','msFLimpa','psP','imgPes','pdfPes','xlsPes','arqSel','arqTodos','arqNenhum','evolExp','arqLimpa','cfgSel','relExp','relSel','relVer','relAbre','relTelaExp','relGrafT','relModoT','grafTodos','relGrafExp','resLocP','relModo','relAtalho','estFilP','estFilLimpa','estMs','estIrRel','estVerMov','fornec','pgN','pgP','cfgGrp','perP','cfgAbaP','estInsExp','cbExp','cbRes','cbN','cbSal','cbPer','grafLocP','grafN','cmpModo','lotLocP','hNav','entPer','saiPer','loteTog','lotTodos','curGrp','coLocP','fzLocP','fzFotoVer','fzHN','fzHPdf','fzHImg','resPdf','resImg','resXls','insPdf','insImg','insXls','estPdf','estImg','estXls','estPerE','estOrd','nfVer','fzPdf','fzImgG','fzCur','fzLoc','fzImg','fzXls','fzXlsHist','cfgAba','coLoc','coAbre','coFecha','estPer','evLoc','evolN','imgDia','imgPer','imgComp','imgLote','pdfLote','imgVendas','pdfVendas','xlsVendas','pdfComp','xlsGraf','pdfGraf','racaAdd','racaRm','grafLoc','grafCur','celGraf','imgGraf','filtroLoc','dataPasso','dataHoje','voltar','ir','lote','raiz','compRel','compDia','xlsDia','xlsPer','xlsComp','xlsLote','perAtalho','nota','racAdd','racRm','notaAdd','notaRm','notaPadrao']);
/* ---------- apagar: sempre com senha (1010) e só o que ainda não foi usado ---------- */
const H_=()=>typeof HIST!=='undefined'?HIST:[];
function racUsoTxt(id){const r=G.it[id];if(!r)return '';const L=gTodos('lote').filter(l=>(l.rac||[]).some(h=>h.r===id)),B=gTodos('carga').filter(c=>c.racao===id||(r.nome&&c.racNome===r.nome));
  return L.length||B.length?[L.length?'lotes: '+L.map(l=>l.nome).slice(0,4).join(', '):'',B.length?B.length+' carregamento(s)':''].filter(Boolean).join(' · '):'';}
function insUsoTxt(id){const i=G.it[id];if(!i)return '';const R_=gTodos('racao').filter(r=>(r.versoes||[]).some(v=>(v.itens||[]).some(x=>x.ins===id))),M=gTodos('estmov').filter(m=>m.ins===id),
  B=gTodos('carga').filter(c=>(c.itens||[]).some(x=>Array.isArray(x)?x[0]===i.nome:(x.ins===id||x.nome===i.nome)));
  return [R_.length?'rações: '+R_.map(r=>r.nome).slice(0,4).join(', '):'',B.length?B.length+' carregamento(s)':'',M.length?M.length+' lançamento(s) de estoque':''].filter(Boolean).join(' · ');}
function curUsoTxt(n){const L=gTodos('lote').filter(l=>(l.curr||[]).some(h=>nAt(h.c)===n)),T=H_().filter(r=>nAt(r.curral)===n),Le=gTodos('leitura').filter(x=>nAt(x.curral)===n);
  return [L.length?'lotes: '+L.map(l=>l.nome).slice(0,4).join(', '):'',T.length?T.length+' trato(s)':'',Le.length?Le.length+' leitura(s)':''].filter(Boolean).join(' · ');}
window.curUsoTxt=curUsoTxt;
const APAGAR=new Set(['faltaExcl','apaga','apagaLote','apagaRac','apagaIns','apagaCpr','apagaCur','estRm','apagaCarga','fzApagar','catRm','racaRm','insPrecoRm']);
$('gBox').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b||!APAGAR.has(b.dataset.g)||b._senhaOk)return;
  e.stopImmediatePropagation();e.preventDefault();if(typeof bloqueado==='function'&&bloqueado())return;const a=b.dataset.g,id=b.dataset.id;
  if(a==='apagaRac'){const u=racUsoTxt(id);if(u)return toast(`Esta ração já foi usada (${u}): não pode apagar. Use “Inativar ração”.`);}
  if(a==='apagaIns'){const u=insUsoTxt(id);if(u)return toast(`Este insumo já foi usado (${u}): não pode apagar. Use “Inativar insumo”.`);}
  if(a==='apagaCur'){const u=curUsoTxt(id);if(u)return toast(`O ${id} já foi usado (${u}): não pode apagar. Use “Inativar curral”.`);}
  (window.pedirSenhaAcao?pedirSenhaAcao('Senha para apagar'):Promise.resolve(true)).then(ok=>{if(!ok)return;b._senhaOk=1;try{b.click();}finally{b._senhaOk=0;}});},true);
$('gBox').addEventListener('click',e=>{
  const b=e.target.closest('[data-g]');if(!b)return;const a=b.dataset.g,id=b.dataset.id;
  /* modo visualização: vale a mesma lista de botões liberados do index (relatórios/filtros), senão PDF/Foto/Excel de % MS, Medicamentos etc. ficavam travados */
  if(!SO_VER.has(a)&&!(typeof verPermite==='function'&&modoVer&&verPermite(b))&&bloqueado())return;
  if(a==='voltar')return gVoltar();
  if(a==='ir'){const t={t:b.dataset.t,id,o:b.dataset.o,enc:b.dataset.enc==='1'};if(b.dataset.mov)t.mov=b.dataset.mov;if(b.dataset.ins)t.ins=b.dataset.ins;if(b.dataset.sid)t.sid=b.dataset.sid;if(b.dataset.old)t.old=b.dataset.old;if(b.dataset.nome)t.nome=b.dataset.nome;if(b.dataset.dia){t.dia=b.dataset.dia;t.cbDia=b.dataset.dia;}if(b.dataset.ini){t.ini=b.dataset.ini;t.fim=b.dataset.fim;}
    if(GT.t==='lotes'&&t.t==='lotes'){GT=t;return gRender();}return gIr(t);}
  if(a==='lote')return gIr({t:'lote',id});
  if(a==='raiz')return gRaiz(b.dataset.t);
  if(a==='filtroLoc'){gLoc=b.dataset.l;return gRender();}
  if(a==='senEd'){GT.snEd=b.dataset.k;GT.snVer=null;gRender();setTimeout(()=>{const i=$('gSenNova');if(i)i.focus();},50);return;}
  if(a==='senCanc'){const n=$('gSenNova'),c_=$('gSenConf');const go=()=>{GT.snEd=null;gRender();};if((n&&n.value)||(c_&&c_.value)){(window.perg?perg('Cancelar a troca da senha?','A senha continua a mesma.','Sim, cancelar','Não'):Promise.resolve(true)).then(x=>{if(x)go();});return;}return go();}
  if(a==='senVer'){GT.snVer=GT.snVer===b.dataset.k?null:b.dataset.k;return gRender();}
  if(a==='senSalva'){const k=b.dataset.k,n=($('gSenNova').value||'').trim(),c_=($('gSenConf').value||'').trim();
    if(!/^\d{4,8}$/.test(n))return toast('A senha precisa ter de 4 a 8 números');if(n!==c_)return toast('As duas senhas não estão iguais');
    senhaGrava(k,n);GT.snEd=null;toast('Senha salva: '+SEN_TIPOS.find(x=>x[0]===k)[1]);return gRender();}
  if(a==='senTira'){const k=b.dataset.k,t=SEN_TIPOS.find(x=>x[0]===k)[1];
    (window.confirmaVermelho?confirmaVermelho(`Tirar a ${t.toLowerCase()}?`,k==='gest'?'Qualquer pessoa com o aplicativo vai poder entrar na Gestão e nas Configurações sem senha.':k==='trato'?'Qualquer pessoa vai poder entrar no Operacional sem senha.':'Editar e apagar não vão mais pedir senha.','Sim, tirar','Não'):Promise.resolve(confirm('Tirar a senha?'))).then(x=>{if(!x)return;senhaGrava(k,'');toast('Senha tirada');gRender();});return;}
  if(a==='resFilP'){const i=Math.max(0,RES_OPS.findIndex(o=>o[0]===gResFil)),j=Math.max(0,Math.min(RES_OPS.length-1,i+(+b.dataset.n)));gResFil=RES_OPS[j][0];return gRender();}
  if(a==='lotCurP'){const O=[['','']].concat([...document.querySelectorAll('select[data-lotcsel] option')].slice(1).map(o=>[o.value])),i=Math.max(0,O.findIndex(o=>o[0]===gLotCur)),j=Math.max(0,Math.min(O.length-1,i+(+b.dataset.n)));gLotCur=O[j][0];return gRender();}
  if(a==='resLocP'){const L=['T','C','P'];let i=Math.max(0,L.indexOf(gResLoc));gResLoc=L[Math.max(0,Math.min(2,i+(+b.dataset.n)))];return gRender();}
  if(a==='lotLocP'){const L=['T','C','P'];let i=Math.max(0,L.indexOf(gLoc));gLoc=L[Math.max(0,Math.min(2,i+(+b.dataset.n)))];return gRender();}
  if(a==='resCons'){if(typeof bloqueado==='function'&&bloqueado())return;const l=G.it[id];if(!l)return;const c=JSON.parse(JSON.stringify(l)),d=b.dataset.v==='0';if(!!c.resDesc===d)return;c.resDesc=d;gPut(c);
    toast(d?'Resultado desconsiderado (fica em vermelho)':'Resultado considerado');const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='loteTog'){const y=window.scrollY;gLotAb.has(id)?gLotAb.delete(id):gLotAb.add(id);gRender();window.scrollTo({top:y});return;}
  if(a==='lotTodos'){const y=window.scrollY;document.querySelectorAll('#gBox [data-g="loteTog"]').forEach(el=>b.dataset.v==='1'?gLotAb.add(el.dataset.id):gLotAb.delete(el.dataset.id));gRender();window.scrollTo({top:y});return;}
  if(a==='curGrp'){const y=window.scrollY,k=b.dataset.k;gCurAb.has(k)?gCurAb.delete(k):gCurAb.add(k);gRender();window.scrollTo({top:y});return;}
  if(a==='racaAdd'){lerNotasEd();const v=($('gNovaRaca').value||'').trim();if(!v)return toast('Digite o nome da raça');
    if(GT.racasEd.some(r=>alfa(r,v)===0))return toast('Essa raça já está na lista');GT.racasEd.push(v);GT.racasEd.sort(alfa);gRender();return toast('Incluída. Toque em Salvar configurações.');}
  if(a==='ntLoc'){GT.ntLoc=b.dataset.l;return gRender();}
  if(a==='coFecha'){if(GT.coAberto)delete GT.coAberto[b.dataset.c];if(GT.sel)delete GT.sel[b.dataset.c];const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='baseM'){const c=b.dataset.c,m=b.dataset.m;GT.base=GT.base||{};GT.base[c]=m==='dia'?{m:'dia',d:null}:{m};if(GT.sel&&GT.sel[c])delete GT.sel[c].kg;const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='coGraf'){GT.coGraf=GT.coGraf||{};const c=b.dataset.c;if(GT.coGraf[c])delete GT.coGraf[c];else GT.coGraf[c]=1;const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='coAbre'){GT.coAberto=GT.coAberto||{};GT.coAberto[b.dataset.c]=1;const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='cmpFixar'){const l=G.it[GT.id];if(!l)return;const m=GT.cmp||'venda',inP=$('gf_cmpPr'),inR=$('gf_cmpRc');if(m==='dig'&&inP)GT.cmpPr=gNum(inP.value)||0;if(inR&&gNum(inR.value)>0)GT.cmpRc=gNum(inR.value);const rcF=+GT.cmpRc>0?Math.round(+GT.cmpRc*100)/100:50;const pr=+GT.cmpPr||0;if(m==='dig'&&!(pr>0))return toast('Digite o preço da @ de compra');
    gPut(Object.assign({},l,{cmpFix:m==='dig'?{m,pr,rc:rcF}:{m,rc:rcF}}));toast('Base da compra fixada: '+CMP_NOME[m]+(m!=='lanc'?' · rendimento '+pc(rcF,2):''));const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='cmpModo'){GT.cmp=['venda','lanc','dig'].includes(b.dataset.o)?b.dataset.o:'venda';return gRender();}
  if(a==='grafN'){gGrafN=+b.dataset.n||10;return gRender();}
  if(a==='relGrafT'){gRelGrafT=b.dataset.v==='l'?'l':'q';return gRender();}
  if(a==='grafLocP'){const L=['T','C','P'];const i=Math.max(0,L.indexOf(gLocG||'T'));gLocG=L[Math.max(0,Math.min(2,i+(+b.dataset.n||0)))];return gRender();}
  if(a==='coLocP'){const L=['T','C','P'];let i=Math.max(0,L.indexOf(GT.coLoc||'T'));document.querySelectorAll('#gBox .gCocho').forEach(el=>{const x=el.querySelector('input[data-kg]'),c=el.dataset.c;if(x&&GT.sel&&GT.sel[c]&&x.value)GT.sel[c].kg=gNum(x.value);});GT.coLoc=L[Math.max(0,Math.min(2,i+(+b.dataset.n)))];return gRender();}
  if(a==='coLoc'){document.querySelectorAll('#gBox .gCocho').forEach(el=>{const i=el.querySelector('input[data-kg]'),c=el.dataset.c;if(i&&GT.sel&&GT.sel[c]&&i.value)GT.sel[c].kg=gNum(i.value);});GT.coLoc=b.dataset.l;return gRender();}
  if(a==='evLoc'){GT.evLoc=b.dataset.l;return gRender();}
  if(a==='ecTodos'){const rc=gNum(($('gEcRcT')||{}).value),pr=gNum(($('gEcPrT')||{}).value);if(!ok(rc)&&!ok(pr))return toast('Coloque o preço e/ou o rendimento da compra');
    document.querySelectorAll('#gBox [data-ecpr]').forEach(i=>{if(ok(pr))i.value=rsIn(pr);});document.querySelectorAll('#gBox [data-ecrc]').forEach(i=>{if(ok(rc))vSet(i,rc);});
    return toast('Compra aplicada em todos da lista. Toque em Salvar estimativas.');}
  if(a==='evTodos'){const rc=gNum(($('gEvRcT')||{}).value),pr=gNum(($('gEvPrT')||{}).value);if(!ok(rc)&&!ok(pr))return toast('Coloque o rendimento e/ou o preço para aplicar');
    document.querySelectorAll('#gBox [data-evrc]').forEach(i=>{if(ok(rc))vSet(i,rc);});document.querySelectorAll('#gBox [data-evpr]').forEach(i=>{if(ok(pr))i.value=rsIn(pr);});
    return toast('Aplicado em todos da lista. Toque em Salvar estimativas.');}
  if(a==='evSalvar'){const caro=[...document.querySelectorAll('#gBox [data-evpr],#gBox [data-ecpr]')].find(i=>gNum(i.value)>1000);if(caro){caro.focus();return toast(`Preço da @ muito alto (${caro.value}). Confira antes de salvar.`);}let n=0;document.querySelectorAll('#gBox [data-evrc]').forEach(i=>{const u=i.dataset.evrc,l=G.it[u];if(!l)return;
      const rc=gNum(i.value),pi=document.querySelector(`#gBox [data-evpr="${u}"]`),pr=pi?gNum(pi.value):NaN,nrc=ok(rc)&&rc>0?rc:null,npr=ok(pr)&&pr>0?pr:null;
      const q=k=>{const e=document.querySelector(`#gBox [data-${k}="${u}"]`);const v=e?gNum(e.value):NaN;return ok(v)&&v>0?v:null;},cpr=q('ecpr'),crc=q('ecrc'),e0=l.ent||{};
      const mudaC=l.compraGrupo!==false&&((+e0.preco||null)!==cpr||(+e0.rcC||50)!==(crc||50));
      if((l.rcPrev||null)!==nrc||(l.simPreco||null)!==npr||mudaC){const x=JSON.parse(JSON.stringify(l));x.rcPrev=nrc;x.simPreco=npr;
        if(mudaC){x.ent=x.ent||{};if((+e0.preco||null)!==cpr){x.ent.preco=cpr||0;x.ent.unid='arroba';}x.ent.rcC=crc||50;}gPut(x);n++;}});
    gRender();return toast(n?`Estimativa salva em ${n} lote(s)`:'Nada mudou');}
  if(a==='bkAgora'){if(!window.bkApi)return;Promise.resolve(bkApi.agora()).then(()=>setTimeout(()=>{gBkLista();},800));return;}
  if(a==='bkRest'){if(window.bkApi)bkApi.restaurar();return;}
  if(a==='trEd'||a==='trAt'||a==='trAdd'){const L=tratosCad().map(t=>Object.assign({},t)),k=+b.dataset.k,t=L.find(x=>x.k===k);
    if(a==='trAdd'){const ina=L.find(x=>!x.ativo);if(ina){ina.ativo=true;tratosApi.salvar(L);gRender();return toast(`Trato ${ina.k} ativo`);}   // usa o primeiro trato que está inativo (ex.: Trato 3)
      if(L.length>=tratosApi.MAXT)return toast('Máximo de '+tratosApi.MAXT+' tratos');L.push({k:L.length+1,nome:'',ativo:true});tratosApi.salvar(L);gRender();return toast(`Trato ${L.length} cadastrado e ativo`);}
    if(a==='trEd'){const v=prompt(`Nome do Trato ${k} (opcional, ex.: Manhã ou 7h). Deixe vazio para só "Trato ${k}":`,t.nome||'');if(v==null)return;t.nome=v.trim().slice(0,20);tratosApi.salvar(L);gRender();return toast('Trato salvo');}
    if(t.ativo&&L.filter(x=>x.ativo).length<=1)return toast('Precisa ficar pelo menos um trato ativo');
    t.ativo=!t.ativo;tratosApi.salvar(L);gRender();return toast(`Trato ${k} ${t.ativo?'ativado':'desativado'}. Confira a quantidade de tratos dos currais.`);}
  if(a==='sexoAdd'){lerNotasEd();const v=($('gNovoSexo').value||'').trim();if(!v)return toast('Digite o nome do sexo');
    if(GT.sexosEd.some(r=>alfa(r.n,v)===0||alfa(r.c,v)===0))return toast('Esse sexo já está na lista');GT.sexosEd.push({c:v,n:v});gRender();return toast('Incluído. Toque em Salvar configurações.');}
  if(a==='sexoEd'){lerNotasEd();const i=+b.dataset.i,x=GT.sexosEd[i];const v=(prompt('Novo nome:',x.n)||'').trim();if(!v||v===x.n)return;
    if(GT.sexosEd.some((r,k)=>k!==i&&alfa(r.n,v)===0))return toast('Esse nome já está na lista');x.n=v;gRender();return toast('Alterado. Toque em Salvar.');}
  if(a==='sexoRm'){const x=GT.sexosEd[+b.dataset.i];const n=gTodos('lote').filter(l=>sexoNorm(l.sexo)===x.c).length;
    if(n)return toast(`Não dá para excluir: ${n} lote(s) estão como ${x.n}. Mude o sexo desses lotes antes.`);
    if(!confirm(`Excluir o sexo ${x.n}?`))return;lerNotasEd();GT.sexosEd.splice(+b.dataset.i,1);gRender();return toast('Tirado. Toque em Salvar configurações.');}
  if(a==='catAdd'){lerNotasEd();const v=($('gNovaCat').value||'').trim();if(!v)return toast('Digite o nome da categoria');
    if(GT.catsEd.some(r=>alfa(r,v)===0))return toast('Essa categoria já está na lista');GT.catsEd.push(v);gRender();return toast('Incluída. Toque em Salvar configurações.');}
  if(a==='racaEd'||a==='catEd'){lerNotasEd();const arr=a==='racaEd'?GT.racasEd:GT.catsEd,i=+b.dataset.i,ant=arr[i];const v=(prompt('Novo nome:',ant)||'').trim();if(!v||v===ant)return;
    if(arr.some((r,k)=>k!==i&&alfa(r,v)===0))return toast('Esse nome já está na lista');arr[i]=v;const m=a==='racaEd'?(GT.renR=GT.renR||{}):(GT.renC=GT.renC||{});m[ant]=v;gRender();return toast('Alterado. Toque em Salvar.');}
  if(a==='catRm'){if(!confirm(`Excluir a categoria ${GT.catsEd[+b.dataset.i]}? Os lotes que já têm ela continuam com o nome.`))return;lerNotasEd();GT.catsEd.splice(+b.dataset.i,1);gRender();return toast('Tirada. Toque em Salvar configurações.');}
  if(a==='racaRm'){if(!confirm(`Excluir a raça ${GT.racasEd[+b.dataset.i]}? Os lotes que já têm ela continuam com o nome.`))return;lerNotasEd();GT.racasEd.splice(+b.dataset.i,1);gRender();return toast('Tirada. Toque em Salvar configurações.');}
  if(a==='grafLoc'){gLocG=b.dataset.l;return gRender();}
  if(a==='grafCur'){const c=b.dataset.c;if(gGrafOff.has(c))gGrafOff.delete(c);else gGrafOff.add(c);return gRender();}
  if(a==='imgLinIms')return imagemLinIms();if(a==='pdfLinIms')return imagemLinIms(true);if(a==='xlsLinIms')return xlsLinIms();
  if(a==='grafTodos'){if(b.dataset.v==='0')(GT.o==='ims'||GT.o==='bar'||(GT.t!=='cochoGraf'&&/^graf(Ims|Bar)$/.test(GT.relAb||''))?dadosGrafIms:dadosGraf)(GT.dia||hojeKey()).todos.forEach(c=>gGrafOff.add(c));else gGrafOff.clear();return gRender();}
  if(a==='imgGraf')return GT.o==='bar'?imagemGrafBar():GT.o==='ims'?imagemGrafIms():imagemGraf();
  if(a==='pdfGraf')return GT.o==='bar'?imagemGrafBar(true):GT.o==='ims'?imagemGrafIms(true):imagemGraf(true);
  if(a==='celGraf'&&GT.o==='ims'){const c=b.dataset.c,d=b.dataset.d,kg=gIndice().get(d+'|'+c)||0,bi=kg?baseIms(c,d):0;return toast(kg?`${c} · ${dB(d).slice(0,5)}: ${nf(kg)} kg realizado · ${bi?pc(kg/bi,2)+' IMS':'sem peso'}`:`${c} · ${dB(d).slice(0,5)}: sem trato`);}
  if(a==='celGraf'){const x=G.it[idLeit(b.dataset.d,b.dataset.c)];return toast(x&&!x.del?`${b.dataset.c} · ${dB(b.dataset.d).slice(0,5)}: nota ${notaLt(x)} (${x.pct>0?'+':''}${nf(x.pct,0)}%) · ${nf(x.novo)} kg (base ${nf(x.base)})`:`${b.dataset.c} · ${dB(b.dataset.d).slice(0,5)}: sem leitura`);}
  if(a==='dataPasso'||a==='dataHoje'){const inp=$(b.dataset.alvo);if(!inp)return;inp.value=a==='dataHoje'?hojeKey():somaDias(inp.value||hojeKey(),+b.dataset.n);inp.dispatchEvent(new Event('change',{bubbles:true}));return;}
  if(a==='salvaCusto'){const dia=fv('dia'),v=fn('rs');if(!dia||!(v>0))return toast('Coloque a data e o valor');
    gPut({uid:novoId('cus'),tipo:'custo',lote:id,dia,cat:fv('cat'),desc:fv('desc'),rs:v});toast('Custo lançado');return gVoltar();}
  if(a==='arqLimpa'){gArqIni='';gArqFim='';return gRender();}
  if(a==='arqSel'||a==='arqTodos'||a==='arqNenhum'){if(a==='arqSel'){gArqSel=!gArqSel;if(!gArqSel)gArqDesm.clear();}else if(a==='arqTodos')gArqDesm.clear();else (b.dataset.ids||'').split(',').filter(Boolean).forEach(u=>gArqDesm.add(u));const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='evolN'){GT.evN=+b.dataset.n||0;GT.evolAb=true;const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='xlsDia')return xlsDia();
  if(a==='imgDia')return imgDia();
  if(a==='imgPer')return imgPer();
  if(a==='imgComp')return imgComp();
  if(a==='imgLote')return imgLote(id);
  if(a==='imgVenda')return imgVenda(id);
  if(a==='simSalva')return simSalva();if(a==='simCancela'){gPilha.pop();GT={t:'simul'};gRender();window.scrollTo({top:0});return;}if(a==='simArq')return simArq(b.dataset.o);if(a==='simApaga'){gDel(id);toast('Simulação apagada');return gRender();}
  if(a==='imgEnt')return imgEntrada(id,b.dataset.eid||'');
  if(a==='pdfLote')return imgLote(id,true);
  if(a==='xlsGraf')return GT.o==='bar'?xlsGrafBar():GT.o==='ims'?xlsGrafIms():xlsGraf();
  if(a==='xlsPer')return xlsPer();
  if(a==='xlsComp')return xlsComp();
  if(a==='xlsLote')return xlsLote(id);
  if(a==='evolExp')return evolExp(id,b.dataset.tp);
  if(a==='perAtalho'){const n=b.dataset.n,hj=hojeKey();if(n==='mes')return gRenderCom({ini:hj.slice(0,8)+'01',fim:hj});return gRenderCom({fim:hj,ini:somaDias(hj,-(+n-1))});}
  if(a==='notaAdd'){lerNotasEd();const mx=GT.notasEd.reduce((m,x)=>Math.max(m,ok(x.n)?x.n:0),0);GT.notasEd.push({n:mx+1,t:'Aumentar',p:0});return gRender();}
  if(a==='notaRm'){lerNotasEd();GT.notasEd.splice(+b.dataset.i,1);return gRender();}
  if(a==='notaPadrao'){GT.notasEd=NOTAS_PADRAO.map(x=>Object.assign({},x));gRender();return toast('Notas −4 a +4 de volta. Toque em Salvar.');}
  if(a==='entNova'){const v=$('gf_enLote')&&$('gf_enLote').value;if(!v)return toast('Escolha o lote que recebe os animais');if(v==='__novo')return gIr({t:'loteForm',raiz:'entradas'});return gIr({t:'entForm',id:v,raiz:'entradas'});}
  if(a==='entEd')return gIr({t:'entForm',id,eid:b.dataset.eid,raiz:'entradas'});
  if(a==='saiNova')return gIr({t:'saiSel',ft:b.dataset.t,o:b.dataset.o,nova:1,raiz:'saidas'});
  if(a==='raizLote')return gIr({t:b.dataset.t,lote:id});
  if(a==='pesNovaOk'){const v=$('gf_pnLote')&&$('gf_pnLote').value;if(!v)return toast('Escolha o lote');return gIr({t:'pesForm',id:v});}
  if(a==='entPer'||a==='saiPer'){GT.per=+b.dataset.n;return gRender();}
  if(a==='hLoc'){GT.fl=b.dataset.k;GT.fc='';return gRender();}
  if(a==='hNav'){const k=b.dataset.k,L=hOps(GT)[k],i=Math.max(0,L.findIndex(o=>o[0]===hVal(GT,k))),j=Math.max(0,Math.min(L.length-1,i+(+b.dataset.n)));hSet(k,L[j][0]);return gRender();}
  if(a==='novoLote')return gIr({t:'entNova',sel:'__novo',raiz:'animais',vLab:GT.t==='lotes'?'Lotes':'Animais'});   /* mesma tela da Nova entrada, já em “Criar lote novo” */
  if(a==='salvaLote')return salvaLote(id);
  if(a==='salvaPes'){const dia=fv('dia'),peso=fn('peso');if(!dia||!(peso>0))return toast('Coloque a data e o peso');
    const lp=G.it[id],proj=pesoEm(lp,dia,pesagensDe(lp).filter(p=>p.dia<dia));
    gPut({uid:novoId('pes'),tipo:'pesagem',lote:id,dia,peso,proj:ok(proj)?Math.round(proj):null,cab:fn('cab')||null,obs:fv('obs')});toast('Pesagem salva');return gVoltar();}
  if(a==='salvaEntProp'){const l=G.it[id],d=fv('dia'),n=fn('cab');if(!d||!(n>0))return toast('Coloque a data e a quantidade');if(d<l.ent.dia)return toast('A data é antes da entrada do lote');if(d>hojeKey())return toast('A data não pode ser depois de hoje');
    const P=entPropCalc(l,d,n);if(!(P.tem>0))return toast('Nessa data o lote não tem animais');
    if(!confirm(`Entrada proporcional de ${nf(n)} animais no ${l.nome} em ${dB(d)}?\n\nPeso de entrada ${nf(P.pe,1)} kg · peso de hoje ${nf(P.pA,1)} kg · custo dos tratos ${rs(P.tr)} (${rs(P.porCab)} por cabeça).`))return;
    const o=fv('obs');gPut({uid:novoId('entl'),tipo:'entlote',lote:l.uid,dia:d,cab:n,peso:Math.round(P.pA*100)/100,pesoE:Math.round(P.pe*100)/100,diaE:l.ent.diaE||l.ent.dia,rs:Math.round(P.tr*100)/100,tc:true,prop:true,sexo:l.sexo||'',cat:l.cat||'',raca:l.raca||'',idade:l.idade||null,obs:`Entrada proporcional${o?' · '+o:''}`});
    recalcCurral(curralEm(l,d),d);{const k=recalcSaidas(l);toast(`+${nf(n)} animais no ${l.nome} (proporcional)`+(k?` · custos de ${k} saída(s) refeitos`:''));}return gVoltar();}
  if(a==='salvaEnt'){const l=G.it[id],dia=fv('dia'),cab=fn('cab');let peso=fn('peso');const pt=fn('pesoT');
    if(!(peso>0)&&pt>0&&cab>0)peso=Math.round(pt/cab*100)/100;
    if(!dia||!(cab>0))return toast('Coloque a data e a quantidade de animais');if(!(peso>0))return toast('Coloque o peso (individual ou total)');
    if(dia<l.ent.dia)return toast('A data é antes da entrada do lote');
    const sxE=fv('sexoE'),catE=fv('catE'),racaE=fv('racaE'),idE=fn('idadeE')||null;if(!sxE)return toast('Escolha o sexo dos animais');
    if(sexoNorm(l.sexo)&&sexoNorm(l.sexo)!==sxE)return toast(`Este lote é ${sexoTxt(l.sexo)}: animais de outro sexo entram em outro lote`);
    {const lx=JSON.parse(JSON.stringify(l));let m=false;if(!sexoNorm(lx.sexo)){lx.sexo=sxE;m=true;}if(!lx.cat&&catE){lx.cat=catE;m=true;}if(!lx.raca&&racaE){lx.raca=racaE;m=true;}if(!lx.idade&&idE){lx.idade=idE;m=true;}if(m)gPut(lx);}
    const prA=fn('prA')>0?fn('prA'):null,rcE=fn('rcE')>0&&fn('rcE')<100?fn('rcE'):50,vt=fn('rs')>0?fn('rs'):(prA?Math.round(cab*peso*rcE/100/15*prA*100)/100:0);
    if(!(vt>0)&&!confirm('Salvar a entrada sem o valor da compra? O custo desses animais fica fora do lote.'))return;
    const eOld=b.dataset.eid&&G.it[b.dataset.eid]?G.it[b.dataset.eid]:null;
    gPut(Object.assign({},eOld||{},{uid:eOld?eOld.uid:novoId('entl'),tipo:'entlote',lote:id,dia,cab,peso,rs:vt,preco:prA,rcC:rcE,obs:fv('obs'),sexo:sxE,cat:catE||'',raca:racaE||'',idade:idE}));recalcCurral(curralEm(l,dia),dia);if(eOld){recalcSaidas(l);toast('Entrada alterada');return gVoltar();}{const n=recalcSaidas(l);if(n)toast(`+${nf(cab)} animais · custos de ${n} saída(s) refeitos`);else toast(`+${nf(cab)} animais no ${l.nome}`);};return gVoltar();}
  if(a==='salvaSai'&&b.dataset.o!=='morte'&&!b.dataset.sid&&conjLer())return salvaConj();
  if(a==='salvaSai'){const l=G.it[id],m=b.dataset.o==='morte',dia=fv('dia'),cab=fn('cab');
    if(!dia||!(cab>0))return toast('Coloque a data e a quantidade');if(dia<l.ent.dia)return toast('A data é antes da entrada do lote');
    const old=b.dataset.sid?G.it[b.dataset.sid]:null,tem=cabPres(l,dia,saidasDe(l).filter(x=>!old||x.uid!==old.uid)),cabF=!m&&!old?Math.max(0,fn('vfalta')||0):0;if(cab+cabF>tem)return toast(`Nessa data o lote tem ${nf(tem)} animais`+(cabF?' (vendidos + animais faltantes)':''));
    const s=old?Object.assign(JSON.parse(JSON.stringify(old)),{dia,cab,obs:fv('obs')}):{uid:novoId('sai'),tipo:'saida',mot:m?'morte':'venda',lote:id,dia,cab,obs:fv('obs')};if(m)s.causa=fv('causa');
    if(!m&&$('gf_tpV')&&!fv('tpV'))return toast('Escolha o tipo de venda: peso vivo ou abate');
    if(!m&&$('gf_unid')&&!fv('unid'))return toast('Escolha em que é o preço de venda');
    if(!m){s.peso=fn('peso');s.rc=fn('rc');if($('gf_tpV')){s.tpV=fv('tpV');if(s.tpV==='vivo'){s.rc=50;$('gf_carcT')&&($('gf_carcT').value='');$('gf_carcM')&&($('gf_carcM').value='');}}s.pesoVT=fn('pesoVT')||null;s.carcT=fn('carcT')||null;s.carcM=fn('carcM')||null;if(!(s.carcT>0)&&s.carcM>0)s.carcT=Math.round(s.carcM*s.cab*100)/100;if(!(s.pesoVT>0)&&s.peso>0)s.pesoVT=Math.round(s.peso*s.cab*100)/100;if(s.pesoVT>0&&s.carcT>0)s.rc=Math.round(s.carcT/s.pesoVT*10000)/100;s.unid=fv('unid');s.preco=fn('preco');s.desc=descForm();if($('gf_descV')){s.descV=fn('descV')||0;s.impOn=!!($('gf_impOn')||{}).checked;s.impP=fn('impP');s.imp=s.impOn?fn('imp')||0:0;}s.vTot=fn('vTot')||null;if(!(s.peso>0))return toast('Coloque o peso de saída');if(s.unid==='arroba'&&!(s.rc>0&&s.rc<100)&&!(s.carcT>0))return toast('Preço em R$/@ morto: coloque o rendimento de carcaça (ou o peso de carcaça)');if(!(s.rc>0&&s.rc<100))s.rc=50;   // vendeu em peso vivo / sem rendimento: considera 50%
      const INT=b.dataset.o==='interno'||!!(old&&old.interno);if(INT){s.interno=true;s.comp='';}
      if(!INT&&!fv('comp'))return toast('Escolha o comprador');   // comprador é obrigatório na venda
      let cp=INT?'':fv('comp');if(cp==='__novo'){const nm=(($('gf_cprNome')||{}).value||'').trim();if(!nm)return toast('Digite o nome do novo comprador');
        const ja=gTodos('comprador').find(c=>alfa(c.nome,nm)===0);if(ja)cp=ja.uid;else{cp=novoId('cpr');gPut({uid:cp,tipo:'comprador',nome:nm,cat:$('gf_cprCat').value});}}
      s.comp=cp||'';if(!(s.preco>0)&&!confirm(INT?'Fechar sem o preço?':'Salvar sem o preço de venda?'))return;}
    delete s.cr;
    if(cabF>0){const FC=faltaCalc(l,dia,tem,{falta:fv('vfalta'),fmodo:fv('vfmodo'),fpeso:fv('vfpeso'),fpesoT:fv('vfpesoT')},fn('peso')),base=tem*pesoEm(l,dia);gravarFalta(l,dia,cabF,FC.p,FC.fixo!=null?FC.fixo:(base>0?Math.min(1,FC.kg/base):0),fv('vfobs'),fv('vfmodo'));}
    {s.grp=fv('grp')&&fv('grp')!=='media'?fv('grp'):null;const T=saiCalc(l,dia,cab,m?null:s.peso,old?old.uid:null,s.grp);s.cst=T.cst;s.custo=m?Math.round(T.total*100)/100:custoSai(s);}   /* morte também leva o custo dela (compra pelo preço de entrada + trato até o dia): é prejuízo e não fica rateado nos outros */   /* guarda a compra (real ou prevista) e os custos desses animais: o resultado da venda fica registrado */
    gPut(s);toast(old?(s.interno?'Fechamento atualizado':'Venda atualizada'):m?'Morte lançada':s.interno?'🔒 Lote fechado (fechamento interno)':'Saída lançada');return gVoltar();}
  if(a==='apAdd'){apLer();GT.g.push({nome:`${G.it[GT.id].nome} ${String.fromCharCode(65+GT.g.length)}`,cab:'',peso:'',c:'',r:(GT.g[0]||{}).r||''});return gRender();}
  if(a==='apRm'){apLer();GT.g.splice(+b.dataset.i,1);return gRender();}
  if(a==='salvaApart')return salvaApart(id);
  if(a==='apDesfaz')return desfazerApart(id);
  if(a==='salvaCpr'){const nm=fv('nome');if(!nm)return toast('Digite o nome');if(gTodos('comprador').some(c=>c.uid!==id&&alfa(c.nome,nm)===0))return toast('Já existe um comprador com esse nome');
    const c=id?JSON.parse(JSON.stringify(G.it[id])):{uid:novoId('cpr'),tipo:'comprador'};Object.assign(c,{nome:nm,cat:fv('cat'),cidade:fv('cidade'),obs:fv('obs')});gPut(c);toast('Comprador salvo');return gVoltar();}
  if(a==='apagaCpr'){const n=gTodos('saida').filter(s=>s.comp===id).length;if(!confirm(n?`Este comprador tem ${n} venda(s). Apagar mesmo assim? As vendas ficam sem comprador.`:'Apagar este comprador?'))return;gDel(id);toast('Apagado');return gRender();}
  if(a==='msFP'){const O=[...document.querySelectorAll('select[data-msfsel] option')].map(o=>o.value),f=GT.msF||{},i=Math.max(0,O.indexOf(f.ins||'')),j=Math.max(0,Math.min(O.length-1,i+(+b.dataset.n)));GT.msF=Object.assign(f,{ins:O[j]});return gRender();}
  if(a==='msFLimpa'){GT.msF={de:'',ate:'',ins:''};return gRender();}
  if(a==='psP'){const k=b.dataset.k,O=[...document.querySelectorAll(`select[data-pssel="${k}"] option`)].map(o=>o.value),f=GT.pF||{},i=Math.max(0,O.indexOf(f[k]||(k==='loc'?'T':k==='desde'?'ent':''))),j=Math.max(0,Math.min(O.length-1,i+(+b.dataset.n)));GT.pF=Object.assign(f,{[k]:O[j]});return gRender();}
  if(a==='imgPes')return imgPesagens();if(a==='pdfPes'){window.__expPdf=true;return imgPesagens();}if(a==='xlsPes')return xlsPesagens();
  if(a==='imgVendas')return imgVendas();
  if(a==='pdfVendas'){window.__expPdf=true;return imgVendas();}
  if(a==='pdfComp'){window.__expPdf=true;return imgComp();}
  if(a==='xlsVendas')return xlsVendas();
  if(a==='locP'){const L=['T','C','P'],i=Math.max(0,L.indexOf(b.dataset.v0)),v=L[Math.max(0,Math.min(2,i+(+b.dataset.n)))];(LOC_SET[b.dataset.a]||(()=>{}))(v);return gRender();}
  if(a==='rcLoc'){GT.loc=b.dataset.k;return gRender();}
  if(a==='rcMarca'){document.querySelectorAll('[data-rc]:not(:disabled)').forEach(x=>x.checked=b.dataset.v==='1');return rcMarcaBt();}
  if(a==='salvaRacCur'){const d=fv('rcDesde'),r=fv('rcRac'),cs=[...document.querySelectorAll('[data-rc]:checked')].map(x=>x.dataset.rc);
    if(!cs.length)return toast('Marque os currais');if(!d||!r)return toast('Escolha a data e a nova ração');
    let n=0;cs.forEach(c=>lotesNoCur(c,hojeKey()).forEach(l0=>{const l=JSON.parse(JSON.stringify(l0));if(d<l.ent.dia)return;l.rac=l.rac||[];setHist(l.rac,d,{r});gPut(l);n++;}));
    toast(`Ração mudada em ${cs.length} curral(is) · ${n} lote(s)`);return gVoltar();}
  if(a==='salvaMudCur'){const o=fv('mcO'),de=fv('mcD'),d=fv('mcDia');if(!o||!de||!d)return toast('Escolha a origem, o destino e a data');if(o===de)return toast('O destino é o mesmo curral');if(d>somaDias(hojeKey(),1))return toast('A data pode ser no máximo amanhã');
    {const tc=mcTratou(d,o,de);if(tc)return toast(`O ${tc} já teve trato em ${dB(d)}: a mudança só pode valer a partir de ${dB(somaDias(d,1))}`);}
    const todos=lotesNoCur(o,d);if(!todos.length)return toast('Nenhum lote nesse curral nessa data');
    const mk=[...document.querySelectorAll('[data-mclote]')];const ls=mk.length?todos.filter(l=>mk.some(c=>c.checked&&c.dataset.mclote===l.uid)):todos;if(!ls.length)return toast('Marque pelo menos um lote');const ant=ls.find(l=>d<l.ent.dia);if(ant)return toast(`A data é antes da entrada do ${ant.nome}`);
    const jn=fv('mcJ');if(jn&&jn!=='nao'){if(ls.length!==1)return toast('Para juntar, marque só um lote de origem');const B=G.it[jn];if(!B)return toast('Lote do destino não encontrado');
      if(d<B.ent.dia)return toast(`O ${B.nome} só começa em ${dB(B.ent.dia)}`);return transfJunta(ls[0],B,d,(($('gf_mcObs')||{}).value||'').trim());}
    const oc=lotesNoCur(de,d).filter(l=>!ls.includes(l));if(oc.length&&!confirm(`O ${de} já tem ${oc.map(l=>l.nome).join(' + ')}. Os lotes vão dividir o trato desse curral pelo peso vivo de cada lote. Mudar mesmo assim?`))return;
    const obs=(($('gf_mcObs')||{}).value||'').trim();
    ls.forEach(l0=>{const l=JSON.parse(JSON.stringify(l0));l.curr=l.curr||[];setHist(l.curr,d,Object.assign({c:de,de:o,ts:Date.now()},obs?{obs}:{}));gPut(l);});const CA=window.curraisApi;if(CA&&CA.info(de).inativo)CA.salvar(de,de,Object.assign({},CA.info(de),{inativo:false}));   /* curral livre estava inativo: volta a ficar ativo */
    recalcCurral(de,d);recalcCurral(o,d);toast(`${ls.map(l=>l.nome).join(' + ')} → ${de}`);return gVoltar();}
  if(a==='salvaMud'){const l=JSON.parse(JSON.stringify(G.it[id])),c=b.dataset.o==='curr',d=fv('desde'),v=fv('val');if(!d||!v)return toast('Escolha a data e '+(c?'o curral':'a ração'));
    if(d<l.ent.dia)return toast('A data é antes da entrada do lote');
    if(c){l.curr=l.curr||[];setHist(l.curr,d,{c:v});}else{l.rac=l.rac||[];setHist(l.rac,d,{r:v});}gPut(l);toast('Salvo');return gVoltar();}
  if(a==='apaga'){const x=G.it[id];if(x&&x.mot==='falta'&&(x.achados||[]).length)return toast('Esses animais já foram achados e lançados em outro lote: apague a entrada deles lá antes');
    if(x&&x.mot==='transf'&&x.novoLote){const n=G.it[x.destino];if(n&&!n.del&&(saidasDe(n).length||pesagensDe(n).length||custosDe(n).length||entradasDe(n).length))return toast(`O lote ${n.nome} (criado nessa transferência) já tem lançamentos: apague-os antes`);
      if(!confirm(`Apagar esta transferência? O lote ${n?n.nome:''} criado nela também é apagado e os animais voltam.`))return;gDel(id);if(n&&!n.del)gDel(n.uid);toast('Apagado');return gRender();}
    if(!confirm(`Apagar esta ${b.dataset.o}?`))return;gDel(id);
    if(x&&x.tipo==='saida'&&x.mot==='transf'&&x.entl&&G.it[x.entl])gDel(x.entl);if(x&&x.tipo==='entlote'&&x.transf&&G.it[x.transf])gDel(x.transf);if(x&&x.tipo==='entlote'&&x.falta&&G.it[x.falta]){const f=JSON.parse(JSON.stringify(G.it[x.falta]));const i=(f.achados||[]).findIndex(y=>y.dest===x.lote&&y.dia===x.dia&&+y.cab===+x.cab);if(i>=0){f.achados.splice(i,1);gPut(f);}}   // transferência: apaga as duas pontas
    if(x&&x.tipo==='entlote'&&!x.transf&&G.it[x.lote])recalcSaidas(G.it[x.lote]);   /* entrada de animais apagada: refaz os custos das saídas */
    if(x&&x.tipo==='saida'&&x.mot==='transf'){[x.lote,x.destino].forEach(u=>{const L=G.it[u];if(L&&!L.del)recalcSaidas(L);});}   /* transferência apagada: refaz os custos das saídas dos dois lotes */
    toast('Apagado');return gRender();}
  if(a==='salvaFalta')return salvaFalta(id);
  if(a==='salvaFaltaNova')return salvaFaltaNova(id);
  if(a==='salvaTransf')return GT.old?salvaTransfEd(id):salvaTransf(id);
  if(a==='trCanc'){(async()=>{const sim=await confirmaVermelho('Deseja realmente cancelar esta transferência?','Nada do que foi preenchido será lançado.','Sim, cancelar transferência','Não, continuar');if(!sim)return;gVoltar();toast('Transferência cancelada: nada foi lançado');})();return;}
  if(a==='vendaCanc'){(async()=>{const sim=await confirmaVermelho('Deseja realmente cancelar esta venda?','Nada do que foi preenchido será lançado.','Sim, cancelar venda','Não, continuar');if(!sim)return;GT.f=null;gVoltar();toast('Venda cancelada: nada foi lançado');})();return;}
  if(a==='fcAdd'){fcLer();GT.f.tr.push({dest:'',cab:'',peso:'',pesoT:''});return gRender();}
  if(a==='fcRm'){fcLer();GT.f.tr.splice(+b.dataset.i,1);return gRender();}
  if(a==='salvaFecha')return salvaFecha(id);
  if(a==='libLeit')return libLeitura();
  if(a==='salvaAchou')return salvaAchou(id);
  if(a==='faltaExcl'){const f=G.it[id];if(!f)return;const p=faltaPend(f),o=G.it[f.lote];(async()=>{const ok_=await confirmaVermelho('Excluir os animais faltantes?',`${nf(p)} cab do ${o?o.nome:'lote'} (faltaram em ${dB(f.dia)}) saem da lista de pendentes e não vão mais poder ser lançados como achados. O custo separado deles deixa de aparecer.`,'Sim, excluir','Não');
    if(!ok_)return;const x=JSON.parse(JSON.stringify(f));x.excl={cab:p,dia:hojeKey()};gPut(x);toast(`${nf(p)} cab excluídos dos pendentes`);gRender();})();return;}
  if(a==='apagaHist'){const l=JSON.parse(JSON.stringify(G.it[id])),arr=l[b.dataset.o];arr.splice(+b.dataset.i,1);gPut(l);return gRender();}
  if(a==='apagaLote'){const l=G.it[id];
    if(partesApart(l).length)return toast('Este lote foi apartado: use "Desfazer apartação" antes de apagar');
    if(l.apDe&&G.it[l.apDe]&&!G.it[l.apDe].del)return toast(`Este lote veio da apartação de ${G.it[l.apDe].nome}: desfaça a apartação lá`);
    if(!confirm(`⚠ APAGAR o lote ${l.nome}?\n\nSome o lote com entrada, pesagens, saídas e custos. Não dá para desfazer.\nSe os animais já saíram, o lote fica ARQUIVADO sozinho; não precisa apagar.`))return;
    const w=prompt('Para confirmar, escreva a palavra APAGAR:');if(w==null)return;if(w.trim().toUpperCase()!=='APAGAR')return toast('Não apagou: a palavra não confere');
    gTodos('pesagem').concat(gTodos('saida')).filter(x=>x.lote===id).forEach(x=>gDel(x.uid));gDel(id);toast('Lote apagado');if(GT.t!=='entradas'){GT={t:'lotes'};gPilha.length=1;}return gRender();}
  if(a==='compRel')return enviarTexto(textoRel());
  if(a==='compDia')return enviarTexto(textoDia());
  if(a==='baseDia'){GT.base=GT.base||{};GT.base[b.dataset.c]={m:'dia',d:b.dataset.d};if(GT.sel&&GT.sel[b.dataset.c])delete GT.sel[b.dataset.c].kg;const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='repDia'){const c=b.dataset.c,d=b.dataset.d,dia=GT.dia||hojeKey();if(leitTravada(dia,c))return;const ix=gIndice(),kgd=histCur(c,d,dia,ix).kg;if(!kgd)return;
    /* mesma matéria seca daquele dia, convertida para a MS da ração de hoje */
    /* prioridade: o % de IMS daquele dia, aplicado aos animais de agora (entrou ou saiu gado, o kg acompanha); sem lote/ração para o % → mesma matéria seca daquele dia */
    const h=histCur(c,d,dia,ix),im=h.kg&&h.bi?Math.round(h.kg/h.bi*100)/100:NaN,kgIms=ok(im)&&window.gMnIms?gMnIms(c,im,dia):null;
    const fx=fatorMS(c,d,dia),kg=kgIms!=null&&kgIms>0?arred(kgIms,gCfg().arred):Math.round(kgd*(ok(fx)?fx:1)),card=b.closest('.gCocho'),base=card?+card.dataset.base:0,N=gCfg().notas;
    let best=null;if(base>0)N.forEach(o=>{const v=base*(1+o.p/100);if(!best||Math.abs(v-kg)<Math.abs(best.v-kg))best={n:o.n,v};});
    GT.sel=GT.sel||{};if(GT.sel[c]&&GT.sel[c].rep===d){delete GT.sel[c];}else GT.sel[c]={n:best?best.n:null,kg,ims:kgIms!=null&&kgIms>0?im:null,rep:d};
    const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='nota'){const c=b.dataset.c,n=+b.dataset.n;if(leitTravada(GT.dia||hojeKey(),c))return;GT.sel=GT.sel||{};GT.sel[c]=b.classList.contains('sel')?{n:null}:{n};const y=window.scrollY;gRender();window.scrollTo({top:y});return;}  // tocou de novo na mesma nota: desmarca
  if(a==='coTratos'){const c=b.dataset.c;GT.coTr=GT.coTr||{};if(GT.coTr[c])delete GT.coTr[c];else{const lt=G.it[idLeit(GT.dia,c)],al=coTrAlvo(c);{const spa=lt&&!lt.del&&Array.isArray(lt.split)&&al>0?splitEscala(lt.split,al,lt.splitFix):null;GT.coTr[c]=spa?{alvo:al,kg:spa,fix:Array.isArray(lt.splitFix)?lt.splitFix.slice():[]}:{};}}const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='coTrPad'){const c=b.dataset.c;if(GT.coTr&&GT.coTr[c]){GT.coTr[c]={};const y=window.scrollY;gRender();window.scrollTo({top:y});}return;}
  if(a==='salvaCocho')return salvaCocho();
  if(a==='salvaCocho1')return salvaCocho(b.dataset.c);
  if(a==='cbExp')return confBatExp(b.dataset.o);
  if(a==='cbRes')return confResumoExp(b.dataset.o,GT.cbN||7);
  if(a==='cbN'){GT.cbN=+b.dataset.n||7;return gRenderManter?gRenderManter():gRender();}
  if(a==='cbSal'||a==='cbPer'){const hj=GT.cbDia||hojeKey(),ini=somaDias(hj,-((GT.cbN||7)-1));return a==='cbSal'?saltosPer(b.dataset.o,ini,hj):confBalPer(b.dataset.o,ini,hj);}
  if(a==='curAtiva'){const A=window.curraisApi,inf=A.info(id),novo=!inf.inativo;A.salvar(id,id,Object.assign({},inf,{inativo:novo}));toast(novo?`${id} inativo (pausado)`:`${id} ativo de novo`);if(typeof render==='function')try{render();}catch(e){}return gRender();}
  if(a==='apagaCur'){if(curUsoTxt(id))return toast('Este curral já foi usado: não pode apagar.');if(!confirm(`Deseja realmente apagar o curral ${id}?`))return;
    const r=window.curraisApi&&curraisApi.apagar?curraisApi.apagar(id):'';if(r)return toast(r);toast(`${id} apagado`);return gVoltar();}
  if(a==='racAdd'){lerItensRac();GT.itens.push({ins:'',pMS:''});const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='racUp'||a==='racDn'){lerItensRac();const k=+b.dataset.i,j=k+(a==='racUp'?-1:1);if(j>=0&&j<GT.itens.length){[GT.itens[k],GT.itens[j]]=[GT.itens[j],GT.itens[k]];}const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='racRm'){lerItensRac();GT.itens.splice(+b.dataset.i,1);if(!GT.itens.length)GT.itens.push({ins:'',pMS:''});const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='salvaRac')return salvaRac(id);
  if(a==='apagaRac'){const r=G.it[id];if(racUsoTxt(id))return toast('Esta ração já foi usada: não pode apagar.');if(!confirm(`Deseja realmente apagar a ração ${r.nome}?`))return;gDel(id);GT.itens=null;return gVoltar();}
  if(a==='salvaIns')return salvaIns(id);
  if(a==='salvaMS')return salvaMS();
  if(a==='msAbre'){GT.msAberto=true;GT.msEdit=null;return gRender();}
  if(a==='msEdita'){const id=b.dataset.id;if(!msUltEditavel(id))return toast('Essa alteração não pode mais ser editada: já houve trato com essa MS');GT.msAberto=true;GT.ins=id;GT.msEdit={uid:id};return gRender();}
  if(a==='msCancela'){const nv=document.getElementById('gMsNova'),sl=document.getElementById('gMsIns'),mud=(nv&&nv.value.trim())||(sl&&sl.value);
    (mud&&window.perg?perg('Cancelar a alteração de matéria seca?','O que foi escolhido não vai ser salvo.','Sim, cancelar','Não, continuar',false):Promise.resolve(true)).then(v=>{if(!v)return;GT.msAberto=false;GT.ins='';GT.msEdit=null;gRender();});return;}
  if(a==='relExp')return relExpEnviar(b.dataset.o);
  if(a==='relTelaExp')return relExpEnviar(b.dataset.o,GT.relAb);
  if(a==='relGrafExp')return relGrafExp(b.dataset.p,b.dataset.o);
  if(a==='relModoT'){const m=b.dataset.m==='per'?'per':'dia';if(relModo()===m)return;const nk=relParDe(GT.relAb,m);if(!nk)return;GT.relModo=m;GT.relAb=nk;relVerCache={k:'',h:''};return gRender();}
  if(a==='relAbre'){relVerCache={k:'',h:''};const k=b.dataset.k;return gIr({t:'relTela',relAb:k,dia:GT.dia,relModo:REL_SO_PER.has(k)?'per':'dia',rIni:GT.rIni,rFim:GT.rFim});}   /* cada relatório abre com o tipo de data dele (os de dia ou período abrem por dia) */
  if(a==='relSel'){GT.relSel=!GT.relSel;GT.relAb=null;return gRender();}
  if(a==='relModo'){GT.relModo=b.dataset.m==='per'?'per':'dia';GT.relAb=null;relVerCache={k:'',h:''};return gRender();}
  if(a==='relAtalho'&&b.dataset.n==='todos'){GT.faltTodos=true;relVerCache={k:'',h:''};return gRender();}   /* animais faltantes: todos, sem período */
  if(a==='relAtalho'){GT.faltTodos=false;const hj=hojeKey(),n=b.dataset.n;GT.rUm=n==='1';GT.rFim=hj;GT.rIni=n==='mes'?hj.slice(0,8)+'01':somaDias(hj,-(+n-1));relVerCache={k:'',h:''};return gRender();}
  if(a==='relVer'){GT.relAb=GT.relAb===b.dataset.k?null:b.dataset.k;relVerCache={k:'',h:''};const k=GT.relAb;gRender();
    if(k){const el=document.querySelector(`.gRelVerBt[data-k="${k}"]`);if(el)window.scrollTo({top:Math.max(0,el.getBoundingClientRect().top+scrollY-90),behavior:'smooth'});}return;}
  if(a==='resPdf')return resPdf();
  if(a==='resImg')return resImg();
  if(a==='resXls')return resXls();
  if(a==='insPdf'||a==='insImg'||a==='insXls')return insExp(a==='insPdf'?'pdf':a==='insImg'?'img':'xls');
  if(a==='salvaEst')return salvaEst(b.dataset.id);
  if(a==='estRm'){const m=G.it[id];if(!m)return;if(!confirm(`Apagar este lançamento (${m.mov==='ent'?'entrada':m.mov==='inv'?'contagem':'saída'} de ${nf(+m.kg)} kg em ${dB(m.dia)})?`))return;gDel(id);toast('Lançamento apagado');return gRender();}
  if(a==='estPer'){GT.per=+b.dataset.p;return gRender();}
  if(a==='fornSalva')return fornSalvar();
  if(a==='fornExc'){const f=G.it[id];if(!f)return;if(fornEntradas(f.nome).length)return toast('Tem entradas com este fornecedor: não dá para excluir');
    (window.perg?perg(`Excluir o fornecedor ${f.nome}?`,'Ele sai da lista de fornecedores.','Sim, excluir','Não',false):Promise.resolve(confirm('Excluir?'))).then(v=>{if(!v)return;gDel(id);toast('Fornecedor excluído');gRender();});return;}
  if(a==='entRelExp')return entRelExp(b.dataset.o);
  if(a==='relDiaFmt'){const c=JSON.parse(JSON.stringify(gCfg()));c.relDiaFmt=b.dataset.v;gPut(c);toast('Relatórios do dia: '+({pdf:'PDF',img:'Foto',xls:'Excel'})[c.relDiaFmt]);return gRender();}
  if(a==='estTodas'){const hj=hojeKey();GT.perEDe=b.dataset.v==='7'?somaDias(hj,-6):estPrimDia();GT.perEAte=hj;GT.pgEP=1;return gRender();}
  if(a==='histExp')return histExp(b.dataset.f);
  if(a==='medExp')return medExp(b.dataset.f);
  if(a==='msExp')return msExp(b.dataset.f);
  if(a==='estFilLimpa'){GT.tipoE=GT.prodE=GT.fornE=GT.obsE='';GT.tipoES=GT.prodES=GT.fornES=null;GT.pgEP=1;return gRender();}
  if(a==='estMs'&&typeof window.uAbrirLst==='function'){const k=b.dataset.k,ops=estMsOps(k),cur=GT[k];
    window.uAbrirLst(b,ops,new Set(Array.isArray(cur)?cur:ops.map(o=>o[0])),s=>{GT[k]=s.size===ops.length?null:ops.map(o=>o[0]).filter(v=>s.has(v));GT.pgEP=1;gMinAb.add('estRel');const lst=document.querySelector('.uLstCx');
      try{gRenderManter()}catch(e){gRender()}const nb=document.querySelector(`[data-g="estMs"][data-k="${k}"]`);if(lst&&nb)lst._alvo=nb;});return;}
  if(a==='estIrRel'){gMinAb.add('estRel');gRender();const el=document.querySelector('.gEstRel');if(el)el.scrollIntoView({behavior:'smooth',block:'start'});return;}
  if(a==='estVerMov'){gMinAb.add('estRel');gPilha.length=0;GT={t:'estoque',prodES:G.it[id]?[id]:null,tipoES:null,fornES:null};gRender();setTimeout(()=>{const el=document.querySelector('.gEstRel');if(el)el.scrollIntoView({block:'start'});},60);return;}
  if(a==='pgN'){const k=b.dataset.k;GT[k+'N']=+b.dataset.v;GT[k+'P']=1;return gRender();}
  if(a==='pgP'){if(b.disabled)return;const k=b.dataset.k,y=window.scrollY;GT[k+'P']=(GT[k+'P']||1)+(+b.dataset.n);gRender();window.scrollTo({top:y});return;}
  if(a==='perP'){GT.pgEP=GT.pgIP=1;const k=b.dataset.k,O=PER_OPS.map(o=>o[0]);let i=Math.max(0,O.indexOf(perNorm(GT[k]==null?30:GT[k])));GT[k]=O[Math.max(0,Math.min(O.length-1,i+(+b.dataset.n)))];return gRender();}
  if(a==='estPerE'){GT.perE=+b.dataset.p;return gRender();}
  if(a==='nfNova'){NF=null;NF_IMG=null;GT={t:'estNF'};gRender();window.scrollTo({top:0});return;}
  if(a==='nfOutra'){NF=null;NF_IMG=null;return gRender();}
  if(a==='nfSalva')return nfSalvar();
  if(a==='estCancela'){NF=null;NF_IMG=null;toast('Cancelado: nada foi lançado');return gVoltar();}
  if(a==='nfVer')return nfVer(b.dataset.id,b.dataset.mini);
  if(a==='estOrd'){GT.ordE=b.dataset.o;return gRender();}
  if(a==='estMinSalva'){const x=JSON.parse(JSON.stringify(G.it[id])),v=gNum(($('gEstMinIn').value||'').trim());if(v>0)x.estMin=v;else delete x.estMin;gPut(x);toast(v>0?`Estoque mínimo: ${nf(v)} kg`:'Estoque mínimo tirado');return gRender();}
  if(a==='estInsExp')return estInsExp(id,b.dataset.o);
  if(a==='estPdf'||a==='estImg'||a==='estXls')return estExp(a==='estPdf'?'pdf':a==='estImg'?'img':'xls');
  if(a==='estEdT'){GT.estEd=!GT.estEd;return gRender();}
  if(a==='estAtPdf'||a==='estAtImg'||a==='estAtXls')return estAtExp(a==='estAtPdf'?'pdf':a==='estAtImg'?'img':'xls');
  if(a==='insPrecoRm'){const i=JSON.parse(JSON.stringify(G.it[id]));i.precos=i.precos.filter(p=>p.desde!==b.dataset.d);gPut(i);return gRender();}
  if(a==='racAtiva'){const r=JSON.parse(JSON.stringify(G.it[id]));const usam=lotesAtivos().filter(l=>{const x=racaoEm(l,hojeKey());return x&&x.uid===id;}).length;
    if(!r.inativa&&usam&&!confirm(`${usam} lote(s) ainda usam esta ração. Inativar mesmo assim?`))return;r.inativa=!r.inativa;gPut(r);toast(r.inativa?'Ração inativada':'Ração reativada');return gRender();}
  if(a==='insAtiva'){const i=JSON.parse(JSON.stringify(G.it[id]));i.inativo=!i.inativo;gPut(i);toast(i.inativo?'Insumo inativado':'Insumo reativado');return gRender();}
  if(a==='apagaIns'){const i=G.it[id];if(insUsoTxt(id))return toast('Este insumo já foi usado: não pode apagar.');if(!confirm(`Deseja realmente apagar o insumo ${i.nome}?`))return;gDel(id);return gVoltar();}
  if(a==='salvaCfg')return salvaCfg();
  if(a==='senhaTurno'){const c=JSON.parse(JSON.stringify(gCfg()));c.senhaTurno=b.dataset.v==='1';gPut(c);toast(c.senhaTurno?'Senha: 1 vez de manhã e 1 vez à tarde':'Senha: pedir sempre');return gRender();}
  if(a==='salvaDiv')return salvaDiv();
  if(a==='cfgSel'){lerNotasEd();GT.cfgSel=b.dataset.k||null;gRender();window.scrollTo({top:0});return;}
  if(a==='cfgGrp'){const k=b.dataset.k;gCfgGrpAb.has(k)?gCfgGrpAb.delete(k):gCfgGrpAb.add(k);b.parentNode.classList.toggle('aberto',gCfgGrpAb.has(k));return;}
  if(a==='cfgAba'){lerNotasEd();GT.cab=b.dataset.k;gRender();window.scrollTo({top:0});return;}
  if(a==='cfgAbaP'){lerNotasEd();const O=CFG_ABAS.map(o=>o[0]);let i=Math.max(0,O.indexOf(GT.cab||O[0]));GT.cab=O[Math.max(0,Math.min(O.length-1,i+(+b.dataset.n)))];gRender();return;}
  if(a==='retroCalc')return retroCalc();
  if(a==='retroGera')return retroGera();
  if(a==='retroApaga')return retroApaga();
});
['pointerdown','pointermove'].forEach(ev=>$('gBox').addEventListener(ev,e=>{const r=e.target.closest&&e.target.closest('.gEvHit');if(r)evolMostrar(+r.dataset.ev);}));
$('gBox').addEventListener('click',e=>{const i=e.target.closest('.gDataBox input');if(i&&i.showPicker){try{i.showPicker();}catch(_){}}});
/* quantidade de tratos do curral (agora no cadastro do curral): grava e já redivide o previsto de hoje */
function aplicarNT(cu,n){if(!window.prevApi||!(n>=1))return;const t=window.mudarNTratos?mudarNTratos(cu,n,S.prev,hojeKey()):(prevApi.setNTratos(cu,n),prevApi.totalCurral(cu));if(t>0){if(!window.mudarNTratos)prevApi.distribuir(cu,t,n,S.prev);if(typeof marcarPrev==='function')marcarPrev();if(typeof render==='function')render();}}
$('gBox').addEventListener('change',e=>{const s_=e.target.closest('select[data-ntc]');if(!s_||!window.prevApi)return;if(typeof bloqueado==='function'&&bloqueado())return;
  const cu=s_.dataset.ntc,n=+s_.value;const t=window.mudarNTratos?mudarNTratos(cu,n,S.prev,hojeKey()):(prevApi.setNTratos(cu,n),prevApi.totalCurral(cu));if(t>0){if(!window.mudarNTratos)prevApi.distribuir(cu,t,n,S.prev);if(typeof marcarPrev==='function')marcarPrev();if(typeof render==='function')render();}toast(`${cu}: ${n} trato${n>1?'s':''}`);});
/* venda + sobra: médio ↔ total pela quantidade (vendidos, abatidos, outro lote e faltas); rendimento ↔ peso abatido */
/* campos de R$: ao tocar, seleciona o valor inteiro para o que for digitado substituir (digitar no fim de "R$ 370,00" virava milhões) */
document.addEventListener('focusin',e=>{const t=e.target;if(t&&t.matches&&t.matches('#gBox input.gRs,#gBox input.gD2')&&t.value){try{t.setSelectionRange(0,t.value.length);}catch(_){}}});
document.addEventListener('mouseup',e=>{const t=e.target;if(t&&t.matches&&t.matches('#gBox input.gRs,#gBox input.gD2')&&t.value&&t.selectionStart===t.selectionEnd&&t._selFeita!==true){t._selFeita=true;try{t.setSelectionRange(0,t.value.length);}catch(_){}}},true);
document.addEventListener('focusout',e=>{if(e.target)e.target._selFeita=false;});
document.addEventListener('input',e=>{const t=e.target;if(t&&t.classList&&t.classList.contains('gD2'))mascaraD2(t);},true);   /* antes dos cálculos automáticos */
function fcAuto(t){try{if(t.classList&&t.classList.contains('gRs'))mascaraRs(t);const q=s=>document.querySelector('#gBox '+s),g=s=>{const e=q(s);return e?gNum(e.value):NaN;},put=(s,v)=>{const e=q(s);if(e&&ok(v)&&v>0)vSet(e,Math.round(v*100)/100);};
  const fc=t.dataset.fc,ft=t.dataset.ft;
  if(ft){const [i,k]=ft.split('|'),c=g(`[data-ft="${i}|cab"]`);if(!(c>0))return;
    {const p=g(`[data-ft="${i}|peso"]`)>0?g(`[data-ft="${i}|peso"]`):g(`[data-ft="${i}|pesoT"]`)/c,ps=(s,v)=>{const e=q(s);if(e&&ok(v)&&v>0)e.value=rsIn(Math.round(v*100)/100);};   /* venda interna: @ viva ↔ valor total */
      const rcG=()=>{const r=g(`[data-ft="${i}|rc"]`),rv=g('[data-fc="rc"]');return r>0&&r<100?r:(rv>0&&rv<100?rv:50);},un=()=>{const e=q('[data-fc="unid"]');return e?e.value:'arroba';};
      if(k==='vi'){const um=viCalc(c,p,1,rcG(),un());if(um>0&&g(`[data-ft="${i}|vi"]`)>0)ps(`[data-ft="${i}|pr"]`,g(`[data-ft="${i}|vi"]`)/um);return;}
      if(k==='pr'){ps(`[data-ft="${i}|vi"]`,viCalc(c,p,g(`[data-ft="${i}|pr"]`),rcG(),un()));return;}
      setTimeout(()=>{const p2=g(`[data-ft="${i}|peso"]`);if(g(`[data-ft="${i}|pr"]`)>0)ps(`[data-ft="${i}|vi"]`,viCalc(c,p2,g(`[data-ft="${i}|pr"]`),rcG(),un()));},0);}
    if(k==='pesoT')put(`[data-ft="${i}|peso"]`,g(`[data-ft="${i}|pesoT"]`)/c);else if(k==='peso'||k==='cab')put(`[data-ft="${i}|pesoT"]`,c*g(`[data-ft="${i}|peso"]`));return;}
  if(!fc)return;
  if(['falta','fpeso','fpesoT'].includes(fc)){const c=g('[data-fc="falta"]');if(!(c>0))return;if(fc==='fpesoT')put('[data-fc="fpeso"]',g('[data-fc="fpesoT"]')/c);else put('[data-fc="fpesoT"]',c*g('[data-fc="fpeso"]'));return;}
  const M=Object.assign({},VENDA_K,{vt:'pesoT'}),R={};Object.keys(M).forEach(k=>R[M[k]]=k);if(!R[fc])return;
  vendaLiga(k=>q(`[data-fc="${M[k]}"]`),null,R[fc]);}catch(x){}}
/* transferir: peso médio ↔ total pela quantidade */
function trAuto(t){try{if(t.classList&&t.classList.contains('gRs'))mascaraRs(t);const id=t.id,c=fn('tCab'),put=(k,v)=>{const e=$('gf_'+k);if(e&&ok(v)&&v>0)vSet(e,Math.round(v*100)/100);};if(!(c>0))return;
  /* peso de entrada: médio ↔ total (pela quantidade) */
  if(id==='gf_tPesoER'||id==='gf_tPesoERT'){['tPesoER','tPesoERT'].forEach(k=>{const e=$('gf_'+k);if(e)delete e.dataset.auto;});}
  if(id==='gf_tPesoER'){put('tPesoERT',fn('tPesoER')*c);return;}if(id==='gf_tPesoERT'){put('tPesoER',fn('tPesoERT')/c);return;}
  if(id==='gf_tCab'&&fn('tPesoER')>0)put('tPesoERT',fn('tPesoER')*c);
  /* venda para o outro lote: mesmas contas da venda (peso vivo ↔ total, carcaça ↔ rendimento, @, preço ↔ valor total) */
  const M={cab:'tCab',vm:'tPeso',vt:'tPesoT',cm:'tCarcM',ct:'tCarcT',arr:'tArr',rc:'tRc',unid:'tUnid',preco:'tPr',vTot:'tVi'},R={};Object.keys(M).forEach(k=>R['gf_'+M[k]]=k);
  if(R[id])vendaLiga(k=>$('gf_'+M[k]),null,R[id]);}catch(e){}}
$('gBox').addEventListener('input',e=>{if(GT.t==='faltaNova'){const c=fn('nCab');if(c>0){if(e.target.id==='gf_nPeso'&&$('gf_nPesoT'))$('gf_nPesoT').value=fn('nPeso')>0?vIn(Math.round(fn('nPeso')*c*100)/100):'';if(e.target.id==='gf_nPesoT'&&$('gf_nPeso'))$('gf_nPeso').value=fn('nPesoT')>0?vIn(Math.round(fn('nPesoT')/c*100)/100):'';}fnPrevia();}if(GT.t==='transfForm'){trAuto(e.target);trPrevia();}if(GT.t==='fechaForm'){fcAuto(e.target);fcLer();fcPrevia();}});
$('gBox').addEventListener('change',e=>{if(GT.t==='fechaForm'){fcLer();fcPrevia();}});
/* animais faltantes (saída/venda e apartação): peso médio ↔ peso total pela quantidade que faltou */
$('gBox').addEventListener('input',e=>{const m=/^(gf_v|gAp)(falta|fpeso|fpesoT)$/.exec(e.target&&e.target.id||'');if(!m)return;const P=m[1],el=k=>document.getElementById(P+k),c=gNum((el('falta')||{}).value);if(!(c>0))return;
  const put=(k,v)=>{const x=el(k);if(x&&ok(v)&&v>0)vSet(x,Math.round(v*100)/100);};
  if(m[2]==='fpesoT'){const t=gNum(el('fpesoT').value);if(t>0)put('fpeso',t/c);}else{const pm=gNum((el('fpeso')||{}).value);if(pm>0)put('fpesoT',pm*c);}});
$('gBox').addEventListener('change',e=>{if(e.target.id==='gf_simLote'&&GT.t==='simul'){GT.id=e.target.value;GT.pre=0;gRender();}if(e.target.id==='gf_tpV')tpVAplica();if(e.target.id==='gf_simTpV'&&GT.t==='simul'){GT.tpV=e.target.value;simLer();const c=$('gf_simVRc');if(c)c.closest('.gCampo').hidden=GT.tpV==='vivo';}});
function hSet(k,v){if(k==='per')GT.per=+v;else if(k==='tip')GT.fTip=v;else if(k==='loc'){GT.fl=v;GT.fc='';}else GT.fc=v;}
$('gBox').addEventListener('change',e=>{if(e.target&&e.target.id==='gf_enTipo'){GT.enTipo=e.target.value;gRender();return;}});
$('gBox').addEventListener('input',e=>{if(e.target&&(e.target.id==='gf_cab'||e.target.id==='gf_dia')&&$('gEntProp'))entPropPrevia();});
document.addEventListener('change',e=>{if(e.target&&e.target.id==='gf_dia'&&$('gEntProp'))entPropPrevia();});
$('gBox').addEventListener('change',e=>{if(GT.t==='faltRel'&&['gFrIni','gFrFim','gFrSit'].includes(e.target.id)){GT.fF=Object.assign(GT.fF||{},{ini:$('gFrIni').value,fim:$('gFrFim').value,sit:$('gFrSit').value});gRender();return;}if(GT.nova&&e.target.id==='gf_saSel'){const v=e.target.value;GT={t:v?GT.ft:'saiSel',ft:GT.ft,o:GT.o,tp:GT.tp,id:v||null,nova:1,raiz:'saidas'};gRender();return;}if(GT.nova&&e.target.id==='gf_saTp'){GT.tp=e.target.value||null;if(GT.t==='transfForm'&&$('gf_tTipo')&&GT.tp){$('gf_tTipo').value=GT.tp;$('gf_tTipo').dispatchEvent(new Event('change',{bubbles:true}));trPrevia();return;}gRender();return;}if(GT.t==='entNova'&&e.target.id==='gf_enSel'){GT.sel=e.target.value;GT.arq='';GT.id=null;gRender();}if(GT.t==='entNova'&&e.target.id==='gf_enArq'){GT.arq=e.target.value;GT.id=null;gRender();}});
$('gBox').addEventListener('change',e=>{const q=e.target.dataset&&e.target.dataset.hdt;if((GT.t==='entradas'||GT.t==='saidas')&&q&&e.target.value){if(q==='ini')GT.dIni=e.target.value;else GT.dFim=e.target.value;const y=window.scrollY;gRender();window.scrollTo({top:y});}});
$('gBox').addEventListener('change',e=>{const u=e.target.dataset&&e.target.dataset.arqchk;if(!u||GT.t!=='lotes')return;if(e.target.checked)gArqDesm.delete(u);else gArqDesm.add(u);const y=window.scrollY;gRender();window.scrollTo({top:y});});
$('gBox').addEventListener('change',e=>{const k=e.target.dataset&&e.target.dataset.arqdt;if(!k||GT.t!=='lotes')return;if(k==='ini')gArqIni=e.target.value||'';else gArqFim=e.target.value||'';const y=window.scrollY;gRender();window.scrollTo({top:y});});
$('gBox').addEventListener('toggle',e=>{if(e.target.matches&&e.target.matches('details[data-evol]'))GT.evolAb=e.target.open;if(e.target.matches&&e.target.matches('details[data-hist]'))GT.histAb=e.target.open;if(e.target.matches&&e.target.matches('details[data-resab]'))GT.resAb=e.target.open;if(e.target.matches&&e.target.matches('details[data-simab]')){GT.simAb=e.target.open;if(e.target.open)calcSimul();}},true);   // Evolução do consumo: abre fechado; lembra só enquanto estiver no lote
$('gBox').addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('[data-g="cmpFixar"]'))e.preventDefault();});   // não tira o foco do preço: o toque no botão não se perde no recálculo
$('gBox').addEventListener('keydown',e=>{if((e.target.id==='gf_cmpPr'||e.target.id==='gf_cmpRc')&&e.key==='Enter'){e.preventDefault();e.target.blur();}});   // Enter recalcula
$('gBox').addEventListener('change',e=>{if(e.target.id==='gf_cmpRc'&&(GT.t==='rel'||GT.t==='lote')){const v=gNum(e.target.value);GT.cmpRc=v>0&&v<100?v:50;const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(e.target.id==='gf_cmpPr'&&(GT.t==='rel'||GT.t==='lote')){GT.cmpPr=gNum(e.target.value)||0;if(GT.cmpPr>0)GT.cmp='dig';const y=window.scrollY;gRender();window.scrollTo({top:y});return;}});
$('gBox').addEventListener('change',e=>{const k=e.target.dataset&&e.target.dataset.hsel;if((GT.t==='entradas'||GT.t==='saidas')&&k){hSet(k,e.target.value);const y=window.scrollY;gRender();window.scrollTo({top:y});}});
$('gBox').addEventListener('change',e=>{if(GT.t==='transfForm')trPrevia();if(GT.t==='achouForm'&&e.target.id==='gf_aDest'&&$('gAchNovo'))$('gAchNovo').hidden=e.target.value!=='__novo';});
$('gBox').addEventListener('input',e=>{if(GT.t==='apartForm'&&e.target.matches&&(e.target.matches('[data-ap]')||/^gAp(falta|fpeso|fpesoT)$/.test(e.target.id))){apLer();apPrevia();}});
$('gBox').addEventListener('input',e=>{
  if(e.target.matches('[data-div]')){const n=e.target.dataset.div,v=[...document.querySelectorAll(`#gBox [data-div="${n}"]`)].map(i=>gNum(i.value)||0),t=v.reduce((a,b)=>a+b,0),el=document.querySelector(`#gBox [data-divsoma="${n}"]`);if(el){el.textContent=nf(t,1)+'%';el.classList.toggle('bad',Math.abs(t-100)>0.5);}}
  const t=e.target;
  if(t.classList.contains('gRs'))mascaraRs(t);
  if(GT.t==='racForm'&&(t.matches('[data-rp]')||t.matches('[data-rn]')||t.id==='gVag')){if(t.matches('[data-rp]'))GT.racModo='ms';else if(t.matches('[data-rn]'))GT.racModo='mn';calcRacao();}
  if((GT.t==='rel'||GT.t==='lote')&&/^gf_s(Peso|Rc|Preco)$/.test(t.id))calcSimul();
  if(GT.t==='simul'&&/^gf_(sim(CPr|CRc|VPeso|VPr|VRc|Cab|PE|Dias|Diaria|Out|Nome|Gmd)|imp|impP|impOn)$/.test(t.id)){GT.simQ=t.id.slice(3);simLer();GT.simQ='';}
  if(GT.t==='pesForm'&&(t.id==='gf_peso'||t.id==='gf_dia'))calcPes();
  if((GT.t==='entForm'||(GT.t==='entNova'&&GT.sel!=='__novo'&&GT.id))&&/^gf_(cab|peso|pesoT|dia|prA|rcE|rs)$/.test(t.id))calcEnt(t.id.slice(3));
  if((GT.t==='loteForm'||(GT.t==='entNova'&&GT.sel==='__novo'))&&/^gf_(cab|peso|pesoC|unid|preco|rcC|outros|vTotC)$/.test(t.id))lfCalc(t.id.slice(3));
  if((GT.t==='loteForm'||(GT.t==='entNova'&&GT.sel==='__novo'))&&/^gf_(gmd|diasPrev|alvo|peso|pesoC)$/.test(t.id))lfTri(t.id.slice(3));
  if(GT.t==='saiForm'&&/^gf_(cab|peso|pesoVT|carcT|carcM|arrT|rc|unid|preco|vTot|desc|descV|imp|impP|impOn)$/.test(t.id))calcSai(t.id.slice(3));
  if(GT.t==='saiForm'&&t.closest&&t.closest('#gConjBox'))return conjAtual();
  if(GT.t==='saiForm'&&GT.o!=='morte')vdPrevia();
});
$('gBox').addEventListener('change',e=>{if(GT.t==='saiForm'&&e.target.matches&&e.target.matches('#gConjBox input[data-conj]'))conjAtual();});
/* leitura de cocho: % IMS digitado → calcula na hora o trato do dia (kg de matéria natural) e põe no campo kg */
/* kg digitado → mostra na hora o % de IMS (e vale como leitura mesmo sem nota) */
$('gBox').addEventListener('input',e=>{const t=e.target;if(!t.matches||!t.matches('input[data-kg]'))return;const c=t.dataset.kg,dia=GT.dia||hojeKey(),kg=gNum(t.value);GT.sel=GT.sel||{};
  const pi=t.closest('.gCoNovo')&&t.closest('.gCoNovo').querySelector('input[data-ims]'),lt=G.it[idLeit(dia,c)],n0=GT.sel[c]?GT.sel[c].n:(lt&&!lt.del?lt.nota:null);
  const q=kg>0&&window.gImsDe?gImsDe(c,dia,kg):null,qr=q?Math.round(q*100)/100:null;if(pi){pi.value=qr?nf(qr,2):'';pi.placeholder='%';}
  const nb=kg>0?notaPerto(t.closest('.gCocho'),kg):null;GT.sel[c]={n:nb!=null?nb:n0,ims:(nb!=null?nb:n0)==null?qr:null,kg:kg>0?kg:null};});
/* v525: % livre (quadrado depois do +4 / −4): em cima aumenta, embaixo diminui; mostra o kg na hora e o gráfico ao fechar o teclado */
$('gBox').addEventListener('input',e=>{const t=e.target;if(!t.matches||!t.matches('input[data-tecg="pmais"],input[data-tecg="pmenos"]'))return;const c=t.dataset.pc,sg=t.dataset.tecg==='pmais'?1:-1,dia=GT.dia||hojeKey();
  const card=t.closest('.gCocho'),dig=String(t.value||'').replace(/\D/g,''),v=dig?+dig:null;GT.sel=GT.sel||{};
  card&&card.querySelectorAll(`input[data-tecg="${sg>0?'pmenos':'pmais'}"]`).forEach(o=>{o.value='';o.closest('.gPLiv')&&o.closest('.gPLiv').classList.remove('sel')});
  card&&card.querySelectorAll('.gNotas [data-g="nota"].sel').forEach(b=>b.classList.remove('sel'));
  t.value=v!=null?(sg>0?'+':'−')+v:'';t.closest('.gPLiv')&&t.closest('.gPLiv').classList.toggle('sel',v!=null);
  if(v==null){GT.sel[c]={n:null};return;}const p=sg*v;GT.sel[c]={n:null,pp:p};
  const base=card?+card.dataset.base:0,kgI=card&&card.querySelector('input[data-kg]');if(base>0&&kgI){const kg=arred(base*(1+p/100),gCfg().arred,p<0?-1:1);kgI.value=kg;const pi=card.querySelector('input[data-ims]');if(pi){pi.value='';const q=window.gImsDe?gImsDe(c,dia,kg):null;pi.placeholder=q?nf(q,2):'%';}}});
$('gBox').addEventListener('change',e=>{const t=e.target;if(!t.matches||!t.matches('input[data-tecg="pmais"],input[data-tecg="pmenos"]'))return;const y=window.scrollY;gRender();window.scrollTo({top:y});});
/* v553: digitando o kg/dia ou o % IMS, o gráfico dos 7 dias já mostra o previsto do dia (sem esperar o OK) */
let coGrafTm=null;
$('gBox').addEventListener('input',e=>{const t=e.target;if(!t.matches||!t.matches('.gCoNovo input[data-kg],.gCoNovo input[data-ims],input[data-tecg="pmais"],input[data-tecg="pmenos"]'))return;const card=t.closest('.gCocho');if(!card)return;const c=card.dataset.c;
  clearTimeout(coGrafTm);coGrafTm=setTimeout(()=>{try{const k0=card.querySelector('input[data-kg]'),i0=card.querySelector('input[data-ims]'),vk=k0?k0.value:'',vi=i0?i0.value:'',pi=i0?i0.placeholder:'';
    const novo=document.querySelector(`#gBox .gCocho[data-c="${CSS.escape(c)}"]`);if(!novo)return;const y=window.scrollY;gRender();window.scrollTo({top:y});
    const cd=document.querySelector(`#gBox .gCocho[data-c="${CSS.escape(c)}"]`);if(!cd)return;const k1=cd.querySelector('input[data-kg]'),i1=cd.querySelector('input[data-ims]');
    if(k1)k1.value=vk;if(i1){i1.value=vi;if(!vi&&pi)i1.placeholder=pi;}
    if(typeof tecGen!=='undefined'&&tecGen&&typeof tgCampo==='function'){const el=tgCampo();if(el)el.classList.add('sel');}}catch(x){}},150);});
/* digitou o kg/dia ou o % IMS: marca sozinha a nota que dá o valor mais próximo (a partir da base do curral) */
function notaPerto(card,kg){if(!card||!(kg>0))return null;const base=+card.dataset.base;if(!(base>0))return null;let best=null;
  gCfg().notas.forEach(o=>{const v=base*(1+o.p/100);if(!best||Math.abs(v-kg)<Math.abs(best.v-kg))best={n:o.n,v};});
  card.querySelectorAll('.gNotas [data-g="nota"]').forEach(b=>b.classList.toggle('sel',best&&+b.dataset.n===best.n));
  card.querySelectorAll('.gU3.sel').forEach(b=>b.classList.remove('sel'));return best?best.n:null;}
$('gBox').addEventListener('input',e=>{const t=e.target;if(!t.matches||!t.matches('input[data-ims]'))return;const c=t.dataset.ims,p=gNum(t.value),dia=GT.dia||hojeKey();
  const card=t.closest('.gCocho'),kgI=card&&card.querySelector('input[data-kg]'),info=card&&card.querySelector('[data-imsinfo]');GT.sel=GT.sel||{};
  const lt=G.it[idLeit(dia,c)],n0=GT.sel[c]?GT.sel[c].n:(lt&&!lt.del?lt.nota:null);
  if(!(p>0)){GT.sel[c]={n:n0,ims:null};if(info)info.textContent='';return;}
  const kg=window.gMnIms?gMnIms(c,p,dia):null;if(kg==null){if(info)info.textContent='sem lote/ração';return;}
  const v=arred(kg,gCfg().arred);if(kgI)kgI.value=v;if(info)info.textContent='→ '+nf(v)+' kg';const nb=notaPerto(card,v);GT.sel[c]={n:nb!=null?nb:n0,ims:p,kg:v};});
$('gBox').addEventListener('change',e=>{
  const t=e.target;
  if(GT.t==='racForm'&&t.matches('[data-ri]'))calcRacao();
  if(t.id==='gf_emov'&&GT.t==='estForm'){const h=document.querySelector('#gBox section h2');if(h)h.textContent=(GT.id?'Editar ':'')+{ent:'Entrada no estoque',sai:'Saída manual do estoque',inv:'Contagem do estoque'}[t.value];}
  if(t.matches&&t.matches('select[data-cfgsel]')){lerNotasEd();GT.cab=t.value;return gRender();}
  if(t.matches&&t.matches('select[data-estf]')){GT[t.dataset.estf]=t.value;GT.pgEP=1;return gRender();}
  if(['gf_perF','gf_tipoF','gf_prodF','gf_fornF'].includes(t.id)){const k={gf_perF:'perE',gf_tipoF:'tipoE',gf_prodF:'prodE',gf_fornF:'fornE'}[t.id];const v=k==='perE'?+t.value:t.value.trim();if(GT[k]===v)return;GT[k]=v;GT.pgEP=1;gMinAb.add('estRel');return gRender();}
  if(t.id==='gf_grafLocF'){gLocG=t.value;return gRender();}
  if(t.matches&&t.matches('input[data-grafde]')){const fim=t.max||hojeKey();if(!t.value)return;gGrafN=Math.max(2,Math.min(90,difDias(t.value,fim)+1));return gRender();}
  if(t.matches&&t.matches('select[data-grafsel]')){gLocG=t.value;return gRender();}
  if(t.id==='gf_rForn'||t.id==='gf_rIns'){GT[t.id==='gf_rForn'?'rForn':'rIns']=t.value;GT.pgRP=1;return gRender();}
  if(t.matches&&t.matches('select[data-persel]')){GT.pgEP=GT.pgIP=GT.pgRP=1;GT[t.dataset.persel]=+t.value;return gRender();}
  if(t.matches&&t.matches('input[data-perd]')){if(t.value){GT[t.dataset.perd]=t.value;}return gRender();}
  if(t.matches&&t.matches('select[data-locsel]')&&LOC_SET[t.dataset.locsel]){LOC_SET[t.dataset.locsel](t.value);const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(t.matches&&t.matches('select[data-lotcsel]')){gLotCur=t.value;return gRender();}
  if(t.matches&&t.matches('select[data-resfsel]')){gResFil=t.value;return gRender();}
  if(t.matches&&t.matches('select[data-lotlsel]')){gLoc=t.value;return gRender();}
  if(t.matches&&t.matches('select[data-reslsel]')){gResLoc=t.value;return gRender();}
  if(t.matches&&t.matches('select[data-colsel]')){document.querySelectorAll('#gBox .gCocho').forEach(el=>{const i=el.querySelector('input[data-kg]'),c=el.dataset.c;if(i&&GT.sel&&GT.sel[c]&&i.value)GT.sel[c].kg=gNum(i.value);});GT.coLoc=t.value;return gRender();}
  if(t.id==='gCbDia'){GT.cbDia=t.value||hojeKey();const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(t.id==='gCoDia'){GT.sel={};GT.base={};GT.dia=t.value||hojeKey();gRenderCom({dia:GT.dia});}
  if(t.id==='gDiaDia'){gRenderCom({dia:t.value||hojeKey()});}
  if(t.id==='gRelDia'){gRenderCom({dia:t.value||hojeKey()});}
  if(t.id==='gRelUm'){if(!t.value)return;GT.faltTodos=false;GT.rUm=true;GT.rIni=GT.rFim=t.value;relVerCache={k:'',h:''};return gRender();}
  if(t.id==='gRelIni'||t.id==='gRelFim'){if(!t.value)return;GT.faltTodos=false;GT.rUm=false;GT[t.id==='gRelIni'?'rIni':'rFim']=t.value;relVerCache={k:'',h:''};return gRender();}
  if(t.id==='gResDia'){gRenderCom({dia:t.value||hojeKey()});}
  if(t.id==='gRefDia'||t.id==='gGrafDia'){gRenderCom({dia:t.value||hojeKey()});}
  if(GT.t==='apartForm'&&(t.matches('[data-ap]')||/^gAp/.test(t.id))){apLer();apPrevia();}
  if(t.id==='gf_comp'){const n=$('gCprNovo');if(n){n.hidden=t.value!=='__novo';if(!n.hidden)$('gf_cprNome').focus();}}
  if(t.id==='gMsDe'||t.id==='gMsAte'){let a=$('gMsDe').value,b=$('gMsAte').value;if(a&&b&&a>b)[a,b]=[b,a];GT.msF=Object.assign(GT.msF||{},{de:a,ate:b});return gRender();}
  if(t.matches&&t.matches('select[data-msfsel]')){GT.msF=Object.assign(GT.msF||{},{ins:t.value});return gRender();}
  if(t.id==='gPsIni'||t.id==='gPsFim'){let a=$('gPsIni').value,b=$('gPsFim').value;if(a&&b&&a>b)[a,b]=[b,a];GT.pF=Object.assign(GT.pF||{},{ini:a,fim:b});return gRender();}
  if(t.matches&&t.matches('select[data-pssel]')){GT.pF=Object.assign(GT.pF||{},{[t.dataset.pssel]:t.value});return gRender();}
  if(['gVenIni','gVenFim','gVenCpr','gVenPor'].includes(t.id)){let a=$('gVenIni').value,b=$('gVenFim').value;if(a&&b&&a>b)[a,b]=[b,a];gRenderCom({ini:a,fim:b,cpr:$('gVenCpr').value,por:$('gVenPor').value});}
  if(t.id==='gPerIni'||t.id==='gPerFim'){let a=$('gPerIni').value,b=$('gPerFim').value;if(a&&b&&a>b)[a,b]=[b,a];gRenderCom({ini:a,fim:b});}
  const novaBase=(c,o)=>{GT.base=GT.base||{};GT.base[c]=o;if(GT.sel&&GT.sel[c])delete GT.sel[c].kg;setTimeout(gRender,0);};
  if(t.matches('select[data-bm]')){const c=t.dataset.bm,m=t.value;if(m==='ontem'){novaBase(c,{m:'ontem'});return;}
    novaBase(c,{m,d:m==='dia'?somaDias(GT.dia||hojeKey(),-2):null,kg:null});return;}
  if(t.matches('input[data-bd]')){const c=t.dataset.bd;novaBase(c,{m:'dia',d:t.value||null});return;}
  if(t.matches('input[data-bk]')){const c=t.dataset.bk;novaBase(c,{m:'kg',kg:gNum(t.value)});return;}
  if(t.matches('input[data-kg]')){const c=t.dataset.kg;GT.sel=GT.sel||{};const lt=G.it[idLeit(GT.dia,c)];
    const n=GT.sel[c]?GT.sel[c].n:(lt&&!lt.del?lt.nota:null),im=GT.sel[c]?GT.sel[c].ims:(lt&&!lt.del?lt.ims:null);const zero=t.value.trim()!==''&&gNum(t.value)===0;
    if(zero)toast(`${c}: com 0 kg fica sem trato neste dia — toque em salvar`);else if(t.value&&n==null&&!(im>0))toast('Sem lote/ração no curral para calcular o % de IMS — marque a nota');GT.sel[c]={n:zero?null:n,ims:zero?null:im,kg:gNum(t.value),zero};}
});
function gRenderCom(o){Object.assign(GT,o);gRender();}


/* ---------- menu: Gestão (Resumo, Lotes, Cocho, Relatórios, Rações, Insumos, Config.) ---------- */
$('tabGrpGest').addEventListener('click',()=>tocarGrupo('gest'));
$('subGest').addEventListener('click',e=>{const b=e.target.closest('button[data-gt]');if(b){gCurAb.clear();gRaiz(b.dataset.gt);}});   // voltou pelo menu: os grupos dos Currais abrem fechados (indo para uma tela de dentro e voltando, ficam como estavam)
window.gAoAbrir=()=>{gRender();if(navigator.onLine)gSync(true).catch(()=>{});};
/* nome do curral mudou no Previsto: o lote passa a usar o nome novo a partir de hoje */
window.gRenomearCurral=(de,para)=>{const hj=hojeKey();gTodos('lote').forEach(l=>{if(ativo(l)&&curralEm(l,hj)===de){const x=JSON.parse(JSON.stringify(l));setHist(x.curr,hj,{c:para});gPut(x);}});setTimeout(()=>{try{migrarRenomes();}catch(e){}},300);};

/* valores nos quadros sempre numa linha só: se não couber, diminui a letra até caber */
function encaixarValores(){document.querySelectorAll('.stat b,.res b,.gLoteNums b,.gMini3 b,.gHero b,#cBox .cbCur b,#acBox .cbCur b').forEach(b=>{if(!b.offsetParent)return;b.style.fontSize='';
  let f=parseFloat(getComputedStyle(b).fontSize),n=0;if(b.scrollWidth>b.clientWidth+1&&b.clientWidth>0){f=Math.max(9,Math.floor(f*b.clientWidth/b.scrollWidth*2)/2);b.style.fontSize=f+'px';}
  while(b.scrollWidth>b.clientWidth+1&&f>9&&n<20){f-=0.5;b.style.fontSize=f+'px';n++;}});}
let encTimer=null;new MutationObserver(()=>{clearTimeout(encTimer);encTimer=setTimeout(encaixarValores,30);}).observe(document.querySelector('.wrap'),{childList:true,subtree:true,characterData:true});
window.addEventListener('resize',()=>{clearTimeout(encTimer);encTimer=setTimeout(encaixarValores,100);});

/* =====================================================================================
   CARREGAR (batida do vagão): mesmo jeito do Tratar, ao contrário — a balança SOBE a cada produto
   ===================================================================================== */
const CK='confinamento-carga-v1';
let CG={};try{CG=JSON.parse(localStorage.getItem(CK))||{};}catch(e){CG={};}
/* batida ainda não iniciada: sempre começa limpa (abriu o app, entrou no Carregar, voltou depois de um tempo fora, ou tocou em Cancelar).
   Batida já iniciada (CG.ativa) continua guardada. */
function cLimparSetup(){if(CG.ativa)return;const keep={ativa:null,verDia:CG.verDia};CG=Object.assign({},keep,{passo:1,local:null,rac:null,trato:null,tAuto:false,avulso:false,juntos:[],juntoAberto:false,total:0,totalDe:null,ordem:null,ja:{},sobModo:'rac',sobRac:null,sobKg:0,ordAberto:false,jaAberto:false,man:{},manAberto:false});try{localStorage.setItem(CK,JSON.stringify(CG));}catch(e){}}
cLimparSetup();
{let saiu=0;document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saiu=Date.now();else if(saiu&&Date.now()-saiu>600000&&!CG.ativa){cLimparSetup();try{cRender();}catch(e){}}});}
const cSave=()=>{try{localStorage.setItem(CK,JSON.stringify(CG));}catch(e){}if(typeof agendarAoVivo==='function')agendarAoVivo();};
/* acompanhamento ao vivo do Carregar */
window.cEstadoAoVivo=auto=>{const B=CG.ativa,base={modo:'carga',origem:auto?'auto':'manual',dia:hojeKey()};
  if(!B)return Object.assign(base,{trato:+CG.trato||1,semBatida:true});
  const it=B.itens[B.atual]||{},pesoAgora=auto&&window.AUTO&&AUTO.peso!=null?Math.round(AUTO.peso):null;
  const fim=ok(it.real)?it.fim:(auto?pesoAgora:it.fim);
  return Object.assign(base,{dia:B.dia,trato:B.trato,rac:B.racNome,prod:it.nome||'',iProd:B.atual+1,nProd:B.itens.length,prev:ok(it.prev)?it.prev:null,
    ini:ok(it.ini)?it.ini:'',fim:ok(fim)?fim:'',feitos:B.itens.filter(x=>ok(x.real)).length,
    its:B.itens.map(x=>[x.nome,+x.prev||0,ok(x.real)?Math.round(x.real):null]),tela:auto&&window.telaAuto&&$('viewAutoC')&&!$('viewAutoC').hidden?telaAuto('ac'):null,ts0:B.ts0||0,bat:JSON.parse(JSON.stringify(Object.assign({},B,{escolha:false}))),deAp:B.deAp||'',contTs:B.contTs||0,carregado:B.itens.reduce((a,x)=>a+(ok(x.real)?x.real:0),0),totalPrev:B.itens.reduce((a,x)=>a+(+x.prev||0),0)});};
let cTec=null,cBuf='';
/* currais do trato que usam a ração (pelo lote) e o total previsto deles */
/* previsto de cada trato da batida (o que ela vai levar), sem os currais desmarcados */
function cPrevTr(){const out={};if(CG.avulso||!CG.trato)return out;const ds=CG.desm||[],trs=[+CG.trato].concat(CG.juntos||[]).map(Number);trs.forEach(k=>{out[k]=sugestaoCarga(k,CG.rac,CG.local,trs).cs.filter(c=>!ds.includes(c)).reduce((a,c)=>a+prevCargaC(c,k,trs),0);});return out;}
function hhmm(ts){return ts?new Date(+ts).toTimeString().slice(0,5):'';}
/* v568: carregamento do ÚLTIMO trato do curral soma tudo o que ainda falta fornecer no dia (ex.: fez T1 e T2 e foi direto para o T4:
   o T4 carrega o T3 que ficou para trás). Se o último vai junto com um trato de antes (Juntos), o de antes não conta de novo. */
let _pcRegs={k:'',m:null};
function regsHojeCurral(c){const hj=hojeKey(),H=typeof HIST!=='undefined'?HIST:[],k=hj+'|'+H.length+'|'+(H.length?(H[H.length-1].uid||''):'');
  if(_pcRegs.k!==k){const m=new Map();H.forEach(r=>{if(r.dia!==hj)return;if(!m.has(r.curral))m.set(r.curral,[]);m.get(r.curral).push(r);});_pcRegs={k,m};}
  return _pcRegs.m.get(c)||[];}
function prevCargaC(c,k,trs){const m=(S.prev||{})[String(k)]||{},base=typeof m[c]==='number'?m[c]:0;
  try{if(typeof ksDoDia!=='function'||typeof prevDiaCurral!=='function')return base;const ks=ksDoDia(c,S.prev);if(ks.length<2)return base;const ult=ks[ks.length-1];
    if(+k!==ult)return Array.isArray(trs)&&trs.map(Number).includes(ult)?0:base;
    const R=regsHojeCurral(c),pend=ks.filter(j=>j!==ult&&!R.some(r=>+r.trato===j));if(!pend.length)return base;
    const tot=prevDiaCurral(c,S.prev,hojeKey(),R),fo=R.filter(r=>+r.trato!==ult).reduce((a,r)=>a+(+r.forn||0),0);
    return ok(tot)?Math.max(base,Math.round(tot-fo)):base;}catch(e){return base;}}
window.prevCargaC=prevCargaC;
function sugestaoCarga(trato,racId,loc,trs){const hj=hojeKey(),m0=(S.prev||{})[String(trato)]||{},cs=[];let tot=0;const m={};
  gTodos('lote').filter(l=>cabPres(l,hj)>0).forEach(l=>{const r=racaoEm(l,hj),c=curralEm(l,hj);if(r&&r.uid===racId&&(!loc||linhaDe(c)===loc)&&(typeof curralAtivo!=='function'||curralAtivo(c))&&(m[c]=prevCargaC(c,trato,trs))>0&&!(window.prevRegistro&&prevRegistro(c,m[c])===0)&&!cs.includes(c)){cs.push(c);tot+=m[c];}   /* v558: curral sem leitura de cocho hoje não entra na carga */});
  return {cs:cs.sort(alfa),tot};}
function itensCarga(racId,total){const r=G.it[racId];const cp=r&&!r.del?compRacao(r,hojeKey()):null;if(!cp)return [];
  let resto=Math.round(total);return ordenarRac(r,cp.itens,i=>i.ins?i.ins.uid:'').map((i,k,a)=>{const kg=k===a.length-1?resto:Math.round(total*i.pMN/100);resto-=kg;return {ins:i.ins?i.ins.uid:'',nome:i.nome,pMN:i.pMN,prev:kg,ini:null,fim:null,real:null};});}
const cAtiva=()=>CG.ativa||null;
/* a mesma batida aparece no Carregar manual (#cBox) e no Carregar da Automação (#acBox) */
const cAuto=()=>!!($('viewAutoC')&&!$('viewAutoC').hidden);
const cCaixa=()=>$(cAuto()?'acBox':'cBox');
/* tocou em Confinamento ou Pasto no Carregar: já traz o previsto da nuvem (leitura de cocho de outro aparelho).
   Total ainda igual ao sugerido: troca sozinho. Total mexido na mão: pergunta antes de trocar. */
async function cPrevAoEscolher(loc){if(typeof prevAtualizarAgora!=='function'||CG.ativa)return;
  const sug=()=>{const t=CG.total,ta=CG.totalAuto;let v=null;try{if(CG.trato&&!CG.avulso){cExpAplicar();v=+CG.total||0;}}catch(e){}CG.total=t;CG.totalAuto=ta;return v;};
  const sAntes=sug();const r=await prevAtualizarAgora();if(!r.mudou||CG.ativa||CG.local!==loc)return;
  const sNovo=sug(),tU=+CG.total||0;
  if(sNovo==null||sAntes==null||Math.round(sNovo)===Math.round(sAntes)){cRender();return toast('✓ Previsto atualizado pela leitura de cocho');}
  if(Math.round(tU)===Math.round(sAntes)){CG.total=sNovo;CG.totalAuto=sNovo;cSave();cRender();return toast(`✓ Previsto atualizado pela leitura de cocho: ${nf(sAntes)} → ${nf(sNovo)} kg`);}
  if(await confirmaVermelho('O previsto mudou',`A leitura de cocho mudou o previsto: era ${nf(sAntes)} kg, agora é ${nf(sNovo)} kg. O total que está na tela (${nf(tU)} kg) foi mudado na mão.`,`Usar o novo (${nf(sNovo)} kg)`,'Manter o que está',true)){if(CG.ativa)return;CG.total=sNovo;}CG.totalAuto=sNovo;cSave();cRender();}
function cRender(){const y0=window.scrollY;try{cRender0();}finally{if(Math.abs(window.scrollY-y0)>1)window.scrollTo(0,y0);}}  /* redesenha sem a tela pular */
function cRender0(){const auto=cAuto(),b=$(auto?'acBox':'cBox'),o=$(auto?'cBox':'acBox');if(!b)return;if(o)o.innerHTML='';
  {const ts=cTotSync();if(ts&&ts.auto)setTimeout(()=>toast(`✓ Previsto atualizado pela leitura de cocho: ${nf(ts.antes)} → ${nf(ts.novo)} kg`),0);}
  /* outro aparelho com batida aberta: primeiro só ela + "Abrir novo carregamento"; ao abrir novo, recolhe numa faixa em cima */
  const rem=cAtiva()?'':cRemHTML(),remSo=!!rem&&!(window.REMNOVO&&REMNOVO.c);
  if(remSo){b.innerHTML=rem+'<button type="button" class="primary remNovoBt" data-remnovo="c">＋ Abrir novo carregamento</button>'+cBatidasHoje();return;}
  const faixa=rem?'<button type="button" class="remFaixa" data-remver="c">🔄 Carregamento em aberto em outro aparelho <b>ver ▼</b></button>':'';
  if(auto&&window.acTela){b.innerHTML=faixa+acTela(cAtiva()?null:cTelaNova(),cAtiva()?'':NOTA_BAT)+(cAtiva()?C_NOVA:'')+cBatidasHoje();if(window.acDepois)acDepois();return;}
  b.innerHTML=faixa+(cAtiva()?cTelaBatida()+C_NOVA:cTelaNova())+(cAtiva()?'':NOTA_BAT)+cBatidasHoje();}
const C_NOVA=''; /* sem "Abrir nova batida": abre uma, finaliza (ou cancela) e só então começa outra */
/* ---------- continuar em outro aparelho: batida aberta em outro celular/tablet (acabou bateria, travou) ---------- */
let cRem=[];
const cRemOk=(d,todos)=>d&&d.modo==='carga'&&d.bat&&d.bat.itens&&d.ap!==S.aparelho&&d.idade<4*3600e3
  &&!todos.some(e=>e.ap!==d.ap&&e.deAp===d.ap&&e.bat&&e.bat.ts0===d.bat.ts0);
async function cBuscarRemoto(){try{if(modoVer||!navigator.onLine||!apiUrl()||cAtiva())return;
  const j=await (await fetch(apiUrl()+'?acao=aovivo',{cache:'no-store'})).json();if(!j||!j.ok)return;
  const agora=+j.agora||Date.now(),L=Object.entries(j.dados||{}).map(([ap,d])=>Object.assign({ap},d,{idade:agora-(+d.tsServ||0)}));
  const novo=L.filter(d=>cRemOk(d,L)).sort((a,b)=>a.idade-b.idade),mud=JSON.stringify(novo.map(d=>[d.ap,d.bat.ts0,Math.round(d.idade/10000)]))!==JSON.stringify(cRem.map(d=>[d.ap,d.bat.ts0,Math.round(d.idade/10000)]));
  cRem=novo;if(mud&&!cAtiva()&&['carga','autoc'].includes(window.abaAtual))cRender();}catch(e){}}
window.cBuscarRemoto=cBuscarRemoto;
setInterval(()=>{if(!modoVer&&['carga','autoc'].includes(window.abaAtual)&&!cAtiva()&&document.visibilityState==='visible')cBuscarRemoto();},8000);
function cRemHTML(){if(!cRem.length)return '';
  return `<section class="panel contRem"><h2>🔄 Carregamento em aberto em outro aparelho</h2>${cRem.map(d=>{const B=d.bat,f=B.itens.filter(x=>ok(x.real)).length,kg=B.itens.reduce((a,x)=>a+(ok(x.real)?x.real:0),0),s=Math.round(d.idade/1000);
    return `<div class="contIt"><b>${B.avulso?'Avulso':'Trato '+esc((B.tratos||[B.trato]).join('+'))} · ${esc(B.racNome||'')}${B.local?' · '+(B.local==='C'?'Confinamento':'Pasto'):''}</b>
      <span>${f} de ${B.itens.length} produtos · ${nf(kg)} de ${nf(B.total)} kg · ${s<20?'🟢 aparelho ativo agora':'parou há '+(s<60?s+' s':Math.round(s/60)+' min')}</span>
      <button class="primary" data-c="contRem" data-ap="${esc(d.ap)}">▶ Continuar este carregamento</button></div>`;}).join('')}
    <p class="note">Continua do produto em que parou, com o peso inicial que já estava marcado. O outro aparelho fecha o carregamento dele.</p></section>`;}
function cContinuarRem(ap){const d=cRem.find(x=>x.ap===ap);if(!d)return;
  const go=()=>{const B=JSON.parse(JSON.stringify(d.bat));B.deAp=d.ap;B.contTs=Date.now();B.escolha=false;CG.ativa=B;CG.local=B.local||null;CG.trato=B.trato;CG.rac=B.rac;CG.total=B.total;cRem=[];
    try{window.diagLog&&diagLog('batida_continuada',{de:d.ap,trato:B.trato,feitos:B.itens.filter(x=>ok(x.real)).length});}catch(e){}
    cSave();if(typeof enviarAoVivo==='function')enviarAoVivo(true);cRender();window.scrollTo({top:0});
    const it=B.itens[B.atual];toast(`Continuando o carregamento · ${it?it.nome:''}${it&&ok(it.ini)?' · início '+nf(it.ini)+' kg':''}`);};
  confirmaVermelho('Deseja realmente continuar este carregamento?','O carregamento vai ser fechado no outro aparelho e continua aqui.'+(d.idade<20000?'\n⚠ O outro aparelho ainda parece ativo agora.':''),'Sim, continuar','Cancelar',true).then(v=>{if(v)go();});}
/* o aparelho original: se outro continuou a batida dele, fecha a dele */
async function cVerTomado(){try{const A=cAtiva();if(!A||modoVer||!navigator.onLine||!apiUrl())return;
  const j=await (await fetch(apiUrl()+'?acao=aovivo',{cache:'no-store'})).json();if(!j||!j.ok)return;
  const t=Object.entries(j.dados||{}).find(([ap,d])=>ap!==S.aparelho&&d&&d.deAp===S.aparelho&&d.bat&&d.bat.ts0===A.ts0&&(+d.contTs||0)>(A.contTs||0));
  if(!t||cAtiva()!==A)return;CG.ativa=null;cLimparSetup();cRender();
  try{window.diagLog&&diagLog('batida_tomada',{por:t[0],trato:A.trato});}catch(e){}
  toast('Este carregamento foi continuado em outro aparelho. Ele foi fechado aqui.');}catch(e){}}
setInterval(()=>{if(document.visibilityState==='visible')cVerTomado();},15000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')setTimeout(cVerTomado,1500);});
const NOTA_BAT='<p class="note" style="text-align:center">Os carregamentos feitos ficam em Previsto/Realizado › Carregamentos.</p>';
/* embaixo do Carregar: as batidas feitas hoje, produto por produto (igual os currais no Fornecer) */
function cBatidasHoje(){try{const B=window.batidasLista?batidasLista(hojeKey(),hojeKey(),'T',0):[];
  return `<section class="panel cBatHoje"><details class="cBatHojeD"${window.cBatHojeAb?' open':''} ontoggle="window.cBatHojeAb=this.open"><summary><h2>🚜 Carregamentos de hoje</h2><span class="note">${B.length?B.length+' carregamento(s)':''}</span><i class="hColSeta">▾</i></summary>${B.length?batidasHTML(B,false,true):'<p class="note">Nenhum carregamento concluído hoje ainda.</p>'}</details></section>`;}catch(e){return '';}}
/* ração ativa de cada curral hoje (pelo lote) e rações usadas em cada local (C = confinamento, P = pasto) */
function racaoDoCurral(c,dia){dia=dia||hojeKey();const l=gTodos('lote').find(l=>curralEm(l,dia)===c&&cabPres(l,dia)>0);const r=l&&racaoEm(l,dia);return r?r.uid:null;}
window.racaoDoCurral=racaoDoCurral;
function racoesDoLocal(loc,dia){dia=dia||hojeKey();const s=new Set();gTodos('lote').filter(l=>cabPres(l,dia)>0).forEach(l=>{const c=curralEm(l,dia),r=racaoEm(l,dia);if(c&&r&&(!loc||linhaDe(c)===loc))s.add(r.uid);});
  return racAtivas().filter(r=>s.has(r.uid)).sort(porNome);}
window.racoesDoLocal=racoesDoLocal;
const NOMELOC={C:'Confinamento',P:'Pasto'};
/* conta os currais com previsto hoje em cada local; modo 'forn' mostra fornecidos/total */
/* número nos botões do local: Carregar = currais com previsto hoje / currais com lote; Fornecer = currais já fornecidos / currais com lote */
function contaLocalPrev(k,modo){try{const hj=hojeKey(),P=S.prev||{},tot=cochoCurrais(hj).filter(c=>linhaDe(c)===k&&(typeof curralAtivo!=='function'||curralAtivo(c)));
  const tsDe=c=>Object.keys(P).filter(t=>+((P[t]||{})[c])>0);
  if(modo!=='forn')return tot.filter(c=>tsDe(c).length).length+'/'+tot.length;
  const H=typeof HIST!=='undefined'?HIST:[];const f=tot.filter(c=>{const ts=tsDe(c);return ts.length&&ts.every(t=>H.some(r=>r.dia===hj&&r.curral===c&&+r.trato===+t));}).length;return f+'/'+tot.length;}catch(e){return '';}}
function escolhaLocal(attr,sel){const modo=attr==='data-floc'?'forn':'carga';return `<div class="gLocal">${['C','P'].map(l=>`<button type="button" ${attr}="${l}" class="${sel===l?'sel':''}">${l==='C'?ICO_C+' Confinamento':'🌿 Pasto'}</button>`).join('')}</div>`;}
window.escolhaLocal=escolhaLocal;
/* tela de início em passos: escolhe o local → abre a ração → abre o trato → abre o total e o botão de iniciar */
function cTelaNova(){let h=cTelaNova0();if(CG.local&&!CG.ativa){const i=h.lastIndexOf('</section>');const bt='<button type="button" class="cCancelar" data-ccancel="1">✕ Cancelar carregamento</button>';h=i>=0?h.slice(0,i)+bt+h.slice(i):h+bt;}return h;}
function cTelaNova0(){if(!CG.passo){CG.passo=1;CG.local=null;}if(!CG.local)CG.passo=1;
  const ps=CG.passo,cont=n=>`<button type="button" class="lima cCont" data-cpasso="${n}">Continuar ▶</button>`;
  if(ps<=1||!CG.local)return `<section class="panel"><h2>Carregar vagão</h2><label>1. Local</label>${escolhaLocal('data-cloc',null)}<p class="note">Escolha o local para continuar.</p></section>`;
  const todas=racAtivas().sort(porNome);if(!todas.length)return `<section class="panel"><h2>Carregar vagão</h2><p class="note">Cadastre a ração primeiro em Gestão → Rações.</p></section>`;
  const doLocal=racoesDoLocal(CG.local),R=doLocal.length?doLocal:todas;
  if(CG.rac&&!R.some(r=>r.uid===CG.rac))CG.rac=null;if(!CG.rac&&R.length===1)CG.rac=R[0].uid;
  const passoRac=`<section class="panel"><h2>Carregar vagão</h2>
    <label>1. Local</label>${escolhaLocal('data-cloc',CG.local)}
    <div><label for="cRac">2. Ração</label><div class="racLin"><select id="cRac">${CG.rac?'':'<option value="" selected>Selecione</option>'}${R.map(r=>`<option value="${r.uid}"${r.uid===CG.rac?' selected':''}>${esc(r.nome)}</option>`).join('')}</select>
      ${doLocal.length===1?`<p class="note">Única ração ativa no ${NOMELOC[CG.local].toLowerCase()}: já selecionada.</p>`:!doLocal.length?`<p class="note">Nenhum lote com ração no ${NOMELOC[CG.local].toLowerCase()}: mostrando todas.</p>`:''}</div></div>`;
  if(!CG.rac)return passoRac+'</section>';
  const trC=tratosAtivos().filter(k=>sugestaoCarga(k,CG.rac,CG.local).tot>0);
  /* já vem escolhido o próximo trato a fazer (o 1º com currais pendentes); a pessoa pode voltar pela setinha */
  if(!CG.avulso&&typeof fornPendentes==='function'){const pend=k=>fornPendentes(CG.local,CG.rac,k).length,prox=trC.find(k=>pend(k));
    if(!CG.trato||(CG.tAuto&&prox&&+CG.trato!==prox&&!pend(+CG.trato))){CG.trato=prox||trC[trC.length-1]||null;CG.tAuto=true;}}
  else if(!CG.trato&&!CG.avulso&&trC.length===1)CG.trato=trC[0];  // só os tratos com previsto; se for um só, já vem escolhido
  CG.juntos=CG.avulso?[]:(CG.juntos||[]).filter(k=>k!==+CG.trato);const trs=[+CG.trato].concat(CG.juntos).sort((a,b)=>a-b);
  const partes=trs.map(k=>({k,sg:sugestaoCarga(k,CG.rac,CG.local,trs)})),sg={tot:partes.reduce((a,p)=>a+p.sg.tot,0),cs:[...new Set(partes.flatMap(p=>p.sg.cs))]};
  const chave=CG.avulso?'avulso|'+CG.rac:CG.local+'|'+trs.join('+')+'|'+CG.rac;if(CG.totalDe!==chave){const mesmaRac=CG.totalDe!=null&&String(CG.totalDe).split('|').pop()===String(CG.rac);CG.total=CG.avulso?0:(sg.tot||0);CG.totalAuto=CG.total;CG.totalDe=chave;if(!mesmaRac)CG.ordem=null;  /* a Ordem é independente: continua valendo se a ração é a mesma */
    CG.ja={};CG.sobModo='rac';CG.sobRac=null;CG.sobKg=0;CG.vgBaixa=false;CG.mrAberto=false;CG.mrBaixa=false;CG.ordAberto=false;CG.jaAberto=false;CG.man={};CG.manAberto=false;CG.desm=[];
    /* currais deste trato já fornecidos hoje: já vêm desmarcados (fica só o que falta fornecer) */
    if(!CG.avulso&&CG.trato){const L=cCurrCarga(trs);CG.desm=L.filter(x=>x.feito||!(x.kg>0)).map(x=>x.c);if(L.some(x=>x.forn>0)||CG.desm.length)cExpAplicar();}   /* já fornecidos vêm desmarcados; parciais entram só com o que falta fornecer */
    CG.expAberto=false;  /* a lista de currais começa recolhida; abre no Expandir tratos */
    cSave();}
  if(CG.abrirDepois){if(CG.abrirDepois==='man')CG.manAberto=true;else CG.jaAberto=true;CG.abrirDepois=null;cSave();}
  const its=itensAjust(itensCarga(CG.rac,CG.total||0));
  const passoTrato=passoRac+(CG.avulso?`
    <label>3. Trato</label><div class="cAvInfo">✳ Trato avulso · sem previsto, você digita a quantidade</div>
    <div class="cBotoes c4"><button type="button" class="mini cAvulso sel" data-cavulso="1">✳ Avulso</button></div>`:`
    <label for="cTrato">3. Trato</label><div class="cTrGrid">${window.tratoSeta?tratoSeta('cTrato',CG.trato,'',trC):''}<button type="button" class="mini cJtTog${CG.juntoAberto?' sel':''}" data-cjtog="1">＋ Trato</button>
      <div class="cTrExp">${CG.trato?cExpHTML(trs,'tog'):''}</div><button type="button" class="mini cAvulso cAvFino" data-cavulso="1">✳️ Avulso</button></div>${CG.avulso?'':cJaTratadoHTML(trs)}${CG.trato?cExpHTML(trs,'corpo'):''}
    <div class="cJuntoLista">${CG.juntoAberto?tratosAtivos().filter(k=>k!==+CG.trato&&(CG.juntos.includes(k)||cTratoPendente(k))).map(k=>{const t=sugestaoCarga(k,CG.rac,CG.local).tot;return `<button type="button" data-cjunto="${k}" class="${CG.juntos.includes(k)?'sel':''}"${t||CG.juntos.includes(k)?'':' disabled'}><span>${CG.juntos.includes(k)?'✓ ':''}Trato ${k}</span>${t?`<small>${nf(t)} kg</small>`:''}</button>`;}).join('')||'<p class="note">Nenhum outro trato pendente para juntar.</p>':''}</div>
    `)+
    '';
  const botAj=`<div class="cBotoes c4">${cBotAjuste()}</div>`;   /* Manual / Sobra / Ordem: abaixo do total a carregar */
  if(CG.mrAberto){const rl=gTodos('racao').filter(r=>!r.inativa||r.uid===CG.mrRac).sort(porNome);
    return passoTrato+botAj+`<div class="cSobra cMrPan"><div class="linhas"><b>＋ Adicionar ração pronta no vagão</b></div>
      <p class="note">Conta o que a balança pesar entrando no vagão. Não fica ligada a trato e não baixa do estoque (já baixou quando foi produzida).</p>
      <div class="cSobLin cMrLin"><select id="cMrRac"><option value="">Selecione a ração</option>${rl.map(r=>`<option value="${r.uid}"${r.uid===CG.mrRac?' selected':''}>${esc(r.nome)}</option>`).join('')}</select></div>
      <button type="button" class="primary" data-cmrini="1"${CG.mrRac?'':' disabled'}>▶ Iniciar carregamento da ração pronta</button></div></section>`;}
  if(!CG.avulso&&!CG.trato)return passoTrato+botAj+'</section>';  // escolhe o trato antes de mostrar o total
  return passoTrato+`
    <div><label>4. Total a carregar (kg)${CG.avulso?' · digite':' · pode mudar'}</label><div class="campoX cTotWrap"><input class="big num" id="cTotal" type="text" readonly inputmode="none" value="${CG.total?nf(CG.total):''}" placeholder="${CG.avulso?'digite':''}" data-ct="total"><div class="cSetas"><button type="button" data-ctot="-50" aria-label="Menos 50 kg">▼</button><button type="button" data-ctot="50" aria-label="Mais 50 kg">▲</button></div></div>
</div>
    ${botAj}
    ${its.length&&CG.total>0?cTabelaCarga(its):''}
    ${(()=>{const P=cPrevTr(),ks=Object.keys(P);if(!ks.length)return '';const em=S.prevChecadoEm;return `<p class="note cPrevTr">📋 Previsto: ${ks.map(k=>`Trato ${k} <b>${nf(P[k])}</b>`).join(' · ')}${ks.length>1?` · total <b>${nf(ks.reduce((a,k)=>a+P[k],0))}</b>`:''} kg${em?` · conferido na nuvem às ${hhmm(em)}`:' · ainda não conferido na nuvem'}</p>`;})()}
    <button class="primary" data-c="iniciar"${CG.total>0&&its.length?'':' disabled'}>▶ Iniciar carregamento</button></section>`;}
/* batida em andamento: mostra quando começou e dá para cancelar e começar outra */
function barraBatida(A){const h=A.ts0?new Date(A.ts0).toTimeString().slice(0,5):'';const outroDia=A.dia!==hojeKey();
  return `<div class="fBar${outroDia?' fBarVelha':''}"><span>${outroDia?'⚠ Carregamento de '+diaBR(A.dia).slice(0,5)+' ainda aberto':'Carregamento em andamento'}${h?' · iniciado '+h:''}${A.local?' · '+(A.local==='C'?'Confinamento':'Pasto'):''}${A.tratos&&A.tratos.length>1?' · Tratos '+A.tratos.join('+'):''}</span></div>`;}
window.barraBatida=barraBatida;
function cTelaBatida(){const A=cAtiva(),i=A.atual,it=A.itens[i],alvo=it&&ok(it.ini)?it.ini+it.prev:NaN,real=it&&ok(it.ini)&&ok(it.fim)?it.fim-it.ini:NaN,dif=real-(it?it.prev:0);
  const feitos=A.itens.filter(x=>ok(x.real)).length,tp=A.itens.reduce((a,x)=>a+x.prev,0),tr=A.itens.reduce((a,x)=>a+(ok(x.real)?x.real:0),0),tpf=A.itens.reduce((a,x)=>a+(ok(x.real)?x.prev:0),0);
  const cls=(d,p)=>typeof classeDesv==='function'?classeDesv(d,p):'';
  return `${barraBatida(A)}<section class="panel"><div class="curhead"><h2>${A.maisRac?'＋ Ração pronta':`Carregamento · ${A.avulso?'Avulso':'Trato '+A.trato}`}</h2><span class="note">${esc(A.racNome)} · ${A.maisRac?'sem total':nf(A.total)+' kg'}</span></div>
    <div class="curBox2"><div class="cbCur" data-c="escolher" role="button"><span>${A.maisRac?'Ração pronta':`Produto ${i+1} de ${A.itens.length} <i class="seta">▼</i>`}</span><b>${esc(it?it.nome:'—')}</b></div>
      <div class="cbPrev"><span>Carregar</span><b class="num">${A.maisRac?'livre':it?nf(it.prev):'—'}</b></div></div>
    ${A.escolha?`<div class="escolha">${A.itens.map((x,k)=>`<button data-c="ir" data-i="${k}" class="${k===i?'sel':''}">${ok(x.real)?'✓ ':''}${esc(x.nome)} · ${nf(x.prev)} kg</button>`).join('')}</div>`:''}
    ${it&&ok(it.real)?`<p class="avisoJa">Este produto já foi carregado (${nf(it.real)} kg). Se registrar de novo, substitui.</p>`:''}
    <div><label>Balança no início (kg)</label><div class="campoX"><input class="big num" type="text" readonly inputmode="none" value="${it&&ok(it.ini)?it.ini:''}" data-ct="ini"></div></div>
    <div class="led"><span>Parar com balança em</span><b>${ok(alvo)?nf(alvo):'—'}</b></div>
    <div><label>Balança no final (kg)</label><div class="campoX"><input class="big num" type="text" readonly inputmode="none" value="${it&&ok(it.fim)?it.fim:''}" data-ct="fim"></div></div>
    <div class="res"><div><small>Carregado</small><b class="num">${ok(real)?nf(real):'—'}</b></div><div><small>Diferença do previsto</small><b class="num ${ok(real)?cls(dif,it.prev):''}">${ok(real)?(dif>0?'+':'')+nf(dif):'—'}</b></div></div>
    ${fixoNota(it)}<button class="primary" data-c="registrar"${(ok(real)&&real>0)||(it&&insFixo(it.ins)&&!ok(it.real))?'':' disabled'}>Registrar produto</button>
    <div class="row navtrato"><button data-c="ant"${i>0?'':' disabled'}>◀ Produto anterior</button><button class="lima" data-c="prox"${i<A.itens.length-1?'':' disabled'}>Próximo produto ▶</button></div></section>
  <section class="panel"><div class="curhead"><h2>Produtos do carregamento</h2><span class="note">${feitos} de ${A.itens.length}</span></div>
    <div class="tablebox"><table class="gTab"><thead><tr><th>Produto</th><th>Previsto</th><th>Carreg.</th><th>Dif.</th></tr></thead><tbody>
    ${A.itens.map((x,k)=>{const d=ok(x.real)?x.real-x.prev:NaN;return `<tr class="${k===i?'cur':''} gClic" data-c="ir" data-i="${k}"><td class="c">${ok(x.real)?'✓ ':''}${esc(x.nome)}</td><td>${nf(x.prev)}</td><td>${ok(x.real)?nf(x.real):'—'}</td><td class="${ok(d)?cls(d,x.prev):''}">${ok(d)?(d>0?'+':'')+nf(d):''}</td></tr>`;}).join('')}
    <tr class="grp"><td>Total</td><td>${nf(tp)}</td><td>${nf(tr)}</td><td>${feitos?(tr-tpf>0?'+':'')+nf(tr-tpf):''}</td></tr></tbody></table></div>
    ${manNotaAtiva(A)}<button class="primary" data-c="concluir"${feitos?'':' disabled'}>✓ Finalizar carregamento</button>
    <div class="row"><button data-c="desfazer"${feitos?'':' disabled'}>Desfazer último</button><button class="danger" data-c="cancelar">Cancelar carregamento</button></div></section>`;}
/* batida com carregamento manual: o produto fica com previsto e carregado = balança + manual (é o que sai do estoque);
   guarda separado: bal (balança) e man (manual). Produto todo manual entra também. */
/* insumo marcado "registra sempre o previsto" (núcleo): no carregamento vale o previsto, não a balança */
const insFixo=id=>{const i=id&&G.it[id];return !!(i&&!i.del&&i.fixo);};window.insFixo=insFixo;
function fixoNota(it){return it&&insFixo(it.ins)&&!ok(it.real)?`<p class="note cFixo">🔒 <b>${esc(it.nome)}</b>: registra sempre o previsto (<b>${nf(it.prev)} kg</b>). A balança só ajuda a ver quanto colocar.</p>`:'';}
window.fixoNota=fixoNota;
function regFixo(A,it,fimBal){if(!it||ok(it.real)||!insFixo(it.ins))return false;   // registra o previsto
  it.real=it.prev;it.fim=ok(fimBal)?fimBal:(ok(it.ini)?it.ini+it.prev:null);it.fixo=true;it.hora=new Date().toTimeString().slice(0,5);it.tsReg=Date.now();return true;}
window.regFixo=regFixo;
function juntaManual(A){const M=A.manual||[],out=A.itens.map(x=>{const m=M.find(q=>q.ins===x.ins),mk=m?+m.kg||0:0,r=ok(x.real)?x.real:null;
    const o={ins:x.ins,nome:x.nome,pMN:x.pMN,prev:x.prev+mk,ini:x.ini,fim:x.fim,real:r==null?(mk?null:null):r+mk,hora:x.hora||''};if(mk){o.man=mk;o.bal=r;}return o;});
  M.filter(m=>!A.itens.some(x=>x.ins===m.ins)).forEach(m=>out.push({ins:m.ins,nome:m.nome,pMN:m.pMN,prev:m.prec!=null?+m.prec:+m.kg,real:+m.kg,man:+m.kg,bal:0,hora:'manual'}));return out;}
function manNotaAtiva(A){const M=(A&&A.manual)||[];return M.length?`<p class="note">✋ Já colocado à mão (manual): ${M.map(m=>`<b>${esc(m.nome)}</b> ${nf(m.kg)} kg`).join(' · ')}. Entra no carregamento e sai do estoque ao finalizar.</p>`:'';}
window.manNotaAtiva=manNotaAtiva;
const nomeMan=x=>esc(x.nome)+(x.man>0?`<small>✋ manual ${nf(x.man)} kg${x.bal?` + balança ${nf(x.bal)} kg`:''}</small>`:'');
function cargasDia(dia){return gTodos('carga').filter(c=>c.dia===dia).sort((a,b)=>a.ts0-b.ts0);}
function cTelaDia(){const dia=CG.verDia||hojeKey(),L=cargasDia(dia);
  const cards=L.map(c=>{const tp=c.itens.reduce((a,x)=>a+x.prev,0),tr=c.itens.reduce((a,x)=>a+(+x.real||0),0),d=tr-tp;
    return `<details class="gMais gCarga"><summary><b>${esc(c.hora||'')}</b> · Trato ${c.trato} · ${esc(c.racNome)} <span class="num">${nf(tr)} kg <i class="${typeof classeDesv==='function'?classeDesv(d,tp):''}">(${d>0?'+':''}${nf(d)})</i></span></summary>
      <div class="tablebox"><table class="gTab"><thead><tr><th>Produto</th><th>Previsto</th><th>Carreg.</th><th>Dif.</th></tr></thead><tbody>${c.itens.map(x=>`<tr><td class="c">${nomeMan(x)}</td><td>${nf(x.prev)}</td><td>${ok(+x.real)?nf(+x.real):'—'}</td><td>${ok(+x.real)?((x.real-x.prev)>0?'+':'')+nf(x.real-x.prev):''}</td></tr>`).join('')}</tbody></table></div>
      <button class="mini danger" data-c="apagaCarga" data-id="${c.uid}">Apagar este carregamento</button></details>`;}).join('');
  const tp=L.reduce((a,c)=>a+c.itens.reduce((s,x)=>s+x.prev,0),0),tr=L.reduce((a,c)=>a+c.itens.reduce((s,x)=>s+(+x.real||0),0),0);
  return `<section class="panel"><h2>Carregamentos do dia</h2>${navData('cDia',dia,'Data')}
    ${L.length?`<div class="stat gStat3">${st('Carregamentos',nf(L.length))}${st('Previsto',nf(tp)+' kg')}${st('Carregado',nf(tr)+' kg')}</div>${cards}
    <div class="row compart"><button class="verde" data-c="imgCarga">🖼 Foto</button><button class="verde" data-c="xlsCarga">📊 Excel</button></div>`:'<p class="note">Nenhum carregamento nesta data.</p>'}</section>`;}
/* teclado numérico grande (igual ao do Tratar) */
function cTeclado(campo,el){if(bloqueado())return;if(cTec)cFecha();cTec=campo;const A=cAtiva(),it=A&&A.itens[A.atual];
  /* campo 'inp': um quadradinho da tela (Sobra kg, Manual, Sobra por produto) — usa este mesmo teclado em vez do teclado do Android */
  window.cTecEl=campo==='inp'?el:null;
  if(campo==='inp'){const v=gNum(el.value);cBuf=v>0?String(Math.round(v)):'';}
  else{const v=campo==='total'?CG.total:it?it[campo]:null;cBuf=ok(v)&&v?String(Math.round(v)):'';}
  const f=cCampoEl();window.cTecOrig=f?f.value:null;window.cNovo=true;   // primeiro número digitado substitui o valor antigo
  $('ctNome').textContent=campo==='inp'?(el.dataset.tecnome||'Quantidade (kg)'):campo==='total'?'Total a carregar (kg)':campo==='ini'?'Balança no início (kg)':'Balança no final (kg)';cMostra();$('tecCarga').hidden=false;
  document.body.classList.add('comteclado');cCaixa().querySelectorAll('[data-ct],[data-tecin]').forEach(e=>e.classList.remove('sel'));if(f)f.classList.add('sel');
  requestAnimationFrame(()=>{const f2=cCampoEl();if(!f2)return;const r=f2.getBoundingClientRect(),livre=innerHeight-$('tecCarga').offsetHeight;
    const mb=typeof topoLivre==='function'?topoLivre():80;if(r.bottom>livre-12||r.top<mb)window.scrollBy({top:r.top-mb,behavior:'smooth'});});}
/* o campo que está sendo digitado (o número aparece nele mesmo, na hora) */
function cCampoEl(){if(cTec==='inp')return window.cTecEl&&document.body.contains(window.cTecEl)?window.cTecEl:null;return cTec?cCaixa().querySelector(`[data-ct="${cTec}"]`):null;}
function cMostra(){const t=cBuf?nf(+cBuf):'';$('ctValor').textContent=t||'—';const f=cCampoEl();if(f)f.value=t;}
function cFecha(){const f=cCampoEl();if(f&&window.cTecOrig!=null)f.value=window.cTecOrig;   // fechou sem OK: o campo volta como estava
  cTec=null;window.cTecEl=null;window.cTecOrig=null;$('tecCarga').hidden=true;document.body.classList.remove('comteclado');document.querySelectorAll('#cBox .sel[data-ct],#acBox .sel[data-ct],#cBox .sel[data-tecin],#acBox .sel[data-tecin]').forEach(e=>e.classList.remove('sel'));}
function cConfirma(){const v=cBuf===''?null:+cBuf,A=cAtiva();
  if(cTec==='inp'){const el=window.cTecEl;window.cTecOrig=null;cFecha();if(el){el.value=v?String(v):'';el.dispatchEvent(new Event('change',{bubbles:true}));}return;}
  if(cTec==='total'){CG.total=v||0;cSave();}
  else if(A){const it=A.itens[A.atual];it[cTec]=v;if(cTec==='ini'&&v!=null&&!ok(it.fim))it.fim=null;cSave();}
  const prox=cTec==='ini'&&A&&!cAuto()?'fim':null;window.cTecOrig=null;cFecha();cRender();if(prox)cTeclado(prox);}
['cBox','acBox'].forEach(id=>{const bx=document.getElementById(id);if(bx)bx.addEventListener('click',e=>{const el=e.target.closest('[data-tecin]');if(!el)return;e.preventDefault();el.blur();cTeclado('inp',el);});});
(function(){const d=document.createElement('div');d.className='teclado';d.id='tecCarga';d.hidden=true;
  d.innerHTML=`<div class="tecTopo"><span id="ctNome"></span><b id="ctValor">—</b></div><div class="tecGrade">${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-k="${n}">${n}</button>`).join('')}<button data-k="limpar" class="tecSec">Limpar</button><button data-k="0">0</button><button data-k="del" class="tecSec"><svg class="icBs" viewBox="0 0 24 24" width="1.3em" height="1.3em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H9l-6 7 6 7h12z"/><path d="M17 9l-6 6M11 9l6 6"/></svg></button></div><div class="tecAcoes"><button data-k="fechar" class="tecSec">Fechar</button><button data-k="ok" class="tecOk">OK</button></div>`;
  document.body.appendChild(d);d.addEventListener('pointerdown',e=>e.preventDefault());
  d.addEventListener('click',e=>{const b=e.target.closest('button[data-k]');if(!b)return;const k=b.dataset.k;
    if(k==='fechar')return cFecha();if(k==='ok')return cConfirma();if(window.cNovo&&k!=='del'){cBuf='';}window.cNovo=false;if(k==='limpar')cBuf='';else if(k==='del')cBuf=cBuf.slice(0,-1);else if(cBuf.length<6)cBuf=(cBuf+k).replace(/^0+(?=\d)/,'');cMostra();});})();
function cClique(e){
  const lb=e.target.closest('[data-cloc]');if(lb){const loc=lb.dataset.cloc;cLimparSetup();CG.local=loc;CG.passo=2;cSave();cRender();cPrevAoEscolher(loc);return;}
  const cp=e.target.closest('[data-cpasso]');if(cp){CG.passo=+cp.dataset.cpasso;cSave();return cRender();}
  if(e.target.closest('[data-ccancel]')){const fz=()=>{cLimparSetup();cRender();window.scrollTo({top:0});toast('Carregamento cancelado');};
    (typeof confirmaVermelho==='function'?confirmaVermelho('Deseja realmente cancelar o carregamento?','O que você escolheu para este carregamento será descartado.','Sim, cancelar carregamento','Não, voltar'):Promise.resolve(confirm('Deseja realmente cancelar o carregamento?'))).then(sim=>{if(sim)fz();});return;}
  {const ab=e.target.closest('[data-cexpall]');if(ab){const trs=[+CG.trato].concat(CG.juntos||[]);CG.desm=ab.dataset.cexpall==='1'?[]:cCurrCarga(trs).map(x=>x.c);cExpAplicar();cSave();return cRender();}}
  if(e.target.closest('[data-cexp]')){CG.expAberto=!CG.expAberto;cSave();return cRender();}
  {const xb=e.target.closest('[data-cexpc]');if(xb){const c=xb.dataset.cexpc;CG.desm=CG.desm||[];CG.desm=CG.desm.includes(c)?CG.desm.filter(x=>x!==c):CG.desm.concat(c);cExpAplicar();cSave();return cRender();}}
  if(e.target.closest('[data-cjtog]')){if(CG.juntoAberto){CG.juntoAberto=false;CG.juntos=[];}else CG.juntoAberto=true;cSave();return cRender();}  // fechar = tira os tratos juntos
  if(e.target.closest('[data-cordtog]')){CG.ordAberto=!CG.ordAberto;cSave();return cRender();}
  if(e.target.closest('[data-cmantog]')){if(CG.manAberto){CG.manAberto=false;CG.man={};}else{CG.jaAberto=false;CG.ja={};CG.sobRac=null;CG.sobKg=0;CG.sobModo='rac';
    if(CG.avulso){CG.avulso=false;CG.totalDe='x|'+CG.rac;CG.abrirDepois='man';}else CG.manAberto=true;}cSave();return cRender();}  // abrir o Manual fecha e zera a Sobra e o Avulso  // fechar = zera o manual
  /* ＋ Ração: carregamento só de ração já pronta (sem total: vale o que a balança pesar entrando) */
  if(e.target.closest('[data-cmrtog]')){CG.mrAberto=!CG.mrAberto;if(CG.mrAberto){CG.jaAberto=false;CG.ja={};CG.sobRac=null;CG.sobKg=0;CG.sobModo='rac';CG.vgBaixa=false;CG.manAberto=false;CG.man={};CG.mrRac=CG.mrRac||CG.rac||null;CG.mrBaixa=false;}cSave();return cRender();}
  if(e.target.closest('[data-cmrbaixa]')){CG.mrBaixa=!CG.mrBaixa;cSave();return cRender();}
  if(e.target.closest('[data-cmrini]')){const r=G.it[CG.mrRac];if(!r)return toast('Escolha a ração pronta');
    CG.ativa={dia:hojeKey(),local:CG.local||'',avulso:true,trato:0,tratos:[],rac:r.uid,racNome:r.nome,total:0,totalMistura:0,maisRac:true,mrBaixa:false,
      itens:[{ins:'',nome:r.nome+' (pronta)',pMN:100,prev:0,ini:null,fim:null,real:null,hora:'',pronta:1}],atual:0,ts0:Date.now(),origem:cAuto()?'balanca':'manual'};
    CG.mrAberto=false;cSave();cRender();window.scrollTo({top:0});if(cAuto()){if(window.acIniciou)acIniciou();return;}return cTeclado('ini');}
  if(e.target.closest('[data-cvgbaixa]')){CG.vgBaixa=!CG.vgBaixa;cSave();return cRender();}
  if(e.target.closest('[data-cjatog]')){CG.mrAberto=false;if(CG.jaAberto){CG.jaAberto=false;CG.ja={};CG.sobRac=null;CG.sobKg=0;CG.sobModo='rac';CG.vgBaixa=false;}else{CG.manAberto=false;CG.man={};
    if(CG.avulso){CG.avulso=false;CG.totalDe='x|'+CG.rac;CG.abrirDepois='ja';}else CG.jaAberto=true;}cSave();return cRender();}  // abrir a Sobra fecha e zera o Manual e o Avulso  // fechar = zera a sobra
  {const sm=e.target.closest('[data-csmodo]');if(sm){CG.sobModo=sm.dataset.csmodo;CG.vgBaixa=CG.sobModo==='ins';cSave();return cRender();}}
  {const m=e.target.closest('[data-cmov]');if(m){const its=itensAjust(itensCarga(CG.rac,CG.total||0)).map(i=>i.ins),i=its.indexOf(m.dataset.ins),j=i+(+m.dataset.cmov);
    if(i>=0&&j>=0&&j<its.length){[its[i],its[j]]=[its[j],its[i]];const pad=itensCarga(CG.rac,CG.total||0).map(i=>i.ins);CG.ordem=its.join('|')===pad.join('|')?null:its;cSave();cRender();}return;}}  // voltou à ordem original = sem mudança
  if(e.target.closest('[data-cordreset]')){CG.ordem=null;cSave();return cRender();}
  if(e.target.closest('[data-cavulso]')){CG.avulso=!CG.avulso;if(CG.avulso){CG.manAberto=false;CG.man={};CG.jaAberto=false;CG.ja={};CG.sobRac=null;CG.sobKg=0;CG.sobModo='rac';CG.vgBaixa=false;}CG.juntos=[];CG.juntoAberto=false;CG.totalDe='x|'+CG.rac;cSave();return cRender();}
  const ct=e.target.closest('[data-ctot]');if(ct){CG.total=Math.max(0,(+CG.total||0)+(+ct.dataset.ctot));cSave();return cRender();}
  const jb=e.target.closest('[data-cjunto]');if(jb){const k=+jb.dataset.cjunto;CG.juntos=CG.juntos||[];CG.juntos=CG.juntos.includes(k)?CG.juntos.filter(x=>x!==k):CG.juntos.concat(k);cSave();return cRender();}
  const inp=e.target.closest('[data-ct]');if(inp)return cTeclado(inp.dataset.ct);
  const b=e.target.closest('[data-c],[data-g]');if(!b)return;
  if(b.dataset.g==='dataPasso'||b.dataset.g==='dataHoje'){const i=cCaixa().querySelector('#'+b.dataset.alvo)||$(b.dataset.alvo);i.value=b.dataset.g==='dataHoje'?hojeKey():somaDias(i.value||hojeKey(),+b.dataset.n);CG.verDia=i.value;cSave();return cRender();}
  const a=b.dataset.c,A=cAtiva();if(!a)return;
  /* confirmação (caixa verde) antes de registrar o produto ou passar para o próximo */
  if((a==='registrar'||a==='prox'||a==='ant')&&A&&!b._okConf&&window.perg){const it=A.itens[A.atual],nx=A.itens[A.atual+1],an=A.itens[A.atual-1];if(!it)return;
    const q=a==='ant'?perg('Deseja voltar ao produto anterior?',`${it.nome}${an?' → '+an.nome:''}`,'✓ Sim, produto anterior','Não',true)
      :a==='registrar'?perg(nx?`Deseja registrar ${it.nome} e ir para o próximo?`:`Deseja registrar ${it.nome}?`,`Previsto ${nf(it.prev)} kg.${nx?' Próximo: '+nx.nome+'.':' É o último produto.'}`,nx?'✓ Sim, registrar e ir':'✓ Sim, registrar','Não',true)
      :perg('Passar para o próximo produto?',`${it.nome}${nx?' → '+nx.nome:''}`,'✓ Sim, próximo produto','Voltar',true);
    q.then(v=>{if(!v)return;b._okConf=1;try{b.click();}finally{b._okConf=0;}});return;}
  if(a==='imgCarga'||a==='xlsCarga')return a==='imgCarga'?imgCarga():xlsCarga();
  if(bloqueado())return;
  /* v562: total da batida diferente do que os currais marcados pedem (mexido na mão / botões ±50): confirma antes de iniciar */
  if(a==='iniciar'&&!b._okTot&&!b._okPrev&&!b._okIni&&!CG.ativa&&!CG.avulso&&CG.trato){try{const sg=cTotSug(),t=+CG.total||0;
    if(sg>0&&Math.abs(t-sg)>Math.max(50,sg*0.05)){confirmaVermelho('Total diferente do previsto',`Os currais marcados pedem ${nf(sg)} kg, mas o total a carregar está em ${nf(t)} kg (${t>sg?'+':''}${nf(t-sg)} kg).`,`Usar o previsto (${nf(sg)} kg)`,`Manter ${nf(t)} kg`,true).then(v=>{if(v){CG.total=sg;CG.totalAuto=sg;cSave();cRender();}
      const bt=document.querySelector('[data-c="iniciar"]')||b;bt._okTot=1;try{bt.click();}finally{bt._okTot=0;}});return;}}catch(e){}}
  /* antes de iniciar o carregamento: atualiza o previsto (leitura de cocho de outro aparelho); se o total mudou, mostra e pede para conferir */
  if(a==='iniciar'&&!b._okPrev&&!b._okIni&&!CG.ativa&&typeof prevAtualizarAgora==='function'){(async()=>{if(CG.prevChecando)return;CG.prevChecando=true;let r;
      try{toast('Atualizando o previsto…');r=await prevAtualizarAgora();}finally{CG.prevChecando=false;}
      if(!r.ok&&!await confirmaVermelho('Previsto pode estar desatualizado',navigator.onLine?'A nuvem não respondeu: o previsto pode não ter as últimas leituras de cocho.':'Sem internet: o previsto pode não ter as últimas leituras de cocho feitas em outro aparelho.','Iniciar mesmo assim','Voltar'))return;
      {const ts=cTotSync();if(ts){if(ts.auto){cRender();await confirmaVermelho('Previsto atualizado',`A leitura de cocho mudou o previsto. Total do carregamento: ${nf(ts.antes)} → ${nf(ts.novo)} kg. Confira e toque em ▶ Iniciar carregamento de novo.`,'Entendi, vou conferir','Fechar',true);return;}
        const usar=await confirmaVermelho('O previsto mudou',`A leitura de cocho mudou o previsto: era ${nf(ts.antes)} kg, agora é ${nf(ts.novo)} kg. O total que está na tela (${nf(ts.tela)} kg) foi mudado na mão.`,`Usar o novo (${nf(ts.novo)} kg)`,'Manter o que está',true);
        if(usar){CG.total=ts.novo;}CG.totalAuto=ts.novo;cSave();cRender();if(usar)return;}}
      if(r.mudou&&!CG.avulso&&CG.local&&CG.totalAuto==null){const antes=+CG.total||0;try{cExpAplicar();}catch(e){}cSave();cRender();const novo=+CG.total||0;
        if(Math.round(novo)!==Math.round(antes)){await confirmaVermelho('Previsto atualizado',`A leitura de cocho mudou o previsto. Total do carregamento: ${nf(antes)} → ${nf(novo)} kg. Confira e toque em ▶ Iniciar carregamento de novo.`,'Entendi, vou conferir','Fechar',true);return;}}
      try{window.diagLog&&diagLog('batida_prev',{local:CG.local,tratos:[+CG.trato].concat(CG.juntos||[]),prevTr:cPrevTr(),total:CG.total,conferido:hhmm(S.prevChecadoEm),nuvemOk:!!r.ok,mudou:!!r.mudou});}catch(e){}
      const bt=document.querySelector('[data-c="iniciar"]')||b;bt._okPrev=1;bt._okTot=1;try{bt.click();}finally{bt._okPrev=0;bt._okTot=0;}})();return;}
  if(a==='iniciar'&&!b._okIni&&!CG.avulso&&CG.local&&typeof fornCurrais==='function'&&typeof fornPendentes==='function'){
    const trs=[+CG.trato].concat((CG.juntos||[]).map(Number).filter(k=>k!==+CG.trato)).filter(k=>k>0),fe=trs.filter(k=>fornCurrais(CG.local,CG.rac,k).length&&!fornPendentes(CG.local,CG.rac,k).length);
    if(fe.length){confirmaVermelho('Deseja realmente iniciar o carregamento?',`${fe.length>1?'Os Tratos '+fe.join(' e '):'O Trato '+fe[0]} (${NOMELOC[CG.local]}) já ${fe.length>1?'foram realizados':'foi realizado'} hoje: todos os currais já foram tratados.`,'Sim, iniciar mesmo assim','Não, voltar').then(v=>{if(!v)return;b._okIni=1;try{b.click();}finally{b._okIni=0;}});return;}}
  if(a==='iniciar'){const r=G.it[CG.rac],tudo=itensAjust(itensCarga(CG.rac,CG.total)),its=tudo.filter(i=>i.prev>0),jaIt=tudo.filter(i=>i.ja>0).map(i=>({ins:i.ins,nome:i.nome,kg:i.ja})),manIt=tudo.filter(i=>i.man>0).map(i=>({ins:i.ins,nome:i.nome,pMN:i.pMN,kg:i.man,prec:Math.round(Math.max(0,i.prevOrig-i.ja))}));if(!tudo.length)return toast('Ração sem fórmula');
    if(!its.length&&manIt.length){if(!confirm('Tudo foi lançado no manual: nada para a balança. Salvar o carregamento assim?'))return;   // só manual: salva direto
      const now=Date.now();gPut({uid:novoId('carga'),tipo:'carga',dia:hojeKey(),local:CG.local||'',avulso:!!CG.avulso,trato:CG.avulso?0:+CG.trato,tratos:CG.avulso?[]:[+CG.trato].concat(CG.juntos||[]).sort((a,b)=>a-b),racao:CG.rac,racNome:r.nome,total:manIt.reduce((a,m)=>a+m.kg,0),ts0:now,hora:new Date(now).toTimeString().slice(0,5),tsF:now,horaF:new Date(now).toTimeString().slice(0,5),
        itens:manIt.map(m=>({ins:m.ins,nome:m.nome,pMN:m.pMN,prev:m.prec,real:m.kg,man:m.kg,bal:0,hora:'manual'})),origem:'manual'});
      CG.verDia=hojeKey();cLimparSetup();toast('Carregamento salvo (manual)');cRender();window.scrollTo({top:0});if(window.atualizarAoFinalizar)atualizarAoFinalizar();return;}
    if(!its.length)return toast('Tudo já está no vagão: nada para carregar');
    CG.ativa={prevTr:cPrevTr(),prevEm:S.prevChecadoEm||null,dia:hojeKey(),local:CG.local||'',avulso:!!CG.avulso,trato:CG.avulso?0:+CG.trato,tratos:CG.avulso?[]:[+CG.trato].concat(CG.juntos||[]).sort((a,b)=>a-b),rac:CG.rac,racNome:r.nome,total:its.reduce((a,i)=>a+i.prev,0),totalMistura:CG.total,cur:CG.avulso?null:cCurrCarga([+CG.trato].concat(CG.juntos||[])).filter(x=>!(CG.desm||[]).includes(x.c)).map(x=>x.c),jaNoVagao:jaIt,manual:manIt,itens:its,atual:0,ts0:Date.now(),origem:cAuto()?'balanca':'manual'};cSave();cRender();window.scrollTo({top:0});if(cAuto()){if(window.acIniciou)acIniciou();return;}return cTeclado('ini');}
  if(a==='contRem')return cContinuarRem(b.dataset.ap);
  if(!A&&a!=='apagaCarga')return;
  if(a==='escolher'){A.escolha=!A.escolha;cSave();return cRender();}
  if(a==='ir'){A.atual=+b.dataset.i;A.escolha=false;cSave();return cRender();}
  if(a==='prox'&&cAuto()&&window.acProximo)return acProximo();
  if(a==='prox'){const it=A.itens[A.atual];if(it&&regFixo(A,it,ok(it.fim)?it.fim:null))toast(`${it.nome}: ${nf(it.real)} kg (previsto)`);}
  if(a==='ant'||a==='prox'){A.atual=Math.max(0,Math.min(A.itens.length-1,A.atual+(a==='ant'?-1:1)));const it=A.itens[A.atual],pv=A.itens[A.atual-1];if(a==='prox'&&!ok(it.ini)&&pv&&ok(pv.fim))it.ini=pv.fim;cSave();return cRender();}
  if(a==='registrar'&&cAuto())return window.acRegistrar&&acRegistrar();
  if(a==='registrar'){const it=A.itens[A.atual];
    if(!regFixo(A,it,ok(it.fim)?it.fim:null)){if(!(ok(it.ini)&&ok(it.fim)&&it.fim>it.ini))return toast('A balança no final precisa ser maior que no início');
    it.real=it.fim-it.ini;it.hora=new Date().toTimeString().slice(0,5);it.tsReg=Date.now();}
    const k=A.itens.findIndex((x,j)=>j>A.atual&&!ok(x.real)),nx=k>=0?k:A.itens.findIndex(x=>!ok(x.real));
    if(nx>=0){A.atual=nx;const n=A.itens[nx];if(!ok(n.real)){n.ini=it.fim;n.fim=null;}}
    cSave();toast(`${it.nome}: ${nf(it.real)} kg`);cRender();if(nx>=0)cTeclado('fim');else toast('Todos os produtos carregados. Toque em Finalizar carregamento.');return;}
  if(a==='desfazer'){(async()=>{const ult=A.itens.filter(x=>ok(x.real)).sort((p,q)=>(q.tsReg||0)-(p.tsReg||0)||(q.hora||'').localeCompare(p.hora||''))[0];if(!ult)return;if(!await confirmaVermelho('Deseja realmente desfazer o último produto?',`${ult.nome} (${nf(ult.real)} kg) volta a ficar para carregar.`,'Sim, desfazer','Não, manter'))return;if(CG.ativa!==A)return;const feitos=A.itens.map((x,j)=>[x,j]).filter(([x])=>ok(x.real)).sort((p,q)=>((q[0].tsReg||0)-(p[0].tsReg||0))||(q[0].hora||'').localeCompare(p[0].hora||'')||(q[1]-p[1]));if(!feitos.length)return;
    const [x,j]=feitos[0];x.real=null;x.fim=null;x.lib=false;A.atual=j;cSave();cRender();})();return;}
  if(a==='cancelar'){const feitos=A.itens.filter(x=>ok(x.real)).length;
    confirmaVermelho('Deseja realmente cancelar o carregamento?',`${feitos?`Os ${feitos} produto(s) já carregado(s) neste carregamento serão perdidos.`:'Este carregamento será descartado.'} Nada dele será salvo e não dá para desfazer.`,'Sim, cancelar carregamento','Não, continuar carregando').then(sim=>{if(!sim)return;if(CG.ativa!==A)return;CG.passo=1;CG.local=null;CG.juntos=[];CG.avulso=false;CG.juntoAberto=false;try{window.diagLog&&diagLog('batida_cancelada',{trato:A.trato,itens:A.itens.map(x=>[x.nome,x.prev,x.real])});}catch(e){}CG.ativa=null;cLimparSetup();cRender();toast('Carregamento cancelado');window.scrollTo({top:0});});return;}
  if(a==='concluir'){(async()=>{if(CG.conclAberto)return;CG.conclAberto=true;
    /* igual ao Finalizar fornecimento: tudo carregado → caixa verde; faltando produto → caixa vermelha (alerta) */
    let sim;try{A.itens.forEach(x=>regFixo(A,x,null));const F=A.itens.filter(x=>!ok(x.real)),n=A.itens.length-F.length;
      sim=await confirmaVermelho(F.length?`Deseja finalizar este carregamento? Faltam ${F.length} produto(s)`:'Deseja finalizar este carregamento?',
        F.length?`${n} de ${A.itens.length} produtos carregados. Faltam: ${F.map(x=>x.nome).join(', ')}. Eles ficam sem registro neste carregamento.`:`Todos os ${A.itens.length} produtos carregados.`,
        'Sim, finalizar','Não, continuar carregando',!F.length);}finally{CG.conclAberto=false;}
    if(!sim||CG.ativa!==A)return;
    gPut({uid:novoId('carga'),tipo:'carga',dia:A.dia,local:A.local||'',avulso:!!A.avulso,trato:A.trato,tratos:A.tratos||[A.trato],racao:A.rac,racNome:A.racNome,total:A.total,ts0:A.ts0,hora:new Date(A.ts0).toTimeString().slice(0,5),tsF:Date.now(),horaF:new Date().toTimeString().slice(0,5),
      itens:juntaManual(A),origem:A.origem||'',...(A.maisRac?{maisRac:true,mrBaixa:!!A.mrBaixa,...(A.mrBaixa?{mrIns:itensCarga(A.rac,A.itens.reduce((a,x)=>a+(ok(+x.real)?+x.real:0),0)).filter(i=>i.ins&&i.prev>0).map(i=>({ins:i.ins,nome:i.nome,kg:i.prev}))}:{})}:{}),...(A.prevTr?{prevTr:A.prevTr,prevEm:A.prevEm||null}:{}),...(Array.isArray(A.cur)?{cur:A.cur}:{})});
    CG.ativa=null;CG.verDia=A.dia;cLimparSetup();toast('Carregamento salvo');cRender();window.scrollTo({top:0});if(window.atualizarAoFinalizar)atualizarAoFinalizar();})();return;}
  if(a==='apagaCarga'){if(!confirm('Apagar este carregamento?'))return;gDel(b.dataset.id);return cRender();}
}
$('cBox').addEventListener('click',cClique);$('acBox').addEventListener('click',cClique);
function cMuda(e){const t=e.target;
  if(t.id==='cMrRac'){CG.mrRac=t.value||null;cSave();cRender();return;}
  if(t.id==='cSobRac'){CG.sobRac=t.value||null;cSave();cRender();return;}
  if(t.id==='cSobKg'){const v=gNum(t.value);CG.sobKg=v>0?v:0;cSave();cRender();return;}
  if(t.dataset&&t.dataset.cman){CG.man=CG.man||{};const v=gNum(t.value);if(v>0)CG.man[t.dataset.cman]=v;else delete CG.man[t.dataset.cman];cSave();cRender();return;}
  if(t.dataset&&t.dataset.cja){CG.ja=CG.ja||{};const v=gNum(t.value);if(v>0)CG.ja[t.dataset.cja]=v;else delete CG.ja[t.dataset.cja];cSave();cRender();return;}
  if(t.id==='cTrato'){CG.trato=+t.value||null;CG.tAuto=false;cSave();cRender();}
  if(t.id==='cRac'){CG.rac=t.value||null;CG.trato=null;if(CG.rac)CG.passo=Math.max(CG.passo||1,3);cSave();cRender();}
  if(t.id==='cDia'){CG.verDia=t.value||hojeKey();cSave();cRender();}}
$('cBox').addEventListener('change',cMuda);$('acBox').addEventListener('change',cMuda);
function imgCarga(){const dia=CG.verDia||hojeKey(),L=cargasDia(dia);
  enviarImg(`Carregamentos do vagão · ${dB(dia)}`,L.map(c=>{const tp=c.itens.reduce((a,x)=>a+x.prev,0),tr=c.itens.reduce((a,x)=>a+(+x.real||0),0);
    return {cab:`${c.hora} · Trato ${c.trato} · ${c.racNome}`,cols:[['Produto',330,'l'],['Previsto',170,'r'],['Carregado',170,'r'],['Diferença',170,'r']],
      linhas:c.itens.map(x=>[x.nome,nf(x.prev),ok(+x.real)?nf(+x.real):'—',ok(+x.real)?((x.real-x.prev)>0?'+':'')+nf(x.real-x.prev):'']),
      cores:c.itens.map(x=>{const d=x.real-x.prev;return [null,null,null,null,!ok(+x.real)?null:Math.abs(d)/x.prev<=.03?'#5f7a00':Math.abs(d)/x.prev<=.08?'#b26a00':'#b3261e'];}),
      total:['TOTAL',nf(tp),nf(tr),(tr-tp>0?'+':'')+nf(tr-tp)]};}),`Carregamentos ${dB(dia).replace(/\//g,'-')}`);}
function xlsCarga(){const dia=CG.verDia||hojeKey(),L=cargasDia(dia),r=[];
  L.forEach(c=>c.itens.forEach(x=>r.push([xc(dia,'dia'),xc(c.hora),xc(c.trato,'int'),xc(c.racNome),xc(x.nome),xc(x.prev,'int'),xc(ok(+x.real)?+x.real:NaN,'int'),xc(ok(+x.real)?x.real-x.prev:NaN,'int'),xc(ok(+x.ini)?+x.ini:NaN,'int'),xc(ok(+x.fim)?+x.fim:NaN,'int')])));
  gExcel(`Carregamentos ${dB(dia).replace(/\//g,'-')}`,[['Carregamentos',['Data','Hora','Trato','Ração','Produto','Previsto (kg)','Carregado (kg)','Diferença (kg)','Balança início','Balança final'],r,[11,7,7,16,22,12,13,13,13,13]]]);}
$('tabCarga').addEventListener('click',()=>aba('carga'));
window.cAoAbrir=()=>{cLimparSetup();cRender();cBuscarRemoto();};window.cLimparSetup=cLimparSetup;window.cFecha=cFecha;

/* confirmação com aviso em vermelho (ex.: cancelar batida) */
function confirmaVermelho(tit,txt,sim,nao,verde,extra,terc,outra){   // terc: 3º botão (devolve 'x') · outra: {ini,max} botão 'Enviar de outra data' (devolve 'd:AAAA-MM-DD')
   // extra: HTML já montado (escapado) que vai logo abaixo do texto
return new Promise(res=>{   // verde=true: tudo certo (caixa verde em vez do alerta vermelho)
  if(!document.getElementById('cvEstilo')){const st=document.createElement('style');st.id='cvEstilo';st.textContent=`.cvFundo{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px}
.cvCaixa{background:var(--card,#fff);border-radius:16px;max-width:420px;width:100%;padding:20px;border:3px solid #d32f2f;box-shadow:0 10px 40px rgba(0,0,0,.35)}
.cvCaixa h3{margin:0 0 10px;color:#d32f2f;font-size:1.25rem}.cvCaixa p{white-space:pre-line;margin:0 0 18px;color:#d32f2f;font-weight:600;line-height:1.35}
.cvCaixa.verde{border-color:#2e7d32}.cvCaixa.verde h3,.cvCaixa.verde p{color:#2e7d32}.cvCaixa.verde .cvSim{background:#2e7d32;border-color:#2e7d32}
.cvFaltas{display:flex;flex-wrap:wrap;gap:6px 18px;margin:-10px 0 14px;font-size:.8rem;line-height:1.3;color:#33475b}.cvFaltas>div{display:flex;flex-direction:column;min-width:64px}.cvFaltas b{font-size:.82rem;color:#b3261e;margin-bottom:2px}.cvCaixa p.cvPerg{margin-top:0}
.cvCaixa .cvBt{display:grid;gap:10px}.cvCaixa .cvTerc{background:#fff;color:#b3261e;border:2px dashed #d32f2f;font-size:.92rem;padding:11px}.cvCaixa button{padding:14px;font-size:1rem;border-radius:12px}.cvCaixa .cvSim{background:#d32f2f;color:#fff;border-color:#d32f2f}.cvCaixa .cvOutraL{border:2px solid #9aa7b4;border-radius:12px;padding:8px 10px}.cvCaixa .cvOutraL>span{display:block;font-weight:700;color:#11253d;font-size:.9rem;margin-bottom:6px}.cvCaixa .cvData{display:flex;gap:8px;align-items:stretch}.cvCaixa .cvDia{flex:1 1 auto;min-width:0;padding:10px;font-size:1rem;border-radius:10px;border:2px solid #9aa7b4;box-sizing:border-box}.cvCaixa .cvEnvD{flex:0 0 auto;padding:10px 18px;background:#11253d;color:#fff;border-color:#11253d;font-weight:800}.cvCaixa .cvSim.cvSimVerde{background:#2e7d32;border-color:#2e7d32}.cvCaixa .cvNao.cvNaoVerm{background:#d32f2f;color:#fff;border-color:#d32f2f}.cvCaixa .cvTerc.cvTercCima{width:100%;margin:0 0 14px}`;document.head.appendChild(st);}
  const f=document.createElement('div');f.className='cvFundo';
  f.innerHTML=`<div class="cvCaixa${verde?' verde':''}" role="alertdialog"><h3>${verde?'✅':'⚠️'} ${esc(tit)}</h3><p>${esc(txt)}</p>${extra||''}<div class="cvBt"><button class="cvSim${outra&&outra.simVerde?' cvSimVerde':''}">${esc(sim)}</button><button class="cvNao${outra&&outra.naoVerm?' cvNaoVerm':''}">${esc(nao)}</button>${outra?`<div class="cvOutraL"><span>${esc(outra.rotulo||'📅 Selecionar data e enviar')}</span><div class="cvData"><input type="date" class="cvDia" value="${outra.ini||''}"${outra.max?` max="${outra.max}"`:''} aria-label="Data do relatório"><button class="cvEnvD">Enviar</button></div></div>`:''}${terc?`<button class="cvTerc">${esc(terc)}</button>`:''}</div></div>`;
  const fim=v=>{f.remove();res(v);};
  f.querySelector('.cvSim').onclick=()=>fim(true);f.querySelector('.cvNao').onclick=()=>fim(false);f.querySelectorAll('.cvTerc').forEach(b=>b.onclick=()=>fim('x'));   /* 3º botão: também quando vem dentro do extra (acima da pergunta) */
  if(outra){f.querySelector('.cvEnvD').onclick=()=>{const v=f.querySelector('.cvDia').value;if(!v)return;fim('d:'+v);};}
  f.addEventListener('click',e=>{if(e.target===f)fim(false);});document.body.appendChild(f);});}
window.confirmaVermelho=confirmaVermelho;

document.addEventListener('change',e=>{if(e.target&&e.target.id==='cfgComp'){const c=JSON.parse(JSON.stringify(gCfg()));c.compensa=e.target.value==='1';gPut(c);toast(c.compensa?'Compensação ligada':'Compensação desligada');}});

/* ---------- Histórico › Batidas: o que foi carregado no vagão (previsto e carregado de cada ingrediente, data e hora) ---------- */
window.batidasLista=(pa,pb,loc,t)=>gTodos('carga').filter(c=>c.dia>=pa&&c.dia<=pb&&(!loc||loc==='T'||c.local===loc||(!c.local&&false))&&(!t||+c.trato===+t||(c.tratos||[]).includes(+t)))
  .sort((a,b)=>(a.dia+(a.hora||'')).localeCompare(b.dia+(b.hora||'')));  // da primeira batida para a última
/* Batidas · Total do dia: soma de todas as batidas do filtro, um total por insumo */
window.batTotalHTML=L=>{if(!L.length)return '<p class="note">Nenhum carregamento neste filtro.</p>';
  const m=new Map();L.forEach(c=>(c.itens||[]).forEach(x=>{const k=x.nome||'?',o=m.get(k)||{nome:k,p:0,r:0,temR:false};o.p+=+x.prev||0;if(ok(+x.real)){o.r+=+x.real;o.temR=true;}m.set(k,o);}));
  const A=[...m.values()],tp=A.reduce((a,o)=>a+o.p,0),tr=A.reduce((a,o)=>a+o.r,0),d=tr-tp,cls=(dd,p)=>typeof classeDesv==='function'?classeDesv(dd,p):'';
  return `<div class="tablebox"><table class="gTab"><thead><tr><th>Insumos</th><th>Previsto</th><th>Carreg.</th><th>Dif.</th></tr></thead><tbody>${A.map(o=>{const dd=o.r-o.p;return `<tr><td class="c">${esc(o.nome)}</td><td>${nf(o.p)}</td><td>${o.temR?nf(o.r):'—'}</td><td class="${o.temR?cls(dd,o.p):''}">${o.temR?(dd>0?'+':'')+nf(dd):''}</td></tr>`;}).join('')}
    <tr class="grp"><td>Total geral</td><td>${nf(tp)}</td><td>${nf(tr)}</td><td class="${cls(d,tp)}">${(d>0?'+':'')+nf(d)}</td></tr></tbody></table></div>`;};
/* Editar/Apagar batida: dois botões pequenos no fim da lista; tocou → escolhe a batida (window.HBSEL = 'ed' ou 'del') */
window.HBSEL=null;
window.batidasHTML=(L,mostrarDia,semApagar)=>{if(!L.length)return '<p class="note">Nenhum carregamento neste filtro.</p>';
  const podeMexer=!semApagar&&!(typeof modoVer!=='undefined'&&modoVer),sel=podeMexer?window.HBSEL:null;
  /* Editar realizado (senha): vira Aplicar (verde) e Cancelar (vermelho); nada é gravado até Aplicar */
  const fim=podeMexer?`<div class="hPvBtns">${sel?'<div class="row pvImsBtns"><button class="primary" type="button" data-hbap="ok">✓ Aplicar</button><button class="dangerfill" type="button" data-hbap="canc">✕ Cancelar</button></div>'
    :'<button class="dangerfill" type="button" data-hbmodo="ed">✎ Editar realizado</button>'}</div>`:'';
  const PE=window.HBPEND||{};
  return L.map(c=>{const tp=c.itens.reduce((a,x)=>a+(+x.prev||0),0),tr=c.itens.reduce((a,x)=>a+(+x.real||0),0),d=tr-tp,cls=(dd,p)=>typeof classeDesv==='function'?classeDesv(dd,p):'';
    return `<details class="gMais gCarga" open><summary><b>${mostrarDia?diaBR(c.dia).slice(0,5)+' ':''}${esc(c.hora||'')}</b> · ${c.avulso?'Avulso':c.tratos&&c.tratos.length>1?'Tratos '+c.tratos.join('+'):'Trato '+c.trato}${c.local?' · '+(c.local==='C'?'Confinamento':'Pasto'):''} · ${esc(c.racNome||'')} <span class="num">${nf(tr)} kg <i class="${cls(d,tp)}">(${d>0?'+':''}${nf(d)})</i></span></summary>
      <div class="tablebox"><table class="gTab"><thead><tr><th>Hora</th><th>Insumos</th><th>Previsto</th><th>Carreg.</th><th>Dif.</th></tr></thead><tbody>${c.itens.map((x,ci)=>{const dd=x.real-x.prev;return `<tr><td>${esc(x.hora||'')}</td><td class="c">${nomeMan(x)}</td><td>${nf(x.prev)}</td><td>${sel==='ed'?`<input class="bEdIn num" inputmode="numeric" data-hbreal="${c.uid}|${ci}" value="${(c.uid+'|'+ci) in PE?esc(PE[c.uid+'|'+ci]):ok(+x.real)?Math.round(+x.real):''}">`:ok(+x.real)?nf(+x.real):'—'}</td><td class="${ok(+x.real)?cls(dd,x.prev):''}">${ok(+x.real)?(dd>0?'+':'')+nf(dd):''}</td></tr>`;}).join('')}
      <tr class="grp"><td></td><td>Total</td><td>${nf(tp)}</td><td>${nf(tr)}</td><td>${(d>0?'+':'')+nf(d)}</td></tr></tbody></table></div>
      </details>`;}).join('')+fim;};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-hbmodo]');if(!b)return;
  /* botão vermelho: senha 1010 SEMPRE (toda vez que toca) */
  if(b.dataset.hbmodo){if(typeof bloqueado==='function'&&bloqueado())return;if(!await pedirSenhaAcao('Senha para editar o realizado'))return;}window.HBPEND={};
  window.HBSEL=b.dataset.hbmodo||null;if(typeof renderHist==='function')renderHist();
  if(window.HBSEL){const t=document.querySelector('#hBat .gBatFim.gbTopo');if(t)t.scrollIntoView({behavior:'smooth',block:'start'});}});
/* relatório de batidas — tipo: 'sep' (uma imagem por batida), 'juntas' (todas numa imagem, subtotal azul claro + total geral), 'insumo' (total de cada insumo), 'todos' */
const COLB=[['Hora',110,'l'],['Insumos',330,'c'],['Previsto',170,'r'],['Carregado',170,'r'],['Diferença',170,'r']];
const sgnB=d=>(d>0?'+':'')+nf(d),corB=(r,p)=>!ok(+r)||!p?null:Math.abs(r-p)/p<=.03?'#5f7a00':Math.abs(r-p)/p<=.08?'#b26a00':'#b3261e';
function secaoBat(c,sub,semData){const tp=c.itens.reduce((a,x)=>a+x.prev,0),tr=c.itens.reduce((a,x)=>a+(+x.real||0),0);
  return {cab:`${semData?'':diaBR(c.dia).slice(0,5)+' '}${c.hora} · Trato ${c.trato}${c.local?' · '+(c.local==='C'?'Confinamento':'Pasto'):''} · ${c.racNome}`,cols:COLB,
    linhas:c.itens.map(x=>[x.hora||'',x.nome+(x.man>0?` (manual ${nf(x.man)})`:''),nf(x.prev),ok(+x.real)?nf(+x.real):'—',ok(+x.real)?sgnB(x.real-x.prev):'']),
    cores:c.itens.map(x=>[null,null,null,corB(x.real,x.prev)]),
    total:[sub?'SUBTOTAL':'TOTAL','',nf(tp),nf(tr),sgnB(tr-tp)],sub,_p:tp,_r:tr};}
function secsBatJuntas(L){const umDia=new Set(L.map(c=>c.dia)).size===1;const secs=L.map(c=>secaoBat(c,L.length>1,umDia));let GP=0,GR=0;secs.forEach(x=>{GP+=x._p;GR+=x._r;});secs.umaLinha=true;
  if(secs.length>1)secs.totalGeral={cols:COLB,v:['TOTAL - FABRICAÇÃO','',nf(GP),nf(GR),sgnB(GR-GP)]};return secs;}
function secsBatInsumo(L,rot){const m=new Map();L.forEach(c=>c.itens.forEach(x=>{const o=m.get(x.nome)||{p:0,r:0,n:0};o.p+=+x.prev||0;if(ok(+x.real))o.r+=+x.real;o.n++;m.set(x.nome,o);}));
  const ls=[...m.entries()].sort((a,b)=>b[1].p-a[1].p),C=[['Insumos',440,'c'],['Previsto',170,'r'],['Carregado',170,'r'],['Diferença',170,'r']];
  const tp=ls.reduce((a,[,o])=>a+o.p,0),tr=ls.reduce((a,[,o])=>a+o.r,0);
  const s=[{cab:'Utilização de insumos',cols:C,linhas:ls.map(([n,o])=>[n,nf(o.p),nf(o.r),sgnB(o.r-o.p)]),
    cores:ls.map(([,o])=>[null,null,corB(o.r,o.p)])}];s.umaLinha=true;return s;}
window.imgBatidas=async(L,rot,tipo)=>{tipo=tipo||'juntas';const pdf=window.__expPdf;window.__expPdf=false;
  const tit=`FJK - Fabricação de Ração - ${rot}`,base=nomeArq(`Fabricação-${rot.replace(/\//g,'-').replace(/ a /,'_a_')}`),blobs=[],nomes=[];
  try{
    if(tipo==='sep'||tipo==='todos')for(const c of L){const s=[secaoBat(c,false,true)];s.umaLinha=true;blobs.push(await gImagem(tit,s));nomes.push(nomeArq(`${base} (Trato ${c.trato} ${c.hora.replace(':','h')})`)+'.png');}
    if(tipo==='juntas'||tipo==='todos'){const sj=secsBatJuntas(L);if(L.length>1)sj.depois=secsBatInsumo(L,rot);blobs.push(await gImagem(tit,sj));nomes.push(base+(tipo==='todos'?' (carregamentos juntos)':'')+'.png');}
    if(tipo==='insumo'||tipo==='todos'){blobs.push(await gImagem(tit,secsBatInsumo(L,rot)));nomes.push(base+' (por insumo).png');}
    if(pdf)return await compartilharArquivo(await pngsParaPdf(blobs),base+'.pdf','application/pdf');
    if(blobs.length===1)return await compartilharArquivo(blobs[0],nomes[0],'image/png');
    return await compartilharVarios(blobs,nomes);
  }catch(e){console.error(e);toast(pdf?'Não consegui gerar o PDF':'Não consegui gerar a imagem');}};
window.xlsBatidas=(L,rot)=>{const r=[];L.forEach(c=>c.itens.forEach(x=>r.push([xc(c.dia,'dia'),xc(c.hora),xc(x.hora||''),xc(c.trato,'int'),xc(c.local==='C'?'Confinamento':c.local==='P'?'Pasto':''),xc(c.racNome),xc(x.nome),xc(x.prev,'int'),xc(ok(+x.real)?+x.real:NaN,'int'),xc(ok(+x.real)?x.real-x.prev:NaN,'int'),xc(ok(+x.ini)?+x.ini:NaN,'int'),xc(ok(+x.fim)?+x.fim:NaN,'int')])));
  /* aba das batidas (uma linha por batida) e aba da utilização de insumos (soma de todas as batidas) */
  const rb=L.map(c=>{const tp=c.itens.reduce((a,x)=>a+x.prev,0),tr=c.itens.reduce((a,x)=>a+(+x.real||0),0);return [xc(c.dia,'dia'),xc(c.hora),xc(c.trato,'int'),xc(c.local==='C'?'Confinamento':c.local==='P'?'Pasto':''),xc(c.racNome),xc(tp,'int'),xc(tr,'int'),xc(tr-tp,'int')];});
  const mi=new Map();L.forEach(c=>c.itens.forEach(x=>{const o=mi.get(x.nome)||{p:0,r:0};o.p+=+x.prev||0;if(ok(+x.real))o.r+=+x.real;mi.set(x.nome,o);}));
  const ri=[...mi.entries()].sort((a,b)=>b[1].p-a[1].p).map(([n,o])=>[xc(n),xc(o.p,'int'),xc(o.r,'int'),xc(o.r-o.p,'int')]);
  gExcel(`Fabricação-${rot.replace(/\//g,'-').replace(/ a /,'_a_')}`,[['Fabricação',['Data','Início carregamento','Hora insumo','Trato','Local','Ração','Insumo','Previsto (kg)','Carregado (kg)','Diferença (kg)','Balança início','Balança final'],r,[11,9,9,7,13,16,22,12,13,13,13,13]],
    ['Por carregamento',['Data','Início','Trato','Local','Ração','Previsto (kg)','Carregado (kg)','Diferença (kg)'],rb,[11,9,7,13,18,13,14,14]],
    ['Utilização de insumos',['Insumo','Previsto (kg)','Carregado (kg)','Diferença (kg)'],ri,[24,13,14,14]]]);};
/* Histórico › Batidas: ✎ editar (kg de cada insumo) e ✕ apagar, com a senha 1010 */
document.addEventListener('click',async e=>{const b=e.target.closest('[data-hbdel]');if(!b)return;if(typeof bloqueado==='function'&&bloqueado())return;
  if(window.HBSEL!=='ed'&&!await pedirSenhaAcao('Senha para excluir'))return;if(!await confirmaVermelho('Deseja realmente excluir este carregamento?','Some do histórico, dos relatórios e do estoque.','Sim, excluir','Não'))return;gDel(b.dataset.hbdel);toast('Carregamento excluído');if(typeof renderHist==='function')renderHist();});
document.addEventListener('change',e=>{const i=e.target.closest&&e.target.closest('[data-hbreal]');if(!i||window.HBSEL!=='ed')return;
  const [uid,ix]=i.dataset.hbreal.split('|'),c=G.it[uid];if(!c||c.del)return;const x=JSON.parse(JSON.stringify(c)),it=x.itens[+ix];if(!it)return;
  const v=gNum(i.value);if(i.value.trim()!==''&&!(v>=0&&v<=60000)){toast('Digite uma quantidade válida');i.value=ok(+it.real)?Math.round(+it.real):'';return;}
  window.HBPEND=window.HBPEND||{};window.HBPEND[i.dataset.hbreal]=i.value.trim();i.classList.add('mudou');});
/* Aplicar: grava o que mudou · Cancelar: volta tudo como estava */
document.addEventListener('click',e=>{const b=e.target.closest('[data-hbap]');if(!b)return;const P=window.HBPEND||{};let n=0;
  if(b.dataset.hbap==='ok'){const por={};Object.entries(P).forEach(([k,t])=>{const [uid,ix]=k.split('|');const c=G.it[uid];if(!c||c.del)return;
      if(!por[uid])por[uid]=JSON.parse(JSON.stringify(c));const it=por[uid].itens[+ix];if(!it)return;const v=t===''?null:gNum(t);if((ok(+it.real)?Math.round(+it.real):null)===(v==null?null:Math.round(v)))return;it.real=v;n++;});
    Object.values(por).forEach(x=>gPut(x));toast(n?`Realizado alterado em ${n} produto(s)`:'Nada foi alterado');}
  else toast(Object.keys(P).length?'Alteração cancelada: ficou como estava':'Cancelado');
  window.HBPEND={};window.HBSEL=null;if(typeof renderHist==='function')renderHist();});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-hbrmit]');if(!b||window.HBSEL!=='ed')return;
  const [uid,ix]=b.dataset.hbrmit.split('|'),c=G.it[uid];if(!c||c.del)return;const it=c.itens[+ix];if(!it)return;
  if(!await confirmaVermelho(`Deseja realmente excluir ${it.nome} deste carregamento?`,`${nf(+it.real||0)} kg carregado. Some do histórico, dos relatórios e do estoque.`,'Sim, excluir','Não'))return;
  const x=JSON.parse(JSON.stringify(c));x.itens.splice(+ix,1);if(!x.itens.length){gDel(uid);toast('Carregamento excluído');}else{x.total=x.itens.reduce((a,y)=>a+(+y.prev||0),0);gPut(x);toast(`${it.nome} excluído do carregamento`);}
  if(typeof renderHist==='function')renderHist();});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-hbed]');if(!b)return;if(typeof bloqueado==='function'&&bloqueado())return;const c=G.it[b.dataset.hbed];if(!c||c.del)return;
  if(!await pedirSenhaAcao('Senha para editar'))return;
  const f=document.createElement('div');f.className='cvFundo';
  /* editar a batida: muda o kg de cada produto, exclui um produto (✕) ou exclui a batida inteira */
  f.innerHTML=`<div class="cvCaixa gBatEd" style="border-color:#2e6b2f"><h3 style="color:#2e6b2f">✎ Editar carregamento · ${esc(diaBR(c.dia).slice(0,5))} ${esc(c.hora||'')}</h3>
    <label>Data<input type="date" id="bedDia" value="${esc(c.dia)}"></label><label>Hora<input type="time" id="bedHora" value="${esc(c.hora||'')}"></label>
    ${c.itens.map((x,i)=>`<div class="bedLin" data-bedlin="${i}"><label>${esc(x.nome)} · previsto ${nf(x.prev)} kg<input class="num" inputmode="decimal" data-bed="${i}" value="${ok(+x.real)?+x.real:''}" placeholder="kg carregado"></label></div>`).join('')}
    <p class="note" id="bedAviso"></p>
    <div class="cvBt"><button class="cvSim" style="background:#2e6b2f;border-color:#2e6b2f">Salvar</button><button class="cvNao">Cancelar</button></div></div>`;
  document.body.appendChild(f);f.querySelector('.cvNao').onclick=()=>f.remove();const rm=new Set();
  f.querySelectorAll('[data-bedrm]').forEach(bt=>bt.onclick=()=>{const i=+bt.dataset.bedrm,lin=f.querySelector(`[data-bedlin="${i}"]`);if(rm.has(i)){rm.delete(i);lin.classList.remove('bedRm');bt.textContent='✕';}else{rm.add(i);lin.classList.add('bedRm');bt.textContent='↩';}
    f.querySelector('#bedAviso').textContent=rm.size?`${rm.size} produto(s) serão excluídos ao salvar (↩ desfaz).`:'';});
  if(f.querySelector('.cvExc'))f.querySelector('.cvExc').onclick=async()=>{if(!await confirmaVermelho('Excluir o carregamento inteiro?','Some do histórico, dos relatórios e do estoque.','Sim, excluir','Não'))return;gDel(c.uid);f.remove();window.HBSEL=null;toast('Carregamento excluído');if(typeof renderHist==='function')renderHist();};
  f.querySelector('.cvSim').onclick=async()=>{const x=JSON.parse(JSON.stringify(c));f.querySelectorAll('[data-bed]').forEach(inp=>{const v=gNum(inp.value);x.itens[+inp.dataset.bed].real=ok(v)?v:null;});
    if(rm.size){const nomes=[...rm].map(i=>x.itens[i].nome).join(', ');if(!await confirmaVermelho(`Excluir ${rm.size} produto(s) do carregamento?`,nomes+'. Some do histórico, dos relatórios e do estoque.','Sim, excluir','Não'))return;
      x.itens=x.itens.filter((_,i)=>!rm.has(i));if(!x.itens.length){gDel(c.uid);f.remove();window.HBSEL=null;toast('Carregamento excluído');if(typeof renderHist==='function')renderHist();return;}
      x.total=x.itens.reduce((a,y)=>a+(+y.prev||0),0);}
    const d=f.querySelector('#bedDia').value,h=f.querySelector('#bedHora').value;if(d)x.dia=d;if(h)x.hora=h;gPut(x);f.remove();window.HBSEL=null;toast('Carregamento alterado');if(typeof renderHist==='function')renderHist();};});

/* ---------- Gestão › Currais: nome, tipo (confinamento/pasto) e ativo/inativo ---------- */
function tCurrais(){const A=window.curraisApi;if(!A)return '';const L=A.lista().map(n=>({n,i:A.info(n)}));
  const lotesEm=n=>gTodos('lote').filter(l=>cabPres(l,hojeKey())>0&&curralEm(l,hojeKey())===n).length;
  const item=x=>`<button class="gItem${x.i.inativo?' gInativa':''}" data-g="ir" data-t="curForm" data-id="${esc(x.n)}"><div class="gItemTopo"><b>${esc(x.n)}${x.i.tag?' <small title="Tem tag">🏷</small>':''}</b><span class="gCurNt">${window.prevApi?(n=>`${n} trato${n>1?'s':''}`)(prevApi.nTratos(x.n)):''}</span><span class="pill${lotesEm(x.n)?' done':''}">${x.i.inativo?'inativo':lotesEm(x.n)?lotesEm(x.n)+' lote(s)':'sem lote'}</span></div></button>`;
  const grupo=(tit,arr,k)=>{if(!arr.length)return '';const ab=gCurAb.has(k);return `<button type="button" class="gGrpCab${ab?' aberto':''}" data-g="curGrp" data-k="${k}"><span>${tit}</span><small>${arr.length} curral(is)</small><em class="gGrpDica">${ab?'clique para fechar':'clique para abrir'}</em><span class="gLoteSeta">▼</span></button>${ab?`<div class="gGrpCorpo">${arr.map(item).join('')}</div>`:''}`;};
  const at=L.filter(x=>!x.i.inativo),ina=L.filter(x=>x.i.inativo);
  return `<section class="panel"><h2>Currais</h2><p class="note">O local diz se o curral é do confinamento ou do pasto; vale para os filtros, o Carregar e o Fornecer. Inativo não aparece no Previsto, no Fornecer nem nos lotes (os registros continuam).</p>
    <div class="gAcoes gCurAc"><button class="lima" data-g="ir" data-t="curForm">+ Novo curral</button><button data-g="ir" data-t="mudCur">↔ Mudar animais de curral</button><button data-g="ir" data-t="trocaCur">⇄ Inverter lotes entre currais</button><button class="gCurAcF" data-g="ir" data-t="curNt">🔁 Qtd de tratos por curral</button><button class="gCurAcF" data-g="ir" data-t="curOrd">↕ Ordem de trato</button></div>
    ${grupo(ICO_C+' Confinamento',at.filter(x=>x.i.tipo==='C'),'C')}${grupo('🌿 Pasto',at.filter(x=>x.i.tipo==='P'),'P')}${grupo('Sem tipo',at.filter(x=>x.i.tipo!=='C'&&x.i.tipo!=='P'),'S')}${grupo('⏸ Inativos',ina,'I')}${mudHistHTML()}</section>`;}
/* ---------- histórico das mudanças de curral (recolhido no fim de Currais): editar e excluir pedem senha ---------- */
function mudHist(){const R=[];gTodos('lote').forEach(l=>{const cs=(l.curr||[]).slice().sort((a,b)=>a.desde<b.desde?-1:1);
  cs.forEach((x,i)=>{if(!i)return;const ant=cs[i-1];if(ant.c===x.c)return;R.push({l,desde:x.desde,de:x.de||ant.c,para:x.c,obs:x.obs||''});});});
  return R.sort((a,b)=>a.desde!==b.desde?(a.desde<b.desde?1:-1):alfa(a.l.nome,b.l.nome));}
function mudHistHTML(){const R=mudHist(),ab=gCurAb.has('M');
  const lin=r=>`<div class="gItem" style="cursor:default"><div class="gItemTopo"><b>${dB(r.desde)} · ${esc(r.de)} → ${esc(r.para)}</b><span class="pill">${esc(r.l.nome)}</span></div>
    ${r.obs?`<small style="display:block;white-space:pre-line">${esc(r.obs)}</small>`:''}
    ${typeof modoVer!=='undefined'&&modoVer?'':`<div class="row" style="margin-top:6px"><button class="mini" data-g="mudHEd" data-id="${r.l.uid}" data-o="${r.desde}">✏ Editar</button><button class="mini danger" data-g="mudHRm" data-id="${r.l.uid}" data-o="${r.desde}">🗑 Excluir</button></div>`}</div>`;
  return `<button type="button" class="gGrpCab${ab?' aberto':''}" data-g="curGrp" data-k="M"><span>📋 Mudanças de curral</span><small>${R.length} mudança(s)</small><em class="gGrpDica">${ab?'clique para fechar':'clique para abrir'}</em><span class="gLoteSeta">▼</span></button>${ab?`<div class="gGrpCorpo">${R.length?R.map(lin).join(''):'<p class="note">Nenhuma mudança registrada.</p>'}</div>`:''}`;}
function tMudEd(t){const l=G.it[t.id],x=l&&(l.curr||[]).find(z=>z.desde===t.o);if(!l||!x)return `${voltar('Currais')}<section class="panel"><p class="note">Mudança não encontrada.</p></section>`;
  const cs=(l.curr||[]).slice().sort((a,b)=>a.desde<b.desde?-1:1),i=cs.indexOf(x),de=x.de||(cs[i-1]||{}).c||'';
  return `${voltar('Currais')}<section class="panel"><h2>✏ Editar mudança de curral</h2><p class="note"><b>${esc(l.nome)}</b> · saiu do ${esc(de)}</p>
    <div class="gForm">${[{k:'meD',l:'Curral de destino',t:'sel',busca:1,op:opCurrais(x.c,false),v:x.c},{k:'meDia',l:'A partir de',t:'dia',v:x.desde}].map(campo).join('')}
      <div class="gCampo"><label for="gf_meObs">Observação</label><textarea id="gf_meObs" rows="2" style="width:100%;box-sizing:border-box;resize:vertical;font:inherit">${esc(x.obs||'')}</textarea></div></div>
    <button class="primary" data-g="mudHSalva" data-id="${l.uid}" data-o="${x.desde}">Salvar alteração</button></section>`;}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-g="mudHEd"],[data-g="mudHRm"],[data-g="mudHSalva"]');if(!b)return;e.preventDefault();e.stopPropagation();
  if(typeof bloqueado==='function'&&bloqueado())return;const a=b.dataset.g,id=b.dataset.id,desde=b.dataset.o,l0=G.it[id];if(!l0)return toast('Lote não encontrado');
  if(a==='mudHEd'){if(window.pedirSenhaAcao&&!await pedirSenhaAcao('Senha para editar'))return;GT={t:'mudEd',id,o:desde};gRender();window.scrollTo({top:0});return;}
  if(a==='mudHRm'){if(window.pedirSenhaAcao&&!await pedirSenhaAcao('Senha para excluir'))return;
    const x=(l0.curr||[]).find(z=>z.desde===desde);if(!x)return;const cs=(l0.curr||[]).slice().sort((p,q)=>p.desde<q.desde?-1:1),ant=cs[cs.indexOf(x)-1];
    if(!await confirmaVermelho('Excluir esta mudança de curral?',`${l0.nome}: ${x.de||(ant||{}).c||''} → ${x.c} em ${dB(desde)}. O lote volta a ficar no ${(ant||{}).c||'curral anterior'} a partir dessa data.`,'Sim, excluir','Não'))return;
    const l=JSON.parse(JSON.stringify(l0));l.curr=(l.curr||[]).filter(z=>z.desde!==desde);gPut(l);recalcCurral(x.c,desde);if(ant)recalcCurral(ant.c,desde);
    toast('Mudança excluída');const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='mudHSalva'){const para=fv('meD'),d=fv('meDia'),obs=(($('gf_meObs')||{}).value||'').trim();if(!para||!d)return toast('Escolha o destino e a data');
    if(d<l0.ent.dia)return toast('A data é antes da entrada do lote');const l=JSON.parse(JSON.stringify(l0)),x=(l.curr||[]).find(z=>z.desde===desde);if(!x)return;
    if(d!==desde&&l.curr.some(z=>z.desde===d))return toast('Já tem outra mudança deste lote nessa data');
    const velho=x.c;l.curr=l.curr.filter(z=>z.desde!==desde);const n={c:para,de:x.de,ts:x.ts||Date.now(),ed:Date.now()};if(obs)n.obs=obs;Object.keys(n).forEach(k=>n[k]==null&&delete n[k]);setHist(l.curr,d,n);gPut(l);
    const d0=d<desde?d:desde;[velho,para,x.de].filter(Boolean).forEach(c=>recalcCurral(c,d0));toast('Mudança alterada');GT={t:'currais'};gCurAb.add('M');gRender();window.scrollTo({top:0});}},true);
/* ordem de trato: a mesma do "↕ Alterar ordem" do Previsto (S.cadastro). Muda aqui ou lá, vale para os dois.
   Só lista os currais em uso; os outros ficam no mesmo lugar do cadastro */
function curOrdLista(){return (S.cadastro||[]).slice();}   /* todos os currais e áreas, com ou sem lote: a ordem já fica pronta para quando entrar gado */
function tCurOrd(t){if(!t.ord)t.ord=curOrdLista();const L=t.ord,mud=JSON.stringify(L)!==JSON.stringify(curOrdLista());
  const am=somaDias(hojeKey(),1),loc=n=>(linhaDe(n)==='P'?'🌿 Pasto':'Confinamento')+((()=>{try{const i=window.curraisApi&&curraisApi.info(n);if(i&&i.inativo)return ' · inativo';return typeof curralAtivo==='function'&&!curralAtivo(n)&&!curralAtivo(n,am)?' · sem lote':'';}catch(e){return '';}})());
  return `<section class="panel"><h2>↕ Ordem de trato</h2><p class="note">Toque em ▲ ▼ para mudar a ordem em que os currais aparecem no Previsto, no Carregar e no Fornecer. É a mesma ordem do "↕ Alterar ordem" do Previsto: mudar aqui ou lá vale para os dois.</p>
    <div class="gOrdLista">${L.map((n,i)=>`<div class="gOrdLin"><b class="gOrdN">${i+1}</b><span><b>${esc(n)}</b><small>${esc(loc(n))}</small></span><button type="button" class="mini" data-g="curOrdMv" data-i="${i}" data-n="-1"${i?'':' disabled'} aria-label="Subir">▲</button><button type="button" class="mini" data-g="curOrdMv" data-i="${i}" data-n="1"${i<L.length-1?'':' disabled'} aria-label="Descer">▼</button></div>`).join('')||'<p class="note">Nenhum curral em uso.</p>'}</div>
    <div class="row pvImsBtns" style="margin-top:12px"><button class="primary" type="button" data-g="curOrdOk"${mud?'':' disabled'}>✓ Aplicar</button><button class="dangerfill" type="button" data-g="curOrdCanc">✕ Cancelar</button></div></section>`;}
document.addEventListener('click',e=>{const b=e.target.closest('#gBox [data-g="curOrdMv"],#gBox [data-g="curOrdOk"],#gBox [data-g="curOrdCanc"]');if(!b||GT.t!=='curOrd')return;e.preventDefault();e.stopPropagation();
  if(typeof bloqueado==='function'&&bloqueado())return;const L=GT.ord||curOrdLista();
  if(b.dataset.g==='curOrdMv'){const i=+b.dataset.i,j=i+(+b.dataset.n);if(j<0||j>=L.length)return;[L[i],L[j]]=[L[j],L[i]];GT.ord=L;const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(b.dataset.g==='curOrdCanc'){toast('Cancelado: ficou como estava');return gVoltar();}
  /* aplica: os currais em uso entram na nova ordem, nos lugares que eles já ocupavam no cadastro */
  const em=new Set(L),cad=(S.cadastro||[]).slice();let k=0;const novo=cad.map(n=>em.has(n)?L[k++]:n);
  S.cadastro=novo;if(typeof marcarPrev==='function')marcarPrev();try{render();}catch(_){}toast('Ordem de trato aplicada');gVoltar();},true);
/* editar a quantidade de tratos de vários currais de uma vez (lista com todos) */
function tCurNt(){const P=window.prevApi,lt=GT.ntLoc||'T',N=typeof tratosAtivos==='function'?tratosAtivos().length:3;
  const CA=window.curraisApi,ord0=CA&&CA.lista?CA.lista():(S.cadastro||[]),A=ord0.filter(n=>typeof curralAtivo!=='function'||curralAtivo(n)),cads=A.filter(n=>lt==='T'||linhaDe(n)===lt);
  /* igual à tela de Currais: primeiro Confinamento, depois Pasto, na ordem do cadastro */
  const tipo=n=>{const t=CA&&CA.info?CA.info(n).tipo:linhaDe(n);return t==='C'?0:t==='P'?1:2;},GR=[[0,ICO_C+' Confinamento'],[1,'🌿 Pasto'],[2,'Sem tipo']];
  const LO=window.LOC_OPS||[['T','Todos'],['C','Confinamento'],['P','Pasto']];
  return `${voltar('Currais')}<section class="panel"><h2>🔁 Quantidade de tratos por curral</h2>
    <p class="note">Mude os que quiser e toque em <b>Salvar todos</b> no fim. O previsto de hoje já é redividido nos currais alterados.</p>
    ${typeof selSetas==='function'?`<div class="gCoLocNav">${selSetas('Local',LO,Math.max(0,LO.findIndex(o=>o[0]===lt)),'data-g="ntLocP" data-n','data-ntlsel="1"')}</div>`:''}
    <div class="gNtLista">${GR.map(([g,tit])=>{const cs=cads.filter(n=>tipo(n)===g);if(!cs.length)return '';return `<div class="gNtGrp">${tit} <small>${cs.length} curral(is)</small></div>`+cs.map(cu=>{const n=P?P.nTratos(cu):1;return `<label class="gNt"><span>${esc(cu)}</span><select data-ntm="${esc(cu)}" data-ori="${n}">${Array.from({length:N},(_,k)=>k+1).map(x=>`<option value="${x}"${x===n?' selected':''}>${x} trato${x>1?'s':''}</option>`).join('')}</select></label>`;}).join('');}).join('')||'<p class="note">Nenhum curral ativo nesse local.</p>'}</div>
    <button class="primary" data-g="salvaNtM" style="margin-top:12px">💾 Salvar todos</button></section>`;}
document.addEventListener('change',e=>{const s_=e.target.closest&&e.target.closest('#gBox select[data-ntm]');if(s_)s_.closest('.gNt').classList.toggle('gNtMud',s_.value!==s_.dataset.ori);
  if(e.target.matches&&e.target.matches('#gBox select[data-ntlsel]')&&GT.t==='curNt'){GT.ntLoc=e.target.value;gRender();}});
document.addEventListener('click',e=>{const b=e.target.closest('#gBox [data-g="salvaNtM"],#gBox [data-g="ntLocP"]');if(!b||GT.t!=='curNt')return;e.preventDefault();e.stopPropagation();
  if(b.dataset.g==='ntLocP'){const O=(window.LOC_OPS||[['T'],['C'],['P']]).map(o=>o[0]),i=Math.max(0,O.indexOf(GT.ntLoc||'T'));GT.ntLoc=O[Math.max(0,Math.min(O.length-1,i+(+b.dataset.n)))];return gRender();}
  if(typeof bloqueado==='function'&&bloqueado())return;
  const mud=[...document.querySelectorAll('#gBox select[data-ntm]')].filter(x=>x.value!==x.dataset.ori);if(!mud.length)return toast('Nada mudou');
  mud.forEach(x=>aplicarNT(x.dataset.ntm,+x.value));toast(`${mud.length} curral(is) salvo(s)`);const y=window.scrollY;gRender();window.scrollTo({top:y});},true);
function tCurForm(t){const A=window.curraisApi,n=t.id||'',i=n?A.info(n):{tipo:'C',inativo:false};
  return `${voltar()}<section class="panel"><h2>${n?'Curral '+esc(n):'Novo curral'}</h2>
    <div class="gForm">${campo({k:'cnome',l:'Nome do curral',v:n,ph:'Ex.: C-11 ou P-REPRESA-2'})}
    ${campo({k:'ctipo',l:'Local',t:'sel',op:[['C','🏠 Confinamento'],['P','🌿 Pasto']],v:i.tipo==='P'?'P':'C'})}
    ${(()=>{const N=typeof tratosAtivos==='function'?tratosAtivos().length:3,nt=n&&window.prevApi?prevApi.nTratos(n):(i.tipo==='P'?1:Math.min(3,N));
      return campo({k:'cnt',l:'Quantidade de tratos por dia',t:'sel',op:Array.from({length:N},(_,k)=>[String(k+1),`${k+1} trato${k?'s':''}`]),v:String(Math.min(nt,N))})+`<p class="note gCampo">Em quantas vezes o total do dia do curral é dividido (a divisão em % fica em Config. › Tratos). Ao salvar, o previsto de hoje já é redividido.</p>`;})()}
    ${n?'':campo({k:'catv',l:'Situação',t:'sel',op:[['1','Ativo'],['0','Inativo (pausado)']],v:i.inativo?'0':'1'})}
    ${n?'':`<p class="note gCampo"><b>Inativo</b> só tira o curral do previsto, do carregar, do fornecer e da leitura de cocho. Não apaga nada: o lote, os custos e o histórico continuam, dá para lançar a venda e tirar o relatório normalmente, e você pode voltar para <b>Ativo</b> quando quiser.</p>`}
    <div class="gCampo"><label for="gf_ctag">Tag do curral (leitor de tag)</label><div class="gTagLin"><input type="text" id="gf_ctag" value="${esc(i.tag||'')}" placeholder="Ex.: E28011C1200001D461D50375" autocomplete="off" autocapitalize="characters"><button type="button" class="mini lima" data-g="lerTag">🏷 Ler tag</button></div><p class="note" id="gTagMsg">Toque em Ler tag e passe o leitor na tag deste curral. Pode também digitar o código.</p></div></div>
    <button class="primary" data-g="salvaCur" data-id="${esc(n)}">Salvar curral</button></section>
    ${n?`<section class="panel"><h2>Situação</h2><p class="note">${i.inativo?'<b>Inativo (pausado)</b>: não aparece no previsto, carregar, fornecer nem leitura. Nada foi apagado: lote, custos e histórico continuam, e dá para lançar venda e relatório normalmente.':'<b>Ativo</b>: aparece no previsto, carregar, fornecer e leitura. Inativar só pausa: não apaga nada e dá para reativar quando quiser.'}</p>
      <button class="${i.inativo?'lima':'danger'}" data-g="curAtiva" data-id="${esc(n)}">${i.inativo?'✓ Reativar curral':'⏸ Inativar curral'}</button>
      ${(()=>{const u=curUsoTxt(n);return u?`<p class="note">Não dá para apagar: já foi usado (${esc(u)}). Se não vai usar mais, deixe inativo.</p>`:`<button class="danger" data-g="apagaCur" data-id="${esc(n)}">🗑 Apagar curral</button><p class="note">Só aparece porque este curral nunca teve lote, trato nem leitura.</p>`;})()}</section>`:''}`;}
document.addEventListener('click',e=>{const b=e.target.closest('#gBox [data-g="salvaCur"]');if(!b)return;if(typeof bloqueado==='function'&&bloqueado())return;
  const A=window.curraisApi,n=b.dataset.id,nome=fv('cnome'),tag=String(fv('ctag')).toUpperCase().replace(/[^0-9A-F]/g,''),info={tipo:fv('ctipo')==='P'?'P':'C',inativo:$('gf_catv')?fv('catv')==='0':!!(n&&A.info(n).inativo),tag};
  if(tag&&tag.length<8)return toast('Tag muito curta: confira o código');
  if(tag){const outro=A.lista().find(x=>x!==n&&String(A.info(x).tag||'').toUpperCase()===tag);if(outro)return toast(`Esta tag já está no ${outro}`);}
  if(window.tagCaptura)tagCaptura(null);
  const erro=n?A.salvar(n,nome,info):A.novo(nome,info);if(erro)return toast(erro);
  {const nt=+fv('cnt'),cu=String(nome||n).trim();if(nt>=1&&window.prevApi&&(!n||prevApi.nTratos(cu)!==nt))aplicarNT(cu,nt);}
  toast('Curral salvo');gVoltar();},true);

document.addEventListener('click',e=>{const b=e.target.closest('#gBox [data-g="lerTag"]');if(!b)return;const inp=$('gf_ctag'),m=$('gTagMsg');if(!inp)return;
  if(!window.tagCaptura){toast('Leitor de tag indisponível');return;}
  tagCaptura('gf_ctag',m);},true);
/* novo lote: escolheu Confinamento ou Pasto → a lista mostra só os currais desse tipo */
document.addEventListener('change',e=>{if(e.target.id==='gf_sistema'&&GT.t==='entNova')GT.sis=e.target.value;if(e.target.id!=='gf_sistema'||(GT.t!=='loteForm'&&GT.t!=='entNova'))return;const c=$('gf_curral');if(!c)return;
  const ops=opCurraisTipo(tipoDoSistema(e.target.value));c.innerHTML=ops.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('');});

/* Lotes: exportar a lista (com o filtro de local) em imagem e Excel */
function linhasLotes(enc){const hj=hojeKey(),X=gCtx(),loc=gLoc,noLocal=l=>loc==='T'||linhaDe(curralEm(l,fimLote(l)||hj))===loc;
  const todos=gTodos('lote').filter(noLocal).filter(l=>!gLotCur||curralEm(l,fimLote(l)||hj)===gLotCur),L=enc?todos.filter(l=>!ativo(l)).sort(porNome):todos.filter(ativo).sort(porCurral);
  return L.map(l=>{const fim=fimLote(l),ref=fim&&fim<hj?fim:hj,m=mediaLote(l,X),C=calcLoteFix(l),r=racaoEm(l,ref);
    return {c:curralEm(l,ref)||'',nome:l.nome,desc:[sexoTxt(l.sexo),l.raca,catNorm(l.cat)].filter(Boolean).join(' · '),rac:r?r.nome:'',cab:cabPres(l,ref),pe:pesoEntMed(l)||0,pp:pesoEm(l,ref),
      dias:Math.max(0,difDias(l.ent.dia,ref)),dct:m.n,...(()=>{const A=ativo(l)?projAbate(l):null;return A?{pf:A.peso,ad:A.dia,af:difDias(hj,A.dia),apor:A.por}:{pf:NaN,ad:'',af:NaN,apor:''};})(),mn:m.n?m.mn/m.n:NaN,ms:m.nms?m.ms/m.nms:NaN,ims:m.nms?m.pv/m.nms:NaN,...(()=>{const V=vendaEst(l,C),cb=cabPres(l,ref),dd=Math.max(0,difDias(l.ent.dia,ref)),rc=ok(V.res)&&cabRes(C)>0?V.res/cabRes(C):NaN;return {ve:V.venda,vr:V.res,vreal:!!V.real,rc,rcd:ok(rc)&&dd?rc/dd:NaN};})(),cd:C.custoCabDia,ctr:C.cabE?(C.alim+C.op)/C.cabE:NaN,cco:C.cabE?C.compra/C.cabE:NaN,ct:C.cabE?C.custo/C.cabE:NaN,tot:C.custo,ent:l.ent.dia,fim:fim||''};});}
/* lotes arquivados: as informações do relatório final de cada lote (compra pelo preço da @ vendida, igual ao relatório final) */
function linhasFinal(){const hj=hojeKey(),loc=gLoc,noLocal=l=>loc==='T'||linhaDe(curralEm(l,fimLote(l)||hj))===loc;
  const L=gTodos('lote').filter(noLocal).filter(l=>!ativo(l)&&(!gLotCur||curralEm(l,fimLote(l)||hj)===gLotCur)).filter(l=>{const f=fimLote(l)||'';return (!gArqIni||f>=gArqIni)&&(!gArqFim||f<=gArqFim);}).filter(l=>gResFil==='T'||(gResFil==='N')===resDesc(l)).filter(l=>!gArqSel||!gArqDesm.has(l.uid)).sort((a,b)=>(fimLote(a)||'').localeCompare(fimLote(b)||'')||porNome(a,b)),old=RELCMP;   // mesmo filtro da tela (Relatório OK/NÃO) e só os marcados
  const R=L.map(l=>{const C=calcLoteFix(l);const fim=fimLote(l)||hj,vendas=C.vendas||[],kgV=vendas.reduce((a,s)=>a+s.cab*s.peso,0);
    const pSai=pSaiT(C);
    return {c:curralEm(l,fim)||'',loc:linhaDe(curralEm(l,fim)||'')==='P'?'Pasto':'Confinamento',nome:l.nome,desc:[sexoTxt(l.sexo),l.raca,catNorm(l.cat)].filter(Boolean).join(' · '),ent:l.ent.dia,fim,dias:C.dias,
      cabE:C.cabE,cabV:C.cabV,mortes:C.mortes||0,pe:C.pesoE,ps:pSai,gc:ok(pSai)?pSai-C.pesoE:NaN,gmd:C.gmdV,arrE:C.pesoE/30,arrS:ok(pSai)?pSai/30:NaN,apc:(C.cabVA!=null?C.cabVA:C.cabV)?C.arrProd/(C.cabVA!=null?C.cabVA:C.cabV):NaN,arrProd:C.arrProd,arrV:C.arrV,
      rc:rcMedVendas(vendas),ms:C.msCab,conv:C.conv,pr:C.precoArr,rec:(C.receita||0)+(C.recInt||0),compra:C.compra,cust:C.custo,custCab:C.cabE?C.custo/C.cabE:NaN,
      lucro:C.lucro,lucroCab:C.lucroCab,lucroArr:C.lucroArr,rentab:C.rentab,rentabM:C.rentabM,base:cmpFixTxt(l),X:extrasFinal(l,C),baseC:(f=>f.m==='venda'?'@ vendida':f.m==='lanc'?'lançado':rs(f.pr)+'/@')(cmpFixDe(l))};});
  return R;}
/* todos os números dos quadros do relatório final (mesmas contas do canvasLote), para o resumo dos arquivados */
function extrasFinal(l,C){const F=efLote(C),cabR=C.cabE-(C.cabT||0)-(C.faltas||0),cSC=(C.alim||0)+(C.op||0)+(C.outros||0),mnL=C.R.custoR>0&&ok(C.alim)?C.R.mn*C.alim/C.R.custoR:C.R.mn;
  const vendas=C.vendas||[],trsVI=(C.trs||[]).filter(s=>+s.vi>0),arrI=trsVI.reduce((a,s)=>a+(+s.cab||0)*(+s.peso||0)*(+s.rcV||50)/100/15,0),recI=trsVI.reduce((a,s)=>a+(+s.vi||0),0),cabI=trsVI.reduce((a,s)=>a+(+s.cab||0),0),brV=vendas.reduce((a,s)=>a+valorVenda(s)+(+s.desc||0),0);
  let sPV=0,sPA=0;vendas.forEach(s=>{const a=arrobaVenda(s),pv=+s.pesoVT>0?+s.pesoVT:(+s.cab||0)*(+s.peso||0),pa=+s.carcT>0?+s.carcT:a*15;sPV+=pv;sPA+=pa;});
  trsVI.forEach(s=>{const pv=(+s.cab||0)*(+s.peso||0);sPV+=pv;sPA+=+s.carcT>0?+s.carcT:pv*(+s.rcV||50)/100;});
  const arrT=C.arrV+arrI,cabT2=C.cabV+cabI,TP=C.trP||null;
  const A1=compraPelaVenda(l,C,1),arrC=C.cmpAlt?C.cmpAlt.arrC:(A1?A1.arrC:NaN),pCmp=C.cmpAlt?C.cmpAlt.pV:(A1&&A1.arrC>0?A1.lanc/A1.arrC:NaN);   // preço da @ de compra na base fixada
  return {cabT:C.cabT||0,faltas:C.faltas||0,diasCons:C.diasMed,arrPVc:F.arrPVc,gmc:F.gmc,arrSC:F.arrSC,ganhoV:C.ganhoV,arrPV:C.arrPV,
    trCab:TP?TP.cab:0,trGCab:TP?TP.gCab:NaN,
    pv:C.pv,mn:C.mnCab,caV:C.conv,eaV:F.eaV,ebC:F.ebC,caC:F.caC,eaC:F.eaC,rg:F.gmc>0&&C.gmdV>0?F.gmc/C.gmdV*100:NaN,
    alim:C.alim,op:C.op,outros:C.outros,cSC,mnL,prMN:mnL>0?C.alim/mnL:NaN,diaAlim:C.diaAlim,diaria:C.diaria,custoCabSC:cabR?cSC/cabR:NaN,custoArr:C.custoArr,cabR,
    arrC,pCmp,cmpCab:cabR?C.compra/cabR:NaN,vendaCab:cabT2?((C.receita||0)+(C.recInt||0))/cabT2:NaN,cabT2,arrCabV:cabT2?arrT/cabT2:NaN,arrT,pArr:arrT?(brV+recI)/arrT:NaN,sPV,sPA,rcT:sPV>0?sPA/sPV*100:NaN};}
async function lotesFinalExp(g){const R=linhasFinal(),loc=gLoc==='C'?' · Confinamento':gLoc==='P'?' · Pasto':'',tit=`Lotes finalizados · resumo final${loc}${gArqIni||gArqFim?` · fechados ${gArqIni?'de '+dB(gArqIni):''}${gArqFim?' até '+dB(gArqFim):''}`:''} · ${dB(hojeKey())}`;
  if(!R.length)return toast('Nenhum lote arquivado');
  const som=f=>R.reduce((a,x)=>a+(ok(f(x))?f(x):0),0),med=(f,w)=>{let s=0,n=0;R.forEach(x=>{const v=f(x),p=w(x);if(ok(v)&&p>0){s+=v*p;n+=p;}});return n?s/n:NaN;},M=(v,fn)=>ok(v)?fn(v):'—',cor=v=>!ok(v)?null:v<0?'#b3261e':'#2e7d32';
  const dL=som(x=>ok(x.lucro)&&ok(x.lucroCab)&&x.lucroCab?x.lucro/x.lucroCab:NaN),   // cabeças do lucro/cab (as mesmas do relatório final)
    cE=som(x=>x.cabE),cV=som(x=>x.cabV),lu=som(x=>x.lucro),cu=som(x=>x.cust),re=som(x=>x.rec),ap=som(x=>x.arrProd),pE=x=>x.cabE,pV=x=>x.cabV,rT=cu?lu/cu*100:NaN,rTM=rentAM(rT,med(x=>x.dias,x=>x.cust));   // a.m. do somatório: dias médios ponderados pelo custo
  /* resumo: um curral por linha, com os campos escolhidos do relatório final. t: total (s=soma, v=média pelos vendidos, e=média pelas entradas, f=função própria) */
  const X=x=>x.X,n2=v=>nf(v,2),kg1=v=>nf(v,1),kg3=v=>nf(v,3),SX=k=>som(x=>X(x)[k]);
  const rN=v=>nf(v,2);   // sem 'R$' para caber mais
  const F=[['Curral',x=>x.c,v=>v,'',115,'c'],['Vendidos',x=>x.cabV,v=>nf(v),'s',85],['Período',x=>x.dias,v=>nf(v),'e',80],['IMS % PV',x=>X(x).pv,v=>pc(v,2),'e',95],['Ent.\nkg/cab',x=>x.pe,kg1,'e',95],['Saída\nkg/cab',x=>x.ps,kg1,'v',95],['Ganho\nkg/cab',x=>x.gc,kg1,'v',90],['Rend.',x=>x.rc,v=>pc(v,2),'v',85],['GMD',x=>x.gmd,kg3,'v',80],
   ['GMC',x=>X(x).gmc,kg3,'v',80],['@ prod.\nvivo/cab',x=>X(x).arrPVc,n2,'v',95],['@ prod.\ncarc./cab',x=>x.apc,n2,['f',cV?ap/cV:NaN],140],['Diária\nmédia/cab',x=>X(x).diaria,rN,'e',95],['Custo total/cab\n(sem compra)',x=>X(x).custoCabSC,rN,['f',SX('cabR')?SX('cSC')/SX('cabR'):NaN],135],
   ['Custo @\nproduzida',x=>X(x).custoArr,rN,['f',ap?SX('cSC')/ap:NaN],105],['Preço @\ncompra',x=>X(x).pCmp,rN,['f',med(x=>X(x).pCmp,x=>X(x).arrC)],100],['Compra\n/cab',x=>X(x).cmpCab,rN,['f',SX('cabR')?som(x=>x.compra)/SX('cabR'):NaN],110],
   ['Preço @\nvenda',x=>X(x).pArr,rN,['f',med(x=>X(x).pArr,x=>X(x).arrT)],100],['Venda\n/cab',x=>X(x).vendaCab,rN,['f',SX('cabT2')?re/SX('cabT2'):NaN],110],['Lucro\n/cab',x=>x.lucroCab,rN,['f',dL?lu/dL:NaN],110],['Lucro\n/lote',x=>x.lucro,rN,'s',125],['Rent.\na.m.',x=>x.rentabM,v=>pc(v,2),['f',rTM],95]];
  const totF=(f,t)=>Array.isArray(t)?t[1]:t==='s'?som(f):t==='v'?med(f,pV):t==='e'?med(f,pE):NaN,corF=['Lucro\n/cab','Lucro\n/lote','Rent.\na.m.'];
  if(g==='lotesXls'){const tipo=n0=>{const n=n0.replace('\n',' ');return /Rend|Rent/.test(n)?'pct':/Diária|Custo|Preço|Compra|Venda|Lucro/.test(n)?'rs':/Vendidos|Período/.test(n)?'int':'dec';},cel=(f,x)=>{const v=f[1](x);if(typeof v==='string')return xc(v);const t=tipo(f[0]);return xc(t==='pct'&&ok(v)?v/100:v,t);};
    const cab=['Local','Curral','Lote','Entrada','Saída'].concat(F.slice(1).map(f=>f[0].replace('\n',' ')),['Base da compra']);
    return gExcel(`Lotes finalizados ${dB(hojeKey()).replace(/\//g,'-')}`,[['Resumo final',cab,R.map(x=>[xc(x.loc),xc(x.c),xc(x.nome),xc(x.ent,'dia'),xc(x.fim,'dia')].concat(F.slice(1).map(f=>cel(f,x)),[xc(x.base)])),[12,12,22,11,11].concat(F.slice(1).map(()=>13),[30])]]);}
  window.__expPdf=g==='lotesPdf';
  const secs=[{cab:'Resultado por curral',cols:F.map(f=>[f[0],f[4],['Venda\n/cab','Lucro\n/cab','Lucro\n/lote'].includes(f[0])?'r':'c']),
    linhas:R.map(x=>F.map(f=>{const v=f[1](x);return typeof v==='string'?v:ok(v)?f[2](v):'—';})),
    cores:R.map(x=>F.map(f=>corF.includes(f[0])?cor(f[1](x)):null)),
    total:['TOTAL'].concat(F.slice(1).map(f=>{const v=totF(f[1],f[3]);return ok(v)?f[2](v):'';}))}];
  secs.push({cab:'Somatório dos lotes',cols:[['Custo total',312,'c'],['Receita líquida',312,'c'],['Lucro',312,'c'],['Lucro/cab',312,'c'],['Rentabilidade',312,'c']],linhas:[[rs(cu),rs(re),rs(lu),M(dL?lu/dL:NaN,rs),M(rT,v=>pc(v,1)+(ok(rTM)?` · ${pc(rTM,2)} a.m.`:''))]],cores:[[null,null,cor(lu),cor(lu),cor(lu)]]});
  return enviarImg(tit,secs,`Lotes finalizados ${dB(hojeKey()).replace(/\//g,'-')}`);}
document.addEventListener('click',e=>{const b=e.target.closest('#gBox [data-g="lotesImg"],#gBox [data-g="lotesXls"],#gBox [data-g="lotesPdf"]');if(!b)return;e.stopPropagation();lotesExp(b.dataset.g,!!b.dataset.enc);},true);
function lotesExp(g,enc){if(enc)return lotesFinalExp(g);const b={dataset:{g}};
  const R=linhasLotes(enc),loc=gLoc==='C'?' · Confinamento':gLoc==='P'?' · Pasto':'',tit=`${enc?'Lotes finalizados':'Lotes ativos'}${loc} · ${dB(hojeKey())}`;
  if(!R.length)return toast('Nenhum lote');
  window.__expPdf=b.dataset.g==='lotesPdf';
  if(b.dataset.g==='lotesImg'||b.dataset.g==='lotesPdf'){
    /* linha TOTAL: nº de lotes, soma das cabeças e média (pelas cabeças) do resto; custo, venda e resultado vão num quadro separado embaixo */
    const cabT=R.reduce((a,x)=>a+(+x.cab||0),0),med=(f,d)=>{let s=0,n=0;R.forEach(x=>{const v=f(x);if(ok(v)&&x.cab>0){s+=v*x.cab;n+=x.cab;}});return n?s/n:NaN;},
      som=f=>R.reduce((a,x)=>a+(ok(f(x))?f(x):0),0),mostra=(v,fn)=>ok(v)?fn(v):'—';
    const cT=som(x=>x.tot),temV=R.some(x=>ok(x.ve)),vT=temV?som(x=>x.ve):NaN,rT=temV?som(x=>x.vr):NaN;
    const wL=(f,mn,mx)=>Math.round(Math.max(mn,Math.min(mx,40+R.reduce((a,x)=>Math.max(a,String(f(x)||'').length),0)*12)));   /* largura pela maior palavra (ex.: APRISCO-ESTRADA) */
    return enviarImg(tit,[{cab:tit,cols:[['Curral',wL(x=>x.c,100,240),'l'],['Lote',wL(x=>x.nome,200,300),'l'],['Ração',170,'l'],['Cab',65,'r'],['Peso entr.',100,'r'],['Peso proj.',100,'r'],['Dias',60,'r'],['Peso final',100,'r'],['Prev. abate',110,'r'],['Dias c/ trato',115,'r'],['MN/cab',85,'r'],['MS/cab',85,'r'],['% IMS',90,'r'],['Custo/cab/dia',150,'r'],['Custo/cab/total',160,'r'],['Custo/compra/cab',170,'r'],['Custo/lote/total',165,'r'],['Venda estimada',160,'r'],['Resultado estimado',185,'r'],['Resultado/cab/total',190,'r'],['Resultado/cab/dia',175,'r']],
    linhas:R.map(x=>[x.c,x.nome,x.rac||'—',nf(x.cab),nf(x.pe),nf(x.pp),nf(x.dias),ok(x.pf)?nf(x.pf):'—',x.ad?dB(x.ad):'—',nf(x.dct),ok(x.mn)?nf(x.mn,1):'—',ok(x.ms)?nf(x.ms,2):'—',ok(x.ims)?pc(x.ims,2):'—',ok(x.cd)?rs(x.cd):'—',ok(x.ctr)?rs(x.ctr):'—',ok(x.cco)?rs(x.cco):'—',rs(x.tot),ok(x.ve)?rs(x.ve):'—',ok(x.vr)?rs(x.vr):'—',ok(x.rc)?rs(x.rc):'—',ok(x.rcd)?rs(x.rcd):'—']),
    total:['TOTAL',`${R.length} lote(s)`,'',nf(cabT),mostra(med(x=>x.pe),v=>nf(v)),mostra(med(x=>x.pp),v=>nf(v)),mostra(med(x=>x.dias),v=>nf(v)),mostra(med(x=>x.pf),v=>nf(v)),'','',mostra(med(x=>x.mn),v=>nf(v,1)),mostra(med(x=>x.ms),v=>nf(v,2)),mostra(med(x=>x.ims),v=>pc(v,2)),mostra(med(x=>x.cd),rs),mostra(med(x=>x.ctr),rs),mostra(med(x=>x.cco),rs),'','','',mostra(med(x=>x.rc),rs),mostra(med(x=>x.rcd),rs)]},
    {cab:'Somatório dos lotes',cols:[['Custo/lote/total',390,'c'],['Venda estimada',390,'c'],['Resultado estimado',390,'c'],['Resultado/cab/total',390,'c']],linhas:[[rs(cT),mostra(vT,rs),mostra(rT,rs),mostra(ok(rT)&&cabT?rT/cabT:NaN,rs)]],cores:[[null,null,!ok(rT)?null:rT<0?'#b3261e':'#2e7d32',!ok(rT)?null:rT<0?'#b3261e':'#2e7d32']]}],`Lotes ${dB(hojeKey()).replace(/\//g,'-')}`);}
  gExcel(`Lotes ${dB(hojeKey()).replace(/\//g,'-')}`,[['Lotes',['Curral','Lote','Sexo · raça · categoria','Ração','Entrada','Arquivado em','Cabeças','Peso entrada (kg)','Peso projetado (kg)','Dias','Peso final projetado (kg)','Previsão de abate','Dias para o abate','Abate calculado pelo','Dias com trato','MN/cab (média)','MS/cab (média)','% IMS (média)','Custo/cab/dia','Custo/cab/total (tratos)','Custo/compra/cab','Custo/cab com compra','Custo/lote/total','Venda estimada (ou real)','Resultado estimado (ou real)','Resultado/cab/total','Resultado/cab/dia'],
    R.map(x=>[xc(x.c),xc(x.nome),xc(x.desc),xc(x.rac),xc(x.ent,'dia'),xc(x.fim,'dia'),xc(x.cab,'int'),xc(x.pe,'int'),xc(x.pp,'int'),xc(x.dias,'int'),xc(x.pf,'int'),xc(x.ad,'dia'),xc(x.af,'int'),xc(x.apor),xc(x.dct,'int'),xc(x.mn,'dec'),xc(x.ms,'dec'),xc(ok(x.ims)?x.ims/100:NaN,'pct'),xc(x.cd,'rs'),xc(x.ctr,'rs'),xc(x.cco,'rs'),xc(x.ct,'rs'),xc(x.tot,'rs'),xc(x.ve,'rs'),xc(x.vr,'rs'),xc(x.rc,'rs'),xc(x.rcd,'rs')]),[10,22,26,16,11,12,9,11,12,7,13,12,10,14,10,11,11,10,12,14,13,14,14,16,16,14,14]]]);}

/* ---------- Gestão › Config. › Backup: lista das cópias (automáticas e manuais) ---------- */
async function gBkLista(){const el=$('gBkLista');if(!el)return;
  if(!navigator.onLine||!window.bkApi||typeof apiUrl!=='function'||!apiUrl()){el.innerHTML='<p class="note">Precisa de internet para ver as cópias.</p>';return;}
  try{const L=await bkApi.lista(),man=b=>b.tipo?b.tipo==='manual':/manual/i.test(b.nome||'');
    const li=b=>{const d=new Date(b.criado);return `<div class="gBkIt"><b>${d.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'})} · ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</b>${b.url?`<a href="${esc(b.url)}" target="_blank" rel="noopener">abrir planilha</a>`:''}</div>`;};
    const au=L.filter(b=>!man(b)),ma=L.filter(man);
    el.innerHTML=`<h3 class="gSub">🕑 Automáticos · ${au.length} de 20</h3>${au.map(li).join('')||'<p class="note">Nenhum ainda.</p>'}
      <h3 class="gSub">✋ Manuais · ${ma.length} de 10</h3>${ma.map(li).join('')||'<p class="note">Nenhum ainda.</p>'}`;
  }catch(e){el.innerHTML='<p class="note">Não consegui buscar as cópias agora.</p>';}}

/* ---------- Config. › Custo: estimativa de venda (rendimento e preço da @) de todos os lotes ativos ---------- */
function tEstVenda(){const hj=hojeKey(),lt=GT.evLoc||'T',L=gTodos('lote').filter(ativo).filter(l=>lt==='T'||linhaDe(curralEm(l,hj))===lt).sort(porCurral);
  const inp=(cls,attr,u,val,ph,mode)=>`<input class="${cls}" inputmode="${mode}" ${attr}="${u}" value="${esc(val)}" placeholder="${esc(ph)}">`;
  return `<section class="panel gCfgP"><h2>Estimativa de compra e venda</h2>
    <p class="note"><b>Compra</b>: preço da @ e rendimento de carcaça na compra (só muda nos lotes com a compra liberada no cadastro; 🔒 = bloqueada; 🔄 = veio de venda interna, mostra o R$/@ equivalente ao valor total da transferência). Conta: peso × rendimento ÷ 15 × preço da @ (50% = peso vivo ÷ 30). Vai para o valor de compra do lote.<br><b>Venda</b>: rendimento e preço da @ da venda, sempre pelo peso atual projetado.<br>São os mesmos campos do cadastro do lote. Mude um por um ou aplique a todos da lista e toque em Salvar.</p>
    ${(()=>{const A=gTodos('lote').filter(ativo);return locBotoes('evLoc',lt,k=>A.filter(l=>doLocal(k,curralEm(l,hj))).length);})()}
    <div class="gEvTodos2">
      <div class="gEvGrp"><b>Compra · aplicar a todos</b><div><input class="gRs" id="gEcPrT" inputmode="numeric" placeholder="R$ @"><input class="cell num" id="gEcRcT" inputmode="decimal" placeholder="Rend. %"></div><button class="lima" data-g="ecTodos">Aplicar compra</button></div>
      <div class="gEvGrp"><b>Venda · aplicar a todos</b><div><input class="cell num" id="gEvRcT" inputmode="decimal" placeholder="Rend. %"><input class="gRs" id="gEvPrT" inputmode="numeric" placeholder="R$ @"></div><button class="lima" data-g="evTodos">Aplicar venda</button></div></div>
    ${L.length?`<div class="gEvLista"><div class="gEvLin2 gEvCab"><span class="gEvC">Compra<br>R$ @</span><span class="gEvC">Compra<br>rend. %</span><span class="gEvV">Venda<br>rend. %</span><span class="gEvV">Venda<br>R$ @</span></div>
    ${L.map(l=>{const e=l.ent||{},u=l.uid;return `<div class="gEvItem"><div class="gEvNome"><b>${esc(curralEm(l,hj)||'')}</b> <small>${esc(l.nome)} · ${nf(cabAtual(l))} cab · entrada ${nf(pesoEntMed(l)||0)} kg · hoje ${nf(pesoEm(l,hj))} kg${e.unid==='transf'?' · veio de venda interna':e.unid&&e.unid!=='arroba'?` · compra em ${e.unid==='cab'?'R$/cab':e.unid==='arrV'?'R$/@ viva':'R$/kg'}`:''}</small></div>
      <div class="gEvLin2${l.compraGrupo!==false&&e.unid!=='transf'?'':' gEvTrava'}">${e.unid==='transf'?(()=>{const arr=(+e.cab||0)*(+e.peso||0)*(+e.rcC||50)/100/15,pa=arr>0?(+e.preco||0)/arr:NaN;   /* venda interna: o valor guardado é o TOTAL da transferência, não o R$/@ — mostra o R$/@ equivalente e não deixa mudar aqui */
        return `<span class="gEvLock" title="Venda interna: valor total ${rs(+e.preco||0)}">🔄 ${ok(pa)?rsIn(pa):'—'}</span><span class="gEvLock">🔄 ${vIn(e.rcC||50)}%</span>`;})():l.compraGrupo!==false?inp('gRs','data-ecpr',u,e.preco?rsIn(+e.preco):'','R$ 0,00','numeric')+inp('cell num','data-ecrc',u,vIn(e.rcC||50),'50','decimal'):`<span class="gEvLock" title="Compra bloqueada no cadastro do lote">🔒 ${e.preco?rsIn(+e.preco):'—'}</span><span class="gEvLock">🔒 ${vIn(e.rcC||50)}%</span>`}${inp('cell num','data-evrc',u,l.rcPrev?vIn(l.rcPrev):'',vIn(gCfg().rc||''),'decimal')}${inp('gRs','data-evpr',u,rsIn(l.simPreco?+l.simPreco:NaN),'R$ 0,00','numeric')}</div></div>`;}).join('')}
    </div><button class="primary" data-g="evSalvar">Salvar estimativas</button>`:'<p class="note">Nenhum lote ativo.</p>'}</section>`;}

/* =====================================================================================
   ESTOQUE dos insumos: entradas e saídas manuais + saídas automáticas pelas batidas
   - movimento manual: {tipo:'estmov', dia, ins, mov:'ent'|'sai'|'inv', kg, rs (valor da entrada), obs}
   - 'inv' = contagem: o saldo daquele dia passa a ser o que foi contado
   - cada batida salva tira do estoque o realizado de cada produto (ou o previsto, se não tiver realizado)
   - as batidas só contam a partir do primeiro lançamento do produto no estoque
   ===================================================================================== */
const MOV_NOME={ent:'Entrada',sai:'Saída manual',inv:'Contagem',bat:'Carregamento'};
function movsEstoque(insId){const M=gTodos('estmov').filter(m=>m.ins===insId).map(m=>({uid:m.uid,dia:m.dia,mov:m.mov,kg:+m.kg||0,rs:+m.rs||0,obs:m.mov==='ent'?entTxt(m):(m.obs||''),forn:m.mov==='ent'?entForn(m):'',nota:m.mov==='ent'?entNota(m):'',manual:true,ts:m.tsOrd||m.ts||0,nf:m.nf||null}));
  if(!M.length)return [];const ini=M.reduce((a,m)=>m.dia<a?m.dia:a,M[0].dia);
  gTodos('carga').forEach(c=>{if(!c.dia||c.dia<ini)return;let kg=0;
    /* carregamento pesado: produto sem realizado = não foi carregado (só a parte manual, se tiver). Sem nenhum realizado (retroativo): vale o previsto */
    const pesado=(c.itens||[]).some(x=>x.real!==null&&x.real!==undefined&&ok(+x.real));
    (c.itens||[]).forEach(x=>{if(x.ins===insId)kg+=x.real!==null&&x.real!==undefined&&ok(+x.real)?+x.real:pesado?(+x.man||0):(+x.prev||0);});
    /* ＋ Ração pronta com "Baixar do estoque": cada insumo sai pela fórmula da ração */
    if(c.maisRac&&c.mrBaixa&&Array.isArray(c.mrIns))c.mrIns.forEach(i=>{if(i.ins===insId)kg+=+i.kg||0;});
    if(kg>0)M.push({uid:c.uid,dia:c.dia,mov:'bat',kg,obs:`${c.maisRac?'＋ Ração pronta':c.avulso?'Carregamento avulso':'Trato '+((c.tratos||[c.trato]).join('+'))} · ${c.racNome||''}${c.hora?' · '+c.hora:''}`,ts:c.ts0||0});});
  M.sort((a,b)=>a.dia<b.dia?-1:a.dia>b.dia?1:(a.ts-b.ts));  // no mesmo dia: na ordem em que foi lançado
  let sd=0;M.forEach(m=>{if(m.mov==='inv'){m.dif=m.kg-sd;sd=m.kg;}else sd+=m.mov==='ent'?m.kg:-m.kg;m.saldo=sd;});return M;}
function estoqueIns(i){const M=movsEstoque(i.uid),hj=hojeKey(),d7=somaDias(hj,-6);
  /* saldo de hoje: lançamento com data futura não entra; média de consumo pelos dias que já têm controle (até 7) */
  const Mh=M.filter(m=>m.dia<=hj),d0=M.length?M[0].dia:hj,nd=Math.max(1,Math.min(7,difDias(d0>d7?d0:d7,hj)+1));
  const saldo=Mh.length?Mh[Mh.length-1].saldo:null,cons=M.filter(m=>(m.mov==='bat'||m.mov==='sai')&&m.dia>=d7&&m.dia<=hj).reduce((a,m)=>a+m.kg,0)/nd;
  return {M,saldo,cons,dias:cons>0&&saldo>0?saldo/cons:NaN,ult:M.length?M[M.length-1]:null,min:+i.estMin||0};}
/* cor do estoque pelos dias que dá: menos de 7 = vermelho · 7 a 15 = amarelo · 15 ou mais = verde */
function estCor(e){if(e.saldo==null)return '';if(e.saldo<=0)return 'r';if(!ok(e.dias))return 'v';return e.dias<7?'r':e.dias<15?'a':'v';}
function tEstoque(){const I=gTodos('insumo').filter(i=>!i.inativo).sort(porNome),hj=hojeKey();
  const L=I.map(i=>({i,e:estoqueIns(i)}));
  const item=({i,e})=>{const cor=estCor(e),baixo=cor==='r',abMin=e.saldo!=null&&e.min&&e.saldo<e.min;
    const neg=e.saldo!=null&&e.saldo<0;   /* estoque negativo: quadro todo vermelho, letras brancas */
    return `<button class="gItem gEstIt${cor?' gEstC'+cor:''}${neg?' gEstNeg':''}" data-g="ir" data-t="estIns" data-id="${i.uid}"><div class="gItemTopo"><b>${esc(i.nome)}</b><span class="gEstSaldo">${e.saldo==null?'sem lançamento':'<small class="gEstSL">saldo</small>'+nf(e.saldo)+' kg'}</span></div>
      <small class="gEstLin">${e.saldo==null?'Lance uma entrada ou uma contagem para começar o controle.':`<span class="gEstSt">${neg?'⛔ Estoque negativo':cor==='r'?'⚠ Estoque baixo':cor==='a'?'⚠ Estoque atenção':'✓ Estoque ok'}</span><span class="gEstFz">finaliza em</span><span class="gEstDias">${ok(e.dias)?`~${nf(e.dias,1)} dia${Math.round(e.dias*10)===10?'':'s'}`:'—'}</span><span class="gEstRest">${[abMin&&!baixo?'abaixo do mínimo':'',e.cons>0?`consumo ${nf(e.cons)} kg/dia (média 7 dias)`:'sem consumo nos últimos 7 dias',e.min?`mínimo ${nf(e.min)} kg`:''].filter(Boolean).join(' · ')}</span>`}</small></button>`;};
  return `<section class="panel"><div class="curhead"><h2>Produtos/Estoque</h2><span class="note">${dB(hj)}</span></div>
    <div class="gEstBtns gEst4"><button class="gBtV" data-g="ir" data-t="estForm" data-mov="ent">＋ Entrada</button><button class="gBtV" data-g="nfNova">📎 ＋ NF</button><button class="gBtR" data-g="ir" data-t="estForm" data-mov="sai">－ Saída</button><button class="gBtA" data-g="ir" data-t="estForm" data-mov="inv">Contagem</button></div>
    <div class="gEstBtns gEst3"><button class="gBtC gBtIc" data-g="ir" data-t="insumos"><i>🌽</i>Insumos</button><button class="gBtC gBtIc" data-g="ir" data-t="fornec"><i>🏢</i>Fornecedores</button><button class="gBtA gBtIc" data-g="estIrRel"><i>📋</i>Relatório</button></div>
    ${L.map(item).join('')||'<p class="note">Cadastre os insumos primeiro (Gestão › Insumos).</p>'}
    </section>
  ${L.length?estAtualHTML()+estMovHTML():''}`;}
/* v533: Estoque atual — quantidade, valor por kg (preço médio) e valor total de cada produto */
function estAtual(){const hj=hojeKey(),L=gTodos('insumo').filter(i=>!i.inativo).sort(porNome).map(i=>{const e=estoqueIns(i),pt=precoIns(i,hj),vk=ok(pt)?pt/1000:NaN,q=e.saldo;
    return {nome:i.nome,q,vk,vt:q!=null&&ok(vk)?q*vk:NaN};});
  return {L,qt:L.reduce((a,x)=>a+(x.q>0?x.q:0),0),vt:L.reduce((a,x)=>a+(ok(x.vt)?x.vt:0),0),d:dB(hj)};}
function estAtualHTML(){const D=estAtual(),ab=gMinAb.has('estAt');
  return `<section class="panel gMinz${ab?' aberto':''}" data-min-k="estAt"><div class="curhead gMinzCab"><h2>📦 Estoque atual</h2><span class="note">${rs(D.vt)}</span><em class="gGrpDica">${ab?'clique para fechar':'clique para abrir'}</em></div>
    <div class="row compart fz3"><button class="verde" data-g="estAtPdf">📄 PDF</button><button class="verde" data-g="estAtImg">🖼 Foto</button><button class="verde" data-g="estAtXls">📊 Excel</button></div>
    <div class="tablebox"><table class="gTab"><thead><tr><th>Produto</th><th>Quantidade</th><th>Valor por kg</th><th>Valor total</th></tr></thead><tbody>
    ${D.L.map(x=>`<tr><td class="c">${esc(x.nome)}</td><td class="${x.q<0?'bad':''}">${x.q==null?'—':nf(x.q)+' kg'}</td><td>${ok(x.vk)?rs(x.vk):'—'}</td><td>${ok(x.vt)?rs(x.vt):'—'}</td></tr>`).join('')}
    <tr class="grp"><td>Total</td><td>${nf(D.qt)} kg</td><td>${D.qt>0?rs(D.vt/D.qt):'—'}</td><td>${rs(D.vt)}</td></tr></tbody></table></div>
    <p class="note">Valor por kg = preço médio das entradas (ou o preço do cadastro do insumo).</p></section>`;}
function estAtExp(tipo){const D=estAtual(),nome=`Estoque atual ${D.d.replace(/\//g,'-')}`;
  if(tipo==='xls')return gExcel(nome,[['Estoque atual',['Produto','Quantidade (kg)','Valor por kg (R$)','Valor total (R$)'],D.L.map(x=>[xc(x.nome),xc(x.q==null?NaN:x.q,'int'),xc(x.vk,'rs'),xc(x.vt,'rs')]).concat([[xc('Total'),xc(D.qt,'int'),xc(D.qt>0?D.vt/D.qt:NaN,'rs'),xc(D.vt,'rs')]]),[26,16,17,18]]]);
  window.__expPdf=tipo==='pdf';
  return enviarImg(`FJK - Estoque atual - ${D.d}`,[{cab:`Estoque atual · ${D.d}`,cols:[['Produto',320,'l'],['Quantidade',190,'r'],['Valor por kg',170,'r'],['Valor total',200,'r']],
    linhas:D.L.map(x=>[x.nome,x.q==null?'—':nf(x.q)+' kg',ok(x.vk)?rs(x.vk):'—',ok(x.vt)?rs(x.vt):'—']),total:['TOTAL',nf(D.qt)+' kg',D.qt>0?rs(D.vt/D.qt):'—',rs(D.vt)]}],nome);}
/* todas as movimentações do estoque (todos os produtos), com período e ordem */
/* período: um seletor com setas (7, 30, 60 dias, Tudo ou Período escolhendo as datas) */
const PER_OPS=[[7,'Últimos 7 dias'],[30,'Últimos 30 dias'],[60,'Últimos 60 dias'],[0,'Todos'],[-1,'Escolher datas']];
const perNorm=v=>PER_OPS.some(o=>o[0]===v)?v:30;
function perFaixa(per,k){const hj=hojeKey();if(per===-1){const a=GT[k+'De']||somaDias(hj,-29),b=GT[k+'Ate']||hj;return a<=b?[a,b]:[b,a];}return [per>0?somaDias(hj,-(per-1)):'0000','9999-99'];}
function perTexto(per,k){if(per===-1){const [a,b]=perFaixa(per,k);return `${dB(a)} a ${dB(b)}`;}return per>0?`últimos ${per} dias`:'todos os dias';}
function perSelHTML(per,k){const i=Math.max(0,PER_OPS.findIndex(o=>o[0]===per)),[a,b]=perFaixa(per,k);
  return `<div class="gCoLocNav">${selSetas('Período',PER_OPS,i,`data-g="perP" data-k="${k}" data-n`,`data-persel="${k}"`)}</div>${per===-1?`<div class="gPerDatas"><label>De<input type="date" data-perd="${k}De" value="${a}"></label><label>Até<input type="date" data-perd="${k}Ate" value="${b}"></label></div>`:''}`;}
/* páginas das movimentações: mostrar 20 / 50 / 100 / 200 por página */
const PG_OPS=[20,50,100,200];
function paginar(L,k){const n=PG_OPS.includes(GT[k+'N'])?GT[k+'N']:20,tp=Math.max(1,Math.ceil(L.length/n)),p=Math.min(Math.max(1,GT[k+'P']||1),tp);GT[k+'P']=p;
  const sel=`<div class="gPagSel"><span>Mostrar</span>${PG_OPS.map(x=>`<button type="button" class="mini${x===n?' sel':''}" data-g="pgN" data-k="${k}" data-v="${x}">${x}</button>`).join('')}</div>`;
  const nav=tp>1?`<div class="gPagNav"><button type="button" class="gSeta" data-g="pgP" data-k="${k}" data-n="-1"${p<=1?' disabled':''} aria-label="Página anterior">◀</button><span><em>Página <b>${p}</b> de ${tp}</em><small>${(p-1)*n+1}–${Math.min(p*n,L.length)} de ${L.length}</small></span><button type="button" class="gSeta" data-g="pgP" data-k="${k}" data-n="1"${p>=tp?' disabled':''} aria-label="Próxima página">▶</button></div>`:`<p class="note gPagTot">${L.length} movimentação(ões)</p>`;
  return {itens:L.slice((p-1)*n,p*n),sel,nav};}
/* relatório do Estoque: filtros de período, tipo (entrada/saída), produto e fornecedor */
const EST_TIPO=[['','Todas'],['ent','Entradas'],['sai','Saídas']];
/* v524: Tipo, Produto e Fornecedor com várias opções marcadas (Marcar todos / Desmarcar todos), padrão dos outros apps. null = todos */
const EST_TIPO_M=[['ent','Entradas'],['saiT','Saídas (todas)'],['bat','Saídas (carregamentos)'],['sai','Saídas (manuais)'],['inv','Contagens']];
const estMsOps=k=>k==='tipoES'?EST_TIPO_M:k==='prodES'?gTodos('insumo').filter(i=>!i.inativo).sort(porNome).map(i=>[i.uid,i.nome]):fornecedores().map(n=>[n,n]);
const estMsTxt=k=>{const v=GT[k];if(!Array.isArray(v))return 'Todos';if(!v.length)return 'Nenhum';if(v.length===1){const o=estMsOps(k).find(o=>o[0]===v[0]);return o?o[1]:'1 marcado';}return v.length+' marcados';};
const estMsCampo=(k,l)=>`<div class="gCampo"><label><span>${l}</span></label><button type="button" class="gDataBox uFCampo gEstMs" data-g="estMs" data-k="${k}"><span>${esc(estMsTxt(k))}</span><span class="gEstMsSeta">▾</span></button></div>`;
/* filtros do relatório do estoque: tipo (caixa), produto e fornecedor (digita e escolhe na lista) */
function estFiltros(){const ar=k=>Array.isArray(GT[k])?GT[k]:null,tipos=ar('tipoES'),prods=ar('prodES'),forns=ar('fornES'),ob=String(GT.obsE||'').trim();
  const todos=gTodos('insumo').sort(porNome),I=prods?todos.filter(i=>prods.includes(i.uid)):todos.filter(i=>!i.inativo);
  const tipo=tipos?tipos.join(','):'',fo=forns?forns.join(','):'',pq=prods?prods.join(','):'';
  return {tipo,fo,pq,ob,I,ins:I.length===1&&prods?I[0].uid:'',tipos,forns,prods};}
/* movimentações: sempre duas datas (De · Até), já abrindo com os últimos 7 dias (hoje e os 6 anteriores); para ver mais para trás, troca as datas */
function estMovs(){{const hj=hojeKey();if(GT.perEDia!==hj){GT.perEDia=hj;GT.perEDe=somaDias(hj,-6);GT.perEAte=hj;}}GT.perE=-1;const per=-1,[de,ate]=perFaixa(per,'perE'),novo=GT.ordE!=='antigo',{tipo,fo,pq,ob,I,ins,tipos,forns,prods}=estFiltros();
  const tpMov=m=>m.mov==='ent'?'ent':m.mov==='inv'?'inv':m.mov==='bat'?'bat':'sai',fS=forns?new Set(forns.map(fSem)):null;
  const passa=m=>(!tipos||tipos.includes(tpMov(m))||((m.mov==='bat'||m.mov==='sai')&&tipos.includes('saiT')))
    &&(!fS||(m.mov==='ent'&&fS.has(fSem(m.forn))))
    &&(!ob||fSem(m.obs||'').includes(fSem(ob)));   // observação: qualquer pedaço do que foi escrito
  const L=[],P=[];I.forEach(i=>{const e=estoqueIns(i);
    const ant=e.M.filter(m=>m.dia<de),fim=e.M.filter(m=>m.dia<=ate);P.push({i,ini:ant.length?ant[ant.length-1].saldo:0,fim:fim.length?fim[fim.length-1].saldo:null});
    e.M.forEach((m,k)=>{if(m.dia>=de&&m.dia<=ate&&passa(m))L.push(Object.assign({nome:i.nome,k},m));});});
  L.sort((a,b)=>a.dia.localeCompare(b.dia)||(a.ts||0)-(b.ts||0)||a.nome.localeCompare(b.nome)||a.k-b.k);if(novo)L.reverse();
  const kg=k=>L.filter(m=>k.includes(m.mov)).reduce((a,m)=>a+m.kg,0),vEnt=L.filter(m=>m.mov==='ent').reduce((a,m)=>a+(+m.rs||0),0),kgV=L.filter(m=>m.mov==='ent'&&m.rs>0).reduce((a,m)=>a+m.kg,0);
  const filtro=[perTexto(per,'perE'),tipos?(tipos.length?tipos.map(t=>(EST_TIPO_M.find(o=>o[0]===t)||['',t])[1].toLowerCase()).join(', '):'nenhum tipo'):'',prods?(prods.length?I.map(i=>i.nome).join(', '):'nenhum produto'):'',forns?(forns.length?'fornecedor '+forns.join(', '):'nenhum fornecedor'):'',ob?'observação "'+ob+'"':''].filter(Boolean).join(' · ');
  return {tipos,prods,forns,L,per,novo,tipo,ins,fo,pq,ob,de,ate,P,filtro,tot:{ent:kg(['ent']),bat:kg(['bat']),sai:kg(['sai']),vEnt,pm:kgV>0?vEnt/kgV:NaN,nInv:L.filter(m=>m.mov==='inv').length}};}
/* primeiro dia com movimento no estoque (para o botão "Ver todas as datas") */
function estPrimDia(){let p=hojeKey();gTodos('insumo').forEach(i=>{const M=estoqueIns(i).M;if(M.length&&M[0].dia<p)p=M[0].dia;});return p;}
const movSinal=m=>(m.mov==='ent'?'+':m.mov==='inv'?'=':'−')+nf(m.kg);
const movDet=m=>[m.obs||'',m.mov==='inv'&&ok(m.dif)?`acerto ${m.dif>=0?'+':''}${nf(m.dif)} kg`:'',m.mov==='ent'&&m.rs?rs(m.rs)+(m.kg?` (${rs(m.rs/m.kg)}/kg)`:''):''].filter(Boolean).join(' · ');
function estMovHTML(){const D=estMovs(),{L,per,novo,tipo,ins,fo,pq,ob,tot}=D,PGE=paginar(L,'pgE'),[pa,pb]=perFaixa(per,'perE');
  const tS=D.tipos,P1=ins?D.P[0]:null,mostraBat=(!tS||tS.includes('bat')||tS.includes('saiT'))&&!fo,mostraSM=(!tS||tS.includes('sai')||tS.includes('saiT'))&&!fo,mostraSai=mostraBat||mostraSM,mostraEnt=!tS||tS.includes('ent');
  const ed=m=>m.manual&&GT.estEd?`<span class="gEdX"><button class="mini" data-g="ir" data-t="estForm" data-id="${m.uid}" aria-label="Editar">✎</button><button class="mini danger" data-g="estRm" data-id="${m.uid}" aria-label="Apagar">✕</button></span>`:'';
  const ab=gMinAb.has('estRel');
  return `<section class="panel gEstRel gMinz${ab?' aberto':''}" data-min-k="estRel"><div class="curhead gMinzCab"><h2>📋 Movimentações</h2><span class="note">${L.length}</span><em class="gGrpDica">${ab?'clique para fechar':'clique para abrir'}</em></div>
    <div class="gPerDatas gEstDatas"><div><small>Período · de</small><label class="gDataBox gDiaCampo"><span>${dB(pa)}</span><input type="date" data-perd="perEDe" value="${pa}"></label></div><div><small>até</small><label class="gDataBox gDiaCampo"><span>${dB(pb)}</span><input type="date" data-perd="perEAte" value="${pb}"></label></div></div>
    ${(()=>{const p0=estPrimDia(),hj=hojeKey(),todas=pa<=p0&&pb>=hj;return `<button type="button" class="mini gEstTodas" data-g="estTodas" data-v="${todas?'7':'tudo'}">${todas?'↺ Últimos 7 dias':'📅 Ver todas as datas'}</button>`;})()}
    <div class="gForm gEstFil">${estMsCampo('tipoES','Tipo')}
      ${estMsCampo('prodES','Produto')}${estMsCampo('fornES','Fornecedor')}${campo({k:'obsF',l:'Observação',v:ob,ph:'Todas · digite para procurar'})}</div>
    ${D.tipos||D.prods||D.forns||ob?`<button type="button" class="mini gEstLimpa" data-g="estFilLimpa">✕ Limpar filtros</button>`:''}
    <div class="stat gStat3">${mostraEnt?st('Entradas',nf(tot.ent)+' kg'+(tot.vEnt?`<small>${rs(tot.vEnt)}${ok(tot.pm)?' · '+rs(tot.pm)+'/kg':''}</small>`:'')):''}${mostraBat?st('Carregamentos',nf(tot.bat)+' kg'):''}${mostraSM?st('Saídas manuais',nf(tot.sai)+' kg'):''}${P1?st('Saldo no início',nf(P1.ini)+' kg')+st('Saldo no fim',P1.fim==null?'—':nf(P1.fim)+' kg'):''}</div>
    <label class="gEstSalChk"><input type="checkbox" data-estsal="1"${GT.estSemSaldo?'':' checked'}>Mostrar o estoque no relatório</label>
    <div class="row compart fz3"><button class="verde" data-g="estPdf">📄 PDF</button><button class="verde" data-g="estImg">🖼 Foto</button><button class="verde" data-g="estXls">📊 Excel</button></div>
    <div class="linhas gFiltro"><button data-g="estOrd" data-o="novo" class="${novo?'sel':''}">↓ Mais novo primeiro</button><button data-g="estOrd" data-o="antigo" class="${novo?'':'sel'}">↑ Mais antigo primeiro</button></div>
    ${L.length?`<div class="gEdTopo">${PGE.sel}${L.some(m=>m.manual)?`<button type="button" class="mini gEdBt${GT.estEd?' sel':''}" data-g="estEdT">${GT.estEd?'✓ Concluir':'✎ Editar'}</button>`:''}</div><div class="tablebox"><table class="gTab gEstTab"><thead><tr><th>Dia</th><th>Produto · movimento</th><th>kg</th><th>Saldo</th></tr></thead><tbody>${PGE.itens.map(m=>`<tr><td class="hora">${dB(m.dia).slice(0,5)}</td><td class="c"><span class="gEdNome">${esc(m.nome)}${ed(m)}</span><small>${MOV_NOME[m.mov]}${movDet(m)?' · '+esc(movDet(m)):''}${m.nf&&m.nf.id?` <button class="mini" data-g="nfVer" data-id="${esc(m.nf.id)}" data-mini="${esc(m.nf.idMini||'')}">📎 NF</button>`:''}</small></td><td class="${m.mov==='ent'?'ok':m.mov==='inv'?'':'bad'}">${movSinal(m)}</td><td><b>${nf(m.saldo)}</b></td></tr>`).join('')}</tbody></table></div>${PGE.nav}`:'<p class="note">Nenhum movimento com esses filtros.</p>'}</section>`;}
/* fornecedor no relatório: só os 15 primeiros caracteres do nome (a NF continua inteira) */
const fornCurto=f=>{f=String(f||'').trim();return f.length>15?f.slice(0,15).trim()+'…':f;};
const movObsRel=m=>m.mov==='ent'?[fornCurto(m.forn),m.nota?'NF '+m.nota:''].filter(Boolean).join(' · '):(m.obs||'');
document.addEventListener('change',e=>{const c=e.target;if(c.matches&&c.matches('#gBox input[data-estsal]'))GT.estSemSaldo=!c.checked;});
function estExp(tipo){const D=estMovs(),{L}=D,comSal=!GT.estSemSaldo,I=!comSal?[]:estFiltros().I.filter(i=>!i.inativo||D.ins===i.uid).map(i=>({i,e:estoqueIns(i)}))   /* mesmos produtos do filtro da tela */,d=dB(hojeKey()),nome=`Estoque ${d.replace(/\//g,'-')}`,perTxt=D.filtro;if(!L.length&&!I.length)return toast('Nada nesse filtro');
  if(tipo==='xls')return gExcel(nome,[...(comSal?[['Saldo',['Produto','Saldo (kg)','Consumo/dia 7 dias (kg)','Estoque para (dias)','Estoque mínimo (kg)'],I.map(({i,e})=>[xc(i.nome),xc(e.saldo,'int'),xc(e.cons>0?e.cons:NaN,'int'),xc(ok(e.dias)?e.dias:NaN,'dec'),xc(e.min||NaN,'int')]),[24,12,20,13,17]]]:[]),
    ['Movimentações',['Data','Produto','Movimento','Quantidade (kg)','Valor total (R$)','Valor por kg (R$)','Fornecedor / observação','Acerto da contagem (kg)','Saldo (kg)'],L.map(m=>[xc(m.dia,'dia'),xc(m.nome),xc(MOV_NOME[m.mov]),xc((m.mov==='ent'||m.mov==='inv'?1:-1)*m.kg,'int'),xc(m.mov==='ent'&&m.rs?m.rs:NaN,'rs'),xc(m.mov==='ent'&&m.rs&&m.kg?m.rs/m.kg:NaN,'rs'),xc(m.obs||''),xc(m.mov==='inv'&&ok(m.dif)?m.dif:NaN,'int'),xc(m.saldo,'int')]),[11,22,14,14,15,15,34,16,11]]]);
  window.__expPdf=tipo==='pdf';
  return enviarImg(`FJK - Estoque - ${d}`,[...(!comSal?[]:[{cab:`Saldo do estoque · ${d}`,cols:[['Produto',300,'l'],['Saldo',170,'r'],['Consumo/dia',170,'r'],['Estoque para',170,'r'],['Mínimo',160,'r']],
      linhas:I.map(({i,e})=>[i.nome,e.saldo==null?'—':nf(e.saldo)+' kg',e.cons>0?nf(e.cons)+' kg':'—',ok(e.dias)?nf(e.dias,1)+' dia(s)':'—',e.min?nf(e.min)+' kg':'—']),
      cores:I.map(({e})=>{const c=estCor(e);return [null,c==='r'?'#b3261e':c==='a'?'#b26a00':c==='v'?'#2e7d32':null,null,c==='r'?'#b3261e':c==='a'?'#b26a00':c==='v'?'#2e7d32':null];})}]),
    {cab:`Movimentações · ${perTxt}`,cols:[['Data',100,'l'],['Produto',210,'l'],['Movimento',150,'l'],['Quantidade',130,'r'],['Valor total',150,'r'],['R$/kg',110,'r'],['Fornecedor / obs.',260,'l'],['Saldo',120,'r']],
      linhas:L.map(m=>[dB(m.dia).slice(0,5),m.nome,MOV_NOME[m.mov]+(m.mov==='inv'&&ok(m.dif)?` (${m.dif>=0?'+':''}${nf(m.dif)})`:''),movSinal(m)+' kg',m.mov==='ent'&&m.rs?rs(m.rs):'—',m.mov==='ent'&&m.rs&&m.kg?rs(m.rs/m.kg):'—',movObsRel(m)||'—',nf(m.saldo)]),
      cores:L.map(m=>[null,null,null,m.mov==='ent'?'#2e7d32':m.mov==='inv'?null:'#b3261e'])}],nome);}
/* exportar as entradas e saídas de um produto (no período escolhido) */
function estInsExp(id,tipo){const i=G.it[id];if(!i)return;const e=estoqueIns(i),per=perNorm(GT.per==null?30:GT.per),[de,ate]=perFaixa(per,'per'),perTxt=perTexto(per,'per');
  const L=e.M.filter(m=>m.dia>=de&&m.dia<=ate).slice().reverse();if(!L.length)return toast('Nada nesse período');
  const tot=k=>L.filter(m=>m.mov===k).reduce((a,m)=>a+m.kg,0),rsE=L.filter(m=>m.mov==='ent').reduce((a,m)=>a+(+m.rs||0),0),d=dB(hojeKey()),nome=`Estoque ${i.nome} ${d.replace(/\//g,'-')}`;
  const det=m=>[m.mov==='bat'?movDet(m):'',m.obs||''].filter(Boolean)[0]||'';
  if(tipo==='xls')return gExcel(nome,[['Resumo',['Produto','Período','Saldo hoje (kg)','Consumo/dia 7 dias (kg)','Estoque para (dias)','Entradas (kg)','Valor das entradas (R$)','Carregamentos (kg)','Saídas manuais (kg)'],
      [[xc(i.nome),xc(perTxt),xc(e.saldo,'int'),xc(e.cons>0?e.cons:NaN,'int'),xc(ok(e.dias)?e.dias:NaN,'dec'),xc(tot('ent'),'int'),xc(rsE||NaN,'rs'),xc(tot('bat'),'int'),xc(tot('sai'),'int')]],[22,24,14,20,13,13,18,13,16]],
    ['Entradas e saídas',['Data','Movimento','Quantidade (kg)','Valor total (R$)','Valor por kg (R$)','Fornecedor / observação','Acerto da contagem (kg)','Saldo (kg)'],
      L.map(m=>[xc(m.dia,'dia'),xc(MOV_NOME[m.mov]),xc((m.mov==='ent'||m.mov==='inv'?1:-1)*m.kg,'int'),xc(m.mov==='ent'&&m.rs?m.rs:NaN,'rs'),xc(m.mov==='ent'&&m.rs&&m.kg?m.rs/m.kg:NaN,'rs'),xc(m.obs||(m.mov==='bat'?movDet(m):'')),xc(m.mov==='inv'&&ok(m.dif)?m.dif:NaN,'int'),xc(m.saldo,'int')]),[11,14,14,15,15,34,16,11]]]);
  window.__expPdf=tipo==='pdf';
  return enviarImg(`FJK - Estoque ${i.nome} - ${d}`,[{cab:`${i.nome} · ${perTxt}`,cols:[['Saldo hoje',230,'c'],['Consumo/dia',230,'c'],['Estoque para',200,'c'],['Entradas',230,'c'],['Carregamentos',230,'c'],['Saídas manuais',230,'c']],
      linhas:[[e.saldo==null?'—':nf(e.saldo)+' kg',e.cons>0?nf(e.cons)+' kg':'—',ok(e.dias)?nf(e.dias,1)+' dia(s)':'—',nf(tot('ent'))+' kg'+(rsE?' · '+rs(rsE):''),nf(tot('bat'))+' kg',nf(tot('sai'))+' kg']]},
    {cab:`Entradas e saídas · ${perTxt}`,cols:[['Data',100,'l'],['Movimento',160,'l'],['Quantidade',140,'r'],['Valor total',150,'r'],['R$/kg',110,'r'],['Fornecedor / obs.',380,'l'],['Saldo',130,'r']],
      linhas:L.map(m=>[dB(m.dia).slice(0,5),MOV_NOME[m.mov]+(m.mov==='inv'&&ok(m.dif)?` (${m.dif>=0?'+':''}${nf(m.dif)})`:''),movSinal(m)+' kg',m.mov==='ent'&&m.rs?rs(m.rs):'—',m.mov==='ent'&&m.rs&&m.kg?rs(m.rs/m.kg):'—',det(m)||'—',nf(m.saldo)]),
      cores:L.map(m=>[null,null,m.mov==='ent'?'#2e7d32':m.mov==='inv'?null:'#b3261e'])}],nome);}
function tEstIns(t){const i=G.it[t.id];if(!i)return voltar();const e=estoqueIns(i),per=perNorm(GT.per==null?30:GT.per),hj=hojeKey(),[de,ate]=perFaixa(per,'per');
  const M=e.M.filter(m=>m.dia>=de&&m.dia<=ate).reverse(),PGI=paginar(M,'pgI');
  const tot=k=>e.M.filter(m=>m.dia>=de&&m.dia<=ate&&m.mov===k).reduce((a,m)=>a+m.kg,0);
  const lin=m=>`<tr><td class="hora">${dB(m.dia).slice(0,5)}</td><td class="c">${MOV_NOME[m.mov]}${m.nf&&m.nf.id?` <button class="mini" data-g="nfVer" data-id="${esc(m.nf.id)}" data-mini="${esc(m.nf.idMini||'')}">📎 NF</button>`:''}<small>${esc(m.obs||'')}${m.mov==='inv'&&ok(m.dif)?` · acerto ${m.dif>=0?'+':''}${nf(m.dif)} kg`:''}${m.mov==='ent'&&m.rs?` · ${rs(m.rs)}`:''}</small></td>
    <td class="${m.mov==='ent'?'ok':m.mov==='inv'?'':'bad'}">${m.mov==='ent'?'+':m.mov==='inv'?'=':'−'}${nf(m.kg)}</td><td><b>${nf(m.saldo)}</b></td><td>${m.manual?`<button class="mini" data-g="ir" data-t="estForm" data-id="${m.uid}" aria-label="Editar">✎</button> <button class="mini danger" data-g="estRm" data-id="${m.uid}" aria-label="Apagar">✕</button>`:''}</td></tr>`;
  return `${voltar()}<section class="panel"><div class="curhead"><h2>${esc(i.nome)}</h2><span class="note">estoque</span></div>
    <div class="stat gStat3">${st('Saldo hoje',e.saldo==null?'—':nf(e.saldo)+' kg')}${st('Consumo/dia (7 d)',e.cons>0?nf(e.cons)+' kg':'—')}${st('Estoque para',ok(e.dias)?nf(e.dias,1)+' dia(s)':'—')}</div>
    ${(()=>{const p=precoIns(i,hojeKey()),au=precoMedioHist(i.uid).length>0;return `<div class="gEstMinLin"><div class="gEstPM"><small>Preço médio${au?'':' (manual)'}</small><b>${ok(p)?rs(p,2)+'/t':'—'}</b><button type="button" class="mini" data-g="ir" data-t="insForm" data-id="${i.uid}">ver cálculo</button></div>
      <div class="gEstMinEd"><label for="gEstMinIn">Estoque mínimo (kg)</label><div class="gEstMinIn"><input id="gEstMinIn" type="text" inputmode="decimal" value="${+i.estMin>0?vIn(+i.estMin):''}" placeholder="sem mínimo" autocomplete="off"><button type="button" class="lima" data-g="estMinSalva" data-id="${i.uid}">Salvar</button></div></div></div>`;})()}</section>
  <section class="panel"><button class="verde" data-g="estVerMov" data-id="${i.uid}">📋 Ver entradas e saídas de ${esc(i.nome)}</button><p class="note">Abre o relatório do Estoque já filtrado neste produto (período, tipo e fornecedor, com PDF, foto e Excel).</p></section>`;}
function tEstForm(t){const ed=t.id&&G.it[t.id]&&!G.it[t.id].del?G.it[t.id]:null,mov=ed?ed.mov:(t.mov||'ent'),I=gTodos('insumo').filter(i=>!i.inativo||(ed&&i.uid===ed.ins)).sort(porNome),tit=(ed?'Editar ':'')+{ent:'Entrada no estoque',sai:'Saída manual do estoque',inv:'Contagem do estoque'}[mov];
  const vKg=ed?+ed.kg:'',vRs=ed&&+ed.rs>0?+ed.rs:'',vPk=ed&&+ed.rs>0&&+ed.kg>0?Math.round(ed.rs/ed.kg*100)/100:'';
  return `${voltar()}<section class="panel"><h2>${tit}</h2><div class="gForm">${[
    {k:'emov',l:'Tipo',t:'sel',op:[['ent','＋ Entrada (compra/chegada)'],['sai','－ Saída manual (perda, outro uso)'],['inv','Contagem (acerto do saldo)']],v:mov},
    {k:'eins',l:'Produto',t:'sel',op:[['','Selecione']].concat(I.map(i=>[i.uid,i.nome])),v:ed?ed.ins:(t.ins||'')},
    {k:'edia',l:'Data',t:'dia',v:ed?ed.dia:hojeKey(),meia:1}].map(campo).join('')}
    ${mov==='ent'?`<div class="gTres">${[{k:'ekg',l:'Quantidade',suf:'kg',t:'num',v:vKg},{k:'ers',l:'Valor total da nota',t:'rs',v:vRs},{k:'erkg',l:'Valor por kg',t:'rs',v:vPk}].map(campo).join('')}</div>
      <p class="note gTresNota">Coloque a quantidade e o valor total (o valor por kg sai sozinho), ou a quantidade e o valor por kg.</p>`
      :campo({k:'ekg',l:mov==='inv'?'Quantidade contada':'Quantidade',suf:'kg',t:'num',v:vKg,meia:1})}
    ${mov==='ent'?[{k:'eobs',l:'Fornecedor (opcional)',v:ed?entForn(ed):'',sug:'forn'},{k:'enota',l:'Nº da NF (opcional)',v:ed?entNota(ed):'',ph:'Ex.: 84598',meia:1}].map(campo).join('')
      :campo({k:'eobs',l:'Observação (opcional)',v:ed?ed.obs||'':''})}</div>
    <button class="primary" data-g="salvaEst" data-id="${ed?ed.uid:''}">${ed?'Salvar alteração':'Salvar'}</button><button class="danger" data-g="estCancela">✕ Cancelar</button></section>`;}
/* ---------- ＋ NF: lê a nota fiscal (XML, PDF ou foto) e lança a entrada no estoque ---------- */
let NF=null,NF_IMG=null;
const PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
function carregarPdfJs(){if(window.pdfjsLib)return Promise.resolve(window.pdfjsLib);return new Promise((ok_,er)=>{const sc=document.createElement('script');sc.src=PDFJS+'pdf.min.js';
  sc.onload=()=>{try{pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.js';ok_(pdfjsLib);}catch(e){er(e);}};sc.onerror=()=>er(new Error('pdf'));document.head.appendChild(sc);});}
const numNF=v=>{if(v==null||v==='')return NaN;let t=String(v).trim();if(/,\d+$/.test(t))t=t.replace(/\./g,'').replace(',','.');else t=t.replace(/,/g,'');return parseFloat(t);};
const semAc=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
function nfDoXml(txt){const d=new DOMParser().parseFromString(txt,'text/xml'),g=(el,t)=>{const x=el&&el.getElementsByTagName(t)[0];return x?x.textContent.trim():'';};
  const ide=d.getElementsByTagName('ide')[0],emit=d.getElementsByTagName('emit')[0],dh=g(ide,'dhEmi')||g(ide,'dEmi');
  const itens=[...d.getElementsByTagName('det')].map(det=>{const p=det.getElementsByTagName('prod')[0];return {desc:g(p,'xProd'),un:g(p,'uCom').toUpperCase(),qtd:numNF(g(p,'qCom')),vTot:numNF(g(p,'vProd'))};});
  return {dia:dh?dh.slice(0,10):'',forn:g(emit,'xFant')||g(emit,'xNome'),num:g(ide,'nNF'),vNF:numNF(g(d.documentElement,'vNF')),itens};}
function nfDoTexto(t){const T=String(t||'').replace(/\s+/g,' '),U=semAc(T);
  const dt=(U.match(/EMISS[^0-9]{0,60}(\d{2}\/\d{2}\/\d{4})/)||U.match(/(\d{2}\/\d{2}\/\d{4})/)||[])[1];
  /* número da nota: pela chave de acesso (44 dígitos) ou pelo "Nº" */
  const ch=((U.match(/((?:\d{4}\s?){10}\d{4})/)||[])[1]||'').replace(/\s/g,'');
  let num=ch.length===44?String(+ch.slice(25,34)):'';
  if(!num)num=((U.match(/N[O0º°]?\s*[.:]?\s*(\d{3}\.\d{3}\.\d{3})/)||U.match(/N[º°O]\.?\s*:?\s*(\d{3,9})\b/)||[])[1]||'').replace(/\./g,'');if(num&&!ch)num=String(+num);
  /* fornecedor = emitente */
  let forn=((T.match(/EMITENTE\s+(.+?)\s+(?:ROD\b|RODOVIA|RUA\b|AV\b|AV\.|AVENIDA|ESTRADA|TRAVESSA|ALAMEDA|PRA[CÇ]A|FAZENDA|TELEFONE|FONE|CNPJ|\d)/i)||[])[1]||'').trim();
  if(!forn||forn.length<4)forn=((T.match(/RECEBEMOS\s+DE\s+(.+?)\s+OS\s+PRODUTOS/i)||[])[1]||'').trim();
  if(/^NF-?E\b|DESTINAT|REMETENTE/i.test(forn))forn='';
  const itens=[];let m;
  /* linha do produto: NCM (8) [CST] CFOP UN QTD V.UNIT V.TOTAL */
  const re=/(\d{8})\s+(?:\d{3}\s+)?([1-7]\d{3})\s+([A-Za-z]{1,6})\s+([\d.]+(?:,\d+)?)\s+([\d.]+,\d{2,10})\s+([\d.]+,\d{2})/g;
  while((m=re.exec(T))){const antes=T.slice(Math.max(0,m.index-80),m.index).replace(/^.*V\.?\s*TOTAL\s*/i,'').replace(/^\d+\s+/,'').trim();
    itens.push({desc:antes,un:semAc(m[3]),qtd:numNF(m[4]),vTot:numNF(m[6])});}
  /* modelo novo (DANFE com IBS/CBS): "DESCRIÇÃO … CST: 040 CFOP: 5102 46.240 KG 1,25 57.800,00" ou "… CST: 040 46.240 1,25 57.800,00 … CFOP: 5102 KG" */
  if(!itens.length){const qN=v=>/^\d{1,3}(\.\d{3})+$/.test(v)?+v.replace(/\./g,''):numNF(v);
    const dsc=i=>{let d=T.slice(0,i);const k=d.search(/VALOR DOS TRIBUTOS(?![\s\S]*VALOR DOS TRIBUTOS)/i);d=k>=0?d.slice(k+18):d.slice(-120);return d.replace(/\b(N\s+LT\.|LOTE|DATA FAB|\[NCM|CST:)[\s\S]*$/i,'').trim();};
    const r3=/CST:\s*\d{2,3}\s+CFOP:\s*[1-7]\d{3}\s+([\d.]+(?:,\d+)?)\s+([A-Za-z]{1,6})\s+([\d.]+,\d{2,10})\s+([\d.]+,\d{2})/g;
    while((m=r3.exec(T)))itens.push({desc:dsc(m.index),un:semAc(m[2]),qtd:qN(m[1]),vTot:numNF(m[4])});
    if(!itens.length){const r4=/CST:\s*\d{2,3}\s+([\d.]+(?:,\d+)?)\s+([\d.]+,\d{2,10})\s+([\d.]+,\d{2})/g;
      while((m=r4.exec(T))){const un=(T.slice(m.index).match(/CFOP:\s*[1-7]\d{3}\s+([A-Za-z]{1,6})\b/)||[])[1]||'';itens.push({desc:dsc(m.index),un:semAc(un),qtd:qN(m[1]),vTot:numNF(m[3])});}}}
  if(!itens.length){const r2=/\b(KG|KGS|TON|TN|T|SC|UN)\s+([\d.]+(?:,\d+)?)\s+([\d.]+,\d{2,10})\s+([\d.]+,\d{2})/g;while((m=r2.exec(U)))itens.push({desc:'',un:m[1],qtd:numNF(m[2]),vTot:numNF(m[4])});}
  let vNF=numNF((U.match(/VALOR\s+TOTAL\s+DA\s+NOTA[^0-9]{0,40}([\d.]+,\d{2})/)||[])[1]);
  if(!ok(vNF)){const v2=(U.match(/VLR\.?\s*NF\.?\s*R\$\s*([\d.,]+)/)||[])[1];if(v2)vNF=numNF(v2.replace(/\.(\d{2})$/,',$1'));}
  if(!ok(vNF)&&itens.length)vNF=itens.reduce((a,x)=>a+(ok(x.vTot)?x.vTot:0),0);
  /* descrição vazia: procura o nome de um insumo cadastrado no texto da nota */
  itens.forEach(x=>{if(!x.desc||!nfAcharIns(x.desc))x.desc=x.desc||'';x.todo=T;});
  return {dia:dt?dt.split('/').reverse().join('-'):'',forn,num,vNF,itens};}
const nfFator=(u,desc)=>{u=semAc(u).replace(/[^A-Z]/g,'');if(/^(KG|KGS|QUILO|QUILOS|KILO)$/.test(u))return 1;if(/^(TON|TONS|TN|T|TO|TL|TONELADA)$/.test(u))return 1000;
  /* v592: saco/fardo/big bag etc.: o peso de cada um vem na descrição (ex.: "ENERGY FULL - 25KG" → 25 kg por saco) */
  if(desc){const m=semAc(desc).match(/(\d+(?:[.,]\d+)?)\s*(KG|KGS|QUILOS?|K)\b/);if(m){const v=parseFloat(m[1].replace(/\.(?=\d{3}$)/,'').replace(',','.'));if(v>0&&v<=2000)return v;}const t=semAc(desc).match(/(\d+(?:[.,]\d+)?)\s*(TON|TONELADAS?)\b/);if(t){const v=parseFloat(t[1].replace(',','.'));if(v>0&&v<=50)return v*1000;}}
  return null;};
function nfAcharIns(desc){const D=semAc(desc),I=gTodos('insumo').filter(i=>!i.inativo);let best=null,bs=0;
  I.forEach(i=>{const ws=semAc(i.nome).split(/[^A-Z0-9]+/).filter(w=>w.length>=3);let sc=0;ws.forEach(w=>{if(D.includes(w))sc+=w.length;});if(sc>bs){bs=sc;best=i;}});return best?best.uid:'';}
function nfCanvasDe(file,max){return new Promise((ok_,er)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);URL.revokeObjectURL(u);ok_(cv);};im.onerror=er;im.src=u;});}
async function nfOCR(cv){if(typeof carregarOCR!=='function')return '';const w=await carregarOCR();const r=await w.recognize(cv);return (r&&r.data&&r.data.text)||'';}
async function nfLer(file){if(!file)return;NF={lendo:true,nome:file.name};gRender();
  try{let r=null,img=null;const nm=(file.name||'').toLowerCase();
    if(nm.endsWith('.xml')||/xml/.test(file.type))r=nfDoXml(await file.text());
    else if(nm.endsWith('.pdf')||file.type==='application/pdf'){const lib=await carregarPdfJs(),pdf=await lib.getDocument({data:await file.arrayBuffer()}).promise;let txt='';
      for(let p=1;p<=Math.min(pdf.numPages,3);p++){const pg=await pdf.getPage(p),tc=await pg.getTextContent();txt+=tc.items.map(i=>i.str).join(' ')+' ';}
      const pg=await pdf.getPage(1),vp=pg.getViewport({scale:2}),cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;const cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);await pg.render({canvasContext:cx,viewport:vp}).promise;
      img=await new Promise(o=>cv.toBlob(o,'image/jpeg',.85));if(txt.replace(/\s/g,'').length<60)txt=await nfOCR(cv);r=nfDoTexto(txt);}
    else{img=file;r=nfDoTexto(await nfOCR(await nfCanvasDe(file,2200)));}
    if(img){try{NF_IMG={big:await fzRedim(img,1600,.7),mini:await fzRedim(img,300,.6)};}catch(e){NF_IMG=null;}}
    const its=(r.itens&&r.itens.length?r.itens:[{desc:'',un:'',qtd:NaN,vTot:r.vNF}]).map(x=>{const f=nfFator(x.un,x.desc),todo=x.todo;delete x.todo;return Object.assign({},x,{ins:nfAcharIns(x.desc)||(r.itens.length<=1&&todo?nfAcharIns(todo):''),kg:ok(x.qtd)&&f?Math.round(x.qtd*f):NaN});});
    NF=Object.assign({},r,{itens:its,nome:file.name});}
  catch(e){console.error(e);NF={erro:'Não consegui ler esta nota. Tente o arquivo XML ou o PDF da nota, ou uma foto mais nítida.',nome:file.name};}
  gRender();}
function tEstNF(){const I=gTodos('insumo').filter(i=>!i.inativo).sort(porNome),op=[['','Selecione']].concat(I.map(i=>[i.uid,i.nome]));
  if(!NF)return `${voltar()}<section class="panel"><h2>Entrada pela nota fiscal</h2>
    <p class="note">Anexe a nota: o <b>XML</b> da NF-e (mais certo), o <b>PDF</b> da nota ou uma <b>foto</b> da DANFE. O app lê a data, o fornecedor, o número, os produtos, as quantidades e os valores. Você confere, escolhe o produto e lança.</p>
    <label class="gNfArq">📎 Anexar nota fiscal<input type="file" id="nfArq" accept=".xml,application/xml,text/xml,application/pdf,image/*" hidden></label></section>`;
  if(NF.lendo)return `${voltar()}<section class="panel"><h2>Entrada pela nota fiscal</h2><p class="note">Lendo a nota ${esc(NF.nome||'')}… (foto pode levar alguns segundos)</p></section>`;
  if(NF.erro)return `${voltar()}<section class="panel"><h2>Entrada pela nota fiscal</h2><p class="aviso warn">${esc(NF.erro)}</p><button data-g="nfOutra">Escolher outro arquivo</button></section>`;
  return `${voltar()}<section class="panel"><h2>Entrada pela nota fiscal</h2>
    ${NF_IMG?`<img class="gNfImg" src="${NF_IMG.mini}" alt="nota">`:''}<p class="note">Lido de ${esc(NF.nome||'')}${ok(NF.vNF)?` · valor total da nota ${rs(NF.vNF)}`:''}. Confira e corrija se precisar.</p>${(()=>{const D=nfDupl(NF.num,NF.forn);return D.length?`<p class="aviso warn" style="background:#fdecea;border-color:#e53935;color:#b71c1c">⚠ Esta nota (NF ${esc(String(NF.num))}${NF.forn?' · '+esc(NF.forn):''}) já foi ${nfDuplTxt(D)}. Lançar de novo duplica a entrada.</p>`:'';})()}
    <div class="gForm">${[{k:'edia',l:'Data',t:'dia',v:NF.dia||hojeKey(),meia:1},{k:'eobs',l:'Fornecedor',v:(()=>{const n=String(NF.forn||'').trim(),a=fornecedores().find(x=>fSem(x)===fSem(n));return a||n;})(),sug:'forn'},{k:'enota',l:'Nº da NF',v:NF.num||'',meia:1}].map(campo).join('')}</div>
    ${NF.itens.map((x,i)=>`<div class="gNfItem"><p class="note"><b>Na nota:</b> ${esc(x.desc||'—')}${ok(x.qtd)?` · ${nf(x.qtd,3)} ${esc(x.un||'')}`:''}${ok(x.vTot)?` · ${rs(x.vTot)}`:''}${ok(x.qtd)&&!nfFator(x.un,x.desc)?` <b>· unidade ${esc(x.un||'?')}: coloque os kg</b>`:ok(x.qtd)&&nfFator(x.un,x.desc)!==1&&!nfFator(x.un)?` <b>· ${nf(x.qtd,0)} ${esc(x.un||'')} × ${nf(nfFator(x.un,x.desc),0)} kg = ${nf(x.qtd*nfFator(x.un,x.desc),0)} kg</b>`:''}</p>
      <div class="gForm">${campo({k:'nfp'+i,l:'Produto',t:'sel',op,v:x.ins})}</div>
      <div class="gTres">${[{k:'nfk'+i,l:'Quantidade',suf:'kg',t:'num',v:ok(x.kg)?x.kg:''},{k:'nfv'+i,l:'Valor total',t:'rs',v:ok(x.vTot)?x.vTot:''},{k:'nfu'+i,l:'Valor por kg',t:'rs',v:ok(x.kg)&&ok(x.vTot)&&x.kg>0?Math.round(x.vTot/x.kg*100)/100:''}].map(campo).join('')}</div></div>`).join('')}
    <p class="note">Item sem produto escolhido não é lançado.</p>
    <button class="primary" data-g="nfSalva">✓ Lançar entrada${NF.itens.length>1?'s':''}</button><button data-g="nfOutra">Escolher outro arquivo</button><button class="danger" data-g="estCancela">✕ Cancelar</button></section>`;}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='nfArq'&&e.target.files&&e.target.files[0])nfLer(e.target.files[0]);});
document.addEventListener('input',e=>{const m=/^gf_nf([kvu])(\d+)$/.exec((e.target&&e.target.id)||'');if(!m)return;const i=m[2],kg=fn('nfk'+i),tot=fn('nfv'+i),pk=fn('nfu'+i),T=$('gf_nfv'+i),P=$('gf_nfu'+i);if(!T||!P)return;
  if(m[1]==='u'){if(kg>0&&pk>0)T.value=rsIn(Math.round(pk*kg*100)/100);}else if(kg>0&&tot>0)P.value=rsIn(Math.round(tot/kg*100)/100);});
/* v598: nota já lançada (mesmo número e mesmo fornecedor) — avisa ao ler e pergunta antes de lançar de novo */
const nfNorm=v=>String(v||'').replace(/\D/g,'').replace(/^0+/,'');
function nfDupl(nota,forn){const n=nfNorm(nota);if(!n)return [];const f=fSem(forn).replace(/[^A-Z0-9]/g,'');
  return gTodos('estmov').filter(m=>{if(m.mov!=='ent'||m.del)return false;const mn=nfNorm(m.nota||(m.nf&&m.nf.num)||((/NF[\s:.ºo°#-]*(\d+)/i.exec(m.obs||'')||[])[1]));if(mn!==n)return false;
    const g=fSem(entForn(m)).replace(/[^A-Z0-9]/g,'');return !f||!g||g===f||g.includes(f)||f.includes(g);});}
function nfDuplTxt(D){const dias=[...new Set(D.map(m=>dB(m.dia)))].join(', '),kg=D.reduce((a,m)=>a+(+m.kg||0),0),rs_=D.reduce((a,m)=>a+(+m.rs||0),0);
  return `lançada em ${dias} (${D.length} item${D.length>1?'s':''} · ${nf(kg,0)} kg${rs_>0?' · '+rs(rs_):''})`;}
async function nfSalvar(){if(!NF||!NF.itens)return;const dia=fv('edia'),obs=(fv('eobs')||'').trim(),nota=(fv('enota')||'').trim().replace(/^NF[\s:.ºo°#-]*/i,'');if(!dia)return toast('Coloque a data');
  const L=NF.itens.map((x,i)=>({ins:fv('nfp'+i),kg:fn('nfk'+i),rs:fn('nfv'+i)>0?fn('nfv'+i):fn('nfu'+i)>0?Math.round(fn('nfu'+i)*fn('nfk'+i)*100)/100:0})).filter(x=>x.ins);
  if(!L.length)return toast('Escolha o produto');if(L.some(x=>!(x.kg>0)))return toast('Coloque a quantidade em kg');
  {const D=nfDupl(nota,obs);if(D.length&&!await perg('Nota já lançada',`A NF ${nota}${obs?' de '+obs:''} já foi ${nfDuplTxt(D)}. Lançar de novo vai duplicar a entrada no estoque.`,'Lançar mesmo assim','Cancelar',false))return;}
  let anexo=null;if(NF_IMG&&navigator.onLine){toast('Guardando a nota…');try{const r=await postApi({acao:'fotoSalvar',img:NF_IMG.big.split(',')[1],mini:NF_IMG.mini.split(',')[1],nome:`NF ${nota||NF.num||''} ${dB(dia).replace(/\//g,'-')} ${Date.now()}`});if(r&&r.id){anexo={id:r.id,idMini:r.idMini||r.id,num:nota||NF.num||''};FZ_FOTO[anexo.idMini]=NF_IMG.mini;FZ_FOTO[anexo.id]=NF_IMG.big;}}catch(e){}}
  L.forEach(x=>{const e={uid:novoId('est'),tipo:'estmov',dia,ins:x.ins,mov:'ent',kg:x.kg,rs:x.rs,obs,nf:anexo};if(nota)e.nota=nota;gPut(e);});
  toast(`${L.length} entrada(s) lançada(s)${NF_IMG&&!anexo?' · a imagem da nota não foi guardada (sem internet)':''}`);NF=null;NF_IMG=null;GT={t:'estoque'};gRender();window.scrollTo({top:0});}
async function nfVer(id,mini){const w=document.createElement('div');w.className='fzFotoTela';w.innerHTML=`<img src="${FZ_FOTO[id]||FZ_FOTO[mini]||''}" alt=""><span class="fzFotoCarr">${FZ_FOTO[id]?'':'carregando…'}</span><button aria-label="Fechar">✕</button>`;
  w.onclick=()=>w.remove();document.body.appendChild(w);if(!FZ_FOTO[id]){await fzFotoCarregar(id);const im=w.querySelector('img'),s_=w.querySelector('.fzFotoCarr');if(FZ_FOTO[id]){im.src=FZ_FOTO[id];s_.textContent='';}else s_.textContent='não consegui abrir a nota (sem internet?)';}}
/* entrada: quantidade × valor por kg = valor total (preenche um a partir dos outros) */
document.addEventListener('input',e=>{const id=e.target&&e.target.id;if(!['gf_ekg','gf_ers','gf_erkg'].includes(id))return;const kg=fn('ekg'),tot=fn('ers'),pk=fn('erkg'),T=$('gf_ers'),P=$('gf_erkg');if(!T||!P)return;
  if(id==='gf_erkg'){if(kg>0&&pk>0)T.value=rsIn(Math.round(pk*kg*100)/100);}
  else if(kg>0&&tot>0)P.value=rsIn(Math.round(tot/kg*100)/100);});
/* ---------- Fornecedores (Estoque › Fornecedores): cadastro simples, só o nome ---------- */
const fornEntradas=n=>{const k=fSem(n);return gTodos('estmov').filter(x=>x.mov==='ent'&&fSem(entForn(x))===k);};
const fornReg=n=>{const k=fSem(n);return gTodos('fornecedor').find(f=>fSem(f.nome)===k);};
function tFornec(){const L=fornecedores().map(n=>({n,f:fornReg(n),E:fornEntradas(n)}));
  const lin=({n,f,E})=>`<div class="gItem gFornIt"><div class="gItemTopo"><b>${esc(n)}</b><span class="note">${E.length?E.length+' entrada(s)':'sem entradas'}</span></div>
    <div class="gFornBts"><button type="button" class="mini" data-g="ir" data-t="fornForm" ${f?`data-id="${f.uid}"`:`data-nome="${esc(n)}"`}>✎ Editar</button>${!E.length&&f?`<button type="button" class="mini danger" data-g="fornExc" data-id="${f.uid}">✕ Excluir</button>`:''}</div></div>`;
  return `${voltar()}<section class="panel"><div class="curhead"><h2>🏢 Fornecedores</h2><span class="note">${L.length}</span></div>
    <button class="lima" data-g="ir" data-t="fornForm">＋ Novo fornecedor</button>
    ${L.map(lin).join('')||'<p class="note">Nenhum fornecedor ainda.</p>'}
    <p class="note">Só dá para excluir fornecedor sem entrada lançada. Mudar o nome muda também nas entradas dele.</p></section>`;}
function tFornForm(t){const f=t.id&&G.it[t.id]&&!G.it[t.id].del?G.it[t.id]:null,nome=f?f.nome:(t.nome||''),E=nome?fornEntradas(nome):[];
  return `${voltar()}<section class="panel"><h2>${nome?'Editar fornecedor':'Novo fornecedor'}</h2><div class="gForm">${campo({k:'fnome',l:'Nome do fornecedor',v:nome,ph:'Ex.: INTERGRAOS'})}</div>
    ${E.length?`<p class="note">${E.length} entrada(s) com este fornecedor: se mudar o nome, muda nelas também.</p>`:''}
    <button class="primary" data-g="fornSalva">${nome?'Salvar alteração':'Salvar'}</button></section>`;}
async function fornSalvar(){const t=GT,f=t.id&&G.it[t.id]&&!G.it[t.id].del?G.it[t.id]:null,velho=f?f.nome:(t.nome||'');let novo=(fv('fnome')||'').trim();
  if(!novo)return toast('Coloque o nome');
  const outro=fSem(novo)!==fSem(velho)&&fornecedores().find(n=>fSem(n)===fSem(novo));
  if(outro){if(!velho)return toast('Já existe um fornecedor com esse nome');
    /* nome igual a outro já cadastrado: junta os dois (as entradas passam para o outro) */
    if(!(window.perg?await perg(`Juntar com ${outro}?`,`Já existe o fornecedor ${outro}. As entradas de ${velho} passam para ele e ${velho} sai da lista.`,'Sim, juntar','Não',true):confirm('Juntar?')))return;
    novo=outro;const rv=f||fornReg(velho);if(rv&&fSem(rv.nome)!==fSem(novo))gDel(rv.uid);}
  const reg=outro?fornReg(novo):(f||(velho&&fornReg(velho)));gPut(Object.assign({},reg||{},{uid:reg?reg.uid:novoId('forn'),tipo:'fornecedor',nome:novo}));
  let n=0;if(velho&&novo!==velho)fornEntradas(velho).forEach(x=>{const y=JSON.parse(JSON.stringify(x)),nt=entNota(x);y.obs=novo;if(nt)y.nota=nt;gPut(y);n++;});
  toast(n?`Fornecedor salvo · ${n} entrada(s) atualizada(s)`:'Fornecedor salvo');gVoltar();}
/* ---------- Relatório de entradas: período, fornecedor e produto ---------- */
function entRelDados(){const per=perNorm(GT.perR==null?30:GT.perR),[de,ate]=perFaixa(per,'perR'),fo=GT.rForn||'',ins=GT.rIns||'';
  const L=gTodos('estmov').filter(x=>x.mov==='ent'&&x.dia>=de&&x.dia<=ate&&(!ins||x.ins===ins)&&(!fo||fSem(entForn(x))===fSem(fo)))
    .map(x=>({dia:x.dia,ins:x.ins,prod:(G.it[x.ins]&&G.it[x.ins].nome)||'—',forn:entForn(x),nota:entNota(x),kg:+x.kg||0,rs:+x.rs||0,nf:x.nf||null,ts:x.ts||0}))
    .sort((a,b)=>b.dia.localeCompare(a.dia)||b.ts-a.ts);
  const kg=L.reduce((a,x)=>a+x.kg,0),vr=L.reduce((a,x)=>a+x.rs,0),kgV=L.filter(x=>x.rs>0).reduce((a,x)=>a+x.kg,0);
  return {L,per,de,ate,fo,ins,kg,vr,pm:kgV>0?vr/kgV:NaN,perTxt:perTexto(per,'perR')};}
function tEntRel(){const D=entRelDados(),P=paginar(D.L,'pgR'),I=gTodos('insumo').sort(porNome);
  return `${voltar()}<section class="panel"><div class="curhead"><h2>📋 Relatório de entradas</h2><span class="note">${D.L.length}</span></div>
    ${perSelHTML(D.per,'perR')}
    <div class="gForm gEntFiltro">${campo({k:'rForn',l:'Fornecedor',t:'sel',op:[['','Todos os fornecedores']].concat(fornecedores().map(n=>[n,n])),v:D.fo})}${campo({k:'rIns',l:'Produto',t:'sel',op:[['','Todos os produtos']].concat(I.map(i=>[i.uid,i.nome])),v:D.ins})}</div>
    <div class="stat gStat3">${st('Quantidade',nf(D.kg)+' kg')}${st('Valor total',D.vr?rs(D.vr):'—')}${st('Preço médio',ok(D.pm)?rs(D.pm)+'/kg':'—')}</div>
    ${D.L.length?`<div class="row compart fz3"><button class="verde" data-g="entRelExp" data-o="pdf">📄 PDF</button><button class="verde" data-g="entRelExp" data-o="img">🖼 Foto</button><button class="verde" data-g="entRelExp" data-o="xls">📊 Excel</button></div>
    ${P.sel}<div class="tablebox"><table class="gTab gEstTab"><thead><tr><th>Dia</th><th>Produto · fornecedor</th><th>kg</th><th>Valor</th></tr></thead><tbody>${P.itens.map(x=>`<tr><td class="hora">${dB(x.dia).slice(0,5)}</td><td class="c">${esc(x.prod)}<small>${esc(x.forn||'sem fornecedor')}${x.nota?' · NF '+esc(x.nota):''}${x.nf&&x.nf.id?` <button class="mini" data-g="nfVer" data-id="${esc(x.nf.id)}" data-mini="${esc(x.nf.idMini||'')}">📎 NF</button>`:''}</small></td><td class="ok">${nf(x.kg)}</td><td>${x.rs?rs(x.rs):'—'}<small>${x.rs&&x.kg?rs(x.rs/x.kg)+'/kg':''}</small></td></tr>`).join('')}</tbody></table></div>${P.nav}`:'<p class="note">Nenhuma entrada com esses filtros.</p>'}</section>`;}
function entRelExp(tipo){const D=entRelDados();if(!D.L.length)return toast('Nada nesse filtro');const d=dB(hojeKey()),nome=`Entradas ${d.replace(/\//g,'-')}`,
  filt=[D.perTxt,D.fo||'todos os fornecedores',D.ins&&G.it[D.ins]?G.it[D.ins].nome:'todos os produtos'].join(' · ');
  if(tipo==='xls')return gExcel(nome,[['Entradas',['Data','Produto','Fornecedor','Nº NF','Quantidade (kg)','Valor total (R$)','Valor por kg (R$)'],
    D.L.map(x=>[xc(x.dia,'dia'),xc(x.prod),xc(x.forn||''),xc(x.nota||''),xc(x.kg,'int'),xc(x.rs||NaN,'rs'),xc(x.rs&&x.kg?x.rs/x.kg:NaN,'rs')]).concat([[xc('Total'),xc(''),xc(''),xc(''),xc(D.kg,'int'),xc(D.vr||NaN,'rs'),xc(D.pm,'rs')]]),[11,22,34,12,15,16,16]]]);
  window.__expPdf=tipo==='pdf';
  return enviarImg(`FJK - Entradas no estoque - ${d}`,[{cab:`Entradas · ${filt}`,cols:[['Quantidade',300,'c'],['Valor total',300,'c'],['Preço médio',300,'c'],['Lançamentos',250,'c']],
      linhas:[[nf(D.kg)+' kg',D.vr?rs(D.vr):'—',ok(D.pm)?rs(D.pm)+'/kg':'—',String(D.L.length)]]},
    {cab:'Lançamentos',cols:[['Data',100,'l'],['Produto',200,'l'],['Fornecedor',330,'l'],['NF',110,'l'],['Quantidade',140,'r'],['Valor total',150,'r'],['R$/kg',110,'r']],
      linhas:D.L.map(x=>[dB(x.dia).slice(0,5),x.prod,x.forn||'—',x.nota||'—',nf(x.kg)+' kg',x.rs?rs(x.rs):'—',x.rs&&x.kg?rs(x.rs/x.kg):'—']).concat([['Total','','','',nf(D.kg)+' kg',D.vr?rs(D.vr):'—',ok(D.pm)?rs(D.pm):'—']])}],nome);}
function salvaEst(id){const ed=id&&G.it[id]&&!G.it[id].del?G.it[id]:null;const mov=fv('emov'),ins=fv('eins'),dia=fv('edia'),kg=fn('ekg');
  if(!ins)return toast('Escolha o produto');if(!dia)return toast('Coloque a data');if(!(kg>=0)||(mov!=='inv'&&!(kg>0)))return toast('Coloque a quantidade em kg');
  const rsT=mov==='ent'?(fn('ers')>0?fn('ers'):fn('erkg')>0?Math.round(fn('erkg')*kg*100)/100:0):0;
  const x=Object.assign({},ed||{},{uid:ed?ed.uid:novoId('est'),tipo:'estmov',dia,ins,mov,kg,rs:rsT,obs:(fv('eobs')||'').trim()});
  if(mov==='ent'){const nt=(fv('enota')||'').trim().replace(/^NF[\s:.ºo°#-]*/i,'');if(nt)x.nota=nt;else delete x.nota;}else delete x.nota;
  gPut(x);
  toast(ed?'Lançamento alterado':mov==='ent'?'Entrada lançada':mov==='inv'?'Contagem lançada':'Saída lançada');gVoltar();}

/* segurança: toda leitura de hoje tem que ter previsto. Se o curral ficou sem previsto (ex.: outro aparelho sobrescreveu) e ainda não foi tratado hoje, refaz pelo kg da leitura */
function garantirPrevLeituras(){try{if(typeof modoVer!=='undefined'&&modoVer)return 0;if(!S||!S.prev||!window.prevApi)return 0;const hj=hojeKey();let n=0;
  gTodos('leitura').filter(x=>x.dia===hj&&+x.novo>0).forEach(x=>{const c=x.curral,tem=Object.keys(S.prev).some(k=>+((S.prev[k]||{})[c])>0),feito=(typeof HIST!=='undefined'?HIST:[]).some(r=>r.dia===hj&&r.curral===c);
    /* vale o que foi enviado por último: se o previsto que veio de outro aparelho é mais novo que esta leitura, não refaz (ex.: a leitura mudou para 0 kg em outro celular e esta cópia ainda está atrasada) */
    if(!tem&&+x.ts>0&&+S.prevPuxadoTs>+x.ts)return;
    if(!tem&&(typeof curralAtivo!=='function'||curralAtivo(c))){aplicaPrev(c,+x.novo,S.prev);n++;
      /* mantém a divisão da leitura por trato (ex.: T1 zerado), em vez da divisão padrão */
      const spx=splitEscala(x.split,+x.novo,x.splitFix);if(!feito&&spx&&spx.length>1){const ks=tratosAtivos().map(Number).slice(0,spx.length);
        if(ks.length===spx.length){Object.keys(S.prev).forEach(k=>{if(S.prev[k])delete S.prev[k][c];});ks.forEach((k,i)=>{const v=Math.round(+spx[i]||0);if(v>0){S.prev[k]=S.prev[k]||{};S.prev[k][c]=v;}});}}
      /* já tratado hoje (o previsto tinha sumido): o trato feito volta com o previsto que foi usado; o último trato acerta a diferença */
      if(feito){const rs=HIST.filter(r=>r.dia===hj&&r.curral===c),por={};rs.forEach(r=>{por[r.trato]=(por[r.trato]||0)+(+r.prev||0);});
        Object.keys(por).forEach(k=>{if(por[k]>0){S.prev[k]=S.prev[k]||{};S.prev[k][c]=por[k];}});
        try{if(S.prevOrig&&S.prevOrig.v){delete S.prevOrig.v[c];delete S.prevOrig.set[c];}}catch(e){}
        try{const T=+x.novo,ks=Object.keys(S.prev).map(Number).filter(k=>+((S.prev[k]||{})[c])>0).sort((a,b)=>a-b),ult=ks[ks.length-1];
          if(ult&&!por[ult]){const outros=ks.filter(k=>k!==ult).reduce((a,k)=>a+(+S.prev[k][c]),0),real=rs.reduce((a,r)=>a+(+r.forn||0),0),prevFeito=Object.values(por).reduce((a,b)=>a+b,0);
            S.prev[ult][c]=Math.max(0,arredPrev(T-outros-(real-prevFeito)));}}catch(e){}}}});
  /* leitura de hoje com 0 kg (sem trato neste dia): o curral sai dos tratos ainda não feitos, mesmo que outro aparelho tenha devolvido o previsto antigo */
  gTodos('leitura').filter(x=>x.dia===hj&&!x.del&&x.semTrato).forEach(x=>{const c=x.curral,feitos=new Set((typeof HIST!=='undefined'?HIST:[]).filter(r=>r.dia===hj&&r.curral===c).map(r=>+r.trato));
    Object.keys(S.prev).forEach(k=>{const m=S.prev[k];if(!feitos.has(+k)&&m&&c in m){delete m[c];n++;}});
    try{if(S.prevOrig&&S.prevOrig.v){delete S.prevOrig.v[c];delete S.prevOrig.set[c];}}catch(e){}});
  if(n){marcarPrev();if(typeof render==='function')render();}return n;}catch(e){return 0;}}
setInterval(garantirPrevLeituras,20000);setTimeout(garantirPrevLeituras,6000);
/* ---------- compensação garantida: terminou um trato e o último trato do curral ainda está com o previsto original?
   ajusta o último trato pelo que foi a mais/a menos (vale para qualquer aparelho em Executar; não mexe se mudaram o previsto à mão) ---------- */
function garantirCompensacao(){try{if(typeof modoVer!=='undefined'&&modoVer)return 0;if(!S||!S.prev||typeof compensarCurral!=='function')return 0;
  const hj=hojeKey();if(typeof diaAtivo==='function'&&diaAtivo()!==hj)return 0;let n=0;
  let a=+gCfg().arred;if(!(a>0))a=10;
  gTodos('leitura').filter(x=>x.dia===hj&&+x.novo>0).forEach(x=>{const c=x.curral;
    const ks=Object.keys(S.prev).map(Number).filter(k=>+((S.prev[k]||{})[c])>0).sort((p,q)=>p-q);if(ks.length<2)return;
    const regs=HIST.filter(r=>r.dia===hj&&r.curral===c);if(!regs.length)return;
    const feitos=new Set(regs.map(r=>+r.trato)),ult=ks[ks.length-1];if(feitos.has(ult))return;
    /* só mexe se o previsto do curral ainda é exatamente a divisão original da leitura (não compensado e ninguém mudou à mão) */
    const tmp={};try{prevApi.distribuir(c,+x.novo,ks.length,tmp);}catch(e){return;}
    const soma=ks.reduce((s_,k)=>s_+(+S.prev[k][c]),0);
    if(soma!==arredPrev(+x.novo)||!ks.every(k=>Math.abs((+((tmp[k]||{})[c])||0)-(+S.prev[k][c]))<=a))return;
    const real=regs.reduce((s_,r)=>s_+(+r.forn||0),0),prevFeito=ks.filter(k=>feitos.has(k)).reduce((s_,k)=>s_+(+S.prev[k][c]),0);
    if(Math.abs(real-prevFeito)<a/2)return;           // fez certinho: nada a ajustar
    if(S.prevOrig&&S.prevOrig.dia===hj&&S.prevOrig.set)delete S.prevOrig.set[c],S.prevOrig.v&&delete S.prevOrig.v[c];
    if(compensarCurral(c))n++;});
  if(n&&typeof render==='function')render();if(n&&typeof renderPrev==='function'&&$('viewPrev')&&!$('viewPrev').hidden)renderPrev();return n;}catch(e){return 0;}}
window.garantirCompensacao=garantirCompensacao;
setInterval(garantirCompensacao,20000);setTimeout(garantirCompensacao,8000);

/* ===================== Escore de fezes (Tratos › Fezes) =====================
   Escala 1 a 5: 1 líquida · 2 mole · 3 ideal (pastosa) · 4 firme · 5 seca/dura.
   Cada avaliação: dia + curral, quantas fezes em cada escore, observação. Média ponderada = Σ(escore × qtd) ÷ total.  */
const FZ_DESC=['','Líquida','Mole','Ideal','Firme','Seca'];
const fzId=(dia,c)=>'fz-'+dia+'-'+c;
const fzItem=(dia,c)=>{const x=G.it[fzId(dia,c)];return x&&!x.del?x:null;};
function fzCalc(cs){cs=(cs||[0,0,0,0,0]).map(n=>+n||0);const tot=cs.reduce((a,b)=>a+b,0);
  return {cs,tot,pct:cs.map(n=>tot?n/tot*100:0),media:tot?cs.reduce((a,n,i)=>a+n*(i+1),0)/tot:null};}
/* leitura: média 2,5 a 3,5 e no máx. 20% em 1+2 (acidose) ou 4+5 (fibra/pouca água) */
function fzStatus(k){if(!k||!k.tot)return {cl:'',txt:'—'};const b=k.pct[0]+k.pct[1],a=k.pct[3]+k.pct[4];
  if(b>20)return {cl:'bad',txt:'Mole demais (risco de acidose)'};if(a>20)return {cl:'warn',txt:'Firme demais'};
  if(k.media<2.5)return {cl:'warn',txt:'Tendendo a mole'};if(k.media>3.5)return {cl:'warn',txt:'Tendendo a firme'};return {cl:'ok',txt:'Ideal'};}
const fz1=v=>v==null?'—':v.toFixed(2).replace('.',',');
const fzPc=v=>v.toFixed(1).replace('.',',')+'%';
function fzCurrais(dia,loc){const s=new Set();gTodos('lote').filter(l=>cabPres(l,dia)>0).forEach(l=>{const c=curralEm(l,dia);if(c&&doLocal(loc||'T',c))s.add(c);});
  gTodos('fezes').filter(x=>x.dia===dia&&doLocal(loc||'T',x.curral)).forEach(x=>s.add(x.curral));
  return [...s].sort(alfa);}  // ordem alfabética (C-3, C-4 … C-10)
/* histórico: as últimas N leituras (dias com avaliação), não N dias corridos */
function fzIni(t,dia,cH){const ds=[...new Set(gTodos('fezes').filter(x=>x.dia<=dia&&(cH?nAt(x.curral)===cH:doLocal(t.loc,nAt(x.curral)))&&fzCalc(x.c).tot).map(x=>x.dia))].sort();
  const hN=[7,15,30].includes(+t.hN)?+t.hN:30;return ds.length?ds[Math.max(0,ds.length-hN)]:dia;}
function tFezes(t){const hj=hojeKey();t.dia=t.dia||hj;t.loc=t.loc||'T';const dia=t.dia,Cs=fzCurrais(dia,t.loc);
  if(t.cur&&!Cs.includes(t.cur))t.cur=null;
  const chips=Cs.map(c=>{const k=fzCalc((fzItem(dia,c)||{}).c),st=fzStatus(k);
    return `<button class="fzChip ${t.cur===c?'sel':''} ${k.tot?'feito '+st.cl:''}" data-g="fzCur" data-c="${esc(c)}"><b>${esc(c)}</b><small>${k.tot?'✓ média '+fz1(k.media):'avaliar'}</small></button>`;}).join('');
  let ficha='';
  if(t.cur){const c=t.cur,x0=fzItem(dia,c);if(!t.fzR)t.fzR={c:((x0&&x0.c)||[0,0,0,0,0]).map(v=>+v||0),obs:(x0&&x0.obs)||'',orig:JSON.stringify([((x0&&x0.c)||[0,0,0,0,0]).map(v=>+v||0),(x0&&x0.obs)||''])};
    const x=Object.assign({},x0||{},{c:t.fzR.c,obs:t.fzR.obs}),k=fzCalc(x.c),st=fzStatus(k);
    const L=gTodos('lote').filter(l=>curralEm(l,dia)===c&&cabPres(l,dia)>0);
    ficha=`<section class="panel fzFicha"><div class="curhead"><h2>${esc(c)}</h2><span class="note">${L.map(l=>esc(l.nome)+' · '+nf(cabPres(l,dia))+' cab').join(' · ')}</span></div>
      <div class="fzTot"><span>Total de fezes avaliadas</span><b>${k.tot}</b></div>
      ${[1,2,3,4,5].map(i=>`<div class="fzLinha e${i}"><div><b>Escore ${i}</b> · ${fzPc(k.pct[i-1])}<small>${FZ_DESC[i]}</small></div>
        <button class="fzBt" data-g="fzMenos" data-i="${i}" aria-label="Menos escore ${i}"${k.cs[i-1]?'':' disabled'}>−</button><b class="fzN">${k.cs[i-1]}</b>
        <button class="fzBt mais" data-g="fzMais" data-i="${i}" aria-label="Mais escore ${i}">+</button></div>`).join('')}
      <div class="fzMedia ${st.cl}"><span>Escore médio ponderado</span><b>${fz1(k.media)}</b><em>${st.txt}</em></div>
      ${fzFotosHTML(x)}
      <label for="fzObs">Observações</label><textarea id="fzObs" rows="2" placeholder="Ex.: fezes com grãos inteiros, muco, bolhas…">${esc((x&&x.obs)||'')}</textarea>
      <div class="fzSalvaLin"><button class="primary" data-g="fzSalvar">💾 Salvar score</button><button class="danger" data-g="fzCancelar">✕ Cancelar</button></div>
      ${x0&&fzCalc(x0.c).tot?`<button class="mini danger" data-g="fzApagar">Apagar avaliação deste curral</button>`:''}</section>`;}
  /* relatório do dia */
  const R=gTodos('fezes').filter(x=>x.dia===dia&&doLocal(t.loc,x.curral)).map(x=>({c:x.curral,k:fzCalc(x.c),obs:x.obs})).filter(o=>o.k.tot).sort((a,b)=>alfa(a.c,b.c));
  const G5=[0,0,0,0,0];R.forEach(o=>o.k.cs.forEach((n,i)=>G5[i]+=n));const KG=fzCalc(G5);
  const rel=R.length?`<section class="panel"><div class="curhead"><h2>Relatório do dia · ${dB(dia).slice(0,5)}</h2><span class="note">${R.length} curral(is) · ${KG.tot} fezes</span></div>
    <div class="tablebox"><table class="gTab fzTab"><thead><tr><th>Curral</th><th>N</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>Média</th></tr></thead><tbody>
    ${R.map(o=>`<tr data-g="fzCur" data-c="${esc(o.c)}"><td class="c">${esc(o.c)}</td><td>${o.k.tot}</td>${o.k.pct.map((p,i)=>`<td class="${i===2?'fz3':''}">${p?p.toFixed(0)+'%':'·'}</td>`).join('')}<td class="${fzStatus(o.k).cl}"><b>${fz1(o.k.media)}</b></td></tr>`).join('')}
    <tr class="grp"><td>Geral</td><td>${KG.tot}</td>${KG.pct.map(p=>`<td>${p.toFixed(0)}%</td>`).join('')}<td class="${fzStatus(KG).cl}"><b>${fz1(KG.media)}</b></td></tr></tbody></table></div>
    <p class="note">Ideal: maioria no escore 3 e média entre 2,5 e 3,5. Mais de 20% em 1+2 = fezes moles (risco de acidose). Mais de 20% em 4+5 = fezes firmes.</p></section>`
    :`<section class="panel"><p class="note">Nenhuma avaliação de fezes em ${dB(dia)}${t.loc!=='T'?' neste local':''}.</p></section>`;
  /* histórico */
  const hN=[7,15,30].includes(+t.hN)?+t.hN:30,cH=t.hCur||'',ini=fzIni(t,dia,cH);
  const HI=gTodos('fezes').filter(x=>x.dia>=ini&&x.dia<=dia&&(cH?nAt(x.curral)===cH:doLocal(t.loc,nAt(x.curral))));
  const porDia={};HI.forEach(x=>{const k=fzCalc(x.c);if(!k.tot)return;const d=porDia[x.dia]||(porDia[x.dia]=[0,0,0,0,0]);k.cs.forEach((n,i)=>d[i]+=n);});
  const dias=Object.keys(porDia).sort().reverse();
  const opC=[...new Set(gTodos('fezes').map(x=>x.curral))].sort(alfa);
  const hist=`<section class="panel"><div class="curhead"><h2>Histórico</h2><div class="fzHN">${[7,15,30].map(n=>`<button class="${n===hN?'sel':''}" data-g="fzHN" data-n="${n}">${n} leituras</button>`).join('')}</div></div>
    <select id="fzHCur"><option value="">${t.loc==='T'?'Todos os currais':t.loc==='C'?'Todo o confinamento':'Todo o pasto'}</option>${opC.map(c=>`<option${c===cH?' selected':''}>${esc(c)}</option>`).join('')}</select>
    ${dias.length?`<div class="fzBarras">${dias.slice().reverse().map(d=>{const k=fzCalc(porDia[d]);return `<div class="fzBar" title="${dB(d)} · média ${fz1(k.media)}">${k.pct.map((p,i)=>`<i class="e${i+1}" style="height:${p}%"></i>`).join('')}<small>${dB(d).slice(0,5)}</small></div>`;}).join('')}</div>
      <div class="fzLeg">${[1,2,3,4,5].map(i=>`<span><i class="e${i}"></i>${i} ${FZ_DESC[i]}</span>`).join('')}</div>
      <div class="tablebox"><table class="gTab fzTab"><thead><tr><th>Dia</th><th>N</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>Média</th></tr></thead><tbody>
      ${dias.map(d=>{const k=fzCalc(porDia[d]);return `<tr><td class="c">${dB(d).slice(0,5)}</td><td>${k.tot}</td>${k.pct.map((p,i)=>`<td class="${i===2?'fz3':''}">${p?p.toFixed(0)+'%':'·'}</td>`).join('')}<td class="${fzStatus(k).cl}"><b>${fz1(k.media)}</b></td></tr>`;}).join('')}</tbody></table></div>
      <div class="row compart fz3"><button class="verde" data-g="fzHPdf">📄 PDF</button><button class="verde" data-g="fzHImg">🖼 Foto</button><button class="verde" data-g="fzXlsHist">📊 Excel</button></div>`:'<p class="note">Sem avaliações nesse período.</p>'}</section>`;
  return `<section class="panel"><h2>Escore de fezes</h2>${navData('fzDia',dia,'')}${typeof selSetas==='function'&&window.LOC_OPS?`<div class="gCoLocNav">${selSetas('Local',LOC_OPS,Math.max(0,LOC_OPS.findIndex(o=>o[0]===t.loc)),'data-g="fzLocP" data-n','data-fzlsel')}</div>`:locBotoes('fzLoc',t.loc)}
    ${!t.cur&&R.length?`<div class="row compart fz3 fzExpTopo"><button class="verde" data-g="fzPdf">📄 PDF</button><button class="verde" data-g="fzImg">🖼 Foto</button><button class="verde" data-g="fzXls">📊 Excel</button></div>`:''}
    ${t.cur?`<p class="note fzEditando">✏️ Avaliando o <b>${esc(t.cur)}</b>. Salve o score ou cancele para escolher outro curral.</p>`:`<p class="note">Escolha o curral e toque em + para cada fezes avaliada.</p>
    <div class="fzChips">${chips||'<p class="note">Nenhum curral com lote neste local.</p>'}</div>`}</section>${ficha}${t.cur?'':rel+hist}`;}
function fzMudar(i,d){const t=GT,c=t.cur;if(!c||!t.fzR)return;t.fzR.c[i-1]=Math.max(0,t.fzR.c[i-1]+d);
  const o=$('fzObs');if(o)t.fzR.obs=o.value;const y=window.scrollY;gRender();window.scrollTo({top:y});}
function fzSalvar(){const t=GT,c=t.cur;if(!c||!t.fzR)return;const o=$('fzObs');if(o)t.fzR.obs=o.value;
  const x=fzItem(t.dia,c),n=x?JSON.parse(JSON.stringify(x)):{uid:fzId(t.dia,c),tipo:'fezes',dia:t.dia,curral:c};n.c=t.fzR.c.slice();n.obs=t.fzR.obs;n.hora=new Date().toTimeString().slice(0,5);
  gPut(n);toast(`${c}: score salvo`);t.cur=null;t.fzR=null;gRender();window.scrollTo({top:0,behavior:'smooth'});}
function fzImg(){const t=GT,R=gTodos('fezes').filter(x=>x.dia===t.dia&&doLocal(t.loc,x.curral)).map(x=>({c:x.curral,k:fzCalc(x.c),obs:x.obs})).filter(o=>o.k.tot).sort((a,b)=>alfa(a.c,b.c));
  const G5=[0,0,0,0,0];R.forEach(o=>o.k.cs.forEach((n,i)=>G5[i]+=n));const KG=fzCalc(G5);
  enviarImg(`Escore de fezes · ${dB(t.dia)}`,[{cab:'% de fezes em cada escore (1 líquida · 3 ideal · 5 seca)',cols:[['Curral',170,'l'],['N',60,'r'],['1',90,'r'],['2',90,'r'],['3',90,'r'],['4',90,'r'],['5',90,'r'],['Média',100,'r']],
    linhas:R.map(o=>[o.c,String(o.k.tot)].concat(o.k.pct.map(p=>p.toFixed(0)+'%'),[fz1(o.k.media)])),total:['GERAL',String(KG.tot)].concat(KG.pct.map(p=>p.toFixed(0)+'%'),[fz1(KG.media)])},
    ...(R.some(o=>o.obs)?[{cab:'Observações',cols:[['Curral',170,'l'],['Observação',700,'l']],linhas:R.filter(o=>o.obs).map(o=>[o.c,o.obs])}]:[])],`Escore de fezes ${dB(t.dia).replace(/\//g,'-')}`);}
function fzXls(hist){const t=GT;
  if(!hist){const R=gTodos('fezes').filter(x=>x.dia===t.dia&&doLocal(t.loc,x.curral)).map(x=>({c:x.curral,k:fzCalc(x.c),obs:x.obs})).filter(o=>o.k.tot).sort((a,b)=>alfa(a.c,b.c));
    return gExcel(`Escore de fezes ${dB(t.dia).replace(/\//g,'-')}`,[['Escore de fezes',['Dia','Curral','Total','Esc. 1','Esc. 2','Esc. 3','Esc. 4','Esc. 5','% 1','% 2','% 3','% 4','% 5','Média','Situação','Observação'],
      R.map(o=>[xc(t.dia,'dia'),xc(o.c),xc(o.k.tot,'int')].concat(o.k.cs.map(n=>xc(n,'int')),o.k.pct.map(p=>xc(p/100,'pct')),[xc(o.k.media,'dec'),xc(fzStatus(o.k).txt),xc(o.obs||'')])),[11,16,8,7,7,7,7,7,8,8,8,8,8,8,24,40]]]);}
  const hN=[7,15,30].includes(+t.hN)?+t.hN:30,cH=t.hCur||'',ini=fzIni(t,t.dia,cH);
  const HI=gTodos('fezes').filter(x=>x.dia>=ini&&x.dia<=t.dia&&(cH?nAt(x.curral)===cH:doLocal(t.loc,nAt(x.curral)))).map(x=>({d:x.dia,c:x.curral,k:fzCalc(x.c),obs:x.obs})).filter(o=>o.k.tot).sort((a,b)=>a.d.localeCompare(b.d)||alfa(a.c,b.c));
  gExcel(`Escore de fezes historico ${hN} leituras ${(cH||'todos').replace(/[\\/:*?"<>|]/g,'-')} ${dB(t.dia).replace(/\//g,'-')}`,[['Histórico',['Dia','Curral','Total','% 1','% 2','% 3','% 4','% 5','Média','Situação','Observação'],
    HI.map(o=>[xc(o.d,'dia'),xc(o.c),xc(o.k.tot,'int')].concat(o.k.pct.map(p=>xc(p/100,'pct')),[xc(o.k.media,'dec'),xc(fzStatus(o.k).txt),xc(o.obs||'')])),[11,16,8,8,8,8,8,8,8,24,40]]]);}
$('gBox').addEventListener('click',e=>{const b=e.target.closest('[data-g^="fz"]');if(!b||GT.t!=='fezes')return;const a=b.dataset.g;
  if(a==='fzSalvar'){if(typeof bloqueado==='function'&&bloqueado())return;return fzSalvar();}
  if(a==='fzCancelar'){const o=$('fzObs');if(o&&GT.fzR)GT.fzR.obs=o.value;const mud=GT.fzR&&JSON.stringify([GT.fzR.c,GT.fzR.obs])!==GT.fzR.orig;
    (mud&&window.perg?perg('Cancelar esta avaliação?','O que você marcou neste curral não vai ser salvo.','Sim, cancelar','Não, continuar',false):Promise.resolve(!mud||confirm('Cancelar esta avaliação?'))).then(v=>{if(!v)return;GT.cur=null;GT.fzR=null;gRender();window.scrollTo({top:0,behavior:'smooth'});});return;}
  if(a==='fzCur'){if(GT.cur&&GT.fzR&&b.dataset.c!==GT.cur)return;GT.fzR=null;GT.cur=GT.cur===b.dataset.c&&b.tagName==='BUTTON'?null:b.dataset.c;gRender();if(GT.cur)setTimeout(()=>{const f=document.querySelector('.fzFicha');if(f)f.scrollIntoView({behavior:'smooth',block:'start'});},50);return;}
  if(a==='fzLoc'){GT.loc=b.dataset.l;GT.cur=null;return gRender();}
  if(a==='fzLocP'){if(GT.fzR&&!confirm('Tem uma avaliação sem salvar. Descartar?'))return;const L=['T','C','P'];let i=Math.max(0,L.indexOf(GT.loc||'T'));GT.loc=L[Math.max(0,Math.min(2,i+(+b.dataset.n)))];GT.cur=null;GT.fzR=null;return gRender();}
  if(a==='fzPdf')return fzRelPdf();if(a==='fzImgG')return fzRelImg();
  if(a==='fzImg')return fzImg();if(a==='fzXls')return fzXls(false);if(a==='fzXlsHist')return fzXls(true);
  if(a==='fzHN'){GT.hN=+b.dataset.n;const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='fzHPdf'||a==='fzHImg')return fzHistExport(a==='fzHPdf');
  if(a==='fzFotoVer')return fzFotoVer(+b.dataset.n);   /* ver a foto grande: liberado também no modo visualização */
  if(typeof bloqueado==='function'&&bloqueado())return;
  if(a==='fzMais'||a==='fzMenos')return fzMudar(+b.dataset.i,a==='fzMais'?1:-1);
  if(a==='fzFotoAdd'){const f=document.getElementById('fzFotoIn');if(f)f.click();return;}
  if(a==='fzPendRm')return fzPendRm(b.dataset.k);
  if(a==='fzFotoRm')return fzFotoRm(+b.dataset.n);
  if(a==='fzApagar'){if(!confirm(`Apagar a avaliação de fezes do ${GT.cur} em ${dB(GT.dia)}?`))return;const x=fzItem(GT.dia,GT.cur);if(x)gDel(x.uid);GT.cur=null;GT.fzR=null;return gRender();}});
$('gBox').addEventListener('change',e=>{if(GT.t!=='fezes')return;
  if(e.target.id==='fzDia'){GT.dia=e.target.value||hojeKey();GT.cur=null;GT.fzR=null;return gRender();}
  if(e.target.matches&&e.target.matches('select[data-fzlsel]')){GT.loc=e.target.value;GT.cur=null;GT.fzR=null;return gRender();}
  if(e.target.id==='fzHCur'){GT.hCur=e.target.value;return gRender();}
  if(e.target.id==='fzFotoIn'){const fs=[...(e.target.files||[])];e.target.value='';return fzFotosAnexar(fs);}
  if(e.target.id==='fzObs'){if(GT.fzR)GT.fzR.obs=e.target.value;}});

/* ---------- Escore de fezes: fotos (até 4 por curral/dia), guardadas no Google Drive pela planilha ---------- */
const FZ_MAXF=6,FZ_FOTO={},FZ_ENV={};   // FZ_FOTO: cache id → dataURL; FZ_ENV: fotos subindo (por curral)
function fzFotosHTML(x){const fo=(x&&x.fotos)||[],pd=fzPendDe(GT.dia,GT.cur),env=pd.length,livre=FZ_MAXF-fo.length-env;
  const th=fo.map((f,n)=>{const src=FZ_FOTO[f.idMini];if(!src)fzFotoCarregar(f.idMini);
    return `<div class="fzFoto"><button class="fzFotoImg" data-g="fzFotoVer" data-n="${n}" aria-label="Ver foto ${n+1}">${src?`<img src="${src}" alt="">`:'<span>⏳</span>'}</button>${typeof modoVer!=='undefined'&&modoVer?'':`<button class="fzFotoX" data-g="fzFotoRm" data-n="${n}" aria-label="Apagar foto ${n+1}">✕</button>`}</div>`;}).join('')
    +pd.map(q=>`<div class="fzFoto"><img src="${q.mini}" alt="" style="width:100%;height:100%;object-fit:cover;opacity:.55"><span class="fzFotoUp" style="position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.6);color:#fff;font-size:.7rem;text-align:center;padding:2px">${navigator.onLine&&FZ_PEND_ENV?'⬆ enviando…':'⏳ aguardando sinal'}</span>${typeof modoVer!=='undefined'&&modoVer?'':`<button class="fzFotoX" data-g="fzPendRm" data-k="${q.k}" aria-label="Apagar foto">✕</button>`}</div>`).join('');
  return `<div class="fzFotos"><div class="fzFotosTopo"><span>📷 Fotos <small>(${fo.length+env} de ${FZ_MAXF})</small>${env?` <small>· ${env} no aparelho, sobe quando tiver internet</small>`:''}</span>
    ${livre>0&&!(typeof modoVer!=='undefined'&&modoVer)?`<button class="mini" data-g="fzFotoAdd">📎 Anexar imagens</button>`:''}</div>
    ${th?`<div class="fzFotoGrade">${th}</div>`:''}<input type="file" id="fzFotoIn" accept="image/*" multiple hidden></div>`;}
function fzRedim(file,max,q){return new Promise((ok_,erro)=>{const u=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);
    cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);URL.revokeObjectURL(u);ok_(cv.toDataURL('image/jpeg',q));};
  im.onerror=()=>{URL.revokeObjectURL(u);erro(new Error('imagem inválida'));};im.src=u;});}
async function fzFotosAnexar(files){if(typeof bloqueado==='function'&&bloqueado())return;const t=GT,c=t.cur,dia=t.dia;if(!c||!files.length)return;
  const ja=((fzItem(dia,c)||{}).fotos||[]).length,livre=FZ_MAXF-ja-fzPendDe(dia,c).length;
  if(livre<=0)return toast(`Máximo de ${FZ_MAXF} fotos por curral`);
  if(files.length>livre)toast(`Só cabem mais ${livre} foto(s): as outras ficaram de fora`);
  files=files.slice(0,livre);let okN=0;
  /* sem internet ou com: a foto é compactada e guardada no aparelho primeiro; depois sobe para o Drive (agora ou quando o sinal voltar) */
  for(const f of files){try{const big=await fzRedim(f,1024,.6),mini=await fzRedim(f,300,.6);  // compactadas: ~100 KB a grande, ~15 KB a miniatura
      const q={k:'fp-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),dia,c,big,mini,ts:Date.now()};
      await fzPendGrava(q);FZ_PEND.push(q);okN++;}
    catch(e){toast('Não consegui ler a foto: '+(e.message||e));}}
  if(GT.t==='fezes'){const y=window.scrollY;gRender();window.scrollTo({top:y});}
  if(okN)toast(navigator.onLine?`${okN} foto(s) anexada(s) · enviando…`:`${okN} foto(s) guardada(s) no aparelho · sobem sozinhas quando tiver internet`);
  fzPendEnviar();}
/* ---------- fotos guardadas no aparelho esperando internet (IndexedDB: não somem se fechar o app) ---------- */
let FZ_PEND=[],FZ_PEND_ENV=false;
const fzPendDe=(dia,c)=>FZ_PEND.filter(q=>q.dia===dia&&q.c===c);
function fzPendDb(){return new Promise((ok_,erro)=>{const r=indexedDB.open('fjk-fotos-pend',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('p'))r.result.createObjectStore('p',{keyPath:'k'});};r.onsuccess=()=>ok_(r.result);r.onerror=()=>erro(r.error);});}
async function fzPendOp(modo,fn){const db=await fzPendDb();return new Promise((ok_,erro)=>{const tx=db.transaction('p',modo),st=tx.objectStore('p'),rq=fn(st);tx.oncomplete=()=>{db.close();ok_(rq&&rq.result);};tx.onerror=()=>{db.close();erro(tx.error);};});}
const fzPendGrava=q=>fzPendOp('readwrite',st=>st.put(q));
const fzPendTira=k=>fzPendOp('readwrite',st=>st.delete(k));
async function fzPendCarrega(){try{FZ_PEND=(await fzPendOp('readonly',st=>st.getAll()))||[];FZ_PEND.sort((a,b)=>a.ts-b.ts);}catch(e){FZ_PEND=[];}
  if(FZ_PEND.length&&GT&&GT.t==='fezes'){const y=window.scrollY;gRender();window.scrollTo({top:y});}fzPendEnviar();}
async function fzPendEnviar(){if(FZ_PEND_ENV||!FZ_PEND.length||!navigator.onLine||(typeof modoVer!=='undefined'&&modoVer))return;FZ_PEND_ENV=true;let okN=0;
  const pinta=()=>{if(GT&&GT.t==='fezes'){const y=window.scrollY;gRender();window.scrollTo({top:y});}};pinta();
  try{for(const q of FZ_PEND.slice()){
      let r;try{r=await postApi({acao:'fotoSalvar',img:q.big.split(',')[1],mini:q.mini.split(',')[1],nome:`${dB(q.dia).replace(/\//g,'-')} ${q.c} ${q.ts}`});}catch(e){break;}   // caiu o sinal: tenta de novo depois
      if(!r||!r.id)break;
      FZ_FOTO[r.idMini||r.id]=q.mini;
      const x=fzItem(q.dia,q.c)||{uid:fzId(q.dia,q.c),tipo:'fezes',dia:q.dia,curral:q.c,c:[0,0,0,0,0],obs:''},n=JSON.parse(JSON.stringify(x));
      n.fotos=(n.fotos||[]).concat([{id:r.id,idMini:r.idMini||r.id}]).slice(0,FZ_MAXF);const o=$('fzObs');if(o&&GT.cur===q.c&&GT.dia===q.dia)n.obs=o.value;gPut(n);
      try{await fzPendTira(q.k);}catch(e){}FZ_PEND=FZ_PEND.filter(z=>z.k!==q.k);okN++;pinta();}}
  finally{FZ_PEND_ENV=false;pinta();}
  if(okN)toast(`📷 ${okN} foto(s) do escore de fezes enviada(s)`);}
async function fzPendRm(k){if(typeof bloqueado==='function'&&bloqueado())return;if(!confirm('Apagar esta foto (ainda não foi enviada)?'))return;
  try{await fzPendTira(k);}catch(e){}FZ_PEND=FZ_PEND.filter(z=>z.k!==k);const y=window.scrollY;gRender();window.scrollTo({top:y});}
window.addEventListener('online',()=>setTimeout(fzPendEnviar,1500));setInterval(fzPendEnviar,30000);setTimeout(fzPendCarrega,1500);
const FZ_CARR={};
function fzFotoCarregar(id){if(!id||FZ_FOTO[id])return Promise.resolve();if(FZ_CARR[id])return FZ_CARR[id];
  FZ_CARR[id]=(async()=>{
  try{const u=apiUrl()+(apiUrl().includes('?')?'&':'?')+'acao=fotoVer&id='+encodeURIComponent(id);const j=await (await fetch(u)).json();
    if(j&&j.ok&&j.imagem){FZ_FOTO[id]='data:'+(j.tipo||'image/jpeg')+';base64,'+j.imagem;if(GT.t==='fezes'){const y=window.scrollY;gRender();window.scrollTo({top:y});}}}
  catch(e){}finally{delete FZ_CARR[id];}})();return FZ_CARR[id];}
async function fzFotoVer(n){const f=((fzItem(GT.dia,GT.cur)||{}).fotos||[])[n];if(!f)return;
  const w=document.createElement('div');w.className='fzFotoTela';w.innerHTML=`<img src="${FZ_FOTO[f.id]||FZ_FOTO[f.idMini]||''}" alt=""><span class="fzFotoCarr">${FZ_FOTO[f.id]?'':'carregando…'}</span><button aria-label="Fechar">✕</button>`;
  w.onclick=()=>w.remove();document.body.appendChild(w);
  if(!FZ_FOTO[f.id]){await fzFotoCarregar(f.id);const im=w.querySelector('img'),s_=w.querySelector('.fzFotoCarr');if(FZ_FOTO[f.id]){im.src=FZ_FOTO[f.id];s_.textContent='';}else s_.textContent='não consegui abrir a foto (sem internet?)';}}
async function fzFotoRm(n){if(typeof bloqueado==='function'&&bloqueado())return;const x=fzItem(GT.dia,GT.cur);const f=x&&(x.fotos||[])[n];if(!f)return;
  if(!confirm('Deseja excluir esta foto?'))return;const nx=JSON.parse(JSON.stringify(x));nx.fotos.splice(n,1);gPut(nx);const y=window.scrollY;gRender();window.scrollTo({top:y});
  try{await postApi({acao:'fotoApagar',ids:[f.id,f.idMini].filter((v,i,a)=>v&&a.indexOf(v)===i)});}catch(e){}}
window.fzFotoCarregar=fzFotoCarregar;window.FZ_FOTO=FZ_FOTO;

function diaCampoSync(){document.querySelectorAll('.gDiaCampo').forEach(b=>{const i=b.querySelector('input'),s=b.querySelector('span');if(!i||!s)return;const t=i.value?dB(i.value):'Escolher';if(s.textContent!==t){s.textContent=t;s.classList.toggle('vazio',!i.value);}});}
['input','change'].forEach(ev=>document.addEventListener(ev,e=>{if(e.target&&e.target.closest&&e.target.closest('.gDiaCampo'))diaCampoSync();},true));setInterval(diaCampoSync,800);
/* ---------- Medicamentos (Tratos): data, brinco, sintomas, ação realizada · filtro por data e pesquisa ---------- */
const medNz=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
/* sintomas e ações cadastrados (Medicamentos › Cadastrar) para marcar na hora de lançar */
const medOpc=k=>{const v=gCfg()[k];return Array.isArray(v)?v.filter(Boolean):[];};
const medSintTodos=()=>{const m=new Map();medOpc('medSint').forEach(x=>m.set(medNz(x),x));gTodos('med').forEach(x=>(x.sintL||[]).forEach(y=>{if(!m.has(medNz(y)))m.set(medNz(y),y);}));return [...m.values()].sort(alfa);};
function medEscolha(k,tit,ops,selL,outro,ph,rows){const S=new Set((selL||[]).map(medNz)),extra=(selL||[]).filter(y=>!ops.some(o=>medNz(o)===medNz(y))),todas=ops.concat(extra),temO=!!(outro&&outro.trim());
  return `<div class="gCampo gMedEsc"><label>${tit}</label>${todas.length?`<div class="gMedChips">${todas.map(o=>`<label class="gMedChip"><input type="checkbox" data-m${k.toLowerCase()}="1" value="${esc(o)}"${S.has(medNz(o))?' checked':''}><span>${esc(o)}</span></label>`).join('')}<label class="gMedChip gMedOutro"><input type="checkbox" data-moutro="${k}"${temO||!todas.length?' checked':''}><span>✏ Outro</span></label></div>`:''}
    <textarea id="gf_md${k}" rows="${rows}" placeholder="${todas.length?'Escreva o outro aqui':ph}" style="width:100%;box-sizing:border-box;resize:vertical;font:inherit;min-height:0;height:auto${todas.length&&!temO?';display:none':''}">${esc(outro||'')}</textarea></div>`;}
const medJunta=(L,o)=>L.concat(o?[o]:[]).join(', ');
function medLista(t){const q=medNz(t.q).trim(),de=t.de||'',ate=t.ate||'',sf=medNz(t.sf||'');
  return gTodos('med').filter(x=>(!de||x.dia>=de)&&(!ate||x.dia<=ate)&&(!q||medNz([x.brinco,x.sint,x.acao].join(' ')).includes(q))&&(!sf||(x.sintL||[]).some(y=>medNz(y)===sf)||medNz(x.sint).includes(sf)))
    .sort((a,b)=>a.dia!==b.dia?(a.dia<b.dia?1:-1):(+b.ts||0)-(+a.ts||0));}
function medItensHTML(t){const L=medLista(t),vis=typeof modoVer!=='undefined'&&modoVer;
  if(!L.length)return `<p class="note">${gTodos('med').length?'Nada encontrado com esse filtro.':'Nenhum registro ainda. Toque em + Novo registro.'}</p>`;
  return `<p class="note">${L.length} registro(s)</p>`+L.map(x=>`<div class="gItem" style="cursor:default;margin-bottom:8px;border-radius:12px">
    <div class="gItemTopo"><b>🏷 ${esc(x.brinco||'—')}</b><span class="pill">${dB(x.dia)}</span></div>
    ${x.sint?`<div style="margin-top:6px"><small style="color:var(--muted);font-weight:700">SINTOMAS</small><div style="white-space:pre-line">${esc(x.sint)}</div></div>`:''}
    ${x.acao?`<div style="margin-top:6px"><small style="color:var(--muted);font-weight:700">AÇÃO REALIZADA</small><div style="white-space:pre-line">${esc(x.acao)}</div></div>`:''}
    ${vis?'':`<div class="row" style="margin-top:8px"><button class="mini" data-g="medEd" data-id="${x.uid}">✏ Editar</button><button class="mini danger" data-g="medRm" data-id="${x.uid}">🗑 Excluir</button></div>`}</div>`).join('');}
function tMed(t){const vis=typeof modoVer!=='undefined'&&modoVer;
  if(t.de===undefined&&t.ate===undefined){t.ate=hojeKey();t.de=somaDias(t.ate,-89);}   // abre sempre nos últimos 90 dias
  if(t.cad){const k=t.cad==='medAcao'?'medAcao':'medSint',L=medOpc(k),tit=k==='medSint'?'Sintomas':'Ações realizadas',ed=t.cadEd;
    return `<section class="panel"><h2>⚙ ${tit}</h2><p class="note">Aparecem para marcar na hora de lançar (pode marcar mais de um, e ainda tem o “Outro” para escrever).</p>
      <div class="gMedCadAdd"><input type="text" id="gf_medCadNovo" placeholder="${k==='medSint'?'Novo sintoma (ex.: tosse)':'Nova ação (ex.: aplicado antibiótico)'}" autocomplete="off"><button class="primary" data-g="medCadAdd" data-k="${k}">+ Cadastrar</button></div>
      <div class="gMedCadLista">${L.length?L.map((x,i)=>ed===i?`<div class="gMedCadIt"><input type="text" id="gf_medCadEd" value="${esc(x)}" autocomplete="off"><button class="mini lima" data-g="medCadOk" data-k="${k}" data-i="${i}">💾 Salvar</button><button class="mini" data-g="medCadEdX" data-k="${k}">Cancelar</button></div>`
        :`<div class="gMedCadIt"><span>${esc(x)}</span><button class="mini" data-g="medCadEd" data-k="${k}" data-i="${i}">✎ Editar</button><button class="mini danger" data-g="medCadRm" data-k="${k}" data-i="${i}">✕</button></div>`).join(''):'<p class="note">Nada cadastrado ainda.</p>'}</div>
</section>`;}
  if(t.form){const x=t.id?G.it[t.id]:null;
    return `<section class="panel"><h2>💉 ${x?'Editar registro':'Novo registro'}</h2><div class="gForm">${[{k:'mdDia',l:'Data',t:'dia',v:x?x.dia:hojeKey()}].map(campo).join('')}
      <div class="gCampo"><label for="gf_mdBrinco">Brinco do animal</label><input type="text" id="gf_mdBrinco" data-tecg="brinco" data-kg="brinco" inputmode="none" autocomplete="off" value="${esc(x?x.brinco||'':'')}" placeholder="Toque para digitar"></div>
      ${medEscolha('Sint','Sintomas',medOpc('medSint'),x?x.sintL:null,x?(x.sintL?x.sintO||'':x.sint||''):'','Ex.: tosse, febre, mancando',2)}
      ${medEscolha('Acao','Ação realizada',medOpc('medAcao'),x?x.acaoL:null,x?(x.acaoL?x.acaoO||'':x.acao||''):'','Ex.: aplicado 10 ml de …',3)}</div>
      <button class="primary" data-g="medSalva" data-id="${x?x.uid:''}">💾 Salvar</button><button data-g="medVolta">Cancelar</button></section>`;}
  return `<section class="panel"><h2>💉 Medicamentos</h2>
    ${vis?'':'<div class="gMedTopo"><button class="primary" data-g="medNovo">+ Novo registro</button><button data-g="medCad" data-k="medSint">⚙ Sintomas</button><button data-g="medCad" data-k="medAcao">⚙ Ações</button></div>'}
    <style>#gBox .mdDatas .gCampo,#gBox .mdDatas .gDataBox,#gBox .mdDatas input{width:100%!important;min-width:0!important;max-width:none!important;flex:1 1 auto!important}</style><div class="gForm" style="margin-top:10px"><div class="mdDatas" style="display:flex;gap:10px;width:100%;grid-column:1/-1"><div style="flex:1 1 0;min-width:0">${campo({k:'mdDe',l:'Data de',t:'dia',v:t.de||''})}</div><div style="flex:1 1 0;min-width:0">${campo({k:'mdAte',l:'Até',t:'dia',v:t.ate||''})}</div></div>
      ${campo({k:'mdQ',l:'🔍 Pesquisar',v:t.q||'',ph:'Brinco, sintoma ou ação…'})}</div>
    ${(()=>{const O=[['','Todos']].concat(medSintTodos().map(x=>[x,x]));return typeof selSetas==='function'&&O.length>1?`<div class="gCoLocNav">${selSetas('Sintoma',O,Math.max(0,O.findIndex(o=>o[0]===(t.sf||''))),'data-g="medSfP" data-n','data-medsfsel="1"')}</div>`:'';})()}
    ${t.de||t.ate?'<button class="mini" data-g="medLimpa">Ver todas as datas</button>':''}
    <div class="row compart fz3 gHistExp" style="margin-top:10px"><button class="verde" data-g="medExp" data-f="pdf">📄 PDF</button><button class="verde" data-g="medExp" data-f="img">🖼 Foto</button><button class="verde" data-g="medExp" data-f="xls">📊 Excel</button></div>
    <div id="medLista" style="margin-top:10px">${medItensHTML(t)}</div></section>`;}
document.addEventListener('input',e=>{const t=e.target;if(!t||t.id!=='gf_obsF')return;GT.obsE=t.value;GT.pgEP=1;gMinAb.add('estRel');const c=t.selectionStart;gRender();
  const n=$('gf_obsF');if(n){n.focus();try{n.setSelectionRange(c,c);}catch(x){}}});   /* filtro de observação: vai filtrando a cada letra */
document.addEventListener('input',e=>{if(!e.target||GT.t!=='med')return;const id=e.target.id;
  if(id==='gf_mdQ'){GT.q=e.target.value;const w=$('medLista');if(w)w.innerHTML=medItensHTML(GT);}});
document.addEventListener('change',e=>{const o=e.target&&e.target.dataset&&e.target.dataset.moutro;if(!o||GT.t!=='med')return;const ta=$('gf_md'+o);if(ta){ta.style.display=e.target.checked?'':'none';if(e.target.checked)ta.focus();}});
document.addEventListener('change',e=>{if(!e.target||GT.t!=='med'||!e.target.matches||!e.target.matches('select[data-medsfsel]'))return;GT.sf=e.target.value;const y=window.scrollY;gRender();window.scrollTo({top:y});});
document.addEventListener('change',e=>{if(!e.target||GT.t!=='med')return;const id=e.target.id;
  if(id==='gf_mdDe'||id==='gf_mdAte'){GT[id==='gf_mdDe'?'de':'ate']=e.target.value||'';const y=window.scrollY;gRender();window.scrollTo({top:y});}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-g="medNovo"],[data-g="medEd"],[data-g="medRm"],[data-g="medSalva"],[data-g="medVolta"],[data-g="medLimpa"],[data-g="medCad"],[data-g="medCadAdd"],[data-g="medCadOk"],[data-g="medCadRm"],[data-g="medCadEd"],[data-g="medCadEdX"],[data-g="medSfP"]');if(!b)return;
  e.preventDefault();e.stopPropagation();if(typeof bloqueado==='function'&&b.dataset.g!=='medLimpa'&&b.dataset.g!=='medSfP'&&bloqueado())return;const a=b.dataset.g,id=b.dataset.id;
  const filt={de:GT.de||'',ate:GT.ate||'',q:GT.q||'',sf:GT.sf||''};
  if(a==='medSfP'){const O=['',...medSintTodos()],i=Math.max(0,O.indexOf(GT.sf||'')),j=Math.max(0,Math.min(O.length-1,i+(+b.dataset.n)));GT.sf=O[j];const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='medCad'){GT=Object.assign({t:'med',cad:b.dataset.k},filt);gRender();window.scrollTo({top:0});return;}
  if(a==='medCadAdd'||a==='medCadOk'||a==='medCadRm'||a==='medCadEd'||a==='medCadEdX'){const k=b.dataset.k,i=+b.dataset.i,c=JSON.parse(JSON.stringify(gCfg())),L=Array.isArray(c[k])?c[k].slice():[];
    if(a==='medCadEd'){GT.cadEd=i;gRender();const n=$('gf_medCadEd');if(n)n.focus();return;}
    if(a==='medCadEdX'){GT.cadEd=null;return gRender();}
    if(a==='medCadRm'){if(!await confirmaVermelho('Excluir da lista?',L[i]||'','Sim, excluir','Não'))return;L.splice(i,1);}
    else{const v=((a==='medCadAdd'?$('gf_medCadNovo'):$('gf_medCadEd'))||{}).value;const x=(v||'').trim();if(!x)return toast('Escreva o nome');
      if(L.some((y,j)=>medNz(y)===medNz(x)&&!(a==='medCadOk'&&j===i)))return toast('Já está cadastrado');if(a==='medCadAdd')L.push(x);else L[i]=x;}
    c[k]=L;gPut(c);GT.cadEd=null;toast(a==='medCadRm'?'Excluído':a==='medCadAdd'?'Cadastrado':'Alterado');gRender();const n=$('gf_medCadNovo');if(n&&a==='medCadAdd')n.focus();return;}
  if(a==='medNovo'){GT=Object.assign({t:'med',form:1},filt);gRender();window.scrollTo({top:0});return;}
  if(a==='medVolta'){GT=Object.assign({t:'med'},filt);gRender();return;}
  if(a==='medLimpa'){GT=Object.assign({t:'med'},filt,{de:'',ate:''});gRender();return;}
  if(a==='medEd'){if(window.pedirSenhaAcao&&!await pedirSenhaAcao('Senha para editar'))return;GT=Object.assign({t:'med',form:1,id},filt);gRender();window.scrollTo({top:0});return;}
  if(a==='medRm'){const x=G.it[id];if(!x)return;if(window.pedirSenhaAcao&&!await pedirSenhaAcao('Senha para excluir'))return;
    if(!await confirmaVermelho('Excluir este registro?',`Brinco ${x.brinco||'—'} · ${dB(x.dia)}`,'Sim, excluir','Não'))return;gDel(id);toast('Registro excluído');const y=window.scrollY;gRender();window.scrollTo({top:y});return;}
  if(a==='medSalva'){const marc=k=>[...document.querySelectorAll(`#gBox input[data-m${k}]:checked`)].map(i=>i.value),txt=k=>{const ta=$('gf_md'+k);if(!ta)return '';const o=document.querySelector(`#gBox input[data-moutro="${k}"]`);return o&&!o.checked?'':(ta.value||'').trim();};
    const sintL=marc('sint'),sintO=txt('Sint'),acaoL=marc('acao'),acaoO=txt('Acao'),sint=medJunta(sintL,sintO),acao=medJunta(acaoL,acaoO);
    const dia=fv('mdDia'),brinco=(fv('mdBrinco')||'').trim();
    if(!dia)return toast('Coloque a data');if(!brinco)return toast('Coloque o brinco do animal');if(!sint&&!acao)return toast('Coloque os sintomas ou a ação realizada');
    const x0=id&&G.it[id];gPut(Object.assign({},x0||{},{uid:x0?x0.uid:novoId('med'),tipo:'med',dia,brinco,sint,acao,sintL,sintO,acaoL,acaoO}));
    toast(x0?'Registro alterado':'Registro salvo');GT={t:'med',de:GT.de||'',ate:GT.ate||'',q:''};gRender();window.scrollTo({top:0});}},true);
/* ---------- Escore de fezes: relatório com gráfico de cada curral (PDF e imagem) ---------- */
const FZ_COR=['#c62828','#f2b705','#2e7d32','#8d6e63','#4e342e'];
function fzDadosDia(){const t=GT;return gTodos('fezes').filter(x=>x.dia===t.dia&&doLocal(t.loc,x.curral)).map(x=>({c:x.curral,k:fzCalc(x.c),obs:x.obs||'',fotos:x.fotos||[]})).filter(o=>o.k.tot)
  .sort((a,b)=>alfa(a.c,b.c));}
/* um quadro com o gráfico de barras do curral */
function fzQuadro(x,X,Y,W,H,o,dia,semObs){const k=o.k,st=fzStatus(k),L=gTodos('lote').filter(l=>nAt(curralEm(l,dia))===nAt(o.c)&&cabPres(l,dia)>0);
  x.fillStyle='#fff';x.strokeStyle='#d5dde5';x.lineWidth=2;x.beginPath();x.roundRect?x.roundRect(X,Y,W,H,16):x.rect(X,Y,W,H);x.fill();x.stroke();
  x.textAlign='left';x.fillStyle='#13243d';x.font='bold 34px Arial';x.fillText(o.c,X+24,Y+48);
  x.font='20px Arial';x.fillStyle='#5d6b7a';x.fillText(L.map(l=>[[catNorm(l.cat)||l.nome,l.raca||''].filter(Boolean).join(' '),nf(cabPres(l,dia))+' cab',nf(pesoEm(l,dia))+' kg proj.'].join(' – ')).join('  |  ')+(ok(o.pv1)?` – % IMS PV D-1: ${nf(o.pv1,2)}%`:''),X+24,Y+78);
  x.textAlign='right';x.fillStyle='#13243d';x.font='bold 22px Arial';x.fillText(`${k.tot} fezes avaliadas`,X+W-24,Y+44);
  x.fillStyle=st.cl==='bad'?'#b3261e':st.cl==='warn'?'#a86b00':'#2e7d32';x.font='bold 22px Arial';x.fillText(`Média ${fz1(k.media)} · ${st.txt}`,X+W-24,Y+74);
  /* barras */
  const top=Y+110,base=Y+H-(o.obs&&!semObs?96:70),ch=base-top-40,bw=(W-48)/5,mx=Math.max(1,...k.pct);
  x.strokeStyle='#e3e8ee';x.lineWidth=1;for(let g=0;g<=4;g++){const yy=base-ch*g/4;x.beginPath();x.moveTo(X+24,yy);x.lineTo(X+W-24,yy);x.stroke();}
  k.pct.forEach((p,i)=>{const bx=X+24+i*bw+bw*0.18,w=bw*0.64,h=ch*p/mx,by=base-h;
    x.fillStyle=FZ_COR[i];x.fillRect(bx,by,w,Math.max(h,p?2:0));
    x.textAlign='center';x.fillStyle='#13243d';x.font='bold 24px Arial';x.fillText(fzPc(p),bx+w/2,by-30);
    x.font='19px Arial';x.fillStyle='#5d6b7a';x.fillText(`${k.cs[i]} de ${k.tot}`,bx+w/2,by-8);
    x.fillStyle='#13243d';x.font='bold 22px Arial';x.fillText('Escore '+(i+1),bx+w/2,base+28);
    x.fillStyle='#5d6b7a';x.font='18px Arial';x.fillText(FZ_DESC[i+1],bx+w/2,base+52);});
  x.strokeStyle='#9aa7b4';x.lineWidth=2;x.beginPath();x.moveTo(X+24,base);x.lineTo(X+W-24,base);x.stroke();
  if(o.obs&&!semObs){x.fillStyle='#fdecea';x.strokeStyle='#ef9a9a';x.lineWidth=2;x.beginPath();x.roundRect?x.roundRect(X+16,Y+H-40,W-32,32,8):x.rect(X+16,Y+H-40,W-32,32);x.fill();x.stroke();
    x.textAlign='left';x.fillStyle='#8e1b1b';x.font='bold 19px Arial';let ot='📝 Obs.: '+o.obs;if(x.measureText(ot).width>W-64){while(ot.length>10&&x.measureText(ot+'…').width>W-64)ot=ot.slice(0,-1);ot=ot.trim()+'…';}x.fillText(ot,X+28,Y+H-17);}}
/* quadro separado (vermelho claro) com as observações do curral; quebra o texto em linhas. Devolve a altura usada */
function fzObsBox(x,X,Y,W,txt,maxL){maxL=maxL||4;const LB='📝 Observações: ';x.font='bold 22px Arial';const lw=x.measureText(LB).width;x.font='21px Arial';
  const ws=String(txt).split(/\s+/),L=[];let ln='';ws.forEach(w=>{const tt=ln?ln+' '+w:w,lim=W-48-(L.length?0:lw);if(x.measureText(tt).width>lim&&ln){L.push(ln);ln=w;}else ln=tt;});if(ln)L.push(ln);
  const ls=L.slice(0,maxL);if(L.length>maxL){let u=ls[maxL-1];while(u.length>3&&x.measureText(u+'…').width>W-48-(maxL===1?lw:0))u=u.slice(0,-1);ls[maxL-1]=u.trim()+'…';}
  const h=24+ls.length*30;x.fillStyle='#fdecea';x.strokeStyle='#e57373';x.lineWidth=2;x.beginPath();x.roundRect?x.roundRect(X,Y,W,h,14):x.rect(X,Y,W,h);x.fill();x.stroke();
  x.textAlign='left';x.fillStyle='#b3261e';x.font='bold 22px Arial';x.fillText(LB,X+24,Y+34);
  x.fillStyle='#5a1414';x.font='21px Arial';ls.forEach((t,k)=>x.fillText(t,X+24+(k?0:lw),Y+34+k*30));return h;}
/* monta as páginas (A4 em pé, 3 currais por página) */
/* páginas do PDF: curral COM fotos vai sozinho numa página, com as fotos embaixo do gráfico; os SEM fotos vão 3 por página */
function fzPaginas(imgs){const D=fzDadosDia(),dia=GT.dia,W=1240,H=1754,pags=[];if(!D.length)return pags;imgs=imgs||{};
  const G5=[0,0,0,0,0];D.forEach(o=>o.k.cs.forEach((n,i)=>G5[i]+=n));const KG=fzCalc(G5);
  const comF=o=>o.fotos.some(f=>imgs[f.id]||imgs[f.idMini]);
  /* ordem alfabética sempre: curral com fotos ocupa a página inteira no lugar dele; os sem fotos vão juntos, até 3 por página */
  const grupos=[];let buf=[];D.forEach(o=>{if(comF(o)){if(buf.length){grupos.push(buf);buf=[];}grupos.push([o]);}else{buf.push(o);if(buf.length===3){grupos.push(buf);buf=[];}}});if(buf.length)grupos.push(buf);
  /* % IMS do PV do dia anterior (D-1) de cada curral (mesmo cálculo do relatório de índices) */
  try{const X=gCtx(),d1=somaDias(dia,-1);D.forEach(o=>{let s=0,w=0;gTodos('lote').forEach(l=>{if(!l.ent)return;const y=diaLote(l,d1,X);if(!y||nAt(y.c)!==nAt(o.c)||!(y.mn>0)||!ok(y.pv))return;s+=y.pv*y.cab;w+=y.cab;});o.pv1=w?s/w:NaN;});}catch(e){}
  const total=grupos.length;
  grupos.forEach((g,p)=>{const cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
    x.fillStyle='#f4f6f2';x.fillRect(0,0,W,H);x.fillStyle='#24502a';x.fillRect(0,0,W,130);
    x.fillStyle='#fff';x.textAlign='left';x.font='bold 40px Arial';x.fillText('Escore de fezes',40,62);
    x.font='24px Arial';x.fillStyle='#d8f06a';x.fillText(`${dB(dia)}${GT.loc==='C'?' · Confinamento':GT.loc==='P'?' · Pasto':''} · FJK Agropecuária`,40,102);
    x.textAlign='right';x.fillStyle='#fff';x.font='bold 24px Arial';x.fillText(`Geral: ${KG.tot} fezes · média ${fz1(KG.media)}`,W-40,62);
    x.font='20px Arial';x.fillText(`${D.length} curral(is) · página ${p+1} de ${total}`,W-40,100);
    const bh=(H-130-90-3*24)/3;
    if(g.length===1&&comF(g[0])){const o=g[0];fzQuadro(x,40,154,W-80,bh,o,dia,true);
      const oh=o.obs?fzObsBox(x,40,154+bh+28,W-80,o.obs)+62:0;
      /* fotos: até 6, 3 por fileira abaixo do gráfico */
      const fs=o.fotos.map(f=>imgs[f.id]||imgs[f.idMini]).filter(Boolean).slice(0,FZ_MAXF),y0=154+bh+30+oh,areaH=H-y0-100,cols=fs.length<=2?Math.max(1,fs.length):3,rows=Math.ceil(fs.length/cols),gap=20;
      const cw=(W-80-(cols-1)*gap)/cols,ch=(areaH-(rows-1)*gap)/rows;
      x.fillStyle='#24502a';x.textAlign='left';x.font='bold 24px Arial';x.fillText(`📷 Fotos · ${o.c}`,40,y0-6);
      fs.forEach((im,i)=>{const cx=40+(i%cols)*(cw+gap),cy=y0+14+Math.floor(i/cols)*(ch+gap),bw=cw,bh2=ch-14;
        /* sempre em pé e do mesmo tamanho: foto deitada gira 90°; preenche o quadro inteiro (corta só a sobra das bordas) */
        const deit=im.width>im.height,iw=deit?im.height:im.width,ih=deit?im.width:im.height,k=Math.max(bw/iw,bh2/ih);
        x.save();x.beginPath();x.rect(cx,cy,bw,bh2);x.clip();x.translate(cx+bw/2,cy+bh2/2);if(deit)x.rotate(Math.PI/2);
        x.drawImage(im,-im.width*k/2,-im.height*k/2,im.width*k,im.height*k);x.restore();x.strokeStyle='#d5dccd';x.lineWidth=2;x.strokeRect(cx,cy,bw,bh2);});}
    else g.forEach((o,j)=>{const y=154+j*(bh+24);if(!o.obs)return fzQuadro(x,40,y,W-80,bh,o,dia);
      /* com observação: gráfico um pouco menor e a observação num quadro separado logo abaixo */
      const oh=84,qh=bh-oh-18;fzQuadro(x,40,y,W-80,qh,o,dia,true);fzObsBox(x,40,y+qh+18,W-80,o.obs,2);});
    x.textAlign='left';x.fillStyle='#5d6b7a';x.font='18px Arial';
    x.fillText('Escala: 1 líquida · 2 mole · 3 ideal (pastosa) · 4 firme · 5 seca. Ideal: maioria no escore 3, média entre 2,5 e 3,5.',40,H-48);
    x.fillText('Mais de 20% em 1+2 = fezes moles (risco de acidose) · mais de 20% em 4+5 = fezes firmes.',40,H-22);
    pags.push(cv);});
  return pags;}
/* busca as fotos (tamanho grande) dos currais do dia para o PDF */
async function fzFotosParaPdf(){const D=fzDadosDia(),imgs={},ids=[];D.forEach(o=>o.fotos.forEach(f=>ids.push(f)));if(!ids.length)return imgs;
  if(ids.some(f=>!FZ_FOTO[f.id])&&!navigator.onLine)toast('Sem internet: o PDF vai sem as fotos que não estão no aparelho');
  else if(ids.some(f=>!FZ_FOTO[f.id]))toast('Buscando as fotos…');
  await Promise.all(ids.map(async f=>{try{if(!FZ_FOTO[f.id])await fzFotoCarregar(f.id);const src=FZ_FOTO[f.id]||FZ_FOTO[f.idMini];if(!src)return;
    imgs[f.id]=await new Promise((ok_,er)=>{const im=new Image();im.onload=()=>ok_(im);im.onerror=er;im.src=src;});}catch(e){}}));
  return imgs;}
/* histórico do escore (7/15/30 dias, um curral ou todos): gráfico + tabela, em PDF ou imagem */
function fzHistCanvas(){const t=GT,dia=t.dia,hN=[7,15,30].includes(+t.hN)?+t.hN:30,cH=t.hCur||'',ini=fzIni(t,dia,cH);
  const porDia={};gTodos('fezes').filter(x=>x.dia>=ini&&x.dia<=dia&&(cH?nAt(x.curral)===cH:doLocal(t.loc,nAt(x.curral)))).forEach(x=>{const k=fzCalc(x.c);if(!k.tot)return;const d=porDia[x.dia]||(porDia[x.dia]=[0,0,0,0,0]);k.cs.forEach((n,i)=>d[i]+=n);});
  const dias=Object.keys(porDia).sort();if(!dias.length)return null;
  const W=1240,top=130,gH=460,rowH=44,H=top+40+gH+70+60+(dias.length+1)*rowH+90,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
  const quem=cH||(t.loc==='C'?'Todo o confinamento':t.loc==='P'?'Todo o pasto':'Todos os currais');
  x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#24502a';x.fillRect(0,0,W,top);
  x.fillStyle='#fff';x.textAlign='left';x.font='bold 40px Arial';x.fillText('Escore de fezes · Histórico',40,62);
  x.font='24px Arial';x.fillStyle='#d8f06a';x.fillText(`${quem} · últimas ${hN} leituras (${dB(ini).slice(0,5)} a ${dB(dia).slice(0,5)}) · FJK Agropecuária`,40,102);
  const T5=[0,0,0,0,0];dias.forEach(d=>porDia[d].forEach((n,i)=>T5[i]+=n));const KT=fzCalc(T5);
  x.textAlign='right';x.fillStyle='#fff';x.font='bold 24px Arial';x.fillText(`${KT.tot} fezes · média ${fz1(KT.media)}`,W-40,62);
  /* gráfico: uma coluna por dia avaliado, empilhada 1→5 em % */
  const gx=90,gy=top+40,gw=W-130,n=dias.length,slot=gw/n,bw=Math.min(70,slot*.7);
  x.strokeStyle='#d5dccd';x.lineWidth=1;x.fillStyle='#5d6b7a';x.font='18px Arial';x.textAlign='right';
  [0,25,50,75,100].forEach(v=>{const yy=gy+gH-gH*v/100;x.beginPath();x.moveTo(gx,yy);x.lineTo(gx+gw,yy);x.stroke();x.fillText(v+'%',gx-10,yy+6);});
  dias.forEach((d,j)=>{const k=fzCalc(porDia[d]),bx=gx+slot*j+(slot-bw)/2;let yy=gy+gH;
    k.pct.forEach((p,i)=>{const h=gH*p/100;x.fillStyle=FZ_COR[i];x.fillRect(bx,yy-h,bw,h);yy-=h;});
    x.fillStyle='#1d2b3a';x.textAlign='center';x.font=(n>15?'15px':'18px')+' Arial';x.fillText(dB(d).slice(0,5),bx+bw/2,gy+gH+26);
    x.font='bold '+(n>15?'14px':'17px')+' Arial';x.fillStyle=fzStatus(k).cl==='ok'?'#2e7d32':fzStatus(k).cl==='warn'?'#b26a00':'#b3261e';x.fillText(fz1(k.media),bx+bw/2,gy-8);});
  /* legenda */
  let lx=gx;const ly=gy+gH+62;x.font='20px Arial';x.textAlign='left';
  [1,2,3,4,5].forEach(i=>{x.fillStyle=FZ_COR[i-1];x.fillRect(lx,ly-16,20,20);x.fillStyle='#1d2b3a';const tx=`${i} ${FZ_DESC[i]}`;x.fillText(tx,lx+28,ly);lx+=28+x.measureText(tx).width+34;});
  /* tabela */
  const cols=[['Dia',40,'l'],['N',300,'r'],['1',420,'r'],['2',540,'r'],['3',660,'r'],['4',780,'r'],['5',900,'r'],['Média',1180,'r']];let ty=ly+60;
  x.font='bold 20px Arial';x.fillStyle='#5d6b7a';cols.forEach(([c,cx,al])=>{x.textAlign=al==='l'?'left':'right';x.fillText(c,cx,ty);});
  dias.slice().reverse().concat(['__tot']).forEach((d,r)=>{ty+=rowH;const tot=d==='__tot',k=tot?KT:fzCalc(porDia[d]);
    if(tot){x.fillStyle='#eef3e4';x.fillRect(30,ty-30,W-60,rowH);}else{x.strokeStyle='#e3e8dc';x.beginPath();x.moveTo(30,ty-30);x.lineTo(W-30,ty-30);x.stroke();}
    const v=[tot?'Período':dB(d).slice(0,5),String(k.tot)].concat(k.pct.map(p=>p?p.toFixed(0)+'%':'·')).concat([fz1(k.media)]);
    cols.forEach(([c,cx,al],i)=>{x.textAlign=al==='l'?'left':'right';x.font=(tot||i===4||i===7?'bold ':'')+'21px Arial';
      x.fillStyle=i===7?(fzStatus(k).cl==='ok'?'#2e7d32':fzStatus(k).cl==='warn'?'#b26a00':'#b3261e'):'#1d2b3a';x.fillText(v[i],cx,ty);});});
  x.textAlign='left';x.fillStyle='#5d6b7a';x.font='18px Arial';x.fillText('Ideal: maioria no escore 3, média entre 2,5 e 3,5 · >20% em 1+2 = moles (acidose) · >20% em 4+5 = firmes.',40,H-30);
  return cv;}
async function fzHistExport(pdf){const cv=fzHistCanvas();if(!cv)return toast('Sem avaliações nesse período');const t=GT,hN=[7,15,30].includes(+t.hN)?+t.hN:30;
  const nome=`Escore de fezes historico ${hN} leituras ${(t.hCur||'todos').replace(/[\\/:*?"<>|]/g,'-')} ${dB(t.dia).replace(/\//g,'-')}`;
  try{if(pdf)await compartilharArquivo(fzPdf([cv]),nome+'.pdf','application/pdf');
    else cv.toBlob(b=>compartilharArquivo(b,nome+'.png','image/png'),'image/png');}catch(e){toast('Não consegui gerar o arquivo');}}
window.fzHistCanvas=fzHistCanvas;
/* ---------- Relatório zootécnico do dia (Tratos › Histórico): por lote/curral, com consumo MN, MS e % PV ---------- */
function zootDados(dia,loc){const X=gCtx(),L=gTodos('lote').filter(l=>l.ent&&cabPres(l,dia,X.sd.get(l.uid))>0);
  const media=(l,ini,fim,f)=>{let s=0,n=0;for(let d=ini,i=0;d<=fim&&i<4000;d=somaDias(d,1),i++){const x=diaLote(l,d,X);if(x&&x.mn>0){const v=f(x);if(ok(v)){s+=v;n++;}}}return n?s/n:NaN;};
  const rows=[];L.forEach(l=>{const x=diaLote(l,dia,X);if(!x||!doLocal(loc||'T',x.c))return;
    const d1=diaLote(l,somaDias(dia,-1),X),lt=G.it[idLeit(dia,x.c)],ini5=somaDias(dia,-4),ini0=l.ent.dia>ini5?l.ent.dia:ini5;
    rows.push({c:nAt(x.c),lote:l.nome,sexo:sexoNorm(l.sexo)||'',ent:l.ent.dia,cab:x.cab,dias:difDias(l.ent.dia,dia),rac:(()=>{let t=linhaDe(nAt(x.c));if(t==='O')t=linhaDe(x.c);if(t==='O')t=/pasto/i.test(x.rac||'')?'P':'C';return t==='P'?'Pasto':'Conf';})(),racNome:x.rac,nota:lt&&!lt.del&&lt.nota!=null?+lt.nota:null,msRac:x.cp?Math.round(x.cp.ms*10)/10:NaN,
      pE:pesoEntMed(l),pP:x.peso,gmd:+l.gmd||NaN,
      mnG:media(l,l.ent.dia,dia,y=>y.mnCab),mnD:x.mn>0?x.mnCab:NaN,
      msG:media(l,l.ent.dia,dia,y=>y.msCab),msD:x.mn>0?x.msCab:NaN,ms1:d1&&d1.mn>0?d1.msCab:NaN,ms5:media(l,ini0,dia,y=>y.msCab),
      pvG:media(l,l.ent.dia,dia,y=>y.pv),pvD:x.mn>0?x.pv:NaN,pv1:d1&&d1.mn>0?d1.pv:NaN,pv5:media(l,ini0,dia,y=>y.pv),
      /* financeiro: custo do dia por cabeça (ração + operacional) e acumulado por cabeça desde a entrada */
      fD:((ok(x.custoR)?x.custoR:0)+x.custoOp)/x.cab,fA:(()=>{let a=0;for(let d=l.ent.dia,i=0;d<=dia&&i<4000;d=somaDias(d,1),i++){const y=diaLote(l,d,X);if(y&&y.cab)a+=((ok(y.custoR)?y.custoR:0)+y.custoOp)/y.cab;}return a;})()});});
  rows.sort((a,b)=>alfa(a.c,b.c)||alfa(a.lote,b.lote));   // Confinamento (A→Z) e depois Pasto (A→Z)
  /* totais: médias ponderadas pelas cabeças */
  const cab=rows.reduce((a,r)=>a+r.cab,0),pond=k=>{let s=0,w=0;rows.forEach(r=>{if(ok(r[k])){s+=r[k]*r.cab;w+=r.cab;}});return w?s/w:NaN;};
  const T={cab};['dias','msRac','pE','pP','gmd','mnG','mnD','msG','msD','ms1','ms5','pvG','pvD','pv1','pv5','fD','fA'].forEach(k=>T[k]=pond(k));
  return {dia,loc:loc||'T',rows,T};}
const ZCOLS=[ // [chave, título, grupo, casas, largura no PDF] — do Trato em diante todas as colunas com a mesma largura
  ['c','Curral','id',null,177],['ent','Entrada','id','dia',120],['sexo','Sexo','id',null,48],['cab','Cab.','id',0,70],
  ['dias','Dias','id2',0,82],['rac','Dieta','id2',null,82],['msRac','MS Tot','id2',1,82],
  ['pE','Ent','pes',0,82],['pP','Proj','pes',0,82],['gmd','GMD','pes',2,82],
  ['nota','','nt',0,82],
  ['pvG','Geral','pv',2,82],['pvD','Dia','pv',2,82],['pv1','D-1','pv',2,82],['pv5','D-5','pv',2,82],
  ['mnG','Geral','mn',2,82],['mnD','Dia','mn',2,82],
  ['msG','Geral','ms',2,82],['msD','Dia','ms',2,82],['ms1','D-1','ms',2,82],['ms5','D-5','ms',2,82],
  ['fD','Diária','fin','rs',82],['fA','Acum.','fin','rs',82]];
const ZGRP={id:'Identificação',id2:'Trato',nt:'Nota',fin:'R$/cab',pes:'Peso (kg)',mn:'MN kg/cab/dia',ms:'MS kg/cab/dia',pv:'% IMS do PV'};
const ZCOR={id:'#24502a',id2:'#5b8f3e',pes:'#24502a',nt:'#5b8f3e',pv:'#24502a',mn:'#5b8f3e',ms:'#24502a',fin:'#1f5fa8'};
const zVal=(r,k,d)=>{const v=r[k];if(d==='dia')return v?dB(v):'';if(d==='rs')return ok(+v)?nf(+v,2):'—';if(d==null)return v==null?'':String(v);return ok(+v)&&v!==null&&v!==''?nf(+v,d):'—';};
function zootCards(T){return [['Cabeças',nf(T.cab)],['Peso entrada',nf(T.pE,1)+' kg'],['Peso projetado',nf(T.pP,1)+' kg'],['GMD',nf(T.gmd,2)],['Dias (média)',nf(T.dias)],['MN dia',nf(T.mnD,2)+' kg/cab'],['MS dia',nf(T.msD,2)+' kg/cab'],['% PV dia',pc(T.pvD,2)]];}
/* estado único do relatório de índices: o mesmo em Tratos › Histórico › Relatório e em Gestão › Relatórios › Índices do dia */
window.ZST=window.ZST||{dia:null,loc:'T'};
function zootBoxHTML(aberto){const dia=ZST.dia||(ZST.dia=hojeKey()),loc=ZST.loc||'T',D=zootDados(dia,loc);
  const LZ=window.LOC_OPS||[['T','Todos'],['C','Confinamento'],['P','Pasto']],li=Math.max(0,LZ.findIndex(o=>o[0]===loc)),hj=hojeKey(),[y_,m_,d_]=dia.split('-').map(Number),tg=dia===hj?' <i>Hoje</i>':dia===somaDias(hj,-1)?' <i>Ontem</i>':'';
  const top=`<h2 class="zTit">Filtrar</h2>
    <div class="hNavUm hNavB"><span class="hNavLbl">Data</span><div class="gNavData zNavDia"><button type="button" class="gSeta" data-zd="-1" aria-label="Dia anterior">◀</button><label class="gDataBox"><span>${SEM[new Date(y_,m_-1,d_).getDay()]} ${dB(dia).slice(0,6)+dB(dia).slice(8)}${tg}</span><input type="date" id="zDia" value="${dia}" max="${hj}" aria-label="Dia do relatório"></label><button type="button" class="gSeta" data-zd="1" aria-label="Dia seguinte"${dia>=hj?' disabled':''}>▶</button></div></div>
    <div class="zLocNav">${typeof selSetas==='function'?selSetas('Local',LZ,li,'data-zlp','data-zlsel'):''}</div>
    ${D.rows.length?'<div class="row compart fz3"><button class="verde" data-z="pdf">📄 PDF</button><button class="verde" data-z="img">🖼 Foto</button><button class="verde" data-z="xls">📊 Excel</button></div>':''}
    <p class="note">${dB(dia)}: consumo de matéria natural, matéria seca, % do peso vivo e custo por cabeça.</p>`;
  if(!D.rows.length)return top+'<p class="note">Nenhum lote com animais neste dia.</p>';
  const tab=`<div class="tablebox"><table class="gTab zTab"><thead><tr><th>Curral</th><th>Qtd.</th><th>Dias</th><th>MN dia</th><th>MS dia</th><th>% PV</th></tr></thead><tbody>
    ${D.rows.map(r=>`<tr><td class="c">${esc(r.c)}<small>${r.rac}${r.sexo?' · '+r.sexo:''}${r.nota!=null?' · nota '+r.nota:''}</small><small class="zFin">${rs(r.fD)}/dia · acum. ${rs(r.fA)}</small></td><td>${nf(r.cab)}</td><td>${nf(r.dias)}</td><td>${nf(r.mnD,2)}</td><td><b>${nf(r.msD,2)}</b></td><td>${pc(r.pvD,2)}</td></tr>`).join('')}
    <tr class="grp"><td>Média<small class="zFin">${rs(D.T.fD)}/dia · acum. ${rs(D.T.fA)}</small></td><td>${nf(D.T.cab)}</td><td></td><td>${nf(D.T.mnD,2)}</td><td>${nf(D.T.msD,2)}</td><td>${pc(D.T.pvD,2)}</td></tr></tbody></table></div>
    <p class="note">MN e MS em kg por cabeça no dia. Em azul, o custo por cabeça (ração + operacional): do dia e acumulado desde a entrada. O PDF, a Foto e o Excel trazem o relatório completo.</p>`;
  if(aberto)return top+tab;const ab=!!(window.__hAb&&window.__hAb.R);
  return top+`<div class="zHist${ab?' aberto':''}"><button type="button" class="zHistCab" data-zhist><span>Índices por curral</span><small class="note">${D.rows.length} curral(is)</small><span class="hColSeta">▼</span></button><div class="zHistCorpo">${tab}</div></div>`;}
window.zootBoxHTML=zootBoxHTML;
function zootRepintar(){try{if(window.pintarZoot)pintarZoot();}catch(e){}if(GT&&GT.t==='indices')gRender();}
if(!window.__zootEv){window.__zootEv=1;
  document.addEventListener('click',e=>{const box=e.target.closest('.zootBox');if(!box)return;
    const zh=e.target.closest('[data-zhist]');if(zh){if(window.__hAb)window.__hAb.R=!window.__hAb.R;zh.parentNode.classList.toggle('aberto');return;}
    const l=e.target.closest('[data-zloc]');if(l){ZST.loc=l.dataset.zloc;zootRepintar();return;}
    const zd=e.target.closest('[data-zd]');if(zd&&!zd.disabled){const n=somaDias(ZST.dia||hojeKey(),+zd.dataset.zd);ZST.dia=n>hojeKey()?hojeKey():n;zootRepintar();return;}
    const zp=e.target.closest('[data-zlp]');if(zp&&!zp.disabled){const L=['T','C','P'];let i=Math.max(0,L.indexOf(ZST.loc||'T'));ZST.loc=L[Math.max(0,Math.min(2,i+(+zp.dataset.zlp)))];zootRepintar();return;}
    const zi=e.target.closest('.zNavDia .gDataBox input');if(zi&&zi.showPicker){try{zi.showPicker();}catch(_){}}
    const b=e.target.closest('[data-z]');if(b)zootExport(b.dataset.z,ZST.dia||hojeKey(),ZST.loc||'T');});
  document.addEventListener('change',e=>{if(e.target.id==='zDia'&&e.target.closest('.zootBox')&&e.target.value){ZST.dia=e.target.value;zootRepintar();return;}
    const zs=e.target.closest('.zootBox select[data-zlsel]');if(zs){ZST.loc=zs.value;zootRepintar();}});}
function tIndices(){return `${voltar('Relatórios')}<section class="panel zootBox">${zootBoxHTML(true)}</section>`;}
function zootCanvas(D){const W=1754,top=84,rowH=38,hd=72,porPag=Math.max(5,Math.floor((1240-top-30-hd-60)/rowH)),pags=[];
  const all=D.rows.concat([{__tot:1}]),nP=Math.ceil(all.length/porPag);
  const totW=ZCOLS.reduce((a,c)=>a+c[4],0),esc_=(W-60)/totW;
  for(let p=0;p<nP;p++){const R=all.slice(p*porPag,(p+1)*porPag),H=top+30+hd+R.length*rowH+70,cv=document.createElement('canvas');cv.width=W;cv.height=Math.max(H,p===0?0:400);const x=cv.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,W,cv.height);x.fillStyle='#24502a';x.fillRect(0,0,W,top);
    x.fillStyle='#fff';x.textAlign='left';x.font='bold 38px Arial';x.fillText(`FJK Agropecuária - Tratos ${dB(D.dia)}`,40,top/2+13);
    x.textAlign='right';x.font='20px Arial';x.fillStyle='#d8f06a';x.fillText(`${D.loc==='C'?'Confinamento · ':D.loc==='P'?'Pasto · ':''}página ${p+1} de ${nP}`,W-40,top/2+8);
    /* cartões */
    let y=top+30;
    /* cabeçalho da tabela: grupos e colunas */
    let cx=30;const pos=ZCOLS.map(c=>{const w=c[4]*esc_,o={x:cx,w};cx+=w;return o;});
    let g0=0;for(let i=1;i<=ZCOLS.length;i++){if(i===ZCOLS.length||ZCOLS[i][2]!==ZCOLS[g0][2]){const gx=pos[g0].x,gw=pos[i-1].x+pos[i-1].w-gx;
      x.fillStyle=ZCOR[ZCOLS[g0][2]]||'#24502a';x.fillRect(gx+2,y,gw-4,32);x.fillStyle='#fff';x.font='bold 18px Arial';x.textAlign='center';x.fillText(ZGRP[ZCOLS[g0][2]],gx+gw/2,y+22);g0=i;}}
    const ROXO='#24502a';  // linha MÉDIA: verde escuro do cabeçalho
    /* linha dos títulos das colunas: cada grupo na cor do seu título de cima (verde escuro / verde claro alternados; financeiro azul) */
    {let a=0;for(let i=1;i<=ZCOLS.length;i++){if(i===ZCOLS.length||ZCOLS[i][2]!==ZCOLS[a][2]){const gx=pos[a].x,gw=pos[i-1].x+pos[i-1].w-gx;x.fillStyle=ZCOR[ZCOLS[a][2]]||'#24502a';x.fillRect(gx+2,y+38,gw-4,32);a=i;}}}
    x.fillStyle='#fff';ZCOLS.forEach((c,i)=>{let fs=17;x.font='bold 17px Arial';while(fs>12&&x.measureText(c[1]).width>pos[i].w-8){fs--;x.font='bold '+fs+'px Arial';}  /* título que não cabe: letra um pouco menor */
      if(c[0]==='c'&&window.ZCALIGN==='left'){x.textAlign='left';x.fillText(c[1],pos[i].x+8,y+60);}else{x.textAlign='center';x.fillText(c[1],pos[i].x+pos[i].w/2,y+60);}});
    y+=hd;
    R.forEach((r,j)=>{const tot=!!r.__tot,v=tot?Object.assign({c:'MÉDIA',lote:'',sexo:'',ent:'',rac:'',nota:null},D.T):r;
      if(tot){x.fillStyle=ROXO;x.fillRect(30,y,W-60,rowH);}else if(j%2){x.fillStyle=window.ZSTRIPE||'#dde6cf';x.fillRect(30,y,W-60,rowH);}  // linhas alternadas: uma clara, uma mais escura
      ZCOLS.forEach((c,i)=>{let t=zVal(v,c[0],c[3]);if(tot&&c[0]==='cab')t=nf(D.T.cab);if(tot&&['nota','dias','msRac'].includes(c[0]))t='';
        x.font=(tot||c[0]==='c'||c[0]==='msD'?'bold ':'')+'18px Arial';x.fillStyle=tot?'#fff':'#1d2b3a';
        const al=c[0]==='c'&&window.ZCALIGN==='left'?'left':'center';x.textAlign=al;
        let tt=t;if(c[0]==='c'){let fs=18;while(fs>11&&x.measureText(tt).width>pos[i].w-10){fs--;x.font=(tot||true?'bold ':'')+fs+'px Arial';}}  // nome do curral: diminui a letra para caber inteiro
        while(tt.length>3&&x.measureText(tt).width>pos[i].w-10)tt=tt.slice(0,-2)+'…';
        x.fillText(tt,al==='left'?pos[i].x+8:pos[i].x+pos[i].w/2,y+26);});
      y+=rowH;});
    x.textAlign='left';x.fillStyle='#5d6b7a';x.font='17px Arial';
    x.fillText('MN/MS em kg por cabeça por dia · Geral = média desde a entrada · D-1 = dia anterior · D-5 = média dos últimos 5 dias · Média ponderada pelas cabeças.',40,cv.height-26);
    pags.push(cv);}
  return pags;}
async function zootExport(tipo,dia,loc){const D=zootDados(dia,loc);if(!D.rows.length)return toast('Nenhum lote com animais neste dia');
  const nome=`FJK - Índices do dia ${dB(dia).replace(/\//g,'-')}${D.loc==='C'?' - Confinamento':D.loc==='P'?' - Pasto':''}`;
  try{if(tipo==='xls'){const lin=r=>ZCOLS.map(c=>{const v=r[c[0]];return c[3]==='dia'?xc(v||null,'dia'):c[3]==='rs'?xc(ok(+v)?+v:'','rs'):c[3]==null?xc(v==null?'':v):xc(ok(+v)&&v!==null?+v:'',c[3]===0?'int':'dec');});
      return gExcel(nome,[['Zootécnico',ZCOLS.map(c=>(c[2]==='fin'?(c[0]==='fA'?'Acumulado':c[1])+' R$/cab':c[0]==='gmd'?'GMD':c[0]==='nota'?'Nota':/^id/.test(c[2])?(c[0]==='msRac'?'MS Tot %':c[0]==='ent'?'Data entrada':c[1]):ZGRP[c[2]].replace(' kg/cab/dia','').replace('% IMS do PV','%PV').replace(' (kg)','')+' '+c[1])),D.rows.map(lin).concat([lin(Object.assign({},D.T,{c:'MÉDIA',lote:'',sexo:'',ent:'',rac:'',nota:'',dias:null,msRac:null}))]),ZCOLS.map(c=>Math.max(8,Math.round(c[4]/9)))]]);}
    const P=zootCanvas(D);
    if(tipo==='pdf')return await compartilharArquivo(fzPdf(P),nome+'.pdf','application/pdf');
    if(P.length===1)return P[0].toBlob(b=>compartilharArquivo(b,nome+'.png','image/png'),'image/png');
    const bl=await Promise.all(P.map(c=>new Promise(r=>c.toBlob(r,'image/png'))));return compartilharVarios(bl,bl.map((_,i)=>`${nome} (${i+1}).png`));}
  catch(e){toast('Não consegui gerar o relatório');}}
window.zootExport=zootExport;window.zootDados=zootDados;
/* Carregar: ajustes só desta batida — ordem de fabricação e o que já está no vagão (sobra de outra batida) */
/* sobra no vagão: por ração (kg da ração que sobrou → quanto de cada produto) ou por insumo (digitado produto a produto) */
/* ⚖ No vagão: o que está no vagão (ração → kg de cada produto; insumo → digitado). Baixar do estoque desmarcado (padrão) = sobra; marcado = conta como manual (sai do estoque) */
function vagaoPorIns(){if((CG.sobModo||'rac')==='rac'){const kg=+CG.sobKg||0;if(!CG.sobRac||!(kg>0))return {};const m={};itensCarga(CG.sobRac,kg).forEach(i=>{if(i.ins)m[i.ins]=(m[i.ins]||0)+i.prev;});return m;}return CG.ja||{};}
function sobraPorIns(){return CG.vgBaixa?{}:vagaoPorIns();}
function itensAjust(its){const o=CG.ordem,ja=sobraPorIns(),mn=CG.vgBaixa?vagaoPorIns():(CG.man||{});let L=its.map(i=>{const j=Math.max(0,+ja[i.ins]||0),m=Math.max(0,+mn[i.ins]||0);return Object.assign({},i,{prevOrig:i.prev,ja:j,man:m,prev:Math.max(0,i.prev-j-m)});});
  if(Array.isArray(o)&&o.length)L.sort((a,b)=>{const ia=o.indexOf(a.ins),ib=o.indexOf(b.ins);return (ia<0?999:ia)-(ib<0?999:ib);});return L;}
function cBotAjuste(){const nJa=Object.values(sobraPorIns()).filter(v=>v>0).length,mud=Array.isArray(CG.ordem)&&CG.ordem.length;
  /* aberto = verde cheio; fechado com ordem mudada = contorno verde com ✓ (a ordem continua valendo) */
  const nMan=Object.values(CG.man||{}).filter(v=>v>0).length;
  const nVg=Object.values(vagaoPorIns()).filter(v=>v>0).length;
  return `${nMan&&!CG.vgBaixa?`<button type="button" class="mini${CG.manAberto?' sel':''}" data-cmantog="1">✋ Manual (${nMan})</button>`:''}<button type="button" class="mini${CG.jaAberto?' sel':''}" data-cjatog="1">⚖ No vagão${nVg?' ('+nVg+')':''}</button><button type="button" class="mini cMrBt${CG.mrAberto?' sel':''}" data-cmrtog="1">＋ Ração</button><button type="button" class="mini${CG.ordAberto?' sel':mud?' mud':''}" data-cordtog="1"><span class="setOrd">↑↓</span> Ordem${mud&&!CG.ordAberto?' ✓':''}</button>`;}
function cTabelaCarga(its){const temJa=CG.jaAberto||its.some(i=>i.ja>0)||(CG.vgBaixa&&its.some(i=>i.man>0)),tot=its.reduce((a,i)=>a+i.prev,0),totJa=its.reduce((a,i)=>a+i.ja,0);
  const temMan=!CG.vgBaixa&&(CG.manAberto||its.some(i=>i.man>0)),totMan=its.reduce((a,i)=>a+(i.man||0),0);
  const manNota=CG.manAberto?`<div class="cSobra"><b>✋ Carregamento manual</b><p class="note">Digite na coluna <b>Manual</b> quanto de cada produto foi colocado à mão (fora da balança). A balança carrega só o resto. O manual <b>sai do estoque</b> junto com o carregamento.</p>
    ${its.filter(i=>i.man>i.prevOrig-i.ja).length?`<p class="cAviso">⚠ Manual maior que o necessário: ${its.filter(i=>i.man>i.prevOrig-i.ja).map(i=>`${esc(i.nome)} (manual ${nf(i.man)} kg, precisa ${nf(Math.max(0,i.prevOrig-i.ja))} kg)`).join('; ')}.</p>`:''}</div>`:'';
  const ord=CG.ordAberto?`<div class="cOrdem"><p class="note">Toque nas setas para mudar a ordem de fabricação <b>só deste carregamento</b>.</p>
    ${its.map((i,k)=>`<div class="cOrdLin"><b>${k+1}.</b><span>${esc(i.nome)}</span><button type="button" data-cmov="-1" data-ins="${esc(i.ins)}"${k?'':' disabled'} aria-label="Subir">▲</button><button type="button" data-cmov="1" data-ins="${esc(i.ins)}"${k<its.length-1?'':' disabled'} aria-label="Descer">▼</button></div>`).join('')}
    ${Array.isArray(CG.ordem)?'<button type="button" class="mini" data-cordreset="1">↩ Voltar para a ordem da ração</button>':''}</div>`:'';
  let jaNota='';if(CG.jaAberto){const md=(CG.sobModo||'rac')==='rac'?'rac':'ins',sob=sobraPorIns(),noIts=new Set(its.map(i=>i.ins));
    const fora=Object.keys(vagaoPorIns()).filter(k=>vagaoPorIns()[k]>0&&!noIts.has(k)).map(k=>`${esc((G.it[k]||{}).nome||'?')} ${nf(vagaoPorIns()[k])} kg`),
      demais=its.filter(i=>i.ja>i.prevOrig).map(i=>`${esc(i.nome)} (sobra ${nf(i.ja)} kg, a mistura usa ${nf(i.prevOrig)} kg)`);
    const rac=gTodos('racao').filter(r=>!r.inativa||r.uid===CG.sobRac).sort(porNome);
    const vg=vagaoPorIns(),nomeCol=CG.vgBaixa?'manual':'sobra';
    jaNota=`<div class="cSobra"><div class="linhas"><b>No vagão:</b><button type="button" data-csmodo="rac" class="${md==='rac'?'sel':''}">Ração</button><button type="button" data-csmodo="ins" class="${md==='ins'?'sel':''}">Insumo</button></div>${md==='ins'?'':'<!--'}<label class="cVgBaixa" data-cvgbaixa="1"><span class="cxb${CG.vgBaixa?' on':''}">${CG.vgBaixa?'✓':''}</span> Baixar do estoque <small>${CG.vgBaixa?'(sai do estoque, como colocado à mão agora)':'(desmarcado: já estava no vagão, não baixa de novo)'}</small></label>${md==='ins'?'':'-->'}
      ${md==='rac'?`<div class="cSobLin"><select id="cSobRac"><option value="">Selecione</option>${rac.map(r=>`<option value="${r.uid}"${r.uid===CG.sobRac?' selected':''}>${esc(r.nome)}</option>`).join('')}</select>
        <input type="text" readonly inputmode="none" data-tecin="1" data-tecnome="No vagão (kg)" id="cSobKg" placeholder="kg" value="${CG.sobKg?String(CG.sobKg).replace('.',','):''}"></div>
        ${Object.keys(vg).length?`<p class="note">No vagão tem: ${Object.keys(vg).map(k=>`<b>${esc((G.it[k]||{}).nome||'?')}</b> ${nf(vg[k])} kg`).join(' · ')}. Já foi descontado abaixo.</p>`:'<p class="note">Escolha a ração que está no vagão e quantos kg. O app calcula quanto tem de cada produto e desconta do carregamento.</p>'}`
      :'<p class="note">Digite na coluna <b>No vagão</b> quanto de cada produto já está no vagão.</p>'}
      ${fora.length?`<p class="cAviso">⚠ No vagão tem produto que esta ração não usa: ${fora.join(', ')}. Ele vai junto na mistura.</p>`:''}
      ${demais.length?`<p class="cAviso">⚠ No vagão mais que o necessário: ${demais.join('; ')}.</p>`:''}
      ${CG.vgBaixa&&its.filter(i=>i.man>i.prevOrig).length?`<p class="cAviso">⚠ No vagão mais que o necessário: ${its.filter(i=>i.man>i.prevOrig).map(i=>`${esc(i.nome)} (${nf(i.man)} kg, a mistura usa ${nf(i.prevOrig)} kg)`).join('; ')}.</p>`:''}
      <p class="note">A fórmula da ração não muda.${CG.vgBaixa?' O que está no vagão sai do estoque junto com o carregamento.':' O estoque baixa só o que for carregado agora.'}</p></div>`;}
  /* vagão não está vazio (balança da Automação mostra peso) e a sobra não foi descontada: avisa */
  let vazNota='';try{const pv=window.AUTO&&AUTO.fonte&&AUTO.peso!=null&&$('viewAutoC')&&!$('viewAutoC').hidden?Math.round(AUTO.peso):null;
    if(pv!=null&&pv>100&&!Object.values(vagaoPorIns()).some(v=>v>0))vazNota=`<p class="cAviso">⚠ A balança mostra <b>${nf(pv)} kg</b> no vagão antes de carregar. Se for ração que sobrou, toque em <b>⚖ No vagão</b> e informe, para não carregar a mais.</p>`;}catch(e){}
  return vazNota+ord+jaNota+manNota+`<div class="tablebox"><table class="gTab"><thead><tr><th>Produto</th><th>% MN</th>${temJa?'<th>No vagão</th>':''}${temMan?'<th>Manual</th>':''}<th>Carregar (kg)</th></tr></thead><tbody>${its.map(i=>`<tr><td class="c">${esc(i.nome)}${i.ja>0?`<small>mistura: ${nf(i.prevOrig)} kg</small>`:''}</td><td>${nf(i.pMN,1)}</td>${temJa?(()=>{const v=CG.vgBaixa?i.man:i.ja;return `<td>${CG.jaAberto&&(CG.sobModo||'rac')!=='rac'?`<input type="text" readonly inputmode="none" data-tecin="1" data-tecnome="No vagão · ${esc(i.nome)} (kg)" class="cJaIn" data-cja="${esc(i.ins)}" value="${v?String(v).replace('.',','):''}" placeholder="0">`:nf(v)}</td>`;})():''}${temMan?`<td>${CG.manAberto?`<input type="text" readonly inputmode="none" data-tecin="1" data-tecnome="Manual · ${esc(i.nome)} (kg)" class="cJaIn" data-cman="${esc(i.ins)}" value="${i.man?String(i.man).replace('.',','):''}" placeholder="0">`:nf(i.man||0)}</td>`:''}<td><b>${nf(i.prev)}</b>${i.ja>0&&i.prev===0?'<small>já tem tudo</small>':i.man>0&&i.prev===0?'<small>tudo manual</small>':''}</td></tr>`).join('')}
      <tr class="grp"><td>Total</td><td>100,0</td>${temJa?`<td>${nf(CG.vgBaixa?totMan:totJa)}</td>`:''}${temMan?`<td>${nf(totMan)}</td>`:''}<td>${nf(tot)}</td></tr></tbody></table></div>
    ${totMan>0&&CG.vgBaixa?`<p class="note">⚖ No vagão (baixa do estoque): <b>${nf(totMan)} kg</b> · a balança carrega <b>${nf(tot)} kg</b>.</p>`:''}${totMan>0&&!CG.vgBaixa?`<p class="note">✋ Manual: <b>${nf(totMan)} kg</b> já colocado à mão · a balança carrega <b>${nf(tot)} kg</b>.</p>`:''}${totJa>0?(()=>{const sobT=Object.values(sobraPorIns()).reduce((a,v)=>a+(+v||0),0),fin=sobT+tot;return `<p class="note">Mistura final no vagão: <b>${nf(fin)} kg</b> = ${nf(sobT)} kg já no vagão + ${nf(tot)} kg a carregar${Math.abs(fin-CG.total)>1?` (o previsto era ${nf(CG.total)} kg)`:''}.</p>`;})():''}`;}
/* Carregar: avisa (sem bloquear) quando todos os currais do trato escolhido já foram tratados hoje */
/* trato que ainda pode entrar junto na batida: tem curral pendente e ainda não foi carregado hoje (mesmo local e ração) */
function cTratoPendente(k){const hj=hojeKey();if(typeof fornPendentes==='function'&&!fornPendentes(CG.local,CG.rac,k).length)return false;
  return !gTodos('carga').some(c=>c.dia===hj&&(c.local||'')===(CG.local||'')&&(!CG.rac||c.racao===CG.rac)&&((c.tratos&&c.tratos.length?c.tratos:[c.trato]).map(Number).includes(+k)));}
/* Expandir tratos: mostra os currais que entram no total da batida; todos marcados; desmarcar tira a quantidade daquele curral */
/* v547: o carregamento é pelo que FALTA FORNECER: kg de cada curral = previsto − já fornecido hoje no trato */
const cTol=pv=>Math.max(20,(+pv||0)*0.03);   // diferença pequena = curral já fornecido
function cFornHoje(c,k){const hj=hojeKey();let f=0,h='';try{(typeof HIST!=='undefined'?HIST:[]).forEach(r=>{if(r.dia===hj&&+r.trato===+k&&r.curral===c&&+r.forn>0){f+=+r.forn;if(r.hora)h=r.hora;}});}catch(e){}return {f,h};}
function cCurrCarga(trs){const mp=new Map();trs.forEach(k=>{sugestaoCarga(k,CG.rac,CG.local,trs).cs.forEach(c=>{const pv=prevCargaC(c,k,trs),F=cFornHoje(c,k),o=mp.get(c)||{c,prev:0,forn:0,kg:0,hora:''};
    o.prev+=pv;o.forn+=F.f;if(F.h)o.hora=F.h;o.kg+=Math.max(0,pv-F.f);mp.set(c,o);});});
  const ord=c=>{const i=(S.cadastro||[]).indexOf(c);return i<0?999:i;};return [...mp.values()].map(o=>Object.assign(o,{feito:o.forn>0&&o.prev-o.forn<=cTol(o.prev)})).sort((a,b)=>ord(a.c)-ord(b.c));}
/* currais já carregados hoje (batidas finalizadas do mesmo local e ração, num destes tratos) → hora da batida */
function cJaCarr(trs){const m=new Map(),hj=hojeKey();try{gTodos('carga').filter(c=>c.dia===hj&&Array.isArray(c.cur)&&(c.local||'')===(CG.local||'')&&c.racao===CG.rac&&(c.tratos||[c.trato]).some(k=>trs.includes(+k)))
  .sort((a,b)=>(a.ts0||0)-(b.ts0||0)).forEach(c=>c.cur.forEach(n=>{if(!m.has(n))m.set(n,'carregado'+(c.hora?' '+c.hora:''));}));}catch(e){}
  /* curral que já foi tratado (fornecido) hoje num destes tratos também conta como já carregado (ex.: batidas de antes, que não guardavam os currais) */
  try{(typeof HIST!=='undefined'?HIST:[]).filter(r=>r.dia===hj&&trs.includes(+r.trato)&&+r.forn>0).sort((a,b)=>(a.ts||0)-(b.ts||0)).forEach(r=>{if(!m.has(r.curral))m.set(r.curral,'fornecido'+(r.hora?' '+r.hora:''));});}catch(e){}
  return m;}
function cCurLbl(x,jh){if(x.feito)return `<i class="kg">${nf(x.prev)} kg</i> · <em>✓ fornecido${x.hora?' '+esc(x.hora):''}</em>`;
  if(x.forn>0)return `<i class="kg">falta ${nf(x.kg)} kg</i> · <em>fornecido ${nf(x.forn)} de ${nf(x.prev)}</em>`;
  return `<i class="kg">${nf(x.kg)} kg</i>${jh&&/^carregado/.test(jh)?` · <em>${esc(jh)} · falta fornecer</em>`:''}`;}
function cExpHTML(trs,parte){const L=cCurrCarga(trs);if(!L.length)return '';const ds=CG.desm||[],nM=L.filter(x=>!ds.includes(x.c)).length,ja=cJaCarr(trs);
  const tog=`<button type="button" class="mini cExpTog${CG.expAberto?' sel':''}" data-cexp="1">${CG.expAberto?'▲ Recolher tratos':'▼ Expandir tratos'} · ${nM} de ${L.length} currais</button>`;
  if(parte==='tog')return tog;   /* botão fica na grade do trato (abaixo do ◀ Trato ▶) */
  if(parte==='corpo')return CG.expAberto?`<div class="cExpTodos">${nM<L.length?'<button type="button" class="mini" data-cexpall="1">✓ Marcar todos</button>':'<button type="button" class="mini" data-cexpall="0">✕ Desmarcar todos</button>'}</div><div class="cJuntoLista cExpLista">${L.map(x=>{const on=!ds.includes(x.c);const jh=ja.get(x.c);return `<button type="button" data-cexpc="${esc(x.c)}" class="${on?'sel':''}${x.feito&&!on?' cJaCarr':''}"><span>${on?'✓ ':''}${esc(x.c)}</span><small>${cCurLbl(x,jh)}</small></button>`;}).join('')}</div><p class="note">Toque no curral para colocar ou tirar a quantidade dele no carregamento.</p>`:'';
  return (CG.expAberto?'':tog)+   /* aberto: Recolher e Marcar/Desmarcar lado a lado */
    (CG.expAberto?`<div class="cExpTodos cExpLado">${tog}${nM<L.length?'<button type="button" class="mini" data-cexpall="1">✓ Marcar todos</button>':'<button type="button" class="mini" data-cexpall="0">✕ Desmarcar todos</button>'}</div><div class="cJuntoLista cExpLista">${L.map(x=>{const on=!ds.includes(x.c);const jh=ja.get(x.c);return `<button type="button" data-cexpc="${esc(x.c)}" class="${on?'sel':''}${x.feito&&!on?' cJaCarr':''}"><span>${on?'✓ ':''}${esc(x.c)}</span><small>${cCurLbl(x,jh)}</small></button>`;}).join('')}</div><p class="note">Toque no curral para colocar ou tirar a quantidade dele no carregamento.</p>`:'');}
function cExpAplicar(){const trs=[+CG.trato].concat(CG.juntos||[]),L=cCurrCarga(trs),ds=CG.desm||[];CG.total=L.filter(x=>!ds.includes(x.c)).reduce((a,x)=>a+x.kg,0);CG.totalAuto=CG.total;}
/* total que o previsto de agora pede para a batida da tela (mesma conta do cExpAplicar) */
function cTotSug(){const trs=[+CG.trato].concat(CG.juntos||[]),ds=CG.desm||[];return cCurrCarga(trs).filter(x=>!ds.includes(x.c)).reduce((a,x)=>a+x.kg,0);}
/* o previsto mudou depois que o total da batida foi montado (ex.: leitura de cocho chegou pela nuvem com a tela aberta).
   Total não mexido na mão: troca sozinho. Mexido na mão: só avisa (volta {auto:false}). */
function cTotSync(){try{if(CG.ativa||CG.avulso||!CG.trato||!CG.local||!CG.rac||CG.totalAuto==null)return null;
  const trs=[+CG.trato].concat(CG.juntos||[]).sort((a,b)=>a-b);if(CG.totalDe!==CG.local+'|'+trs.join('+')+'|'+CG.rac)return null;
  const s=cTotSug(),a=+CG.totalAuto||0,t=+CG.total||0;if(Math.round(s)===Math.round(a))return null;
  if(Math.round(t)===Math.round(a)){CG.total=s;CG.totalAuto=s;cSave();try{window.diagLog&&diagLog('batida_tot_auto',{antes:a,novo:s,tratos:trs});}catch(e){}return {auto:true,antes:a,novo:s};}
  return {auto:false,antes:a,novo:s,tela:t};}catch(e){return null;}}
function cJaTratadoHTML(trs){if(typeof fornCurrais!=='function'||typeof fornPendentes!=='function')return '';
  const feitos=trs.filter(k=>k>0&&fornCurrais(CG.local,CG.rac,k).length&&!fornPendentes(CG.local,CG.rac,k).length);if(!feitos.length)return '';
  const prox=tratosAtivos().map(Number).find(k=>!trs.includes(k)&&fornPendentes(CG.local,CG.rac,k).length);
  return `<div class="cJaFeito">⚠ ${feitos.length>1?'Tratos '+feitos.join(' e '):'Trato '+feitos[0]} / ${NOMELOC[CG.local]} já ${feitos.length>1?'realizados':'realizado'}<small>${prox?`O próximo é o Trato ${prox}, mas, se`:'Se'} precisar, pode carregar mesmo assim. Continue abaixo.</small></div>`;}
/* % IMS do PV de um curral num dia ou período (média dos dias com trato, ponderada pelas cabeças dos lotes) */
window.pvCurral=(c,ini,fim)=>{try{const X=gCtx();let s=0,w=0;X.L.forEach(l=>{if(!l.ent)return;for(let d=ini,i=0;d<=fim&&i<400;d=somaDias(d,1),i++){const y=diaLote(l,d,X);if(!y||nAt(y.c)!==nAt(c)||!(y.mn>0)||!ok(y.pv))continue;s+=y.pv*y.cab;w+=y.cab;}});return w?s/w:NaN;}catch(e){return NaN;}};
/* PDF simples: cada página é uma imagem JPEG em folha A4 */
function fzPdf(cvs){const enc=new TextEncoder(),partes=[],offs=[];let tam=0;const add=d=>{const b=typeof d==='string'?enc.encode(d):d;partes.push(b);tam+=b.length;};
  const obj=(n,txt,bin)=>{offs[n]=tam;add(`${n} 0 obj\n`+txt);if(bin){add(bin);add('\nendstream');}add('\nendobj\n');};
  add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');const n=cvs.length,kids=[];
  const imgs=cvs.map(c=>{const u=c.toDataURL('image/jpeg',0.75),b=atob(u.split(',')[1]),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;});
  // 1 catálogo, 2 páginas, depois para cada página: página, conteúdo, imagem
  const pw=595.28;
  cvs.forEach((c,i)=>kids.push(3+i*3));
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,`<< /Type /Pages /Count ${n} /Kids [${kids.map(k=>k+' 0 R').join(' ')}] >>`);
  cvs.forEach((c,i)=>{const pg=3+i*3,ct=pg+1,im=pg+2,pwc=c.width>c.height?841.89:pw,ph=(pwc*c.height/c.width).toFixed(2),cmd=`q ${pwc} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(pg,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pwc} ${ph}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
    obj(ct,`<< /Length ${cmd.length} >>\nstream\n${cmd}\nendstream`);
    obj(im,`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgs[i].length} >>\nstream\n`,imgs[i]);});
  const tot=3+n*3,xref=tam;let s=`xref\n0 ${tot}\n0000000000 65535 f \n`;for(let i=1;i<tot;i++)s+=String(offs[i]).padStart(10,'0')+' 00000 n \n';
  add(s+`trailer\n<< /Size ${tot} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(partes,{type:'application/pdf'});}
async function fzRelPdf(){if(!fzDadosDia().length)return toast('Nenhuma avaliação neste dia');const P=fzPaginas(await fzFotosParaPdf());if(!P.length)return toast('Nenhuma avaliação neste dia');
  try{await compartilharArquivo(fzPdf(P),`Escore de fezes ${dB(GT.dia).replace(/\//g,'-')}.pdf`,'application/pdf');}catch(e){toast('Não consegui gerar o PDF');}}
async function fzRelImg(){const P=fzPaginas();if(!P.length)return toast('Nenhuma avaliação neste dia');
  const cv=document.createElement('canvas');cv.width=P[0].width;cv.height=P.reduce((a,c)=>a+c.height,0);const x=cv.getContext('2d');let y=0;P.forEach(c=>{x.drawImage(c,0,y);y+=c.height;});
  cv.toBlob(b=>compartilharArquivo(b,`Escore de fezes ${dB(GT.dia).replace(/\//g,'-')}.png`,'image/png'),'image/png');}
window.fzRelPdf=fzRelPdf;window.fzRelImg=fzRelImg;window.fzPdf=fzPdf;window.fzPaginas=fzPaginas;

/* ---------- curral que mudou de nome: leituras e escores de fezes já lançados passam para o nome novo ---------- */
function migrarRenomes(){try{if(typeof modoVer!=='undefined'&&modoVer)return 0;if(typeof nomeAtual!=='function')return 0;let n=0;
  gTodos('leitura').forEach(x=>{const nv=nomeAtual(x.curral);if(!nv||nv===x.curral)return;const id=idLeit(x.dia,nv);
    if(!G.it[id]||G.it[id].del){const y=JSON.parse(JSON.stringify(x));y.uid=id;y.curral=nv;y.nomeAntigo=x.curral;gPut(y);}gDel(x.uid);n++;});
  gTodos('fezes').forEach(x=>{const nv=nomeAtual(x.curral);if(!nv||nv===x.curral)return;const id=fzId(x.dia,nv);
    if(!G.it[id]||G.it[id].del){const y=JSON.parse(JSON.stringify(x));y.uid=id;y.curral=nv;gPut(y);}gDel(x.uid);n++;});
  if(n&&!$('viewGest').hidden&&!gEditando())gRenderManter();return n;}catch(e){return 0;}}
window.migrarRenomes=migrarRenomes;
setTimeout(migrarRenomes,7000);setInterval(migrarRenomes,60000);

/* =====================================================================================
   RELATÓRIOS DO DIA: botão da tela inicial → gera os PDFs marcados em Config. › Relatórios e abre o compartilhar (WhatsApp)
   ===================================================================================== */
const REL_DIA=[
  ['tratosJ','Tratos do dia','todos os tratos numa tabela só (hora, curral, previsto, realizado e diferença)'],
  ['tratosC','Tratos do dia por curral','soma do dia por curral, com % PV'],
  ['batidas','Carregamentos do vagão','carregamentos do dia com os insumos e o total'],
  ['grafNota','Gráfico de notas','notas da leitura de cocho de cada curral (últimos 7, 10 ou 15 dias, como escolhido no gráfico)'],
  ['fezes','Escore de fezes','avaliações do dia'],
  ['resumo','Resumo do dia','o resumo da Gestão (cabeças, consumo, custo, alertas)'],
  ['indices','Índices do dia','MN, MS, % PV e custo por curral'],
  ['grafIms','Gráfico de %IMS','% IMS realizado de cada curral (últimos 7, 10 ou 15 dias, como escolhido no gráfico)'],
  ['relDia','Relatório do dia por lote','consumo e custo de cada lote e insumos usados'],
  ['lotes','Lotes ativos','lista dos lotes com custo, venda e previsão de abate'],
  ['faltRel','Animais faltantes','todos os animais faltantes: origem, data, pesos, custo separado e situação (pendente / achados)'],
  ['estoque','Estoque','os quadros coloridos de cada produto (saldo, finaliza em, consumo, mínimo)'],
  ['insumos','Insumos','preço e estoque de cada insumo']];
/* títulos dos grupos na lista de Relatórios (juntando os do mesmo assunto) */
const REL_GRP={tratosJ:'🐂 Tratos',tratosC:'🐂 Tratos',batidas:'🐂 Tratos',tratosPC:'🐂 Tratos',tratosPJ:'🐂 Tratos',batidasP:'🐂 Tratos',efFab:'🐂 Tratos',efForn:'🐂 Tratos',
  grafNota:'🔍 Leitura de cocho e fezes',grafBar:'📊 Consumo, índices e lotes',grafIms:'📊 Consumo, índices e lotes',fezes:'🔍 Leitura de cocho e fezes',
  resumo:'📊 Consumo, índices e lotes',indices:'📊 Consumo, índices e lotes',relDia:'📊 Consumo, índices e lotes',lotes:'📊 Consumo, índices e lotes',perLote:'📊 Consumo, índices e lotes',comp:'📊 Consumo, índices e lotes',
  estoque:'📦 Estoque e insumos',insumos:'📦 Estoque e insumos',estMov:'📦 Estoque e insumos',vendas:'💰 Vendas',pesagens:'📊 Consumo, índices e lotes',faltRel:'📊 Consumo, índices e lotes'};
function relDiaFmt(){const f=gCfg().relDiaFmt;return f==='img'||f==='xls'?f:'pdf';}   /* formato do botão 📤 Relatórios do dia (Config. › Relatórios) */
window.relDiaFmt=relDiaFmt;
function relDiaSel(){const c=gCfg(),ks=new Set(REL_DIA.map(x=>x[0]));return (Array.isArray(c.relDia)?c.relDia:['tratosC','indices','estoque']).filter(k=>ks.has(k));}
window.relDiaSel=relDiaSel;
$('gBox').addEventListener('change',e=>{const t=e.target;if(!t.matches||!t.matches('input[data-reld]'))return;if(typeof bloqueado==='function'&&bloqueado()){t.checked=!t.checked;return;}
  const c=JSON.parse(JSON.stringify(gCfg())),v=new Set(relDiaSel());t.checked?v.add(t.dataset.reld):v.delete(t.dataset.reld);c.relDia=REL_DIA.map(x=>x[0]).filter(k=>v.has(k));gPut(c);toast(`${c.relDia.length} relatório(s) marcado(s)`);});
/* o que ainda falta tratar no dia (previsto sem registro) */
function diaFaltas(dia){const P=(typeof prevDoDia==='function'?prevDoDia(dia):null)||{},feito=new Set((typeof HIST!=='undefined'?HIST:[]).filter(r=>r.dia===dia).map(r=>r.trato+'|'+r.curral)),F=[];
  for(let k=1;k<=(typeof MAXT!=='undefined'?MAXT:8);k++){const m=P[String(k)]||P[k]||{};Object.keys(m).forEach(c=>{const v=+m[c];if(!(v>0))return;if(typeof curralAtivo==='function'&&!curralAtivo(c))return;if(!feito.has(k+'|'+c))F.push({t:k,c,kg:v});});}
  return F;}
window.diaFaltas=diaFaltas;
async function relDiaGerar(k,dia){const GT0=GT,gL=gLoc;
  try{switch(k){
    case 'tratosJ':return await window.histPdfDia(dia,'juntos');
    case 'tratosC':return await window.histPdfDia(dia,'curral');
    case 'batidas':{const L=batidasLista(dia,dia,'T',0);if(!L.length)return;window.__expPdf=true;return await imgBatidas(L,dB(dia),'juntas');}
    case 'resumo':{GT={t:'home',dia};tHome(GT);return await resPdf();}
    case 'relDia':window.__expPdf=true;return await imgDia(dia);
    case 'indices':return await zootExport('pdf',dia,'T');
    case 'confBal':GT={t:'cfg',cbDia:dia};return await confBatExp('pdf');
    case 'confRes':return await confResumoPer('pdf',dia,dia);
    case 'grafNota':GT={t:'cochoGraf',dia,o:'nota'};if(!dadosGraf(dia).linhas.length)return;return imagemGraf(true);
    case 'grafIms':GT={t:'cochoGraf',dia,o:'ims'};if(!dadosGrafIms(dia).linhas.length)return;return imagemGrafIms(true);
    case 'saltos':return await saltosPer('pdf',dia,dia);
    case 'fezes':GT={t:'fezes',dia,loc:'T'};if(!fzDadosDia().length)return;return await fzRelPdf();
    case 'estoque':return await estCardsPdf(dia);
    case 'lotes':gLoc='T';return await lotesExp('lotesPdf',false);
    case 'insumos':return await insExp('pdf');}}
  finally{GT=GT0;gLoc=gL;window.__expPdf=false;}}
/* Gestão › Relatórios: gera um relatório marcado no formato escolhido (pdf, img ou xls) e espera o arquivo sair */
async function relExpGerar(k,dia,fmt,ini,fim){const GT0=GT,gL=gLoc,cap=window.__capArq,n0=cap.length,pdf=fmt==='pdf',img=fmt==='img',xls=fmt==='xls',gN0=gGrafN;
  /* gráficos no modo Por período: vão do De ao Até (até 90 dias) */
  if(/^graf(Ims|Nota|Bar)$/.test(k)&&relModo()==='per'&&ini&&fim){dia=fim;gGrafN=Math.max(2,Math.min(90,difDias(ini,fim)+1));}
  const espera=async()=>{for(let w=0;w<40&&cap.length===n0;w++)await new Promise(r=>setTimeout(r,150));};
  let pula=false;
  const espera2=async n=>{for(let w=0;w<50&&cap.length<n0+n;w++)await new Promise(r=>setTimeout(r,150));};   /* gráficos: espera as linhas e o quadro */
  try{switch(k){
    case 'tratosPC':await window.histExpPer(ini,fim,'curral',fmt);break;
    case 'tratosPJ':await window.histExpPer(ini,fim,'juntos',fmt);break;
    case 'efFab':case 'efForn':{if(!(ini&&fim))break;if(xls){xlsEfic(k,ini,fim);break;}await imgEfic(k,ini,fim,pdf);break;}
    case 'batidasP':{const L=batidasLista(ini,fim,'T',0);if(!L.length)break;const rot=ini===fim?diaBR(ini):diaBR(ini)+' a '+diaBR(fim);if(xls){await window.xlsBatidas(L,rot);break;}window.__expPdf=pdf;await window.imgBatidas(L,rot,'juntas');break;}
    case 'perLote':GT={t:'periodo',ini,fim};if(!periodoDados(ini,fim).lotes.length)break;if(xls){await xlsPer();break;}window.__expPdf=pdf;await imgPer();break;
    case 'estMov':GT={t:'estoque',perE:-1,perEDia:hojeKey(),perEDe:ini,perEAte:fim,tipoE:'',prodE:'',fornE:''};await estExp(fmt);break;
    case 'vendas':GT={t:'vendas',vF:{ini,fim,por:'cpr'}};if(!vendasFiltradas(GT.vF).length)break;if(xls){await xlsVendas();break;}window.__expPdf=pdf;await imgVendas();break;
    case 'faltRel':{const pf=relModo()==='per'&&!(GT&&GT.faltTodos),n=faltRelExp(pf?ini:'',pf?fim:'','T');if(!n)break;await histExp(fmt);break;}
    case 'pesagens':GT={t:'pesagens',pF:{ini,fim,loc:'T',cur:'',desde:'ent'}};if(!pesagensFiltradas(GT.pF).length)break;if(xls){await xlsPesagens();break;}window.__expPdf=pdf;await imgPesagens();break;
    case 'comp':GT={t:'comp',compEnc:false};if(xls){await xlsComp();break;}window.__expPdf=pdf;await imgComp();break;
    case 'tratosJ':await window.histExpDia(dia,'juntos',fmt);break;
    case 'tratosC':await window.histExpDia(dia,'curral',fmt);break;
    case 'batidas':{const L=batidasLista(dia,dia,'T',0);if(!L.length)break;if(xls){await window.xlsBatidas(L,diaBR(dia));break;}window.__expPdf=pdf;await window.imgBatidas(L,diaBR(dia),'juntas');break;}
    case 'resumo':GT={t:'home',dia};tHome(GT);if(pdf)await resPdf();else if(img)await resImg();else await resXls();break;
    case 'relDia':if(xls){await xlsDia(dia);break;}window.__expPdf=pdf;await imgDia(dia);break;
    case 'indices':await zootExport(fmt,dia,'T');break;
    case 'confBal':GT={t:'cfg',cbDia:dia};await confBatExp(fmt);break;
    case 'confRes':await confResumoPer(fmt,dia,dia);break;
    /* gráficos: a tela dos gráficos só é usada no instante de montar a imagem e volta logo (enquanto a imagem fica pronta, a pessoa pode mexer nos filtros sem perder o que marcou) */
    case 'grafBar':{const G1={t:'cochoGraf',dia,o:'bar'};GT=G1;try{if(!dadosGrafBar(dia).linhas.length){pula=true;break;}if(xls)xlsGrafBar();else await imagemGrafBar(pdf);}finally{GT=GT0;}break;}
    case 'grafNota':case 'grafIms':{const ims=k==='grafIms',G1={t:'cochoGraf',dia,o:ims?'ims':'nota'};if(!(ims?dadosGrafIms:dadosGraf)(dia).linhas.length){pula=true;break;}
      GT=G1;if(xls){try{ims?xlsGrafIms():xlsGraf();}finally{GT=GT0;}break;}
      try{imagemLinIms(pdf);}finally{GT=GT0;}await espera2(1);GT=G1;try{ims?imagemGrafIms(pdf):imagemGraf(pdf);}finally{GT=GT0;}await espera2(2);break;}
    case 'saltos':await saltosPer(fmt,dia,dia);break;
    case 'confResP':await confResumoPer(fmt,ini,fim);break;
    case 'saltosP':await saltosPer(fmt,ini,fim);break;
    case 'confBalP':await confBalPer(fmt,ini,fim);break;
    case 'fezes':GT={t:'fezes',dia,loc:'T'};if(!fzDadosDia().length)break;if(pdf)await fzRelPdf();else if(img)await fzRelImg();else await fzXls(false);break;
    case 'estoque':if(xls)break;await estCardsPdf(dia,fmt);break;
    case 'lotes':gLoc='T';await lotesExp(pdf?'lotesPdf':img?'lotesImg':'lotesXls',false);break;
    case 'insumos':await insExp(fmt);break;}
    if(!pula)await espera();}
  catch(e){console.error(e);}
  finally{GT=GT0;gLoc=gL;gGrafN=gN0;window.__expPdf=false;}
  return cap.length>n0;}
/* ver o relatório na tela: gera a imagem (igual à exportada) e mostra embaixo do nome */
var relVerSeq=0,relVerCache={k:"",h:""};
/* gráficos de notas e %IMS nos relatórios: tipo (quadro ou linhas), dias, local e currais mudam a imagem (entram na chave do cache) */
var gRelGrafT='q';
const relGrafSig=k=>/^graf(Ims|Nota|Bar)$/.test(k||'')?`|${gGrafN}|${gLocG}|${[...gGrafOff].sort().join(',')}`:/^ef(Fab|Forn)$/.test(k||'')?`|${gLocG}|${[...EF_OFF[k]].sort().join(',')}`:'';
/* ---------- eficiência de fabricação (carregamentos) e de fornecimento (tratos) ----------
   acerto do dia = 100% − (Σ |realizado − previsto| ÷ Σ previsto); errar 3% para mais ou para menos dá 97% */
const EF_OFF={efFab:new Set(),efForn:new Set()};
const efAcerto=(p,e)=>p>0?Math.max(0,100-e/p*100):NaN;
function efDados(k,ini,fim){const dias=[];let a=ini;while(a<=fim&&dias.length<90){dias.push(a);a=somaDias(a,1);}const M=new Map(),T={};   /* M: linha → dia → {p,e,r} */
  const soma=(lin,d,p,r)=>{if(!(p>0))return;const m=M.get(lin)||new Map();M.set(lin,m);const x=m.get(d)||{p:0,e:0,r:0};x.p+=p;x.e+=Math.abs(r-p);x.r+=r;m.set(d,x);};
  if(k==='efFab'){(window.batidasLista?batidasLista(dias[0],dias[dias.length-1],gLocG,0):[]).forEach(c=>{if(!c.tsF)return;(c.itens||[]).forEach(it=>{if(it.real==null||it.real==='')return;const p=+it.prev||0,r=+it.real||0;if(!(p>0))return;soma(it.nome||'?',c.dia,p,r);soma('Total',c.dia,p,r);});});}   /* só carregamento finalizado e insumo com o carregado registrado */
  else{const G1=new Map();(typeof HIST!=='undefined'?HIST:[]).forEach(r=>{if(r.dia<dias[0]||r.dia>dias[dias.length-1])return;const c=nAt(r.curral);if(gLocG!=='T'&&linhaDe(c)!==gLocG)return;
      const ky=r.dia+'|'+c+'|'+r.trato,g=G1.get(ky)||{d:r.dia,c,ts:Infinity,p:0,r:0};if((+r.ts||0)<g.ts){g.ts=+r.ts||0;g.p=+r.prev||0;}g.r+=+r.forn||0;G1.set(ky,g);});   /* complemento do mesmo trato: previsto do 1º registro, realizado somado */
    G1.forEach(g=>{soma(g.c,g.d,g.p,g.r);soma('Total',g.d,g.p,g.r);});}
  const todos=['Total'].concat([...M.keys()].filter(x=>x!=='Total').sort(k==='efForn'?alfa:(a,b)=>a.localeCompare(b,'pt-BR')));
  const linhas=todos.filter(c=>M.has(c)&&!EF_OFF[k].has(c)).map(c=>{const m=M.get(c);let P=0,E=0;const cel=dias.map(d=>{const x=m.get(d);if(!x)return null;P+=x.p;E+=x.e;return {im:efAcerto(x.p,x.e),p:x.p,r:x.r,e:x.e};});return {c,cel,med:efAcerto(P,E)};});
  return {dias,todos:todos.filter(c=>c!=='Total'&&M.has(c)),linhas};}   /* o total do gráfico é a soma do que está marcado */
const efTit=k=>k==='efFab'?'Eficiência de fabricação':'Eficiência de fornecimento';
const efO=k=>({val:x=>x.im,fmt:v=>nf(v,1)+'%',eixo:v=>nf(v,0)+'%',tit:efTit(k)+' por dia',arq:'efic',nota:''});
function efCtl(k,ini,fim){const D=efDados(k,ini,fim),off=EF_OFF[k];
  return `<div class="gRelGrafCtl">${grafLocNav()}${D.todos.length>1?`<div class="row gGrafTodos" style="gap:12px;margin:12px 0 14px"><button type="button" class="mini gTodosOn" data-g="efTodos" data-v="1"${D.todos.every(c=>!off.has(c))?' disabled':''}>✓ Marcar todos</button><button type="button" class="mini gTodosOff" data-g="efTodos" data-v="0"${D.todos.every(c=>off.has(c))?' disabled':''}>✕ Desmarcar todos</button></div>`:''}
    <div class="gChips">${D.todos.map(c=>`<button data-g="efCur" data-c="${esc(c)}" class="${off.has(c)?'':'sel'}">${esc(c)}</button>`).join('')}</div>
    <p class="note">Acerto = 100% − erro em relação ao previsto, para mais ou para menos (errar 3% dá 97%). ${k==='efFab'?'Cada insumo de cada carregamento conta pelo seu previsto.':'Cada trato de cada curral conta pelo seu previsto; o complemento entra no mesmo trato.'}</p></div>`;}
document.addEventListener('click',e=>{const b=e.target.closest('#gBox [data-g="efCur"],#gBox [data-g="efTodos"]');if(!b||!GT||!/^ef(Fab|Forn)$/.test(GT.relAb||''))return;e.preventDefault();e.stopPropagation();const k=GT.relAb,off=EF_OFF[k];
  if(b.dataset.g==='efCur'){const c=b.dataset.c;off.has(c)?off.delete(c):off.add(c);}else{const [ini,fim]=relFaixa();if(b.dataset.v==='0')efDados(k,ini,fim).todos.forEach(c=>off.add(c));else off.clear();}gRender();},true);
/* barras: acerto % de cada dia (soma do que está marcado) e acerto do período de cada curral/insumo — verde ≥ 97%, amarelo 93–97%, vermelho < 93% */
const efCor=v=>v>=97?'#2e7d32':v>=93?'#f9a825':'#c62828';
function efBarras(x,X0,Y0,W,H,rot,val,tit){const n=val.length,ok_=val.filter(v=>ok(v));x.fillStyle='#11253d';x.font='bold 22px Arial';x.fillText(tit,X0,Y0-14);if(!ok_.length)return;
  let mn=Math.min(...ok_);mn=Math.max(0,Math.min(90,Math.floor((mn-3)/5)*5));const mx=100,E=58,B=54,T=24,ih=H-B-T,Y=v=>Y0+T+ih*(1-(v-mn)/(mx-mn||1));
  x.font='16px Arial';x.textAlign='right';for(let k=0;k<=4;k++){const v=mn+(mx-mn)*k/4,y=Y(v);x.strokeStyle='#e3e8e3';x.beginPath();x.moveTo(X0+E,y);x.lineTo(X0+W,y);x.stroke();x.fillStyle='#6b7a6b';x.fillText(nf(v,0)+'%',X0+E-8,y+5);}
  const cw=(W-E)/Math.max(1,n),bw=Math.min(70,cw*0.7);x.textAlign='center';
  val.forEach((v,i)=>{const cx=X0+E+cw*i+cw/2;if(ok(v)){const y=Y(Math.max(mn,v));x.fillStyle=efCor(v);x.fillRect(cx-bw/2,y,bw,Y0+T+ih-y);x.fillStyle='#11253d';x.font=`bold ${n>20?12:15}px Arial`;x.fillText(nf(v,1),cx,y-6);}
    x.fillStyle='#11253d';x.font=`${n>20?12:15}px Arial`;const r=String(rot[i]);if(n>12){x.save();x.translate(cx,Y0+T+ih+12);x.rotate(-Math.PI/4);x.textAlign='right';x.fillText(r,0,0);x.restore();}else x.fillText(r,cx,Y0+T+ih+24);});
  x.textAlign='left';}
async function imgEfic(k,ini,fim,pdf){const D=efDados(k,ini,fim),L=D.linhas.filter(o=>o.c!=='Total'&&o.cel.some(Boolean));if(!L.length)return;
  const dv=D.dias.map((d,i)=>{let P=0,E=0;L.forEach(o=>{const x=o.cel[i];if(x){P+=x.p;E+=x.e;}});return efAcerto(P,E);});
  const it=L.slice().sort((a,b)=>(b.med||0)-(a.med||0));let PT=0,ET=0;L.forEach(o=>o.cel.forEach(x=>{if(x){PT+=x.p;ET+=x.e;}}));const tot=efAcerto(PT,ET);
  const W=1320,H=96+60+520+70+520+40,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#11253d';x.fillRect(0,0,W,72);x.fillStyle='#a7bc09';x.fillRect(0,72,W,5);
  x.fillStyle='#fff';x.font='bold 28px Arial';x.fillText(`${efTit(k)} (acerto %) · ${gLocG==='C'?'Confinamento':gLocG==='P'?'Pasto':'Todos os locais'}`,20,36);x.fillStyle='#c8dd1e';x.font='bold 17px Arial';x.fillText(`${dB(D.dias[0])} a ${dB(D.dias[D.dias.length-1])} · Gestão de Tratos · FJK`,20,62);
  x.fillStyle='#11253d';x.font='bold 24px Arial';x.fillText(`Acerto do período: ${ok(tot)?nf(tot,1)+'%':'—'}`,20,118);x.font='16px Arial';x.fillStyle='#6b7a6b';x.fillText(`${L.length===D.todos.filter(c=>c!=='Total').length?'Todos':L.map(o=>o.c).join(', ').slice(0,90)} · verde ≥ 97% · amarelo 93–97% · vermelho < 93%`,20,144);
  efBarras(x,20,196,W-40,520,D.dias.map(d=>d.slice(8)+'/'+d.slice(5,7)),dv,'Acerto por dia');
  efBarras(x,20,196+520+70,W-40,520,it.map(o=>o.c.replace(/^P-/,'')),it.map(o=>o.med),k==='efFab'?'Acerto no período por insumo':'Acerto no período por curral');
  const b=await new Promise(ok_=>cv.toBlob(ok_,'image/png')),n=`${efTit(k)} ${dB(D.dias[0]).replace(/\//g,'-')} a ${dB(D.dias[D.dias.length-1]).replace(/\//g,'-')}`;
  try{if(pdf)await compartilharArquivo(await pngsParaPdf([b]),n+'.pdf','application/pdf');else await compartilharArquivo(b,n+'.png','image/png');}catch(e){toast(pdf?'Não consegui gerar o PDF':'Não consegui gerar a imagem');}}
function xlsEfic(k,ini,fim){const D=efDados(k,ini,fim),L=D.linhas.filter(o=>o.cel.some(Boolean));if(!L.length)return;const cab=[k==='efFab'?'Insumo':'Curral'].concat(D.dias.map(d=>dB(d).slice(0,5)),['Período']);
  const tab=f=>L.map(o=>[xc(o.c)].concat(o.cel.map(x=>x?xc(f(x),f===efFx.ac?'dec':'int'):xc('')),[xc(f===efFx.ac?o.med:o.cel.filter(Boolean).reduce((a,x)=>a+f(x),0),f===efFx.ac?'dec':'int')]));
  gExcel(`${efTit(k)} ${dB(D.dias[0]).replace(/\//g,'-')} a ${dB(D.dias[D.dias.length-1]).replace(/\//g,'-')}`,[['Acerto %',cab,tab(efFx.ac),[18].concat(D.dias.map(()=>8),[9])],['Previsto kg',cab,tab(efFx.p),[18].concat(D.dias.map(()=>9),[11])],['Realizado kg',cab,tab(efFx.r),[18].concat(D.dias.map(()=>9),[11])]]);}
const efFx={ac:x=>x.im,p:x=>Math.round(x.p),r:x=>Math.round(x.r)};
function relGrafCtl(k,dia){const D=(k==='grafIms'||k==='grafBar'?dadosGrafIms:dadosGraf)(dia);
  return `<div class="gRelGrafCtl">${relModo()==='per'?'':`<p class="gRelRot">Dias até a data</p>${grafNBts(dia,true)}`}${grafLocNav()}
    ${grafTodosBts(D)}
    <div class="gChips">${D.todos.map(c=>`<button data-g="grafCur" data-c="${esc(c)}" class="${gGrafOff.has(c)?'':'sel'}">${esc(c)}</button>`).join('')}</div></div>`;}
async function relVerCarregar(){const box=document.getElementById('gRelVer');if(!box||!GT||(GT.t!=='rels'&&GT.t!=='relTela'&&!relBal())||!GT.relAb)return;
  const k=GT.relAb,dia=GT.dia||hojeKey(),per=relModo()==='per',[ini,fim]=relFaixa(),ck=per?ini+'|'+fim+(GT&&GT.faltTodos&&k==='faltRel'?'|T':''):dia,seq=++relVerSeq;
  while(window.__capArq)await new Promise(r=>setTimeout(r,200));
  const cap=[];window.__capArq=cap;const t0=window.toast;window.toast=()=>{};let F=[];
  try{await relExpGerar(k,dia,'img',ini,fim);F=cap.slice();}finally{window.__capArq=null;window.toast=t0;}
  const b2=document.getElementById('gRelVer');if(!b2||seq!==relVerSeq||GT.relAb!==k)return;
  const grf=relGrafSig(k)&&!/^ef(Fab|Forn)$/.test(k)&&GT.t==='relTela',bts=p=>`<div class="row compart fz3 expTopo"><button class="verde" data-g="relGrafExp" data-p="${p}" data-o="pdf">📄 PDF</button><button class="verde" data-g="relGrafExp" data-p="${p}" data-o="img">🖼 Foto</button><button class="verde" data-g="relGrafExp" data-p="${p}" data-o="xls">📊 Excel</button></div>`;
  if(grf)F.sort((a,b)=>(/linhas/i.test(b.name)?1:0)-(/linhas/i.test(a.name)?1:0));   /* linhas primeiro, quadro depois */
  const h=F.length&&grf?F.map(f=>{const lin=/linhas/i.test(f.name),bar=/barras/i.test(f.name);return `<div class="gRelGrafBloco"><h3 class="gSubT">${bar?'📊 Gráfico de barras':lin?'📈 Gráfico de linhas':'▦ Quadro por dia'}</h3>${bar&&f!==F.find(g=>/barras/i.test(g.name))?'':bts(bar?'bar':lin?'lin':'quad')}<img src="${URL.createObjectURL(f)}" alt="${esc(f.name)}"></div>`;}).join('')
    :F.length?F.map(f=>`<img src="${URL.createObjectURL(f)}" alt="${esc(f.name)}">`).join(''):(per?'<p class="note">Sem dados nesse período.</p>':'<p class="note">Sem dados nessa data.</p>');
  relVerCache={k:k+'|'+ck+relGrafSig(k),h};b2.innerHTML=h;}
window.relVerCarregar=relVerCarregar;
/* tocou na imagem do relatório: abre em tela cheia, só para ver (aproxima com dois dedos ou dois toques; ◀ Voltar fecha) */
function verImagens(srcs){if(!srcs.length)return;const f=document.createElement('div');f.className='zoomFundo';
  f.innerHTML=`<div class="zoomArea"><div class="zoomMeio"><div class="zoomCont"><div class="zoomBar"><button type="button" class="zoomVolta">◀ Voltar</button></div>${srcs.map(u=>`<img src="${u}" alt="">`).join('')}</div></div></div>`;
  document.body.appendChild(f);document.documentElement.classList.add('zoomAberto');
  const area=f.querySelector('.zoomArea'),cont=f.querySelector('.zoomCont');let z=1;
  const aplica=(n,cx,cy)=>{n=Math.max(1,Math.min(6,n));const r=area.getBoundingClientRect();if(cx==null){cx=r.width/2;cy=r.height/2;}
    const px=(area.scrollLeft+cx)/z,py=(area.scrollTop+cy)/z;z=n;cont.style.width=Math.round(area.clientWidth*.96*z)+'px';area.scrollLeft=px*z-cx;area.scrollTop=py*z-cy;};
  cont.style.width=Math.round(area.clientWidth*.96)+'px';
  let p0=null,ultToque=0;
  const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
  area.addEventListener('touchstart',e=>{if(e.touches.length===2){const r=area.getBoundingClientRect();p0={d:dist(e.touches),z,cx:(e.touches[0].clientX+e.touches[1].clientX)/2-r.left,cy:(e.touches[0].clientY+e.touches[1].clientY)/2-r.top};e.preventDefault();}
},{passive:false});
  area.addEventListener('touchmove',e=>{if(p0&&e.touches.length===2){aplica(p0.z*dist(e.touches)/p0.d,p0.cx,p0.cy);e.preventDefault();}},{passive:false});
  area.addEventListener('touchend',e=>{if(e.touches.length<2)p0=null;});
  area.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();const r=area.getBoundingClientRect();aplica(z*(e.deltaY<0?1.15:1/1.15),e.clientX-r.left,e.clientY-r.top);},{passive:false});
  const fecha=()=>{f.remove();document.documentElement.classList.remove('zoomAberto');};
  /* toque no relatório: aproxima (ou volta ao normal) · toque fora (na parte escura): fecha */
  area.addEventListener('click',e=>{if(!e.target.closest('img')){fecha();return;}const r=area.getBoundingClientRect();aplica(z>1.2?1:2.5,e.clientX-r.left,e.clientY-r.top);});}
window.verImagens=verImagens;
document.addEventListener('click',e=>{const im=e.target.closest('#gRelVer img');if(!im)return;verImagens([...document.querySelectorAll('#gRelVer img')].map(x=>x.src));});
/* exportar só um dos gráficos (linhas ou quadro) com os filtros da tela */
function relGrafExp(p,fmt){const k=GT.relAb,ims=k==='grafIms',per=relModo()==='per',[ini,fim]=relFaixa(),dia=per?fim:(GT.dia||hojeKey()),G0=GT,n0=gGrafN,pdf=fmt==='pdf',xls=fmt==='xls';
  if(per)gGrafN=Math.max(2,Math.min(90,difDias(ini,fim)+1));
  GT={t:'cochoGraf',dia,o:k==='grafBar'?'bar':ims?'ims':'nota'};
  try{if(k==='grafBar'){if(!dadosGrafBar(dia).linhas.length)return toast('Nada para mostrar');if(xls)xlsGrafBar();else imagemGrafBar(pdf);return;}
    if(!(ims?dadosGrafIms:dadosGraf)(dia).linhas.length)return toast('Nada para mostrar');
    if(p==='lin'){if(xls)xlsLinIms();else imagemLinIms(pdf);}
    else{if(xls)(ims?xlsGrafIms:xlsGraf)();else (ims?imagemGrafIms:imagemGraf)(pdf);}}
  finally{GT=G0;gGrafN=n0;}}
let relExpRodando=false;
async function relExpEnviar(fmt,so){if(relExpRodando)return;const dia=GT.dia||hojeKey(),sel=so?[so]:relExpSel(),[ini,fim]=relFaixa(),LST=relLista();
  if(!sel.length)return toast('Marque pelo menos um relatório');
  relExpRodando=true;const toast0=window.toast;
  try{toast(`Gerando ${sel.length} relatório(s)…`);const cap=[];window.__capArq=cap;const sem=[];
    window.toast=()=>{};
    for(const k of sel){const ok_=await relExpGerar(k,dia,fmt,ini,fim);if(!ok_)sem.push((LST.find(x=>x[0]===k)||[,k])[1]);}
    window.toast=toast0;window.__capArq=null;
    const vistos=new Set(),F=cap.filter(f=>{if(vistos.has(f.name))return false;vistos.add(f.name);return true;});
    if(!F.length)return toast(relModo()==='per'?'Nenhum relatório com dados nesse período':'Nenhum relatório com dados nessa data');
    if(sem.length)toast(`Sem ${fmt==='xls'?'Excel ou sem dados':fmt==='img'?'dados':'dados'}: ${sem.join(', ')}`);
    await salvarOuEnviar(F,F.map(f=>f.name),fmt==='pdf'?'application/pdf':fmt==='img'?'image/png':XT);
  }finally{window.toast=toast0;window.__capArq=null;relExpRodando=false;}}
window.relExpEnviar=relExpEnviar;
$('gBox').addEventListener('change',e=>{const t=e.target;if(!t.matches||!t.matches('input[data-relx]'))return;
  const ck=relSelK(),c=JSON.parse(JSON.stringify(gCfg())),v=new Set(relExpSel());t.checked?v.add(t.dataset.relx):v.delete(t.dataset.relx);c[ck]=relLista().map(x=>x[0]).filter(k=>v.has(k));
  if(typeof modoVer!=='undefined'&&modoVer){window.__relExpVer=Object.assign(window.__relExpVer||{},{[ck]:c[ck]});}else gPut(c);const n=document.getElementById('gRelN');if(n)n.textContent=c[ck].length+' marcado(s)';});
let relDiaRodando=false;
async function relDiaEnviar(){if(relDiaRodando)return;let dia=hojeKey();const sel=relDiaSel();
  if(!sel.length)return toast('Nenhum relatório marcado (Gestão › Config. › Relatórios)');
  relDiaRodando=true;const bt=$('btnRelDia');if(bt)bt.classList.add('girando');
  try{
    /* atualiza da nuvem em paralelo: espera no máximo 2 s antes de conferir o dia (antes esperava tudo e demorava) */
    let sync=Promise.resolve();if(navigator.onLine){try{sync=Promise.allSettled([typeof gSync==='function'?gSync(true):0,typeof puxarRegistros==='function'?puxarRegistros(true):0,typeof puxarPrevisto==='function'?puxarPrevisto(true):0]);}catch(e){}}
    const ate=ms=>Promise.race([sync,new Promise(r=>setTimeout(r,ms))]);
    await ate(2000);
    const F=diaFaltas(dia);
    if(F.length){const tx=F.slice(0,8).map(x=>`Trato ${x.t} · ${x.c}`).join(', ')+(F.length>8?` e mais ${F.length-8}`:'');
      const ontem=somaDias(dia,-1),porT={};F.forEach(x=>(porT[x.t]=porT[x.t]||[]).push(x.c));
      const col=`<div class="cvFaltas">${Object.keys(porT).sort((a,b)=>a-b).map(t=>`<div><b>Trato ${t}</b>${porT[t].map(c=>`<span>${esc(c)}</span>`).join('')}</div>`).join('')}</div><button type="button" class="cvTerc cvTercCima">📤 Enviar o relatório incompleto de hoje</button><p class="cvPerg">Deseja o relatório do dia anterior (${dB(ontem)}) completo?</p>`;
      const v=await (typeof confirmaVermelho==='function'?confirmaVermelho('Relatório do dia não finalizado','Hoje ainda faltam tratos:','Sim, enviar o dia anterior','Cancelar',false,col,null,{ini:ontem,max:hojeKey(),simVerde:true,naoVerm:true,rotulo:'Selecionar outra data'}):Promise.resolve(confirm('Relatório do dia não finalizado. Deseja o relatório do dia anterior?')));
      if(!v)return;if(typeof v==='string'&&v.startsWith('d:'))dia=v.slice(2);else if(v!=='x')dia=ontem;}
    toast(`Gerando ${sel.length} relatório(s)…`);await ate(6000);
    const fmt=relDiaFmt(),cap=[];window.__capArq=cap;const nomes=[];
    for(const k of sel){const n0=cap.length;try{if(fmt==='pdf')await relDiaGerar(k,dia);else await relExpGerar(k,dia,fmt,dia,dia);}catch(e){console.error(e);}
      for(let w=0;w<40&&cap.length===n0;w++)await new Promise(r=>setTimeout(r,150));
      if(cap.length===n0)nomes.push((REL_DIA.find(x=>x[0]===k)||[,k])[1]);}
    window.__capArq=null;
    const re=fmt==='pdf'?/pdf/i:fmt==='img'?/image|png|jpe?g/i:/sheet|excel|xlsx/i,ext=fmt==='pdf'?/\.pdf$/i:fmt==='img'?/\.(png|jpe?g)$/i:/\.xlsx$/i;
    const vistos=new Set(),arqs=cap.filter(f=>(re.test(f.type)||ext.test(f.name))&&!vistos.has(f.name)&&vistos.add(f.name));
    const qd=dia===hojeKey()?'hoje':'em '+dB(dia);
    if(!arqs.length)return toast('Nenhum relatório com dados '+qd);
    if(nomes.length)toast(`${fmt==='xls'?'Sem Excel ou sem dados':'Sem dados'} ${qd}: ${nomes.join(', ')}`);
    await salvarOuEnviar(arqs,arqs.map(f=>f.name),fmt==='pdf'?'application/pdf':fmt==='img'?'image/png':XT);
  }finally{window.__capArq=null;relDiaRodando=false;if(bt)bt.classList.remove('girando');}}
window.relDiaEnviar=relDiaEnviar;

/* Estoque em quadros (igual à tela): vermelho < 7 dias · amarelo 7–15 · verde 15+ → PDF */
async function estCardsPdf(dia,fmt){const I=gTodos('insumo').filter(i=>!i.inativo).sort(porNome).map(i=>({i,e:estoqueIns(i)})).filter(o=>o.e.saldo!=null);
  if(!I.length)return toast('Nenhum produto com estoque');
  const W=1080,M=40,PAD=32,FN='Helvetica,Arial,sans-serif',CORES={r:['#fde3e1','#c62828','#b3261e'],a:['#fff3cd','#e0a800','#8a6100'],v:['#e3f4e1','#2e7d32','#2e7d32'],'':['#f4f6f8','#cfd8dc','#11253d']};
  const cv=document.createElement('canvas'),x=cv.getContext('2d');
  /* monta as linhas de cada quadro (com quebra) para saber a altura */
  const linhas=o=>{const e=o.e,cor=estCor(e),baixo=cor==='r',abMin=e.min&&e.saldo<e.min;const P=[];
    if(e.saldo<0)P.push({t:'⛔ Estoque negativo'});else if(baixo)P.push({t:'⚠ Estoque baixo'});else if(abMin)P.push({t:'Abaixo do mínimo'});
    if(ok(e.dias))P.push({t:P.length?'finaliza em':'Finaliza em'},{t:`~${nf(e.dias,1)} dia${Math.round(e.dias*10)===10?'':'s'}`,badge:1});
    P.push({t:e.cons>0?`consumo ${nf(e.cons)} kg/dia (média 7 dias)`:'sem consumo nos últimos 7 dias'});if(e.min)P.push({t:`mínimo ${nf(e.min)} kg`});
    /* palavras com separador · */
    const tok=[];P.forEach((p,k)=>{if(k&&!(P[k-1].t.match(/finaliza em$/i)))tok.push({t:'·',sep:1});if(p.badge)tok.push({t:p.t,badge:1});else p.t.split(' ').forEach(w=>tok.push({t:w}));});
    x.font=`500 30px ${FN}`;const max=W-2*M-2*PAD,L=[[]];let lw=0;
    tok.forEach(tk=>{x.font=tk.badge?`800 32px ${FN}`:`500 30px ${FN}`;const w=x.measureText(tk.t).width+(tk.badge?28:0),sp=L[L.length-1].length?8:0;
      if(lw+sp+w>max&&L[L.length-1].length){L.push([]);lw=0;}L[L.length-1].push(Object.assign({w},tk));lw+=(L[L.length-1].length>1?8:0)+w;});return L;};
  const blocos=I.map(o=>({o,L:linhas(o)})),hB=b=>PAD+46+14+b.L.length*52+PAD-10,TOP=150,dd=dia||hojeKey();
  /* consumo do estoque no dia: saldo anterior, entradas, consumido e saldo atual */
  const C=I.map(({i,e})=>{let ant=0,atu=null,ent=0,con=0;e.M.forEach(m=>{if(m.dia<dd)ant=m.saldo;if(m.dia<=dd)atu=m.saldo;if(m.dia===dd){if(m.mov==='ent')ent+=m.kg;else if(m.mov==='bat'||m.mov==='sai')con+=m.kg;}});return {n:i.nome,ant,ent,con,atu:atu==null?ant:atu};});
  const temEnt=C.some(c=>c.ent>0),cols=temEnt?[['Produto',300,'l'],['Saldo anterior',175,'r'],['Entradas',150,'r'],['Consumido',165,'r'],['Saldo atual',170,'r']]:[['Produto',350,'l'],['Saldo anterior',210,'r'],['Consumido no dia',225,'r'],['Saldo atual',175,'r']];
  const hT=60+56+C.length*52+60;
  cv.width=W;cv.height=TOP+blocos.reduce((a,b)=>a+hB(b)+24,0)+30+hT+60;
  x.fillStyle='#f6f7f2';x.fillRect(0,0,W,cv.height);
  x.fillStyle='#2e6b31';x.fillRect(0,0,W,110);x.fillStyle='#fff';x.font=`800 40px ${FN}`;x.textBaseline='middle';x.fillText('FJK · Estoque',M,55);
  x.font=`500 30px ${FN}`;x.textAlign='right';x.fillText(dB(dia||hojeKey()),W-M,55);x.textAlign='left';
  const rr=(X,Y,w,h,r)=>{x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath();};
  let y=TOP;blocos.forEach(b=>{const e=b.o.e,neg=e.saldo<0,c=neg?['#c62828','#8e0000','#ffffff']:CORES[estCor(e)],h=hB(b);   /* negativo: quadro todo vermelho, letras brancas */
    rr(M,y,W-2*M,h,22);x.fillStyle=c[0];x.fill();x.lineWidth=5;x.strokeStyle=c[1];x.stroke();
    let yy=y+PAD+23;x.font=`800 42px ${FN}`;x.fillStyle=neg?'#fff':estCor(e)==='r'?c[2]:'#11253d';x.textAlign='left';x.fillText(b.o.i.nome,M+PAD,yy);
    x.textAlign='right';x.fillStyle=c[2];const sT=nf(e.saldo)+' kg';x.fillText(sT,W-M-PAD,yy);const sW=x.measureText(sT).width;x.font=`500 22px ${FN}`;x.fillStyle=neg?'#fff':'#78909c';x.fillText('saldo',W-M-PAD-sW-12,yy+6);x.textAlign='left';yy+=23+14+26;
    b.L.forEach(lin=>{let xx=M+PAD;lin.forEach((tk,k)=>{if(k)xx+=8;
      if(tk.badge){x.font=`800 32px ${FN}`;const bw=tk.w,bh=46;rr(xx,yy-bh/2,bw,bh,23);x.fillStyle=neg?'#fff':estCor(e)==='a'?'#f2b600':c[1];x.fill();x.fillStyle=neg?'#c62828':estCor(e)==='a'?'#3a2a00':'#fff';x.fillText(tk.t,xx+14,yy+1);}
      else{x.font=`500 30px ${FN}`;x.fillStyle=neg?'#fff':'#3d4a3d';x.fillText(tk.t,xx,yy);}xx+=tk.w;});yy+=52;});
    y+=h+24;});
  x.font=`400 22px ${FN}`;x.fillStyle='#78909c';x.fillText('Vermelho: menos de 7 dias · Amarelo: 7 a 15 dias · Verde: 15 dias ou mais',M,y+4);y+=44;
  /* tabela: consumo do estoque no dia */
  x.fillStyle='#2e6b31';rr(M,y,W-2*M,56,14);x.fill();x.fillStyle='#fff';x.font=`800 30px ${FN}`;x.fillText(`Consumo do estoque · ${dB(dd)}`,M+20,y+29);y+=66;
  const cx=[];let acc=M+16;cols.forEach(c=>{cx.push(acc);acc+=c[1];});
  const cel=(t,k,yy,bold)=>{const [,w,al]=cols[k];x.font=`${bold?800:500} 28px ${FN}`;x.textAlign=al==='l'?'left':'right';x.fillText(t,al==='l'?cx[k]:cx[k]+w-8,yy);x.textAlign='left';};
  x.fillStyle='#e8eee0';x.fillRect(M,y,W-2*M,50);x.fillStyle='#2e6b31';cols.forEach((c,k)=>{const [,w,al]=c;x.font=`800 24px ${FN}`;x.textAlign=al==='l'?'left':'right';x.fillText(c[0],al==='l'?cx[k]:cx[k]+w-8,y+26);x.textAlign='left';});y+=50;
  C.forEach((c,k)=>{if(k%2){x.fillStyle='#f7f9f4';x.fillRect(M,y,W-2*M,52);}x.fillStyle='#11253d';
    const v=temEnt?[c.n,nf(c.ant),c.ent?'+'+nf(c.ent):'—',c.con?nf(c.con):'—',nf(c.atu)]:[c.n,nf(c.ant),c.con?nf(c.con):'—',nf(c.atu)];
    v.forEach((t,j)=>{x.fillStyle=j===v.length-2&&c.con?'#b3261e':j===2&&temEnt&&c.ent?'#2e7d32':'#11253d';cel(t,j,y+27,j===v.length-1);});y+=52;});
  const T=k=>C.reduce((a,c)=>a+c[k],0);x.fillStyle='#2e6b31';x.fillRect(M,y,W-2*M,54);x.fillStyle='#fff';
  (temEnt?['TOTAL',nf(T('ant')),'+'+nf(T('ent')),nf(T('con')),nf(T('atu'))]:['TOTAL',nf(T('ant')),nf(T('con')),nf(T('atu'))]).forEach((t,j)=>cel(t,j,y+28,1));
  x.font=`400 20px ${FN}`;x.fillStyle='#78909c';x.fillText('kg de matéria natural · consumido = carregamentos + saídas manuais do dia',M,y+86);
  const b=await new Promise(r=>cv.toBlob(r,'image/png'));
  if(fmt==='img')return compartilharArquivo(b,nomeArq(`Estoque ${dB(dia||hojeKey()).replace(/\//g,'-')}`)+'.png','image/png');
  return compartilharArquivo(await pngsParaPdf([b]),nomeArq(`Estoque ${dB(dia||hojeKey()).replace(/\//g,'-')}`)+'.pdf','application/pdf');}
window.estCardsPdf=estCardsPdf;
/* números digitados (pesos, médias, %): até 2 casas depois da vírgula, sem limite de dígitos */
document.addEventListener('input',e=>{const t=e.target;if(!t||t.tagName!=='INPUT'||t.inputMode!=='decimal')return;const v=t.value;let n=v.replace(/[^\d.,-]/g,'');n=(n[0]==='-'?'-':'')+n.replace(/-/g,'');
  const i=n.search(/[.,]/),r=i<0?n:n.slice(0,i+1)+n.slice(i+1).replace(/[.,]/g,'').slice(0,2);if(r!==v){const ps=Math.min(t.selectionStart||r.length,r.length);t.value=r;try{t.setSelectionRange(ps,ps);}catch(x){}}},true);
/* data que não existe (ex.: 31/09): o campo fica vazio sem avisar; aqui avisa na hora e não deixa salvar */
const dataRuim=e=>e&&e.type==='date'&&e.validity&&e.validity.badInput;
['change','focusout'].forEach(ev=>document.addEventListener(ev,e=>{const t=e.target;if(!t||t.type!=='date')return;const r=dataRuim(t);t.classList.toggle('gBadData',!!r);if(r&&ev==='change')toast('Essa data não existe (ex.: 31/09 — setembro tem 30 dias). Confira o dia e o mês.');},true));
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-g^="salva"]');if(!b)return;const r=[...document.querySelectorAll('#gBox input[type=date]')].find(dataRuim);if(r){e.preventDefault();e.stopPropagation();r.classList.add('gBadData');r.focus();toast('Essa data não existe (ex.: 31/09 — setembro tem 30 dias). Confira o dia e o mês.');}},true);

/* selo do curral: se o nome não cabe na largura do selo, diminui a letra até caber (nunca corta o nome) */
(function(){let ag=0;const fit=()=>{ag=0;document.querySelectorAll('.gSelo b').forEach(b=>{const P=b.parentNode;if(!P||!P.clientWidth)return;const k=b.textContent+'|'+P.clientWidth;if(b.dataset.fit===k)return;
  b.style.fontSize='';const cs=getComputedStyle(P),av=P.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);let f=parseFloat(getComputedStyle(b).fontSize),n=0;
  while(b.scrollWidth>av+.5&&f>8&&n<40){f*=.93;b.style.fontSize=f.toFixed(1)+'px';n++;}b.dataset.fit=k;});};
  const pede=()=>{if(!ag)ag=requestAnimationFrame(fit);};
  try{new MutationObserver(pede).observe(document.documentElement,{childList:true,subtree:true});addEventListener('resize',pede);document.fonts&&document.fonts.ready.then(pede);}catch(e){}
  window.fitSelos=fit;})();

/* =====================================================================================
   RESULTADOS (Sistema FJK): manda o custo de cada lote, dia a dia, com o curral onde estava.
   O sistema soma esses custos nos animais de cada área. Só roda em aparelho que abriu a Gestão
   (tem o histórico completo dos tratos), no máximo a cada 30 minutos; os últimos 400 dias são
   substituídos a cada envio (lote apagado ou corrigido some/corrige no sistema também).
   ===================================================================================== */
async function custosParaSistema(forca){try{
  if(navigator.onLine===false||!window.gGestAberta||!window.gPuxouOk||!(HIST&&HIST.length))return;
  const K='fjkCustoSisT';if(!forca&&Date.now()-(+localStorage.getItem(K)||0)<1800000)return;localStorage.setItem(K,String(Date.now()));
  const U='https://jmdjoofjetjcwhpfgyiv.supabase.co/rest/v1/rpc/',KEY='sb_publishable_KuP1vwLUWIAqNDpDdgatxQ_fSkBxhZ1',H={'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+KEY};
  const X=gCtx(),hoje=hojeKey(),desde=somaDias(hoje,-400),n2=v=>ok(v)?Math.round(v*100)/100:null,lotes=[],grupos=[];let g=[];
  for(const l of gTodos('lote')){if(!l.ent||!l.ent.dia)continue;const fim=fimLote(l)||hoje;if(fim<desde)continue;lotes.push(l.uid);const L=[];
    for(let d=l.ent.dia<desde?desde:l.ent.dia,i=0;d<=fim&&d<=hoje&&i<1200;d=somaDias(d,1),i++){const x=diaLote(l,d,X);if(!x||!(x.cab>0))continue;
      L.push({d,lote:l.uid,nome:l.nome||'',c:x.c||'',sis:l.sistema||'',cab:x.cab,cabop:x.cabOp||0,mn:n2(x.mn),ms:n2(x.ms),r:n2(x.custoR)||0,op:n2(x.custoOp)||0,peso:n2(x.peso)});}
    if(g.length&&g.length+L.length>2500){grupos.push(g);g=[];}g=g.concat(L);await new Promise(r=>setTimeout(r,0));}
  if(g.length)grupos.push(g);
  for(const b of grupos){const r=await fetch(U+'tratos_custos_salvar',{method:'POST',headers:H,body:JSON.stringify({p_linhas:b,p_desde:desde})});if(!r.ok)return;}
  await fetch(U+'tratos_custos_limpar',{method:'POST',headers:H,body:JSON.stringify({p_lotes:lotes,p_desde:desde})});
  /* resumo de cada lote (o mesmo "custo/cab/total" e "custo/compra" da tela do lote), para o custo inicial dos animais */
  const RS=[];for(const u of lotes){const l=G.it[u];try{const C=calcLote(l),cE=C.cabE||0;
    RS.push({lote:u,nome:l.nome||'',c:curralEm(l,fimLote(l)||hoje)||'',sis:l.sistema||'',ent:l.ent.dia,fim:fimLote(l)||'',cabE:cE,cabAt:C.cabAt||0,r:n2(C.alim),op:n2(C.op),compra:n2(C.compra),cc:cE?n2((C.alim+C.op)/cE):null,pc:cE?n2(C.compra/cE):null});}catch(e){}
    await new Promise(r=>setTimeout(r,0));}
  if(RS.length)await fetch(U+'tratos_lotes_salvar',{method:'POST',headers:H,body:JSON.stringify({p_lotes:RS})});
}catch(e){}}

/* ===================== DO SISTEMA: movimentações lançadas no sistema FJK que esperam ser lançadas aqui =====================
   Cada lançamento do sistema (venda, morte, entrada, transferência) num curral ligado ao Tratos vira um item pendente.
   Nada muda no Tratos enquanto estiver pendente: só quando você abre a linha, completa e salva no formulário do próprio Tratos. */
const SISP={lista:[],t:0,abre:null};
const SISP_U='https://jmdjoofjetjcwhpfgyiv.supabase.co/rest/v1/rpc/',SISP_K='sb_publishable_KuP1vwLUWIAqNDpDdgatxQ_fSkBxhZ1';
async function sispRpc(f,p){const r=await fetch(SISP_U+f,{method:'POST',headers:{'Content-Type':'application/json',apikey:SISP_K,Authorization:'Bearer '+SISP_K},body:JSON.stringify(p||{})});if(!r.ok)throw new Error('HTTP '+r.status);const t=await r.text();return t?JSON.parse(t):null;}
/* a venda feita no sistema gera dois avisos: o da negociação (com comprador, GTA, NF e valores) e o da baixa do lote (só cabeças). Fica só o da negociação:
   o da baixa some quando há uma venda com comprador na mesma data, fazenda e com as mesmas cabeças */
function sispDups(L){const cab=it=>(it.linhas||[]).reduce((t,x)=>t+(+x.cab||0),0),neg=L.filter(it=>it.info&&(it.info.contraparte||it.info.documento||it.info.gta));
  L.forEach(it=>{const inf=it.info||{};it._dup=(it.tipo==='Venda'||it.tipo==='Saída')&&!inf.contraparte&&!inf.documento&&!inf.gta&&neg.some(n=>n!==it&&n.data===it.data&&n.fazenda_id===it.fazenda_id&&cab(n)===cab(it));});
  /* transferência entre fazendas: a entrada da negociação (com origem e valor) já traz os animais; as entradas das operações (lote e brincos) do mesmo dia e curral são a mesma coisa */
  const dest=it=>sispNorm((it.linhas||[])[0]?.destino||(it.linhas||[])[0]?.curral||''),tn={};
  L.forEach(it=>{if(it.tipo==='Entrada'&&(it.info||{}).neg&&/^Transfer/i.test(it.operacao||'')&&!/entre fazendas/i.test(it.operacao||'')){const k=it.data+'|'+dest(it);tn[k]=(tn[k]||0)+cab(it);}});
  const us={};L.forEach(it=>{const inf=it.info||{};if(it._dup||it.tipo!=='Entrada'||inf.neg||inf.contraparte||!/transfer.*entrada/i.test(it.operacao||''))return;const k=it.data+'|'+dest(it);if(!tn[k])return;if((us[k]||0)+cab(it)<=tn[k]){us[k]=(us[k]||0)+cab(it);it._dup=true;}});
  return L.filter(it=>!it._dup);}
/* v592: pendentes do mesmo dia e do mesmo tipo (entrada, venda, morte, saída, transferência) viram um item só, somando por lote/curral (vários manejos e compras no dia = um lançamento de entrada ou saída) */
function sispJunta(L){const pend=L.filter(it=>it.status==='pendente'&&!it._grp),out=L.filter(it=>!pend.includes(it)),G=new Map();
  pend.forEach(it=>{const k=it.data+'|'+it.tipo+'|'+(it.fazenda_id||'');if(!G.has(k))G.set(k,[]);G.get(k).push(it);});
  G.forEach(arr=>{if(arr.length===1){out.push(arr[0]);return;}
    const linhas=[];arr.forEach(it=>(it.linhas||[]).forEach(x=>linhas.push({...x,_src:it.id})));
    const inf={};['contraparte','documento','gta'].forEach(c=>{const v=[...new Set(arr.map(it=>(it.info||{})[c]).filter(Boolean))];if(v.length)inf[c]=v.join(', ');});
    const g={id:'g:'+arr.map(it=>it.id).join(','),_grp:arr,tipo:arr[0].tipo,data:arr[0].data,fazenda_id:arr[0].fazenda_id,operacao:arr[0].operacao,status:'pendente',titulo:'Somado do dia ('+arr.length+' lançamentos do sistema)',info:inf,linhas,feitos:[]};
    /* linha do item somado já lançada = lançada em todos os itens de origem */
    const chave=y=>(y.curral||'')+'>'+(y.destino||'');sispLinhas(g).forEach(y=>{if(arr.every(it=>{const r=sispLinhas(it).find(z=>chave(z)===chave(y));return !r||(it.feitos||[]).some(f=>f.k===r.k);}))g.feitos.push({k:y.k});});
    out.push(g);});
  return out.sort((a,b)=>String(b.data).localeCompare(String(a.data)));}
/* marca uma linha como lançada; no item somado, marca a mesma linha (lote/curral) em cada item de origem */
async function sispMarcaK(it,k,manual){const novo=(src,kk)=>(src.feitos||[]).filter(f=>f.k!==kk).concat([{k:kk,em:new Date().toISOString(),...(manual?{manual:true}:{})}]);
  if(!it._grp){const feitos=novo(it,k),todas=sispLinhas(it).every(y=>feitos.some(f=>f.k===y.k));await sispRpc('tratos_pend_marcar',{p_id:it.id,p_status:todas?'efetivado':null,p_feitos:feitos});it.feitos=feitos;if(todas)it.status='efetivado';return todas;}
  const y=sispLinhas(it).find(z=>z.k===k),ch=z=>(z.curral||'')+'>'+(z.destino||'');
  for(const src of it._grp){const r=sispLinhas(src).find(z=>ch(z)===ch(y));if(!r)continue;const feitos=novo(src,r.k),todas=sispLinhas(src).every(z=>feitos.some(f=>f.k===z.k));await sispRpc('tratos_pend_marcar',{p_id:src.id,p_status:todas?'efetivado':null,p_feitos:feitos});src.feitos=feitos;if(todas)src.status='efetivado';}
  it.feitos=(it.feitos||[]).filter(f=>f.k!==k).concat([{k}]);const todas=sispLinhas(it).every(z=>it.feitos.some(f=>f.k===z.k));if(todas)it.status='efetivado';return todas;}
async function sispMarcaSt(it,st){for(const src of (it._grp||[it])){await sispRpc('tratos_pend_marcar',{p_id:src.id,p_status:st,p_feitos:null});src.status=st;}it.status=st;}
async function sispCarregar(){try{SISP.lista=sispJunta(sispDups((await sispRpc('tratos_pend_listar'))||[]));SISP.t=Date.now();SISP.erro=null;}catch(e){SISP.erro=String(e.message||e);}return SISP.lista;}
const sispNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ').trim();
/* linhas do item juntadas por curral (vários animais com brinco viram uma linha só) */
function sispLinhas(it){const M=new Map();(it.linhas||[]).forEach(x=>{const k=(x.curral||'')+'>'+(x.destino||'');const y=M.get(k)||{curral:x.curral||'',destino:x.destino||'',cab:0,kg:0,valor:0,carc:0,peso:0,categoria:'',cats:new Map(),causa:x.causa||'',obs:x.obs||'',brincos:[]};if(x.brinco)y.brincos.push(x.brinco);
  const c=+x.cab||0;y.cab+=c;{const ct=String(x.categoria||'').trim()||'SEM CATEGORIA';y.cats.set(ct,(y.cats.get(ct)||0)+(c||1));}   /* v589: soma as categorias (antes mostrava só a do primeiro animal para todos) */if(+x.kg>0)y.kg+=+x.kg;else if(+x.peso>0)y.kg+=(+x.peso)*c;if(+x.carc>0)y.carc+=+x.carc;if(+x.valor>0)y.valor+=+x.valor;M.set(k,y);});
  return [...M.values()].map((y,i)=>{const cs=[...y.cats.entries()].sort((a,b)=>b[1]-a[1]);y.categoria=cs.length===1&&cs[0][0]==='SEM CATEGORIA'?'':cs.length===1?cs[0][0]:cs.map(([n,q])=>`${n} (${nf(q)})`).join('\n');y.catPrinc=cs.length&&cs[0][0]!=='SEM CATEGORIA'?cs[0][0]:'';delete y.cats;return Object.assign(y,{k:i,peso:y.cab&&y.kg?Math.round(y.kg/y.cab*100)/100:0});});}
const sispBr=x=>x.brincos&&x.brincos.length?'Brincos: '+x.brincos.slice(0,60).join(', ')+(x.brincos.length>60?'…':''):'';
const sispFeito=(it,k)=>(it.feitos||[]).some(f=>f.k===k);
const sispPend=()=>SISP.lista.filter(it=>it.status==='pendente'||it.status==='excluido_no_sistema');
/* lote do Tratos que está no curral na data (o de mais cabeças) */
function sispLote(curral,dia){const C=sispNorm(curral);const L=gTodos('lote').filter(l=>!l.del&&sispNorm(curralEm(l,dia))===C&&cabPres(l,dia)>0);L.sort((a,b)=>cabPres(b,dia)-cabPres(a,dia));return L[0]||null;}
/* filtro da tela: Pendentes / Lançados / Descartados (marca um ou mais); abre só nos Pendentes */
const SISP_GR={pend:['pendente','excluido_no_sistema'],lanc:['efetivado'],desc:['descartado','cancelado']};
function tSisPend(){if(Date.now()-SISP.t>60000&&!SISP.carr){SISP.carr=1;sispCarregar().then(()=>{SISP.carr=0;if(GT&&GT.t==='sisPend')gRender();});}
  if(!SISP.fil)SISP.fil=new Set(['pend']);const stOk=new Set([...SISP.fil].flatMap(k=>SISP_GR[k]));
  const nGr=k=>SISP.lista.filter(it=>SISP_GR[k].includes(it.status)).length;
  const L=SISP.lista.filter(it=>stOk.has(it.status)),hj=hojeKey();
  const filH=`<div style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px">${[['pend','⏳ Pendentes','#b26a00'],['lanc','✅ Lançados','#1b7a2e'],['desc','🗑 Descartados','#777']].map(([k,t,c])=>{const on=SISP.fil.has(k);return `<button class="mini" data-g="sispFil" data-f="${k}" style="${on?`background:${c};color:#fff;border-color:${c}`:''}">${t} (${nGr(k)})</button>`;}).join('')}</div>`;
  const st={pendente:'⏳ Pendente',efetivado:'✅ Lançado no Tratos',descartado:'🗑 Descartado',cancelado:'✕ Excluído no sistema (nada a fazer)',excluido_no_sistema:'⚠ Excluído no sistema depois de lançado aqui: desfaça no Tratos'};
  const cor={pendente:'#b26a00',efetivado:'#1b7a2e',descartado:'#777',cancelado:'#777',excluido_no_sistema:'#b71c1c'};
  const cards=L.map(it=>{const ls=sispLinhas(it),inf=it.info||{},pend=it.status==='pendente',ic=it.tipo==='Venda'?'💲':it.tipo==='Morte'?'✝':it.tipo==='Entrada'?'📥':it.tipo==='Transferência'?'↔':'📤';
    const btL=x=>`<span style="display:inline-flex;gap:6px;flex-wrap:nowrap"><button class="mini" data-g="sispLanc" data-id="${it.id}" data-k="${x.k}" style="background:#2e7d32;color:#fff;border-color:#2e7d32;white-space:nowrap">Lançar no Tratos</button><button class="mini" data-g="sispOk" data-id="${it.id}" data-k="${x.k}" title="Já lancei por fora" style="white-space:nowrap">Marcar lançado</button>${it.tipo==='Transferência'?`<button class="mini" data-g="sispSep" data-id="${it.id}" data-k="${x.k}" title="Lança separado: saída (retirada) do lote de origem e entrada no lote de destino, sem ficar interligado" style="white-space:nowrap;background:#1565c0;color:#fff;border-color:#1565c0">Saída + entrada</button>`:''}</span>`;
    const lin=ls.map(x=>{const f=sispFeito(it,x.k),ond=it.tipo==='Transferência'?`${esc(x.curral)} → ${esc(x.destino)}`:esc(x.curral||x.destino);
      return `<tr><td><b>${ond}</b>${x.categoria?x.categoria.split('\n').map(c=>`<br><small style="white-space:nowrap">${esc(c)}</small>`).join(''):''}</td><td class="num">${nf(x.cab)}</td><td class="num">${x.kg?nf(x.kg):'—'}</td><td class="num">${x.peso?nf(x.peso,2):'—'}</td><td class="num">${x.valor?nf(x.valor,2):'—'}</td>
        <td style="white-space:nowrap">${f?'<span style="color:#1b7a2e;font-weight:700">✓ Lançado</span>':pend&&ls.length>1?btL(x):''}</td></tr>`;}).join('');
    /* um curral só: os botões ficam em cima, na linha do Descartar; vários currais: um par de botões em cada linha */
    const um=ls.length===1&&pend&&!sispFeito(it,ls[0].k);
    return `<div class="panel" style="margin:0 0 10px;border-left:5px solid ${cor[it.status]||'#999'}"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:15px">${ic} ${esc(it.tipo)} · ${dB(it.data)}</b><span style="color:${cor[it.status]};font-weight:700;font-size:12px">${st[it.status]||esc(it.status)}</span>
      ${pend?`<span style="margin-left:auto;display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${um?btL(ls[0]):''}<button class="mini danger" data-g="sispDesc" data-id="${it.id}">Descartar</button></span>`:it.status==='excluido_no_sistema'?`<button class="mini" data-g="sispCiente" data-id="${it.id}" style="margin-left:auto">Já desfiz</button>`:''}</div>
      <div class="note" style="margin:4px 0">${esc(it.titulo||it.operacao||'')}${inf.gta?` · GTA ${esc(inf.gta)}`:''}${inf.documento?` · NF ${esc(inf.documento)}`:''}${+inf.valor_liquido>0?` · valor líquido R$ ${nf(+inf.valor_liquido,2)}`:''}</div>
      <div class="tablebox"><table class="gTab"><thead><tr><th>Curral</th><th class="num">Cab.</th><th class="num">Peso total (kg)</th><th class="num">Peso médio</th><th class="num">Valor (R$)</th><th></th></tr></thead><tbody>${lin}</tbody></table></div></div>`;}).join('');
  return `${voltar('Animais')}<section class="panel"><h2>🔄 Do sistema</h2><p class="note">Vendas, mortes, entradas e transferências lançadas no sistema FJK nos currais ligados ao Tratos. <b>Nada muda aqui enquanto estiver pendente.</b> Toque em <b>Lançar no Tratos</b>: abre o formulário do Tratos já preenchido; complete o que faltar e salve.</p>
    <div style="display:flex;gap:8px;margin:6px 0 10px"><button class="mini" data-g="sispAtual">⟳ Atualizar</button>${SISP.t?`<span class="note" style="margin:auto 0">Atualizado às ${new Date(SISP.t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span>`:''}</div>
    ${SISP.erro?`<p class="avisoJa">Não foi possível buscar do sistema (${esc(SISP.erro)}). Confira a internet e toque em Atualizar.</p>`:''}
    ${filH}${cards||'<p class="note">Nenhuma movimentação do sistema neste filtro.</p>'}</section>`;}
/* abre o formulário do Tratos e vai preenchendo os campos conforme aparecem (só uma vez cada; o que você mexer fica) */
/* preço da venda do sistema no formulário do Tratos: unidade (R$/@ vivo, R$/@ morto, R$/kg, R$/cab) e valor; sem preço, vai o valor da linha */
function sispPreco(inf,x){const m=String(inf.modo_preco||'').toLowerCase(),p=+inf.preco||0;
  const u=/cabe/.test(m)?'cab':/kg/.test(m)?'kg':/@|arroba/.test(m)?(/morto|÷ ?15|carca/.test(m)||inf.abate?'arroba':'arrV'):'';
  return u&&p>0?{unid:u,preco:p}:{vLiq:x.valor||''};}
function sispPreenche(vals){const feito=new Map(),fim=Date.now()+20000;const tick=()=>{if(Date.now()>fim||!SISP.abre)return;
    Object.entries(vals).forEach(([k,v])=>{if(v==null||v==='')return;const e=$('gf_'+k);if(!e||feito.get(k)===e)return;if(feito.has(k)&&e.value!==''&&!/^0+([.,]0+)?$/.test(e.value)){feito.set(k,e);return;} /* campo redesenhado (ex.: depois de escolher a unidade do preço): preenche de novo */if(e.tagName==='SELECT'&&![...e.options].some(o=>o.value===String(v)))return;
      e.value=typeof v==='number'&&!/^(cab|tCab)$/.test(k)?v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):String(v);feito.set(k,e);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});
    setTimeout(tick,350);};setTimeout(tick,250);}
/* retrato para saber se o formulário foi salvo: quantidade de saídas, entradas e lotes + o lote usado (transferência que só mexe no lote também conta) */
const sispConta=lu=>{const n=['saida','entlote','lote'].map(t=>gTodos(t).length).join('.');let h='';if(lu&&G.it[lu]){const j=JSON.stringify(G.it[lu]);let x=0;for(let k=0;k<j.length;k++)x=(x*31+j.charCodeAt(k))|0;h=j.length+':'+x;}return n+'|'+h;};
const sispBase=l=>{if(SISP.abre&&l){SISP.abre.lu=l.uid;SISP.abre.n0=sispConta(l.uid);try{localStorage.setItem('sisp_abre',JSON.stringify(SISP.abre));}catch(_){}}};
try{const a0=JSON.parse(localStorage.getItem('sisp_abre')||'null');if(a0&&Date.now()-a0.t<30*60000)setTimeout(()=>{if(!SISP.abre)SISP.abre=a0;},0);}catch(_){}
/* entrada do sistema: no lote que está no curral de destino; sem lote lá, cria lote novo nesse curral */
function sispAbreEntrada(x,dia,inf){const l=sispLote(x.destino,dia)||sispLote(x.destino,hojeKey());
  if(l)sispBase(l);
  if(l){gIr({t:'entNova',sel:l.uid,raiz:'animais'});sispPreenche({enTipo:'compra',dia,cab:x.cab,pesoT:x.kg||'',rs:x.valor||'',obs:['Do sistema',inf.contraparte].filter(Boolean).join(' · ')});}
  else{gIr({t:'entNova',sel:'__novo',raiz:'animais'});sispPreenche({curral:x.destino,dia,cab:x.cab,peso:x.peso||'',vTotC:x.valor||'',nome:x.catPrinc||x.categoria||''});}}
function sispLancar(id,k,modo){const it=SISP.lista.find(x=>x.id===id);if(!it)return;const x=sispLinhas(it).find(y=>y.k===+k);if(!x)return;const dia=it.data,inf=it.info||{};
  SISP.abre={id,k:+k,n0:sispConta(),t:Date.now(),...(modo==='sep'?{sep:1}:{})};try{localStorage.setItem('sisp_abre',JSON.stringify(SISP.abre));}catch(_){}
  if(it.tipo==='Venda'||it.tipo==='Morte'||it.tipo==='Saída'){const l=sispLote(x.curral,dia)||sispLote(x.curral,hojeKey());if(!l){SISP.abre=null;return toast(`Nenhum lote do Tratos no curral ${x.curral} em ${dB(dia)}.`);}sispBase(l);
    if(it.tipo==='Morte'){gIr({t:'saiForm',ft:'saiForm',o:'morte',nova:1,raiz:'saidas',id:l.uid});sispPreenche({dia,cab:x.cab,causa:x.causa,obs:['Do sistema',x.obs,sispBr(x)].filter(Boolean).join(' · ')});return;}
    if(it.tipo==='Saída'){gIr({t:'transfForm',ft:'transfForm',tp:null,nova:1,raiz:'saidas',id:l.uid});sispPreenche({tDia:dia,tCab:x.cab,tPeso:x.peso||'',tObs:['Do sistema: saída para '+(x.destino||'pasto'),sispBr(x)].filter(Boolean).join(' · ')});return;}
    gIr({t:'saiForm',ft:'saiForm',o:'venda',nova:1,raiz:'saidas',id:l.uid});sispPreenche({tpV:inf.abate?'morto':'vivo',dia,cab:x.cab,pesoVT:x.kg||'',carcT:x.carc||'',...sispPreco(inf,x),obs:['Do sistema',inf.contraparte,inf.documento?'NF '+inf.documento:'',inf.gta?'GTA '+inf.gta:'',sispBr(x)].filter(Boolean).join(' · ')});return;}
  if(it.tipo==='Transferência'){const l=sispLote(x.curral,dia)||sispLote(x.curral,hojeKey());if(!l){SISP.abre=null;return toast(`Nenhum lote do Tratos no curral ${x.curral} em ${dB(dia)}.`);}sispBase(l);
    /* separado: passo 1 = saída (retirada) do lote de origem; ao salvar, abre o passo 2 = entrada no destino, como uma entrada comum */
    /* lote inteiro saindo do curral (mesmas cabeças do lote do Tratos): é só mudança de curral do lote, não transferência entre lotes */
    if(modo!=='sep'&&modo!=='transf'&&x.destino&&sispNorm(x.destino)!==sispNorm(x.curral)&&Math.round(cabPres(l,dia))===Math.round(x.cab)&&lotesNoCur(curralEm(l,dia),dia).length===1){
      gIr({t:'mudCur',ori:l&&curralEm(l,dia)||x.curral,raiz:'animais'});sispPreenche({mcD:x.destino,mcDia:dia,mcObs:['Do sistema: lote inteiro de '+x.curral+' para '+x.destino,sispBr(x)].filter(Boolean).join(' · ')});toast('Lote inteiro: lançando como mudança de curral ('+x.curral+' → '+x.destino+').');return;}
    if(modo==='sep'){gIr({t:'transfForm',ft:'transfForm',tp:null,nova:1,raiz:'saidas',id:l.uid});sispPreenche({tTipo:'ret',tDia:dia,tCab:x.cab,tPesoT:x.kg||'',tObs:[`Do sistema: saída de ${x.curral} (entrada em ${x.destino} lançada à parte)`,sispBr(x)].filter(Boolean).join(' · ')});toast('Passo 1 de 2: saída do lote de origem. Ao salvar, abre a entrada em '+x.destino+'.');return;}
    gIr({t:'transfForm',ft:'transfForm',tp:null,nova:1,raiz:'saidas',id:l.uid});sispPreenche({tDia:dia,tCab:x.cab,tPesoT:x.kg||'',tObs:[`Do sistema: ${x.curral} → ${x.destino}`,sispBr(x)].filter(Boolean).join(' · ')});toast('Escolha o tipo de transferência e o lote de destino ('+x.destino+').');return;}
  sispAbreEntrada(x,dia,inf);}
/* salvou no formulário (apareceu lançamento novo e saiu do formulário): marca a linha como lançada */
async function sispVerifica(){const a=SISP.abre;if(!a)return;if(Date.now()-a.t>30*60000){SISP.abre=null;try{localStorage.removeItem('sisp_abre');}catch(_){}return;}
  if(!['saiSel','saiForm','transfForm','entNova','loteForm'].includes(GT&&GT.t)&&!SISP.lista.length)return;
  if(sispConta(a.lu)!==a.n0&&!['saiSel','saiForm','transfForm','entNova','loteForm'].includes(GT&&GT.t)){SISP.abre=null;try{localStorage.removeItem('sisp_abre');}catch(_){}const it=SISP.lista.find(x=>x.id===a.id);if(!it)return;
    /* transferência separada: salvou a saída (passo 1) -> abre a entrada no destino (passo 2); só marca como lançada depois da entrada */
    if(a.sep===1){const x=sispLinhas(it).find(y=>y.k===a.k);if(x){SISP.abre={id:a.id,k:a.k,n0:sispConta(),t:Date.now(),sep:2};try{localStorage.setItem('sisp_abre',JSON.stringify(SISP.abre));}catch(_){}toast('Saída salva. Passo 2 de 2: entrada em '+x.destino+'.');sispAbreEntrada(x,it.data,it.info||{});return;}}
    try{const todas=await sispMarcaK(it,a.k,false);toast(todas?'Lançado no Tratos: item do sistema concluído.':'Linha lançada no Tratos.');if(GT&&GT.t==='sisPend')gRender();}catch(e){toast('Lançado aqui, mas não consegui avisar o sistema: '+e.message);}}}
async function sispAcao(a,b){const id=b.dataset.id,it=SISP.lista.find(x=>x.id===id);
  if(a==='sispAtual'){await sispCarregar();return gRender();}
  if(a==='sispFil'){const f=b.dataset.f;if(!SISP.fil)SISP.fil=new Set(['pend']);if(SISP.fil.has(f)){if(SISP.fil.size>1)SISP.fil.delete(f);}else SISP.fil.add(f);return gRender();}
  if(a==='sispLanc')return sispLancar(id,b.dataset.k);
  if(a==='sispSep')return sispLancar(id,b.dataset.k,'sep');
  if(!it)return;
  if(a==='sispOk'){if(!await perg('Marcar como já lançado?','Esta linha fica marcada como já lançada no Tratos. Nada é lançado aqui.','Marcar lançado','Voltar',true))return;await sispMarcaK(it,+b.dataset.k,true);return gRender();}
  if(a==='sispDesc'){if(!await perg('Descartar este item?','Nada será lançado no Tratos.','Descartar','Voltar'))return;await sispMarcaSt(it,'descartado');return gRender();}
  if(a==='sispCiente'){if(!confirm('Confirma que já desfez no Tratos o que tinha sido lançado?'))return;await sispMarcaSt(it,'cancelado');return gRender();}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-g^="sisp"]');if(!b||!$('gBox')||!$('gBox').contains(b))return;e.stopImmediatePropagation();e.preventDefault();sispAcao(b.dataset.g,b).catch(er=>toast('Erro: '+er.message));},true);
setInterval(()=>{try{sispVerifica();}catch(_){}},1500);
setTimeout(()=>sispCarregar().then(()=>{if(GT&&GT.t==='animais')gRender();}),6000);setInterval(()=>sispCarregar().then(()=>{if(GT&&(GT.t==='animais'||GT.t==='sisPend'))gRender();}),5*60000);
