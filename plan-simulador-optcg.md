# Plan técnico: simulador privado de One Piece TCG

Fecha: 29/12/2026. Estado: fases 0, 1, 2 y 3 terminadas.

## 1. Objetivo

- Uso privado: tú y tus amigos.
- Modos: contra uno mismo, online con salas privadas y contra la IA.
- Dos bots: **Sencillo** (normal-fácil) y **Adaptativo** (aprende de ti, con límites).
- Los 38 precons y un editor con importación de mazos.
- Cartas en inglés. Primero PC, después móvil.
- Animaciones, sonidos y frases.

## 2. Resultado de la fase 0 (29/12/2026)

| Tema | Resultado |
|---|---|
| Cartas en `data/cards.json` | 3.098, casi todas con imagen en tu copia de OPTCGSim (faltan algunas de EB06, p. ej. EB06-012; ninguna está en los precons) |
| Efectos leídos de OPTCGSim | 2.789 cartas. Lectura sin errores, comprobada byte a byte |
| Sin efecto | 299 cartas |
| Sin efecto definido y sin texto oficial | 10 cartas: EB06-005 y 9 promos |
| Texto oficial en inglés | 3.004 cartas. Faltan EB06 y varias promos |
| Precons | 38 de 38, con sus copias exactas |
| Registros | 14 partidas útiles, sin nombres y sin la mano del rival |

**Qué se ha contrastado con el texto oficial:** tipo, coste, vida, poder, counter, color, momento de activación, palabras clave y presencia de trigger. Salieron 8 diferencias (`data/revisar.tsv`). Siete parecen solo otra forma de representar lo mismo; **OP11-020 es un error real**: el simulador tiene un efecto distinto al oficial.

**Qué no se ha contrastado:** cantidades, objetivos y condiciones de cada efecto. Por eso las cartas figuran como `auto_sin_verificar` hasta que tengan su prueba en el motor.

**Tamaño del motor:** los efectos usan unos 805 campos distintos en total. Los 38 precons y tu mazo necesitan 346; ST01 y ST02, unos 66.

**ST10 y ST13** traen tres líderes: 50 cartas más un líder a elegir.

### Fuentes

- Efectos e imágenes: tu copia local de OPTCGSim 1.46b.
- Texto oficial: `buhbbl/punk-records` (recopila la web oficial).
- Precons: thetruechase.com (ST01-ST36) y tcgspikes.com (ST37-ST38). Limitless coincide en 14 listas y OPTCGSim en las 7 que trae.

### Herramientas

- `tools/UnityReader.cs`: lee las cartas del simulador.
- `tools/CardBuilder.cs`: une, contrasta y valida.
- `tools/LogImporter.cs`: importa los registros.
- `tools/Get-PreconLists.ps1`: descarga las listas.
## 2b. Resultado de la fase 1 (29/12/2026)

- Motor en `engine/engine.ts`, con ST01 y ST02 completos.
- 38 pruebas: reglas básicas y cada carta con efecto de los dos mazos.
- 2.000 partidas al azar terminadas sin errores ni estados corruptos.
- Pantalla para jugar contra uno mismo, con Deshacer y mano oculta. Tablero hecho con React; PixiJS se valorará en la fase de animaciones.
- Una carta con mecánicas que el motor no conoce se rechaza al cargar el mazo.

Comandos: `npm run dev` (jugar), `npm test` (pruebas), `npm run simulate -- 500` (partidas al azar).

Simplificación: al enderezar o girar DON!! con "hasta X" se aplica siempre el máximo.

## 2c. Resultado de la fase 3: los 38 precons (29/12/2026)

- Los 38 precons y "Patitos low cost" se pueden jugar: 602 cartas distintas. ST10 y ST13 aparecen una vez por líder.
- Cada carta se ha comparado con su texto oficial de forma automática (números, objetivos, condiciones y palabras clave). Las diferencias que quedan son otra forma de decir lo mismo.
- Correcciones propias en `engine/cards.ts`: cartas en el formato antiguo de OPTCGSim y cartas cuyo efecto no coincidía con el texto oficial.
- 87 pruebas: reglas y mecánicas. **No hay una prueba por carta**; las demás se cubren con la comparación y las partidas al azar.
- Partidas al azar entre todos los mazos, sin errores.

Comandos nuevos: `node tools/crosscheck.ts` (comparar con el texto oficial), `node tools/coverage.ts 400` (efectos que no se ejecutan), `node tools/inventory.ts` (cartas no admitidas).

Interpretaciones sin fallo oficial localizado:

1. "Arriba o al fondo en cualquier orden": las cartas se pueden repartir entre los dos sitios.
2. "Si solo tienes personajes de tipo X": hace falta tener al menos uno.

