; Soul of Waifu NSIS installer hooks.

!macro NSIS_HOOK_PREINSTALL
  ; Clean up broken registrations whose target directory no longer exists.
  Push $0
  Push $1
  Push $2
  StrCpy $2 0
  sow_broken_loop:
    EnumRegKey $0 HKCU "Software\soulofwaifu" $2
    StrCmp $0 "" sow_broken_done
    ReadRegStr $1 HKCU "Software\soulofwaifu\$0" ""
    StrCmp $1 "" sow_broken_next
    IfFileExists "$1\uninstall.exe" sow_broken_next 0
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$0"
    DeleteRegKey HKCU "Software\soulofwaifu\$0"
    EnumRegKey $1 HKCU "Software\soulofwaifu" $2
    StrCmp $1 $0 sow_broken_next sow_broken_loop
  sow_broken_next:
    IntOp $2 $2 + 1
    Goto sow_broken_loop
  sow_broken_done:
  Pop $2
  Pop $1
  Pop $0
  CreateDirectory "$INSTDIR"
!macroend

; Merge flat files from src ($R0) into dst ($R1).
Function SowMergeFlat
  Exch $R0
  Exch
  Exch $R1
  Push $0
  Push $1
  CreateDirectory "$R1"
  FindFirst $0 $1 "$R0\*"
  sow_merge_loop:
    StrCmp $1 "" sow_merge_done
    StrCmp $1 "." sow_merge_next
    StrCmp $1 ".." sow_merge_next
    IfFileExists "$R0\$1\*.*" sow_merge_next 0
    CopyFiles /SILENT "$R0\$1" "$R1\$1"
    Delete "$R0\$1"
  sow_merge_next:
    FindNext $0 $1
    Goto sow_merge_loop
  sow_merge_done:
    FindClose $0
  Pop $1
  Pop $0
  Pop $R1
  Pop $R0
FunctionEnd

