'use strict';
/* Painel de NTs e Informes — interface. Sem frameworks; todo texto dinâmico passa por esc(). */
(() => {
  const DOCUMENTOS = ['Todos', 'NF-e/NFC-e', 'CT-e', 'MDF-e', 'IBS/CBS'];
  const CHAVE_PREFS = 'painelnt:prefs';
  const TEMAS = ['auto', 'claro', 'escuro'];
  const ROTULO_TEMA = { auto: 'automático', claro: 'claro', escuro: 'escuro' };
  const DIAS_COMO_NOVO = 7;
  const TIPOS_COM_TASK = ['Nota Técnica', 'Informe Técnico'];
  const TIPOS_COM_ALERTA = ['Aviso do portal', 'Informe Técnico', 'Ato Técnico']; // ganham o ícone de alerta antes do título
  // triângulo amarelo com exclamação escura (padrão de alerta)
  const ICONE_ALERTA = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="#ffc83d" d="M12 2.4c.55 0 1.05.29 1.33.77l9.1 15.7c.6 1.04-.15 2.33-1.33 2.33H2.9c-1.18 0-1.93-1.29-1.33-2.33l9.1-15.7c.28-.48.78-.77 1.33-.77z"/><rect fill="#1f1f1f" x="10.85" y="8.2" width="2.3" height="6.6" rx="1.15"/><circle fill="#1f1f1f" cx="12" cy="17.7" r="1.35"/></svg>';

  // documento sólido com "NT" dentro; as cores vêm do CSS (.icone-nt) para acompanhar o tema
  const ICONE_NT = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="doc" d="M6 1.5h8.4L20.5 7.6V20.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V3.5a2 2 0 0 1 2-2z"/><path class="dobra" d="M14.2 1.5v4.7c0 .8.7 1.5 1.5 1.5h4.8z"/><text class="letras" x="12.2" y="18" text-anchor="middle">NT</text></svg>';

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const urlSegura = (u) => (/^https:\/\//i.test(u) ? u : '#');

  // ---------- preferências (localStorage pode estar indisponível) ----------
  function lerPrefs() {
    try { return JSON.parse(localStorage.getItem(CHAVE_PREFS)) || {}; } catch (e) { return {}; }
  }
  function gravarPrefs() {
    try { localStorage.setItem(CHAVE_PREFS, JSON.stringify({ tema: estado.tema, doc: estado.doc, tipo: estado.tipo, soNt: estado.soNt })); } catch (e) { /* ignora */ }
  }

  const salvas = lerPrefs();
  const estado = {
    dados: null,
    tema: TEMAS.includes(salvas.tema) ? salvas.tema : 'auto',
    doc: DOCUMENTOS.includes(salvas.doc) ? salvas.doc : 'Todos',
    tipo: typeof salvas.tipo === 'string' ? salvas.tipo : '',
    soNt: salvas.soNt === true, // mostra só Notas Técnicas
    busca: '',
    cartao: null, // 'novos' | 'semtask' | null
    ordem: { col: 'ref', dir: 'desc' },
    carregando: false,
    semConexao: false,
  };

  // ---------- datas ----------
  const meioDia = (iso) => new Date(`${iso}T12:00:00`);
  const diasDesde = (iso) => Math.floor((Date.now() - meioDia(iso).getTime()) / 86400000);
  const formatarData = (iso) => iso.split('-').reverse().join('/');
  function relativo(iso) {
    const d = diasDesde(iso);
    if (d < 0) return '';
    if (d === 0) return 'hoje';
    if (d === 1) return 'ontem';
    if (d < 31) return `há ${d} dias`;
    const m = Math.floor(d / 30);
    return m === 1 ? 'há 1 mês' : `há ${m} meses`;
  }
  function relativoMinutos(isoCompleto) {
    const min = Math.floor((Date.now() - new Date(isoCompleto).getTime()) / 60000);
    if (min < 1) return 'agora há pouco';
    if (min === 1) return 'há 1 min';
    if (min < 60) return `há ${min} min`;
    return `há ${Math.floor(min / 60)} h`;
  }

  // ---------- regras de exibição ----------
  const normalizarVersao = (v) => String(v || '').replace(/^v\.?\s*/i, '').trim();
  function janelaDesde() {
    const d = new Date();
    d.setMonth(d.getMonth() - (estado.dados ? estado.dados.mesesVisiveis : 3));
    return d.toISOString().slice(0, 10);
  }
  const dentroDaJanela = (i) => !!i.ref && i.ref >= janelaDesde();
  const ehNovo = (i) => {
    if (i.novoDesde && Date.now() - new Date(i.novoDesde).getTime() < DIAS_COMO_NOVO * 86400000) return true;
    return !!i.data && diasDesde(i.data) <= DIAS_COMO_NOVO;
  };
  function tarefasDe(item, plataforma) {
    return (estado.dados.tarefas || []).filter((t) =>
      (!plataforma || (t.plataforma || 'desktop') === plataforma)
      && item.titulo.includes(t.nt)
      && (!t.doc || t.doc === item.doc)
      && (!t.versao || normalizarVersao(item.versao) === normalizarVersao(t.versao)));
  }
  const ehSemTask = (i) => TIPOS_COM_TASK.includes(i.tipo) && i.vigente && !tarefasDe(i).length;
  const linkTarefa = (t) => (/^https?:\/\//i.test(t.url || '') ? t.url : null);

  const COMPARADORES = {
    ref: (a, b) => a.ref.localeCompare(b.ref),
    doc: (a, b) => a.doc.localeCompare(b.doc, 'pt-BR'),
    tipo: (a, b) => a.tipo.localeCompare(b.tipo, 'pt-BR'),
    titulo: (a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true }),
  };
  function filtrados() {
    const q = estado.busca.trim().toLowerCase();
    const lista = estado.dados.itens.filter((i) => {
      if (!dentroDaJanela(i)) return false;
      if (estado.cartao === 'novos' && !ehNovo(i)) return false;
      if (estado.cartao === 'semtask' && !ehSemTask(i)) return false;
      if (estado.soNt && i.tipo !== 'Nota Técnica') return false;
      if (estado.doc !== 'Todos' && i.doc !== estado.doc) return false;
      if (estado.tipo && i.tipo !== estado.tipo) return false;
      return !q || `${i.titulo} ${i.versao} ${i.descricao} ${i.tipo} ${i.doc}`.toLowerCase().includes(q);
    });
    const cmp = COMPARADORES[estado.ordem.col] || COMPARADORES.ref;
    const sinal = estado.ordem.dir === 'asc' ? 1 : -1;
    return lista.sort((a, b) => sinal * cmp(a, b) || COMPARADORES.ref(b, a));
  }

  // ---------- desenho ----------
  const etiquetasTarefa = (lista) => (lista.length
    ? `<span class="tarefas">${lista.map((t) => (linkTarefa(t) ? `<a class="selo" href="${esc(linkTarefa(t))}" target="_blank" rel="noopener noreferrer">${esc(t.tarefa)}</a>` : `<span class="selo">${esc(t.tarefa)}</span>`)).join('')}</span>`
    : '<span class="sem-task" title="Sem task mapeada em tarefas.json">—</span>');

  function desenharLinha(i) {
    const novo = ehNovo(i);
    const dataTxt = i.data ? formatarData(i.data) : i.aprox ? `≥ ${formatarData(i.ref)}` : esc(i.ano || '—');
    return `<tr class="${novo ? 'linha--nova' : ''}">
      <td data-label="Publicação" class="col-data"><span>${dataTxt}</span>${novo ? '<span class="selo selo--novo">NOVO</span>' : ''}${i.data ? `<span class="rel">${relativo(i.data)}</span>` : ''}</td>
      <td data-label="Documento"><span class="selo">${esc(i.doc)}</span></td>
      <td data-label="Tipo">${esc(i.tipo)}${i.vigente === false ? '<span class="selo selo--mudo">não vigente</span>' : ''}</td>
      <td data-label="NT / título" class="col-titulo${i.tipo === 'Nota Técnica' ? ' col-titulo--nt' : ''}">${i.tipo === 'Nota Técnica' ? `<span class="icone-nt" role="img" aria-label="Nota Técnica" title="Nota Técnica">${ICONE_NT}</span>` : ''}${TIPOS_COM_ALERTA.includes(i.tipo) ? `<span class="alerta" role="img" aria-label="${esc(i.tipo)}" title="${esc(i.tipo)}">${ICONE_ALERTA}</span>` : ''}<a href="${esc(urlSegura(i.link))}" target="_blank" rel="noopener noreferrer">${esc(i.titulo)}</a></td>
      <td data-label="Versão">${i.versao ? `v${esc(i.versao)}` : ''}</td>
      <td data-label="Resumo" class="resumo">${esc(i.descricao)}</td>
      <td data-label="Tarefa (desktop)">${etiquetasTarefa(tarefasDe(i, 'desktop'))}</td>
      <td data-label="Tarefa (web)">${etiquetasTarefa(tarefasDe(i, 'web'))}</td>
    </tr>`;
  }
  const linhasCarregando = () => Array.from({ length: 8 }, () => `<tr>${'<td><span class="sk"></span></td>'.repeat(8)}</tr>`).join('');

  function desenharCartoes(visiveis) {
    const novos = visiveis.filter(ehNovo).length;
    const semTask = visiveis.filter(ehSemTask).length;
    const nts = visiveis.filter((i) => i.tipo === 'Nota Técnica').length;
    const apertado = (chave) => (chave === 'nts' ? estado.soNt : estado.cartao === chave || (chave.startsWith('doc:') && !estado.cartao && estado.doc === chave.slice(4)));
    const cartao = (chave, valor, rotulo, extra = '') =>
      `<button type="button" class="kpi ${extra}" data-cartao="${esc(chave)}" aria-pressed="${apertado(chave)}">
        <span class="kpi__valor">${valor}</span><span class="kpi__rotulo">${esc(rotulo)}</span></button>`;
    $('kpis').innerHTML =
      cartao('nts', nts, `NTs nos últimos ${estado.dados.mesesVisiveis} meses`, 'kpi--nt') +
      cartao('novos', novos, `novos nos últimos ${DIAS_COMO_NOVO} dias`, 'kpi--novo') +
      DOCUMENTOS.slice(1).map((d) => cartao(`doc:${d}`, visiveis.filter((i) => i.doc === d).length, `${d} nos últimos ${estado.dados.mesesVisiveis} meses`)).join('') +
      cartao('semtask', semTask, 'NTs e informes vigentes sem task (Desktop e Web)');
  }

  function desenhar() {
    const d = estado.dados;
    if (!d) return;
    const naJanela = d.itens.filter(dentroDaJanela);
    desenharCartoes(naJanela);

    $('chips').innerHTML = DOCUMENTOS.map((x) => `<button type="button" class="chip" data-doc="${esc(x)}" aria-pressed="${estado.doc === x}">${esc(x)}</button>`).join('')
      + `<span class="chips__sep" aria-hidden="true"></span><button type="button" class="chip chip--nt" data-sont aria-pressed="${estado.soNt}"><span class="icone-nt icone-nt--mini" aria-hidden="true">${ICONE_NT}</span>Só NTs</button>`;
    const tipos = [...new Set(naJanela.map((i) => i.tipo))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    if (estado.tipo && !tipos.includes(estado.tipo)) estado.tipo = '';
    $('selTipo').innerHTML = '<option value="">Todos os tipos</option>' + tipos.map((t) => `<option value="${esc(t)}"${t === estado.tipo ? ' selected' : ''}>${esc(t)}</option>`).join('');

    const lista = filtrados();
    const comFiltro = estado.doc !== 'Todos' || estado.tipo || estado.busca || estado.cartao || estado.soNt;
    $('btnLimpar').hidden = !comFiltro;
    $('corpo').innerHTML = lista.length
      ? lista.map(desenharLinha).join('')
      : `<tr><td colspan="8" class="vazio">Nada encontrado com esses filtros.${comFiltro ? ' <button type="button" class="btn btn--link" data-acao="limpar">Limpar filtros</button>' : ''}</td></tr>`;
    document.querySelectorAll('th[data-ordem]').forEach((th) => {
      th.setAttribute('aria-sort', th.dataset.ordem === estado.ordem.col ? (estado.ordem.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    });

    const falhas = d.fontes.filter((f) => !f.ok);
    $('mensagens').innerHTML =
      (d.baseInicial ? '<div class="mensagem">Primeira consulta: o que já existia foi marcado como conhecido. Os avisos no Windows valem para o que for publicado daqui em diante.</div>' : '') +
      (falhas.length ? `<div class="mensagem">Não consegui ler agora: ${falhas.map((f) => esc(f.nome)).join(', ')}. Os itens dessas fontes podem estar desatualizados.</div>` : '');

    const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    $('subtitulo').textContent = `Últimos ${d.mesesVisiveis} meses · ${lista.length} ${lista.length === 1 ? 'item' : 'itens'} · consultado às ${hora(d.atualizadoEm)} · próxima consulta às ${hora(d.proximaEm)}`;
    const novos = naJanela.filter(ehNovo).length;
    document.title = (novos ? `(${novos}) ` : '') + 'Painel de NTs e Informes';
    atualizarEstado();
  }

  function atualizarEstado() {
    const el = $('estado');
    let nivel = 'ok';
    let texto = 'Conectando…';
    const d = estado.dados;
    if (estado.semConexao) { nivel = 'erro'; texto = 'Sem conexão com o servidor'; }
    else if (d) {
      const falhas = d.fontes.filter((f) => !f.ok).length;
      nivel = falhas ? 'aviso' : 'ok';
      texto = falhas ? `${falhas} fonte(s) com falha` : `Atualizado ${relativoMinutos(d.atualizadoEm)}`;
    }
    el.dataset.nivel = nivel;
    $('estadoTexto').textContent = texto;
  }

  // ---------- ações ----------
  function aviso(mensagem, erro = false) {
    const el = document.createElement('div');
    el.className = `toast${erro ? ' toast--erro' : ''}`;
    el.textContent = mensagem;
    $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }
  function aplicarTema() {
    if (estado.tema === 'auto') document.documentElement.removeAttribute('data-tema');
    else document.documentElement.dataset.tema = estado.tema;
    $('btnTema').textContent = `Tema: ${ROTULO_TEMA[estado.tema]}`;
  }
  function limparFiltros() {
    estado.doc = 'Todos'; estado.tipo = ''; estado.busca = ''; estado.cartao = null; estado.soNt = false;
    $('busca').value = '';
    gravarPrefs();
    desenhar();
  }

  async function carregar({ forcar = false, silencioso = false } = {}) {
    if (estado.carregando) return;
    estado.carregando = true;
    $('btnAtualizar').disabled = true;
    const primeira = !estado.dados;
    if (primeira) $('corpo').innerHTML = linhasCarregando();
    else if (!silencioso) $('subtitulo').textContent = 'Consultando os portais…';
    try {
      const antes = estado.dados ? new Set(estado.dados.itens.map((i) => i.id)) : null;
      const r = await fetch(`/api/dados${forcar ? '?refresh=1' : ''}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      estado.dados = await r.json();
      estado.semConexao = false;
      if (antes && !silencioso) {
        const novos = estado.dados.itens.filter((i) => !antes.has(i.id)).length;
        aviso(novos ? `${novos} publicação(ões) nova(s) encontrada(s).` : 'Consulta concluída. Nada de novo.');
      }
      desenhar();
    } catch (e) {
      estado.semConexao = true;
      atualizarEstado();
      if (primeira) $('corpo').innerHTML = '<tr><td colspan="8" class="vazio">Não consegui falar com o servidor do painel. Ele está rodando? Abra o <strong>iniciar.bat</strong> e tente de novo.</td></tr>';
      $('subtitulo').textContent = 'Sem conexão com o servidor.';
      if (!silencioso) aviso('Sem conexão com o servidor do painel.', true);
    } finally {
      estado.carregando = false;
      $('btnAtualizar').disabled = false;
    }
  }

  // ---------- eventos ----------
  $('chips').addEventListener('click', (e) => {
    if (e.target.closest('[data-sont]')) { estado.soNt = !estado.soNt; gravarPrefs(); desenhar(); return; }
    const b = e.target.closest('[data-doc]');
    if (!b) return;
    estado.doc = b.dataset.doc; estado.cartao = null; gravarPrefs(); desenhar();
  });
  $('kpis').addEventListener('click', (e) => {
    const c = e.target.closest('[data-cartao]');
    if (!c) return;
    const chave = c.dataset.cartao;
    estado.tipo = ''; estado.busca = ''; $('busca').value = '';
    if (chave === 'nts') { estado.cartao = null; estado.doc = 'Todos'; estado.soNt = !estado.soNt; }
    else if (chave.startsWith('doc:')) { const d = chave.slice(4); estado.cartao = null; estado.soNt = false; estado.doc = estado.doc === d ? 'Todos' : d; }
    else { estado.doc = 'Todos'; estado.soNt = false; estado.cartao = estado.cartao === chave ? null : chave; }
    gravarPrefs(); desenhar();
    $('tabela').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('selTipo').addEventListener('change', (e) => { estado.tipo = e.target.value; gravarPrefs(); desenhar(); });
  let atrasoBusca = null;
  $('busca').addEventListener('input', (e) => {
    clearTimeout(atrasoBusca);
    atrasoBusca = setTimeout(() => { estado.busca = e.target.value; desenhar(); }, 120);
  });
  $('btnLimpar').addEventListener('click', limparFiltros);
  $('corpo').addEventListener('click', (e) => { if (e.target.closest('[data-acao="limpar"]')) limparFiltros(); });
  document.querySelector('thead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-ordem]');
    if (!th) return;
    const col = th.dataset.ordem;
    estado.ordem = estado.ordem.col === col ? { col, dir: estado.ordem.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: col === 'ref' ? 'desc' : 'asc' };
    desenhar();
  });
  $('btnAtualizar').addEventListener('click', () => carregar({ forcar: true }));
  $('btnTema').addEventListener('click', () => {
    estado.tema = TEMAS[(TEMAS.indexOf(estado.tema) + 1) % TEMAS.length];
    aplicarTema(); gravarPrefs();
  });
  $('btnTeste').addEventListener('click', async () => {
    try {
      const r = await fetch('/api/testar-notificacao', { method: 'POST' });
      const j = await r.json();
      aviso(j.mensagem || 'Aviso enviado.');
    } catch (e) { aviso('Não consegui enviar o aviso de teste.', true); }
  });
  document.addEventListener('keydown', (e) => {
    const emCampo = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName);
    if (e.key === '/' && !emCampo && !e.ctrlKey && !e.metaKey) { e.preventDefault(); $('busca').focus(); }
    else if (e.key === 'Escape' && document.activeElement === $('busca')) { $('busca').value = ''; estado.busca = ''; $('busca').blur(); desenhar(); }
  });
  document.addEventListener('visibilitychange', () => {
    // voltou para a aba e os dados estão velhos: atualiza sem barulho
    if (document.visibilityState === 'visible' && estado.dados && Date.now() - new Date(estado.dados.atualizadoEm).getTime() > estado.dados.intervaloMinutos * 60000) {
      carregar({ silencioso: true });
    }
  });

  // ---------- início ----------
  aplicarTema();
  carregar({ forcar: true, silencioso: true }); // abrir a página ou Ctrl+F5 consulta os portais de novo
  setInterval(() => carregar({ silencioso: true }), 5 * 60 * 1000); // o servidor consulta a cada 15 min; a página só relê o resultado
  setInterval(atualizarEstado, 30 * 1000);
})();