## 2d. Resultado de la fase 2: editor de mazos (29/12/2026)

- Busca entre las 3.098 cartas y todas se pueden jugar. Dos aclaraciones (30/12/2026):
  - EB06-005 es Portgas.D.Ace, revelada el 30/12/2026; OPTCGSim traía un Morgans provisional. Datos y texto de oplaytcg.com. Sin imagen todavía.
  - P-998 ("Zoro Don") es una carta de broma sin texto. Roba 1; el resto de su efecto en OPTCGSim no consta en ninguna fuente y **no se aplica**.
- Importa listas pegadas (OPTCGSim y webs) y los mazos de tu carpeta de OPTCGSim. Copia la lista en el formato de OPTCGSim.
- Tus mazos son archivos `.deck` en `data/mazos`. Los borrados van a `data/mazos/papelera`.
- Reglas comprobadas: 50 cartas, 4 copias (o las que permita la carta), colores y restricciones del líder. **No se comprueba la lista oficial de prohibidas.**
- `data/revisadas.json`: 3.097 de las 3.098 (todas menos P-998) están revisadas contra su texto o su imagen. Dos comparadores automáticos (`node tools/crosscheck.ts todas` y `node tools/checkrules.ts`) comparan texto y efecto; las diferencias se leyeron una a una. Un fallo que ninguno de los dos detecte puede seguir ahí.
- Las 24 de EB06 revisadas el 30/12/2026 se compararon con listas de cartas reveladas (oplaytcg.com y cardkaizoku.com), no con la lista oficial, que aún no existe. EB06 sale el 29/01/2027: volver a mirarlas entonces, y añadir las que falten por revelar.
- Las correcciones están en `engine/cards.ts` (`FULL`, `PATCH` y `TARGET`). `engine/text.ts` traduce a pasos el texto oficial de las cartas en formato antiguo; si no entiende una palabra, la carta se escribe a mano. Si el texto oficial y OPTCGSim no coinciden, manda el texto.
- Las mecánicas que no salen en los precons se prueban en `engine/cards.test.ts`, una situación por mecánica, no por carta.
- `npm run simulate -- 500 1 todas` juega mazos al azar con cualquier carta.

## 3. Arquitectura

Todo en TypeScript, en un solo repositorio:

- **Motor:** reglas puras, sin pantalla ni red. La misma semilla y las mismas jugadas dan siempre la misma partida.
- **Cartas:** datos, efectos y mazos en archivos JSON.
- **Cliente web:** React para menús y editor; PixiJS para el tablero y las animaciones.
- **Servidor:** Node con WebSocket. Ejecuta el motor y valida cada jugada.
- **Bots:** usan el motor y ven solo lo que vería un jugador.

El servidor nunca envía al cliente la mano, las vidas ni el mazo ocultos del rival.

## 4. Datos y efectos

1. Leer las definiciones de tu copia local de OPTCGSim, usando los JSON de EB06 como guía de la estructura.
2. Convertirlas a nuestro formato: *activación → condición → coste → objetivos → efecto*.
3. Añadir el texto oficial en inglés desde la web.
4. Comparar ambos. Si no coinciden, manda el texto oficial y se revisa la carta.
5. Marcar cada carta como **verificada**, **automática sin verificar** o **manual**.

Se leen datos, no se copia el código del programa. Los datos y las imágenes se quedan en vuestro grupo y fuera de cualquier repositorio público.

## 5. Bots

### Sencillo

Hecho el 30/12/2026 en `engine/bot.ts`. Prueba cada jugada en una copia de la partida, valora cómo queda la mesa y elige la mejor. No aprende.

- **Errores a propósito:** suma algo de azar a cada valoración (`noise = 2`). Así gana el 32 % de las partidas contra su versión sin errores (19 de 60).
- **Sin trampas:** antes de pensar tapa la mano, las vidas y el mazo del rival, y baraja su propio mazo y sus vidas. Una prueba comprueba que decide lo mismo si se cambian esas cartas.
- **Límites:** solo mira su jugada, no planea el turno entero ni la respuesta del rival. No reordena las cartas que mira del mazo.
- **Pesos puestos a mano:** no usa todavía tus registros; se reservan para el adaptativo.
- Medir su nivel: `node tools/botmatch.ts 25 1 azar` (contra jugadas al azar) o `espejo` (contra sí mismo sin errores).

### Adaptativo

Hecho el 30/12/2026 en `engine/adaptive.ts`. Es el sencillo con dos añadidos:

