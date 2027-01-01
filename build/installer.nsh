; Offers Daftar as an editor for text files. The current default is left alone: Windows lets only the user change it.
!macro daftarExt EXT
  WriteRegNone SHELL_CONTEXT "Software\Classes\.${EXT}\OpenWithProgids" "Daftar.Text"
  WriteRegStr SHELL_CONTEXT "Software\Daftar\Capabilities\FileAssociations" ".${EXT}" "Daftar.Text"
!macroend
!macro daftarUnExt EXT
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}\OpenWithProgids" "Daftar.Text"
!macroend

!macro customInstall
  WriteRegStr SHELL_CONTEXT "Software\Classes\Daftar.Text" "" "Text file"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Daftar.Text\DefaultIcon" "" "$appExe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Daftar.Text\shell\open\command" "" '"$appExe" "%1"'
  WriteRegStr SHELL_CONTEXT "Software\Daftar\Capabilities" "ApplicationName" "Daftar"
  WriteRegStr SHELL_CONTEXT "Software\Daftar\Capabilities" "ApplicationDescription" "Notes and text editor"
  !insertmacro daftarExt "txt"
  !insertmacro daftarExt "md"
  !insertmacro daftarExt "markdown"
  !insertmacro daftarExt "log"
  WriteRegStr SHELL_CONTEXT "Software\RegisteredApplications" "Daftar" "Software\Daftar\Capabilities"
  System::Call "shell32::SHChangeNotify(i 0x08000000, i 0x1000, i 0, i 0)"
!macroend

!macro customUnInstall
  ; "Instant open" adds this when the user turns it on.
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Daftar"
  !insertmacro daftarUnExt "txt"
  !insertmacro daftarUnExt "md"
  !insertmacro daftarUnExt "markdown"
  !insertmacro daftarUnExt "log"
  DeleteRegValue SHELL_CONTEXT "Software\RegisteredApplications" "Daftar"
  DeleteRegKey SHELL_CONTEXT "Software\Daftar"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\Daftar.Text"
  System::Call "shell32::SHChangeNotify(i 0x08000000, i 0x1000, i 0, i 0)"
!macroend
