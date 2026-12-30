# Simulador privado de One Piece TCG

Proyecto personal, sin relación con Bandai. Las imágenes y los textos de las cartas son de sus dueños: no lo hagas público.

## Jugar sin instalar nada más

Descarga la última versión en la sección **Releases** de esta página. Las dos aplicaciones llevan dentro todas las cartas e imágenes.

- **Windows** (`.exe`): ábrelo y se instala solo. Como no está firmado, Windows puede avisar: «Más información» → «Ejecutar de todas formas». La primera vez, si quieres jugar online, permite el acceso a redes privadas.
- **Android 11 o posterior** (`.apk`): ábrelo en el móvil y permite instalar aplicaciones de origen desconocido. Se juega en horizontal y se amplía con dos dedos.

### Online entre aplicaciones

La partida vive en un PC con la aplicación de Windows abierta. En «Jugar online» sale su dirección (por ejemplo `http://192.168.1.5:5180`). El rival la escribe en su aplicación, de Windows o de Android, o la abre en un navegador. Los dos tienen que estar en la misma red o VPN. Dos móviles pueden jugar entre sí si los dos entran en el mismo PC.

Los mazos y las estadísticas de cada aplicación se guardan en su aparato y no se comparten.

## Desde el código

1. Instala Node.js 24 o posterior y ejecuta `npm install`.
2. `npm run dev` abre el juego en http://127.0.0.1:5178. `npm run online` lo abre también a otros PC de tu red.

`local.config.json` es opcional: con `{ "optcgsim": "C:\\ruta\\a\\OPTCGSim_Data\\StreamingAssets" }`, el editor puede abrir los mazos de tu OPTCGSim.

- `npm run check`: tipos.
- `npm test`: pruebas.

## Crear las aplicaciones

- **Windows:** `cd escritorio`, `npm install` y `npm run exe`. La carpeta del proyecto tiene que tener una ruta corta, como `C:\optcg`: con una muy larga, el instalador falla.
- **Android:** `npx vite build` y `node tools/apk.ts <JDK 21> <build-tools 36> <platforms/android-36>`. La primera vez crea la firma en `android/firma/`, que no se sube: guárdala, porque sin ella los móviles no aceptan una versión nueva encima de la anterior.

Los archivos salen en `salida/`.

## Carpetas

- `engine/`: reglas, bots, estadísticas y sugerencias.
- `web/`: pantallas.
- `server/`: salas online, mazos, partidas e imágenes.
- `escritorio/` y `android/`: las dos aplicaciones.
- `tools/`: importación de cartas y registros, y creación del `.apk`.
- `data/`: cartas, mazos, imágenes normales y artes alternativos. Tus partidas y registros se quedan en tu PC.

El diseño está en [plan-simulador-optcg.md](plan-simulador-optcg.md).
