[Setup]
AppId=org.digest.localreader
AppName=Digest
AppVersion={#Version}
DefaultDirName={localappdata}\Programs\Digest
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
DisableDirPage=yes
OutputDir={#Dist}
OutputBaseFilename=Digest-{#Version}-win32-x64
Compression=lzma2/fast
SolidCompression=yes
UninstallDisplayIcon={app}\runtime\node.exe

[Files]
Source: "{#Root}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Digest"; Filename: "{app}\runtime\node.exe"; Parameters: "launch.mjs"; WorkingDir: "{app}\runtime"

[Run]
Filename: "{app}\runtime\node.exe"; Parameters: "launch.mjs"; WorkingDir: "{app}\runtime"; Description: "Open Digest"; Flags: nowait postinstall skipifsilent