!macro NSIS_HOOK_POSTINSTALL
  RMDir /r "$INSTDIR\docs"
  RMDir /r "$INSTDIR\licenses"
  Rename "$INSTDIR\_up_\docs" "$INSTDIR\docs"
  Rename "$INSTDIR\_up_\licenses" "$INSTDIR\licenses"

  CreateDirectory "$INSTDIR\app\utils\ai_clients\backend"
  CreateDirectory "$INSTDIR\app\utils\ai_clients"
  CreateDirectory "$INSTDIR\app\utils"

  RMDir /r "$INSTDIR\app\utils\sherpa-onnx-win-x64-shared"
  Rename "$INSTDIR\_up_\app\utils\sherpa-onnx-win-x64-shared" "$INSTDIR\app\utils\sherpa-onnx-win-x64-shared"

  RMDir /r "$INSTDIR\app\utils\ai_clients\backend\cpu"
  Rename "$INSTDIR\_up_\app\utils\ai_clients\backend\cpu" "$INSTDIR\app\utils\ai_clients\backend\cpu"

  RMDir /r "$INSTDIR\app\utils\ai_clients\backend\vulkan"
  Rename "$INSTDIR\_up_\app\utils\ai_clients\backend\vulkan" "$INSTDIR\app\utils\ai_clients\backend\vulkan"

  IfFileExists "$INSTDIR\_up_\app\utils\ai_clients\backend\cuda\*.*" 0 sow_skip_cuda
  RMDir /r "$INSTDIR\app\utils\ai_clients\backend\cuda"
  Rename "$INSTDIR\_up_\app\utils\ai_clients\backend\cuda" "$INSTDIR\app\utils\ai_clients\backend\cuda"
  sow_skip_cuda:
  IfFileExists "$INSTDIR\_up_\app\utils\ai_clients\detector\*.*" 0 +2
  Rename "$INSTDIR\_up_\app\utils\ai_clients\detector" "$INSTDIR\app\utils\ai_clients\detector"
  IfFileExists "$INSTDIR\_up_\app\utils\multilingual-e5-base-ONNX\*.*" 0 +2
  Rename "$INSTDIR\_up_\app\utils\multilingual-e5-base-ONNX" "$INSTDIR\app\utils\multilingual-e5-base-ONNX"
  IfFileExists "$INSTDIR\_up_\app\utils\bge-reranker-base-ONNX\*.*" 0 +2
  Rename "$INSTDIR\_up_\app\utils\bge-reranker-base-ONNX" "$INSTDIR\app\utils\bge-reranker-base-ONNX"
  IfFileExists "$INSTDIR\app\utils\ai_clients\backend\version.json" sow_skip_vjson 0
  Rename "$INSTDIR\_up_\app\utils\ai_clients\backend\version.json" "$INSTDIR\app\utils\ai_clients\backend\version.json"
  sow_skip_vjson:
  Delete "$INSTDIR\_up_\app\utils\ai_clients\backend\version.json"

  RMDir /r "$INSTDIR\assets\emotions\images\Emoji"
  CreateDirectory "$INSTDIR\assets\emotions\images"
  CreateDirectory "$INSTDIR\assets\emotions\sowlive"
  CreateDirectory "$INSTDIR\assets\emotions"
  CreateDirectory "$INSTDIR\assets\local_llm"
  CreateDirectory "$INSTDIR\assets"
  Rename "$INSTDIR\_up_\assets\emotions\images\Emoji" "$INSTDIR\assets\emotions\images\Emoji"
  IfFileExists "$INSTDIR\_up_\assets\local_llm\.gitkeep" 0 +3
  CopyFiles /SILENT "$INSTDIR\_up_\assets\local_llm\.gitkeep" "$INSTDIR\assets\local_llm\.gitkeep"
  Delete "$INSTDIR\_up_\assets\local_llm\.gitkeep"

  RMDir /r "$INSTDIR\app\gui\icons\npc"
  RMDir /r "$INSTDIR\app\gui\icons\soul_stage"
  CreateDirectory "$INSTDIR\app\gui\icons"
  CreateDirectory "$INSTDIR\app\gui"
  Rename "$INSTDIR\_up_\app\gui\icons\npc" "$INSTDIR\app\gui\icons\npc"
  Rename "$INSTDIR\_up_\app\gui\icons\soul_stage" "$INSTDIR\app\gui\icons\soul_stage"
  CopyFiles /SILENT "$INSTDIR\_up_\app\gui\icons\logotype.png" "$INSTDIR\app\gui\icons\logotype.png"
  Delete "$INSTDIR\_up_\app\gui\icons\logotype.png"
  CopyFiles /SILENT "$INSTDIR\_up_\app\gui\icons\botbooru_icon.png" "$INSTDIR\app\gui\icons\botbooru_icon.png"
  Delete "$INSTDIR\_up_\app\gui\icons\botbooru_icon.png"
  CopyFiles /SILENT "$INSTDIR\_up_\app\gui\icons\chubai_icon.png" "$INSTDIR\app\gui\icons\chubai_icon.png"
  Delete "$INSTDIR\_up_\app\gui\icons\chubai_icon.png"

  Push "$INSTDIR\assets\backgrounds"
  Push "$INSTDIR\_up_\assets\backgrounds"
  Call SowMergeFlat
  Push "$INSTDIR\assets\ambient"
  Push "$INSTDIR\_up_\assets\ambient"
  Call SowMergeFlat
  CreateDirectory "$INSTDIR\assets\emotions\vrm"
  CopyFiles /SILENT "$INSTDIR\_up_\assets\emotions\vrm\Anime Girl.vrm" "$INSTDIR\assets\emotions\vrm\Anime Girl.vrm"
  Delete "$INSTDIR\_up_\assets\emotions\vrm\Anime Girl.vrm"
  CopyFiles /SILENT "$INSTDIR\_up_\assets\emotions\vrm\Anime Man.vrm" "$INSTDIR\assets\emotions\vrm\Anime Man.vrm"
  Delete "$INSTDIR\_up_\assets\emotions\vrm\Anime Man.vrm"

  ; Keep user data portable next to the executable.
  Push $0
  FileOpen $0 "$INSTDIR\.sow-portable" w
  FileWrite $0 "portable"
  FileClose $0
  Pop $0

  RMDir /r "$INSTDIR\_up_"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\assets"
  RMDir /r "$INSTDIR\docs"
  RMDir /r "$INSTDIR\licenses"
  RMDir /r "$INSTDIR\logs"
  RMDir /r "$INSTDIR\Backups"
  Delete "$INSTDIR\.sow-portable"
  RMDir "$INSTDIR\_up_"
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    SetShellVarContext current
    RMDir /r /REBOOTOK "$APPDATA\${BUNDLEID}"
    RMDir /r /REBOOTOK "$LOCALAPPDATA\${BUNDLEID}"
    RMDir /r /REBOOTOK "$APPDATA\Soul-of-Waifu"
  ${EndIf}
  RMDir "$INSTDIR"
!macroend
