/**
 * Trato do Confinamento - FJK
 * Banco de dados na nuvem (Google Planilha) para o app do trato.
 *
 * Como instalar:
 * 1. Crie uma Planilha Google nova, por exemplo "Trato FJK".
 * 2. Menu Extensões > Apps Script. Apague o que estiver lá e cole este arquivo inteiro.
 * 3. (Para a leitura de foto pelo Google) No Apps Script, clique em "Serviços" (+),
 *    escolha "Drive API", versão v3, e adicione.
 * 4. Clique em Implantar > Nova implantação > tipo "App da Web".
 *    Executar como: Eu. Quem pode acessar: Qualquer pessoa.
 * 5. Autorize e copie o link que termina em /exec.
 * 6. No app, aba Histórico > Nuvem, cole o link e toque em "Salvar link".
 *
 * Opcional: para proteger, crie em Configurações do projeto > Propriedades do script
 * uma propriedade CHAVE. Se criar, me avise para colocar a mesma chave no app.
 */

const ABA = 'Registros';
const CAB = ['uid', 'Data', 'Trato', 'Horário', 'Curral', 'Previsto (kg)', 'Realizado (kg)',
             'Diferença (kg)', 'Diferença (%)', 'Balança início', 'Balança final', 'Aparelho', 'Recebido em', 'ts'];

function aba_() {
  const ss = planilhaFJK_();
  let sh = ss.getSheetByName(ABA);
  if (!sh) {
    sh = ss.insertSheet(ABA);
    sh.appendRow(CAB);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, CAB.length).setFontWeight('bold').setBackground('#11253d').setFontColor('#ffffff');
    sh.getRange('B:B').setNumberFormat('dd/MM/yyyy');
    sh.getRange('F:H').setNumberFormat('#,##0');
    sh.getRange('H:H').setNumberFormat('[Color10]+#,##0;[Red]-#,##0;0');
    sh.getRange('I:I').setNumberFormat('[Color10]+0.0%;[Red]-0.0%;0.0%');
    sh.getRange('J:K').setNumberFormat('#,##0');
    sh.getRange('M:M').setNumberFormat('dd/MM/yyyy HH:mm');
    sh.hideColumns(1);
    sh.hideColumns(14);
  }
  return sh;
}

function resposta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function chaveOk_(p) {
  const k = PropertiesService.getScriptProperties().getProperty('CHAVE');
  return !k || (p && p.chave === k);
}

function uidsExistentes_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return {};
  const vals = sh.getRange(2, 1, n - 1, 1).getValues();
  const m = {};
  vals.forEach((v, i) => { if (v[0]) m[String(v[0])] = i + 2; });
  return m;
}

function doGet0_(e) {
  const p = (e && e.parameter) || {};
  if (!chaveOk_(p)) return resposta_({ ok: false, erro: 'Chave inválida' });
  if (p.acao === 'gestao') return resposta_(gestaoListar_());
  if (p.acao === 'listar') {
    const sh = aba_();
    const n = sh.getLastRow();
    if (n < 2) return resposta_({ ok: true, registros: [] });
    const tz = Session.getScriptTimeZone();
    const rows = sh.getRange(2, 1, n - 1, CAB.length).getValues();
    const regs = rows.filter(r => r[0]).map(r => {
      const dia = r[1] instanceof Date ? Utilities.formatDate(r[1], tz, 'yyyy-MM-dd') : String(r[1]);
      return {
        uid: String(r[0]), dia: dia, trato: Number(r[2]), hora: String(r[3] instanceof Date ? Utilities.formatDate(r[3], tz, 'HH:mm') : r[3]),
        curral: String(r[4]), prev: Number(r[5]), forn: Number(r[6]), ini: Number(r[9]), fim: Number(r[10]),
        ts: Number(r[13]) || 0
      };
    }).filter(r => !p.desde || r.dia >= p.desde);
    return resposta_({ ok: true, registros: regs });
  }
  if (p.acao === 'backups') {
    return resposta_({ ok: true, backups: listarBackups_() });
  }
  if (p.acao === 'aovivo') {
    return resposta_({ ok: true, agora: Date.now(), dados: aoVivoLer_() });
  }
  if (p.acao === 'previsto') {
    const j = PropertiesService.getScriptProperties().getProperty('previstoJson');
    return resposta_({ ok: true, dados: j ? JSON.parse(j) : null });
  }
  return resposta_({ ok: true, app: 'trato-fjk' });
}

