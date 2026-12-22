# Desfaz a inicialização automática do Painel de NTs.
$atalho = Join-Path ([Environment]::GetFolderPath('Startup')) 'Painel NT.lnk'
if (Test-Path $atalho) { Remove-Item $atalho -Force; Write-Host 'Atalho removido.' } else { Write-Host 'Nada para remover.' }
