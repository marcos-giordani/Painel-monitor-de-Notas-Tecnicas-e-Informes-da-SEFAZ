'use strict';
/*
  Leitores (parsers) das páginas dos portais. Funções puras: recebem HTML e devolvem itens.
  Se um portal mudar o layout, o sintoma é "nenhum item reconhecido" naquela fonte (ver coletor.js),
  e o conserto fica concentrado aqui, coberto por test/parsers.test.js.

  Item: { fonte, doc, tipo, titulo, versao, data (YYYY-MM-DD | null), ano, descricao, link, vigente }
*/

const ENTIDADES = {
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', acirc: 'â', ecirc: 'ê', ocirc: 'ô',
  atilde: 'ã', otilde: 'õ', ccedil: 'ç', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  Atilde: 'Ã', Otilde: 'Õ', Ccedil: 'Ç', agrave: 'à', nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', ordm: 'º', ordf: 'ª',
};
const MESES = {
  janeiro: '01', fevereiro: '02', 'março': '03', marco: '03', abril: '04', maio: '05', junho: '06',
  julho: '07', agosto: '08', setembro: '09', outubro: '10', novembro: '11', dezembro: '12',
};
const LIMITE_DESCRICAO = 220;

const decodificar = (s) => String(s)
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&([a-zA-Z]+);/g, (m, nome) => (ENTIDADES[nome] !== undefined ? ENTIDADES[nome] : m));

const texto = (html) => decodificar(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const resumir = (s) => (s.length > LIMITE_DESCRICAO ? s.slice(0, LIMITE_DESCRICAO - 3) + '...' : s);

/** Reconhece dd/mm/aaaa, dd/mm/aa e "9 de dezembro de 2026". Devolve AAAA-MM-DD ou null. */
function paraISO(s) {
  const t = s || '';
  let m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(t);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /(\d{2})\/(\d{2})\/(\d{2})(?!\d)/.exec(t);
  if (m) return `20${m[3]}-${m[2]}-${m[1]}`;
  m = /(\d{1,2})\s*(?:º|o)?\s*de\s+([A-Za-zçÇ]+)\s+de\s+(\d{4})/i.exec(t);
  if (m && MESES[m[2].toLowerCase()]) return `${m[3]}-${MESES[m[2].toLowerCase()]}-${String(m[1]).padStart(2, '0')}`;
  return null;
}
const anoNoTexto = (s) => { const m = /(20\d{2})/.exec(s || ''); return m ? m[1] : null; };

function classificarTipo(titulo, padrao) {
  if (/Informe T[ée]cnico/i.test(titulo)) return 'Informe Técnico';
  if (/Ato T[ée]cnico/i.test(titulo)) return 'Ato Técnico';
  if (/\bAto\b/i.test(titulo)) return 'Ato';
  if (/Nota T[ée]cnica|^NT\b|Nota_Tecnica/i.test(titulo)) return 'Nota Técnica';
  if (/Schemas?/i.test(titulo)) return 'Pacote de schemas';
  if (/Tabela/i.test(titulo)) return 'Tabela';
  return padrao || 'Documento';
}
const extrairVersao = (t) => { const m = /\bv\.?\s?(\d+\.\d+\w*)/i.exec(t); return m ? m[1] : ''; };

/** Identifica um ato pelo número ("A-12", "AT-14"), para casar o mesmo ato vindo de fontes diferentes. */
function chaveDoAto(titulo) {
  if (!/\bAto\b/i.test(titulo)) return null;
  const m = /\bn[ºo°]?\s*(\d+)/i.exec(titulo);
  return m ? `${/T[ée]cnico/i.test(titulo) ? 'AT' : 'A'}-${Number(m[1])}` : null;
}
function numeroDoAto(titulo) {
  const m = /n[ºo°]?\s*(\d+)\s*\/\s*20\d{2}/i.exec(titulo) || /\bN[ºo°]\s*(\d+)/i.exec(titulo);
  return m ? Number(m[1]) : 0;
}

/** Páginas "listaConteudo": <a href><span class="tituloConteudo">Título - Publicada em dd/mm/aaaa</span></a><br/>descrição */
function parseLista(html, fonte) {
  const corte = html.search(/Documentos n[ãa]o vigentes/i);
  const secoes = [];
  const reSecao = /class="tituloSessao">\s*(\d{4})\s*</g;
  let s;
  while ((s = reSecao.exec(html))) secoes.push({ pos: s.index, ano: s[1] });

  const re = /<a[^>]*href="([^"]*)"[^>]*>\s*<span class="tituloConteudo">([\s\S]*?)<\/span>\s*<\/a>([\s\S]*?)(?=<a[^>]*>\s*<span class="tituloConteudo">|$)/g;
  const itens = [];
  let m;
  while ((m = re.exec(html))) {
    const bruto = texto(m[2]);
    const data = paraISO(bruto);
    const titulo = bruto.replace(/\s*[-–]?\s*(Corrigido\s*[-–]?\s*)?(Publicad[oa]|Atualizad[oa]) em.*$/i, '').trim();
    if (fonte.excluir && fonte.excluir.test(titulo)) continue;
    const descricao = resumir(
      texto(m[3]).replace(/Documentos n[ãa]o vigentes.*/i, '').replace(/Conhe[çc]a a NF-e.*$/i, '').trim(),
    );
    // sem data: usa o ano do título da seção (ex.: "2024"), senão o ano citado no próprio título
    let ano = data ? data.slice(0, 4) : null;
    if (!ano) { const sec = secoes.filter((x) => x.pos < m.index).pop(); ano = sec ? sec.ano : anoNoTexto(titulo); }
    itens.push({
      fonte: fonte.id, doc: fonte.doc, tipo: classificarTipo(titulo, fonte.padrao), titulo,
      versao: extrairVersao(titulo), data, ano, descricao,
      link: new URL(decodificar(m[1]).trim(), fonte.url).href, // trim: alguns hrefs do CT-e vêm com quebra de linha no início
      vigente: corte < 0 || m.index < corte,
    });
  }
  return itens;
}

