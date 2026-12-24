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
/* v520: só tem acesso o aparelho cadastrado e liberado em Usuários (sem a regra antiga de quem já usava o app) */
function acessoDe(c){const o=G.it['ap-'+c];if(o&&o.del)return Object.assign({},NADA);const a=itAcc(c);if(a&&a.menus)return Object.assign({},NADA,a.menus);
  return Object.assign({},NADA);}
const meuAcesso=()=>(typeof S!=='undefined'&&S&&S.aparelho)?acessoDe(S.aparelho):Object.assign({},NADA);
window.usuAcesso=meuAcesso;

/* tela inicial: só os menus liberados; sem nenhum, mostra "Aguardando liberação" */
function aplicar(){try{const ac=meuAcesso(),ini=document.getElementById('inicio');if(!ini)return;
  MENUS.forEach(([k,,id])=>{const b=document.getElementById(id);if(b)b.hidden=!ac[k]});
  const algum=MENUS.some(([k])=>ac[k]);let box=document.getElementById('usuSemAcesso');
  const ident=S&&S.apInfo&&S.apInfo.pessoa;
  if(!algum&&ident){if(!box){box=document.createElement('div');box.id='usuSemAcesso';box.style.cssText='background:#fff4e5;border:2px solid #f0b46a;color:#8a4b00;border-radius:14px;padding:16px;text-align:center;display:flex;flex-direction:column;gap:8px;width:100%;box-sizing:border-box';ini.appendChild(box)}
    box.innerHTML=`<b style="font-size:1.15rem">🔒 Aguardando liberação do acesso</b><span>Este aparelho (${esc(S.apInfo.tipo||'')} · ${esc(S.apInfo.pessoa)}) ainda não foi liberado. Peça ao responsável para liberar em Gestão › Configurações › Usuários.</span><button type="button" data-u="verAcesso" style="padding:12px;border-radius:12px"><svg class="icRec" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M20 3.5v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg> Verificar de novo</button><button type="button" data-u="solNovo" style="padding:12px;border-radius:12px;background:#2e7d32;color:#fff;border:0;font-weight:700">📨 Solicitar acesso de novo</button>`}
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
/* gravações automáticas do sistema (não são ação da pessoa): ficam fora do log */
const LOG_IGN=new Set(['acessolog','ultponto','tomado','prevdia','diag','diagc','retroBk','regraleit']);
const NAO=new Set(['ts','uid','tsOrd','por','excl']);
function descreve(x,old){const nm=TIPO_NM[x.tipo]||x.tipo||'Registro',ident=x.nome||x.curral||x.lote||x.apelido||x.pessoa||x.aparelho||'';
  if(x.del&&(!old||!old.del))return `Excluiu ${nm}${ident?' '+vStr(ident):''}`;
  if(!old||old.del){const cs=Object.keys(x).filter(k=>!NAO.has(k)&&k!=='tipo'&&k!=='del'&&x[k]!==''&&x[k]!=null).slice(0,8).map(k=>k+': '+vStr(x[k]));return `Incluiu ${nm}${ident?' '+vStr(ident):''}${cs.length?' — '+cs.join(' · '):''}`}
  const ks=[...new Set([...Object.keys(x),...Object.keys(old)])].filter(k=>!NAO.has(k)&&JSON.stringify(x[k])!==JSON.stringify(old[k]));if(!ks.length)return '';
  return `Alterou ${nm}${ident?' '+vStr(ident):''} — `+ks.slice(0,10).map(k=>`${k}: ${vStr(old[k])} → ${vStr(x[k])}`).join(' · ')}
if(typeof window.gPut==='function'){const gPutOrig=window.gPut;window.gPut=function(x){let d='';try{if(x&&x.uid&&!/^log-/.test(x.uid)&&!LOG_IGN.has(x.tipo)){const old=G.it[x.uid];d=descreve(x,old?JSON.parse(JSON.stringify(old)):null)}}catch(e){}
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
/* Usuários em tabela (padrão do app Funcionários): nome + uma coluna por menu; ✏️ Editar libera os quadrados; tocar no nome abre Todos/Nenhum/Excluir */
const UT={ed:false,ord:{k:'nome',d:1},noms:null,tipos:null,sits:null};
/* v517: filtros de Usuários (Nome, Tipo de aparelho, Situação), padrão do app Funcionários */
const U_SITS=[['lib','Liberado'],['pend','Aguardando aprovação']];
const uNomeOps=()=>lista().map(u=>[u.c,u.pessoa+' · '+(u.tipo||'Aparelho')]);
const uTipoOps=()=>[...new Set(lista().map(u=>u.tipo||'Sem tipo'))].sort().map(t=>[t,t]);
const uTxt=(s,ops)=>!s?'Todos':s.size===1?esc((ops.find(o=>s.has(o[0]))||['',''])[1]):s.size+' marcados';
function uAbrirLst(alvo,ops,sel,muda){const ja=document.querySelector('.uLstCx');if(ja){const mesmo=ja._alvo===alvo;ja.remove();if(mesmo)return}
  const cx=document.createElement('div');cx.className='uLstCx';cx._alvo=alvo;let busca='';const nrm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const pinta=()=>{cx.innerHTML=`${ops.length>1?'<div class="uLstMt"><button type="button" class="on" data-l="t">Marcar todos</button><button type="button" class="off" data-l="n">Desmarcar todos</button><span class="lFim"><button type="button" class="lX" data-l="x" aria-label="Cancelar">✕</button><button type="button" class="lOk" data-l="k" aria-label="OK">✓</button></span></div>':''}${ops.length>6?`<input type="text" class="uLstBusca" placeholder="Procurar" value="${esc(busca)}">`:''}
    <div class="uLstOps">${ops.filter(o=>!busca||nrm(o[1]).includes(nrm(busca))).map(o=>`<button type="button" data-l="o" data-v="${esc(o[0])}" class="${sel.has(o[0])?'sel':''}"><span class="ck">${sel.has(o[0])?'✓':''}</span>${esc(o[1])}</button>`).join('')}</div>`;
    const i=cx.querySelector('.uLstBusca');if(i)i.oninput=()=>{busca=i.value;const q=i.selectionStart;pinta();const j=cx.querySelector('.uLstBusca');j.focus();try{j.setSelectionRange(q,q)}catch(e){}}};pinta();
  document.body.appendChild(cx);const r=alvo.getBoundingClientRect(),hc=cx.offsetHeight,emb=innerHeight-r.bottom;
  cx.style.minWidth=r.width+'px';cx.style.left=Math.max(8,Math.min(r.left,innerWidth-cx.offsetWidth-8))+'px';cx.style.top=(emb<hc+8&&r.top>hc+8?r.top-hc-2:r.bottom+2)+'px';
  const orig=[...sel];cx.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('[data-l]');if(!b)return;const k=b.dataset.l;if(k==='k'){cx.remove();return}if(k==='x'){sel.clear();orig.forEach(v=>sel.add(v));cx.remove();muda(sel);return}if(k==='t')ops.forEach(o=>sel.add(o[0]));else if(k==='n')sel.clear();else{const v=b.dataset.v;sel.has(v)?sel.delete(v):sel.add(v)}pinta();muda(sel)});
  setTimeout(()=>{const fora=e=>{if(cx.contains(e.target)||alvo.contains(e.target))return;cx.remove();document.removeEventListener('click',fora,true)};document.addEventListener('click',fora,true)},0)}
window.uAbrirLst=uAbrirLst;
const UCOLS=[['exec','⚙️','Operacional'],['ver','👁','Visualizar'],['rel','📋','Rel. do dia'],['gest','📊','Gestão']];
window.usuCfgHTML=function(){const L0=lista();let L=L0.filter(u=>(!UT.noms||UT.noms.has(u.c))&&(!UT.tipos||UT.tipos.has(u.tipo||'Sem tipo'))&&(!UT.sits||UT.sits.has(u.pend?'pend':'lib')));const o=UT.ord,ed=UT.ed;
  const nm=u=>String(u.pessoa||'').toLocaleLowerCase('pt-BR');
  L=L.slice().sort((a,b)=>{if(o.k==='nome')return nm(a).localeCompare(nm(b),'pt-BR')*o.d||String(a.c).localeCompare(String(b.c));const x=a.ac[o.k]?1:0,y=b.ac[o.k]?1:0;return (x-y)*o.d||nm(a).localeCompare(nm(b),'pt-BR');});
  const th=(k,t,ic)=>`<th class="${k==='nome'?'':'c'}${o.k===k?' ord':''}" data-u="ord" data-k="${k}" style="cursor:pointer"><span class="sa">${o.k===k?(o.d>0?'▲':'▼'):'⇅'}</span>${ic?ic+'<br>':''}${t}</th>`;
  const cel=(u,k)=>{const on=!!u.ac[k];return ed?`<td class="c"><button type="button" class="uCk ${on?'on':'off'}" data-u="tg" data-c="${esc(u.c)}" data-k="${k}">${on?'✓':'✕'}</button></td>`:`<td class="c">${on?'<span class="uOn">✓</span>':'<span class="uOff">✕</span>'}</td>`;};
  return `<section class="panel gCfgP"><h2>👤 Usuários</h2>
    <style>.tUsu{width:100%;border-collapse:collapse}.tUsu th{font-size:.6rem!important;line-height:1.15;padding:6px 3px;color:#5c6770;border-bottom:3px solid #dfe5ea;vertical-align:bottom}.tUsu th .sa{display:block;font-size:.55rem;color:#9aa4ab}.tUsu th.ord .sa{color:#2e6b2f}
      .tUsu td{vertical-align:middle;padding:7px 3px;border-bottom:1px solid #e6ebef}.tUsu td.c,.tUsu th.c{text-align:center}.tUsu td.uNome{cursor:pointer;text-align:left}.tUsu td.uNome b{display:block}.tUsu td.uNome small{display:block;color:#5c6770;font-size:.72rem}
      .tUsu tr.uPendL td{background:#f8c9c9!important}.tUsu td.uNome small.neg{color:#b71c1c;font-weight:700}
      .uOn{color:#1f8f4e;font-weight:800}.uOff{color:#c62828;font-weight:800}
      .uCk{width:30px;height:30px;min-height:0!important;border-radius:7px!important;border:2px solid #9aa4ab!important;background:#fff!important;font-weight:800;font-size:1rem!important;padding:0!important;line-height:1;color:#fff}
      .uCk.on{background:#1f8f4e!important;border-color:#1f8f4e!important;color:#fff!important}.uCk.off{color:#c62828!important;border-color:#e0a3a3!important;background:#fff!important}
      section.gCfgP button.uEdBt{display:inline-flex!important;width:auto!important;max-width:max-content!important;align-self:flex-start;justify-content:center;padding:7px 18px!important;font-size:.85rem!important;margin:2px 0 8px!important;min-height:0!important}
      .usuFFundo{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px}.usuFCx{background:#fff;border-radius:16px;width:100%;max-width:420px;padding:14px 16px;box-shadow:0 10px 40px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:10px}
      .usuFCx h3{margin:0;color:#2e6b2f}.usuFCx .usuFInf{color:#5c6770;font-size:.85rem}.usuFBts{display:flex;gap:8px;flex-wrap:wrap}.usuFBts button{flex:1;min-height:42px}
      .uFiltros{display:flex;flex-direction:column;gap:5px;margin-bottom:6px}.uFLin{display:grid;grid-template-columns:110px 1fr;align-items:center;gap:6px}.uFLin>span{font-size:.6rem;font-weight:800;color:#5c6770}
      .uFCampo{display:flex!important;justify-content:space-between;align-items:center;width:100%!important;min-height:34px!important;padding:4px 10px!important;font-size:.85rem!important;background:#fff!important;color:#1d2b22!important;border:2px solid #dfe5ea!important;border-radius:10px!important;margin:0!important;font-weight:600}
      .uLstCx{position:fixed;z-index:9999;background:#fff;border:2px solid #dfe5ea;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:8px;max-width:calc(100vw - 16px);max-height:60vh;overflow:auto;display:flex;flex-direction:column;gap:6px}
      .uLstMt{display:flex;gap:6px}.uLstMt button{padding:4px 8px!important;font-size:.7rem!important;border:0!important;color:#fff!important;border-radius:7px!important;min-height:0!important;width:auto!important;margin:0!important}.uLstMt .on{background:#1f8f4e!important}.uLstMt .off{background:#c62828!important}
      .uLstOps{display:flex;flex-direction:column;gap:2px}.uLstOps button{display:flex!important;align-items:center;gap:8px;border:0!important;border-radius:8px!important;padding:7px 8px!important;text-align:left;font-size:.88rem!important;background:#fff!important;color:#1d2b22!important;width:100%!important;margin:0!important;min-height:0!important}.uLstOps button.sel{background:#eef5e6!important}
      .uLstOps .ck{width:20px;height:20px;flex:none;border:2px solid #9aa4ab;border-radius:5px;display:inline-flex;align-items:center;justify-content:center;font-size:.8rem;font-weight:900;color:#fff}.uLstOps button.sel .ck{background:#1f8f4e;border-color:#1f8f4e}.uLstBusca{min-height:38px;padding:6px 10px}
      .usuFCx .rot{font-size:.72rem;font-weight:700;color:#5c6770;display:block;margin-bottom:4px}.usuFCx input{width:100%;font-size:16px;padding:10px 12px;border:2px solid #dfe5ea;border-radius:10px;min-height:44px;box-sizing:border-box}
      .uChips{display:flex;flex-wrap:wrap;gap:6px}.uChips button{padding:8px 12px!important;border-radius:99px!important;border:2px solid #dfe5ea!important;background:#fff!important;color:#1d2b22!important;font-size:.85rem!important;width:auto!important;margin:0!important;min-height:0!important}.uChips button.sel{background:#2e6b2f!important;border-color:#2e6b2f!important;color:#fff!important}
      .usuFBts .vd{background:#1f8f4e!important;border-color:#1f8f4e!important;color:#fff!important}.usuFCx{max-height:calc(100dvh - 32px);overflow:auto;position:relative}.usuFX{position:absolute;right:12px;top:12px;width:34px!important;height:34px!important;min-height:0!important;padding:0!important;border:0!important;border-radius:9px!important;background:#d32f2f!important;color:#fff!important;font-weight:900}
      .usuFBts .az{background:#1565c0!important;border-color:#1565c0!important;color:#fff!important}.usuFBts .vm{background:#c62828!important;border-color:#c62828!important;color:#fff!important}</style>
    <div class="uFiltros"><div class="hNavUm hNavB uFNav"><span class="hNavLbl">Nome</span><div class="gNavData"><button type="button" class="gSeta" data-u="fseta" data-k="nome" data-n="-1">◀</button><button type="button" class="gDataBox uFCampo" data-u="flt" data-k="nome"><span>${uTxt(UT.noms,uNomeOps())}</span></button><button type="button" class="gSeta" data-u="fseta" data-k="nome" data-n="1">▶</button></div></div><div class="hNavUm hNavB uFNav"><span class="hNavLbl">Tipo de aparelho</span><div class="gNavData"><button type="button" class="gSeta" data-u="fseta" data-k="tipo" data-n="-1">◀</button><button type="button" class="gDataBox uFCampo" data-u="flt" data-k="tipo"><span>${uTxt(UT.tipos,uTipoOps())}</span></button><button type="button" class="gSeta" data-u="fseta" data-k="tipo" data-n="1">▶</button></div></div><div class="hNavUm hNavB uFNav"><span class="hNavLbl">Situação</span><div class="gNavData"><button type="button" class="gSeta" data-u="fseta" data-k="sit" data-n="-1">◀</button><button type="button" class="gDataBox uFCampo" data-u="flt" data-k="sit"><span>${uTxt(UT.sits,U_SITS)}</span></button><button type="button" class="gSeta" data-u="fseta" data-k="sit" data-n="1">▶</button></div></div></div>
    ${ed?'<button type="button" class="verde uEdBt" data-u="ed">🔒 Concluir edição</button>':'<button type="button" class="amarelo uEdBt" data-u="ed">✏️ Editar</button>'}
    ${L.length?`<div class="tablebox"><table class="tUsu"><thead><tr>${th('nome','Usuário')}${UCOLS.map(([k,ic,t])=>th(k,t,ic)).join('')}</tr></thead><tbody>
      ${L.map(u=>`<tr class="${u.pend?'uPendL':''}"><td class="uNome" data-u="ficha" data-c="${esc(u.c)}"><b><span class="fjkOn" data-on="${esc(u.c)}" data-sis="tratos"></span>${esc(u.pessoa)}</b><small>${esc(u.tipo||'Aparelho')} · ${esc(u.c)}${u.meu?' · este':''}</small>${u.pend?'<small class="neg">Aguardando aprovação</small>':''}</td>${UCOLS.map(([k])=>cel(u,k)).join('')}</tr>`).join('')}
    </tbody></table></div>`:`<p class="note">${L0.length?'Nenhum aparelho com esses filtros.':'Nenhum aparelho identificado ainda.'}</p>`}
    <p class="note">${ed?'Toque nos quadrados para liberar (verde) ou tirar (vermelho) cada menu. Toque no nome para abrir o cadastro completo.':'Aparelho novo fica <b>aguardando aprovação</b> (linha vermelha), sem nenhum menu, até ser liberado aqui. Toque em ✏️ Editar para marcar os menus na tabela, ou no nome para abrir o cadastro completo.'} O que cada um fez fica em <b>📜 Log de usuários</b>.</p></section>`};
/* v517: cadastro completo do aparelho (padrão Funcionários): nome, tipo, menus liberados; Excluir · Cancelar · Salvar */
function usuFicha(c){const u=lista().find(x=>x.c===c);if(!u)return;let nome=u.pessoa==='(sem nome)'?'':u.pessoa,tipo=u.tipo||'';const ac=Object.assign({},u.ac);
  const f=document.createElement('div');f.className='usuFFundo';const ov=document.body.style.overflow;document.body.style.overflow='hidden';
  const fechar=()=>{f.remove();document.body.style.overflow=ov;};
  const pinta=()=>{f.innerHTML=`<div class="usuFCx"><button type="button" class="usuFX" data-f="c">✕</button><h3>Usuário</h3>
    <div><span class="rot">Nome do responsável</span><input type="text" id="usuFNome" autocomplete="off" value="${esc(nome)}"></div>
    <div><span class="rot">Tipo do aparelho</span><div class="uChips">${['Celular','Tablet','Computador'].map(t=>`<button type="button" data-f="tipo" data-v="${t}" class="${t===tipo?'sel':''}">${t}</button>`).join('')}</div></div>
    <div><span class="rot">Menus liberados</span><div class="uLstMt" style="margin-bottom:6px"><button type="button" class="on" data-f="todos">Marcar todos</button><button type="button" class="off" data-f="nenhum">Desmarcar todos</button></div>
      <div class="uChips">${MENUS.map(([k,t])=>`<button type="button" data-f="m" data-v="${k}" class="${ac[k]?'sel':''}">${ac[k]?'✓ ':''}${t}</button>`).join('')}</div></div>
    <div class="usuFInf">Código ${esc(u.c)} · identificado em ${dt(u.desde)}${u.meu?' · <b>este aparelho</b>':''}${u.pend?' · <b style="color:#b71c1c">aguardando aprovação</b>':''}</div>
    <div class="usuFBts">${u.meu?'':'<button type="button" class="vm" data-f="x">Excluir</button>'}<button type="button" class="vm" data-f="c">Cancelar</button><button type="button" class="vd" data-f="s">Salvar</button></div>
    <p class="note" style="margin:0">Excluir serve para tirar aparelho repetido. Se ele for usado de novo, pede a identificação e aguarda nova aprovação.</p></div>`;};
  pinta();document.body.appendChild(f);
  f.addEventListener('click',async e=>{if(e.target===f){fechar();return}const b=e.target.closest('[data-f]');if(!b)return;const k=b.dataset.f;const i=f.querySelector('#usuFNome');if(i)nome=i.value;
    if(k==='c'){fechar();return}
    if(k==='tipo'){tipo=b.dataset.v;pinta();return}
    if(k==='m'){const v=b.dataset.v;ac[v]=!ac[v];pinta();return}
    if(k==='todos'){MENUS.forEach(([m])=>ac[m]=true);pinta();return}
    if(k==='nenhum'){MENUS.forEach(([m])=>ac[m]=false);pinta();return}
    if(k==='x'){fechar();const ok=typeof confirmaVermelho==='function'?await confirmaVermelho('Excluir este aparelho?',`${u.pessoa} · ${u.tipo} · ${c}\n\nO aparelho sai da lista e perde o acesso. Para voltar, a pessoa terá de se identificar de novo e aguardar nova aprovação.`,'Excluir','Cancelar'):false;if(ok!==true)return;
      const ag=Date.now();['ap-','acc-'].forEach(pf=>{const o=G.it[pf+c];if(o)gPut(Object.assign({},o,{del:1,excl:ag}));else if(pf==='ap-')gPut({uid:'ap-'+c,tipo:'aparelho',aparelho:c,del:1,excl:ag});});try{gRenderManter()}catch(e){try{gRender()}catch(e2){}}return}
    if(k==='s'){nome=String(nome||'').trim().toLocaleUpperCase('pt-BR');if(!nome){toast('Informe o nome do responsável');return}if(!tipo){toast('Escolha o tipo do aparelho');return}
      if(u.meu&&!ac.gest){toast('Não dá para tirar a Gestão do próprio aparelho');return}
      if(nome!==u.pessoa||tipo!==u.tipo){const o=G.it['ap-'+c]||{uid:'ap-'+c,tipo:'aparelho',aparelho:c,desde:u.desde||Date.now()};gPut(Object.assign({},o,{pessoa:nome,tipoAp:tipo,del:0}));
        if(u.meu&&S.apInfo){S.apInfo=Object.assign({},S.apInfo,{pessoa:nome,tipo});if(typeof save==='function')save();}}
      fechar();grava(c,ac);return}});}
function grava(c,menus){const old=G.it['acc-'+c]||{};gPut(Object.assign({},old,{uid:'acc-'+c,tipo:'acesso',aparelho:c,menus,por:(S&&S.apInfo&&S.apInfo.pessoa)||'',del:0}));
  try{gRenderManter()}catch(e){try{gRender()}catch(e2){}}aplicar()}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-u]');if(!b)return;const a=b.dataset.u;
  if(a==='solNovo'){/* v515: pedir o acesso de novo (solicitação não aceita): pergunta o nome e o tipo e envia outra vez */const ant=S.apInfo;S.apInfo=null;if(typeof save==='function')save();setTimeout(()=>{if(typeof perguntarAparelho==='function')perguntarAparelho();const f=document.getElementById('apFundo');if(f&&ant){const i=f.querySelector('#apPessoa');if(i)i.value=ant.pessoa||'';const t=f.querySelector(`[data-aptipo="${ant.tipo}"]`);if(t)t.click()}},50);return}
  if(a==='verAcesso'){toast('Verificando…');try{await gSync(true)}catch(x){}aplicar();if(!MENUS.some(([k])=>meuAcesso()[k]))toast('Ainda não liberado');return}
  if(a==='ed'){UT.ed=!UT.ed;try{gRenderManter()}catch(e){gRender()}return}
  if(a==='fseta'){const k=b.dataset.k,ops=k==='nome'?uNomeOps():k==='tipo'?uTipoOps():U_SITS,cur=k==='nome'?UT.noms:k==='tipo'?UT.tipos:UT.sits,vs=ops.map(o=>o[0]);   /* filtros com ◀ ▶ (padrão) */
    let i=cur&&cur.size===1?vs.indexOf([...cur][0]):-1;i+=Number(b.dataset.n);const v=i<0||i>=vs.length?null:new Set([vs[i]]);if(k==='nome')UT.noms=v;else if(k==='tipo')UT.tipos=v;else UT.sits=v;gRender();return}
  if(a==='flt'){const k=b.dataset.k,ops=k==='nome'?uNomeOps():k==='tipo'?uTipoOps():U_SITS,cur=k==='nome'?UT.noms:k==='tipo'?UT.tipos:UT.sits;
    uAbrirLst(b,ops,new Set(cur||ops.map(o=>o[0])),s=>{const v=s.size===ops.length?null:new Set(s);if(k==='nome')UT.noms=v;else if(k==='tipo')UT.tipos=v;else UT.sits=v;const lst=document.querySelector('.uLstCx');try{gRenderManter()}catch(e){gRender()}const nb=document.querySelector(`[data-u="flt"][data-k="${k}"]`);if(lst&&nb)lst._alvo=nb});return}
  if(a==='ord'){const k=b.dataset.k;UT.ord={k,d:UT.ord.k===k?-UT.ord.d:(k==='nome'?1:-1)};try{gRenderManter()}catch(e){gRender()}return}
  if(a==='ficha'){usuFicha(b.dataset.c);return}
  const c=b.dataset.c,ac=acessoDe(c);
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

/* ================= LOG DE USUÁRIOS (Gestão › Configurações › Log de usuários) =================
   Tudo em sequência, do mais recente; filtros por mês, dia, usuário, aparelho, tipo, assunto e busca. Busca da nuvem (30 dias). */
const LG={d:null,carr:false,erro:'',ts:0,f:{mes:'',dia:'',pe:'',ap:'',tp:'',as:'',q:''},lim:200};
const ASSUNTOS=Object.values(TIPO_NM).sort((a,b)=>b.length-a.length);
function lgParse(x){const o=String(x.o||'');let v='',a='',d=o,m;
  if(x.tp==='acesso'){v='Acesso';if(/^Abriu o app/.test(o)){a='App';d='Abriu o app'}else{a=o.replace(/^Entrou em\s*/,'');d='Entrou no menu'}}
  else if(x.tp==='viu'){const p=o.split(' › ');v='Abriu tela';a=(p.length>1?p[1]:p[0]).replace(/^[^\wÀ-ú]+/,'').trim()||p[0];d=o}
  else if((m=o.match(/^(Incluiu|Alterou|Excluiu)\s+(.*)$/))){v=m[1];const r=m[2],as=ASSUNTOS.find(n=>r.startsWith(n+' ')||r===n)||r.split(/[ —]/)[0];a=as;d=r.slice(as.length).replace(/^\s+/,'')}
  else if((m=o.match(/^(Editou|Apagou) trato\s*(.*)$/))){v=m[1];a='Trato';d='Trato '+m[2]}
  else if(/^Trato\s/.test(o)){v='Lançou';a='Trato';d=o}
  else if(/^Previsto/.test(o)){v='Alterou';a='Previsto';d=o.replace(/^Previsto\s*—\s*/,'')}
  else {v='Alterou';a='Outros'}
  return {v,a:a||'Outros',d}}
const LG_COR={Incluiu:'#2e7d32',Lançou:'#2e7d32',Alterou:'#c25b00',Editou:'#c25b00',Excluiu:'#c62828',Apagou:'#c62828','Abriu tela':'#5c6770',Acesso:'#1565c0'};
const TP_NM={alterou:'Alterações',viu:'Telas vistas',acesso:'Acessos'};
const mesNm=k=>{const [y,m]=k.split('-');return ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][+m-1]+'/'+y};
const kDia=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const dBr=k=>k.split('-').reverse().join('/');
async function lgCarregar(forca){if(LG.carr)return;if(!forca&&LG.d&&Date.now()-LG.ts<60000)return;LG.carr=true;LG.erro='';
  try{await logEnviar();const r=await fetch(apiUrl()+'?acao=log',{cache:'no-store'});const j=await r.json();if(!j||!j.ok)throw new Error((j&&j.erro)||'erro');
    const nomes={};lista().forEach(u=>{nomes[u.c]={p:u.pessoa,t:u.tipo}});
    LG.d=(j.itens||[]).filter(x=>!/^(Incluiu|Alterou|Excluiu) (ultponto|tomado|prevdia|diag|diagc|retroBk|regraleit|Previsto por dia)\b/.test(String(x.o||''))).map(x=>{const n=nomes[x.ap]||{};return Object.assign({t:+x.t,tp:x.tp,o:x.o,ap:String(x.ap||''),pe:n.p||x.pe||'(sem nome)',tipoAp:n.t||''},lgParse(x))}).sort((a,b)=>b.t-a.t);LG.ts=Date.now();}
  catch(e){LG.erro='Não foi possível buscar o log na nuvem. Verifique a internet e toque em Atualizar.';}
  finally{LG.carr=false;try{if(GT&&GT.cfgSel==='logs')gRenderManter()}catch(e){}}}
