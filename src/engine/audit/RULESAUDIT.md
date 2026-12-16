# Auditoría de reglas — Age of Steam Deluxe (2026-12-13)

## Oráculo (audit/oracle.js)
Partidas IA vs IA en todos los mapas (`N=6 node audit/oracle.js`). Comprueba de forma independiente: conservación de cubos por color, cobro de ingresos, gastos (acciones + locomotora), impago, tabla de reducción de ingresos, límites de locomotora/acciones, puntuación (3×ingreso + vía − 3×acciones). Prueba de mutación: 4 reglas rotas a propósito, las 4 detectadas.

## Fallos reales corregidos
- Rust Belt: Pittsburgh y Wheeling empiezan con 3 mercancías.
- Alemania: coste de casillas con número (cuadro) + suplemento; vía solo parte de una ciudad (primera ficha).
- Orden de construcción: solo la primera ficha debe conectar con ciudad; no se puede terminar con vía desconectada.
- Sur: cubo extra a Atlanta turnos 1–4; reducción de ingresos doble en el turno 4; el algodón de un pueblo urbanizado se conserva.
- Oeste: bono Transcontinental (+4 / +2 y +2 / elección si hay más de dos ferrocarriles).
- Polonia: Producción = cubo de la bolsa a cualquier Pueblo (decisión del jugador/IA).
- Santa Lucía: orden de turno antes de emitir acciones; acción Orden de turno con efecto; Producción no disponible.
- Finlandia: las zonas no sirven de ancla para conectar vía.
- Nueva decisión genérica (popup / IA aprendida) para elecciones de reglas de mapa.

## Segunda tanda (2026-12-14)
- Oeste: ciudades de inicio obligatorias, vía contigua hasta el Transcontinental, elección del ferrocarril que recibe el bono este–oeste (+1 de ingreso; ambigüedad: el reglamento dice «$1 de bonificación»; se aplica como ingreso, igual que un enlace), Kansas City/Portland/San Diego cuentan si se urbanizan.
- Alemania: enlace directo Colonia/Düsseldorf – Essen/Dortmund ($2, 1 ficha, 1 PV, usable para mover mercancías).
- Francia: Urbanización elegible por 2 jugadores en el turno 1 (máx. 2 fichas), Producción ampliada (estándar o anunciar ciudad).
- Hungría: Producción de 4 cubos (2 a Budapest) al final del crecimiento; Nueva Ciudad sustituible (cubos: conservar/devolver uno a uno, columnas del panel devueltas a la bolsa).
- Finlandia: vías públicas (cuestan enlace, sin ingreso), cubos reales en las zonas, 5 cubos de la casilla «4 enlaces» pasan a Suecia cuando el primero llega a locomotora 4, la zona retira un cubo por cada entrega.
- Probado con pruebas unitarias: Transcontinental (1, 2 y 3 ferrocarriles) y bono este–oeste.

## Sin verificar / limitaciones
- Francia: coste marrón/negro ($2/$4) tomado literalmente del reglamento.
- Suiza, Nueva Inglaterra, Pittsburgh: sin imágenes en el mod, no implementados.
- El Transcontinental no llegó a producirse en las partidas IA vs IA (solo en pruebas unitarias).

## Tercera tanda (2026-12-14)
- Fallo real hallazgo del oráculo: Santa Lucía, un cubo en un hex de enlace podía recorrer ese mismo enlace dos veces (doble cobro). Corregido.
- Nuevos chequeos del oráculo: límite de enlaces por locomotora, enlace repetido en un recorrido, origen distinto de destino, contigüidad en el Oeste, fichas por turno.
- IA: ranuras de características del enlace especial separadas de las de presión del rival (colisión corregida); elecciones de reglas con características por tipo; pesos de elecciones entrenados (~900 partidas en total).