function doPost0_(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return resposta_({ ok: false, erro: 'Dados inválidos' }); }
  if (!chaveOk_(d)) return resposta_({ ok: false, erro: 'Chave inválida' });

  if (d.acao === 'foto') return lerFoto_(d.imagem);
  if (d.acao === 'backup') return resposta_(fazerBackup_(!!d.manual));
  if (d.acao === 'aovivo') return resposta_(aoVivoSalvar_(d));
  if (d.acao === 'gestao') return resposta_(gestaoSalvar_(d));

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = aba_();
    if (d.acao === 'salvar') {
      const existe = uidsExistentes_(sh);
      const agora = new Date();
      const novas = [];
      const recebidos = [];
      (d.registros || []).forEach(r => {
        if (!r || !r.uid) return;
        recebidos.push(String(r.uid));
        if (existe[String(r.uid)]) return;
        existe[String(r.uid)] = true;
        const pr = String(r.dia).split('-').map(Number);
        const data = new Date(pr[0], pr[1] - 1, pr[2]);
        const dif = Number(r.forn) - Number(r.prev);
        novas.push([String(r.uid), data, Number(r.trato), String(r.hora), String(r.curral), Number(r.prev), Number(r.forn),
                    dif, Number(r.prev) ? dif / Number(r.prev) : 0, Number(r.ini), Number(r.fim), String(r.aparelho || ''), agora, Number(r.ts)]);
      });
      if (novas.length) {
        sh.getRange(sh.getLastRow() + 1, 1, novas.length, CAB.length).setValues(novas);
        sh.getRange(sh.getLastRow() - novas.length + 1, 4, novas.length, 1).setNumberFormat('@');
      }
      return resposta_({ ok: true, uids: recebidos, novos: novas.length });
    }
    if (d.acao === 'previsto') return resposta_(salvarPrevisto_(d));
    if (d.acao === 'restaurar') return resposta_(restaurar_(sh, d));
    if (d.acao === 'editar') {
      // muda só a quantidade realizada (e recalcula a diferença)
      const existe = uidsExistentes_(sh);
      const feitos = [];
      (d.itens || []).forEach(it => {
        const l = existe[String(it.uid)];
        feitos.push(String(it.uid));
        if (!l) return;
        const prev = Number(sh.getRange(l, 6).getValue()), f = Number(it.forn);
        sh.getRange(l, 7, 1, 3).setValues([[f, f - prev, prev ? (f - prev) / prev : 0]]);
      });
      return resposta_({ ok: true, uids: feitos });
    }
    if (d.acao === 'apagar') {
      const existe = uidsExistentes_(sh);
      const linhas = (d.uids || []).map(u => existe[String(u)]).filter(Boolean).sort((a, b) => b - a);
      linhas.forEach(l => sh.deleteRow(l));
      return resposta_({ ok: true, apagados: linhas.length });
    }
    return resposta_({ ok: false, erro: 'Ação desconhecida' });
  } finally {
    lock.releaseLock();
  }
}

// Lê o texto da foto da lista de currais com o OCR do Google Drive (precisa do serviço Drive API v3)
function lerFoto_(b64) {
  try {
    const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', 'trato-lista.jpg');
    const f = Drive.Files.create({ name: 'trato-ocr-temp', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'pt' });
    const texto = DocumentApp.openById(f.id).getBody().getText();
    Drive.Files.remove(f.id);
    return resposta_({ ok: true, texto: texto });
  } catch (err) {
    return resposta_({ ok: false, erro: String(err) });
  }
}

// Guarda o cadastro de currais e o previsto de cada trato (aba "Previsto"); o mais novo vale
function salvarPrevisto_(d) {
  const props = PropertiesService.getScriptProperties();
  const atual = props.getProperty('previstoJson');
  const tsAtual = atual ? Number(JSON.parse(atual).ts || 0) : 0;
  const ts = Number(d.ts || Date.now());
  if (ts < tsAtual) return { ok: true, ignorado: true };
  const cad = Array.isArray(d.cadastro) ? d.cadastro.map(String) : [];
  const prev = d.prev || {};
  props.setProperty('previstoJson', JSON.stringify({ ts: ts, cadastro: cad, prev: prev, aparelho: String(d.aparelho || '') }));

  const ss = planilhaFJK_();
  let sh = ss.getSheetByName('Previsto');
  if (!sh) sh = ss.insertSheet('Previsto');
  const rows = [['Ordem', 'Curral', 'Trato 1', 'Trato 2', 'Trato 3', 'Trato 4', 'Trato 5']];
  cad.forEach((n, i) => {
    const r = [i + 1, n];
    for (let t = 1; t <= 5; t++) { const v = (prev[t] || {})[n]; r.push(v == null ? '' : v); }
    rows.push(r);
  });
  const tot = ['', 'TOTAL'];
  for (let t = 1; t <= 5; t++) tot.push(cad.reduce((a, n) => { const v = (prev[t] || {})[n]; return a + (typeof v === 'number' ? v : 0); }, 0));
  rows.push(tot);
  sh.clear();
  sh.getRange(1, 1, rows.length, 7).setValues(rows);
  sh.getRange(1, 1, 1, 7).setFontWeight('bold').setBackground('#11253d').setFontColor('#ffffff');
  sh.getRange(rows.length, 1, 1, 7).setFontWeight('bold').setBackground('#f3f7dc');
  sh.getRange(2, 3, rows.length - 1, 5).setNumberFormat('#,##0');
  sh.setFrozenRows(1);
  const tz = Session.getScriptTimeZone();
  sh.getRange('I1').setValue('Atualizado em ' + Utilities.formatDate(new Date(ts), tz, 'dd/MM/yyyy HH:mm'));
  return { ok: true };
}

// Backup: copia a planilha inteira para a pasta "Trato FJK - Backups" no Drive
function fazerBackup_(manual) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const props = PropertiesService.getScriptProperties();
    const tz = Session.getScriptTimeZone();
    const agora = new Date();
    const hoje = Utilities.formatDate(agora, tz, 'yyyy-MM-dd');
    if (!manual && props.getProperty('ultimaCopia') === hoje) return { ok: true, jaFeito: true };
    let pasta = props.getProperty('pastaBackupSCC');
    if (pasta) { try { const f = Drive.Files.get(pasta, { fields: 'id,trashed' }); if (f.trashed) pasta = null; } catch (e) { pasta = null; } }
    if (!pasta) {
      pasta = Drive.Files.create({ name: 'Sistema Completo Confinamento - Backups', mimeType: 'application/vnd.google-apps.folder' }).id;
      props.setProperty('pastaBackupSCC', pasta);
    }
    const nome = 'Sistema Completo Confinamento - backup ' + Utilities.formatDate(agora, tz, 'yyyy-MM-dd HH-mm') + (manual ? ' (manual)' : '');
    // copia só as abas (dados), sem o código: assim o backup não aparece em "Meus projetos" do Apps Script
    const origem = planilhaFJK_();
    const novoId = Drive.Files.create({ name: nome, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [pasta] }).id;
    const destino = SpreadsheetApp.openById(novoId);
    const vazia = destino.getSheets()[0].setName('__vazia__');
    origem.getSheets().forEach(sh => { if (sh.getName() !== LOG_ABA) sh.copyTo(destino).setName(sh.getName()); });
    destino.deleteSheet(vazia);
    props.setProperty('ultimaCopia', hoje);
    limparBackups_();
    return { ok: true, arquivo: nome };
  } finally {
    lock.releaseLock();
  }
}

