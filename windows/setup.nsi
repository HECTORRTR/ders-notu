Unicode true
!include "MUI2.nsh"
!define APP "Ders Notu"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DersNotu"
Name "${APP}"
OutFile "out\Ders-Notu-Kurulum-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\Ders Notu"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Ders Notu ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "Ders Notu kurulumu"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" ""
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Ders Notu.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Turkish"
Section
  ; açık program varsa önce düzgünce kapat (notlar kaydedilir)
  nsExec::Exec 'taskkill /IM "Ders Notu.exe"'
  Pop $0
  StrCmp $0 "0" 0 +2
  Sleep 4500
  RMDir /r "$INSTDIR\resources"
  SetOutPath "$INSTDIR"
  File /r "out\Ders Notu-win32-x64\*.*"
  WriteUninstaller "$INSTDIR\Kaldir.exe"
  CreateShortCut "$DESKTOP\Ders Notu.lnk" "$INSTDIR\Ders Notu.exe"
  CreateShortCut "$SMPROGRAMS\Ders Notu.lnk" "$INSTDIR\Ders Notu.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Ders Notu.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Kaldir.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  nsExec::Exec 'taskkill /IM "Ders Notu.exe"'
  Pop $0
  StrCmp $0 "0" 0 +2
  Sleep 4500
  ; notlar %APPDATA%\Ders Notu içinde kalır, silinmez
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\Ders Notu.lnk"
  Delete "$SMPROGRAMS\Ders Notu.lnk"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
