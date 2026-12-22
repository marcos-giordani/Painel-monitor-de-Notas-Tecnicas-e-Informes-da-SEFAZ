'use strict';
/*
  Painel de NTs e Informes — servidor local.
  - Consulta os portais a cada N minutos (config.json), guarda o que já viu e avisa no Windows quando surge algo novo.
  - Serve o painel em http://localhost:<porta> e a API JSON usada por ele.
  - Só escuta em 127.0.0.1 e recusa Host diferente de localhost (proteção contra DNS rebinding).
  Sem dependências externas: só Node.js. Ver README.md.
*/
const http = require('http');
const fs = require('fs');
const path = require('path');

const configModulo = require('./src/config');
const logModulo = require('./src/log');
const estado = require('./src/estado');
const { FONTES } = require('./src/fontes');
const { coletar } = require('./src/coletor');
const { criarDownloader } = require('./src/rede');
const notificador = require('./src/notificador');

const config = configModulo.carregar();
const log = logModulo.criar(config.raiz);
const { toast, notificarNovos } = notificador.criar({ raiz: config.raiz, url: `http://localhost:${config.porta}/`, log });
const baixar = criarDownloader(config.raiz);
const ARQUIVO_ESTADO = path.join(config.raiz, 'estado.json');
const ARQUIVO_TAREFAS = path.join(config.raiz, 'tarefas.json');
const PUBLICO = path.join(config.raiz, 'public');
const INTERVALO_MS = config.intervaloMinutos * 60 * 1000;
const INTERVALO_MIN_ENTRE_ATUALIZACOES_MS = 20 * 1000; // Ctrl+F5 repetido não martela os portais

const ESTATICOS = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/estilo.css': ['estilo.css', 'text/css; charset=utf-8'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
};
const CABECALHOS_BASE = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

// ---------- ciclo de consulta ----------
let ultimo = null; // última resposta da API
let ultimaConsultaEm = 0;
let emAndamento = null;
let proximaEm = null;

async function consultar() {
  const { itens, fontes } = await coletar(FONTES, baixar, (f, e) => log(`falha em ${f.nome}: ${e.message}`));
  const falhou = fontes.some((f) => !f.ok);
  const { estado: atual, novos, primeira } = estado.registrarNovidades(estado.carregar(ARQUIVO_ESTADO), itens);
  // Se a base inicial saiu incompleta (fonte fora do ar), não grava: a próxima consulta refaz a base inteira.
  if (!(primeira && falhou)) {
    try { estado.gravar(ARQUIVO_ESTADO, atual); } catch (e) { log(`erro ao gravar estado: ${e.message}`); }
  }
  if (novos.length && config.notificacoes) notificarNovos(novos);

  ultimaConsultaEm = Date.now();
  proximaEm = new Date(ultimaConsultaEm + INTERVALO_MS).toISOString();
  ultimo = { atualizadoEm: new Date(ultimaConsultaEm).toISOString(), proximaEm, baseInicial: primeira, itens, fontes };
  log(`consulta ok: ${itens.length} itens, ${novos.length} novos, ${fontes.filter((f) => !f.ok).length} fonte(s) com falha`);
  return ultimo;
}
function consultarUmaVez() {
  if (!emAndamento) emAndamento = consultar().finally(() => { emAndamento = null; });
  return emAndamento;
}
let temporizador = null;
function agendar() {
  temporizador = setTimeout(async () => {
    try { await consultarUmaVez(); } catch (e) { log(`erro na consulta agendada: ${e.message}`); }
    agendar();
  }, INTERVALO_MS);
}

// ---------- HTTP ----------
const hostPermitido = (host) => {
  const h = String(host || '').toLowerCase();
  return h === `localhost:${config.porta}` || h === `127.0.0.1:${config.porta}`;
};
function responder(res, status, corpo, tipo = 'application/json; charset=utf-8') {
  res.writeHead(status, { ...CABECALHOS_BASE, 'Content-Type': tipo });
  res.end(corpo);
}
const json = (res, status, obj) => responder(res, status, JSON.stringify(obj));
function lerTarefas() {
  try { return configModulo.lerJson(ARQUIVO_TAREFAS); } catch (e) { log(`tarefas.json inválido: ${e.message}`); return []; }
}

const servidor = http.createServer(async (req, res) => {
  try {
    if (!hostPermitido(req.headers.host)) return json(res, 403, { erro: 'Host não permitido' });
    const url = new URL(req.url, `http://localhost:${config.porta}`);

    if (req.method === 'GET' && url.pathname === '/api/dados') {
      const forcar = url.searchParams.get('refresh') === '1';
      if (!ultimo || (forcar && Date.now() - ultimaConsultaEm > INTERVALO_MIN_ENTRE_ATUALIZACOES_MS)) await consultarUmaVez();
      return json(res, 200, { ...ultimo, tarefas: lerTarefas(), intervaloMinutos: config.intervaloMinutos, mesesVisiveis: config.mesesVisiveis });
    }
    if (req.method === 'GET' && url.pathname === '/api/saude') {
      return json(res, 200, { ok: true, desde: new Date(Date.now() - process.uptime() * 1000).toISOString(), ultimaConsulta: ultimo && ultimo.atualizadoEm, proximaConsulta: proximaEm, fontesComFalha: ultimo ? ultimo.fontes.filter((f) => !f.ok).map((f) => f.nome) : [] });
    }
    if (req.method === 'POST' && url.pathname === '/api/testar-notificacao') {
      toast('Painel de NTs', 'Teste: se você leu isso no canto da tela, os avisos estão funcionando. Clique para abrir o painel.');
      return json(res, 200, { ok: true, mensagem: 'Aviso de teste enviado. Olhe o canto da tela.' });
    }
    if (req.method === 'GET' && ESTATICOS[url.pathname]) {
      const [arquivo, tipo] = ESTATICOS[url.pathname];
      return responder(res, 200, fs.readFileSync(path.join(PUBLICO, arquivo)), tipo);
    }
    return json(res, 404, { erro: 'Não encontrado' });
  } catch (e) {
    log(`erro no servidor: ${e.message}`);
    return json(res, 500, { erro: 'Erro interno' });
  }
});

servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log(`O painel já está rodando em http://localhost:${config.porta}`); process.exit(0); }
  throw e;
});

function encerrar(sinal) {
  log(`encerrando (${sinal})`);
  clearTimeout(temporizador);
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', () => encerrar('SIGINT'));
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('unhandledRejection', (e) => log(`promessa rejeitada sem tratamento: ${e && e.message}`));

servidor.listen(config.porta, '127.0.0.1', () => {
  log(`Painel de NTs em http://localhost:${config.porta} (consulta a cada ${config.intervaloMinutos} min, janela de ${config.mesesVisiveis} meses)`);
  consultarUmaVez().catch((e) => log(`erro na primeira consulta: ${e.message}`)).finally(agendar);
});
