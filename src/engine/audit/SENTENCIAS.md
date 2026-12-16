# Matriz frase a frase — reglamento base (252 frases) → verificador
Numeración = orden del texto de rules.txt (frases 0–251). Verificadores: o1…o9 = oracle*.js; F = fuzz_legal; T = bid/finish/trans/loop_test; D = oracle4 (datos de mapa).

| Frases | Contenido | Verificador |
|---|---|---|
| 0–8 | Preparación, bolsa, panel de mercancías 52 cubos | o6 (cubos 96/110), o2 SETUP |
| 9–10, 20–22 | 25 discos, 20 de propiedad | F/o3 (máx. 20 secciones) |
| 11–12 | Preparación según mapa | D (oracle4), o6 START |
| 13–14, 19, 33 | Locomotora 1, ingreso 0, 2 acciones y $10 | o6 START |
| 15 | Orden inicial por dados | o2 SETUP (permutación válida) |
| 16–18 | Pittsburgh/Wheeling 3 cubos, resto 2 | D (oracle4 tabla de preparación) |
| 23–37 | Emitir acciones ($5, máx. de la pista, orden de jugadores, no obligatorio) | o8 ISSUE, o2 PHASE |
| 26–28, 221–223 | Fin de partida/turnos por nº de jugadores | o6 START, T finish |
| 38–58 | Puja: mínimo, pasar, retirada, pagos 0/mitad/completo, ejemplo | o8 BID, o5, o2 BIDPAY, T bid_test |
| 49–50, 166 | Primer movimiento: ambas rondas | o2 SEQ, o9 (S166 vía SEQ) |
| 59–60, 84 | Primera construcción | o2 BUILDSEQ |
| 61–62, 82–83 | Ingeniero 4 fichas / máx. 3 | o2 ENDBUILD, F |
| 63–65 | Locomotora inmediata, tope 6 | o8 ACT |
| 66–67, 103–104, 136–139 | Urbanización | o7 |
| 68–73 | Producción | o2 GROWTH |
| 74–75 | Orden de turno (pasar una vez) | o8 BID |
| 76–81 | Tablero, fichas, lagos | F, D |
| 85–89 | **Primera ficha simple, junto a ciudad, extremo conectado (NUEVO)**; ciudades conectan todos los lados; toda la vía debe conectar a ciudad | o9 S86, F, o2 FIRST |
| 90–93, 96–97 | Pueblos: ficha dedicada o disco | F, o3 I1b |
| 94 | Enlaces desconectados posibles | o2 GRAPH |
| 95, 98–99 | No salir del mapa, no tocar vía ajena, no sobre ciudad | F, o3 I2/I3 |
| 100–102 | Enlace completado / sección sin terminar | o2 GRAPH, o3 |
| 105–111 | Propiedad de la vía, caducidad, reclamar, redirección no extiende | o2 OWN, F, T finish |
| 112–118 | Ejemplo de costes y propiedad | o2 COST |
| 119–135 | Reemplazo, cruce, coexistencia, redirección, pueblo | F (760k combinaciones), o2 PLACE |
| 140–147 | Ejemplo de urbanización | o7 |
| 148–164 | Costes (simple, coexistente, cruce, terreno solo la 1.ª vez, pueblo, reemplazos, redirección) | o2 COST, F |
| 165–170 | Mover mercancías: rondas, enlaces ≤ locomotora, parar en ciudad del color, un paso por ciudad, cubo a la bolsa | o2 MOVES, o9 S169/S170 |
| 171 | Cobrar ingresos | o2 LEDGER |
| 172–180 | Gastos, insolvencia, eliminación | o5, o2 ELIM |
| 181–185 | +1 por enlace distinto al dueño | o2 GAINS |
| 186–196 | Reducción de ingresos | o5 (0–70) |
| 187–188, 191–194, 202–204 | Locomotora en vez de mover: solo una vez, tope 6 | o9 S187 |
| 197–213 | Crecimiento de mercancías, dados, columnas, New City | o2 GROWTH |
| 214–230 | Mapa Oeste (preparación, bono este-oeste, ciudades) | T trans_test, D |
| 231–235, 239 | Puntos: 3/$ ingreso, 1 por sección, −3 por acción | o3 F, o5 |
| 236–244 | Oeste: contigüidad, Transcontinental $4/$2 | T trans_test |
| 250–251 | Desempate dinero → vía → dado | o2 RANK |

## Hallazgo de esta pasada
- Frase 86: «la primera ficha debe ser simple, junto a una ciudad y con un extremo conectado a ella». El motor aceptaba una ficha compleja (p. ej. coexistente entre dos ciudades de Alemania) o una simple no conectada y solo fallaba al terminar el turno. Corregido en engine2.js (evalPlacement) y alineados fuzz_legal y oracle9.
- La IA ya no propone esas colocaciones.
