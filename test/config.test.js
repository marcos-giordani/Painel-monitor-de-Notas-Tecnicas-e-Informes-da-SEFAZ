'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { carregar, PADRAO } = require('../src/config');

function comArquivo(conteudo, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'painelnt-cfg-'));
  const arq = path.join(dir, 'config.json');
  if (conteudo !== null) fs.writeFileSync(arq, conteudo);
  try { return fn(arq); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('config: arquivo ausente usa os padrões', () => {
  comArquivo(null, (arq) => assert.equal(carregar(arq).intervaloMinutos, PADRAO.intervaloMinutos));
});

test('config: lê os valores do arquivo', () => {
  comArquivo('{"intervaloMinutos": 60, "mesesVisiveis": 6, "notificacoes": false}', (arq) => {
    const c = carregar(arq);
    assert.deepEqual([c.intervaloMinutos, c.mesesVisiveis, c.notificacoes], [60, 6, false]);
  });
});

test('config: tolera BOM no início do arquivo (PowerShell 5 / Bloco de Notas)', () => {
  comArquivo('﻿{"intervaloMinutos": 60}', (arq) => assert.equal(carregar(arq).intervaloMinutos, 60));
});

test('config: valor inválido volta ao padrão sem derrubar o painel', () => {
  comArquivo('{"intervaloMinutos": -5, "porta": "abc", "notificacoes": "sim"}', (arq) => {
    const c = carregar(arq);
    assert.deepEqual([c.intervaloMinutos, c.porta, c.notificacoes], [PADRAO.intervaloMinutos, PADRAO.porta, PADRAO.notificacoes]);
  });
  comArquivo('{quebrado', (arq) => assert.equal(carregar(arq).intervaloMinutos, PADRAO.intervaloMinutos));
});
