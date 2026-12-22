'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { consolidar, coletar } = require('../src/coletor');

const item = (o) => ({ fonte: 'f', doc: 'NF-e/NFC-e', tipo: 'Nota Técnica', versao: '', data: null, ano: null, descricao: '', link: 'https://x', vigente: true, ...o });

test('consolidar: aviso da home que só repete NT já listada é descartado', () => {
  const r = consolidar([
    item({ fonte: 'nfe-nt', titulo: 'Nota Técnica 2026.013 v.1.00', versao: '1.00', data: '2026-12-18', ano: '2026' }),
    item({ fonte: 'nfe-home', titulo: 'Publicada Nota Técnica 2026.013 v.1.00 referente ao Imposto Seletivo', tipo: 'Aviso do portal', data: '2026-12-18', origemHome: true }),
  ]);
  assert.equal(r.length, 1);
  assert.equal(r[0].fonte, 'nfe-nt');
});

test('consolidar: ato sem data na lista herda a data do aviso da home, que é descartado', () => {
  const r = consolidar([
    item({ fonte: 'rtc-atos-tec', doc: 'IBS/CBS', tipo: 'Ato Técnico', titulo: 'Ato Técnico Conjunto nº 14/2026', ano: '2026' }),
    item({ fonte: 'nfe-home', doc: 'IBS/CBS', tipo: 'Ato Técnico', titulo: 'Publicado Ato Técnico Conjunto nº 14/2026', data: '2026-12-07', origemHome: true }),
  ]);
  assert.equal(r.length, 1);
  assert.equal(r[0].data, '2026-12-07');
  assert.equal(r[0].ref, '2026-12-07');
  assert.equal(r[0].aprox, undefined);
});

test('consolidar: Ato Técnico sem nenhuma data é estimado pela numeração (nunca antes do último datado menor)', () => {
  const r = consolidar([
    item({ fonte: 'rtc-atos-tec', doc: 'IBS/CBS', tipo: 'Ato Técnico', titulo: 'Ato Técnico Conjunto nº 14/2026', data: '2026-12-07', ano: '2026' }),
    item({ fonte: 'rtc-atos-tec', doc: 'IBS/CBS', tipo: 'Ato Técnico', titulo: 'Ato Técnico Conjunto nº 16/2026', ano: '2026' }),
    item({ fonte: 'rtc-atos-tec', doc: 'IBS/CBS', tipo: 'Ato Técnico', titulo: 'Ato Técnico Conjunto nº 1/2026', ano: '2026' }),
  ]);
  const n16 = r.find((i) => /16\/2026/.test(i.titulo));
  const n1 = r.find((i) => /nº 1\/2026/.test(i.titulo));
  assert.equal(n16.ref, '2026-12-07');
  assert.equal(n16.aprox, true);
  assert.equal(n1.ref, '2026-01-01'); // sem ato datado de número menor: fica só com o ano
  assert.equal(n1.aprox, undefined);
});

test('consolidar: ordena do mais recente para o mais antigo e remove duplicados', () => {
  const r = consolidar([
    item({ fonte: 'a', titulo: 'NT A', data: '2026-10-01', ano: '2026' }),
    item({ fonte: 'a', titulo: 'NT B', data: '2026-12-01', ano: '2026' }),
    item({ fonte: 'a', titulo: 'NT B', data: '2026-12-01', ano: '2026' }),
  ]);
  assert.deepEqual(r.map((i) => i.titulo), ['NT B', 'NT A']);
});

test('coletar: uma fonte com falha não derruba as outras e fica registrada', async () => {
  const fontes = [
    { id: 'boa', nome: 'Boa', tipo: 'lista', doc: 'CT-e', url: 'https://x/', padrao: 'Nota Técnica' },
    { id: 'ruim', nome: 'Ruim', tipo: 'lista', doc: 'CT-e', url: 'https://y/', padrao: 'Nota Técnica' },
    { id: 'vazia', nome: 'Vazia', tipo: 'lista', doc: 'CT-e', url: 'https://z/', padrao: 'Nota Técnica' },
  ];
  const baixar = async (f) => {
    if (f.id === 'ruim') throw new Error('rede caiu');
    if (f.id === 'vazia') return '<html>layout novo</html>';
    return '<p><a href="a"><span class="tituloConteudo">Nota Técnica CT-e 2026.004 v1.02 - Publicada em 03/12/2026</span></a><br />ok<br /></p>';
  };
  const falhas = [];
  const r = await coletar(fontes, baixar, (f) => falhas.push(f.id));
  assert.equal(r.itens.length, 1);
  assert.deepEqual(r.fontes.map((f) => [f.id, f.ok]), [['boa', true], ['ruim', false], ['vazia', false]]);
  assert.match(r.fontes[1].erro, /rede caiu/);
  assert.match(r.fontes[2].erro, /nenhum item reconhecido/);
  assert.deepEqual(falhas, ['ruim', 'vazia']);
});
