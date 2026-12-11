# Prepara o Windows para mexer no código do Flick: instala o que faltar e roda o npm install.
# Só precisa disso quem vai programar. Para só usar o Flick, baixe o instalador pronto (docs/INSTALAR.md).
#
# Uso (na pasta do Flick):
#   powershell -ExecutionPolicy Bypass -File tools\preparar-pc.ps1
#
# Pode rodar quantas vezes quiser: o que já está instalado é pulado.

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$raiz = Split-Path -Parent $PSScriptRoot

function Escrever($texto, $cor = 'Gray') { Write-Host $texto -ForegroundColor $cor }
function Tem($comando) { [bool](Get-Command $comando -ErrorAction SilentlyContinue) }
function Recarregar-Path {
  # Programas recém-instalados só entram no PATH de terminais novos; isto traz para este.
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  $cargo = Join-Path $env:USERPROFILE '.cargo\bin'
  if ((Test-Path $cargo) -and ($env:Path -notlike "*$cargo*")) { $env:Path += ";$cargo" }
}
function Tem-Cpp {
  $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
  if (-not (Test-Path $vswhere)) { return $false }
  $onde = & $vswhere -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
  return [bool]$onde
}
function Instalar($id, $nome, $extra = @()) {
  Escrever "  instalando $nome (pode demorar alguns minutos)..." 'Yellow'
  & winget install --id $id --exact --silent --accept-package-agreements --accept-source-agreements @extra
  if ($LASTEXITCODE -ne 0) { throw "Não consegui instalar $nome (código $LASTEXITCODE). Tente instalar à mão pelo site e rode este script de novo." }
}

Escrever ''
Escrever '  Flick: preparando o PC para programar' 'Magenta'
Escrever '  ─────────────────────────────────────' 'Magenta'

if (-not (Tem 'winget')) {
  throw 'Não achei o winget (o instalador de programas do Windows). Atualize o "Instalador de Aplicativo" pela Microsoft Store e tente de novo.'
}

# 1) Node.js
if (Tem 'node') { Escrever "  ✓ Node.js $(node -v)" 'Green' }
else { Instalar 'OpenJS.NodeJS.LTS' 'Node.js'; Recarregar-Path }

# 2) Rust
if (Tem 'cargo') { Escrever "  ✓ Rust ($((cargo -V) -replace '^cargo ', ''))" 'Green' }
else {
  Instalar 'Rustlang.Rustup' 'Rust'
  Recarregar-Path
  if (-not (Tem 'cargo')) { & rustup default stable }
}

# 3) Ferramentas de C++ da Microsoft (o Rust precisa delas para montar o app)
if (Tem-Cpp) { Escrever '  ✓ Ferramentas de C++' 'Green' }
else {
  Escrever '  O Windows vai pedir permissão de administrador para as ferramentas de C++.' 'Yellow'
  Instalar 'Microsoft.VisualStudio.2022.BuildTools' 'ferramentas de C++' @('--override', '--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended')
  if (-not (Tem-Cpp)) {
    throw 'As ferramentas de C++ foram instaladas sem a parte de C++. Abra o "Visual Studio Installer", clique em Modificar e marque "Desenvolvimento para desktop com C++".'
  }
}

# 4) Bibliotecas do projeto
Recarregar-Path
foreach ($c in 'node', 'npm', 'cargo') {
  if (-not (Tem $c)) { throw "Instalei tudo, mas o '$c' ainda não aparece neste terminal. Feche o terminal, abra de novo e rode o script mais uma vez." }
}
Escrever '  instalando as bibliotecas do projeto (npm install)...' 'Yellow'
Push-Location $raiz
try {
  & npm install
  if ($LASTEXITCODE -ne 0) { throw "O npm install falhou (código $LASTEXITCODE). A mensagem de erro está logo acima." }
} finally { Pop-Location }

Escrever ''
Escrever '  ✦ Tudo pronto! ✦' 'Magenta'
Escrever '  npm run dev       abre no navegador (bom para mexer no visual)'
Escrever '  npm run app:dev   abre como app do Windows (a 1ª vez demora compilando o Rust)'
Escrever '  npm test          roda os testes'
Escrever ''
