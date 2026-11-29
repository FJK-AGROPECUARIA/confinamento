/* =====================================================================
   USUÁRIOS (Gestão › Configurações › Usuários)
   Cada aparelho (código S.aparelho, identificado no 1º acesso com tipo e nome) só vê
   os menus da tela inicial que forem liberados: Operacional, Visualizar, Relatórios do dia, Gestão.
   - Aparelhos que já usavam o app antes desta versão continuam com tudo liberado.
   - Aparelho novo entra sem nenhum menu ("Aguardando liberação") até alguém liberar aqui.
   A liberação fica na nuvem no item 'acc-<código>' (tipo 'acesso').
   ===================================================================== */
(function(){
const CORTE=window.USU_CORTE||Date.UTC(2026,10,29,19,45);           // quem foi identificado antes disso já usava o app
const MENUS=[['exec','🚜 Operacional','btnModoExec'],['ver','👁 Visualizar','btnModoVer'],['rel','📤 Relatórios do dia','btnRelDia'],['gest','📊 Gestão','btnModoGest']];
const TUDO={exec:true,ver:true,rel:true,gest:true},NADA={exec:false,ver:false,rel:false,gest:false};
const LEG='trLegado';
const ehLegado=()=>{try{return localStorage.getItem(LEG)==='1'}catch(e){return false}};
/* aparelho que já tinha dados neste celular antes desta versão = já usava o app */
try{if(localStorage.getItem(LEG)===null){const tinha=(typeof G!=='undefined'&&G&&G.it&&Object.keys(G.it).length>0)||(typeof S!=='undefined'&&S&&S.apInfo&&S.apInfo.pessoa&&(S.apInfo.desde||0)<CORTE);localStorage.setItem(LEG,tinha?'1':'0')}}catch(e){}

const itAcc=c=>{const x=G.it['acc-'+c];return x&&!x.del?x:null};
const itAp=c=>{const x=G.it['ap-'+c];return x&&!x.del?x:null};
function acessoDe(c){const a=itAcc(c);if(a&&a.menus)return Object.assign({},NADA,a.menus);
  if(typeof S!=='undefined'&&S&&c===S.aparelho&&ehLegado())return Object.assign({},TUDO);
  const ap=itAp(c);if(ap&&(ap.desde||0)<CORTE)return Object.assign({},TUDO);
  if(typeof S!=='undefined'&&S&&c===S.aparelho&&S.apInfo&&(S.apInfo.desde||0)<CORTE)return Object.assign({},TUDO);
  return Object.assign({},NADA);}
const meuAcesso=()=>(typeof S!=='undefined'&&S&&S.aparelho)?acessoDe(S.aparelho):Object.assign({},NADA);
window.usuAcesso=meuAcesso;

/* tela inicial: só os menus liberados; sem nenhum, mostra "Aguardando liberação" */
function aplicar(){try{const ac=meuAcesso(),ini=document.getElementById('inicio');if(!ini)return;
  MENUS.forEach(([k,,id])=>{const b=document.getElementById(id);if(b)b.hidden=!ac[k]});
  const algum=MENUS.some(([k])=>ac[k]);let box=document.getElementById('usuSemAcesso');
  const ident=S&&S.apInfo&&S.apInfo.pessoa;
  if(!algum&&ident){if(!box){box=document.createElement('div');box.id='usuSemAcesso';box.style.cssText='background:#fff4e5;border:2px solid #f0b46a;color:#8a4b00;border-radius:14px;padding:16px;text-align:center;display:flex;flex-direction:column;gap:8px;width:100%;box-sizing:border-box';ini.appendChild(box)}
    box.innerHTML=`<b style="font-size:1.15rem">🔒 Aguardando liberação do acesso</b><span>Este aparelho (${esc(S.apInfo.tipo||'')} · ${esc(S.apInfo.pessoa)}) ainda não foi liberado. Peça ao responsável para liberar em Gestão › Configurações › Usuários.</span><button type="button" data-u="verAcesso" style="padding:12px;border-radius:12px">⟳ Verificar de novo</button>`}
  else if(box)box.remove();
  /* se perdeu o acesso ao menu em que está, volta para o início */
  if(!document.body.classList.contains('naInicio')){const b=document.body.classList;const m=b.contains('somenteVer')?'ver':b.contains('modoGest')?'gest':b.contains('modoTrato')?'exec':null;if(m&&!ac[m]&&typeof voltarInicio==='function')voltarInicio()}
}catch(e){}}
window.usuAplicar=aplicar;
/* aparelho excluído em Usuários: esquece a identificação e pergunta de novo (fica aguardando aprovação) */
function verExcluido(){try{if(!S||!S.aparelho||!S.apInfo||!S.apInfo.pessoa||typeof G==='undefined'||!G||!G.it)return;const o=G.it['ap-'+S.aparelho];
  if(!(o&&o.del&&o.excl&&o.excl>(S.apInfo.desde||0)))return;S.apInfo=null;try{localStorage.setItem(LEG,'0')}catch(e){}if(typeof save==='function')save();
  if(typeof voltarInicio==='function'&&!document.body.classList.contains('naInicio'))voltarInicio();aplicar();if(typeof perguntarAparelho==='function')perguntarAparelho();}catch(e){}}
window.usuVerExcluido=verExcluido;

/* bloqueia a entrada por um menu não liberado (mesmo que alguém chame direto) */
const pedirOrig=window.pedirSenha;
if(typeof pedirOrig==='function')window.pedirSenha=function(m){const k=m==='trato'?'exec':m;const ac=meuAcesso();
  if(k in ac&&!ac[k]){toast('Este aparelho não tem acesso a este menu');return}if(k==='rel')logAc('rel');return pedirOrig.apply(this,arguments)};

/* ---------- tela de configuração ---------- */
function lista(){const cods=new Set();Object.values(G.it).forEach(x=>{if(!x||x.del)return;if(x.tipo==='aparelho'&&x.aparelho)cods.add(x.aparelho);if(x.tipo==='acesso'&&x.aparelho)cods.add(x.aparelho)});
  if(S&&S.aparelho&&S.apInfo&&S.apInfo.pessoa)cods.add(S.aparelho);
  return [...cods].map(c=>{const ap=itAp(c)||{},meu=S&&c===S.aparelho;const ac=acessoDe(c);return {c,meu,pessoa:ap.pessoa||(meu&&S.apInfo?S.apInfo.pessoa:'')||'(sem nome)',tipo:ap.tipoAp||(meu&&S.apInfo?S.apInfo.tipo:'')||'',desde:ap.desde||(meu&&S.apInfo?S.apInfo.desde:0),ac,pend:!MENUS.some(([k])=>ac[k])}})
    .sort((a,b)=>String(a.pessoa).localeCompare(String(b.pessoa),'pt-BR')||String(a.c).localeCompare(String(b.c)))}
const dt=ms=>{if(!ms)return '—';const d=new Date(ms);return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear()};
/* histórico de acesso: cada aparelho guarda os 30 últimos acessos no item 'log-<código>' */
(function(){if(document.getElementById('usuHEst'))return;const st=document.createElement('style');st.id='usuHEst';st.textContent=`.usuHFundo{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px}
.usuHCx{background:var(--card,#fff);border-radius:16px;width:100%;max-width:440px;max-height:86vh;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.35);overflow:hidden}
.usuHCab{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:14px 16px;border-bottom:1px solid #e3e8ec}.usuHCab b{display:block;font-size:1.05rem;color:#2e6b2f}.usuHCab small{color:#5c6770}
.usuHX{background:#d32f2f!important;color:#fff!important;border:0!important;border-radius:10px!important;width:38px;height:38px;min-height:0!important;padding:0!important;font-size:1.1rem!important;font-weight:800;flex:none}
.usuHLst{overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:4px 16px 12px}.usuHDia{border-top:1px solid #e3e8ec}.usuHDia:first-child{border-top:0}.usuHDia summary{list-style:none;cursor:pointer;display:flex;align-items:baseline;gap:8px;padding:10px 0}.usuHDia summary::-webkit-details-marker{display:none}
.usuHDia summary::before{content:'▸';color:#5c6770;width:12px}.usuHDia[open] summary::before{content:'▾'}.usuHDia summary small{color:#5c6770}.usuHDia summary em{margin-left:auto;font-style:normal;font-size:.8rem;background:#e8f1e8;color:#2e6b2f;border-radius:99px;padding:1px 9px;font-weight:700}
.usuHDia>div{display:flex;gap:14px;padding:7px 0 7px 20px;border-top:1px solid #f0f2f4}.usuHDia>div:last-child{padding-bottom:10px}
.usuHLst span{color:#5c6770;min-width:44px;font-variant-numeric:tabular-nums}.usuHDia>div>i{font-style:normal;width:20px;flex:none}.usuHDia>div>b{font-weight:600;word-break:break-word}.usuHDia>div.tp-viu>b{font-weight:400;color:#33475b}.usuHAv{display:block;padding:8px 0;color:#b26a00!important}
.usuHFil{display:flex;gap:6px;flex-wrap:wrap;padding:8px 16px;border-bottom:1px solid #e3e8ec}.usuHFil button{padding:4px 10px!important;min-height:0!important;font-size:.8rem!important;border-radius:99px!important;border:1.5px solid #b9c4cc!important;background:#fff!important;color:#33475b!important;font-weight:700}.usuHFil button.on{background:#2e6b2f!important;border-color:#2e6b2f!important;color:#fff!important}.usuHLst i{display:block;padding:14px 0;color:#5c6770}`;document.head.appendChild(st)})();
const LOG_NM={app:'Abriu o app',exec:'Operacional',ver:'Visualizar',rel:'Relatórios do dia',gest:'Gestão'};
function logAc(m){try{if(!S||!S.apInfo||!S.apInfo.pessoa||typeof gPut!=='function'||typeof G==='undefined'||!G||!G.it)return false;
  const uid='log-'+S.aparelho,o=G.it[uid]||{},h=Array.isArray(o.h)?o.h.slice():[],ag=Date.now();
  if(h[0]&&h[0].m===m&&ag-h[0].t<10*60e3)return true;h.unshift({t:ag,m});
  gPut({uid,tipo:'acessolog',aparelho:S.aparelho,pessoa:S.apInfo.pessoa,h:h.slice(0,30),del:0});logQ('acesso',m==='app'?'Abriu o app':'Entrou em '+(LOG_NM[m]||m));return true}catch(e){return false}}
let logApp=false,modoAnt=null;
function vigiaAcesso(){if(!logApp)logApp=logAc('app');const b=document.body.classList;
  const m=b.contains('naInicio')?null:b.contains('somenteVer')?'ver':b.contains('modoGest')?'gest':b.contains('modoTrato')?'exec':null;
  if(m&&m!==modoAnt)logAc(m);modoAnt=m;}
const dh=ms=>{const d=new Date(ms);return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
/* agrupa por dia: cada dia fica minimizado; toque no dia para abrir */
const DSEM=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const TP_ICO={acesso:'🔑',viu:'👁',alterou:'✏️'};
function porDia(h){const g=[];h.forEach(x=>{const d=new Date(x.t),k=d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();let u=g[g.length-1];if(!u||u.k!==k){u={k,d,l:[]};g.push(u)}u.l.push(x)});
  const hm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  return g.map(u=>{const na=u.l.filter(x=>x.tp==='alterou').length;return `<details class="usuHDia"><summary><b>${String(u.d.getDate()).padStart(2,'0')}/${String(u.d.getMonth()+1).padStart(2,'0')}/${u.d.getFullYear()}</b><small>${DSEM[u.d.getDay()]}</small><em>${u.l.length} registro${u.l.length===1?'':'s'}${na?` · ${na} alteraç${na===1?'ão':'ões'}`:''}</em></summary>${u.l.map(x=>`<div class="tp-${esc(x.tp||'')}"><span>${hm(x.t)}</span><i>${TP_ICO[x.tp]||'•'}</i><b>${esc(x.o||'')}</b></div>`).join('')}</details>`}).join('')}
function abrirHist(c){const u=lista().find(x=>x.c===c)||{pessoa:'',tipo:''};let itens=null,filtro='tudo';
  const f=document.createElement('div');f.className='usuHFundo';const ovAnt=document.body.style.overflow;document.body.style.overflow='hidden';
  f.innerHTML=`<div class="usuHCx"><div class="usuHCab"><div><b>🕘 Histórico</b><small>${esc(u.pessoa||'')} · ${esc(u.tipo||'Aparelho')} · ${esc(c)} · últimos ${LOG_DIAS} dias</small></div><button type="button" class="usuHX" aria-label="Fechar">✕</button></div>
    <div class="usuHFil"><button type="button" data-hf="tudo" class="on">Tudo</button><button type="button" data-hf="alterou">✏️ Alterações</button><button type="button" data-hf="viu">👁 Telas vistas</button><button type="button" data-hf="acesso">🔑 Acessos</button></div>
    <div class="usuHLst"><i>Carregando o histórico…</i></div></div>`;
  const lst=f.querySelector('.usuHLst');
  const pinta=()=>{if(!itens)return;const h=filtro==='tudo'?itens:itens.filter(x=>x.tp===filtro);lst.innerHTML=h.length?porDia(h):'<i>Nenhum registro neste período.</i>';};
  const fechar=()=>{f.remove();document.body.style.overflow=ovAnt};
  f.addEventListener('click',e=>{if(e.target===f||e.target.closest('.usuHX')){fechar();return}const b=e.target.closest('[data-hf]');if(b){filtro=b.dataset.hf;f.querySelectorAll('[data-hf]').forEach(x=>x.classList.toggle('on',x===b));pinta();}});
  document.body.appendChild(f);
  (async()=>{try{if(S&&c===S.aparelho)await logEnviar();const r=await fetch(apiUrl()+'?acao=log&ap='+encodeURIComponent(c),{cache:'no-store'});const j=await r.json();if(!j||!j.ok)throw new Error((j&&j.erro)||'erro');
      itens=(j.itens||[]).slice();if(S&&c===S.aparelho)LOGQ.forEach(x=>itens.push(x));itens.sort((a,b)=>b.t-a.t);pinta();}
    catch(e){const o=G.it['log-'+c];itens=(o&&Array.isArray(o.h)?o.h:[]).map(x=>({t:x.t,tp:'acesso',o:x.m==='app'?'Abriu o app':'Entrou em '+(LOG_NM[x.m]||x.m)}));pinta();
      lst.insertAdjacentHTML('afterbegin','<i class="usuHAv">Sem conexão com a nuvem: mostrando só os acessos guardados no aparelho.</i>');}})();}

/* ---------- log de ações: o que o aparelho viu e alterou. Fica numa fila no aparelho e sobe para a aba "Log de ações" da planilha
   (não entra nos dados que os outros aparelhos baixam nem no backup). A nuvem guarda 30 dias. ---------- */
const LOG_DIAS=30,LOGK='trLogQ';let LOGQ=[];try{LOGQ=JSON.parse(localStorage.getItem(LOGK)||'[]')||[]}catch(e){LOGQ=[]}
const logSalva=()=>{try{localStorage.setItem(LOGK,JSON.stringify(LOGQ.slice(-3000)))}catch(e){}};
function logQ(tp,o){try{if(!S||!S.aparelho)return;o=String(o||'').replace(/\s+/g,' ').trim().slice(0,1000);if(!o)return;const ult=LOGQ[LOGQ.length-1];
  if(ult&&ult.tp===tp&&ult.o===o&&Date.now()-ult.t<5000)return;LOGQ.push({t:Date.now(),tp,o});if(LOGQ.length>3000)LOGQ=LOGQ.slice(-3000);logSalva()}catch(e){}}
window.usuLog=logQ;
let logEnv=false;
async function logEnviar(){if(logEnv||!LOGQ.length||!navigator.onLine||typeof postApi!=='function')return;logEnv=true;
  try{const lote=LOGQ.slice(0,500);await postApi({acao:'logAdd',ap:S.aparelho,pessoa:(S.apInfo&&S.apInfo.pessoa)||'',itens:lote});
    const ult=lote[lote.length-1];const k=LOGQ.indexOf(ult);LOGQ=LOGQ.slice(k+1);logSalva();}catch(e){}finally{logEnv=false}}
setInterval(logEnviar,30000);window.addEventListener('online',()=>setTimeout(logEnviar,3000));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')logEnviar()});

/* telas vistas: o caminho da barrinha verde (Gestão › Lotes › …) */
let telaAnt='';
function vigiaTela(){try{if(document.body.classList.contains('naInicio')){telaAnt='';return}const p=typeof window.menuCaminhoTxt==='function'?window.menuCaminhoTxt():'';
  const v=document.body.classList.contains('somenteVer')?'Visualizar › '+p:p;if(v&&v!==telaAnt){telaAnt=v;logQ('viu',v)}}catch(e){}}

/* alterações da Gestão (tudo que passa pelo gPut): o que foi incluído, alterado ou excluído, com os campos que mudaram */
const TIPO_NM={insumo:'Insumo',racao:'Ração',lote:'Lote',carga:'Batida',leitura:'Leitura de cocho',currais:'Currais',prevdia:'Previsto por dia',config:'Configurações',cfgBalanca:'Config. balança',prevNTr:'Tratos por curral',tratosCad:'Tratos cadastrados',acesso:'Acesso de usuário',aparelho:'Aparelho'};
const vStr=v=>{if(v==null||v==='')return '—';if(typeof v==='object'){const j=JSON.stringify(v);return j.length>80?j.slice(0,77)+'…':j}const t=String(v);return t.length>60?t.slice(0,57)+'…':t};
const NAO=new Set(['ts','uid','tsOrd','por','excl']);
function descreve(x,old){const nm=TIPO_NM[x.tipo]||x.tipo||'Registro',ident=x.nome||x.curral||x.lote||x.apelido||x.pessoa||x.aparelho||'';
  if(x.del&&(!old||!old.del))return `Excluiu ${nm}${ident?' '+vStr(ident):''}`;
  if(!old||old.del){const cs=Object.keys(x).filter(k=>!NAO.has(k)&&k!=='tipo'&&k!=='del'&&x[k]!==''&&x[k]!=null).slice(0,8).map(k=>k+': '+vStr(x[k]));return `Incluiu ${nm}${ident?' '+vStr(ident):''}${cs.length?' — '+cs.join(' · '):''}`}
  const ks=[...new Set([...Object.keys(x),...Object.keys(old)])].filter(k=>!NAO.has(k)&&JSON.stringify(x[k])!==JSON.stringify(old[k]));if(!ks.length)return '';
  return `Alterou ${nm}${ident?' '+vStr(ident):''} — `+ks.slice(0,10).map(k=>`${k}: ${vStr(old[k])} → ${vStr(x[k])}`).join(' · ')}
if(typeof window.gPut==='function'){const gPutOrig=window.gPut;window.gPut=function(x){let d='';try{if(x&&x.uid&&!/^log-/.test(x.uid)&&x.tipo!=='acessolog'){const old=G.it[x.uid];d=descreve(x,old?JSON.parse(JSON.stringify(old)):null)}}catch(e){}
  const r=gPutOrig.apply(this,arguments);if(d)logQ('alterou',d);return r}}

/* tratos (manual e automação): registro novo, apagado ou editado neste aparelho */
let histSnap=null;const sigH=r=>[r.curral,r.trato,r.dia,r.forn,r.prev].join('|');
function vigiaHist(){try{if(typeof HIST==='undefined'||!S||!S.aparelho)return;const m=new Map();HIST.forEach(r=>{if(r&&r.uid)m.set(r.uid,r)});
  if(!histSnap){if(!HIST.length&&performance.now()<20000)return;histSnap=new Map([...m].map(([k,r])=>[k,sigH(r)]));return}
  const meu=u=>String(u).startsWith(S.aparelho+'-'),ed=new Set(S.editarNuvem||[]),ap=new Set(S.apagarNuvem||[]);
  m.forEach((r,u)=>{const a=histSnap.get(u),sg=sigH(r);if(a===undefined){if(meu(u))logQ('alterou',`Trato ${r.trato} · ${r.curral} · ${r.dia||''} · previsto ${r.prev??'—'} kg · fornecido ${r.forn??'—'} kg${r.origem&&r.origem!=='manual'?' ('+String(r.origem).replace('_',' ')+')':''}`)}
    else if(a!==sg&&(meu(u)||ed.has(u))){const p=a.split('|');logQ('alterou',`Editou trato ${r.trato} · ${r.curral} · ${r.dia||''} — fornecido ${p[3]} → ${r.forn} kg${p[4]!==String(r.prev)?` · previsto ${p[4]} → ${r.prev} kg`:''}`)}});
  histSnap.forEach((sg,u)=>{if(!m.has(u)&&(meu(u)||ap.has(u))){const p=sg.split('|');logQ('alterou',`Apagou trato ${p[1]} · ${p[0]} · ${p[2]} (${p[3]} kg)`)}});
  histSnap=new Map([...m].map(([k,r])=>[k,sigH(r)]))}catch(e){}}

/* previsto: só a mudança feita neste aparelho (S.prevPend), curral por curral */
let prevSnap=null;
function vigiaPrev(){try{if(!S||!S.prev)return;const j=JSON.stringify(S.prev);if(prevSnap===null||!S.prevPend){prevSnap=j;return}if(j===prevSnap)return;
  const a=JSON.parse(prevSnap),b=S.prev,mud=[];Object.keys(Object.assign({},a,b)).forEach(t=>{const x=a[t]||{},y=b[t]||{};Object.keys(Object.assign({},x,y)).forEach(c=>{if(x[c]!==y[c])mud.push(`T${t} ${c}: ${x[c]??'—'} → ${y[c]??'—'} kg`)})});
  if(mud.length)logQ('alterou','Previsto — '+mud.slice(0,15).join(' · ')+(mud.length>15?` (+${mud.length-15})`:''));prevSnap=j}catch(e){}}
window.usuPendentes=()=>{try{return lista().filter(u=>u.pend).length}catch(e){return 0}};
window.usuCfgHTML=function(){const L=lista();
  const chip=(u,k,t)=>`<button type="button" data-u="tg" data-c="${esc(u.c)}" data-k="${k}" class="usuChip${u.ac[k]?' on':''}">${u.ac[k]?'✓ ':''}${t}</button>`;
  return `<section class="panel gCfgP"><h2>👤 Usuários</h2>
    <style>.usuLst{border:1px solid #dfe5ea;border-radius:12px;overflow:hidden}.usuLin{padding:8px 10px;border-top:1px solid #e6ebef;display:flex;flex-direction:column;gap:6px}.usuLin:first-child{border-top:0}.usuLin.pend{background:#fff4e5}
      .usuTop{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.usuTop b{font-size:1rem}.usuTop small{color:#5c6770}.usuPend{background:#f0b46a;color:#5a3000;border-radius:99px;padding:1px 8px;font-size:.75rem;font-weight:800}
      .usuBts{display:flex;gap:5px;flex-wrap:wrap;align-items:center}.usuChip{padding:4px 9px!important;min-height:0!important;font-size:.82rem!important;border-radius:99px!important;border:1.5px solid #b9c4cc!important;background:#fff!important;color:#33424d!important;font-weight:700}
      .usuChip.on{background:#2e6b2f!important;border-color:#2e6b2f!important;color:#fff!important}.usuMini{padding:4px 9px!important;min-height:0!important;font-size:.8rem!important;border-radius:8px!important;font-weight:800}
      .usuMini.ok{background:#1565c0!important;border-color:#1565c0!important;color:#fff!important}.usuMini.no{background:#c62828!important;border-color:#c62828!important;color:#fff!important}.usuMini.hs{background:#fff!important;border:1.5px solid #5c6770!important;color:#33475b!important}.usuMini.hs.on{background:#33475b!important;color:#fff!important}.usuMini.exc{margin-left:auto;background:#fff!important;border:1.5px solid #c62828!important;color:#c62828!important}</style>
    <p class="note">Cada aparelho é identificado no primeiro acesso (tipo e nome). Aparelho novo fica <b>aguardando aprovação</b>, sem nenhum menu, até ser liberado aqui. Toque no menu para liberar ou tirar (verde = liberado). Excluir tira o aparelho da lista: a pessoa terá de se identificar de novo e esperar nova aprovação.</p>
    ${L.length?`<div class="usuLst">${L.map(u=>`<div class="usuLin${u.pend?' pend':''}">
      <div class="usuTop" data-u="hist" data-c="${esc(u.c)}" style="cursor:pointer"><b>${esc(u.pessoa)}</b>${u.pend?'<span class="usuPend">Aguardando aprovação</span>':''}<small>${esc(u.tipo||'Aparelho')} · ${esc(u.c)} · desde ${dt(u.desde)}${u.meu?' · <b>este aparelho</b>':''}</small></div>
      <div class="usuBts">${chip(u,'exec','Operacional')}${chip(u,'ver','Visualizar')}${chip(u,'rel','Relatórios do dia')}${chip(u,'gest','Gestão')}
        <button type="button" class="usuMini hs" data-u="hist" data-c="${esc(u.c)}">🕘 Histórico</button><button type="button" class="usuMini ok" data-u="todos" data-c="${esc(u.c)}">✓ Todos</button><button type="button" class="usuMini no" data-u="nenhum" data-c="${esc(u.c)}">✕ Nenhum</button>${u.meu?'':`<button type="button" class="usuMini exc" data-u="excluir" data-c="${esc(u.c)}">🗑 Excluir</button>`}</div></div>`).join('')}</div>`:'<p class="note">Nenhum aparelho identificado ainda.</p>'}</section>`};
function grava(c,menus){const old=G.it['acc-'+c]||{};gPut(Object.assign({},old,{uid:'acc-'+c,tipo:'acesso',aparelho:c,menus,por:(S&&S.apInfo&&S.apInfo.pessoa)||'',del:0}));
  try{gRenderManter()}catch(e){try{gRender()}catch(e2){}}aplicar()}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-u]');if(!b)return;const a=b.dataset.u;
  if(a==='verAcesso'){toast('Verificando…');try{await gSync(true)}catch(x){}aplicar();if(!MENUS.some(([k])=>meuAcesso()[k]))toast('Ainda não liberado');return}
  const c=b.dataset.c,ac=acessoDe(c);
  if(a==='hist'){abrirHist(c);return}
  if(a==='tg'){const k=b.dataset.k;ac[k]=!ac[k];
    if(S&&c===S.aparelho&&k==='gest'&&!ac[k]){toast('Não dá para tirar a Gestão do próprio aparelho por aqui');return}
    grava(c,ac);return}
  if(a==='todos'){grava(c,Object.assign({},TUDO));return}
  if(a==='excluir'){if(S&&c===S.aparelho){toast('Não dá para excluir o próprio aparelho');return}const u=lista().find(x=>x.c===c);
    const ok=typeof confirmaVermelho==='function'?await confirmaVermelho('Excluir este aparelho?',`${u?u.pessoa:''} · ${u?u.tipo:''} · ${c}\n\nO aparelho sai da lista e perde o acesso. Para voltar, a pessoa terá de se identificar de novo e aguardar nova aprovação.`,'Excluir','Cancelar'):false;if(ok!==true)return;
    const ag=Date.now();['ap-','acc-'].forEach(pf=>{const o=G.it[pf+c];if(o)gPut(Object.assign({},o,{del:1,excl:ag}));else if(pf==='ap-')gPut({uid:'ap-'+c,tipo:'aparelho',aparelho:c,del:1,excl:ag});});
    try{gRenderManter()}catch(e){try{gRender()}catch(e2){}}return}
  if(a==='nenhum'){if(S&&c===S.aparelho){toast('Não dá para tirar o acesso do próprio aparelho');return}grava(c,Object.assign({},NADA));return}
});

/* aplica ao abrir, ao identificar e sempre que a nuvem trouxer novidade */
setTimeout(aplicar,300);setInterval(()=>{verExcluido();aplicar();vigiaAcesso();vigiaTela();vigiaHist();vigiaPrev();},3000);
})();