// Acionador diário (Acionadores > backupDiario > Diário, 21h às 22h)
function backupDiario() {
  fazerBackup_(false);
  try { emailBackup_(false); } catch (e) { console.log('email backup: ' + e); }
}

/* A cada 10 dias manda a planilha inteira (Excel) por e-mail */
const EMAIL_BACKUP = 'alexandrelvlsf@gmail.com';
function emailBackup_(forcar) {
  const props = PropertiesService.getScriptProperties();
  const ult = Number(props.getProperty('ultimoEmailBackup') || 0);
  if (!forcar && Date.now() - ult < 10 * 86400000 - 3 * 3600000) return { ok: true, jaFeito: true };
  const ss = planilhaFJK_();
  const tz = Session.getScriptTimeZone();
  const agora = new Date();
  const dataBR = Utilities.formatDate(agora, tz, 'dd/MM/yyyy');
  const blob = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
  }).getBlob().setName('Sistema Completo Confinamento - backup ' + Utilities.formatDate(agora, tz, 'dd-MM-yyyy') + '.xlsx');
  const sh = ss.getSheetByName(ABA);
  const n = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
  let periodo = '';
  if (n) {
    const dias = sh.getRange(2, 2, n, 1).getValues().map(r => r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : String(r[0])).filter(Boolean).sort();
    const br = k => k.split('-').reverse().join('/');
    if (dias.length) periodo = br(dias[0]) + ' a ' + br(dias[dias.length - 1]);
  }
  MailApp.sendEmail({
    to: EMAIL_BACKUP,
    subject: 'Backup Trato FJK - ' + dataBR,
    htmlBody: '<p>Backup automático do sistema <b>Tratos - Vagão (FJK)</b>.</p>' +
      '<p>Em anexo está a planilha completa em Excel (abas Registros e Previsto).</p>' +
      '<p><b>Registros:</b> ' + n + (periodo ? '<br><b>Período:</b> ' + periodo : '') + '</p>' +
      '<p>Este e-mail é enviado a cada 10 dias. As cópias diárias continuam na pasta "Trato FJK - Backups" do Google Drive.</p>',
    attachments: [blob]
  });
  props.setProperty('ultimoEmailBackup', String(Date.now()));
  return { ok: true, enviado: true };
}
/* Para testar ou mandar na hora: selecione esta função no editor e clique em Executar */
function enviarBackupEmail() { return emailBackup_(true); }

/* Ao vivo: o que cada celular em "Executar" está fazendo agora (fica só na memória rápida, 15 min) */
function aoVivoLer_() {
  let m = {};
  try { m = JSON.parse(CacheService.getScriptCache().get('aovivo') || '{}'); } catch (err) { m = {}; }
  const agora = Date.now();
  Object.keys(m).forEach(k => { if (!m[k] || agora - m[k].tsServ > 15 * 60000) delete m[k]; });
  return m;
}
function aoVivoSalvar_(d) {
  if (!d.aparelho) return { ok: false, erro: 'sem aparelho' };
  const m = aoVivoLer_();
  if (d.sair) delete m[d.aparelho];
  else m[d.aparelho] = Object.assign({}, d.estado || {}, { tsServ: Date.now() });
  CacheService.getScriptCache().put('aovivo', JSON.stringify(m), 1800);
  return { ok: true };
}

/* Backups: lista as cópias da pasta (mais nova primeiro) */
function listarBackups_() {
  const pasta = PropertiesService.getScriptProperties().getProperty('pastaBackupSCC');
  if (!pasta) return [];
  const r = Drive.Files.list({
    q: "'" + pasta + "' in parents and trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet'",
    orderBy: 'createdTime desc', pageSize: 100, fields: 'files(id,name,createdTime)'
  });
  return (r.files || []).map(f => ({ id: f.id, nome: f.name, criado: f.createdTime }));
}
/* Guarda as últimas 20 cópias manuais e as últimas 20 automáticas; as mais antigas vão para a lixeira do Drive (dá para recuperar por 30 dias) */
function limparBackups_() {
  try {
    const lst = listarBackups_();
    const man = lst.filter(f => /\(manual\)/i.test(f.nome)), aut = lst.filter(f => !/\(manual\)/i.test(f.nome));
    man.slice(10).concat(aut.slice(30)).forEach(f => { try { Drive.Files.update({ trashed: true }, f.id); } catch (e) {} });
  } catch (e) {}
}
/* Restaurar: traz de volta para a planilha os tratos da cópia que estão faltando (não apaga nem muda nada) */
function restaurar_(sh, d) {
  if (String(d.senha || '') !== '1010') return { ok: false, erro: 'Senha incorreta' };
  const ok = listarBackups_().some(f => f.id === d.id);
  if (!ok) return { ok: false, erro: 'Cópia não encontrada na pasta de backups' };
  const bk = SpreadsheetApp.openById(d.id).getSheetByName(ABA);
  if (!bk || bk.getLastRow() < 2) return { ok: true, restaurados: 0, total: 0 };
  const rows = bk.getRange(2, 1, bk.getLastRow() - 1, CAB.length).getValues().filter(r => r[0]);
  const existe = uidsExistentes_(sh);
  const novos = rows.filter(r => !existe[String(r[0])]);
  if (novos.length) sh.getRange(sh.getLastRow() + 1, 1, novos.length, CAB.length).setValues(novos);
  return { ok: true, restaurados: novos.length, total: rows.length };
}


