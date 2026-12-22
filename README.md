# Painel de NTs e Informes

Painel local que centraliza as **Notas Técnicas, Informes Técnicos e Atos** de **NF-e/NFC-e, CT-e, MDF-e e IBS/CBS**,
mostra só os **últimos 3 meses**, permite ligar cada publicação a uma tarefa sua (desktop ou web) e **avisa no canto do Windows**
quando surge publicação nova. Consulta os portais a cada 60 minutos (configurável).

## Como usar

| Ação | Como |
|---|---|
| Abrir o painel | `iniciar.bat` (liga o servidor se precisar e abre o navegador) ou http://localhost:8787 com o servidor rodando |
| Consultar os portais agora | **Ctrl+F5** na página, ou o botão *Atualizar agora* |
| Testar o aviso do Windows | Botão *Testar aviso* |
| Rodar sempre que ligar o computador | `powershell -ExecutionPolicy Bypass -File .\instalar-inicio-automatico.ps1` (desfaz com `remover-inicio-automatico.ps1`) |
| Rodar os testes | `node --test test/` (ou `npm test`) |

Requisitos: Windows 10/11 e Node.js 18+. Não há dependências para instalar.

## Recursos da página

- Cartões do topo filtram ao clicar (novos, por documento, sem tarefa). Clicar de novo desfaz.
- Filtros por documento e tipo, busca por texto (atalho `/`), ordenação clicando no cabeçalho.
- Tema automático, claro ou escuro (botão *Tema*). Filtros e tema ficam salvos no navegador.
- No celular ou janela estreita a tabela vira lista de cartões.

## Configuração (`config.json`)

| Campo | Padrão | O que faz |
|---|---|---|
| `porta` | 8787 | Porta do painel (só em 127.0.0.1) |
| `intervaloMinutos` | 60 | Intervalo entre consultas aos portais |
| `mesesVisiveis` | 3 | Janela de publicação exibida |
| `notificacoes` | true | Liga/desliga os avisos do Windows |

Valor inválido volta ao padrão. Reinicie o servidor depois de alterar.

## Colunas de tarefas (`tarefas.json`)

Cada linha liga uma NT a uma tarefa do seu sistema de gestão. O arquivo começa vazio (`[]`).

```json
{ "plataforma": "desktop", "doc": "NF-e/NFC-e", "nt": "2026.013", "versao": "1.00", "tarefa": "TAREFA-123", "url": "https://exemplo.com/tarefa/123" }
```

`versao` e `url` são opcionais (sem `versao` vale para qualquer versão da NT; sem `url` o código aparece sem link).
`plataforma` pode ser `desktop` ou `web`. A página relê o arquivo a cada consulta; não precisa reiniciar.

## Como funciona

```
servidor.js            HTTP + agendamento + persistência do que já foi visto
src/fontes.js          catálogo de fontes (portais e listas monitoradas)
src/rede.js            download com 3 tentativas (curl.exe com cookie para NF-e/CT-e; Node para o MDF-e)
src/parsers.js         leitores das páginas (funções puras, cobertas por teste)
src/coletor.js         consolida: remove repetidos, completa datas de atos, ordena
src/estado.js          detecção de novidades (estado.json, gravação atômica)
src/notificador.js     aviso (toast) do Windows via PowerShell
public/                interface (index.html, estilo.css, app.js)
test/                  testes automatizados (node:test)
```

Primeira execução: tudo que já existe é marcado como conhecido; só o que surgir depois gera aviso.
Um aviso só é gerado para item recente (últimos 30 dias), para não disparar uma enxurrada se um leitor passar a reconhecer itens antigos.

## Segurança

- Escuta apenas em `127.0.0.1` e recusa qualquer `Host` que não seja `localhost`/`127.0.0.1` (DNS rebinding).
- Política CSP restrita (sem scripts ou estilos inline), `nosniff`, sem referrer. Ações que mexem em algo usam `POST`.
- O download dos portais mantém a **verificação de certificado ligada**. O `curl.exe` do Windows é usado porque o Node
  não consegue montar a cadeia de certificados dos portais da NF-e/CT-e (falta o certificado intermediário no servidor deles).
- Só lê páginas públicas. Não envia nenhum dado seu para fora.
- **Aviso do Windows com identidade própria:** para o aviso sair como "Painel de NTs" (com o ícone NT, em vez de "Windows PowerShell"),
  o painel registra um aplicativo em `HKCU\Software\Classes\AppUserModelId\PainelNT` (só o seu usuário, sem administrador),
  guardando nome e caminho do ícone (`assets/icone.png`). Clicar no aviso abre o painel. Para desfazer:
  `Remove-Item 'HKCU:\Software\Classes\AppUserModelId\PainelNT'`.

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Faixa "Não consegui ler agora: …" | Portal fora do ar ou layout mudou | Veja `painel.log`. Se persistir, ajuste o leitor em `src/parsers.js` e rode `npm test` |
| "Sem conexão com o servidor" | Servidor parado | Abra `iniciar.bat` |
| Sem aviso no Windows | Modo *Não incomodar* / Assistente de foco ligado | Desligue e use *Testar aviso* |
| Esqueci de reiniciar após mudar `config.json` | — | Feche o `node` (Gerenciador de Tarefas) e abra `iniciar.bat` |

Limites conhecidos: funciona só com o computador ligado; os *Atos Técnicos* não trazem o dia no portal, então a data pode vir da
página inicial do portal ou ser estimada pela numeração (aparece como "≥ data").