# TOKEN GAMES — Aplicar las migraciones 001–003 en la base de Render.
#
# Uso (desde la carpeta del proyecto, en PowerShell):
#   powershell -ExecutionPolicy Bypass -File backend\migraciones\aplicar-en-render.ps1
#
# Qué hace, en orden (se detiene ante cualquier problema):
#   1. Pide la «External Database URL» de Render sin mostrarla.
#   2. Ejecuta la revisión de SOLO LECTURA y la guarda en respaldos-produccion\.
#   3. Pide confirmación escribiendo CONTINUAR.
#   4. Hace una copia de seguridad completa (pg_dump) en respaldos-produccion\.
#   5. Aplica solo las migraciones que falten (001, 002, 003), cada una en
#      su propia transacción.
#   6. Comprueba que las tres quedaron aplicadas.
#
# No necesita psql instalado: usa el del contenedor Docker «token-pg».
# La dirección de la base no se guarda en ningún archivo ni se muestra.

param([switch]$PruebaLocal)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$carpetaMigraciones = $PSScriptRoot
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$carpetaRespaldos = Join-Path $raiz "respaldos-produccion"
$contenedor = "token-pg"
$dirContenedor = "/tmp/token-migraciones"
$fecha = Get-Date -Format "yyyyMMdd-HHmm"
$migraciones = @(
  @{ nombre = "001_combos";          comprobar = "SELECT to_regclass('public.combos') IS NOT NULL AND to_regclass('public.pedido_combos') IS NOT NULL" },
  @{ nombre = "002_reservas";        comprobar = "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pedidos' AND column_name='motivo_cancelacion')" },
  @{ nombre = "003_auditoria_pagos"; comprobar = "SELECT to_regclass('public.auditoria_pagos') IS NOT NULL" }
)

function Escribir-Paso([string]$texto) {
  Write-Host ""
  Write-Host "=== $texto ===" -ForegroundColor Magenta
}

function Detener([string]$motivo) {
  Write-Host ""
  Write-Host "DETENIDO: $motivo" -ForegroundColor Red
  Write-Host "No se aplicó ninguna migración." -ForegroundColor Red
  exit 1
}

function Consultar([string]$url, [string]$sql) {
  $resultado = docker exec $contenedor psql $url -X -A -t -v ON_ERROR_STOP=1 -c $sql
  if ($LASTEXITCODE -ne 0) { throw "La consulta falló." }
  return ($resultado | Out-String).Trim()
}

# ---------- 0. Docker ----------
Escribir-Paso "Comprobando Docker"
docker inspect -f "{{.State.Running}}" $contenedor 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { Detener "No encuentro el contenedor $contenedor. Abre Docker Desktop y vuelve a intentarlo." }
$enMarcha = (docker inspect -f "{{.State.Running}}" $contenedor | Out-String).Trim()
if ($enMarcha -ne "true") { Detener "El contenedor $contenedor está detenido. Abre Docker Desktop y espera a que arranque." }
Write-Host "Docker listo."

# ---------- 1. Dirección de la base ----------
if ($PruebaLocal) {
  Escribir-Paso "MODO PRUEBA: base local token_local (no es Render)"
  $url = "postgresql:///token_local?user=postgres"
} else {
  Escribir-Paso "Dirección de la base de Render"
  Write-Host "En Render: tu base PostgreSQL -> botón «Connect» -> pestaña «External» -> copia la «External Database URL»."
  $seguro = Read-Host "Pégala aquí (no se mostrará) y pulsa Enter" -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($seguro)
  try { $url = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }

  if ($url -notmatch '^postgres(ql)?://') { Detener "Eso no parece una dirección de PostgreSQL (debe empezar por postgresql://)." }
  if ($url -notmatch 'render\.com') { Detener "La dirección no es de Render. Copia la «External Database URL» (contiene render.com)." }
  if ($url -notmatch 'sslmode=') { if ($url.Contains("?")) { $url += "&sslmode=require" } else { $url += "?sslmode=require" } }
}

# Copiar los archivos SQL al contenedor.
docker exec $contenedor rm -rf $dirContenedor | Out-Null
docker exec $contenedor mkdir -p $dirContenedor | Out-Null
foreach ($archivo in Get-ChildItem -Path $carpetaMigraciones -Filter "*.sql") {
  docker cp $archivo.FullName "${contenedor}:$dirContenedor/$($archivo.Name)" | Out-Null
  if ($LASTEXITCODE -ne 0) { Detener "No se pudo preparar $($archivo.Name)." }
}

