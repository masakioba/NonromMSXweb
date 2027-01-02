[English](README.md) | **español** | [日本語 (Japanese)](README_ja.md)

# NonromMSXweb

[NonromMSXweb: Jugar en el entorno compatible con MSX](https://masakioba.github.io/NonromMSXweb/)

## Primicia mundial: Un entorno compatible con MSX de nuevo concepto, lanzado hacia 2027.

NonromMSXweb es un entorno de ejecución que recrea el MSX directamente en la web.  
Incluso si no conoces el MSX o no tienes un interés especial en él, puedes disfrutarlo como un intérprete BASIC ideal para minijuegos de baja resolución.  
Permite ejecutar fácilmente juegos y herramientas de MSX-BASIC y MSX-DOS.  
El sistema está implementado en JavaScript.  
A diferencia de los emuladores tradicionales, adopta un enfoque nuevo:  
**No necesitas volcar ni proporcionar ROMs ni archivos de sistema originales de MSX.**  
Incorpora un intérprete compatible con MSX-BASIC y un entorno de desarrollo compatible con MSX-DOS 2.  
Puedes ejecutar software MSX con gráficos tanto en el entorno compatible con MSX-BASIC como en el compatible con MSX-DOS 2.  
Admite imágenes ROM, imágenes de disco, imágenes de casete y archivos ZIP usados directamente como discos virtuales.  
También puede arrancar el MSX-DOS original (`MSX-DOS.SYS`, `COMMAND.COM`), aunque el entorno MSX-DOS 2 integrado resulta mucho más cómodo.

##  También estoy desarrollando versiones en C++ para Windows y otros sistemas operativos. (Se publicarán progresivamente.)

## Mejor verlo que leerlo

### Juegos de ejemplo en MSX-BASIC
Fíjate en que todos estos juegos se ejecutan en un **intérprete compatible con MSX-BASIC escrito en JavaScript**, y no en la ROM de Microsoft MSX-BASIC.  
Así podrás comprobar su alto nivel de compatibilidad.  

[MSXturboR y Prueba de sonido](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/sndtest.bas)

[Juego MSX-BASIC: Bomber 1 Shiki RIKKO](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/rikko.bas)  
Un juego de bombardeo en el que esquivas ataques de cazas Wildcat... o esa es la intención. Compatible con ratón.

[Juego MSX-BASIC: MISSILE DEFENSE (Defensa antimisiles)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/missile.bas)  
Intercepta misiles enemigos para proteger las ciudades. Compatible con ratón.

[Juego MSX-BASIC: SUPER 2D Grand Prix](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/sp2dgp.bas)  
Broma de actualidad: un juego de carreras con la premisa de haber desperdiciado 40 años para crearlo... o algo así. Compatible con ratón.

[Juego MSX-BASIC: Typing Shooter (Juego de mecanografía)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/typingsh.bas)  
Un juego de mecanografía donde las letras avanzan hacia ti y debes derribarlas en orden empezando por la letra más a la izquierda.  
Al pulsar la letra más a la izquierda disparas un proyectil para destruirla.  
Si un enemigo choca con tu cohete a la izquierda, pierdes la partida. Admite ratón, aunque aumenta la dificultad.

[Juego MSX-BASIC: OCTOPUS](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/octopus.bas)  
Bucea para recoger tesoros y llevarlos de vuelta al barco. Puedes llevar hasta 3 tesoros a la vez, con una pausa mínima de 1 segundo entre cada recogida. ¡Evita que el pulpo gigante te atrape! Flechas izquierda/derecha. Compatible con ratón.

[Juego MSX-BASIC : SLIP STREAM](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/slipstr.bas)  
Juego de desplazamiento lateral en el que esquivas obstáculos Desplazamiento horizontal con el V9958.  
Usa las flechas ↑ y ↓. También puedes jugar con el ratón.

[Juego MSX-BASIC: TURBO DRIFT (carrera de coches)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/tdrift.bas)  
Juega contra la computadora. Compatible con ratón.

[Juego MSX-BASIC: Beacon2 (PCM)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/beacon2.bas)  
Un juego en el que iluminas con el haz de un faro para rescatar barcos en peligro. Su propósito es probar
  si funcionan SCREEN 10 y el sonido PCM. Teclas de flecha izquierda/derecha. También se puede controlar con el ratón.

[Juego MSX-BASIC: Down River (Descenso del río)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/downrive.bas)  
Desciende por el río sin chocar contra las orillas. Flechas izquierda/derecha. Compatible con ratón.

[Juego MSX-BASIC: Briks (Rompeladrillos)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/briks.bas)  
Flechas izquierda/derecha. Compatible con ratón.

[Juego MSX-BASIC: Mole (Golpea al topo)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/mole.bas)  
Control con ratón.

[Juego MSX-BASIC: Quoridor (Juego de mesa)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/quoridor.bas)  
Compatible con ratón. Gana quien llegue primero a la fila más alejada del rival. En cada turno puedes moverte 1 casilla arriba, abajo, izquierda o derecha, o colocar una barrera para obstaculizar al oponente. Está prohibido cerrar completamente el paso: siempre debe quedar al menos un camino libre hasta la meta. Hay 20 barreras en total (10 cada uno) y no pueden superponerse ni una sola casilla. Si estás frente a frente con el rival sin barrera entre ambos ni detrás de él, puedes saltarlo; si detrás del rival hay una barrera, puedes moverte 1 casilla en diagonal hacia un lado libre.

[Juego MSX-BASIC: CHECKERS](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/checkers.bas)  
Juega contra la computadora. Compatible con ratón.

[Juego MSX-BASIC: REVERSI (Othello)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/reversi.bas)  
Juega contra la computadora. Compatible con ratón.

[Juego MSX-BASIC: GOMOKU (Cinco en línea)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/gomoku.bas)  
Juega contra la computadora. Compatible con ratón.

[Juego MSX-BASIC: GO7 (GO 7x7)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/go7.bas)  
Juega contra la computadora. Compatible con ratón.

### Juego de ejemplo en MSX-DOS
**Puedes comprobar cómo arranca un juego de MSX-DOS sin necesidad de tener MSX-DOS.**

[Juego MSX-DOS: spc3.com (Puzle de bloques)](https://masakioba.github.io/NonromMSXweb/?run=samplecom/spc3.com)  
Sin ratón (solo teclado). Compilado hace unos 35 años con BDS C; el código fuente original se perdió.

Desde la época activa del MSX, ejecutar software de MSX-DOS tenía el inconveniente de exigir MSX-DOS.  
Cuando desaparecieron los medios oficiales para conseguir MSX-DOS, usarlo se volvió aún más complicado.  
**NonromMSXweb resuelve este problema.**  
Aunque, claro está, cabe preguntarse qué sentido tiene resolverlo unos 42 años después del nacimiento de MSX-DOS.

## Características
- Compatible con MSX-BASIC (JavaScript, sin ROM)
- Compatible con MSX-BIOS (JavaScript, sin ROM)
- Compatible con VDP V9958 de MSXturboR (JavaScript)
- Emulador compatible con CPU R800 (JavaScript)
- Compatible con llamadas al sistema de MSX-DOS 2 (JavaScript, sin ROM ni archivos de sistema de Microsoft)
- Compatible con llamadas al sistema de MSX-DOS (JavaScript, sin archivos de sistema de Microsoft, aunque también es capaz de arrancar el MSX-DOS original de Microsoft)
- Compatible con sonido PCM (Javscript)
- Compatible con sonido Konami SCC (JavaScript)
- Compatible con sonido MSX-AUDIO (JavaScript)
- Compatible con sonido MSX-MIDI (JavaScript)
- Compatible con sonido PSG (JavaScript)
- Compatible con sonido FM (JavaScript)
- Idiomas de la interfaz web: inglés, español y japonés
- Fuentes de sistema MSX: INTL (inglés, español, francés, neerlandés, italiano), portugués de Brasil, ruso y japonés

## Programas compatibles
- MSX-BASIC `xxxx.BAS` (intérprete compatible con MSX-BASIC en JavaScript)
- Funciones `USR` de MSX-BASIC (emulador R800 en JavaScript)
- MSX-BASIC `BLOAD "xxxx.bin",R` (emulador R800 en JavaScript)
- MSX-DOS 2 `xxxx.COM` (llamadas al sistema compatibles en JavaScript; p. ej. MSX-C 1.2)
- MSX-DOS `xxxx.COM` (llamadas al sistema compatibles en JavaScript; p. ej. `ASM.COM` "MSX Self Assembler Rev 1.4", K. Nagai 1987)
- CP/M `xxxx.COM` (p. ej. BDS C, M80/L80, ZSM, Z80ASM)
- MSX-DOS 1/2 `xxxx.BAT` (archivos por lotes en el shell compatible con MSX-DOS 2 en JavaScript)

## Diferencias respecto a los emuladores tradicionales
La diferencia entre un emulador MSX tradicional y NonromMSXweb es similar a la diferencia entre **VMware** y **Wine**.  
Ambos permiten ejecutar aplicaciones de Microsoft Windows sobre GNU/Linux,  
pero hay una diferencia decisiva:  
Para ejecutar aplicaciones de Windows en VMware necesitas conseguir e instalar una copia real de Microsoft Windows.  
En cambio, Wine no necesita Microsoft Windows.  
NonromMSXweb se parece a Wine en ese aspecto:  
**no requiere ROMs de sistema originales ni archivos de sistema originales**.

## Partes implementadas
- Intérprete compatible con MSX-BASIC en JavaScript.
- Capa compatible con MSX-BIOS en JavaScript.
- VDP del MSX (equivalente a una GPU moderna) en JavaScript.
- Llamadas al sistema compatibles con MSX-DOS 2 en JavaScript.
- Emulador de CPU R800/Z80 en JavaScript.

## Lo que deja de ser necesario gracias a la implementación en JavaScript
- Sin BIOS-ROM.
- Sin BASIC-ROM.
- Sin ROM de MSX-DOS 2.
- Sin archivos de sistema de MSX-DOS (`MSX-DOS.SYS`, `COMMAND.COM`).
- Sin archivos de sistema de MSX-DOS 2 (`MSX-DOS2.SYS`, `COMMAND2.COM`).
- Se elimina la mayor parte de la emulación Z80 innecesaria del sistema y de MSX-BASIC.

## Ventajas frente al método tradicional
- Evita problemas de derechos de autor de las ROMs.
- Listo para usar al instante, sin configuración.
- Menos ejecución desperdiciada al no pasar por código Z80 en las operaciones del sistema.
- Sin espera de arranque de MSX (no aparece pantalla de boot).
- Al residir el sistema en JavaScript, queda más memoria libre en el espacio RAM del MSX, permitiendo ejecutar programas grandes que fallaban por falta de memoria en otros entornos.
- Al implementar también el sistema en JavaScript, la experiencia de uso es más cómoda.
- Permite aprovechar las capacidades de JavaScript sin tener que imitar las limitaciones del hardware original.

## Desventajas frente al método tradicional
- Los emuladores tradicionales ofrecen mayor fidelidad al hardware original.
- Todavía tiene menos trayectoria.

Aun así, puedes probarlo ahora mismo.

[English](file_loading_guide_en.md) | **español** | [日本語 (Japanese)](file_loading_guide.md)

# Guía de carga y ejecución de archivos en NonromMSXweb

Esta guía de referencia resume cómo cargar ROMs, discos, casetes, archivos individuales y ejemplos BASIC en NonromMSXweb (`msxnorom.html`), así como las reglas de **CORS (origen cruzado)** del navegador, las restricciones de `file://` y otras consideraciones importantes.

---

## Índice
1. [Estructura de unidades y reglas de almacenamiento (A: / B: / C:)](#1-estructura-de-unidades-y-reglas-de-almacenamiento-a--b--c)
2. [Cómo cargar archivos mediante la interfaz](#2-cómo-cargar-archivos-mediante-la-interfaz)
   - [Arrastrar y soltar](#2-1-arrastrar-y-soltar)
   - [Botón "ROM/DISK/CAS"](#2-2-botón-romdiskcas)
   - [Botón "Subir"](#2-3-botón-subir)
   - [Iconos de unidad (A: / B: / C:)](#2-4-iconos-de-unidad-a--b--c)
   - [Selector de ejemplos BASIC (`./basicsrc/`)](#2-5-selector-de-ejemplos-basic-basicsrc)
   - [Pegar y editar código (portapapeles / `Ctrl+V`)](#2-6-pegar-y-editar-código-portapapeles--ctrlv)
3. [Inicio automático mediante parámetros de URL](#3-inicio-automático-mediante-parámetros-de-url)
   - [Inicio con detección automática (`?run=` / `?url=`)](#3-1-inicio-con-detección-automática-run--url)
   - [Parámetros compatibles con WebMSX](#3-2-parámetros-compatibles-con-webmsx)
   - [Arranque predeterminado en DOS 2 (`?d=1`)](#3-3-arranque-predeterminado-en-dos-2-d1)
   - [URL para compartir código BASIC (`#b=`)](#3-4-url-para-compartir-código-basic-b)
4. [Comportamiento según el tipo de archivo](#4-comportamiento-según-el-tipo-de-archivo)
   - [Cartuchos ROM (`.rom`)](#4-1-cartuchos-rom-rom)
   - [Imágenes de disquete (`.dsk`)](#4-2-imágenes-de-disquete-dsk)
   - [Cintas de casete (`.cas`)](#4-3-cintas-de-casete-cas)
   - [Archivos ZIP (`.zip`)](#4-4-archivos-zip-zip)
   - [Archivos individuales (`.bas` / `.bin` / `.com` / otros)](#4-5-archivos-individuales-bas--bin--com--otros)
5. [Ejecución y descarga de archivos entre BASIC y MSX-DOS 2](#5-ejecución-y-descarga-de-archivos-entre-basic-y-msx-dos-2)
6. [Problemas de CORS (origen cruzado), restricciones de `file://` y notas sobre HTTPS](#6-problemas-de-cors-origen-cruzado-restricciones-de-file-y-notas-sobre-https)
7. [Problemas frecuentes y soluciones](#7-problemas-frecuentes-y-soluciones)

---

## 1. Estructura de unidades y reglas de almacenamiento (A: / B: / C:)

| Unidad | Uso | Persistencia | Notas |
|---|---|---|---|
| **A:** | Disquete 1 (`.dsk` / disco virtual `.zip`) | No (en memoria) | Se sobrescribe al cambiar de disco |
| **B:** | Disquete 2 (`.dsk` / disco virtual `.zip`) | No (en memoria) | Para juegos o programas de varios discos |
| **C:** | Almacenamiento integrado del navegador (IndexedDB) | **Persistente** | Compartida entre BASIC y MSX-DOS 2; admite subdirectorios |

- **Archivos incluidos en el primer inicio (`C:`)**: Solo en el primer arranque se copian automáticamente `CR3.BIN`, `CR3.COM` y `SPC3.COM` desde `msx_r800.js` a `C:` (si los borras después, no vuelven a copiarse).
- **Sin ensuciar `C:`**: Los archivos `.rom`, `.dsk`, `.cas` y `.zip`, así como `.bin`, `.com` y `.bas` abiertos mediante `?run=`, **se ejecutan únicamente en memoria y nunca se guardan en `C:` (IndexedDB)**.

---

## 2. Cómo cargar archivos mediante la interfaz

### 2-1. Arrastrar y soltar
Si arrastras y sueltas un archivo en cualquier parte de la pantalla, se detectará automáticamente según el modo activo, la extensión y los bytes de cabecera.

- **Al soltar archivos en la pantalla de MSX-BASIC**
  - `.rom` (o binario de ≥ 8 KB con cabecera `AB` en `0x0000` o `0x4000`) → Inicia la ROM en memoria (no se guarda en `C:`)
  - `.dsk` → Muestra el diálogo para elegir unidad y "Solo insertar o Iniciar" (no se guarda en `C:`)
  - `.cas` (o cabecera MSX CAS) → Inserta la cinta e inicia automáticamente (no se guarda en `C:`)
  - `.zip` → Inicia la ROM/DSK/CAS incluida o monta un disco virtual FAT12 (ver [4-4](#4-4-archivos-zip-zip))
  - `.bas` / `.txt` → **Se guarda en la unidad `C:`** y al mismo tiempo **se carga en la memoria BASIC (`LIST`)** (los binarios tokenizados `0xFF` se destokenizan automáticamente)
  - `.bin` / `.com` / `.dat` / otros → **Se guardan en la unidad `C:`**
  - `.jsonl` → Se importa como colección de programas JSONL
- **Al soltar archivos en la pantalla de MSX-DOS 2**
  - `.rom` / `.dsk` / `.cas` / `.zip` / `.jsonl` → Se transfieren automáticamente al lado MSX para iniciarse o procesarse (al iniciar ROM/DSK/CAS sale automáticamente de DOS 2 hacia la pantalla MSX)
  - Cualquier otro archivo normal (`.com`, `.bin`, `.bas`, `.c`, `.asm`, `.h`, `.bat`, `.txt`, etc.) → **Se guarda directamente en la unidad y directorio actual de DOS 2**

### 2-2. Botón "ROM/DISK/CAS"
- Extensiones admitidas: `.rom` / `.dsk` / `.cas` / `.zip`
- Permite seleccionar un archivo de tu PC e iniciarlo de inmediato (incluso si hay un programa BASIC en ejecución o estás en DOS 2, detiene/cambia de modo automáticamente y restablece la paleta de colores a `15,4,4`).

### 2-3. Botón "Subir"
- Realiza exactamente el mismo procesamiento que Arrastrar y soltar. Permite seleccionar varios archivos a la vez.

### 2-4. Iconos de unidad (A: / B: / C:)
- Al hacer clic en los iconos **A:** o **B:** en la parte inferior de la pantalla, puedes insertar `.dsk` / `.zip`, arrancar el disco, iniciar MSX-DOS, listar `FILES` o expulsar directamente en esa unidad.
- Desde el icono **C:** puedes consultar y gestionar los archivos del almacenamiento interno del navegador.

### 2-5. Selector de ejemplos BASIC (`./basicsrc/`)
El desplegable (`Select BASIC Sample...`) admite tanto definiciones en arrays dentro del HTML como la **carga automática de archivos `.bas` externos**.

- Si añades `<option value="xxxx.bas">Título</option>` en `<select id="sample-select">` del HTML, o configuras `key: 'xxxx.bas'` en `SAMPLE_PROGRAMS`, al seleccionarlo descargará **`./basicsrc/xxxx.bas`** mediante `fetch()` y lo ejecutará automáticamente.
- Compatible tanto con ASCII / UTF-8 (con o sin BOM) como con binarios tokenizados de MSX (cabecera `0xFF`).
- Restablece automáticamente la paleta de 16 colores y los colores de pantalla (`15,4,4`) justo antes de ejecutar.
- **Nota**: Como utiliza `fetch()`, solo funciona en servidores `http://` / `https://` (no funciona abriendo el HTML directamente con `file://`; ver [Sección 6](#6-problemas-de-cors-origen-cruzado-restricciones-de-file-y-notas-sobre-https)).

### 2-6. Pegar y editar código (portapapeles / `Ctrl+V`)
- Pulsa `Ctrl+V` sobre la pantalla o haz clic en **Pegar** para importar código BASIC desde el portapapeles.
- Si ya existe un programa en memoria y pegas líneas numeradas, aparecerá un diálogo con las opciones **Borrar y pegar (NEW + Pegar)**, **Añadir / Combinar con líneas existentes** y **Cancelar** (si la memoria está vacía, se pega al instante).

---

## 3. Inicio automático mediante parámetros de URL

Admite tanto parámetros de consulta (`?`) como fragmentos hash (`#`), sin distinguir entre mayúsculas y minúsculas en los nombres de parámetro.

### 3-1. Inicio con detección automática (`?run=` / `?url=`)
Detecta el formato automáticamente a partir de la extensión y los bytes iniciales, y **lo ejecuta directamente en memoria sin guardarlo en `C:`**.

```text
https://example.com/NonromMSXweb/?run=basicsrc/rikko.bas
https://example.com/NonromMSXweb/?run=games/spc3.com
https://example.com/NonromMSXweb/?run=games/cr3.bin
https://example.com/NonromMSXweb/?run=games/1942.rom
https://example.com/NonromMSXweb/?run=games/arctic.zip
https://example.com/NonromMSXweb/?run=games/tape.cas
```

| Formato | Comportamiento de `?run=` | ¿Se guarda en `C:`? |
|---|---|---|
| `.bas` | Destokeniza / decodifica UTF-8 → restablece colores → ejecuta automáticamente en BASIC | No |
| `.bin` | Restablece colores → ejecuta `BLOAD ,R` directamente en memoria | No |
| `.com` | Cambia a MSX-DOS 2 → ejecuta el `.COM` directamente desde memoria | No |
| `.rom` | Cambia automáticamente a 3,58 MHz → inicia el cartucho ROM | No |
| `.dsk` | Monta en `A:` → arranca el disco (sector de arranque / `AUTOEXEC.BAS` / MSX-DOS) | No |
| `.cas` | Inserta el casete → arranca automáticamente según el tipo del primer archivo | No |
| `.zip` | Analiza el contenido → inicio directo de archivo único o disco virtual FAT12 (ver [4-4](#4-4-archivos-zip-zip)) | No |

### 3-2. Parámetros compatibles con WebMSX

| Uso | Nombre del parámetro (cualquiera es válido) |
|---|---|
| Iniciar ROM | `ROM`, `ROM_URL`, `CARTRIDGE1`, `CARTRIDGE1_URL` |
| Iniciar disco A: | `DISK`, `DISK_URL`, `DISKA`, `DISKA_URL`, `DISKA_FILES_URL` |
| Solo insertar disco B: (combinable con A:) | `DISKB`, `DISKB_URL`, `DISKB_FILES_URL` |
| Iniciar casete | `TAPE`, `TAPE_URL`, `CAS`, `CAS_URL`, `CASSETTE_URL` |
| Ejecutar un `.BAS` concreto tras montar el disco | `BASIC_RUN` (ej.: `?DISK=demo.zip&BASIC_RUN=GAME.BAS`) |

Ejemplos:
```text
?CARTRIDGE1_URL=games/1942.zip
?DISKA_URL=games/disk1.zip&DISKB_URL=games/disk2.zip
?TAPE_URL=games/game_cas.zip
?DISK=games/pack.zip&BASIC_RUN=MAIN.BAS
```

### 3-3. Arranque predeterminado en DOS 2 (`?d=1`)
- Si se indica `?d=1` (o `&d=1` / `#d=1`) y no hay ningún parámetro de ROM, disco, casete, `?run=` ni `#b=`, NonromMSXweb **inicia directamente en MSX-DOS 2**.
```text
https://example.com/NonromMSXweb/?d=1
```

### 3-4. URL para compartir código BASIC (`#b=`)
- Formato generado por el botón de compartir URL en la barra de herramientas:
```text
#b=<código BASIC comprimido o codificado para URL>
#b=<código>&run=0   (solo cargar, sin ejecución automática)
```
Nota: Cuando está presente `b=`, `run=0` / `run=1` funciona como indicador de ejecución automática y no entra en conflicto con `?run=` para carga de archivos.

---

## 4. Comportamiento según el tipo de archivo

### 4-1. Cartuchos ROM (`.rom`)
- Detecta automáticamente mappers MegaROM (ASCII8, ASCII16, Konami, Konami SCC, etc.) e inicia a 3,58 MHz.
- También puede iniciarse desde BASIC con `ROM "file.rom"`.

### 4-2. Imágenes de disquete (`.dsk`)
- Compatible con imágenes FAT12 de 720 KB / 360 KB y discos de juegos con cargador de arranque propio.
- Comprueba primero el sector de arranque; en discos FAT12 estándar, arranca MSX-DOS si existen `MSXDOS.SYS` + `COMMAND.COM`, ejecuta `AUTOEXEC.BAS` en BASIC si existe, o muestra la lista de archivos.
- Al iniciar mediante URL, omite el diálogo de confirmación y arranca de inmediato desde `A:`.

### 4-3. Cintas de casete (`.cas`)
- Reconoce automáticamente la cabecera `.CAS` estándar (`1F A6 DE BA CC 13 7D 74`).
- En el inicio automático detecta el tipo del primer archivo y ejecuta:
  - BINARY (`0xD0`) → `BLOAD "CAS:",R`
  - TOKENIZED BASIC (`0xD3`) → `CLOAD` + `RUN`
  - ASCII (`0xEA`) → `RUN "CAS:"`
- Desde BASIC están disponibles `CLOAD`, `CLOAD?`, `CSAVE`, `LOAD "CAS:"`, `SAVE "CAS:"`, `RUN "CAS:"`, `BLOAD "CAS:",R`, `BSAVE "CAS:"` y `MOTOR ON|OFF`.

### 4-4. Archivos ZIP (`.zip`)
El comportamiento se elige automáticamente según el contenido del archivo ZIP:

1. **Si el ZIP contiene un único `.rom`, `.dsk` o `.cas`**
   - `.rom`, `.cas` y los `.dsk` abiertos por URL arrancan inmediatamente sin confirmación.
   - Si abres localmente un ZIP con un `.dsk`, podrás elegir la unidad A:/B: y entre "Solo insertar" o "Iniciar".
2. **Si el ZIP contiene varios `.rom` / `.dsk` / `.cas`**
   - Se muestra un diálogo de selección para elegir qué archivo iniciar o insertar.
3. **Si el ZIP no contiene `.rom` / `.dsk` / `.cas` (por ejemplo, un programa + varios archivos de datos)**
   - **Monta todos los archivos incluidos en bloque como un disquete virtual FAT12 de 720 KB en `A:`** (límites: 700 KB descomprimidos, 112 archivos, 2 MB comprimidos).
   - Si incluye `AUTOEXEC.BAS`, se ejecuta automáticamente (y puede leer directamente los `.DAT`, `.BIN`, etc. incluidos en `A:`).
   - Si deseas ejecutar automáticamente otro `.BAS` distinto de `AUTOEXEC.BAS`, utiliza `?DISK=pack.zip&BASIC_RUN=GAME.BAS`.
   - Si incluye `MSXDOS.SYS` + `COMMAND.COM`, arranca MSX-DOS automáticamente.

### 4-5. Archivos individuales (`.bas` / `.bin` / `.com` / otros)

| Extensión | Arrastrar y soltar / Subir localmente | URL (`?run=`) |
|---|---|---|
| `.bas` | Se guarda en `C:` + se carga en memoria BASIC (`LIST`, sin autoarranque) | Se carga y ejecuta en memoria sin guardarlo en `C:` |
| `.bin` | Se guarda en `C:` (ejecutar con `BLOAD "C:NAME.BIN",R`) | Ejecuta `BLOAD ,R` directo en memoria sin guardarlo en `C:` |
| `.com` | Se guarda en `C:` (ejecutar con `NAME.COM` desde DOS 2 o BASIC) | Cambia a DOS 2 y ejecuta en memoria sin guardarlo en `C:` |
| `.c` / `.asm` / `.txt` etc. | En BASIC se guarda en `C:\`; en DOS 2 se guarda en el directorio actual | — |

---

## 5. Ejecución y descarga de archivos entre BASIC y MSX-DOS 2

- **BASIC → DOS 2**
  - Ejecuta `DOS2` o `CALL SYSTEM` (`_SYSTEM`) para pasar al intérprete de comandos DOS 2.
  - Escribir un archivo con extensión `.com` como `spc3.com` o `A:TEST.COM` cambia automáticamente a DOS 2 y lo ejecuta.
  - Admite `FILES "*.BAS"`, `KILL "*.TMP"`, `CALL CD("SUB")`, `CALL MD("SUB")` y `CALL RD("SUB")`.
- **DOS 2 → BASIC**
  - Escribir `xxxx.bas` (con la extensión `.bas` obligatoria) cambia a BASIC y ejecuta el programa automáticamente (no regresa a DOS 2).
  - Escribir `bload "cr3.bin",r` cambia a BASIC y ejecuta `BLOAD`.
- **Descarga (exportación) al PC**
  - BASIC: `DOWNLOAD "filename"` (los `.BAS` tokenizados se convierten automáticamente a texto ASCII al descargarlos)
  - DOS 2: `DOWNLOAD filename`
- **Restablecer colores**
  - Común en BASIC y DOS 2: `COLRESET` (restablece la paleta de 16 colores y texto/fondo/borde a `15,4,4`; en BASIC también funcionan `COLOR=NEW` y `COLOR=RESTORE` de forma compatible con MSX2 real).

---

## 6. Problemas de CORS (origen cruzado), restricciones de `file://` y notas sobre HTTPS

Por las políticas de seguridad del navegador, las funciones que usan `fetch()` (`?run=`, parámetros URL de WebMSX y la carga de `./basicsrc/` desde `Select BASIC Sample...`) siguen estas reglas:

### 6-1. CORS (Cross-Origin Resource Sharing)
- **Mismo origen (mismo protocolo, dominio y puerto): sin problemas**
  - Ejemplo: Cargar `basicsrc/rikko.bas` o `games/spc3.com` desde el HTML alojado en `https://masakioba.github.io/NonromMSXweb/` no produce errores CORS.
- **URL de otro dominio (origen cruzado)**
  - Solo puede leerse si el servidor remoto devuelve la cabecera HTTP **`Access-Control-Allow-Origin: *`** (o autoriza expresamente tu dominio).
  - Si el servidor externo no incluye esa cabecera, el navegador bloquea la petición con **`Failed to fetch` (error CORS)**.
  - **Solución recomendada**: Aloja los archivos en el **mismo servidor que NonromMSXweb (por ejemplo, GitHub Pages)** y referéncialos mediante rutas relativas.

### 6-2. Restricción al abrir localmente con `file://`
- Si abres `msxnorom.html` con doble clic desde el explorador de archivos como **`file:///...`**, Chrome, Edge y Firefox bloquean por seguridad **todas las peticiones `fetch()`, incluso a `./basicsrc/xxxx.bas` dentro de la misma carpeta** (`Failed to fetch`).
- **Cómo probarlo localmente en tu PC**:
  - La carga de archivos locales (Arrastrar y soltar, botón **ROM/DISK/CAS** y botón **Subir**) sí funciona con `file://`.
  - Para probar los ejemplos de `./basicsrc/` o el arranque por URL `?run=`, inicia un servidor HTTP local en la carpeta y abre `http://localhost:8000/msxnorom.html`:
    ```powershell
    python -m http.server 8000
    ```

### 6-3. HTTPS y contenido mixto (Mixed Content)
- Cuando NonromMSXweb se sirve por **`https://`** (como en GitHub Pages), indicar una URL externa **`http://`** (sin cifrar) en un parámetro será bloqueado por la protección de contenido mixto del navegador.
- Usa siempre **`https://`** para URLs externas o rutas relativas en el mismo servidor.

### 6-4. Mayúsculas y minúsculas en el servidor (Linux / GitHub Pages)
- En Windows local no se distingue entre `RIKKO.BAS` y `rikko.bas`, pero **en GitHub Pages y servidores Linux la distinción es estricta**.
- Asegúrate de que los nombres de archivo y carpeta en `<option value="rikko.bas">` o `?run=basicsrc/rikko.bas` coincidan exactamente en mayúsculas y minúsculas con los del servidor.

### 6-5. Política de reproducción automática de audio al iniciar por URL (Autoplay Policy)
- Al abrir directamente una URL, el navegador mantiene `AudioContext` en pausa (`suspended`) hasta el primer clic o pulsación de tecla, por lo que el sonido comienza tras la primera interacción del usuario.
- Para evitar que los programas BASIC que esperan con `IF PLAY(0) THEN ...` se queden bloqueados por esta restricción, NonromMSXweb incluye un respaldo por reloj en tiempo real y ejecuta `resume()` automáticamente en la primera interacción.

---

## 7. Problemas frecuentes y soluciones

| Síntoma | Causa principal | Solución |
|---|---|---|
| Aparece `Failed to fetch` (selector de ejemplos / `?run=`) | 1. Abierto directamente con `file://` 2. Dominio externo bloqueado por CORS 3. URL `http://` solicitada desde una página `https://` | Abrir a través de un servidor HTTP/HTTPS; alojar archivos en el mismo servidor; usar `https://` |
| Aparece `HTTP 404` | Archivo en una ruta incorrecta o diferencia de mayúsculas/minúsculas en Linux/GitHub Pages | Verificar la ruta (ej. dentro de `basicsrc/`) y la coincidencia exacta de mayúsculas y minúsculas |
| Sigue el comportamiento antiguo tras actualizar el servidor | Caché del navegador | Recargar forzando caché con `Ctrl + F5` |
| Subí un `.bas` pero no aparece en `C:` | Versión antigua en caché o directorio actual distinto en DOS 2 | En la última versión se guarda automáticamente en `C:\`; comprobar con `FILES "C:"` |
| Los colores de pantalla quedan raros al cambiar de juego | El juego anterior modificó la paleta o ejecutó `COLOR 15,1,1` | Ejecutar `COLRESET` en BASIC o DOS 2 (se ejecuta automáticamente al elegir ejemplos o iniciar ROM/DSK) |
