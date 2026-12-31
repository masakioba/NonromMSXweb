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

## Mejor verlo que leerlo

### Juegos de ejemplo en MSX-BASIC
Fíjate en que todos estos juegos se ejecutan en un **intérprete compatible con MSX-BASIC escrito en JavaScript**, y no en la ROM de Microsoft MSX-BASIC.  
Así podrás comprobar su alto nivel de compatibilidad.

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

[Juego MSX-BASIC: Down River (Descenso del río)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/downrive.bas)  
Desciende por el río sin chocar contra las orillas. Flechas izquierda/derecha. Compatible con ratón.

[Juego MSX-BASIC: Briks (Rompeladrillos)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/briks.bas)  
Flechas izquierda/derecha. Compatible con ratón.

[Juego MSX-BASIC: Mole (Golpea al topo)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/mole.bas)  
Control con ratón.

[Juego MSX-BASIC: Quoridor (Juego de mesa)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/quoridor.bas)  
Compatible con ratón. Gana quien llegue primero a la fila más alejada del rival. En cada turno puedes moverte 1 casilla arriba, abajo, izquierda o derecha, o colocar una barrera para obstaculizar al oponente. Está prohibido cerrar completamente el paso: siempre debe quedar al menos un camino libre hasta la meta. Hay 20 barreras en total (10 cada uno) y no pueden superponerse ni una sola casilla. Si estás frente a frente con el rival sin barrera entre ambos ni detrás de él, puedes saltarlo; si detrás del rival hay una barrera, puedes moverte 1 casilla en diagonal hacia un lado libre.

[Juego MSX-BASIC: REVERSI (Othello)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/reversi.bas)  
Juega contra la computadora. Compatible con ratón.

[Juego MSX-BASIC: GOMOKU (Cinco en línea)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/gomoku.bas)  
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
- Compatible con VDP V9938 de MSX2 (JavaScript)
- Emulador compatible con CPU R800 (JavaScript)
- Compatible con llamadas al sistema de MSX-DOS 2 (JavaScript, sin ROM ni archivos de sistema de Microsoft)
- Compatible con llamadas al sistema de MSX-DOS (JavaScript, sin archivos de sistema de Microsoft, aunque también es capaz de arrancar el MSX-DOS original de Microsoft)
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
