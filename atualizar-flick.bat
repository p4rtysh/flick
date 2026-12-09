@echo off
chcp 65001 >nul
rem Flick: baixa a versão nova, compila e reinstala. Clique duas vezes.
rem roda uma cópia temporária: o "git pull" pode trocar este arquivo enquanto ele roda
if "%~1"=="" (
  copy /y "%~f0" "%TEMP%\atualizar-flick-run.bat" >nul
  call "%TEMP%\atualizar-flick-run.bat" "%~dp0"
  exit /b
)
cd /d "%~1"
echo.
echo  === Atualizando o Flick ===
echo.
echo  1/4 baixando a versao nova...
for /f %%h in ('git rev-parse HEAD') do set "ANTES=%%h"
rem a montagem no PC mexe nesses arquivos; volta eles ao original antes de baixar
git checkout -- src-tauri/Cargo.lock package-lock.json 2>nul
git pull || goto erro
echo  2/4 conferindo bibliotecas...
rem só reinstala as bibliotecas se a lista delas mudou (economiza tempo)
git diff --quiet %ANTES% HEAD -- package-lock.json package.json
if errorlevel 1 (call npm install --no-fund --no-audit || goto erro) else (echo      nada mudou nas bibliotecas)
echo  3/4 montando o app (na primeira vez demora uns 10 minutos)...
call npm run app:build || goto erro
set "SETUP="
for %%f in ("src-tauri\target\release\bundle\nsis\*-setup.exe") do set "SETUP=%%f"
if not defined SETUP goto erro
echo  4/4 fechando o Flick e instalando...
rem fecha o Flick sozinho (com calma primeiro; se não fechar, à força), até 5 tentativas
set /a TRIES=0
:fechar
taskkill /im flick.exe /t >nul 2>&1
timeout /t 1 >nul
taskkill /im flick.exe /t /f >nul 2>&1
powershell -NoProfile -Command "Get-Process flick -ErrorAction SilentlyContinue | Stop-Process -Force" >nul 2>&1
timeout /t 1 >nul
tasklist /fi "imagename eq flick.exe" | find /i "flick.exe" >nul || goto instalar
set /a TRIES+=1
if %TRIES% lss 5 goto fechar
:instalar
"%SETUP%" /S
timeout /t 3 >nul
if exist "%LOCALAPPDATA%\Flick\flick.exe" start "" "%LOCALAPPDATA%\Flick\flick.exe"
echo.
echo  Pronto! O Flick foi atualizado. ✿
timeout /t 5
exit /b 0

:erro
echo.
echo  Deu erro em algum passo. Tire um print desta janela e mande para o Claude.
pause
exit /b 1