## Cuarta tanda (2026-12-14, auditoría frase a frase del reglamento base)
- Fallo real (oráculo de costes): una ficha simple (recta/curva) colocada en un Pueblo solo creaba UNA salida y costaba $2; el reglamento dice $1 por el pueblo + $1 por cada vía que llega (recta con disco = $3) y que el pueblo conecta todas sus vías. Corregido para todos los mapas.
- Nuevos chequeos independientes: costes de colocación/sustitución/terreno (mapas con tarifa estándar), pagos de la puja (primero que se retira 0, últimos dos completos, resto mitad redondeando arriba), crecimiento de mercancías (dados = jugadores, columnas, Nuevas Ciudades), orden Primera construcción / Primer movimiento, límite de fichas con Ingeniero, vía conectada a vía rival, enlace que une un pueblo consigo mismo.
- Mutaciones detectadas: coste base, salidas de pueblo, pago de la puja, crecimiento.
- IA reentrenada con los costes corregidos (Rust Belt: eliminaciones 38% → 30%). Barbados (solitario) usa sus propios pesos.
- Límite conocido: en Barbados la IA sigue perdiendo con frecuencia (mapa solitario muy duro).

## Quinta tanda (2026-12-14, relectura completa del reglamento)
Releídos frase a frase: componentes (136 fichas, 8 discos de pueblo, 8 Nuevas Ciudades, cubos 20/20/20/20/16/14), preparación, emisión de acciones, puja (primero que se retira paga 0; últimos dos pagan completo; resto mitad redondeando arriba; «pasar» una vez), acciones, construcción, sustituciones, costes, movimiento (cada ciudad/pueblo una vez, parar en ciudad del color), ingresos, gastos/insolvencia, reducción, crecimiento, puntuación y desempate (PV, dinero, vía, dado).
- Fallo real: tras una Urbanización, una vía sin terminar cuyos dos extremos llegaban al mismo pueblo quedaba como «enlace completado» consigo mismo (la regla lo prohíbe). Ahora esa cadena cuenta como vía sin terminar (sin PV ni ingreso, y pierde la propiedad si no se extiende).
- Nuevos chequeos del oráculo: sustitución de ficha (no modifica vía ajena, no pierde salidas de pueblo, cambia algo), pérdida de propiedad de vías sin terminar no tocadas en el turno, locomotora (+1 máx. 6, una vez por movimiento), eliminados no cobran. Mutación del chequeo de propiedad: 319 detecciones.
- Interpretación documentada: con 2 jugadores el que pierde la puja paga su puja completa (es a la vez «primero en retirarse» y «uno de los dos últimos»; si pagara 0 se podría subir la puja gratis).

## Sexta tanda (2026-12-14)
- `audit/trans_test.js`: la Transcontinental (1, 2 y 3 ferrocarriles; con 3 elige quien construye) y la bonificación este–oeste (+1 a un ferrocarril elegido por quien mueve) ya se prueban construyendo una vía real con losetas (San Francisco → Salt Lake City → Denver → Des Moines). Resultado: TODO OK.
- Suiza, Nueva Inglaterra y Pittsburgh: el mod no incluye esos mapas ni el reglamento los describe (ni imágenes ni datos de casillas), por lo que no se pueden implementar sin inventar datos.
- Menú principal con carátula (`cover.js`) y estilo acogedor.