const lgSem=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function lgFiltra(sem){const f=LG.f,q=lgSem(f.q.trim());return (LG.d||[]).filter(x=>{const dk=kDia(x.t);
  return (sem==='mes'||!f.mes||dk.slice(0,7)===f.mes)&&(sem==='dia'||!f.dia||dk===f.dia)&&(sem==='pe'||!f.pe||x.pe===f.pe)&&(sem==='ap'||!f.ap||x.ap===f.ap)&&(sem==='tp'||!f.tp||x.tp===f.tp)&&(sem==='as'||!f.as||x.a===f.as)&&(!q||lgSem(x.o+' '+x.pe+' '+x.ap+' '+x.a).includes(q))})}
/* filtros no padrão do sistema: nome à esquerda e ◀ caixa ▶ (selSetas, igual aos outros filtros do Tratos) */
const lgSel=(k,nm,ops)=>{const O=[['','Todos']].concat(ops);if(LG.f[k]&&!O.some(o=>o[0]===LG.f[k]))O.push([LG.f[k],LG.f[k]]);const i=Math.max(0,O.findIndex(o=>o[0]===LG.f[k]));
  return typeof selSetas==='function'?selSetas(nm,O,i,`data-lgp data-k="${k}" data-n`,`data-lg="${k}"`):`<select data-lg="${k}">${O.map(o=>`<option value="${esc(o[0])}"${i===O.indexOf(o)?' selected':''}>${esc(o[1])}</option>`).join('')}</select>`};
