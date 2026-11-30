Dim objShell, strCurDir, strRootDir, strNodeExe, strScript, strCommand
Set objShell = CreateObject("WScript.Shell")

' Get project directory from this script's location
strCurDir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
strRootDir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(strCurDir)
strNodeExe = "C:\Program Files\nodejs\node.exe"
strScript = strRootDir & "\scripts\cold-email-batch.mjs"

' Check if node exists at standard path, fallback to PATH
If Not CreateObject("Scripting.FileSystemObject").FileExists(strNodeExe) Then
  strNodeExe = "node"
End If

objShell.CurrentDirectory = strRootDir
strCommand = """" & strNodeExe & """ """ & strScript & """ --run-daily"

' Run with window style 0 (SW_HIDE: completely hidden / no console window) and return immediately
objShell.Run strCommand, 0, False
Set objShell = Nothing
