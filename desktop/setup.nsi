Unicode true
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
!include MUI2.nsh
!include x64.nsh
!include FileFunc.nsh
!include WordFunc.nsh
!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\RiverLab"
!define VERSION "0.10.0"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
Name "RiverLab ${VERSION}"
OutFile "..\RiverLab-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\RiverLab"
VIProductVersion "0.10.0.0"
VIAddVersionKey "FileDescription" "RiverLab for Windows"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductName" "RiverLab"
VIAddVersionKey "LegalCopyright" "RiverLab contributors"

!define MUI_WELCOMEPAGE_TITLE "Установка RiverLab"
!define MUI_WELCOMEPAGE_TEXT "RiverLab — разбор раздач после игры.$\r$\nRiverLab Flow — снимки и заметки.$\r$\n$\r$\nМастер добавит ярлыки в меню «Пуск» и на рабочий стол. Установка действует только для вашей учётной записи. RiverLab проверяет GitHub раз в сутки при запуске и обновляется после закрытия обоих приложений. Проверку можно отключить.$\r$\n$\r$\nПеред обновлением закройте оба приложения. Снимки и история сохранятся."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\RiverLabFlow.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Открыть Flow для снимков и заметок"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\README.txt"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Показать инструкцию"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!define MUI_FINISHPAGE_TEXT "Для разбора закройте клиент PokerStars и откройте RiverLab.$\r$\n$\r$\nВо время игры учитывайте правила вашего рума."
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

!macro SetupLock
  ; Mutual exclusion with both apps. A running process owns a handle
  ; until its window closes. Also cover manual installation and uninstall.
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\RiverLab.Windows.Setup") p .r0 ?e'
  Pop $1
  ${If} $0 == 0
  ${OrIf} $1 == 183
    Abort
  ${EndIf}
  System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\RiverLab.Windows.Running") p .r1'
  ${If} $1 != 0
    MessageBox MB_ICONINFORMATION "Закройте RiverLab и Flow, затем повторите установку." /SD IDOK
    Abort
  ${EndIf}
!macroend

Function un.onInit
  !insertmacro SetupLock
FunctionEnd

Function .onInit
  !insertmacro SetupLock
  ${GetParameters} $2
  ClearErrors
  ${GetOptions} $2 "/AUTOUPDATE" $3
  ${IfNot} ${Errors}
    ; Only upgrade a still-registered, older installation at the same location.
    ReadRegStr $4 HKCU "${APPKEY}" "InstallLocation"
    ReadRegStr $5 HKCU "${APPKEY}" "DisplayVersion"
    ${If} $4 != "$INSTDIR"
    ${OrIf} $5 == ""
      Abort
    ${EndIf}
    ${VersionCompare} "${VERSION}" "$5" $6
    ${If} $6 != 1
      Abort
    ${EndIf}
    IfFileExists "$LOCALAPPDATA\RiverLab\Updates\disabled" 0 +2
      Abort
    ; The parent released the running mutex just before exiting. Wait
    ; briefly for Windows to unmap both executables. Never kill a process.
    StrCpy $2 60
    tryopen:
      ClearErrors
      FileOpen $3 "$INSTDIR\RiverLab.exe" a
      IfErrors stillbusy
      FileClose $3
      FileOpen $3 "$INSTDIR\RiverLabFlow.exe" a
      IfErrors stillbusy
      FileClose $3
      Goto unlocked
    stillbusy:
      IntOp $2 $2 - 1
      ${If} $2 == 0
        Abort
      ${EndIf}
      Sleep 100
      Goto tryopen
    unlocked:
  ${EndIf}
  ClearErrors

  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Требуется 64-разрядная версия Windows." /SD IDOK
    Abort
  ${EndIf}
  ReadRegStr $0 HKLM "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${EndIf}
  ${If} $0 == ""
    MessageBox MB_YESNO|MB_ICONINFORMATION "Для запуска нужен Microsoft Edge WebView2 Runtime. Открыть страницу Microsoft для установки Evergreen Runtime?" /SD IDNO IDNO next
    ExecShell "open" "https://developer.microsoft.com/microsoft-edge/webview2/"
    next:
  ${EndIf}
FunctionEnd

Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  ; Keep the previous pair until both new binaries are extracted and usable.
  File "/oname=RiverLab.new" "RiverLab.exe"
  File "/oname=RiverLabFlow.new" "RiverLabFlow.exe"
  IfErrors failed
  Delete "$INSTDIR\RiverLab.old"
  Delete "$INSTDIR\RiverLabFlow.old"
  ClearErrors
  IfFileExists "$INSTDIR\RiverLab.exe" 0 +2
    Rename "$INSTDIR\RiverLab.exe" "$INSTDIR\RiverLab.old"
  IfErrors failed
  IfFileExists "$INSTDIR\RiverLabFlow.exe" 0 +2
    Rename "$INSTDIR\RiverLabFlow.exe" "$INSTDIR\RiverLabFlow.old"
  IfErrors restoreReview
  Rename "$INSTDIR\RiverLab.new" "$INSTDIR\RiverLab.exe"
  IfErrors restorePair
  Rename "$INSTDIR\RiverLabFlow.new" "$INSTDIR\RiverLabFlow.exe"
  IfErrors 0 installed
    Delete "$INSTDIR\RiverLab.exe"
  restorePair:
    Rename "$INSTDIR\RiverLabFlow.old" "$INSTDIR\RiverLabFlow.exe"
  restoreReview:
    Rename "$INSTDIR\RiverLab.old" "$INSTDIR\RiverLab.exe"
  failed:
    Delete "$INSTDIR\RiverLab.new"
    Delete "$INSTDIR\RiverLabFlow.new"
    SetErrorLevel 2
    Abort
  installed:
    Delete "$INSTDIR\RiverLab.old"
    Delete "$INSTDIR\RiverLabFlow.old"
    ClearErrors

  File "/oname=README.txt" "README.md"
  File "/oname=NOTICES.txt" "NOTICES.md"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\RiverLab"
  CreateShortcut "$SMPROGRAMS\RiverLab\RiverLab.lnk" "$INSTDIR\RiverLab.exe"
  CreateShortcut "$SMPROGRAMS\RiverLab\RiverLab Flow.lnk" "$INSTDIR\RiverLabFlow.exe"
  CreateShortcut "$SMPROGRAMS\RiverLab\Инструкция.lnk" "$INSTDIR\README.txt"
  CreateShortcut "$DESKTOP\RiverLab.lnk" "$INSTDIR\RiverLab.exe"
  CreateShortcut "$DESKTOP\RiverLab Flow.lnk" "$INSTDIR\RiverLabFlow.exe"
  WriteRegStr HKCU "${APPKEY}" "DisplayName" "RiverLab"
  WriteRegStr HKCU "${APPKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "$INSTDIR\RiverLab.exe"
  WriteRegStr HKCU "${APPKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APPKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${APPKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${APPKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\RiverLab.lnk"
  Delete "$DESKTOP\RiverLab Flow.lnk"
  Delete "$SMPROGRAMS\RiverLab\RiverLab.lnk"
  Delete "$SMPROGRAMS\RiverLab\RiverLab Flow.lnk"
  Delete "$SMPROGRAMS\RiverLab\Инструкция.lnk"
  RMDir "$SMPROGRAMS\RiverLab"
  Delete "$INSTDIR\RiverLab.exe"
  Delete "$INSTDIR\RiverLabFlow.exe"
  Delete "$INSTDIR\README.txt"
  Delete "$INSTDIR\NOTICES.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${APPKEY}"
SectionEnd
