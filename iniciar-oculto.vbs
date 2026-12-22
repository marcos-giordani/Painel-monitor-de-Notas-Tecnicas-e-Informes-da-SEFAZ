' Inicia o servidor do Painel de NTs sem abrir janela (usado na inicializacao do Windows).
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
sh.Run "cmd /c node servidor.js", 0, False
