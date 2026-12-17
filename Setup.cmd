@echo off
setlocal
cd /d "%~dp0"
"%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /r:System.Security.dll /r:System.Web.Extensions.dll /out:Study.exe Study.cs || goto fail
powershell.exe -NoProfile -Command "$h=@{name='com.fenbi.study.lite';description='Fenbi Study';path=(Resolve-Path 'Study.exe').Path;type='stdio';allowed_origins=@('chrome-extension://ckhjnnlonaknkiopjfdpjegiihojlbcp/')};[IO.File]::WriteAllText((Join-Path $pwd 'host.json'),($h|ConvertTo-Json))" || goto fail
reg add "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.fenbi.study.lite" /ve /t REG_SZ /d "%~dp0host.json" /f || goto fail
echo Ready. Load the extension folder in edge://extensions/
echo %~dp0extension
pause
exit /b 0
:fail
echo Setup failed. See error above.
pause
exit /b 1
