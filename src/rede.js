'use strict';
const https = require('https');
const path = require('path');
const { execFile } = require('child_process');

const USER_AGENT = 'Mozilla/5.0 (PainelNT)';
const TEMPO_LIMITE_S = 40;
const TENTATIVAS = 3;
const ESPERA_BASE_MS = 1500;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

function viaCurl(url, jar) {
  return new Promise((resolve, reject) => {
    execFile(
      'curl.exe',
      ['-s', '-S', '-L', '--max-time', String(TEMPO_LIMITE_S), '-c', jar, '-b', jar, '-A', USER_AGENT, url],
      { encoding: 'buffer', maxBuffer: 40 * 1024 * 1024, windowsHide: true },
      (err, saida, saidaErro) => {
        if (err) return reject(new Error((saidaErro && saidaErro.toString().trim()) || err.message));
        resolve(saida.toString('utf8'));
      },
    );
  });
}

function viaNode(url, redirecionamentos = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': USER_AGENT }, timeout: TEMPO_LIMITE_S * 1000 }, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
        r.resume();
        if (redirecionamentos >= 5) return reject(new Error('redirecionamentos demais'));
        return resolve(viaNode(new URL(r.headers.location, url).href, redirecionamentos + 1));
      }
      if (r.statusCode !== 200) { r.resume(); return reject(new Error(`HTTP ${r.statusCode}`)); }
      const partes = [];
      r.on('data', (c) => partes.push(c));
      r.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('tempo esgotado')));
  });
}

/** Baixa a página de uma fonte, com até 3 tentativas e espera crescente (os portais do governo oscilam). */
function criarDownloader(raiz) {
  const jar = path.join(raiz, 'cookies.txt');
  return async function baixar(fonte) {
    let ultimoErro;
    for (let t = 1; t <= TENTATIVAS; t++) {
      try {
        return fonte.via === 'node' ? await viaNode(fonte.url) : await viaCurl(fonte.url, jar);
      } catch (e) {
        ultimoErro = e;
        if (t < TENTATIVAS) await dormir(ESPERA_BASE_MS * t);
      }
    }
    throw ultimoErro;
  };
}

module.exports = { criarDownloader };
