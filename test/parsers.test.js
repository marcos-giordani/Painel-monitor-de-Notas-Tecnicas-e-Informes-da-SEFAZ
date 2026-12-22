'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/parsers');

const FONTE_NFE = { id: 'nfe-nt', doc: 'NF-e/NFC-e', padrao: 'Nota Técnica', url: 'https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=X' };

// Estruturas reais dos portais (reduzidas).
const LISTA_NFE = `
<p class="tituloSessao">Documentos vigentes</p><div class="indentacaoNormal">
<p><a target="_blank" href="exibirArquivo.aspx?conteudo=abc="><span class="tituloConteudo">Nota Técnica 2026.013 v.1.00 - Publicada em 18/12/2026 </span></a><br />Nota técnica &#233; sobre o Imposto Seletivo<br /></p>
<p><a target="_blank" href="exibirArquivo.aspx?conteudo=def="><span class="tituloConteudo">Informe Técnico 2026.004 v1.00 - Publicado em 18/12/2026 </span></a><br />Divulga tabela<br /></p></div>
<p class="tituloSessao">Documentos não vigentes</p>
<p><a target="_blank" href="exibirArquivo.aspx?conteudo=ghi="><span class="tituloConteudo">Nota Técnica 2025.002 v.1.53 - Publicada em 30/10/2026 </span></a><br />Antiga<br /></p>`;

test('parseLista: título, tipo, versão, data, link absoluto e vigência', () => {
  const r = P.parseLista(LISTA_NFE, FONTE_NFE);
  assert.equal(r.length, 3);
  assert.deepEqual([r[0].tipo, r[0].versao, r[0].data, r[0].vigente], ['Nota Técnica', '1.00', '2026-12-18', true]);
  assert.equal(r[0].titulo, 'Nota Técnica 2026.013 v.1.00');
  assert.equal(r[0].descricao, 'Nota técnica é sobre o Imposto Seletivo');
  assert.equal(r[0].link, 'https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=abc=');
  assert.equal(r[1].tipo, 'Informe Técnico'); // "Publicado" (masculino) também é reconhecido
  assert.equal(r[2].vigente, false);
});

test('parseLista: título de seção por ano vale como ano quando o item não tem data (CT-e antigo)', () => {
  const html = `<p class="tituloSessao">2018</p><p><a href="&#xD;&#xA; exibirArquivo.aspx?conteudo=zzz="><span class="tituloConteudo">Nota Técnica 2017.003 - v 1.03</span></a><br />Algo<br /></p>`;
  const [i] = P.parseLista(html, { ...FONTE_NFE, doc: 'CT-e' });
  assert.equal(i.data, null);
  assert.equal(i.ano, '2018');
  assert.equal(i.link, 'https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=zzz='); // href com quebra de linha no início
});

test('parseLista: reconhece data com ano de 2 dígitos e por extenso', () => {
  assert.equal(P.paraISO('DFe - Nota Técnica 2024.001.v.1.10 - Publicada em 11/12/24'), '2024-12-11');
  assert.equal(P.paraISO('Ato conjunto RFB/CGIBS Nº 12, de 9 de dezembro de 2026'), '2026-12-09');
  assert.equal(P.paraISO('Ato Conjunto nº 7, de 11 de novembro DE 2026'), '2026-11-11');
  assert.equal(P.paraISO('Ato Técnico Conjunto nº 16/2026'), null);
});

test('parseLista: aplica o filtro de exclusão da fonte', () => {
  const html = `<p><a href="a"><span class="tituloConteudo">Nota Técnica BP-e 2026.006 v1.00 - Publicada em 07/12/2026</span></a><br />x<br /></p>
                <p><a href="b"><span class="tituloConteudo">Nota Técnica CT-e 2026.004 v1.02 - Publicada em 03/12/2026</span></a><br />y<br /></p>`;
  const r = P.parseLista(html, { ...FONTE_NFE, doc: 'CT-e', excluir: /BP-?e/i });
  assert.deepEqual(r.map((i) => i.titulo), ['Nota Técnica CT-e 2026.004 v1.02']);
});

test('parseHome: lê o quadro de informes e classifica atos de IBS/CBS', () => {
  const html = `<table><tr><td>
    <a id="x_hlkDataInforme" href="informe.aspx">15/12/2026</a>
    <a id="x_hlkTituloInforme" class="linkInformes" href="informe.aspx?informe=192">Publicado Ato conjunto RFB/CGIBS N&#186; 12, de 9 de dezembro de 2026.</a></td></tr>
    <tr><td><a id="y_hlkDataInforme" href="informe.aspx">07/12/2026</a>
    <a id="y_hlkTituloInforme" class="linkInformes" href="informe.aspx?informe=190">Publicado o Pacote de Liberação nº 010i v.1.02</a></td></tr></table>`;
  const r = P.parseHome(html, { id: 'nfe-home', doc: 'NF-e/NFC-e', url: 'https://www.nfe.fazenda.gov.br/portal/principal.aspx' });
  assert.equal(r.length, 2);
  assert.deepEqual([r[0].doc, r[0].tipo, r[0].data], ['IBS/CBS', 'Ato', '2026-12-15']);
  assert.deepEqual([r[1].doc, r[1].tipo], ['NF-e/NFC-e', 'Aviso do portal']);
  assert.equal(r[0].link, 'https://www.nfe.fazenda.gov.br/portal/informe.aspx?informe=192');
});

test('parseMdfe: lê os artigos do portal da SVRS', () => {
  const html = `<article class="conteudo-lista__item clearfix"><header>
    <time class="conteudo-lista__item__datahora" datetime=" 29/05/2026"> 29/05/2026 </time>
    <h2 class="conteudo-lista__item__titulo"><a href="#" onclick="x()">Nota T&#233;cnica 2026.001</a></h2></header>
    <p><p class="MsoNormal">Esta NT dispõe sobre regra de validação do MDFe</p></p></article>`;
  const [i] = P.parseMdfe(html, { id: 'mdfe', doc: 'MDF-e', url: 'https://dfe-portal.svrs.rs.gov.br/Mdfe/Documentos' });
  assert.deepEqual([i.doc, i.tipo, i.titulo, i.data], ['MDF-e', 'Nota Técnica', 'Nota Técnica 2026.001', '2026-05-29']);
  assert.match(i.descricao, /regra de validação do MDFe/);
});

test('chaveDoAto: distingue Ato Conjunto de Ato Técnico Conjunto e ignora o que não é ato', () => {
  assert.equal(P.chaveDoAto('Ato conjunto RFB/CGIBS Nº 12, de 9 de dezembro de 2026'), 'A-12');
  assert.equal(P.chaveDoAto('Ato Técnico Conjunto nº 08/2026'), 'AT-8');
  assert.equal(P.chaveDoAto('Nota Técnica 2026.013 v.1.00'), null);
});
