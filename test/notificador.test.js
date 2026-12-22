'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montarScript, APP_ID } = require('../src/notificador');

const OPC = { icone: "C:\\Users\\usuario\\Painel 'NT'\\assets\\icone.png", url: 'http://localhost:8787/' };

test('script do aviso: usa o app próprio (não o PowerShell) e abre o painel ao clicar', () => {
  const s = montarScript('Nova publicação: CT-e', 'Nota Técnica: NT 2026.004 v1.02', OPC);
  assert.ok(s.includes(`CreateToastNotifier('${APP_ID}')`));
  assert.ok(!s.includes('WindowsPowerShell'));
  assert.ok(s.includes('activationType="protocol" launch="http://localhost:8787/"'));
  assert.ok(s.includes("DisplayName -Value 'Painel de NTs'"));
});

test('script do aviso: texto com aspas e símbolos de XML não quebra o PowerShell nem o XML', () => {
  const s = montarScript(`Título <b> & "x"`, `Corpo O'Neil & cia`, OPC);
  assert.ok(s.includes('Título &lt;b&gt; &amp; &quot;x&quot;'));
  assert.ok(s.includes("Corpo O''Neil &amp; cia")); // aspa simples dobrada para o PowerShell
  assert.ok(s.includes("Painel ''NT''")); // caminho do ícone com aspa simples
});

test('script do aviso: limita o tamanho do texto', () => {
  const s = montarScript('T'.repeat(500), 'C'.repeat(500), OPC);
  assert.ok(!s.includes('T'.repeat(121)));
  assert.ok(!s.includes('C'.repeat(201)));
});
