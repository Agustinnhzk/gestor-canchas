// Arma la carpeta "licencias-pendrive" para llevar en un pendrive y emitir licencias
// con doble click, sin abrir el proyecto ni escribir comandos.
//   pnpm licencias:pendrive
// Contenido:
//   Emitir licencia.bat   pregunta los datos, genera el código y lo copia al portapapeles
//   Ver licencias.bat     lista lo emitido
//   motor/licencias.mjs   la herramienta en un solo archivo (necesita Node instalado)
//   licencias-privado/    TUS CLAVES y el registro (copiado de la carpeta del proyecto)
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..', '..', '..');
const salida = join(raiz, 'licencias-pendrive');
const privado = join(raiz, 'licencias-privado');

if (!existsSync(join(privado, 'privada.key'))) {
  console.error('No encuentro licencias-privado/privada.key. Corré primero "pnpm licencias claves".');
  process.exit(1);
}

rmSync(join(salida, 'motor'), { recursive: true, force: true });
mkdirSync(join(salida, 'motor'), { recursive: true });

await build({
  entryPoints: [join(aqui, '..', 'src', 'cli.ts')],
  outfile: join(salida, 'motor', 'licencias.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  legalComments: 'none',
  logLevel: 'warning',
});

// Las claves y el registro: solo si en el pendrive todavía no hay (para no pisar un registro más nuevo).
if (!existsSync(join(salida, 'licencias-privado', 'privada.key'))) {
  cpSync(privado, join(salida, 'licencias-privado'), { recursive: true });
  console.log('Claves y registro copiados.');
} else {
  console.log('El kit ya tenía claves: no las toqué (solo actualicé el motor).');
}

const crlf = (t) => t.replace(/\r?\n/g, '\r\n');
// Usa el Node portátil del kit (motor\node.exe) si está; si no, el instalado en la PC.
const comun = `@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "NODE=%~dp0motor\\node.exe"
if exist "%NODE%" goto conNode
set "NODE=node"
where node >nul 2>nul
if not errorlevel 1 goto conNode
echo.
echo  No encuentro Node.js: ni el portatil del kit ni uno instalado en esta PC.
echo  En una PC que tenga Node, abri "Preparar Node portatil.bat" una vez
echo  y desde ahi el kit funciona en cualquier PC.
echo.
pause
exit /b 1
:conNode
`;

writeFileSync(join(salida, 'Emitir licencia.bat'), crlf(`${comun}
title Emitir licencia - Gestor de canchas
:inicio
cls
echo ==========================================================
echo           GESTOR DE CANCHAS  -  Emitir licencia
echo ==========================================================
echo.
set "PREDIO="
set /p "PREDIO=Nombre del predio: "
if "%PREDIO%"=="" goto inicio

echo.
echo Plan:   1 = Basico (instalado)    2 = Pro (con nube)
choice /c 12 /n /m "Elegi 1 o 2: "
if errorlevel 2 (set "PLAN=pro") else (set "PLAN=basico")

echo.
echo Modulos:   1 = Ninguno   2 = Torneos   3 = Caja/cantina   4 = Torneos y Caja
choice /c 1234 /n /m "Elegi 1, 2, 3 o 4: "
set "MODULOS="
if errorlevel 4 (set "MODULOS=torneos,caja") else if errorlevel 3 (set "MODULOS=caja") else if errorlevel 2 (set "MODULOS=torneos")

echo.
echo Soporte:   1 = Pago unico (con capacitacion)   2 = Mantenimiento mensual
choice /c 12 /n /m "Elegi 1 o 2: "
if errorlevel 2 (set "SOPORTE=mensual") else (set "SOPORTE=pago-unico")

echo.
set "EQUIPO="
echo Codigo de la PC del cliente: lo ve en la pantalla de activacion del programa.
set /p "EQUIPO=Codigo de equipo (ej. AB12-CD34-EF56): "
if "%EQUIPO%"=="" (
  echo  Sin codigo de equipo la licencia no funciona en el programa instalado.
  set /p "EQUIPO=Codigo de equipo: "
)

echo.
set "HASTA="
set /p "HASTA=Soporte hasta (AAAA-MM-DD, Enter = un año desde hoy): "
set "TELEFONO="
set /p "TELEFONO=Telefono del cliente (opcional): "
set "NOTAS="
set /p "NOTAS=Notas (opcional): "

set "EXTRA="
if not "%EQUIPO%"=="" set EXTRA=%EXTRA% --equipo "%EQUIPO%"
if not "%HASTA%"=="" set EXTRA=%EXTRA% --hasta "%HASTA%"
if not "%TELEFONO%"=="" set EXTRA=%EXTRA% --telefono "%TELEFONO%"
if not "%NOTAS%"=="" set EXTRA=%EXTRA% --notas "%NOTAS%"

echo.
echo ----------------------------------------------------------
"%NODE%" "motor\\licencias.mjs" emitir --carpeta "licencias-privado" --predio "%PREDIO%" --plan %PLAN% --modulos "%MODULOS%" --soporte %SOPORTE% %EXTRA% --copiar
echo ----------------------------------------------------------
echo.
echo El codigo tambien queda guardado en licencias-privado\\emitidas
echo.
choice /c SN /n /m "Emitir otra? (S/N): "
if errorlevel 2 exit /b 0
goto inicio
`));

writeFileSync(join(salida, 'Ver licencias.bat'), crlf(`${comun}
title Licencias emitidas - Gestor de canchas
"%NODE%" "motor\\licencias.mjs" lista --carpeta "licencias-privado"
echo.
pause
`));

writeFileSync(join(salida, 'Preparar Node portatil.bat'), crlf(`@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title Preparar Node portatil - Kit de licencias
echo Copia el Node.js de esta PC adentro del kit (motor\\node.exe, unos 80 MB),
echo asi despues el kit funciona en cualquier PC aunque no tenga Node instalado.
echo.
set "ORIGEN="
for /f "delims=" %%i in ('where node 2^>nul') do if not defined ORIGEN set "ORIGEN=%%i"
if not defined ORIGEN (
  echo  Esta PC no tiene Node.js. Hacelo desde una PC que lo tenga ^(por ejemplo, la tuya^).
  echo.
  pause
  exit /b 1
)
echo Copiando "%ORIGEN%" ...
copy /y "%ORIGEN%" "motor\\node.exe" >nul
if errorlevel 1 (
  echo  No se pudo copiar. Fijate que el pendrive tenga espacio y no este protegido contra escritura.
) else (
  "motor\\node.exe" --version >nul 2>nul && echo  Listo: el kit ya trae su propio Node.
)
echo.
pause
`));

// Si el kit se arma en Windows, ya se lleva el Node con el que se está corriendo.
if (process.platform === 'win32') {
  cpSync(process.execPath, join(salida, 'motor', 'node.exe'));
  console.log('Node portátil incluido en motor\\node.exe.');
}

writeFileSync(join(salida, 'LEEME.txt'), crlf(`GESTOR DE CANCHAS - KIT DE LICENCIAS

Emitir licencia.bat  -> doble click, contestas las preguntas y el codigo queda copiado (Ctrl+V para pegarlo).
Ver licencias.bat    -> lista de todo lo que emitiste.

Node.js: si existe motor\\node.exe el kit usa ese y funciona en cualquier PC.
Si no esta, abri una vez "Preparar Node portatil.bat" desde una PC que tenga Node instalado
(por ejemplo la tuya) y lo copia solo. Sin eso, la PC necesita Node instalado (https://nodejs.org).

MUY IMPORTANTE
- La carpeta "licencias-privado" tiene tu clave privada: quien la tenga puede crear licencias.
  No la compartas, no la subas a ningun lado y hace una segunda copia de este pendrive.
- A partir de ahora usa SIEMPRE este pendrive para emitir, asi el registro (registro.csv) queda en un solo lugar.
`));

console.log(`Kit listo en ${salida}. Copiá esa carpeta entera al pendrive.`);
