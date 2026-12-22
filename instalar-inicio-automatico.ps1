# Faz o Painel de NTs iniciar sozinho (sem janela) quando você entra no Windows,
# para a consulta de 15 em 15 minutos e os avisos no canto da tela funcionarem sempre.
# Para desfazer: rode  .\remover-inicio-automatico.ps1
$ErrorActionPreference = 'Stop'
$pasta = Split-Path -Parent $MyInvocation.MyCommand.Path
$atalho = Join-Path ([Environment]::GetFolderPath('Startup')) 'Painel NT.lnk'
$sh = New-Object -ComObject WScript.Shell
$l = $sh.CreateShortcut($atalho)
$l.TargetPath = 'wscript.exe'
$l.Arguments = '"' + (Join-Path $pasta 'iniciar-oculto.vbs') + '"'
$l.WorkingDirectory = $pasta
$l.Description = 'Painel de NTs e Informes'
$l.Save()
Write-Host "Pronto. Atalho criado em: $atalho"
Write-Host "O painel vai iniciar sozinho no próximo login. Para iniciar agora, rode iniciar.bat."