/* ===================== GESTÃO (lotes, pesagens, insumos, rações, leitura de cocho, saídas) =====================
 * Cada cadastro é uma linha da aba "Gestao". O app manda o item inteiro; vale o mais novo (coluna ts). */
const CAB_G = ['uid', 'tipo', 'ts', 'apagado', 'nome', 'dados', 'atualizado em'];
function abaGestao_() {
  const ss = planilhaFJK_();
  let sh = ss.getSheetByName('Gestao');
  if (!sh) { sh = ss.insertSheet('Gestao'); sh.appendRow(CAB_G); sh.setFrozenRows(1); }
  return sh;
}
function gestaoListar_() {
  const sh = abaGestao_(), n = sh.getLastRow();
  if (n < 2) return { ok: true, itens: [] };
  const itens = [];
  sh.getRange(2, 1, n - 1, CAB_G.length).getValues().forEach(function (r) {
    if (!r[0] || !r[5]) return;
    try { const x = JSON.parse(r[5]); x.uid = String(r[0]); x.ts = Number(r[2]) || 0; itens.push(x); } catch (e) {}
  });
  return { ok: true, itens: itens };
}
function gestaoSalvar_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = abaGestao_(), n = sh.getLastRow(), linha = {}, tsAtual = {};
    if (n >= 2) sh.getRange(2, 1, n - 1, 3).getValues().forEach(function (r, i) { if (r[0]) { linha[String(r[0])] = i + 2; tsAtual[String(r[0])] = Number(r[2]) || 0; } });
    const novas = [], uids = [], agora = new Date();
    (d.itens || []).forEach(function (x) {
      if (!x || !x.uid) return;
      const u = String(x.uid), ts = Number(x.ts) || 0;
      uids.push(u);
      if (u in tsAtual && tsAtual[u] >= ts) return;
      const row = [u, String(x.tipo || ''), ts, x.del ? 'sim' : '', String(x.nome || x.curral || x.lote || ''), JSON.stringify(x), agora];
      if (linha[u]) sh.getRange(linha[u], 1, 1, row.length).setValues([row]);
      else { novas.push(row); tsAtual[u] = ts; }
    });
    if (novas.length) sh.getRange(sh.getLastRow() + 1, 1, novas.length, CAB_G.length).setValues(novas);
    return { ok: true, uids: uids };
  } finally { lock.releaseLock(); }
}

/* =====================================================================
   BACKUP do Sistema Completo Confinamento
   - Automático: todo dia às 2h (gatilho criado por bkInstalar). Guarda os 20 mais novos.
   - Manual: pelo app (Gestão › Config. › Backup). Guarda os 10 mais novos.
   - Cada backup = 2 arquivos na pasta FJK - GESTAO DE TRATOS › BACKUP BANCO DE DADOS:
       "<AUTOMÁTICO|MANUAL> aaaa-mm-dd hh-mm - copia do sistema.json"  (para restaurar)
       "<AUTOMÁTICO|MANUAL> aaaa-mm-dd hh-mm - planilha geral"         (tudo separado em abas)
   - A cada 10 dias os 2 arquivos do automático vão por e-mail.
   Este arquivo precisa ficar por ÚLTIMO na lista de arquivos do projeto.
   Depois de colar: rode bkInstalar uma vez (autorize) e publique uma nova versão da implantação.
   ===================================================================== */
var BK = {
  PLANILHA: '1Wtpg2n4JbfiwuAVpfJrE-VohWB7zQhOZKdrw2M_bQSQ',   // SISTEMA COMPLETO CONFINAMENTO
  PASTA: '1rP4XcDsPMiQ6apvunoILfQvGRLBcnA6t',                // pasta SISTEMA COMPLETO - CONFINAMENTO
  SUBPASTA: 'Backups',
  MANTER_AUTO: 20,
  MANTER_MANUAL: 20, // manuais: guarda os 20 mais novos
  EMAIL: 'alexandre@grupofjk.com.br',
  DIAS_EMAIL: 10,
  FUSO: 'America/Sao_Paulo',
  SENHA: '1010'
};
var BK_NOMES = { insumo: 'Insumos', racao: 'Rações', lote: 'Lotes', carga: 'Batidas', leitura: 'Leituras',
  currais: 'Currais', prevdia: 'Previsto por dia', config: 'Configurações', cfgBalanca: 'Config. balança',
  prevNTr: 'Tratos por curral', tratosCad: 'Tratos cadastrados', diag: 'Diagnóstico' };

