'use strict';
const fs = require('fs');
const path = require('path');

const LIMITE_BYTES = 512 * 1024; // acima disso o log atual vira painel.log.1 (guarda só 1 geração)

function criar(raiz) {
  const arquivo = path.join(raiz, 'painel.log');
  function girar() {
    try {
      if (fs.statSync(arquivo).size > LIMITE_BYTES) fs.renameSync(arquivo, arquivo + '.1');
    } catch (e) { /* ainda não existe */ }
  }
  return function log(mensagem) {
    const linha = `${new Date().toISOString()} ${mensagem}`;
    console.log(linha);
    try {
      girar();
      fs.appendFileSync(arquivo, linha + '\n');
    } catch (e) { /* log nunca pode derrubar o painel */ }
  };
}

module.exports = { criar };