try {
  # ---------- 2. Conexión ----------
  Escribir-Paso "Probando la conexión"
  try { $info = Consultar $url "SELECT current_database() || ' · PostgreSQL ' || current_setting('server_version')" }
  catch { Detener "No se pudo conectar. Revisa que copiaste la «External Database URL» completa." }
  Write-Host "Conectado a: $info"
  $mayor = [int](Consultar $url "SELECT current_setting('server_version_num')::int / 10000")
  if ($mayor -gt 18) { Detener "La base usa PostgreSQL $mayor y las herramientas del contenedor son la versión 18. Avísame antes de seguir." }

  # ---------- 3. Revisión de solo lectura ----------
  Escribir-Paso "Revisión de solo lectura"
  New-Item -ItemType Directory -Force $carpetaRespaldos | Out-Null
  $archivoRevision = Join-Path $carpetaRespaldos "revision-$fecha.txt"
  $revision = docker exec $contenedor psql $url -X -f "$dirContenedor/revisar_antes_de_migrar.sql"
  if ($LASTEXITCODE -ne 0) { Detener "La revisión falló. Mira el mensaje de arriba." }
  $textoRevision = ($revision | Out-String)
  $textoRevision | Set-Content -Encoding UTF8 $archivoRevision
  Write-Host $textoRevision
  Write-Host "Revisión guardada en: $archivoRevision" -ForegroundColor Cyan

  if ($textoRevision -match 'FALTA') { Detener "Falta alguna tabla o columna que el código necesita (busca «FALTA» arriba). Envíame el archivo de revisión." }
  if ($textoRevision -match 'PARCIAL') { Detener "Alguna migración está aplicada a medias (busca «PARCIAL» arriba). Envíame el archivo de revisión." }
  if ($textoRevision -match 'EXISTE: avisar') { Detener "Hay una restricción que impediría los combos (busca «EXISTE» arriba). Envíame el archivo de revisión." }
  Write-Host "La revisión no encontró problemas." -ForegroundColor Green

  # ---------- 4. Confirmación ----------
  Escribir-Paso "Confirmación"
  Write-Host "Mira el apartado 5 de la revisión: esos pedidos (si hay) se cancelarán solos al estar el código nuevo activo."
  Write-Host "Si quieres conservar alguno, cierra esta ventana y márcalo como «confirmado» en el panel."
  $respuesta = Read-Host "Escribe CONTINUAR para hacer la copia de seguridad y aplicar las migraciones"
  if ($respuesta -cne "CONTINUAR") { Detener "Cancelado por ti." }

  # ---------- 5. Copia de seguridad ----------
  Escribir-Paso "Copia de seguridad"
  $nombreRespaldo = if ($PruebaLocal) { "prueba-local-$fecha.dump" } else { "respaldo-antes-2.0-$fecha.dump" }
  docker exec $contenedor pg_dump $url -Fc -f "$dirContenedor/$nombreRespaldo"
  if ($LASTEXITCODE -ne 0) { Detener "La copia de seguridad falló." }
  $destinoRespaldo = Join-Path $carpetaRespaldos $nombreRespaldo
  docker cp "${contenedor}:$dirContenedor/$nombreRespaldo" $destinoRespaldo | Out-Null
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $destinoRespaldo) -or (Get-Item $destinoRespaldo).Length -lt 1024) {
    Detener "La copia de seguridad no se guardó correctamente."
  }
  $tablasEnRespaldo = (docker exec $contenedor pg_restore -l "$dirContenedor/$nombreRespaldo" | Select-String "TABLE DATA").Count
  if ($tablasEnRespaldo -lt 5) { Detener "La copia de seguridad parece incompleta ($tablasEnRespaldo tablas)." }
  $tamano = [math]::Round((Get-Item $destinoRespaldo).Length / 1KB)
  Write-Host "Copia guardada: $destinoRespaldo ($tamano KB, $tablasEnRespaldo tablas con datos)" -ForegroundColor Green

  # ---------- 6. Migraciones ----------
  Escribir-Paso "Migraciones"
  foreach ($m in $migraciones) {
    if ((Consultar $url $m.comprobar) -eq "t") {
      Write-Host "$($m.nombre): ya estaba aplicada, se omite."
      continue
    }
    Write-Host "$($m.nombre): aplicando..."
    docker exec $contenedor psql $url -X -q -v ON_ERROR_STOP=1 -f "$dirContenedor/$($m.nombre).up.sql"
    if ($LASTEXITCODE -ne 0) {
      Write-Host "$($m.nombre) falló y se deshizo sola (transacción). Las anteriores sí quedaron aplicadas." -ForegroundColor Red
      Write-Host "Copia de seguridad disponible en: $destinoRespaldo" -ForegroundColor Red
      exit 1
    }
    Write-Host "$($m.nombre): aplicada." -ForegroundColor Green
  }

  # ---------- 7. Comprobación final ----------
  Escribir-Paso "Comprobación final"
  $todo = $true
  foreach ($m in $migraciones) {
    $ok = (Consultar $url $m.comprobar) -eq "t"
    if (-not $ok) { $todo = $false }
    Write-Host ("{0}: {1}" -f $m.nombre, $(if ($ok) { "OK" } else { "NO APLICADA" }))
  }
  if (-not $todo) { Detener "Alguna migración no quedó aplicada." }
  Write-Host ""
  Write-Host "LISTO: las tres migraciones están aplicadas." -ForegroundColor Green
  Write-Host "Copia de seguridad: $destinoRespaldo"
  Write-Host "Ya puedes abrir el panel y /seguimiento para comprobar que funcionan."
}
finally {
  docker exec $contenedor rm -rf $dirContenedor | Out-Null
  $url = $null
}
