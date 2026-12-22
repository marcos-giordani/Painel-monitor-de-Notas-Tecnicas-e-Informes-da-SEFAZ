' Abre o Painel de NTs numa aba do navegador (junto com as outras abas). Se o servidor nao estiver rodando, inicia (sem janela de console).
Option Explicit
Dim sh, fso, dir, porta, ok, http, m, f, url
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
porta = "8787"
If fso.FileExists(dir & "\config.json") Then
  Set f = fso.OpenTextFile(dir & "\config.json", 1)
  Set m = New RegExp: m.Pattern = """porta""\s*:\s*(\d+)"
  If m.Test(f.ReadAll) Then
    f.Close: Set f = fso.OpenTextFile(dir & "\config.json", 1)
    porta = m.Execute(f.ReadAll)(0).SubMatches(0)
  End If
  f.Close
End If
url = "http://localhost:" & porta & "/"
ok = False
On Error Resume Next
Set http = CreateObject("MSXML2.XMLHTTP")
http.Open "GET", "http://127.0.0.1:" & porta & "/api/saude", False
http.Send
If Err.Number = 0 Then If http.Status = 200 Then ok = True
Err.Clear
On Error GoTo 0
If Not ok Then
  sh.CurrentDirectory = dir
  sh.Run "cmd /c node servidor.js", 0, False
  WScript.Sleep 4000
End If
On Error Resume Next
sh.Run "chrome """ & url & """", 1, False
If Err.Number <> 0 Then
  Err.Clear
  sh.Run "msedge """ & url & """", 1, False
End If