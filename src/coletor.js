'use strict';
const { POR_TIPO_DE_FONTE, chaveDoAto, numeroDoAto } = require('./parsers');

const NUMERO_NT = /\d{4}\.\d{3}/g;

/**
 * Junta os itens de todas as fontes numa lista única e ordenada:
 *  1. descarta avisos da home que só repetem NT/Informe/Ato já listado;
 *  2. usa a data do aviso da home para atos que a lista não data;
 *  3. estima a data de Atos Técnicos sem data pela numeração (vêm depois do último ato datado de número menor);
 *  4. remove duplicados e ordena do mais recente para o mais antigo.
 */
function consolidar(brutos) {
  const numerosNasListas = new Set();
  const atosNasListas = new Set();
  for (const i of brutos.filter((x) => !x.origemHome)) {
    (i.titulo.match(NUMERO_NT) || []).forEach((n) => numerosNasListas.add(n));
    const c = chaveDoAto(i.titulo);
    if (c) atosNasListas.add(c);
  }

  const itens = [];
  const ids = new Set();
  const datasDaHome = {};
  for (const i of brutos) {
    if (i.origemHome) {
      const numeros = i.titulo.match(NUMERO_NT) || [];
      if (numeros.length && numeros.every((n) => numerosNasListas.has(n))) continue;
      const c = chaveDoAto(i.titulo);
      if (c && atosNasListas.has(c)) { if (i.data) datasDaHome[c] = i.data; continue; }
      if (c) atosNasListas.add(c);
    }
    i.id = `${i.fonte}|${i.titulo}|${i.versao}`; // sem a data: ela pode ser inferida depois sem gerar aviso falso
    if (ids.has(i.id)) continue;
    ids.add(i.id);
    delete i.origemHome;
    itens.push(i);
  }

  for (const i of itens) {
    if (!i.data) {
      const c = chaveDoAto(i.titulo);
      if (c && datasDaHome[c]) { i.data = datasDaHome[c]; i.ano = i.data.slice(0, 4); }
    }
  }
  for (const i of itens) {
    i.ref = i.data || (i.ano ? `${i.ano}-01-01` : '');
    if (!i.data && i.tipo === 'Ato Técnico' && i.ano) {
      const n = numeroDoAto(i.titulo);
      const anteriores = itens
        .filter((o) => o.data && o.tipo === i.tipo && o.ano === i.ano && numeroDoAto(o.titulo) < n)
        .sort((a, b) => numeroDoAto(b.titulo) - numeroDoAto(a.titulo));
      if (anteriores.length) { i.ref = anteriores[0].data; i.aprox = true; }
    }
  }
  itens.sort((a, b) => b.ref.localeCompare(a.ref) || numeroDoAto(b.titulo) - numeroDoAto(a.titulo));
  return itens;
}

/** Consulta todas as fontes, uma a uma (para não sobrecarregar os portais). Uma fonte com falha não derruba as outras. */
async function coletar(fontes, baixar, aoFalhar = () => {}) {
  const brutos = [];
  const status = [];
  for (const f of fontes) {
    try {
      const html = await baixar(f);
      const itens = POR_TIPO_DE_FONTE[f.tipo](html, f);
      if (!itens.length) throw new Error('nenhum item reconhecido (o portal pode ter mudado o layout)');
      status.push({ id: f.id, nome: f.nome, ok: true, qtd: itens.length, url: f.url });
      brutos.push(...itens);
    } catch (e) {
      const erro = String(e.message || e).slice(0, 180);
      status.push({ id: f.id, nome: f.nome, ok: false, erro, url: f.url });
      aoFalhar(f, e);
    }
  }
  return { itens: consolidar(brutos), fontes: status };
}

module.exports = { coletar, consolidar };
