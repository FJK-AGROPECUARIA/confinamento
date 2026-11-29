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

/* bloqueia a entrada por um menu não liberado (mesmo que alguém chame direto) */
const pedirOrig=window.pedirSenha;
if(typeof pedirOrig==='function')window.pedirSenha=function(m){const k=m==='trato'?'exec':m;const ac=meuAcesso();
  if(k in ac&&!ac[k]){toast('Este aparelho não tem acesso a este menu');return}return pedirOrig.apply(this,arguments)};

/* ---------- tela de configuração ---------- */
function lista(){const cods=new Set();Object.values(G.it).forEach(x=>{if(!x||x.del)return;if(x.tipo==='aparelho'&&x.aparelho)cods.add(x.aparelho);if(x.tipo==='acesso'&&x.aparelho)cods.add(x.aparelho)});
  if(S&&S.aparelho&&S.apInfo&&S.apInfo.pessoa)cods.add(S.aparelho);
  return [...cods].map(c=>{const ap=itAp(c)||{},meu=S&&c===S.aparelho;const ac=acessoDe(c);return {c,meu,pessoa:ap.pessoa||(meu&&S.apInfo?S.apInfo.pessoa:'')||'(sem nome)',tipo:ap.tipoAp||(meu&&S.apInfo?S.apInfo.tipo:'')||'',desde:ap.desde||(meu&&S.apInfo?S.apInfo.desde:0),ac,pend:!MENUS.some(([k])=>ac[k])}})
    .sort((a,b)=>(b.pend-a.pend)||String(a.pessoa).localeCompare(String(b.pessoa),'pt-BR'))}
const dt=ms=>{if(!ms)return '—';const d=new Date(ms);return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear()};
window.usuPendentes=()=>{try{return lista().filter(u=>u.pend).length}catch(e){return 0}};
window.usuCfgHTML=function(){const L=lista();
  return `<section class="panel gCfgP"><h2>👤 Usuários</h2>
    <p class="note">Cada aparelho é identificado no primeiro acesso (tipo e nome). Aparelho novo entra <b>sem nenhum menu</b> até ser liberado aqui. Toque nos menus para liberar ou tirar: o que estiver verde aparece na tela inicial daquele aparelho.</p>
    ${L.length?L.map(u=>`<div style="border:1px solid #dfe5ea;border-radius:12px;padding:12px;margin:8px 0;${u.pend?'background:#fdeaea;border-color:#f3b4b4':''}">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap"><b style="font-size:1.05rem">${esc(u.pessoa)}</b><small style="color:#5c6770">${esc(u.tipo)} · código ${esc(u.c)}${u.meu?' · <b>este aparelho</b>':''}</small></div>
      <small style="display:block;color:#5c6770;margin:2px 0 8px">Desde ${dt(u.desde)}${u.pend?' · <b style="color:#c62828">aguardando liberação</b>':''}</small>
      <div class="linhas gFiltro" style="display:flex;flex-wrap:wrap;gap:6px">${MENUS.map(([k,t])=>`<button type="button" data-u="tg" data-c="${esc(u.c)}" data-k="${k}" class="${u.ac[k]?'sel':''}">${u.ac[k]?'✓ ':''}${t}</button>`).join('')}</div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="mini" data-u="todos" data-c="${esc(u.c)}">Liberar todos</button><button type="button" class="mini danger" data-u="nenhum" data-c="${esc(u.c)}">Tirar todos</button></div></div>`).join(''):'<p class="note">Nenhum aparelho identificado ainda.</p>'}</section>`};
function grava(c,menus){const old=G.it['acc-'+c]||{};gPut(Object.assign({},old,{uid:'acc-'+c,tipo:'acesso',aparelho:c,menus,por:(S&&S.apInfo&&S.apInfo.pessoa)||'',del:0}));
  try{gRenderManter()}catch(e){try{gRender()}catch(e2){}}aplicar()}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-u]');if(!b)return;const a=b.dataset.u;
  if(a==='verAcesso'){toast('Verificando…');try{await gSync(true)}catch(x){}aplicar();if(!MENUS.some(([k])=>meuAcesso()[k]))toast('Ainda não liberado');return}
  const c=b.dataset.c,ac=acessoDe(c);
  if(a==='tg'){const k=b.dataset.k;ac[k]=!ac[k];
    if(S&&c===S.aparelho&&k==='gest'&&!ac[k]){toast('Não dá para tirar a Gestão do próprio aparelho por aqui');return}
    grava(c,ac);return}
  if(a==='todos'){grava(c,Object.assign({},TUDO));return}
  if(a==='nenhum'){if(S&&c===S.aparelho){toast('Não dá para tirar o acesso do próprio aparelho');return}grava(c,Object.assign({},NADA));return}
});

/* aplica ao abrir, ao identificar e sempre que a nuvem trouxer novidade */
setTimeout(aplicar,300);setInterval(aplicar,3000);
})();
