@echo off
reg delete "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.fenbi.study.lite" /f
echo Remove the extension in Edge. Use its settings to erase the saved key before removal.
pause