## Séptima tanda (2026-12-15): segundo oráculo independiente (`audit/oracle2.js`, `audit/loop_test.js`)
Escrito desde cero, sin reutilizar el análisis de red del motor ni el código del oráculo 1:
- **Grafo propio** (inundación por puntos de unión) comparado con los enlaces completos del motor en cada fase de movimiento: enlaces fantasma o ausentes, cadenas con dos dueños, vías que salen del tablero.
- **Movimientos legales propios** (búsqueda en profundidad: ≤ locomotora, cada ciudad/pueblo una vez, parar al entrar en ciudad del color, ciudades multicolor): el conjunto debe ser IGUAL al que ofrece el motor (ni uno de más ni de menos). Mapas sin hooks especiales.
- **Ingresos del recorrido**: propietarios de cada enlace recorrido calculados por el oráculo, comparados con los del motor.
- **Libro de cuentas sombra** reconstruido solo desde eventos: efectivo, ingreso, acciones (emitir +$5, pagos de puja y de primer jugador, costes de fichas, cobro, gastos, insolvencia, reducción). Comparado tras CADA acción. Mapas con tarifas estándar.
- Secuencia de fases del turno, acciones no repetidas, primera ficha de cada jugador junto a una ciudad, suministro de fichas (136) y Nuevas Ciudades ≤ 8, ficha nunca sobre ciudad, número de turnos por nº de jugadores, PV finales propios (3×ingreso + secciones de vía − 3×acciones) y ganador/desempate.
- `STRESS=1`: arranca con ingresos 12–52, locomotoras 1–6 y $40 para ejercitar toda la tabla de reducción y los límites de locomotora.
- `loop_test.js`: 221 escenarios reales en 4 mapas donde cerrar un grupo de fichas que une un Pueblo consigo mismo debe ser rechazado.
Resultado: 0 violaciones en los 10 mapas (semillas 9100 y 31000, 3–5 partidas por mapa, más modo estrés). Falsos positivos de mi propio oráculo corregidos (ciudades multicolor de Francia, doble cuenta de locomotora, eliminación posterior al cobro, tabla de turnos).
Mutaciones detectadas: reducción de ingresos, ingreso por recorrido, límite de locomotora, no parar en ciudad del color, gastos, longitud de enlace (PV), cierre de bucles de pueblo (loop_test). Ningún fallo real del motor encontrado en esta tanda.

## Octava tanda (2026-12-15): verificación profunda del oráculo 2
Ampliado `audit/oracle2.js` y 3 pruebas de escenario (`loop_test.js`, `finish_test.js`, `bid_test.js`):
- Estado inicial (dinero, acciones, orden, panel lleno, cubos 20/20/20/20/16), secuencia completa de la puja (turno, mínimo, dinero, «pasar» con derecho una vez) con orden y pagos recalculados (0 / mitad redondeando arriba / completo), orden de elegir acciones, de construir (Primera construcción) y de mover (Primer movimiento, dos rondas), una mejora de locomotora por turno.
- Cada ficha: legalidad de la sustitución (conserva vía ajena y salidas de pueblo, solo redirige extremos sin terminar propios o sin dueño, cambia algo), coste, ficha dedicada solo en pueblo, nunca sobre ciudad.
- Fin de construcción: límite de fichas (3/4), propiedad (caduca la vía sin ampliar; un enlace completo no cambia de dueño), toda la vía conectada a una ciudad. Urbanización (en pueblo, letra única, ≤ 8, una por turno). Eliminación (sin vía sin terminar). Conservación de cubos tras cada acción. Crecimiento recalculado (dados, columnas, filas de arriba abajo, Nuevas Ciudades).
- **Fallo real encontrado y corregido (engine2.js, evalPlacement):** una redirección de un tramo sin dueño podía conectarlo directamente a la vía de OTRO jugador (prohibido por el reglamento; además regalaba el enlace a su dueño). Ahora se rechaza.
- Mutaciones detectadas: coste de pueblo, orden de construcción, caducidad de propiedad, la corrección anterior revertida, crecimiento, emisión de acciones, límite de fichas; con `bid_test.js` el pago de puja y con `finish_test.js` la conexión a ciudad. Resultado final: 0 violaciones en los 10 mapas con oráculos 1 y 2.