const uniq=a=>[...new Set(a)];
window.usuLogHTML=function(){lgCarregar(false);const f=LG.f;
  const top=`<section class="panel gCfgP lgP"><h2>📜 Log de usuários</h2>
    <style>.lgP .lgFil{display:flex;flex-direction:column;gap:6px;margin:6px 0}.lgP .lgFil>.hNavUm{margin:0!important}.lgP .lgFil input{width:100%;box-sizing:border-box;height:38px;padding:0 12px;border:1.5px solid #cfd8c4;border-radius:10px;font-size:1rem;background:#fff}
      .lgCab{background:#13233b;color:#fff;border-radius:12px 12px 0 0;padding:12px 14px;border-bottom:4px solid #a8c21a;margin-top:8px}.lgCab b{font-size:1.15rem;display:block}.lgCab small{color:#c8dd1e;font-weight:700}
      .lgTab{width:100%;border-collapse:collapse;font-size:.9rem}.lgTab th{text-align:left;font-size:.72rem;letter-spacing:.06em;color:#5c6770;padding:8px 6px;border-bottom:3px solid #dfe5ea;text-transform:uppercase}
      .lgTab th,.lgTab td{text-align:left!important}.lgTab td{padding:8px 6px;border-bottom:1px solid #e6ebef;vertical-align:top}.lgTab td.q b{display:block;white-space:nowrap}.lgTab td.q small{color:#5c6770;display:block}
      .lgTab td.o b{display:block}.lgTab td.o em{font-style:normal;font-weight:800;font-size:.85rem}.lgTab td.d{word-break:break-word;color:#1d2b3a}.lgTab tr.viu td.d{color:#5c6770}
      .lgMais{margin:10px auto;display:block}.lgBts{display:flex;gap:6px;margin:6px 0}.lgBts .usuMini{width:auto!important;background:#fff;border:1.5px solid #5c6770!important;color:#33475b}.lgBts .usuMini.no{color:#fff!important}.lgP .usuMini{padding:5px 12px!important;min-height:0!important;height:32px;font-size:.82rem!important;border-radius:8px!important;font-weight:800}.lgP .usuMini.no{background:#c62828!important;border-color:#c62828!important}</style>
    <p class="note">Tudo o que cada aparelho viu e alterou nos últimos 30 dias, do mais recente para o mais antigo. Use os filtros para separar por mês, dia, usuário, aparelho, tipo ou assunto.</p>`;
  if(!LG.d)return top+(LG.erro?`<p class="note" style="color:#c62828">${esc(LG.erro)}</p><button type="button" data-lgx="atu"><svg class="icRec" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M20 3.5v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg> Atualizar</button>`:'<p class="note">Buscando o log na nuvem…</p>')+'</section>';
  const meses=uniq(lgFiltra('mes').map(x=>kDia(x.t).slice(0,7))).sort().reverse(),dias=uniq(lgFiltra('dia').map(x=>kDia(x.t))).sort().reverse(),
    pes=uniq(lgFiltra('pe').map(x=>x.pe)).sort((a,b)=>a.localeCompare(b,'pt-BR')),aps=uniq(lgFiltra('ap').map(x=>x.ap+'|'+x.pe+(x.tipoAp?' · '+x.tipoAp:''))).sort((a,b)=>a.split('|')[1].localeCompare(b.split('|')[1],'pt-BR')),
    tps=uniq(lgFiltra('tp').map(x=>x.tp)),ass=uniq(lgFiltra('as').map(x=>x.a)).sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const L=lgFiltra(),nAp=uniq(L.map(x=>x.ap)).length,per=f.dia?dBr(f.dia):f.mes?mesNm(f.mes):'Últimos 30 dias';
  const hm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  return top+`<div class="lgFil">${lgSel('mes','Mês',meses.map(m=>[m,mesNm(m)]))}${lgSel('dia','Dia',dias.map(d=>[d,dBr(d)]))}${lgSel('pe','Usuário',pes.map(p=>[p,p]))}${lgSel('ap','Aparelho',aps.map(a=>{const [c,r]=a.split('|');return [c,r+' · '+c]}))}
      ${lgSel('tp','Tipo',['alterou','viu','acesso'].filter(t=>tps.includes(t)).map(t=>[t,TP_NM[t]]))}${lgSel('as','Assunto',ass.map(a=>[a,a]))}<input type="search" data-lg="q" placeholder="Procurar (curral, lote, texto…)" value="${esc(f.q)}"></div>
    <div class="row compart fz3 expTopo"><button class="verde" data-lgx="pdf">📄 PDF</button><button class="verde" data-lgx="img">🖼 Foto</button><button class="verde" data-lgx="xls">📊 Excel</button></div>
    <div class="lgBts"><button type="button" class="usuMini" data-lgx="atu"><svg class="icRec" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M20 3.5v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg> Atualizar</button>${Object.values(f).some(Boolean)?'<button type="button" class="usuMini no" data-lgx="limpa">✕ Limpar filtros</button>':''}</div>
    <div class="lgCab"><b>Log de usuários · ${esc(per)}</b><small>${nf(L.length)} registro${L.length===1?'':'s'} · ${nAp} aparelho${nAp===1?'':'s'}</small></div>
    ${L.length?`<table class="lgTab"><thead><tr><th>Quando · Quem</th><th>O quê</th><th>Detalhe</th></tr></thead><tbody>${L.slice(0,LG.lim).map(x=>`<tr class="${x.tp}"><td class="q"><b>${dBr(kDia(x.t)).slice(0,6)+dBr(kDia(x.t)).slice(8)} ${hm(x.t)}</b><small>📱 ${esc(x.pe)}${x.tipoAp?' · '+esc(x.tipoAp):''}</small></td>
      <td class="o"><b>${esc(x.a)}</b><em style="color:${LG_COR[x.v]||'#33475b'}">${esc(x.v)}</em></td><td class="d">${esc(x.d)}</td></tr>`).join('')}</tbody></table>
      ${L.length>LG.lim?`<button type="button" class="lgMais" data-lgx="mais">Mostrar mais (${nf(L.length-LG.lim)} restantes)</button>`:''}`:'<p class="note">Nenhum registro com esses filtros.</p>'}</section>`};