1. **Mira cómo atacas:** cuanto más vas a por su líder, más protege sus vidas.
2. **Nivel:** falla menos cuanto más te ve atacar (error de 1,7 al empezar, mínimo 0,5; el sencillo usa 2). Si va ganando de largo, afloja. Entre partidas sube si pierde y baja si gana.

Mediciones entre bots, no contra personas:

| Prueba | Gana |
|---|---|
| Contra el sencillo, sin perfil previo | 38 de 70 |
| Con el nivel de partida al máximo, contra el sencillo sin errores | 13 de 35 |
| Contra quien va siempre a por el líder, sin mirar cómo ataca | 10 de 31 |
| Lo mismo, mirando cómo ataca | 17 de 34 |

- **Probado y descartado:** predecir tus counters y bloqueos, y darse más o menos prisa en quitarte vidas. En las pruebas no mejoraban o jugaba peor.
- **Sin trampas:** aprende solo del registro público. No ve tu mano, tus vidas ni el orden de los mazos.
- **Perfil:** se guarda en el navegador al acabar la partida, con un tope por partida. Se puede ver, congelar o borrar en el menú. Una partida abandonada no cuenta.
- **Límites:** no planea el turno entero ni la respuesta del rival.
- Medir: `node tools/botmatch.ts 30 1 adaptativo` (también `serie` y `techo`).

### Uso de tus registros

Decisiones tuyas disponibles hoy:

| Decisión | Registros |
|---|---|
| Ataques | 119 |
| Cartas jugadas | 102 |
| Asignaciones de DON!! | 60 |
| Counters | 34 |
| Bloqueos | 19 |
| Mulligans | 8 |

- **Crean el perfil inicial** (`node tools/profile.ts` → `data/perfil-inicial.json`): qué parte de tus ataques va al líder (97 de 124). El resto de decisiones no se usa.
- **No bastan para** enseñar a jugar desde cero. Esa base la darán la búsqueda y miles de partidas del bot contra sí mismo.
- **Sesgo:** casi todas son con Karoo (OP18-001). El perfil separará los hábitos generales de los propios de ese mazo.
- **Manos del rival:** los registros las muestran. Se excluirán de lo que "sabía" cada jugador, para no enseñar al bot a contar con información oculta.
- **Privacidad:** los nombres de los rivales se eliminan al importar.
- Los registros futuros se podrán importar igual.

## 6. Online

- Sala privada con código, sin cuentas al principio.
- Reconexión si a alguien se le cae la partida.
- Alojamiento: tu PC mientras jugáis, o un servidor pequeño siempre encendido.

## 7. Animaciones y sonido

- Efectos comunes por color y acción: jugar, atacar, bloquear, counter, K.O. y trigger.
- Cinemáticas propias para líderes y cartas destacadas, por tandas.
- Frases en texto y sonidos libres; carpeta local para los audios que añadáis.
- Opciones: completas, rápidas o desactivadas.

## 8. Fases

| Fase | Contenido | Terminada cuando |
|---|---|---|
| 0. Datos | Lectura de efectos, textos y 38 listas | Sabemos cuántas cartas se convierten y cada precon suma 51 |
| 1. Motor | Reglas, contra uno mismo, ST01 y ST02 | Se completa una partida sin intervención manual |
| 2. Editor | Todas las cartas, búsqueda, importar y exportar | "Patitos low cost" se importa y es válido |
| 3. Precons | Los 38 y tu mazo automatizados | Todas las cartas contrastadas y cada mecánica con prueba |
| 4. Online | Salas y reconexión | Dos PC en redes distintas acaban una partida |
| 5. Bot sencillo | Juega los 38 precons | 1.000 partidas sin bloqueos ni jugadas ilegales |
| 6. Presentación | Animaciones, sonidos y frases | Se pueden acelerar y desactivar |
| 7. Bot adaptativo | Registros, perfil y ajuste | Supera al sencillo y respeta los límites |
| 8. Móvil | Pantalla táctil adaptada | Partida completa desde el móvil |

El resto de cartas se verifica por sets a partir de la fase 3.

## 9. Riesgos

| Riesgo | Respuesta |
|---|---|
| Errores en los efectos de OPTCGSim | Manda el texto oficial; cada carta necesita su prueba |
| Efectos mal convertidos | Contraste con el texto oficial y pruebas por carta |
| Pocas partidas para el perfil | Cambios graduales y más peso a la búsqueda |
| Sets nuevos | Mismo proceso de importación, con revisión |
| Derechos de Bandai, Shueisha y Toei | Uso privado, sin publicar ni monetizar |

## 10. Decisiones pendientes

1. Alojamiento del online: tu PC o un servidor. No bloquea hasta la fase 4.
2. Mazos de tus amigos, para darles prioridad en la fase 3.