function bkPasta() {
  return orgPasta_('BACKUP');   // FJK - GESTAO DE TRATOS › BACKUP BANCO DE DADOS (Organizacao.gs)
}
function bkJson(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function bkTxt(v) { if (typeof v === 'number' || typeof v === 'boolean') return v; var s = (v instanceof Date) ? Utilities.formatDate(v, BK.FUSO, 'dd/MM/yyyy HH:mm') : v; s = (s == null) ? '' : s; if (typeof s === 'object') s = JSON.stringify(s); s = String(s); return s.length > 49000 ? s.slice(0, 49000) + '…' : s; }

/* ---------- faz um backup (tipo 'auto' ou 'manual') ---------- */
function bkFazer(tipo) {
  var lock = LockService.getScriptLock(); lock.waitLock(60000);
  try {
    var ss = SpreadsheetApp.openById(BK.PLANILHA), pasta = bkPasta();
    var agora = new Date(), carimbo = Utilities.formatDate(agora, BK.FUSO, 'yyyy-MM-dd HH-mm');
    var rot = (tipo === 'manual' ? 'MANUAL' : 'AUTOMÁTICO') + ' ' + carimbo;
    // 1) cópia do sistema (todas as abas da planilha, como estão)
    var abas = {};
    ss.getSheets().forEach(function (sh) { if (sh.getName() === LOG_ABA) return; var r = sh.getDataRange(); abas[sh.getName()] = r.getNumRows() ? r.getValues() : []; });
    var dados = { app: 'sistema-completo-confinamento', tipo: tipo, gerado: agora.toISOString(), planilha: BK.PLANILHA, abas: abas };
    var json = pasta.createFile(Utilities.newBlob(JSON.stringify(dados), 'application/json', rot + ' - copia do sistema.json'));
    // 2) planilha geral: tudo separado em abas
    var geral = SpreadsheetApp.create(rot + ' - planilha geral');
    var pri = geral.getSheets()[0];
    var poe = function (nome, linhas) {
      if (!linhas.length) return; var sh = geral.insertSheet(nome.slice(0, 90));
      var nc = linhas.reduce(function (m, l) { return Math.max(m, l.length); }, 1);
      var v = linhas.map(function (l) { var x = l.map(bkTxt); while (x.length < nc) x.push(''); return x; });
      sh.getRange(1, 1, v.length, nc).setValues(v); sh.getRange(1, 1, 1, nc).setFontWeight('bold'); sh.setFrozenRows(1);
    };
    ['Registros', 'Previsto'].forEach(function (n) { if (abas[n]) poe(n, abas[n]); });
    var gest = abas['Gestao'] || [], porTipo = {};
    for (var i = 1; i < gest.length; i++) {
      var l = gest[i]; if (String(l[3]).toLowerCase() === 'sim') continue;
      var o; try { o = JSON.parse(l[5]); } catch (e) { continue; }
      if (!o || o.del) continue; var t = o.tipo || l[1] || 'outros'; (porTipo[t] = porTipo[t] || []).push(o);
    }
    Object.keys(porTipo).sort().forEach(function (t) {
      var L = porTipo[t], ch = [];
      L.forEach(function (o) { Object.keys(o).forEach(function (k) { if (ch.indexOf(k) < 0) ch.push(k); }); });
      poe(BK_NOMES[t] || t, [ch].concat(L.map(function (o) { return ch.map(function (k) { return o[k]; }); })));
    });
    Object.keys(abas).forEach(function (n) { if (['Registros', 'Previsto', 'Gestao'].indexOf(n) < 0 && abas[n].length > 1) poe('Planilha · ' + n, abas[n]); });
    if (geral.getSheets().length > 1) geral.deleteSheet(pri); else pri.setName('Vazio');
    var arqG = DriveApp.getFileById(geral.getId()); arqG.moveTo(pasta);
    bkLimpar(pasta);
    return { ok: true, arquivo: rot, json: json.getId(), planilha: geral.getId() };
  } finally { lock.releaseLock(); }
}

/* ---------- deixa só os 20 automáticos e 20 manuais mais novos ---------- */
function bkLimpar(pasta) {
  pasta = pasta || bkPasta();
  var grupos = { auto: {}, manual: {} }, it = pasta.getFiles();
  while (it.hasNext()) {
    var f = it.next(), m = f.getName().match(/^(AUTOMÁTICO|MANUAL) (\d{4}-\d{2}-\d{2} \d{2}-\d{2})/);
    if (!m) continue; var g = grupos[m[1] === 'MANUAL' ? 'manual' : 'auto']; (g[m[2]] = g[m[2]] || []).push(f);
  }
  [['auto', BK.MANTER_AUTO], ['manual', BK.MANTER_MANUAL]].forEach(function (p) {
    var ks = Object.keys(grupos[p[0]]).sort().reverse();
    ks.slice(p[1]).forEach(function (k) { grupos[p[0]][k].forEach(function (f) { f.setTrashed(true); }); });
  });
}

/* ---------- lista para o app ---------- */
function bkListar() {
  var pasta = bkPasta(), it = pasta.getFiles(), m = {}, L = [];
  while (it.hasNext()) {
    var f = it.next(), x = f.getName().match(/^(AUTOMÁTICO|MANUAL) (\d{4}-\d{2}-\d{2} \d{2}-\d{2})/);
    if (!x) continue; var k = x[1] + ' ' + x[2]; m[k] = m[k] || { nome: k, tipo: x[1] === 'MANUAL' ? 'manual' : 'auto', criado: f.getDateCreated().toISOString() };
    if (/\.json$/.test(f.getName())) m[k].id = f.getId(); else m[k].url = f.getUrl();
  }
  Object.keys(m).forEach(function (k) { if (m[k].id) L.push(m[k]); });
  L.sort(function (a, b) { return a.criado < b.criado ? 1 : -1; });
  return L;
}

/* ---------- restaurar: volta o que estiver faltando (Registros e Gestão). Nada é apagado. ---------- */
function bkRestaurar(id) {
  var f = DriveApp.getFileById(id), d = JSON.parse(f.getBlob().getDataAsString()), ss = SpreadsheetApp.openById(BK.PLANILHA), n = 0;
  ['Registros', 'Gestao'].forEach(function (nome) {
    var bk = (d.abas || {})[nome], sh = ss.getSheetByName(nome); if (!bk || bk.length < 2 || !sh) return;
    var tem = {}, atual = sh.getDataRange().getValues(); atual.forEach(function (l) { tem[String(l[0])] = 1; });
    var falta = bk.slice(1).filter(function (l) { return l[0] !== '' && !tem[String(l[0])]; });
    if (!falta.length) return; var nc = sh.getLastColumn() || falta[0].length;
    falta = falta.map(function (l) { l = l.slice(0, nc); while (l.length < nc) l.push(''); return l; });
    sh.getRange(sh.getLastRow() + 1, 1, falta.length, nc).setValues(falta); n += falta.length;
  });
  return n;
}

/* ---------- gatilho das 2h ---------- */
function bkAutomatico() {
  var r = bkFazer('auto'); try { orgBackupCodigo('auto'); } catch (e) { console.error('codigos: ' + e); } var pr = PropertiesService.getScriptProperties();
  var ult = +pr.getProperty('bkUltEmail') || 0;
  if (Date.now() - ult >= (BK.DIAS_EMAIL - 0.5) * 86400000) { try { bkEmail(r); pr.setProperty('bkUltEmail', String(Date.now())); } catch (e) { console.error('e-mail do backup: ' + e); } }
}
function bkEmail(r) {
  var json = DriveApp.getFileById(r.json).getBlob();
  var xlsx = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + r.planilha + '/export?format=xlsx',
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getBlob().setName(r.arquivo + ' - planilha geral.xlsx');
  MailApp.sendEmail({ to: BK.EMAIL, subject: 'Backup Sistema Completo Confinamento · ' + r.arquivo,
    body: 'Backup automático do Sistema Completo Confinamento (' + r.arquivo + ').\n\nAnexos:\n- cópia do sistema (.json), para restaurar;\n- planilha geral (.xlsx), com tudo separado em abas.\n\nEste e-mail é enviado a cada ' + BK.DIAS_EMAIL + ' dias.',
    attachments: [json, xlsx] });
}
/* Rode UMA vez: cria o gatilho das 2h e tira os gatilhos de backup antigos */
function bkInstalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (/backup/i.test(t.getHandlerFunction()) || t.getHandlerFunction() === 'bkAutomatico') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('bkAutomatico').timeBased().atHour(2).everyDays(1).inTimezone(BK.FUSO).create();
  bkPasta(); return 'ok';
}
/* teste: faz um backup automático agora e manda o e-mail */
function bkTesteEmail() { var r = bkFazer('auto'); bkEmail(r); PropertiesService.getScriptProperties().setProperty('bkUltEmail', String(Date.now())); }

