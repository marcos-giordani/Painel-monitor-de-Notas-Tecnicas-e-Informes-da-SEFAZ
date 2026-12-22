'use strict';
const path = require('path');
const { execFile } = require('child_process');

/*
  Avisos (toasts) do Windows com identidade própria: "Painel de NTs" e o ícone NT, em vez de "Windows PowerShell".
  O Windows só aceita nome/ícone próprios para um AppUserModelID registrado; o registro é feito em
  HKCU\Software\Classes\AppUserModelId\<id> (somente o seu usuário, sem administrador, sem instalar nada).
  Clicar no aviso abre o painel no navegador.
*/
const APP_ID = 'PainelNT';
const NOME_APP = 'Painel de NTs';
const COR_ICONE = 'FF165AD9'; // ARGB
const MAX_NOTIFICACOES_INDIVIDUAIS = 3;

/** Escapa para XML (atributos e texto). */
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Escapa para dentro de uma string entre aspas simples do PowerShell. */
const ps = (s) => String(s).replace(/'/g, "''");
const paraUri = (caminho) => 'file:///' + caminho.replace(/\\/g, '/');

/** Monta o script do PowerShell que registra o app (idempotente) e mostra o aviso. Função pura, coberta por teste. */
function montarScript(titulo, corpo, { icone, url }) {
  const t = xml(String(titulo).slice(0, 120));
  const c = xml(String(corpo).slice(0, 200));
  const toastXml = `<toast activationType="protocol" launch="${xml(url)}"><visual><binding template="ToastGeneric">`
    + `<image placement="appLogoOverride" src="${xml(paraUri(icone))}"/><text>${t}</text><text>${c}</text></binding></visual></toast>`;
  return [
    "$ErrorActionPreference='Stop'",
    `$k='HKCU:\\Software\\Classes\\AppUserModelId\\${APP_ID}'`,
    'if (-not (Test-Path $k)) { New-Item -Path $k -Force | Out-Null }',
    `New-ItemProperty -Path $k -Name DisplayName -Value '${ps(NOME_APP)}' -PropertyType String -Force | Out-Null`,
    `New-ItemProperty -Path $k -Name IconUri -Value '${ps(icone)}' -PropertyType ExpandString -Force | Out-Null`,
    `New-ItemProperty -Path $k -Name IconBackgroundColor -Value '${COR_ICONE}' -PropertyType String -Force | Out-Null`,
    '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
    '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null',
    '$x = New-Object Windows.Data.Xml.Dom.XmlDocument',
    `$x.LoadXml('${ps(toastXml)}')`,
    '$t = [Windows.UI.Notifications.ToastNotification]::new($x)',
    `[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('${APP_ID}').Show($t)`,
  ].join('; ');
}

function criar({ raiz, url, log }) {
  const icone = path.join(raiz, 'assets', 'icone.png');

  function toast(titulo, corpo) {
    const script = montarScript(titulo, corpo, { icone, url });
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script], { windowsHide: true }, (err) => {
      if (err) log(`falha ao notificar: ${err.message}`);
    });
  }

  /** Até 3 avisos individuais e, se houver mais, um resumo. */
  function notificarNovos(novos) {
    novos.slice(0, MAX_NOTIFICACOES_INDIVIDUAIS).forEach((i) => {
      toast(`Nova publicação: ${i.doc}`, `${i.tipo}: ${i.titulo}${i.versao ? ` v${i.versao}` : ''}`);
    });
    if (novos.length > MAX_NOTIFICACOES_INDIVIDUAIS) {
      toast(NOME_APP, `E mais ${novos.length - MAX_NOTIFICACOES_INDIVIDUAIS} publicações novas. Clique para abrir o painel.`);
    }
  }

  return { toast, notificarNovos };
}

module.exports = { criar, montarScript, APP_ID, NOME_APP };
