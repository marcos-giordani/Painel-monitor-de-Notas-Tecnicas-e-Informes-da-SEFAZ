'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../src/estado');

const AGORA = new Date('2026-12-22T12:00:00Z');
const item = (id, o = {}) => ({ id, data: '2026-12-20', ano: '2026', ...o });

test('base inicial: nada vira novo e tudo fica marcado como já existente', () => {
  const r = E.registrarNovidades(null, [item('a'), item('b')], { agora: AGORA });
  assert.equal(r.primeira, true);
  assert.deepEqual(r.novos, []);
  assert.deepEqual(r.estado.vistos, { a: null, b: null });
});

test('depois da base: só o item inédito e recente é novo, e recebe novoDesde', () => {
  const base = E.registrarNovidades(null, [item('a')], { agora: AGORA }).estado;
  const itens = [item('a'), item('c')];
  const r = E.registrarNovidades(base, itens, { agora: AGORA });
  assert.deepEqual(r.novos.map((i) => i.id), ['c']);
  assert.equal(r.estado.vistos.c, AGORA.toISOString());
  assert.equal(itens[0].novoDesde, null);
  assert.equal(itens[1].novoDesde, AGORA.toISOString());
});

test('item antigo que o leitor passou a reconhecer agora é registrado, mas não gera aviso', () => {
  const base = { vistos: {} };
  const r = E.registrarNovidades(base, [item('velho', { data: '2025-01-10', ano: '2025' })], { agora: AGORA });
  assert.deepEqual(r.novos, []);
  assert.ok('velho' in r.estado.vistos);
});

test('item sem data: só avisa se for do ano corrente', () => {
  const r = E.registrarNovidades({ vistos: {} }, [item('atual', { data: null, ano: '2026' }), item('antigo', { data: null, ano: '2019' })], { agora: AGORA });
  assert.deepEqual(r.novos.map((i) => i.id), ['atual']);
});

test('gravar/carregar: ida e volta atômica e tolerância a arquivo ausente ou corrompido', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'painelnt-'));
  const arq = path.join(dir, 'estado.json');
  assert.equal(E.carregar(arq), null);
  E.gravar(arq, { vistos: { x: null } });
  assert.deepEqual(E.carregar(arq), { vistos: { x: null } });
  assert.equal(fs.existsSync(arq + '.tmp'), false);
  fs.writeFileSync(arq, '{quebrado');
  assert.equal(E.carregar(arq), null);
  fs.rmSync(dir, { recursive: true, force: true });
});
