'use strict';
const fs = require('fs');

/** Estado persistido: { vistos: { [idDoItem]: ISO da 1ª vez em que apareceu | null (já existia na base inicial) } } */
function carregar(arquivo) {
  try {
    const e = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    return e && typeof e.vistos === 'object' ? e : null;
  } catch (e) {
    return null;
  }
}

/** Grava de forma atômica (arquivo temporário + rename), para um corte de energia não corromper o estado. */
function gravar(arquivo, estado) {
  const tmp = arquivo + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(estado, null, 1));
  fs.renameSync(tmp, arquivo);
}

/**
 * Compara os itens coletados com o que já foi visto.
 * - Sem estado anterior: é a base inicial (nada vira "novo" e ninguém é avisado).
 * - Só gera aviso para item recente: evita uma enxurrada se o leitor de um portal passar a reconhecer itens antigos.
 * Muta `estado.vistos` e `item.novoDesde`; devolve a lista de itens novos para notificar.
 */
function registrarNovidades(estado, itens, { agora = new Date(), janelaDias = 30 } = {}) {
  const primeira = !estado;
  const e = estado || { vistos: {} };
  const limite = agora.getTime() - janelaDias * 86400000;
  const anoAtual = agora.getFullYear();
  const novos = [];
  for (const i of itens) {
    if (!(i.id in e.vistos)) {
      e.vistos[i.id] = primeira ? null : agora.toISOString();
      const recente = i.data ? new Date(i.data).getTime() >= limite : i.ano ? Number(i.ano) >= anoAtual : true;
      if (!primeira && recente) novos.push(i);
    }
    i.novoDesde = e.vistos[i.id];
  }
  return { estado: e, novos, primeira };
}

module.exports = { carregar, gravar, registrarNovidades };
