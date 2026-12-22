'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const PADRAO = Object.freeze({
  porta: 8787,
  intervaloMinutos: 15,
  mesesVisiveis: 3,
  notificacoes: true,
});

function inteiroPositivo(v, padrao) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : padrao;
}

/** Lê config.json (opcional) e valida os valores. Valor inválido cai no padrão, sem derrubar o painel. */
/** Lê um arquivo JSON tolerando BOM (o Bloco de Notas e o PowerShell 5 costumam gravar UTF-8 com BOM). */
function lerJson(arquivo) {
  return JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^﻿/, ''));
}

function carregar(arquivo = path.join(RAIZ, 'config.json')) {
  let usuario = {};
  try {
    usuario = lerJson(arquivo);
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(`config.json inválido (${e.message}); usando os valores padrão.`);
  }
  return Object.freeze({
    raiz: RAIZ,
    porta: inteiroPositivo(usuario.porta, PADRAO.porta),
    intervaloMinutos: inteiroPositivo(usuario.intervaloMinutos, PADRAO.intervaloMinutos),
    mesesVisiveis: inteiroPositivo(usuario.mesesVisiveis, PADRAO.mesesVisiveis),
    notificacoes: typeof usuario.notificacoes === 'boolean' ? usuario.notificacoes : PADRAO.notificacoes,
  });
}

module.exports = { carregar, lerJson, PADRAO, RAIZ };
