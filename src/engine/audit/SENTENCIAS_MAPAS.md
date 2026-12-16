# Matriz frase a frase: reglas específicas de mapa → verificador (oracle10.js)
Sur: SUR1 algodón blanco en pueblos · SUR2 ciudades (Atlanta 4, puertos 3, otras 1) · SUR3 solo puertos aceptan algodón · SUR4 reducción doble turno 4 · SUR5 Atlanta +1 cubo turnos 1–4 · SUR6 +1 ingreso al entregar algodón · SUR7 algodón retirado.
Alemania: ALE1–2 terminales verdes con color · ALE3 solo aceptan su color, sin cubos · ALE4–5 sin paso por terminal · ALE6 2 cubos por ciudad (Königsberg 3, Wien 4) · ALE7 Berlín +1 · ALE8–9 Ingeniero medio coste redondeado · ALE10 enlace $2 Köln/Düsseldorf–Essen/Dortmund = 1 vía, 1 colocación.
Barbados: BAR1–12 (cubos morados y Nuevas Ciudades E–H fuera, panel A–D y 1–6, 1 cubo/ciudad amarilla, 1 acción de acciones/turno, sin pujas, acciones limitadas, 2 dados, 10 turnos, recompra $5, puntuación = efectivo).
Santa Lucía: LUC1–7 (8 turnos, 1 cubo/hex llano o río, pago $5 alternando, sin Producción, sin crecimiento).
Polonia: POL1 +$1 al primer tramo (cualquier ficha) a pueblo vacío — **bug real corregido** (solo contaba fichas de 1 trazado) · POL3 3 cubos Varsovia/Breslavia/Gdansk · POL4–5 cubo negro a Varsovia antes de los dados · costes montaña 6 / pantano 4.
Hungría: HUN1 loco inicial 2 · HUN2 un turno menos · HUN3 Budapest 3, resto 2 · HUN5 coste 3 en todo hex · HUN7 entrega con ≥1 enlace ajeno (3170 comprobaciones) · HUN8–9 Producción 4/elige 2 tras crecimiento.
Francia: FRA1 setup · FRA2–4 Urbanización doble solo turno 1, límite 2 vías · FRA5–6 París 4 colores y columnas 1–6 lado oscuro — **bug real corregido** (multiSide/multiNums se perdían al cargar el mapa; París no recibía cubos) · FRA7 sin bancarrota · FRA8 difíciles solo con Ingeniero · FRA9–10 marrón $2 / negro $4.
Finlandia: FIN1–4 setup · FIN5 tramos públicos · FIN6–8 Suecia se abre con 4 enlaces · FIN9 zonas solo con cubos · FIN10 se retira un cubo de zona.
Oeste: OES1–5 (2 acciones, $20, 2 cubos/ciudad, 1/pueblo, costes 4/5 +1/+2, bono este-oeste +1).
Rust Belt: RUS1–2 Pittsburgh/Wheeling 3, resto 2.
Oeste: contigüidad y ciudad inicial en oracle11.js; Transcontinental en trans_test.js. Sin verificar: Suiza, Nueva Inglaterra, Pittsburgh (sin tablero ni datos en los PDFs; no se inventan).