## Novena pasada (fuzz_legal)
- audit/fuzz_legal.js: legalidad exhaustiva de fichas (celda×ficha×rotación×jugador, 760k combinaciones en rustbelt con estados avanzados) contra reimplementación independiente; acciones ilegales fabricadas (FUZZ_B 1470) rechazadas con estado intacto; pureza de evalPlacement.
- Endurecimiento: evalPlacement ya no falla con ficha/rotación inexistente.
- 19 discrepancias iniciales = falso positivo del oráculo (la regla de redirección se aplica solo a tramos redirigidos, no a toda la cadena); corregido en el oráculo.
- Mutaciones detectadas: salidas de pueblo, suministro, bucle, redirección, sin-cambios. NO detectadas por muestreo: ch.complete, propietario, extremo abierto, conflicto (probablemente guardas redundantes; pendiente). Pendiente: cobertura de código y mutación sistemática.

## Décima pasada (cobertura + mutación sistemática)
- Cobertura V8 (audit/cobertura.js, NODE_V8_COVERAGE sobre oracle2, 10 mapas): engine1 100 %, engine2 y engine3 solo sin cubrir deshacer/snapshot de UI y funciones auxiliares; rules.js solo Transcontinental/bono este-oeste, que cubre trans_test.js.
- Mutación sistemática (audit/mutacion_sistematica.js: ===/!==, <,>, &&,||, ±1, ceil/floor, max/min sobre engine2/engine3/rules; muestra determinista de 44): la batería rápida detectó 18; los 26 supervivientes (hooks de mapas no incluidos y legalidad) fueron detectados al añadir fuzz_legal + oracle2 en los otros 6 mapas (audit/mutacion_revision.js). Resultado: 44/44 detectados con la batería completa; 0 supervivientes sin explicar.
- Fuzz de legalidad: mutaciones complete/propietario/extremo-abierto/conflicto no detectadas en la pasada 9 siguen sin detectarse por muestreo (guardas redundantes); no se han hallado fallos del motor.
- Pendiente: ejemplos resueltos del reglamento (solo puja y Transcontinental/este-oeste implementados), registros de partidas reales (requiere al usuario), mapas Suiza/Nueva Inglaterra/Pittsburgh.

## Undécima pasada (trazabilidad frase a frase, rules.txt líneas 1-1070)
Releído el reglamento completo contra motor y oráculos. Cada bloque → verificación automática (O1=oracle.js, O2=oracle2.js, F=fuzz_legal, S=pruebas de escenario):
- Preparación (14-21, 63-88): cubos 52 en el display, 3 en Pittsburgh/Wheeling, 2 por ciudad, $10 y 2 acciones, discos → O2 SETUP.
- Emitir acciones (130-155): $5 por acción, orden de jugador, máximo de acciones, una por turno en Alemania → O2 LEDGER/PHASE, F (acciones ilegales).
- Orden de jugador y puja (194-237): mínimo $1, pasar solo con Turno, pagos (primero 0, últimos dos completos, resto mitad redondeada arriba) → O2 BID*, S bid_test (ejemplo del reglamento).
- Acciones (263-282; 221-261): Primer movimiento/construcción, Ingeniero 4, Locomotora inmediata, Urbanización, Producción, Turno → O2 ACTSEQ/BUILDLIM/LOCO/URBAN, prodplace.
- Construcción (303-347): 3 fichas, primera junto a ciudad, conexión a ciudad, pueblos, no salirse del mapa, no conectar con vía ajena, no en ciudad, enlace a sí mismo → O2 PLACE/EDGE/CITYHEX/FIRST/CONNECT, F (760k combinaciones), S loop_test/finish_test.
- Propiedad (354-368): pérdida de disco en sección sin ampliar, redirección no es ampliación, enlace completo permanente → O2 LAPSE/OWN.
- Sustituir/cruzar/coexistir/redirigir/entrar en pueblo (392-446) → O2 REPL, F (matching de tramos, redirección) — una falla real hallada y corregida en la octava pasada.
- Nueva Ciudad (443-446) → O2 URBAN.
- Costes (485-509) → O2 COST (mapas de tarifa estándar), mutaciones detectadas.
- Movimiento (516-526): 2 rondas, una mercancía, color, parada en ciudad del color, ciudad/pueblo una vez, límite de enlaces, Locomotora en vez de mover → O2 MOVESEQ/GAINS, enumeración exacta de movimientos.
- Ingresos/gastos/insolvencia/reducción (528-577) → O2 LEDGER/ELIM/REDUCTION (STRESS).
- Crecimiento (580-620) → O2 GROWTH (dados = jugadores, columnas arriba→abajo, Nueva Ciudad en mapa).
- Fin y victoria (136-139, 659-673, 698-699): turnos por jugadores, 3 PV/ingreso, 1/sección, -3/acción, desempate efectivo→vía→dado → O2 final VP/rank; revisado en engine3.js (scores/finish).
- Mapas (612-915): revisados contra rules.js; verificados por O2 con hooks por mapa; Transcontinental y bono este-oeste por S trans_test.
Hallazgos de esta pasada: ninguno nuevo en el motor. Pendiente: Suiza/Nueva Inglaterra/Pittsburgh (sin tablero), registros de partidas reales.

