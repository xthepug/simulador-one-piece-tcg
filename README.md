# Simulador privado de One Piece TCG

Proyecto personal, sin relación con Bandai. Las imágenes y los textos de las cartas son de sus dueños: no lo hagas público.

## Ponerlo en marcha

1. Instala Node.js 24 o posterior y ejecuta `npm install`.
2. Crea `local.config.json` con la carpeta de tu copia de OPTCGSim, de donde salen las imágenes normales de las cartas:

   ```json
   { "optcgsim": "C:\\ruta\\a\\OPTCGSim_Data\\StreamingAssets" }
   ```

3. `npm run dev` abre el juego en este PC. `npm run online` lo abre también a otros PC de tu red.

## Comprobar

- `npm run check`: tipos.
- `npm test`: pruebas.

## Carpetas

- `engine/`: reglas, bots, estadísticas y sugerencias.
- `web/`: pantallas.
- `server/`: salas online, mazos, partidas e imágenes.
- `tools/`: importación de cartas y registros.
- `data/`: cartas, mazos y artes alternativos. Tus partidas y registros se quedan en tu PC.

El diseño está en [plan-simulador-optcg.md](plan-simulador-optcg.md).
