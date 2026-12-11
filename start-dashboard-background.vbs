Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
baseDir = fso.GetParentFolderName(WScript.ScriptFullName)
bunPath = WshShell.ExpandEnvironmentStrings("%USERPROFILE%\.bun\bin\bun.exe")

If fso.FileExists(bunPath) Then
    cmd = """" & bunPath & """ run """ & baseDir & "\src\server.js"""
Else
    cmd = "bun run """ & baseDir & "\src\server.js"""
End If

' Chay an hoan toan (khong hien cua so den) va doc lap voi phien chat
WshShell.CurrentDirectory = baseDir
WshShell.Run cmd, 0, False