## Duodécima pasada (oráculo 3: invariantes de estado, reproducción, deshacer)
- audit/oracle3.js: tras CADA acción recalcula sobre el estado crudo (sin eventos ni grafos de los otros oráculos): conservación de las 136 fichas y 8 discos de pueblo, geometría (nada sobre ciudades, nada fuera del tablero, bordes sin repetir), vías de distinto dueño nunca se tocan, rangos de jugadores (efectivo, locomotora, acciones, ingreso), cubos solo en nodos válidos; además reproduce cada partida con las mismas acciones (estado final idéntico) y verifica snapState/restoreState + repetir acción (deshacer de la UI).
- FALLO REAL hallado y corregido (Hungría): Budapest estaba mal extraída como casilla de montaña, no como ciudad, de modo que no recibía sus 3 cubos de inicio y la Producción (2 cubos «a Budapest») los enviaba a un nodo inexistente (cubos perdidos). Ahora Budapest es una ciudad gris (sin color: ningún cubo termina ahí, 3 cubos iniciales, destino de la Producción). Verificado con los tres oráculos.
- Nota: la IA usa el generador aleatorio del juego, por lo que reproducir una partida exige aislarlo (hecho en oracle3); no afecta a las reglas.
- Reglamento: la lista de ciudades orientales cita St. Louis, que no existe en el mapa Oeste del mod (no es fallo del motor).

## Decimotercera pasada (oráculo 4: datos de MAPA)
- audit/oracle4.js (estructura, retícula, preparación según el texto de cada mapa) y audit/oracle4_pixels.py (clasifica por píxeles la imagen del tablero en cada casilla y lo compara con el JSON).
- FALLOS REALES (de datos, no de lógica), corregidos:
  1. Alemania: faltaban ~20 casillas con coste en recuadro ($6–$12) y una de montaña; 9 ciudades/terminales de borde (Königsberg, Breslau, Wien, Zürich, Copenhague, Varsovia, Rotterdam, Amberes, París, Lyon) quedaban sin ninguna casilla vecina, es decir, inalcanzables. Casillas restituidas con su coste leído de la imagen.
  2. Francia: París estaba situada una casilla más allá de su lugar real (la hexagonal de la imagen está en (9,18)); además una casilla de leyenda se había colado como casilla de tablero. Corregido.
  3. Francia: las claves de cubos iniciales usaban «Paris» y «Nice» en vez de «París» y «Niza»: París empezaba con 2 cubos (reglamento: 8) y Niza con 2 (reglamento: 1). Corregido.
  4. Hungría: Budapest no existía como ciudad (pasada 12).
  5. Oeste: una casilla de leyenda (río $4) colada en el tablero; Sur: una casilla de mar (7,1) clasificada como llanura.