function lgExport(o){const L=lgFiltra();if(!L.length)return toast('Nada para mostrar');const f=LG.f,per=f.dia?dBr(f.dia):f.mes?mesNm(f.mes):'Últimos 30 dias';
  const dh=t=>{const d=new Date(t);return dBr(kDia(t))+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  const nome=`Log de usuários ${per}`.replace(/\//g,'-');
  if(o==='xls')return gExcel(nome,[['Log',['Data e hora','Usuário','Aparelho','Tipo','Assunto','Ação','Detalhe'],L.map(x=>[dh(x.t),x.pe,x.ap+(x.tipoAp?' · '+x.tipoAp:''),TP_NM[x.tp]||x.tp,x.a,x.v,x.d]),[16,22,20,14,20,12,90]]]);
  window.__expPdf=o==='pdf';
  enviarImg(`Log de usuários · ${per} · ${L.length} registro(s)`,[{cab:'',cols:[['Data e hora',190,'l'],['Usuário',210,'l'],['Assunto',190,'l'],['Ação',120,'l'],['Detalhe',700,'l']],linhas:L.map(x=>[dh(x.t),x.pe,x.a,x.v,x.d])}],nome)}
document.addEventListener('change',e=>{const el=e.target.closest('[data-lg]');if(!el||el.dataset.lg==='q')return;LG.f[el.dataset.lg]=el.value;if(el.dataset.lg==='mes'&&LG.f.dia&&!LG.f.dia.startsWith(el.value))LG.f.dia='';LG.lim=200;gRenderManter()});
let lgQt;document.addEventListener('input',e=>{const el=e.target.closest('[data-lg="q"]');if(!el)return;LG.f.q=el.value;clearTimeout(lgQt);lgQt=setTimeout(()=>{LG.lim=200;gRenderManter()},400)});
document.addEventListener('click',e=>{const p=e.target.closest('[data-lgp]');if(p&&!p.disabled){const sl=p.closest('.hNavUm').querySelector('select[data-lg]');if(sl){const ni=Math.max(0,Math.min(sl.options.length-1,sl.selectedIndex+(+p.dataset.n)));if(ni!==sl.selectedIndex){LG.f[sl.dataset.lg]=sl.options[ni].value;if(sl.dataset.lg==='mes'&&LG.f.dia&&!LG.f.dia.startsWith(LG.f.mes))LG.f.dia='';LG.lim=200;gRenderManter()}}return}
  const b=e.target.closest('[data-lgx]');if(!b)return;const a=b.dataset.lgx;
  if(a==='atu'){LG.d=LG.d;lgCarregar(true);toast('Buscando…');return}
  if(a==='limpa'){LG.f={mes:'',dia:'',pe:'',ap:'',tp:'',as:'',q:''};gRenderManter();return}
  if(a==='mais'){LG.lim+=300;gRenderManter();return}
  lgExport(a)});
})();
