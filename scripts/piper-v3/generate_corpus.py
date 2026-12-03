#!/usr/bin/env python3
"""
Generates scripts/piper-v3/nhiko_v3_corpus.csv: a balanced, 100% colloquial Castilian Spanish
("tú") real-estate conversational corpus (~900 unique phrases) targeting the exact prosodic
gaps identified in nhiko_dataset.tar.gz v2:
  - Short warm reactions & openers (<= 6 words)
  - Paired interrogative contours (¿...?) including short follow-ups & comma-lead questions
  - Spoken Spanish prices, surfaces, mortgage math, and apócope ("un mil", "veintiún mil")
  - Multi-clause comma advisory comments
  - Expressive exclamations (¡...!)
"""

from __future__ import annotations

import csv
import re
from pathlib import Path
from typing import List, Tuple

OUT_PATH = Path(__file__).resolve().parent / "nhiko_v3_corpus.csv"


def build_corpus() -> List[Tuple[str, str]]:
    items: List[Tuple[str, str]] = []
    seen: set[str] = set()

    def add(category: str, text: str) -> None:
        cleaned = re.sub(r"\s+", " ", text.strip())
        if not cleaned or re.search(r"\d", cleaned):
            raise ValueError(f"Invalid or digit-containing phrase: {cleaned!r}")
        if "?" in cleaned and "¿" not in cleaned:
            raise ValueError(f"Missing opening '¿' in phrase: {cleaned!r}")
        if "!" in cleaned and "¡" not in cleaned:
            raise ValueError(f"Missing opening '¡' in phrase: {cleaned!r}")
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            items.append((category, cleaned))

    # ------------------------------------------------------------------
    # 1. SHORT REACTIONS & WARM OPENERS (<= 6 words, colloquial "tú")
    # ------------------------------------------------------------------
    short_base = [
        "Vale, descartamos esas dos.",
        "Claro, entramos en Basurto.",
        "Perfecto, busco otras zonas ahora.",
        "Oído, subimos a tres habitaciones.",
        "Hecho, aplico ese filtro ahora.",
        "Vamos a ver esta promoción.",
        "Anotado, máximo cuatrocientos mil euros.",
        "Vale, dejamos fuera esa zona.",
        "Genial, abro Idealista ahora mismo.",
        "Entendido, priorizamos garaje y terraza.",
        "Muy bien, probamos por Ametzola.",
        "Listo, guardo ese piso favorito.",
        "De acuerdo, bajamos el presupuesto.",
        "Perfecto, miramos obra nueva céntrica.",
        "Vale, volvemos a los resultados.",
        "Claro, echo un vistazo rápido.",
        "Sin problema, ampliamos la búsqueda.",
        "Oído cocina, filtramos dos baños.",
        "Entendido, solo viviendas con ascensor.",
        "Fenomenal, reviso las fotos ahora.",
        "Estupendo, comparamos estas dos opciones.",
        "Buena idea, abramos ese enlace.",
        "Vale, descarto Bolueta por ahora.",
        "Claro, miramos pisos más luminosos.",
        "Hecho, quito los bajos interiores.",
        "Perfecto, te enseño esta ficha.",
        "Vamos allá, busco en Abando.",
        "De acuerdo, priorizamos orientación sur.",
        "Anotado, necesitas trastero también.",
        "Muy bien, entramos en Fotocasa.",
        "Vale, seguimos bajando la página.",
        "Claro, te calculo la hipoteca.",
        "Listo, cambio a segunda mano.",
        "Entendido, prefieres barrios más tranquilos.",
        "Perfecto, abro esa promotora ahora.",
        "Vale, guardo esta como referencia.",
        "Genial, reviso los planos disponibles.",
        "De acuerdo, subimos un poco.",
        "Hecho, miramos cerca del metro.",
        "Claro, vamos a comparar precios.",
        "Oído, descartamos plantas bajas.",
        "Muy bien, paso a Indautxu.",
        "Vale, reviso las calidades primero.",
        "Perfecto, te leo los detalles.",
        "Listo, probamos en otro portal.",
        "Entendido, buscas algo para entrar.",
        "Claro, dejamos el centro aparte.",
        "Anotado, tres dormitorios como mínimo.",
        "Vale, echamos un ojo aquí.",
        "Estupendo, ya tengo tus requisitos.",
        "De acuerdo, miramos en Deusto.",
        "Perfecto, filtro por obra nueva.",
        "Claro, miro las entregas próximas.",
        "Vale, paramos aquí un segundo.",
        "Oído, te busco algo parecido.",
        "Listo, ya está todo guardado.",
        "Genial, miramos las zonas comunes.",
        "Entendido, sin reformas ni obras.",
        "Perfecto, paso a la siguiente.",
        "Claro, comprobamos los gastos extra.",
    ]
    for s in short_base:
        add("short_reaction", s)

    short_zones = [
        "Basurto", "Ametzola", "Abando", "Indautxu", "Deusto", "Santutxu",
        "Miribilla", "Bolueta", "Zorrotzaurre", "Barakaldo", "Getxo", "Portugalete",
        "Leioa", "Chamberí", "Retiro", "Salamanca", "Arganzuela", "Tetuán",
        "Gràcia", "Eixample", "Poblenou", "Ruzafa", "Campanar", "Triana",
        "Nervión", "Teatinos", "Gros", "Amara", "Antiguo", "Salburua",
    ]
    short_templates = [
        "Vale, miro ahora en {z}.",
        "Claro, entramos en {z}.",
        "Perfecto, probamos por {z}.",
        "Hecho, buscamos cerca de {z}.",
    ]
    for idx, z in enumerate(short_zones):
        add("short_reaction", short_templates[idx % len(short_templates)].format(z=z))
        add("short_reaction", short_templates[(idx + 1) % len(short_templates)].format(z=z))

    short_actions = [
        ("Idealista", "Vale, abro Idealista ahora."),
        ("Fotocasa", "Claro, miramos en Fotocasa."),
        ("Pisos punto com", "Perfecto, entramos en Pisos."),
        ("Neinor Joms", "Hecho, reviso Neinor Joms."),
        ("Aedas Joms", "Vale, echamos un ojo a Aedas."),
        ("Vía Célere", "Claro, abrimos Vía Célere."),
        ("Metrovacesa", "Perfecto, miro Metrovacesa ahora."),
        ("Habitat", "Listo, entramos en Habitat."),
        ("Quorum", "Vale, abro la web de Quorum."),
        ("Culmia", "Claro, echamos un ojo a Culmia."),
        ("Amenabar", "Perfecto, miro en Amenabar."),
        ("Jaureguizar", "Hecho, abro Jaureguizar ahora."),
        ("garaje", "Anotado, imprescindible plaza de garaje."),
        ("terraza", "Vale, buscamos con buena terraza."),
        ("ascensor", "Oído, siempre con ascensor."),
        ("trastero", "Claro, sumamos también el trastero."),
        ("piscina", "Perfecto, filtro por zonas comunes."),
        ("calefacción", "Entendido, miramos el tipo de calefacción."),
        ("orientación sur", "Vale, priorizamos pisos muy soleados."),
        ("planta alta", "Claro, mejor en plantas altas."),
        ("obra nueva", "Perfecto, solo promociones nuevas."),
        ("segunda mano", "Hecho, abrimos pisos ya construidos."),
        ("alquiler", "Vale, pasamos a ver alquileres."),
        ("compra", "Claro, nos centramos en compra."),
        ("tres dormitorios", "Anotado, mínimo tres dormitorios."),
        ("dos baños", "Perfecto, dos baños completos."),
        ("cocina equipada", "Entendido, cocina ya montada."),
        ("metro cerca", "Vale, que tenga metro cerca."),
        ("zona tranquila", "Claro, buscamos calles más tranquilas."),
        ("buen colegio", "Perfecto, miro barrios familiares."),
        ("vistas despejadas", "Oído, evitamos patios oscuros."),
        ("llave en mano", "Vale, para entrar ya mismo."),
        ("sobre plano", "Claro, miramos entregas más adelante."),
        ("ático", "Hecho, buscamos áticos con terraza."),
        ("dúplex", "Perfecto, incluyo algún dúplex."),
        ("bajo con jardín", "Vale, miramos bajos con jardín."),
        ("reforma integral", "Entendido, valoramos pisos a reformar."),
        ("eficiencia energética", "Claro, miramos certificación energética alta."),
        ("aerotermia", "Perfecto, filtramos con aerotermia."),
        ("suelo radiante", "Vale, compruebo si lleva suelo radiante."),
        ("gastos comunidad", "Claro, reviso los gastos de comunidad."),
        ("planos", "Perfecto, abro los planos ahora."),
        ("memoria calidades", "Hecho, busco la memoria de calidades."),
        ("fecha entrega", "Vale, miro la fecha de entrega."),
        ("hipoteca", "Claro, hacemos cuentas ahora mismo."),
        ("impuestos", "Perfecto, te sumo los impuestos."),
        ("precio metro", "Hecho, saco el precio por metro."),
        ("comparativa", "Vale, los pongo cara a cara."),
        ("resumen", "Claro, te hago un resumen rápido."),
        ("cita", "Perfecto, te anoto esa visita."),
        ("mapa", "Vale, echo un vistazo al mapa."),
        ("barrios", "Claro, comparamos varios barrios ahora."),
        ("colegios", "Oído, miro colegios por la zona."),
        ("parques", "Perfecto, buscamos cerca de zonas verdes."),
        ("comercio", "Vale, que tenga comercios a mano."),
        ("transporte", "Claro, compruebo el transporte público."),
        ("ruido", "Entendido, evitamos avenidas muy ruidosas."),
        ("luz natural", "Perfecto, priorizamos mucha luz natural."),
        ("distribución", "Vale, reviso bien la distribución."),
        ("armarios", "Claro, miro si lleva armarios empotrados."),
    ]
    for _, phrase in short_actions:
        add("short_reaction", phrase)

    # ------------------------------------------------------------------
    # 2. CONVERSATIONAL QUESTIONS WITH PAIRED ¿...? (~270 phrases)
    # ------------------------------------------------------------------
    short_questions = [
        "¿Abrimos la promoción de Basurto?",
        "¿Prefieres mirar Ametzola o Deusto?",
        "¿Filtramos por tres habitaciones?",
        "¿Te encaja ese rango de precio?",
        "¿Entramos en Idealista o en Fotocasa?",
        "¿Quieres que miremos otras zonas?",
        "¿Te importa que sea sobre plano?",
        "¿Dejamos el tope en cuatrocientos mil?",
        "¿Necesitas garaje incluido en el precio?",
        "¿Subimos un poco el presupuesto máximo?",
        "¿Miramos la memoria de calidades?",
        "¿Te enseño las fotos de la terraza?",
        "¿Calculamos la cuota mensual aproximada?",
        "¿Descartamos esta y pasamos a otra?",
        "¿Qué barrio te tira más ahora?",
        "¿Prefieres entrega inmediata o puedes esperar?",
        "¿Te cuadra mejor Abando o Indautxu?",
        "¿Abrimos la ficha de Bilbao Talaia?",
        "¿Quieres ver pisos de segunda mano?",
        "¿Te sirve con dos habitaciones grandes?",
        "¿Buscamos algo más cerca del metro?",
        "¿Miramos si incluye trastero?",
        "¿Prefieres una planta más alta?",
        "¿Guardamos este piso en favoritos?",
        "¿Te interesa comparar estas dos promociones?",
        "¿Probamos en la margen derecha?",
        "¿Miramos opciones en Barakaldo o Getxo?",
        "¿Quieres que baje un poco más?",
        "¿Te llama la atención alguna de estas?",
        "¿Comprobamos cuánto sube con el IVA?",
        "¿Necesitas dos baños completos sí o sí?",
        "¿Te vale un balcón en vez de terraza?",
        "¿Seguimos buscando en esta misma zona?",
        "¿Abrimos el portal de Neinor Joms?",
        "¿Quieres ver qué ofrece Aedas Joms?",
        "¿Te encaja esta distribución del salón?",
        "¿Miramos cuánto cuesta la plaza aparte?",
        "¿Preferirías una calle menos transitada?",
        "¿Te hago una comparativa rápida ahora?",
        "¿Buscamos pisos ya reformados por aquí?",
        "¿Qué tope mensual te resulta cómodo?",
        "¿Tienes ya ahorro para la entrada?",
        "¿Prefieres hipoteca fija o mixta?",
        "¿Miramos el precio por metro cuadrado?",
        "¿Te gustaría visitar esta promoción pronto?",
        "¿Quitamos el filtro de obra nueva?",
        "¿Ampliamos el radio unos kilómetros?",
        "¿Te convence más la zona de Miribilla?",
        "¿Echamos un ojo a los planos?",
        "¿Volvemos a la lista de resultados?",
        "¿Prefieres seguir viendo pisos céntricos?",
        "¿Te parece cara para esa superficie?",
        "¿Miramos otra promotora en Bilbao?",
        "¿Quieres que filtre por terraza amplia?",
        "¿Te interesa saber los gastos de comunidad?",
        "¿Comparamos este con el de Basurto?",
        "¿Buscamos algo por debajo de trescientos mil?",
        "¿Te encaja la entrega para el año que viene?",
        "¿Abrimos el enlace de Zubi Barri?",
        "¿Nos centramos solo en viviendas exteriores?",
        "¿Te importa que necesite un lavado de cara?",
        "¿Miramos qué servicios hay alrededor?",
        "¿Quieres que ordene por precio más bajo?",
        "¿Prefieres cocina abierta o independiente?",
        "¿Te encajaría un primero con ascensor?",
        "¿Pasamos a revisar las calidades de baño?",
        "¿Buscamos promociones con aerotermia?",
        "¿Te apetece ver opciones en Santutxu?",
        "¿Miramos también en Portugalete o Leioa?",
        "¿Qué es lo que menos te convence de esta?",
        "¿Qué valoras más, metros o ubicación?",
        "¿Te ayudaría ver el gasto total con impuestos?",
        "¿Seguimos afinando o entramos ya en una?",
        "¿Quieres que guarde este criterio en tu perfil?",
        "¿Prefieres empezar por la más barata?",
        "¿O prefieres mirar primero la más céntrica?",
        "¿O te enseño una alternativa más asequible?",
        "¿Y si probamos con barrios bien conectados?",
        "¿Y qué te parece la zona de Zorrotzaurre?",
        "¿Cuál de las dos te da mejor espina?",
        "¿Cuánto margen real tienes sobre tu tope?",
        "¿Dónde prefieres vivir en el día a día?",
        "¿Cómo ves la relación calidad precio aquí?",
        "¿Por cuál te gustaría empezar a mirar?",
        "¿Para cuándo te gustaría mudarte más o menos?",
    ]
    for q in short_questions:
        add("question", q)

    # Comma-lead conversational questions (super natural for Nhiko's live turn endings!)
    comma_questions = [
        "En Basurto se pasa un poco, ¿miramos Ametzola?",
        "Esta sí incluye garaje, ¿la abrimos?",
        "Aquí los precios bajan bastante, ¿te la enseño?",
        "En Idealista hay veinticinco promociones, ¿entramos?",
        "La terraza es pequeña, ¿te importa mucho?",
        "Con impuestos se acerca a tu tope, ¿seguimos?",
        "En el centro apenas baja de quinientos mil, ¿ampliamos zona?",
        "Esta entrega es muy pronto, ¿quieres ver los planos?",
        "La de Neinor es más luminosa, ¿la comparamos?",
        "Aquí solo quedan dos habitaciones, ¿pasamos a otra?",
        "El precio por metro está en media, ¿te encaja?",
        "Esta tiene aerotermia y trastero, ¿abrimos la ficha?",
        "En Deusto hay menos oferta nueva, ¿miramos segunda mano?",
        "La zona es muy tranquila, ¿te suena bien?",
        "Esta promotora incluye cocina equipada, ¿la revisamos?",
        "Aquí el garaje se paga aparte, ¿lo contamos ya?",
        "En Bolueta salen más baratos, ¿les damos una oportunidad?",
        "Esta está a cinco minutos del metro, ¿entramos a verla?",
        "Con tres habitaciones sube bastante, ¿valoras dos grandes?",
        "Hay varias promotoras en pantalla, ¿cuál abrimos primero?",
        "En Fotocasa veo tres bloques nuevos, ¿miramos el más barato?",
        "La orientación sur se nota mucho, ¿priorizamos esta?",
        "Este piso está recién reformado, ¿quieres ver las fotos?",
        "La comunidad no parece alta, ¿comprobamos el resto?",
        "Si bajamos a trescientos cincuenta mil, ¿cambiamos de barrio?",
        "En Miribilla hay zonas verdes cerca, ¿te atrae la idea?",
        "Esta vivienda es toda exterior, ¿te la guardo?",
        "El edificio tiene piscina y gimnasio, ¿te interesa o prefieres menos gastos?",
        "En Abando el metro cuadrado está disparado, ¿probamos al lado?",
        "Esta opción encaja con todo menos la terraza, ¿la descartamos?",
        "Veo dos promociones en tu rango, ¿empezamos por la más céntrica?",
        "Los gastos de compra rondan el diez por ciento, ¿hacemos números?",
        "En Getxo suben los precios, ¿miramos mejor en Leioa?",
        "Aquí tienes dos baños y salón amplio, ¿qué te parece?",
        "La ficha no pone el precio exacto, ¿buscamos otra con datos claros?",
        "En Santutxu hay buena conexión, ¿echamos un ojo allí?",
        "Si quitamos la obra nueva, ¿te encaja un piso seminuevo?",
        "Esta promoción arranca en doscientos cincuenta mil, ¿abrimos el enlace?",
        "Las de tres dormitorios ya pasan de medio millón, ¿buscamos otra zona?",
        "En Barakaldo rinde mucho más el presupuesto, ¿te apetece mirar?",
        "La cuota fija te saldría estable, ¿quieres que la estimemos?",
        "Aquí hay garaje doble opcional, ¿te haría falta?",
        "Este bloque se entrega en otoño, ¿te cuadran los plazos?",
        "En Chamberí el precio se dispara, ¿probamos en Arganzuela?",
        "En Ruzafa apenas queda obra nueva, ¿miramos Campanar?",
        "En Poblenou hay promociones muy modernas, ¿abrimos alguna?",
        "En Triana salen pisos con encanto, ¿prefieres obra nueva en Nervión?",
        "En Teatinos hay buenas urbanizaciones, ¿filtramos por terraza?",
        "En Gros está caro el metro, ¿miramos Amara o el Antiguo?",
        "En Salburua hay pisos amplios y nuevos, ¿echamos un vistazo?",
    ]
    for q in comma_questions:
        add("question", q)

    # Dynamic multi-city / multi-criteria conversational questions (~135 more)
    q_pairs = [
        ("Basurto", "Ametzola"), ("Abando", "Indautxu"), ("Deusto", "Santutxu"),
        ("Miribilla", "Bolueta"), ("Barakaldo", "Portugalete"), ("Getxo", "Leioa"),
        ("Zorrotzaurre", "Deusto"), ("Chamberí", "Retiro"), ("Arganzuela", "Tetuán"),
        ("Gràcia", "Eixample"), ("Poblenou", "Sants"), ("Ruzafa", "Campanar"),
        ("Triana", "Nervión"), ("Teatinos", "Limonar"), ("Gros", "Amara"),
        ("Salburua", "Zabalgana"), ("Actur", "Romareda"), ("Centro", "Ensanche"),
        ("Idealista", "Fotocasa"), ("Neinor Joms", "Aedas Joms"),
        ("Vía Célere", "Metrovacesa"), ("Habitat", "Culmia"),
    ]
    for a, b in q_pairs:
        add("question", f"¿Prefieres que miremos primero en {a} o en {b}?")
        add("question", f"Entre {a} y {b}, ¿cuál te encaja mejor por ubicación?")
        add("question", f"¿Abrimos las opciones de {a}, o saltamos directamente a {b}?")

    q_criteria = [
        "tres habitaciones con terraza",
        "dos baños completos y garaje",
        "obra nueva por debajo de cuatrocientos mil euros",
        "pisos luminosos en planta alta",
        "viviendas listas para entrar a vivir",
        "promociones con entrega antes de fin de año",
        "pisos con trastero y ascensor a cota cero",
        "áticos con orientación sur",
        "viviendas cerca del metro y colegios",
        "pisos de al menos noventa metros cuadrados",
        "promociones con aerotermia y buena eficiencia",
        "segunda mano reformada en zona céntrica",
        "viviendas con cocina independiente y tendedero",
        "pisos exteriores sin ruidos de tráfico",
        "opciones por debajo de trescientos cincuenta mil euros",
        "viviendas con plaza de garaje directa",
        "promociones con zonas comunes tranquilas",
        "pisos con buen potencial de revalorización",
        "casas adosadas con pequeño jardín",
        "dúplex con dos terrazas despejadas",
        "pisos con calefacción individual de gas",
        "viviendas cerca de parques y supermercados",
        "opciones por menos de trescientos mil euros",
        "promociones nuevas con planos descargables",
        "pisos con armarios empotrados en todos los cuartos",
    ]
    for idx, crit in enumerate(q_criteria):
        if idx % 3 == 0:
            add("question", f"¿Buscamos {crit}?")
        elif idx % 3 == 1:
            add("question", f"¿Quieres que filtre ahora por {crit}?")
        else:
            add("question", f"¿Te encajaría priorizar {crit}?")

    q_followups = [
        "¿Te compensa pagar un poco más por vivir en el centro?",
        "¿Prefieres menos metros pero edificio nuevo?",
        "¿Te cuadra esperar año y medio por la entrega?",
        "¿Qué te frena más de esta vivienda, el precio o la zona?",
        "¿Abrimos esta ahora o miramos dos más para comparar?",
        "¿Quieres que te resuma los pros y los contras?",
        "¿Te ayuda si estimamos la entrada más impuestos?",
        "¿Nos quedamos en este portal o buscamos en otro?",
        "¿Descartamos todo lo que pase de cuatrocientos mil?",
        "¿Te importa que el salón tenga la cocina integrada?",
        "¿Necesitas teletrabajar y tener una habitación de despacho?",
        "¿Valoras mucho tener transporte público a dos pasos?",
        "¿Te gustaría ver pisos con reforma hecha hace poco?",
        "¿Comprobamos si el precio incluye ya el IVA?",
        "¿Prefieres que guarde las tres mejores para luego?",
        "¿Quieres bajar el filtro a doscientos ochenta mil?",
        "¿Te interesa revisar las calidades de aislamiento térmico?",
        "¿Echamos un vistazo rápido a los barrios colindantes?",
        "¿Probamos con una búsqueda más específica por calle?",
        "¿Te parece bien si cerramos aquí las prioridades?",
        "¿Seguimos explorando promociones nuevas en Bilbao?",
        "¿Te sorprende ese precio o entraba en lo que esperabas?",
        "¿Miramos si hay unidades más baratas en plantas bajas?",
        "¿Quieres comparar la cuota fija frente a la variable?",
        "¿Te dejo apuntada esta promoción en tus favoritas?",
        "¿Buscamos alternativas más económicas en el mismo distrito?",
        "¿Prefieres que te lea primero las características clave?",
        "¿Te encaja el tamaño de las habitaciones en el plano?",
        "¿Comprobamos cuánto tardarías al centro en metro?",
        "¿Quieres que ajustemos algún requisito antes de seguir?",
        "¿Lo dejamos guardado o seguimos buscando un poco más?",
        "¿Te apetece comparar dos barrios muy distintos?",
        "¿Miramos pisos con balcón corrido hacia la calle?",
        "¿Te fías más de promotoras grandes o cooperativas?",
        "¿Quieres ver si quedan viviendas disponibles en esta fase?",
        "¿Revisamos las condiciones de reserva sobre plano?",
        "¿Te viene bien empezar por las entregas más cercanas?",
        "¿Prefieres evitar urbanizaciones con cuota comunitaria alta?",
        "¿Buscamos solo pisos con doble orientación?",
        "¿Miramos cuántas unidades quedan libres de tres cuartos?",
        "¿Te resulta asumible una entrada del veinte por ciento?",
        "¿Quieres añadir algún barrio más a tu lista?",
        "¿Quitamos el requisito de terraza para ver más oferta?",
        "¿Mantenemos el garaje como obligatorio?",
        "¿Abrimos la siguiente promoción de la lista?",
    ]
    for q in q_followups:
        add("question", q)

    # ------------------------------------------------------------------
    # 3. SPOKEN PRICES, APÓCOPE ("un mil", "veintiún mil"), SURFACES & MATH (~225 phrases)
    # ------------------------------------------------------------------
    apocope_prices = [
        "Las de tres habitaciones arrancan en quinientos treinta y un mil novecientos euros.",
        "Aquí tienes una promoción desde doscientos veintiún mil euros con garaje.",
        "El piso más económico sale por ciento ochenta y un mil euros.",
        "Con el IVA incluido, el total se queda en trescientos cuarenta y un mil euros.",
        "Esta vivienda cuesta cuatrocientos veintiún mil quinientos euros.",
        "Hay una diferencia de veintiún mil euros entre el primero y el cuarto.",
        "La plaza de garaje opcional suma veintiún mil euros más al precio.",
        "En Ametzola arrancan en doscientos cincuenta y un mil euros.",
        "En Basurto las unidades grandes suben hasta quinientos veintiún mil euros.",
        "El presupuesto medio en esta calle ronda los trescientos sesenta y un mil euros.",
        "Con la reforma básica te ahorras unos treinta y un mil euros.",
        "El ático con terraza grande marca seiscientos cuarenta y un mil euros.",
        "En Barakaldo tienes obra nueva desde doscientos setenta y un mil euros.",
        "La entrada del veinte por ciento serían unos setenta y un mil euros.",
        "Esta opción de dos dormitorios se queda en doscientos treinta y un mil euros.",
        "Sumando impuestos y notaría te pones en cuatrocientos once mil euros.",
        "El descuento de lanzamiento rebaja veintiún mil euros sobre tarifa.",
        "En Santutxu hay un tercero exterior por doscientos noventa y un mil euros.",
        "La promoción de Deusto parte de trescientos ochenta y un mil euros.",
        "El salto a tres habitaciones supone sesenta y un mil euros adicionales.",
        "Cuesta veintiún mil euros más que la vivienda que vimos antes.",
        "Aquí el metro cuadrado sale a cuatro mil ciento veintiún euros.",
        "En Miribilla veo un piso amplio por trescientos treinta y un mil euros.",
        "El total financiado se quedaría en trescientos un mil euros.",
        "Si bajas a doscientos ochenta y un mil euros, tienes varias opciones.",
        "Esta vivienda de ciento un metros cuadrados cuesta trescientos noventa y un mil euros.",
        "El bloque de al lado empieza en cuatrocientos treinta y un mil euros.",
        "Con trastero y dos plazas sube a quinientos un mil euros.",
        "La vivienda más amplia supera el millón de euros en pleno centro.",
        "En primera fase salieron por trescientos veintiún mil euros más IVA.",
    ]
    for p in apocope_prices:
        add("numbers_prices", p)

    price_points = [
        ("ciento noventa mil", "setenta y cinco"),
        ("doscientos veinte mil", "ochenta"),
        ("doscientos cuarenta mil", "ochenta y cinco"),
        ("doscientos cincuenta mil", "ochenta y ocho"),
        ("doscientos setenta y cinco mil", "noventa"),
        ("doscientos noventa mil", "noventa y dos"),
        ("trescientos diez mil", "noventa y cinco"),
        ("trescientos veinticinco mil", "noventa y ocho"),
        ("trescientos cuarenta mil", "cien"),
        ("trescientos sesenta mil", "ciento cuatro"),
        ("trescientos ochenta mil", "ciento ocho"),
        ("trescientos noventa y cinco mil", "ciento diez"),
        ("cuatrocientos diez mil", "ciento doce"),
        ("cuatrocientos treinta mil", "ciento quince"),
        ("cuatrocientos cincuenta mil", "ciento dieciocho"),
        ("cuatrocientos setenta y cinco mil", "ciento veinte"),
        ("cuatrocientos noventa mil", "ciento veinticinco"),
        ("quinientos veinte mil", "ciento veintiocho"),
        ("quinientos cincuenta mil", "ciento treinta"),
        ("seiscientos veinte mil", "ciento cuarenta"),
    ]
    price_zones = [
        "Ametzola", "Basurto", "Bolueta", "Miribilla", "Santutxu",
        "Deusto", "Zorrotzaurre", "Abando", "Indautxu", "Barakaldo",
        "Getxo", "Leioa", "Portugalete", "Arganzuela", "Campanar",
        "Poblenou", "Nervión", "Teatinos", "Amara", "Salburua",
    ]
    for idx, ((price, sqm), zone) in enumerate(zip(price_points, price_zones)):
        add(
            "numbers_prices",
            f"En {zone} tienes pisos desde {price} euros con unos {sqm} metros cuadrados.",
        )
        add(
            "numbers_prices",
            f"Esta unidad en {zone} mide {sqm} metros útiles y sale por {price} euros.",
        )

    mortgage_and_math = [
        "Con un diez por ciento de IVA en obra nueva, hay que sumar unos cuarenta mil euros.",
        "Si financias el ochenta por ciento a treinta años, la cuota ronda los mil doscientos euros.",
        "Al tres por ciento fijo, una hipoteca de trescientos mil euros sale por mil doscientos sesenta al mes.",
        "Con el euríbor actual, conviene comparar bien el tipo fijo frente al mixto.",
        "En segunda mano el impuesto de transmisiones suele ser más bajo que el IVA.",
        "Entre notaría, registro y gestoría calcula unos dos mil quinientos o tres mil euros.",
        "Los actos jurídicos documentados añaden alrededor de un uno por ciento en obra nueva.",
        "Sale a tres mil ochocientos euros el metro cuadrado, algo por encima de la media del barrio.",
        "A cuatro mil doscientos euros por metro, estás pagando sobre todo la ubicación.",
        "Con noventa y cuatro metros útiles y doce de terraza, el aprovechamiento es muy bueno.",
        "Los gastos de comunidad rondan los noventa y cinco euros al mes con calefacción central.",
        "Para un piso de cuatrocientos mil euros, necesitarías unos ciento veinte mil ahorrados.",
        "Con ochenta mil euros de entrada, tu rango cómodo está cerca de doscientos setenta mil.",
        "Bajar el plazo de treinta a veinticinco años te ahorra muchos intereses a largo plazo.",
        "El precio incluye una plaza de garaje de catorce metros y un trastero de seis.",
        "La terraza mide dieciocho metros cuadrados y tiene sol desde mediodía hasta la tarde.",
        "Son tres dormitorios, dos baños completos y un salón comedor de veintiséis metros.",
        "El edificio tiene seis plantas y quedan libres un segundo y un quinto.",
        "La calificación energética es doble A, así que ahorrarás bastante en calefacción.",
        "Esta promoción tiene veinticuatro viviendas en total, un bloque bastante manejable.",
        "El precio por metro baja a dos mil novecientos euros si te alejas dos paradas de metro.",
        "Con una cuota de mil cien euros mensuales irías muy holgado con ese salario.",
        "Si subes a quinientos treinta mil euros, la cuota se va cerca de mil ochocientos al mes.",
        "El alquiler en esta misma calle ronda los mil trescientos cincuenta euros mensuales.",
        "Eso te da una rentabilidad bruta cercana al cuatro y medio por ciento anual.",
        "La reserva inicial suele pedir tres mil o seis mil euros al firmar el documento.",
        "Durante la obra se paga normalmente un diez por ciento en cuotas mensuales.",
        "El ochenta por ciento restante se abona en la escritura ante notario al entregar las llaves.",
        "En esta zona los precios han subido cerca de un seis por ciento en el último año.",
        "Hay quince promociones activas, con precios entre doscientos treinta mil y seiscientos mil euros.",
        "Las viviendas de dos habitaciones van desde doscientos sesenta mil euros más IVA.",
        "Las de tres habitaciones ya saltan a cuatrocientos quince mil euros como mínimo.",
        "El baño principal tiene cinco metros cuadrados y plato de ducha a ras de suelo.",
        "La cocina mide once metros y da salida directa a un tendedero cubierto.",
        "El dormitorio principal supera los catorce metros y trae vestidor integrado.",
        "Los otros dos cuartos tienen diez y nueve metros cuadrados respectivamente.",
        "El portal queda a cota cero y cuenta con dos ascensores de ocho plazas.",
        "La entrega está prevista para el segundo trimestre del año dos mil veintiocho.",
        "En primera fase vendieron el ochenta y cinco por ciento en menos de seis meses.",
        "Ahora mismo quedan solo cuatro viviendas disponibles con tres dormitorios.",
        "El ático sube a quinientos ochenta mil euros, pero incluye sesenta metros de terraza.",
        "Si sumas una segunda plaza de garaje, añade veinticinco mil euros al total.",
        "El IBI anual en este municipio suele moverse entre cuatrocientos y seiscientos euros.",
        "Una reforma integral de ochenta metros puede costar fácilmente cincuenta mil euros.",
        "Por eso a veces compensa pagar trescientos cuarenta mil por un piso ya renovado.",
        "Entre la planta primera y la quinta hay unos treinta y cinco mil euros de diferencia.",
        "La orientación norte baja el precio unos quince mil euros en el mismo edificio.",
        "Con un tipo mixto al dos y medio los cinco primeros años, bajas bastante la cuota inicial.",
        "El seguro de hogar obligatorio ronda los doscientos cincuenta euros al año.",
        "La tasación bancaria cuesta unos trescientos cincuenta o cuatrocientos euros.",
        "En total, los gastos de compra en obra nueva rondan el once y medio por ciento.",
        "En vivienda usada de Vizcaya el impuesto puede bajar al cuatro por ciento o al dos y medio.",
        "Eso supone un ahorro directo de más de veinte mil euros frente a obra nueva.",
        "La superficie construida son ciento diez metros, que se quedan en noventa y dos útiles.",
        "Ojo con las zonas comunes, porque aquí repercuten quince metros sobre la escritura.",
        "El salón tiene cuatro metros de ancho, muy fácil de amueblar sin agobios.",
        "Tienes el metro a trescientos metros y dos líneas de autobús en la esquina.",
        "Al centro de Bilbao tardas exactamente doce minutos en transporte público.",
        "El garaje tiene preinstalación para coche eléctrico en todas las plazas.",
        "Las ventanas llevan triple acristalamiento, así que apenas entra ruido de la avenida.",
    ]
    for m in mortgage_and_math:
        add("numbers_prices", m)

    # Extra spoken numbers & ranges across bedrooms/prices (~95 more)
    bed_ranges = [
        ("dos y tres habitaciones", "doscientos cuarenta mil", "cuatrocientos diez mil"),
        ("una a tres habitaciones", "ciento noventa y cinco mil", "trescientos ochenta mil"),
        ("dos a cuatro habitaciones", "trescientos diez mil", "quinientos noventa mil"),
        ("tres habitaciones", "trescientos veinticinco mil", "cuatrocientos ochenta mil"),
        ("tres y cuatro habitaciones", "cuatrocientos quince mil", "seiscientos treinta mil"),
    ]
    extra_places = [
        "Bilbao", "Barakaldo", "Getxo", "Leioa", "Santurtzi",
        "Portugalete", "Basauri", "Galdakao", "Durango", "Donostia",
        "Vitoria", "Madrid", "Barcelona", "Valencia", "Sevilla",
        "Málaga", "Zaragoza", "Pamplona", "Santander",
    ]
    for idx, place in enumerate(extra_places):
        beds, low, high = bed_ranges[idx % len(bed_ranges)]
        add(
            "numbers_prices",
            f"En {place} veo promociones de {beds} entre {low} y {high} euros.",
        )
        beds2, low2, high2 = bed_ranges[(idx + 2) % len(bed_ranges)]
        add(
            "numbers_prices",
            f"Ahora mismo en {place} lo de {beds2} va de {low2} a {high2} euros.",
        )
        add(
            "numbers_prices",
            f"Por debajo de {high} euros en {place} salen varias opciones interesantes con garaje.",
        )
        add(
            "numbers_prices",
            f"Si tu límite está en {low} euros, en {place} habrá que afinar bien el barrio.",
        )
        add(
            "numbers_prices",
            f"En {place} el precio medio de obra nueva ronda hoy los {low} a {high} euros.",
        )

    # ------------------------------------------------------------------
    # 4. MULTI-CLAUSE COMMA PROSODY & CANDID ADVISOR TAKES (~135 phrases)
    # ------------------------------------------------------------------
    advisor_takes = [
        "En Idealista salen veinticinco promociones, aunque muchas se pasan de cuatrocientos mil euros.",
        "La ubicación es muy buena, pero la terraza da a un patio interior.",
        "Ojo con esta, porque el garaje y el trastero se pagan aparte.",
        "En Basurto hay tres habitaciones, pero se te va por encima del presupuesto.",
        "Ametzola sale bastante más asequible, y sigue estando muy cerca del centro.",
        "De momento solo veo precios desde doscientos cincuenta mil, pero son de un dormitorio.",
        "Si subes a tres habitaciones aquí, el precio salta bastante rápido.",
        "La distribución está muy aprovechada, sin pasillos largos ni espacios muertos.",
        "El edificio es moderno y eficiente, aunque la entrega todavía tarda dos años.",
        "Esta promoción tiene buena fama, y además incluye cocina completamente equipada.",
        "Por fuera tiene muy buena pinta, pero conviene revisar los gastos de comunidad.",
        "No hay muchas opciones céntricas en ese precio, así que merece la pena comparar barrios.",
        "Aquí sacrificas un poco de terraza, pero ganas quince metros en el salón.",
        "La conexión con el metro es excelente, aunque la calle tiene bastante tráfico.",
        "Es una vivienda muy luminosa, sobre todo en las plantas cuarta y quinta.",
        "En Zorrotzaurre hay proyectos muy nuevos, aunque el barrio todavía está en desarrollo.",
        "En Deusto tienes ambiente de barrio, colegios cerca y muy buena comunicación.",
        "En Miribilla los pisos son más recientes, y casi todos traen garaje directo.",
        "En Bolueta el presupuesto cunde más, y tienes el metro a pocos minutos.",
        "En Abando pagas ubicación pura, así que con cuatrocientos mil vas justo en obra nueva.",
        "Si te abres a segunda mano reformada, multiplicas las opciones en el centro.",
        "Sobre plano puedes elegir acabados, pero asumes la espera hasta la entrega.",
        "Llave en mano ves la luz real del piso, aunque suele haber menos margen para negociar.",
        "Esta ficha no muestra todavía los planos, así que habría que pedir el dossier.",
        "El precio anunciado es sin impuestos, así que suma un diez por ciento mentalmente.",
        "Me gusta que sea todo exterior, porque luego se nota muchísimo en el día a día.",
        "Las habitaciones secundarias son algo justas, aunque para niños o despacho cumplen bien.",
        "Tiene dos baños completos, algo que se agradece mucho en pisos de tres cuartos.",
        "El salón comedor da al sur, así que tendrás buena luz casi todo el año.",
        "La cocina americana amplía el espacio, aunque si cocinas mucho igual prefieres cerrarla.",
        "El bloque cuenta con aerotermia y suelo radiante, que reducen bastante la factura mensual.",
        "No tiene piscina ni pistas, pero a cambio la comunidad será mucho más llevadera.",
        "Aquí hay más oferta en cooperativas, que bajan precio pero requieren más calma con plazos.",
        "En Fotocasa aparecen un par de promociones distintas, además de las de Idealista.",
        "Neinor Joms tiene varias obras en marcha, con un estilo bastante homogéneo y actual.",
        "Aedas Joms suele cuidar las zonas comunes, aunque sus precios tiran a gama media alta.",
        "Vía Célere apuesta fuerte por la eficiencia energética, sobre todo en climatización.",
        "Metrovacesa ofrece viviendas amplias, pero revisa siempre si el garaje viene incluido.",
        "Esta zona ha ganado mucha vida últimamente, con parques nuevos y comercios de barrio.",
        "El único pero que le veo es la planta primera, que tendrá algo menos de luz.",
        "Como inversión funciona bien por la demanda de alquiler, aunque la entrada es alta.",
        "Para vivir en familia encaja genial, porque tienes colegios y zonas verdes al lado.",
        "Si priorizas silencio, mejor las viviendas orientadas hacia la plaza interior.",
        "El trastero en el sótano viene fenomenal, sobre todo si la vivienda no tiene despensa.",
        "Aquí tienes vistas despejadas, algo cada vez más difícil de encontrar en obra nueva.",
        "Los acabados de la memoria son correctos, sin grandes lujos pero muy funcionales.",
        "Con ese presupuesto puedes exigir garaje y ascensor, sin renunciar a tres dormitorios.",
        "Lo bueno de comparar varias promotoras es ver rápido quién infla el metro cuadrado.",
        "Esta promoción arranca muy competitiva, pero las unidades buenas vuelan enseguida.",
        "Si descartas Bolueta y Ametzola, nos queda mirar Basurto, Santutxu o la margen izquierda.",
        "En Barakaldo han salido promociones muy completas, con terraza amplia y buen precio.",
        "En Getxo la calidad de vida es altísima, aunque el precio exige estirar el presupuesto.",
        "En Leioa encuentras un punto intermedio muy interesante, bien conectado y más tranquilo.",
        "En Portugalete hay obra nueva puntual, pero la mayoría de la oferta es segunda mano.",
        "Si el piso necesita reforma, suma siempre un colchón del quince por ciento por imprevistos.",
        "Las ventanas y la instalación eléctrica son lo primero que conviene mirar en pisos usados.",
        "En edificios antiguos sin derramas pendientes, la compra puede salir muy redonda.",
        "A veces un cuarto sin ruido vale más que un sexto frente a una gran avenida.",
        "Con doble orientación ventilas toda la casa en cinco minutos, y eso en verano se nota.",
        "Un balcón aprovechable para una mesita marca la diferencia frente a un simple mirador.",
        "Mira también la altura de techos y los pilares, porque condicionan mucho el salón.",
        "Que el garaje tenga acceso directo desde el ascensor es comodísimo con la compra.",
        "Si vas a pedir hipoteca pronto, conviene tener ya una preaprobación bancaria en la mano.",
        "No te quedes solo con el precio de salida, porque suele corresponder al piso más pequeño.",
        "En esta página solo listan rangos generales, así que mejor entrar en la ficha concreta.",
        "Parece que aquí han vendido ya los bajos, y solo quedan pisos intermedios y áticos.",
        "El barrio está muy consolidado, con ambulatorio, polideportivo y supermercados a pie.",
        "Te lo digo claro, esta opción se pasa bastante de tu tope y no compensa tanto.",
        "En cambio la otra promoción entra mucho mejor en números, y tiene mejor terraza.",
        "De las tres que hemos abierto hoy, esta es la más equilibrada en metros y precio.",
        "Me llama la atención el tamaño del salón, porque hoy en día suelen recortarlo mucho.",
        "Si buscas luz natural de mañana, la orientación este te va a encantar.",
        "Para tardes soleadas en la terraza, mejor buscar orientación sur o suroeste.",
        "Con tres habitaciones reales y dos baños, tendrás vivienda de sobra para muchos años.",
        "El portal se ve muy cuidado, y no parece que haya obras pendientes en la fachada.",
    ]
    for t in advisor_takes:
        add("advisor_clause", t)

    # Extra multi-clause advisor comparisons (~60 more)
    clause_templates = [
        "En {z}, lo mejor es la comunicación, pero conviene vigilar el precio por metro.",
        "Esta promoción de {z} entra bien en metros, aunque el garaje se paga aparte.",
        "Si miramos en {z}, tienes varias opciones nuevas, todas con terraza y buena luz.",
        "Por la zona de {z}, las viviendas de tres dormitorios suelen volar bastante rápido.",
        "En {z} encuentras pisos muy equilibrados, sobre todo si puedes esperar a la entrega.",
        "Frente a otras zonas, {z} te da más espacio útil, sin alejarte demasiado del centro.",
    ]
    clause_zones = [
        "Basurto", "Ametzola", "Santutxu", "Miribilla", "Deusto",
        "Barakaldo", "Leioa", "Getxo", "Arganzuela", "Campanar",
    ]
    for z in clause_zones:
        for tmpl in clause_templates:
            add("advisor_clause", tmpl.format(z=z))

    # ------------------------------------------------------------------
    # 5. EXPRESSIVE EXCLAMATIONS (¡...!) & NATURAL TRANSITIONS (~95 phrases)
    # ------------------------------------------------------------------
    exclamations = [
        "¡Qué buena pinta tiene esta promoción!",
        "¡Ojo, que esta sí entra en tu presupuesto!",
        "¡Qué diferencia de precio con el centro!",
        "¡Buena elección, esa zona está genial comunicada!",
        "¡Mira qué terraza más aprovechable tiene!",
        "¡Por fin una con garaje y trastero incluidos!",
        "¡Vaya salto de precio al subir a tres habitaciones!",
        "¡Qué luminoso se ve ese salón!",
        "¡Genial, esta cumple con todos tus requisitos!",
        "¡Menudo hallazgo en Ametzola!",
        "¡Ojo al dato, que el IVA va aparte!",
        "¡Qué bien aprovechados están esos noventa metros!",
        "¡Fantástico, ya tenemos tres finalistas claras!",
        "¡Qué alivio ver precios claros desde el principio!",
        "¡Cuidado, que esa es una planta baja interior!",
        "¡Estupendo, aquí sí hay entrega casi inmediata!",
        "¡Madre mía cómo ha subido el metro en Abando!",
        "¡Qué tranquilidad da una hipoteca a tipo fijo!",
        "¡Perfecto, esa orientación sur es un lujo!",
        "¡Mira qué vistas tan despejadas tiene este quinto!",
        "¡Qué cambio tan grande al mirar en Barakaldo!",
        "¡Excelente, incluye aerotermia y suelo radiante!",
        "¡Atento a esta, que acaba de salir al mercado!",
        "¡Qué distribución más limpia y sin pasillos!",
        "¡Menuda diferencia entre segunda mano y obra nueva!",
        "¡Qué cómodo tener el metro a dos minutos!",
        "¡Bravo, con ese filtro ya se limpia todo el ruido!",
        "¡Qué pena, esta era ideal pero se pasa de tope!",
        "¡Ojo, que aquí solo quedan dos viviendas libres!",
        "¡Qué lujo de cocina con salida al tendedero!",
        "¡Fenomenal, te la dejo guardada ahora mismo!",
        "¡Vaya pedazo de salón comedor tiene este piso!",
        "¡Qué buena relación calidad precio en este barrio!",
        "¡Acertadísimo descartar esas dos zonas ahora!",
        "¡Qué maravilla tener parques justo enfrente!",
        "¡Cuidado con ese anuncio, que no incluye el garaje!",
        "¡Genial, ahora sí estamos viendo opciones reales!",
        "¡Qué sorpresa tan buena encontrarnos esto aquí!",
        "¡Magnífico, ya tienes una comparativa muy clara!",
        "¡Ojo con los gastos extra, que suman un pico!",
        "¡Qué gustazo de terraza para cenar fuera!",
        "¡Estupendo, vamos a abrir los planos ya!",
        "¡Qué rápido se ve la diferencia al ponerlos juntos!",
        "¡Atención a este detalle, que marca la diferencia!",
        "¡Qué bien encaja esta con lo que buscabas!",
        "¡Vaya precios en primera línea, mejor mirar cerca!",
        "¡Perfecto, seguimos afinando hasta dar con la buena!",
        "¡Qué práctico tener dos baños completos en casa!",
        "¡Listo, ya tengo actualizado todo tu perfil!",
        "¡Vamos, que estamos cada vez más cerca!",
        "¡Qué bien que hayas preguntado por los impuestos!",
        "¡Ojo, que en esta ficha sí aparece la entrega!",
        "¡Qué diferencia da la doble orientación en verano!",
        "¡Fenomenal, abrimos Idealista y lo comprobamos!",
        "¡Qué buena opción para entrar a vivir sin obras!",
        "¡Cuidado, que esa cuota comunitaria parece alta!",
        "¡Estupendo, aquí sí caben tres camas cómodas!",
        "¡Qué barbaridad de luz entra por esos ventanales!",
        "¡Genial, bajamos un poco el precio y ganamos metros!",
        "¡Mira qué patio interior tan amplio y cuidado!",
        "¡Qué buena jugada comparar estas dos promotoras!",
        "¡Atento, que el garaje tiene acceso directo!",
        "¡Qué alivio no tener que hacer reforma integral!",
        "¡Perfecto, nos centramos en las tres mejores!",
        "¡Qué zona más cómoda para moverse andando!",
        "¡Ojo, que el precio de salida es de un dormitorio!",
        "¡Fantástico, esta tiene certificación doble A!",
        "¡Qué buen ojo has tenido con ese detalle!",
        "¡Estupendo, probamos ahora en otro portal!",
        "¡Qué bien pinta esa promoción nueva en Basurto!",
        "¡Vaya ahorro en impuestos si miras vivienda usada!",
        "¡Genial, ya sabemos exactamente qué descartar!",
        "¡Qué bonito queda el salón abierto a la terraza!",
        "¡Cuidado con las prisas, comparemos con calma!",
        "¡Perfecto, guardamos esta para revisarla luego!",
        "¡Qué clara se ve la diferencia por metro cuadrado!",
        "¡Atento a la fecha de entrega de esta fase!",
        "¡Qué suerte, todavía quedan plantas altas libres!",
        "¡Fenomenal, con eso ya tienes una idea real!",
        "¡Qué buena pinta tiene el entorno de este bloque!",
        "¡Ojo, que esa plaza de garaje es algo estrecha!",
        "¡Estupendo, vamos a ver qué más aparece por aquí!",
        "¡Qué gran ventaja tener colegio y metro al lado!",
        "¡Perfecto, así no perdemos tiempo con descartes!",
        "¡Qué claridad da tener todos los números encima!",
        "¡Genial, empezamos por la opción más equilibrada!",
        "¡Qué diferencia hace un buen aislamiento acústico!",
        "¡Cuidado, que ese precio corresponde a un bajo!",
        "¡Fenomenal, seguimos con la siguiente de la lista!",
        "¡Qué buen ritmo llevamos hoy buscando piso!",
    ]
    for e in exclamations:
        add("exclamation", e)

    # ------------------------------------------------------------------
    # 6. LIQUID CLUSTERS & PHONETIC COVERAGE (/krˈo/, /plˈa/, /prˈe/, /trˈa/, /klˈa/, /blˈo/)
    #    Directly fixes historical liquid elision ("micrófono", "planta", "precio", "plano").
    # ------------------------------------------------------------------
    liquid_clusters = [
        "Antes de empezar, comprueba que el micrófono esté bien seleccionado.",
        "Si el micrófono capta ruido, puedes cambiarlo desde el desplegable.",
        "Te escucho perfectamente por este micrófono, podemos comenzar.",
        "¿Prefieres una planta intermedia o una planta alta con vistas?",
        "En esta planta baja con jardín han ajustado bastante el precio.",
        "El precio por metro cuadrado en planta alta sube un poco más.",
        "Abrimos el plano de la planta tercera para ver bien los dormitorios.",
        "El plano muestra un salón muy amplio frente a la plaza principal.",
        "Aquí tienes el precio cerrado con plaza de garaje y trastero.",
        "Con un préstamo hipotecario a tipo fijo el crédito queda muy estable.",
        "Antes de firmar el crédito, revisa siempre la comisión de apertura.",
        "Te calculo la cuota del préstamo con el euríbor de este mes.",
        "Este bloque tiene triple acristalamiento y muy buen aislamiento.",
        "En el bloque norte los precios arrancan bastante más abajo.",
        "El trastero queda justo detrás de la plaza de garaje en planta sótano.",
        "Claro que sí, comprobamos ahora los planos y la memoria de calidades.",
        "El problema de esa calle es el tráfico frente al portal por la mañana.",
        "La entrega de la próxima fase está prevista para primavera.",
        "Si compramos sobre plano, podemos elegir la distribución propia de la cocina.",
        "Es una plaza muy tranquila, rodeada de árboles y sin tráfico pesado.",
        "La entrada del bloque es amplia y da acceso directo al ascensor.",
        "El aprovechamiento de la planta es brillante, sin un solo metro perdido.",
        "El cristal doble con rotura de puente térmico ahorra mucho en invierno.",
        "Frente al parque grande salen pocas viviendas con tres dormitorios.",
        "El propietario anterior hizo una reforma práctica hace tres años.",
        "Para comprobar si el precio es justo, miramos pisos similares alrededor.",
        "Te preparo una tabla clara con el precio total, impuestos y gastos.",
        "En esta promoción prima la luz natural sobre los adornos innecesarios.",
        "El contrato de arras protege a ambas partes antes de la escritura.",
        "Si prefieres probar con otro barrio, ampliamos el plano ahora mismo.",
        "La primera impresión del piso es muy agradable y entra claridad por todo.",
        "En la planta cuarta tienes sol directo y cero ruido de la calle.",
        "El crédito joven ofrece mejores condiciones en algunas entidades.",
        "Esta promotora entrega la vivienda con electrodomésticos de primera marca.",
        "Me gusta la proporción del salón frente a otros bloques más estrechos.",
        "¿Te suena bien revisar primero el precio final y luego los planos?",
        "¿El micrófono te funciona bien o prefieres elegir otro dispositivo?",
        "¿Valoras una planta quinta sin edificios altos justo enfrente?",
        "¡Qué claridad tiene esta planta cuarta con orientación sur!",
        "¡Claro, comparamos ahora el precio de este bloque con el de Basurto!",
    ]
    for lc in liquid_clusters:
        add("liquid_cluster", lc)

    # ------------------------------------------------------------------
    # 7. SPANISH CODA-R & VELAR/LIQUID CLUSTER REINFORCEMENT (100 phrases)
    # ------------------------------------------------------------------
    r_reinforcement = [
        # --- 30 phrases: coda -rg- (carga, cargando, cargar, descargar, largo, larga, margen, organizar, encargar, alargar, recarga, cargo, urgente) ---
        "Espera un segundo mientras carga el listado completo del portal.",
        "Estoy cargando ahora mismo los pisos disponibles en esa zona.",
        "Termina de cargar la ficha para enseñarte el plano entero.",
        "Ya carga la galería principal, enseguida vemos las fotos.",
        "Voy cargando el detalle de gastos antes de hacer cuentas.",
        "La página carga bastante rápido y trae datos muy claros.",
        "Si tarda un poco en cargar, refresco la pestaña ahora.",
        "¿Ya te carga bien el mapa con todas las promociones?",
        "Estoy descargando el dossier informativo para leer las calidades.",
        "¿Quieres descargar la memoria de calidades en este ordenador?",
        "A lo largo del pasillo han metido armarios empotrados muy amplios.",
        "Esta cocina tan larga permite poner una mesa cómoda de diario.",
        "El salón es largo, luminoso y da directo a la terraza.",
        "De largo mide casi seis metros desde la puerta hasta el ventanal.",
        "Con ese margen en el presupuesto vamos bastante más desahogados.",
        "Todavía queda margen para negociar el precio final con calma.",
        "Déjame organizar primero las promociones que tienen entrega próxima.",
        "Podemos organizar las visitas por barrios para no perder toda la tarde.",
        "Yo me encargo de filtrar las viviendas que cumplen tus requisitos.",
        "¿Te encargas tú de llamar o prefieres que prepare el resumen?",
        "Prefiero no alargar demasiado la búsqueda si ya hay dos finalistas.",
        "La entrega se podría alargar un par de meses por la licencia.",
        "Si hace falta recarga la página para ver si actualizó el precio.",
        "Los gastos de comunidad corren a cargo de cada propietario desde la entrega.",
        "¿Tiene algún cargo adicional elegir plaza de garaje con recarga eléctrica?",
        "Ese bloque ya incluye preinstalación para recarga de coche en el garaje.",
        "Si es urgente cerrar visita, miramos ahora los horarios libres.",
        "Este piso tiene un balcón largo perfecto para desayunar fuera.",
        "Mientras termina de cargar el vídeo, te resumo las superficies.",
        "Vamos cargando en tu lista las opciones que más te encajan.",
        # --- 30 phrases: onset cr- (micrófono, crédito, concreto, criterio, cristal, cristalera, escribir, descripción, creo, crecer, cruzar, incremento, discreto, escritura) ---
        "Acércate un poco al micrófono si ves que no capta bien tu voz.",
        "El micrófono ya está calibrado y te escucho con total claridad.",
        "Si cambias de micrófono en los ajustes, te vuelvo a confirmar enseguida.",
        "¿Notas que el micrófono integrado responde rápido cuando hablas?",
        "Con el crédito preconcedido negocias con mucha más fuerza frente al vendedor.",
        "Ese banco suele dar crédito al ochenta por ciento en primera vivienda.",
        "¿Tienes ya algún estudio de crédito o empezamos a calcularlo ahora?",
        "En concreto, esta promoción incluye trastero amplio en el mismo precio.",
        "¿Buscas un barrio en concreto o comparamos varias zonas del centro?",
        "Para decirte algo concreto necesito abrir primero la descripción completa.",
        "Bajo mi criterio, la orientación sur compensa de sobra esa pequeña diferencia.",
        "Sigue tu propio criterio de luz y silencio antes de mirar el acabado.",
        "Todo el frente de la terraza va cerrado con cristal de seguridad.",
        "La cristalera del salón deja entrar luz natural durante todo el día.",
        "Si prefieres escribir el nombre de la calle, lo busco ahora mismo.",
        "Voy a leer la descripción completa para confirmar qué incluye exactamente.",
        "En la descripción detallan el tipo de fachada y las calidades interiores.",
        "Creo que este bloque azul es justo el edificio principal del proyecto.",
        "Creo recordar que esa cooperativa aún tiene tres viviendas libres.",
        "Esa zona no para de crecer con parques nuevos y mejores accesos.",
        "Solo tienes que cruzar la avenida para llegar directo al metro.",
        "Hay un pequeño incremento en los pisos altos por las vistas abiertas.",
        "Me parece un edificio discreto, bien rematado y muy fácil de mantener.",
        "Antes de la escritura pública conviene revisar la nota simple actualizada.",
        "En la escritura constan exactamente los metros útiles y la cuota.",
        "Si el criterio principal es terraza amplia, descartamos las plantas bajas.",
        "Te lo explico en concreto comparando cuota, entrada y gastos totales.",
        "Con doble cristal acústico apenas se oye el tráfico de la calle.",
        "¿Crees que este micrófono capta bien cuando hablas desde lejos?",
        "La descripción menciona suelo radiante y ventilación cruzada en toda la casa.",
        # --- 20 phrases: coda -rd- / -rb- / -rv- (guardar, guardarlo, guardado, verde, izquierda, tarde, acuerdo, recuerdo, árbol, urbano, urbana, observar, reservar, conservación, servicio, curva) ---
        "Si te encaja esta ficha, la podemos guardar en favoritos ahora mismo.",
        "¿Quieres guardarlo junto con las otras dos promociones de Ametzola?",
        "Ya lo he dejado guardado en tu panel lateral para compararlo luego.",
        "Justo enfrente hay una zona verde muy cuidada para pasear tranquilo.",
        "En el plano se aprecia un patio interior verde con bancos y juegos.",
        "La cocina queda a la izquierda según entras por el recibidor.",
        "Gira a la izquierda en la galería para ver el dormitorio principal.",
        "Por la tarde entra sol directo en toda la fachada del salón.",
        "Si no llegamos tarde a la cita, podemos ver dos pisos seguidos.",
        "De acuerdo, dejamos guardada esta opción y seguimos mirando alrededores.",
        "Según recuerdo, esa promotora entregaba las llaves antes del verano.",
        "Han plantado un árbol grande en cada esquina de la plaza nueva.",
        "Es un entorno urbano muy cómodo con todos los comercios a mano.",
        "La parcela urbana tiene acceso peatonal directo sin cuestas ni escalones.",
        "Puedes observar en la captura cómo cambia la altura entre los dos bloques.",
        "¿Sabes cuánto piden por reservar una vivienda sobre plano aquí?",
        "El estado de conservación del portal y la fachada es impecable.",
        "Tiene un servicio estupendo de autobús y metro a dos minutos.",
        "La calle hace una curva suave y evita el ruido de la vía principal.",
        "Para guardar cada avance basta con que me lo digas en voz alta.",
        # --- 20 phrases: coda -rn- & fr-/gr- (moderno, moderna, entorno, invierno, interno, externo, horno, turno, frente, ofrece, disfrutar, cifra, grande, gracias, lograr, integrado) ---
        "El bloque moderno tiene fachada ventilada y ventanales de suelo a techo.",
        "Es una vivienda moderna con cocina abierta y líneas muy limpias.",
        "El entorno del barrio combina zonas tranquilas con colegios y parques.",
        "Con ese aislamiento en invierno se mantiene el calor sin gastar mucho.",
        "El patio interno da bastante luz a los dos dormitorios secundarios.",
        "El revestimiento externo protege la fachada de la lluvia y el viento.",
        "La cocina viene equipada con horno, placa de inducción y campana integrada.",
        "Cuando termine tu turno de preguntas, revisamos los planos uno a uno.",
        "Tienes el parque justo enfrente y la parada de metro en la esquina.",
        "Esta cooperativa ofrece mejores precios al eliminar costes de promoción clásica.",
        "Aquí vas a disfrutar de luz natural desde primera hora de la mañana.",
        "La cifra exacta con impuestos incluidos ronda los trescientos mil euros.",
        "El dormitorio principal es bastante grande y cabe un vestidor completo.",
        "Muchas gracias por confirmar los detalles, seguimos con la siguiente ficha.",
        "Así podemos lograr una cuota mensual cómoda sin agobiar el ahorro.",
        "Lleva el sistema de climatización integrado por conductos en toda la casa.",
        "El entorno moderno de esta avenida se ha revalorizado bastante últimamente.",
        "Por fuera ofrece una estética limpia de piedra clara y vidrio oscuro.",
        "Gracias a esa distribución se aprovecha hasta el último rincón útil.",
        "El edificio grande de la esquina alberga los dúplex con terraza abierta.",
    ]
    for phrase in r_reinforcement:
        add("r_reinforcement", phrase)

    return items


def main() -> int:
    rows = build_corpus()
    with OUT_PATH.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh, delimiter="|")
        writer.writerow(["id", "category", "text"])
        for idx, (cat, text) in enumerate(rows, start=1):
            writer.writerow([f"nhiko_v3_{idx:04d}", cat, text])
    print(f"Generated {len(rows)} unique colloquial phrases -> {OUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