/* ---------- rotas do app (embrulham o doGet/doPost que já existem) ---------- */
function doGet1_(e) {
  var a = e && e.parameter && e.parameter.acao;
  if (a === 'backups') { try { return bkJson({ ok: true, backups: bkListar() }); } catch (x) { return bkJson({ ok: false, erro: String(x) }); } }
  return doGet0_(e);
}
function doPost1_(e) {
  var d = {}; try { d = JSON.parse(e.postData.contents); } catch (x) {}
  if (d.acao === 'backup') { try { var tp = d.manual === false ? 'auto' : 'manual', rr = bkFazer(tp); try { rr.codigo = orgBackupCodigo(tp); } catch (y) { rr.erroCodigo = String(y); } return bkJson(rr); } catch (x) { return bkJson({ ok: false, erro: String(x) }); } }
  if (d.acao === 'restaurar') {
    var novo = false; try { novo = /^(AUTOMÁTICO|MANUAL) /.test(DriveApp.getFileById(d.id).getName()); } catch (x) {}
    if (novo) {
      if (String(d.senha || '').trim() !== BK.SENHA) return bkJson({ ok: false, erro: 'Senha incorreta' });
      try { return bkJson({ ok: true, restaurados: bkRestaurar(d.id) }); } catch (x) { return bkJson({ ok: false, erro: String(x) }); }
    }
  }
  return doPost0_(e);
}

/* =====================================================================
   FOTOS (escore de fezes) — guarda no Google Drive, pasta
   FJK - GESTAO DE TRATOS › FOTOS › ESCORE DE FEZES
   POST {acao:'fotoSalvar', img, mini, nome}  -> {ok, id, idMini}
   GET  ?acao=fotoVer&id=...                    -> {ok, imagem(base64), tipo}
   POST {acao:'fotoApagar', ids:[...]}          -> {ok}
   O doGet/doPost do Backup.gs viraram doGet1_/doPost1_ (chamados daqui).
   ===================================================================== */
