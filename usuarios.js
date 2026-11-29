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
.usuHLst span{color:#5c6770;min-width:52px;font-variant-numeric:tabular-nums}.usuHLst i{display:block;padding:14px 0;color:#5c6770}`;document.head.appendChild(st)})();
const LOG_NM={app:'Abriu o app',exec:'Operacional',ver:'Visualizar',rel:'Relatórios do dia',gest:'Gestão'};
function logAc(m){try{if(!S||!S.apInfo||!S.apInfo.pessoa||typeof gPut!=='function'||typeof G==='undefined'||!G||!G.it)return false;
  const uid='log-'+S.aparelho,o=G.it[uid]||{},h=Array.isArray(o.h)?o.h.slice():[],ag=Date.now();
  if(h[0]&&h[0].m===m&&ag-h[0].t<10*60e3)return true;h.unshift({t:ag,m});
  gPut({uid,tipo:'acessolog',aparelho:S.aparelho,pessoa:S.apInfo.pessoa,h:h.slice(0,30),del:0});return true}catch(e){return false}}
let logApp=false,modoAnt=null;
function vigiaAcesso(){if(!logApp)logApp=logAc('app');const b=document.body.classList;
  const m=b.contains('naInicio')?null:b.contains('somenteVer')?'ver':b.contains('modoGest')?'gest':b.contains('modoTrato')?'exec':null;
  if(m&&m!==modoAnt)logAc(m);modoAnt=m;}
const dh=ms=>{const d=new Date(ms);return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
/* agrupa por dia: cada dia fica minimizado; toque no dia para abrir */
const DSEM=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
function porDia(h){const g=[];h.forEach(x=>{const d=new Date(x.t),k=d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();let u=g[g.length-1];if(!u||u.k!==k){u={k,d,l:[]};g.push(u)}u.l.push(x)});
  const hm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  return g.map(u=>`<details class="usuHDia"><summary><b>${String(u.d.getDate()).padStart(2,'0')}/${String(u.d.getMonth()+1).padStart(2,'0')}/${u.d.getFullYear()}</b><small>${DSEM[u.d.getDay()]}</small><em>${u.l.length} acesso${u.l.length===1?'':'s'}</em></summary>${u.l.map(x=>`<div><span>${hm(x.t)}</span><b>${esc(LOG_NM[x.m]||x.m)}</b></div>`).join('')}</details>`).join('')}
function abrirHist(c){const o=G.it['log-'+c],h=(o&&Array.isArray(o.h)?o.h:[]).slice(0,30),u=lista().find(x=>x.c===c)||{pessoa:'',tipo:''};
  const f=document.createElement('div');f.className='usuHFundo';const ovAnt=document.body.style.overflow;document.body.style.overflow='hidden';
  f.innerHTML=`<div class="usuHCx"><div class="usuHCab"><div><b>🕘 Histórico de acesso</b><small>${esc(u.pessoa||'')} · ${esc(u.tipo||'Aparelho')} · ${esc(c)} · ${h.length} último${h.length===1?'':'s'}</small></div><button type="button" class="usuHX" aria-label="Fechar">✕</button></div>
    <div class="usuHLst">${h.length?porDia(h):'<i>Nenhum acesso registrado ainda.</i>'}</div></div>`;
  const fechar=()=>{f.remove();document.body.style.overflow=ovAnt};f.addEventListener('click',e=>{if(e.target===f||e.target.closest('.usuHX'))fechar()});document.body.appendChild(f)}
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
setTimeout(aplicar,300);setInterval(()=>{verExcluido();aplicar();vigiaAcesso();},3000);
})();