/** Quadro "Informes" da página inicial dos portais (avisos recentes). */
function parseHome(html, fonte) {
  const re = /hlkDataInforme[^>]*>\s*(\d{2}\/\d{2}\/\d{4})\s*<\/a>\s*<a[^>]*hlkTituloInforme[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  const itens = [];
  let m;
  while ((m = re.exec(html))) {
    const titulo = texto(m[3]);
    const ehAto = /\bAto\b|CGIBS/i.test(titulo) && !/Nota T[ée]cnica/i.test(titulo);
    itens.push({
      fonte: fonte.id,
      doc: ehAto ? 'IBS/CBS' : fonte.doc,
      tipo: ehAto ? (/T[ée]cnico/i.test(titulo) ? 'Ato Técnico' : 'Ato') : 'Aviso do portal',
      titulo, versao: '', data: paraISO(m[1]), ano: m[1].slice(-4), descricao: '',
      link: new URL(decodificar(m[2]), fonte.url).href, vigente: true, origemHome: true,
    });
  }
  return itens;
}

/** Portal do MDF-e (SVRS): <article class="conteudo-lista__item"> com <time>, <h2><a> e descrição. */
function parseMdfe(html, fonte) {
  const re = /<article class="conteudo-lista__item[^"]*">[\s\S]*?<time[^>]*>\s*([\d/]+)\s*<\/time>[\s\S]*?<h2[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>\s*<\/h2>[\s\S]*?<\/header>([\s\S]*?)<\/article>/g;
  const itens = [];
  let m;
  while ((m = re.exec(html))) {
    const titulo = texto(m[2]).replace(/\s*[–-]\s*Publicad[oa] em.*$/i, '');
    const data = paraISO(m[1]);
    itens.push({
      fonte: fonte.id, doc: fonte.doc, tipo: classificarTipo(titulo, 'Documento'), titulo,
      versao: extrairVersao(titulo), data, ano: data ? data.slice(0, 4) : anoNoTexto(titulo),
      descricao: resumir(texto(m[3])), link: fonte.url, vigente: true,
    });
  }
  return itens;
}

const POR_TIPO_DE_FONTE = { lista: parseLista, home: parseHome, mdfe: parseMdfe };

module.exports = {
  decodificar, texto, paraISO, classificarTipo, extrairVersao, chaveDoAto, numeroDoAto,
  parseLista, parseHome, parseMdfe, POR_TIPO_DE_FONTE,
};