function ftPasta_(nome) {   // FJK - GESTAO DE TRATOS › ARQUIVOS › (NOTAS DE ENTRADA ou ESCORE DE FEZES)
  return orgFotos_(/^NF /.test(String(nome || '')) ? 'NOTAS DE ENTRADA' : 'ESCORE DE FEZES');
}
function ftEhArquivo_(pasta) { var it = pasta.getParents(); return it.hasNext() && it.next().getId() === ORG.FOTOS; }
function planilhaFJK_() { return SpreadsheetApp.openById(ORG.BANCO); }
function ftJson_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ftSalvar_(d) {
  var p = ftPasta_(d.nome), nome = String(d.nome || ('foto ' + Date.now())).replace(/[\\\/:*?"<>|]/g, '-');
  var f = p.createFile(Utilities.newBlob(Utilities.base64Decode(d.img), 'image/jpeg', nome + '.jpg'));
  var m = d.mini ? p.createFile(Utilities.newBlob(Utilities.base64Decode(d.mini), 'image/jpeg', nome + ' (mini).jpg')) : f;
  return { ok: true, id: f.getId(), idMini: m.getId() };
}
function ftVer_(id) {
  var f = DriveApp.getFileById(id);
  var pai = f.getParents(); if (!pai.hasNext() || !ftEhArquivo_(pai.next())) return { ok: false, erro: 'não é foto do sistema' };
  return { ok: true, imagem: Utilities.base64Encode(f.getBlob().getBytes()), tipo: 'image/jpeg' };
}
function doGet(e) {
  var a = e && e.parameter && e.parameter.acao;
  if (a === 'log') { try { return ftJson_(logLer_(e.parameter.ap)); } catch (x) { return ftJson_({ ok: false, erro: String(x) }); } }
  if (a === 'fotoVer') { try { return ftJson_(ftVer_(e.parameter.id)); } catch (x) { return ftJson_({ ok: false, erro: String(x) }); } }
  return doGet1_(e);   // no Backup.gs o doGet virou doGet1_
}
function doPost(e) {
  var d = {}; try { d = JSON.parse(e.postData.contents); } catch (x) {}
  if (d.acao === 'logAdd') { try { return ftJson_(logAdd_(d)); } catch (x) { return ftJson_({ ok: false, erro: String(x) }); } }
  if (d.acao === 'fotoSalvar') { try { return ftJson_(ftSalvar_(d)); } catch (x) { return ftJson_({ ok: false, erro: String(x) }); } }
  if (d.acao === 'fotoApagar') { try { (d.ids || []).forEach(function (id) { try { var f = DriveApp.getFileById(id); var p = f.getParents(); if (p.hasNext() && ftEhArquivo_(p.next())) f.setTrashed(true); } catch (y) {} }); return ftJson_({ ok: true }); } catch (x) { return ftJson_({ ok: false, erro: String(x) }); } }
  return doPost1_(e);  // no Backup.gs o doPost virou doPost1_
}

var ORG = {
  BANCO: '1Wtpg2n4JbfiwuAVpfJrE-VohWB7zQhOZKdrw2M_bQSQ',          // planilha FJK - GESTAO DE TRATOS - BANCO DE DADOS
  SISTEMA: 'FJK - GESTAO DE TRATOS',
  REPO: 'confinamento',                               // repositório no GitHub (FJK-AGROPECUARIA)
  RAIZ: '1rP4XcDsPMiQ6apvunoILfQvGRLBcnA6t',          // pasta FJK - GESTAO DE TRATOS
  CODIGOS: '14Uqx8Ia2ykie5QnXtcPWZrmnoZXCelsB',       // CODIGOS DO SISTEMA
  BACKUP: '1a_ViDldAozdVX6cYkEg1UhTjqR9oM6Hs',        // BACKUP BANCO DE DADOS
  FOTOS: '1z4vVLzo2P5afzBiGL9_wX7Yf8WF_D8JF',         // FOTOS
  MANTER_AUTO: 20,
  FUSO: 'America/Belem'
};
/* banco de dados deste sistema: o backup do Backup.gs (cópia .json + planilha geral) */
function orgBanco_(tipo) { return bkFazer(tipo).arquivo; }

/* =====================================================================
   ORGANIZAÇÃO FJK — pastas do Google Drive e backups (código + banco de dados)
   Pasta do sistema no Drive (ORG.RAIZ):
     CODIGOS DO SISTEMA     -> a cada backup: códigos do GitHub + do Apps Script (.zip)
     BACKUP BANCO DE DADOS  -> a cada backup: cópia do banco de dados
     FOTOS / <grupo>        -> fotos salvas pelo app (uma pasta por tipo de foto)
   Backup automático: todo dia às 2h. Guarda os 20 mais novos (código e banco).
   Backup manual: guarda os 20 mais novos.
   ===================================================================== */
function orgPasta_(k) { return DriveApp.getFolderById(ORG[k]); }
function orgFotos_(grupo) {
  var p = orgPasta_('FOTOS'), it = p.getFoldersByName(grupo);
  return it.hasNext() ? it.next() : p.createFolder(grupo);
}
function orgRotulo_(tipo) {
  return (tipo === 'manual' ? 'MANUAL' : 'AUTOMÁTICO') + ' ' + Utilities.formatDate(new Date(), ORG.FUSO, 'yyyy-MM-dd HH-mm');
}

/* ---------- códigos do sistema: GitHub (repositório inteiro) + Apps Script ---------- */
function orgBackupCodigo(tipo) {
  var rot = orgRotulo_(tipo), blobs = [], avisos = [];
  try {
    var r = UrlFetchApp.fetch('https://codeload.github.com/FJK-AGROPECUARIA/' + ORG.REPO + '/zip/refs/heads/main', { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) blobs.push(r.getBlob().setName('GitHub - ' + ORG.REPO + '.zip'));
    else avisos.push('GitHub: erro ' + r.getResponseCode());
  } catch (e) { avisos.push('GitHub: ' + e); }
  try {
    orgCodigoAppsScript_().forEach(function (f) {
      var ext = f.type === 'SERVER_JS' ? '.gs' : (f.type === 'HTML' ? '.html' : '.json');
      blobs.push(Utilities.newBlob(f.source, 'text/plain', 'Apps Script - ' + f.name + ext));
    });
  } catch (e) { avisos.push('Apps Script: ' + e); }
  if (avisos.length) blobs.push(Utilities.newBlob(avisos.join('\n'), 'text/plain', 'AVISOS.txt'));
  var arq = orgPasta_('CODIGOS').createFile(Utilities.zip(blobs, rot + ' - codigos do sistema.zip'));
  orgLimpar_('CODIGOS');
  return arq.getId();
}
function orgCodigoAppsScript_() {
  var h = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  var r = UrlFetchApp.fetch('https://script.googleapis.com/v1/projects/' + ScriptApp.getScriptId() + '/content', h);
  if (r.getResponseCode() === 200) return JSON.parse(r.getContentText()).files || [];
  var erro = 'API ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300);
  // projeto solto no Drive: exporta pelo Drive
  var r2 = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + ScriptApp.getScriptId() + '/export?mimeType=application%2Fvnd.google-apps.script%2Bjson', h);
  if (r2.getResponseCode() === 200) return (JSON.parse(r2.getContentText()).files || []).map(function (f) {
    return { name: f.name, source: f.source, type: f.type === 'server_js' ? 'SERVER_JS' : (f.type === 'html' ? 'HTML' : 'JSON') };
  });
  throw new Error(erro);
}

/* ---------- deixa só os 20 automáticos e os 20 manuais mais novos ---------- */
function orgLimpar_(k) {
  var grupos = { 'AUTOMÁTICO': {}, 'MANUAL': {} }, it = orgPasta_(k).getFiles();
  while (it.hasNext()) {
    var f = it.next(), m = f.getName().match(/^(AUTOMÁTICO|MANUAL) (\d{4}-\d{2}-\d{2} \d{2}-\d{2})/);
    if (m) (grupos[m[1]][m[2]] = grupos[m[1]][m[2]] || []).push(f);
  }
  [['AUTOMÁTICO', ORG.MANTER_AUTO], ['MANUAL', ORG.MANTER_MANUAL || 20]].forEach(function (p) {
    Object.keys(grupos[p[0]]).sort().reverse().slice(p[1]).forEach(function (c) {
      grupos[p[0]][c].forEach(function (f) { f.setTrashed(true); });
    });
  });
}

/* ---------- banco de dados em planilha: copia só as abas (sem o código) ---------- */
function orgBackupPlanilha_(ss, tipo) {
  var dest = SpreadsheetApp.create(orgRotulo_(tipo) + ' - banco de dados');
  var vazia = dest.getSheets()[0].setName('__vazia__');
  ss.getSheets().forEach(function (sh) { if (sh.getName() !== LOG_ABA) sh.copyTo(dest).setName(sh.getName()); });
  dest.deleteSheet(vazia);
  DriveApp.getFileById(dest.getId()).moveTo(orgPasta_('BACKUP'));
  orgLimpar_('BACKUP');
  return dest.getId();
}

/* ---------- backup completo (banco de dados + códigos) ---------- */
function orgBackup(tipo) {
  tipo = tipo === 'manual' ? 'manual' : 'auto';
  var r = { ok: true, tipo: tipo };
  try { r.banco = orgBanco_(tipo); } catch (e) { r.ok = false; r.erroBanco = String(e); }
  try { r.codigo = orgBackupCodigo(tipo); } catch (e) { r.ok = false; r.erroCodigo = String(e); }
  console.log(JSON.stringify(r));
  return r;
}
function orgBackupAutomatico() { return orgBackup('auto'); }
/* rode pelo editor quando quiser um backup manual agora */
function orgBackupManual() { return orgBackup('manual'); }
/* rode UMA vez pelo editor: cria o gatilho diário das 2h */
function orgInstalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'orgBackupAutomatico') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('orgBackupAutomatico').timeBased().atHour(2).everyDays(1).inTimezone(ORG.FUSO).create();
  return 'ok';
}