- Todos los oráculos (1, 2, 3, 4), pruebas de escenario y fuzz siguen en 0 violaciones tras la corrección. La IA no se ha reentrenado con la geometría corregida de Alemania/Francia (juega legalmente, pero podría mejorar).

## Decimocuarta pasada (conductor aleatorio extremo + colores por píxeles)
- Los oráculos 1, 2 y 3 aceptan ahora TEMP=<n> (temperatura de la IA): TEMP=30/60 convierte la IA en un jugador casi aleatorio que alcanza estados que la IA entrenada nunca visita. Campañas: oracle2 en los 10 mapas (TEMP 8, 30, 60), oracle3 y oracle1: 0 violaciones del motor.
- Dos falsos positivos del oráculo 2 hallados y corregidos: (1) Finlandia emite un evento «zone» entre la acción Locomotora y su mejora, lo que se contaba como un movimiento extra; (2) en Francia la Urbanización coloca la primera ficha junto a la Nueva Ciudad, y la siguiente se consideraba «primera ficha» sin ciudad adyacente.
- Colores de ciudades por píxeles (ad hoc, sin guardar): los 10 mapas coinciden con la imagen (solo Niza, morada, se clasifica azul-violeta por el umbral). Columnas de crecimiento 1-6 claras/oscuras: completas en todos los mapas salvo las propias de cada leaflet.
- Sin fallos nuevos del motor en esta pasada.

## Decimoquinta pasada (IA con la geometría corregida)
- Reentrenado en Alemania, Francia y Hungría (140 partidas, LR 0.01) y comparado con los pesos actuales en 24 partidas por mapa: sin diferencia apreciable (VP 35.4 vs 34.1, 17.8 vs 19.8, 48.6 vs 45.7; eliminaciones 5 %/0 %/0 %). Se mantienen los pesos actuales: ya juegan bien con los mapas corregidos.

## Decimosexta pasada — «nada de interpretaciones»
- **Puja con 2 jugadores**: el texto dice que el primero en retirarse «paga nada, aunque hubiera pujado» (y la FAQ de Bohrer: «el primero en caer paga 0; 1.º y 2.º pagan completo»). Se aplica literal en todos los casos: el 1.º en caer paga $0 también con 2 jugadores (antes pagaba su puja). Motor (engine3.js finishBidding), oracle.js, oracle2.js y oracle5.js alineados.
- **Oeste, bono $1 este↔oeste**: texto del reglamento «bonus of $1 for one of the railroads traversed; decide el jugador que mueve». La hoja de mapa del diseñador (ageofsteammaps.com) lo describe como «bonus +1 income»; se mantiene +1 de ingreso para un ferrocarril elegido por quien mueve. Cubierto por trans_test.js.
- oracle5.js (NUEVO): pujas 3/4/2 jugadores, tabla de reducción de ingresos 0–70, fórmula de PV, gastos e insolvencia.
- fuzz_legal.js: falsos positivos corregidos (Finlandia: «no se puede construir desde una zona»; Francia: actionCap permite 2 URBANIZATION en el turno 1).
- Sigue sin poder verificarse: Suiza/Nueva Inglaterra/Pittsburgh (sin tablero), partidas reales registradas, St. Louis no existe en el mapa Oeste del mod.

## Decimoséptima pasada — oráculo 6 (método distinto)
- oracle6.js: (1) geometría de las 15 fichas clasificada desde su definición (curvatura cerrada/suave/recta, coexistentes sin cruce ni arista común, cruces que sí cruzan); (2) inventario = 136 fichas (11 de pueblo); rotaciones únicas = periodo geométrico; (3) constantes de partida en los 10 mapas (2 acciones, ingreso 0, locomotora inicial, turnos, cubos totales 96 / 110 con blancos del Sur / Alemania cuenta 6 cubos como color de terminal); (4) simetría: rotaciones equivalentes de una ficha dan el mismo resultado y coste en ~45 000 colocaciones de estados reales de partidas IA.
- Hallazgo: ninguna violación real. Falso positivo inicial: Alemania parecía perder 6 cubos; son los marcadores de color de los 6 terminales extranjeros (texto: «Foreign Terminals… color de Good que aceptan»).
- Mutación: CSA con arista compartida → detectado; XSS deformada → partida bloqueada (detectado por cuelgue, no por mensaje).
- Texto Oeste confirmado: desempate «más dinero, más vía, dado»; bono Transcontinental $4 (1 ferrocarril) o $2+$2.

