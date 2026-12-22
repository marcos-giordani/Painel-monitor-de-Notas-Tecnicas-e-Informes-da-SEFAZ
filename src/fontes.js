'use strict';
/*
  Catálogo das fontes monitoradas. Para incluir um portal/lista nova, acrescente uma linha aqui.
  - tipo: 'lista' (página listaConteudo), 'home' (quadro de informes da página inicial) ou 'mdfe' (portal SVRS).
  - via:  'curl' (padrão; usa o repositório de certificados do Windows e guarda cookie) ou 'node'.
  O Node não valida a cadeia de certificados dos portais da NF-e/CT-e (falta o certificado intermediário),
  por isso o curl.exe do Windows faz o download deles, sempre com a verificação de certificado LIGADA.
*/
const NFE = 'https://www.nfe.fazenda.gov.br/portal/';
const CTE = 'https://www.cte.fazenda.gov.br/portal/';

// Estes documentos ficam fora do painel.
const FORA_DO_ESCOPO_CTE = /BP-?e|BPe|GTV|NFCom|NF3e|NFAg|NFGas|MDF-?e/i;

const FONTES = Object.freeze([
  { id: 'nfe-nt', nome: 'NF-e: Notas Técnicas', tipo: 'lista', url: NFE + 'listaConteudo.aspx?tipoConteudo=04BIflQt1aY=', doc: 'NF-e/NFC-e', padrao: 'Nota Técnica' },
  { id: 'nfe-it', nome: 'NF-e: Informes Técnicos', tipo: 'lista', url: NFE + 'listaConteudo.aspx?tipoConteudo=hXzemuyNHW4=', doc: 'NF-e/NFC-e', padrao: 'Informe Técnico' },
  { id: 'rtc-atos', nome: 'RFB/CGIBS: Atos', tipo: 'lista', url: NFE + 'listaConteudo.aspx?tipoConteudo=ECxaPvwFHQE=', doc: 'IBS/CBS', padrao: 'Ato' },
  { id: 'rtc-atos-tec', nome: 'RFB/CGIBS: Atos Técnicos', tipo: 'lista', url: NFE + 'listaConteudo.aspx?tipoConteudo=hXHrw4cadF8=', doc: 'IBS/CBS', padrao: 'Ato Técnico' },
  { id: 'cte-nt', nome: 'CT-e: Notas Técnicas', tipo: 'lista', url: CTE + 'listaConteudo.aspx?tipoConteudo=Y0nErnoZpsg=', doc: 'CT-e', padrao: 'Nota Técnica', excluir: FORA_DO_ESCOPO_CTE },
  { id: 'nfe-home', nome: 'NF-e: Informes do portal', tipo: 'home', url: NFE + 'principal.aspx', doc: 'NF-e/NFC-e' },
  { id: 'cte-home', nome: 'CT-e: Informes do portal', tipo: 'home', url: CTE + 'principal.aspx', doc: 'CT-e' },
  { id: 'mdfe', nome: 'MDF-e: Documentos', tipo: 'mdfe', url: 'https://dfe-portal.svrs.rs.gov.br/Mdfe/Documentos', doc: 'MDF-e', via: 'node' },
]);

module.exports = { FONTES };