/* ================= LOG DE AÇÕES (Usuários › Histórico) =================
   Cada aparelho envia o que viu e o que alterou. Fica só nesta aba (não vai para o app nem para o backup).
   Guarda 30 dias; o mais antigo é apagado sozinho.
   POST {acao:'logAdd', ap, pessoa, itens:[{t, tp, o}]}  -> {ok, n}
   GET  ?acao=log&ap=<código>                           -> {ok, itens:[{t, tp, o}]} (mais novo primeiro)   */
var LOG_ABA = 'Log de ações', LOG_DIAS = 30;
function logAba_() {
  var ss = planilhaFJK_(), sh = ss.getSheetByName(LOG_ABA);
  if (!sh) {
    sh = ss.insertSheet(LOG_ABA);
    sh.getRange(1, 1, 1, 6).setValues([['ts', 'Data e hora', 'Aparelho', 'Pessoa', 'Tipo', 'Ação']]).setFontWeight('bold').setBackground('#2e6b2f').setFontColor('#ffffff');
    sh.setFrozenRows(1); sh.hideColumns(1); sh.getRange('B:B').setNumberFormat('dd/MM/yyyy HH:mm:ss');
  }
  return sh;
}
function logAdd_(d) {
  var it = (d.itens || []).filter(function (x) { return x && x.t; }).slice(0, 2000);
  if (!it.length) return { ok: true, n: 0 };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = logAba_(), ap = String(d.ap || ''), pe = String(d.pessoa || '');
    var rows = it.map(function (x) { return [+x.t, new Date(+x.t), ap, pe, String(x.tp || ''), String(x.o || '').slice(0, 1000)]; });
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 6).setValues(rows);
    logLimpar_(sh);
    return { ok: true, n: rows.length };
  } finally { lock.releaseLock(); }
}
function logLimpar_(sh) {
  var n = sh.getLastRow() - 1; if (n < 1) return;
  var lim = Date.now() - LOG_DIAS * 864e5, v = sh.getRange(2, 1, Math.min(n, 5000), 1).getValues(), k = 0;
  while (k < v.length && (+v[k][0] || 0) < lim) k++;
  if (k) sh.deleteRows(2, k);
}
function logLer_(ap) {
  var sh = planilhaFJK_().getSheetByName(LOG_ABA); if (!sh || sh.getLastRow() < 2) return { ok: true, itens: [] };
  var lim = Date.now() - LOG_DIAS * 864e5, v = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues(), out = [];
  for (var i = 0; i < v.length; i++) { var r = v[i]; if ((!ap || String(r[2]) === String(ap)) && +r[0] >= lim) out.push({ t: +r[0], ap: r[2], pe: r[3], tp: r[4], o: r[5] }); }
  out.sort(function (a, b) { return b.t - a.t; });
  return { ok: true, itens: out.slice(0, ap ? 5000 : 30000) };
}