## Decimoctava pasada — oráculo 7 (Urbanización exhaustiva)
- oracle7.js: en estados reales de partidas IA (10 mapas) fuerza la fase de Urbanización y compara pueblos/letras ofrecidos con el texto («solo en un hex con Town», «no sobre otra New City», letras usadas o retiradas no disponibles), rechazos (casillas no-pueblo, New City sobre New City, letra usada: estado intacto) y 593+ urbanizaciones reales: ficha previa retirada y devuelta a reserva, disco de pueblo devuelto, gratis, cubos del pueblo retirados, vías vecinas intactas, el jugador sigue construyendo sus fichas.
- Resultado: 0 violaciones. Mutación (aceptar pueblos con New City) → detectada (26 avisos).

## Decimonovena pasada — oráculo 8 (emitir, pujar, elegir acción)
- oracle8.js: sondeo exhaustivo (snapshot/restore) en estados reales de 10 mapas: emisión de acciones (máx. 15 − emitidas, +$5 y +1 acción por unidad, acotado), puja (mínimo = mayor puja + 1 y ≥ 1; $0, igual, NaN, negativa y por encima del efectivo rechazadas sin cambiar el estado; «pasar» solo con Orden de turno y una vez; retirarse siempre; habla el siguiente jugador activo) y elección de acción (disponibles = 7 − tomadas; la Locomotora sube 1 enlace de inmediato con tope 6; las no disponibles se rechazan sin cambios). ~4 700 comprobaciones.
- Resultado: 0 violaciones. Mutación (puja mínima −1) → 307 avisos. Nota: el reglamento no limita la puja al efectivo; el motor la limita a lo que se puede pagar.

## Vigésima pasada — auditoría frase a frase del reglamento base
- SENTENCIAS.md: las 252 frases del reglamento base asignadas a su verificador. oracle9.js (nuevo): sondeos de las frases 86 (primera ficha), 169–170 (límite de enlaces, cubo a la bolsa) y 187 (locomotora una vez por turno).
- Fallo real corregido (frase 86): primera ficha de cada jugador = simple, junto a ciudad (o New City) con un extremo conectado; antes se admitían complejas o desconectadas dentro del turno. Falsos positivos del oráculo: reclamar vía sin dueño (frase 107), New City como ciudad vecina, nuevas mercancías tras el último movimiento.

## Vigésima primera pasada — reglas específicas de cada mapa (oracle10.js + SENTENCIAS_MAPAS.md)
Fallos reales corregidos: (1) Francia: París no recibía cubos del lado oscuro columnas 1–6 (engine1 descartaba multiSide/multiNums); (2) Polonia: +$1 por primer tramo a pueblo vacío solo con fichas de 1 trazado (ahora cualquier ficha, `nNew`). Falsos positivos del oráculo: SUR6 (ingreso medido tras reducción), SUR5b (muestra pequeña). Sin verificar: Suiza/N. Inglaterra/Pittsburgh.
Oeste (oracle11.js): ciudad inicial obligatoria (SLC/Denver rechazadas), contigüidad hasta el Transcontinental (rechazo y levantamiento), Transcontinental 1/2/3 ferrocarriles y bono este–oeste (trans_test), desempate PV→efectivo→vía→dado verificado por lectura de engine3 (línea 531). 0 violaciones.
