@echo off
setlocal EnableExtensions
title RailDesk - Railway Route Management
pushd "%~dp0" || goto failed
if not exist server.c goto missing
if not exist network.h goto missing
if not exist platform.h goto missing
if not exist landing.html goto missing
if not exist landing.css goto missing
if not exist landing.js goto missing
if not exist index.html goto missing
if not exist app.js goto missing
if not exist style.css goto missing
if not exist tests.c goto missing
if exist "C:\msys64\ucrt64\bin\gcc.exe" set "PATH=C:\msys64\ucrt64\bin;%PATH%"
where gcc.exe >nul 2>&1
if not errorlevel 1 (
    gcc -dumpmachine | findstr /i mingw >nul
    if not errorlevel 1 goto gccbuild
)
where cl.exe >nul 2>&1
if not errorlevel 1 goto msvcbuild
set "finder=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%finder%" goto compiler
for /f "usebackq tokens=*" %%v in (`"%finder%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "vspath=%%v"
if not defined vspath goto compiler
call "%vspath%\Common7\Tools\VsDevCmd.bat" -arch=x64
if errorlevel 1 goto failed
goto msvcbuild

:gccbuild
echo Building with MinGW GCC...
gcc -std=c11 -Wall -Wextra -O2 tests.c -o RailTests.exe
if errorlevel 1 goto failed
set "GCClibs=-lws2_32 -lshell32"
echo. | gcc -dM -E - | findstr __MINGW64_VERSION_MAJOR >nul
if not errorlevel 1 set "GCClibs=-lws2_32 -lbcrypt -lshell32"
gcc -std=c11 -Wall -Wextra -O2 server.c -o RailDesk.exe %GCClibs%
if errorlevel 1 goto failed
goto run

:msvcbuild
echo Building with Microsoft C...
cl /nologo /std:c11 /W3 /O2 /TC tests.c /Fe:RailTests.exe
if errorlevel 1 goto failed
cl /nologo /std:c11 /W3 /O2 /TC server.c /Fe:RailDesk.exe ws2_32.lib bcrypt.lib shell32.lib
if errorlevel 1 goto failed

:run
RailTests.exe
if errorlevel 1 goto failed
RailDesk.exe
if errorlevel 1 goto failed
popd
exit /b 0

:missing
echo Extract the entire ZIP into one folder before starting RailDesk.
goto failed
:compiler
echo A Windows C compiler is required.
echo See START-HERE.txt for the MSYS2 installation steps.
goto failed
:failed
echo RailDesk could not start. Review the message above.
echo Close any running copy of RailDesk before rebuilding.
pause
exit /b 1
