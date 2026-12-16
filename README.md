# Espectra · NSR-10

**[Abrir la aplicación →](https://yojemr.github.io/Espectra-NSR10/)** · [Repositorio](https://github.com/Yojemr/Espectra-NSR10) · [Historial de cambios](CHANGELOG.md)

Aplicación para explorar los espectros elásticos de **pseudoaceleración, pseudovelocidad y desplazamiento** de la NSR-10, analizar un **pórtico de primer orden** y revisar sus vigas, columnas y nudos en DMO y DES.

**Autor:** [Juan Esteban Maya Rodriguez · @Yojemr](https://github.com/Yojemr).

Funciona en GitHub Pages. El cálculo se ejecuta en el navegador; no requiere cuenta ni servidor de cálculo. La portada está en `index.html`. El módulo de espectros también permite abrir `espectros.html` directamente. El módulo estructural usa un Web Worker y requiere GitHub Pages o un servidor HTTP local.

**Versión del código: 0.7.1**. GitHub Pages publica la revisión integrada en `main`. La primera versión publicada corresponde a la versión interna 0.1.0.

## Funciones

- Portada con el índice A–K, ejemplos por capítulo y mapa continental de amenaza sísmica. La cartografía simplificada proviene de la [capa de zonificación NSR-10 del Servicio Geológico Colombiano](https://srvags.sgc.gov.co/arcgis/rest/services/Zonas_amenaza_Sismica_NR10/Zonas_Amenaza_NSR_10/MapServer/1).

- Catálogo de localidades de la NSR-10 e ingreso manual de parámetros.
- Cálculo de factores de sitio, importancia y períodos de transición.
- Tres gráficas sincronizadas, consulta por período y sustitución numérica.
- Guardado y apertura de casos, exportación CSV y gráficas SVG.
- Modos claro y oscuro, con controles y gráficas adaptados al tema.
- Interfaz adaptable y oscilador conceptual de un grado de libertad.
- Acceso directo al repositorio desde la página.
- Modelo gráfico del edificio, selección de columna/piso y vistas 3D y en planta.
- Visores 3D interactivos del edificio y la columna: giro, desplazamiento, zoom y encuadre; concreto sólido, transparente, en corte u oculto para inspeccionar refuerzo.
- Cargas gravitacionales, fuerzas sísmicas, derivas elásticas y comparación de estabilidad de primer y segundo orden.
- Combinaciones concurrentes, interacción biaxial y detallado preliminar de columnas DMO/DES.
- Flexión y cortante de vigas, armado por extremo y momentos resistentes en las caras del nudo.
- Desarrollo en tracción y compresión y dimensión de paso de las barras de viga en nudos DES.
- Empalmes por traslapo clase B en vigas DMO y DES.
- Empalmes de columnas DMO y DES por posición, longitud y, para DES, confinamiento en el tramo empalmado.
- Proyectos estructurales JSON y exportación CSV de combinaciones, separados de los casos de espectros.

## Edificio y columnas

**B · Cargas** abre `cargas.html` para editar cargas y vigas, consultar el desglose por piso y revisar o exportar las combinaciones. **C · Concreto** abre `estructura.html` para editar la geometría, los materiales y el refuerzo, inspeccionar los modelos 3D y verificar la sección y el nudo. Es una primera etapa de desarrollo: **no constituye un diseño estructural completo ni emite una certificación de cumplimiento de la NSR-10**.

El menú **A · Sismo** abre **Espectros del sitio** (A.2), **Fuerzas sísmicas y derivas** (A.4 y A.6), **Estabilidad y P–Δ** (A.6.2.3) o **Respuesta elástica de segundo orden**. En Inicio, **Análisis sísmico del edificio** también da acceso directo a ambos órdenes. En **Fuerzas sísmicas y derivas**, selecciona X o Y para ver el período adoptado, el cortante basal, los perfiles de fuerza y deriva y la tabla por piso. Cada perfil mantiene la misma escala al cambiar de dirección. La tabla presenta derivas y demandas elásticas de primer orden y un valor estimado de Aₓ.

[**Resumen del proyecto**](respuesta-sismica.html#resumen-proyecto), [**Análisis de resultados**](respuesta-sismica.html#analisis-proyecto) e **Irregularidades** están disponibles en Sismo, Cargas y Concreto. El análisis interpreta el último cálculo y enlaza al eje o caso crítico de fuerzas, derivas, Q y segundo orden. Cargas destaca las combinaciones de la columna activa y Concreto añade el estado de la relación de capacidades del nudo. Inicio y Espectros permiten consultar la revisión del edificio activo en la misma pestaña. Esta consulta usa los datos del edificio guardado en la pestaña, con independencia de los datos del espectro que se esté editando.

[**Irregularidades**](respuesta-sismica.html#irregularidades) presenta los 13 tipos de las tablas A.3-6 y A.3-7. Evalúa la torsión con los extremos del diafragma del mismo caso y Aₓ = 1, el retroceso en una esquina rectangular del modelo, el área omitida en plantas con perímetro rectangular o con un solo retroceso rectangular, y las razones de peso sísmico entre pisos contiguos con la excepción de cubierta liviana. Para contornos más complejos, rigidez del diafragma, rigidez de piso y resistencia de piso, presenta la condición que requiere datos o verificación. Los controles de alineación, paralelismo y geometría en altura describen el pórtico idealizado. La revisión distingue criterios aplicables y complementarios conforme a A.3.3.6 y A.3.3.7. Los factores de diseño ingresados se conservan en el cálculo de R. [NSR-10 A.3](https://idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf#page=71) y [Decreto 092 de 2011](https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0092_2011.htm).

[**Estabilidad y P–Δ**](respuesta-sismica.html#estabilidad) presenta Qᵢ = PᵢΔcm/(Vᵢhpi) para cada dirección y signo de excentricidad, con una envolvente por el mayor Q de cada piso. Pᵢ incluye D + L nominales acumuladas desde el piso i hasta la cubierta y Vᵢ usa la fuerza sísmica sin reducir por R. Δcm es la deriva de primer orden en una misma vertical, la del centro de masa del piso i. Para Q ≤ 0,10 se muestra un factor de 1 y un desplazamiento adicional de 0. Para 0,10 < Q ≤ 0,30 se estiman el factor lateral 1/(1 − Q) y δP–Δ = δcm·Q/(1 − Q). Por encima de 0,30 se indica revisión adicional según A.6.2.3 y C.10.10. Los factores y desplazamientos adicionales forman parte de la comprobación de estabilidad. Las tablas de derivas y demandas del proyecto corresponden al pórtico de primer orden. [NSR-10 A.6.2.3](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf#page=86) y [Decreto 092 de 2011](https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0092_2011.htm).

[**Respuesta elástica de segundo orden**](respuesta-sismica.html#segundo-orden) compara el desplazamiento y la deriva del centro de masa con la misma fuerza sísmica sin dividir por R. Se resuelve (K + K<sub>g</sub>)u = F sobre el estado de axiales de primer orden de D + L uniformes y nominales. La rigidez geométrica de cada barra se integra en ambos planos de flexión con el axial interpolado entre extremos. La comparación mantiene las rigideces efectivas del proyecto y se detiene si la matriz tangente pierde su carácter positivo definido o el resultado supera la tolerancia de equilibrio. El alcance cubre la respuesta lateral elástica alrededor del estado gravitacional. La verificación de C.10.10 incluye combinaciones mayoradas, propiedades de rigidez y esbeltez de los miembros. [NSR-10 C.10.10](https://www.suin-juriscol.gov.co/imagenes/27/12/2021/1640636078782_3871-10684.pdf#page=382).

[**Análisis modal**](respuesta-sismica.html#analisis-modal) resuelve los modos elásticos con dos traslaciones y un giro por diafragma. Se condensan los grados de libertad sin masa y se conserva el acoplamiento entre las traslaciones y el giro debido al centro de masa. La tabla presenta todos los modos, sus períodos, las ordenadas del espectro general al 5 % y la participación efectiva por eje. La selección inicial alcanza al menos 90 % en X e Y. Los modos pueden animarse en isométrica y en los dos alzados.

El cortante modal basal usa el espectro con meseta a períodos cortos y combinación CQC al 5 %. La comparación usa el cortante de referencia calculado con el menor entre T₁ y CᵤTₐ y presenta los factores para alcanzar 80 % o 90 %. El alcance cubre traslación de base por eje y torsión inherente. Se señala cuando la planta presenta 2P o 3P, ya que A.5.2.1.2 prescribe diafragma flexible para esos casos. [NSR-10 A.5.2–A.5.4](https://idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf#page=80).

[**Fuerzas y derivas por análisis espectral**](respuesta-sismica.html#respuesta-espectral) utiliza el diafragma y el número de modos seleccionados. Recupera los desplazamientos por nudo, las fuerzas de inercia por nivel, el cortante acumulado y las acciones locales en ambos extremos de cada barra. Combina con CQC los efectos modales con signo. Para la deriva combina primero las diferencias de desplazamiento de cada vertical y después busca el máximo del piso. La tabla contrasta esta deriva con la del análisis estático FHE. El ajuste seleccionado se aplica a toda la respuesta del eje, con umbrales de referencia del 80 % y 90 % y con un factor mínimo de 1. En barras se presentan las magnitudes CQC por excitación y el SRSS ortogonal de referencia. El módulo considera torsión inherente y muestra las magnitudes elásticas antes de reducirlas por R. Las verificaciones de concreto del Título C usan las acciones concurrentes del análisis estático. [NSR-10 A.5.4.4–A.5.4.7](https://idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf#page=82).

[**Verificación de derivas**](respuesta-sismica.html#verificacion-derivas) compara la deriva espectral de primer orden del centro de masa respecto al 1,00 % de la altura de entrepiso en concreto. Combina por CQC las diferencias modales y ajusta por cortante basal. El diafragma flexible usa las traslaciones nodales ponderadas por masa. La opción de secciones fisuradas multiplica por 0,70 únicamente la deriva de comparación. Q utiliza la deriva del centro de masa ajustada, D + L nominal y el cortante FHE de A.4.3. Si Q > 0,10 se indica el requisito de P–Δ y si Q > 0,30 se indica inestabilidad potencial. Para diafragma rígido con irregularidad torsional, la deriva del centro de masa se muestra como referencia para la revisión vectorial de A.6.3.1.2. [NSR-10 A.6.2–A.6.4](https://idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf#page=86).

[**P–Δ en el análisis espectral**](respuesta-sismica.html#pdelta-espectral) calcula las compresiones de las barras bajo D + L uniformes y nominales en el mismo modelo rígido o flexible. Añade la rigidez geométrica con axiales interpolados entre los extremos de cada barra y recalcula el problema modal alrededor de este estado. La masa permanece igual. Cada respuesta usa su propio ajuste de cortante basal y conserva la cobertura mínima del 90 % en ambos ejes. La vista compara período, cortante y derivas ajustadas por piso con el primer orden y mantiene el aviso de Q > 0,30. Una rigidez tangente no definida positiva detiene la solución. La comparación representa un análisis elástico linealizado con precarga nominal y sus resultados se reportan por separado de las combinaciones de resistencia. [NSR-10 A.6.2.3](https://idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf#page=86).

[**Combinaciones con respuesta espectral**](cargas.html#combinaciones-espectrales) recibe el modelo, las rigideces y el número de modos de la pestaña actual. Recupera las acciones D y L en el mismo modelo de rigidez y verifica el equilibrio de reacciones. Para cada componente local y extremo de barra muestra el mínimo y el máximo de B.2.4-5 y B.2.4-7 con H = 0. E usa las componentes ortogonales ajustadas, combinadas por SRSS y divididas por el R de DMO o DES. B.2.4-5 evalúa los siete patrones de L con factor 1,0. El análisis es de primer orden con torsión inherente. Los extremos de cada intervalo son independientes; las verificaciones de interacción del Título C conservan las acciones concurrentes del análisis estático. [NSR-10 B.2.4.2](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/2titulo-b-nsr-100.pdf#page=12).

[**Comparación de diafragmas**](respuesta-sismica.html#diafragma-flexible) conserva el mismo pórtico y peso sísmico. El modelo flexible usa una membrana cuadrilateral de cuatro nudos por panel activo, con rigideces en el plano A₁₁, A₂₂, A₁₂ y A₆₆ en MN/m. Los ejes de la membrana coinciden con X e Y globales. La malla usa la geometría del piso tipo y deja libres los paneles omitidos. Las matrices de masa superficial y de vigas son consistentes para las traslaciones horizontales. Se conserva la distribución de masa de columnas por nivel y se verifica la igualdad de masa, centro e inercia en planta con el modelo rígido. La extracción modal por subespacio solo presenta modos convergidos con cobertura verificada de al menos 90 % en ambos ejes.

El ejemplo isotrópico usa un espesor hipotético de 60 mm y el módulo del concreto y el coeficiente de Poisson del proyecto. El espesor equivalente por volumen permanece como dato de peso propio. La comparación estudia la flexibilidad en el plano, sin rigidez de losa fuera del plano, masa vertical ni variación de secciones de losa entre niveles. La malla tiene un elemento por panel y los resultados de la comparación son de referencia. [Formulación de elementos de membrana](https://docs.oasys-software.com/structural/gsa/references-theory/element-stiffness/).

Desde los espectros se puede llevar el municipio del catálogo, el perfil de suelo y el grupo de uso a **Cargas** o a **Fuerzas y derivas**. **Ver espectros del sitio** hace el recorrido inverso. Las páginas del edificio recuperan el último proyecto calculado en la misma pestaña. Los proyectos completos también se guardan y abren con sus archivos JSON.

En **B · Cargas**, el desglose por piso muestra las cargas muertas y vivas ingresadas y los aportes que el modelo concentra en el peso sísmico. La carga muerta gravitacional incluye el peso completo de las columnas. El peso sísmico excluye la mitad inferior de los tramos de base e incorpora la fracción de carga viva seleccionada. La vista se actualiza al recalcular.

En **Pórtico de análisis**, la planta esquemática permite seleccionar una columna por sus ejes y el alzado permite seleccionar el piso del tramo. La selección se sincroniza con las listas y actualiza las combinaciones de la columna. El piso elegido también se usa en los esfuerzos de viga.

**Cargas de losa a vigas** muestra el área aferente en planta, el aporte por panel y las cargas lineales D y L a lo largo de la viga seleccionada. Comparte con el análisis del pórtico la idealización a 45° para paneles rectangulares. El ancho aferente de cada panel es `mín(x, ℓ − x, b⊥ / 2)`, con `x` desde el extremo inicial, `ℓ` entre ejes y `b⊥` perpendicular a la viga. D incluye el peso propio neto del tramo, descontando el espesor equivalente de losa en el ancho de viga. L corresponde al patrón con todos los paneles activos. La vista presenta cargas nominales del piso tipo.

**Reacciones, cortante y momento** usa las fuerzas de extremo obtenidas del pórtico continuo para la viga y el piso seleccionados. Se consulta D o L nominal por separado. Los diagramas integran la carga lineal por tramos con `dV/dx = −q` y `dM/dx = V`, y comprueban el cierre de equilibrio en el extremo opuesto. Rz positiva representa una acción ascendente del nudo sobre la viga. M positivo corresponde a tracción inferior.

**Combinaciones de carga de la viga** calcula `1,4D` y `1,2D + 1,6L` en la envolvente gravitacional. Las envolventes DMO y DES incluyen esas familias y agregan `1,2D + 1,0L + E` y `0,9D + E`, según B.2.4-1, B.2.4-2, B.2.4-5 y B.2.4-7 del [Decreto 092 de 2011](https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0092_2011.htm).

La vista usa los siete patrones discretos de L del pórtico y la misma superposición sísmica de columnas, con 100/30, signos y excentricidades accidentales ±5 % independientes. Las acciones sísmicas de la viga se recuperan del análisis elástico y se dividen por R del régimen elegido. La comprobación del tramo contrasta ambos extremos. Los valores corresponden a flexión vertical y cortante del pórtico de primer orden, con Aₓ = 1. El factor de L de B.2.4-5 se conserva en 1,0. Los vanos se numeran desde 1.

La envolvente presenta los extremos con signo, ubicación y caso. El detalle incluye los diagramas en la escala común del régimen, los factores, el patrón y, cuando corresponde, el signo de cada componente sísmica y su excentricidad. Las sustituciones muestran D, L y el efecto elástico dividido por R. El alcance cubre las cuatro familias indicadas y los patrones representados.

Desde la envolvente, **Verificar flexión en Concreto** abre la viga y el régimen elegidos, con el piso del proyecto compartido. **Flexión de vigas rectangulares** usa el ancho y el peralte del pórtico, f′c, fy y Es. El usuario define recubrimiento, estribo y una hilera de barras por cara. La comprobación compara los momentos mayorados entre ejes con φMn y muestra As mínimo general, εt y separación libre de C.7.6.1. La resistencia se calcula con N = 0, compatibilidad de deformaciones y bloque equivalente de [C.10](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=150), descontando el concreto desplazado por el acero en compresión. El armado de prueba del tramo se edita en la vista.

**Momentos resistentes en caras de nudo** registra el armado y su referencia por viga, piso y extremo. Cada cara admite una sección rectangular o un ala eficaz de losa con espesor real y ancho total ingresados según C.8.12. El modelo admite una hilera del mismo diámetro de barras desarrolladas de losa fuera del alma, con su centroide y los materiales del proyecto. Calcula Mnb y Mpr en ambos sentidos con N = 0, compatibilidad de deformaciones y φ = 1 para las resistencias reportadas. Mpr queda disponible si el acero de tracción considerado alcanza 1,25fy en ese sentido. El proyecto JSON y el estado de la pestaña conservan las caras. La vista de nudo muestra la procedencia por viga y admite un juego manual de respaldo ligado al nudo y piso registrados. [NSR-10, C.8.12](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=130) y [C.21](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=391).

**Refuerzo transversal del nudo DMO** verifica la profundidad cubierta por los estribos, el diámetro, la separación y el área mínima en ambas direcciones, con la disposición de columna confirmada dentro de la conexión. En el sistema sísmico primario aplica C.11-13 aunque lleguen vigas por los cuatro lados. La comprobación adicional de los estribos recibe el cortante mayorado con transferencia de momentos incluida y el peralte efectivo de cada eje. Emplea `Vc = 0`, `φ = 0,60` y el límite nominal de C.11.4.7.9 como criterio conservador. El proyecto activo y el JSON guardan estos datos por nudo y piso. [NSR-10, C.11.10](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=215) y [C.21.3.5.12](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=381).

**Cortante y confinamiento del nudo DES** revisa nudos monolíticos de concreto de peso normal, con sección rectangular de columna y vigas centradas. Calcula `Aj` por dirección, identifica las caras cubiertas al menos al 75 % por el alma de la viga y aplica `φVn = 0,85γ√(f′c)Aj`. La suma de fuerzas de viga para cada inversión se obtiene del acero desarrollado de las caras guardadas, incluido el de losa pertinente, con `1,25fyAs` y axial nulo. El usuario ingresa el cortante de columna concurrente del mecanismo y su fuente para obtener `Vj = |ΣF − Vcol|`. Los estribos se verifican aparte, con la disposición de la sección de columna confirmada en toda la altura del nudo y una separación ingresada. Se comparan `hx`, la separación y `Ash` en las dos direcciones. Las cuatro caras confinadas permiten la mitad de `Ash` requerido y hasta 150 mm de separación en la altura de viga. Los datos se guardan por nudo y piso. [NSR-10, C.21.7](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=396), [Decreto 092 de 2011](https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0092_2011.htm) y [NIST, figuras 5-6 y 5-7](https://nvlpubs.nist.gov/nistpubs/gcr/2016/NIST.GCR.16-917-40.pdf#page=20).

**Cortante de vigas rectangulares** comparte la selección y el armado de Flexión. Recupera |Vu| de B.2 entre caras de apoyo y muestra los máximos por zona. Para DMO compara el mecanismo con Mn y las combinaciones con 2E. Para DES usa Mpr y adopta Vc = 0 en las zonas confinadas como criterio conservador. El mecanismo integra las cargas distribuidas mayoradas en la luz libre y evalúa ambos sentidos de giro. Los momentos de las caras guardadas se trasladan a los campos correspondientes. Los campos restantes admiten datos de otra fuente. La comprobación usa concreto de peso normal sin axial ni torsión y estribos cerrados de dos ramas. Usa el menor d y el estribo de menor diámetro del tramo y de las caras guardadas. Presenta φVn, Av mínimo, separación límite y distancia al primer estribo. Las separaciones y la fluencia del acero transversal se editan en la vista. [NSR-10, C.11](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=185), [C.21](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=379) y [Decreto 092 de 2011](https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0092_2011.htm).

**B.3 · Cargas muertas** desglosa D superficial por componentes. Cada aporte se ingresa como carga conocida en kN/m² o se obtiene a partir de densidad y espesor, usando g = 9,8 m/s² según [B.3.2](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/2titulo-b-nsr-100.pdf#page=15). El selector incluye referencias de la tabla B.3.2-1. **Copiar total a D** traslada la suma al campo editable del pórtico. El proyecto JSON conserva la D aplicada. El desglose es editable en la vista actual y se reinicia al cargar un proyecto. Vigas y columnas se suman por separado y el espesor equivalente de losa sigue siendo una entrada independiente.

**B.4 · Cargas vivas** compara la L ingresada con los mínimos en kN/m² de las 32 ocupaciones de piso de la [tabla B.4.2.1-1](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/2titulo-b-nsr-100.pdf#page=21). **Copiar mínimo a L** modifica el campo editable, que se aplica uniformemente al pórtico al recalcular. La comparación corresponde al uso seleccionado. La carga adoptada debe cubrir la mayor carga prevista, y el modelo requiere tratamiento separado para cubiertas, cargas por zonas y reducciones.

1. Revisa el municipio, perfil de suelo, grupo de uso y cargas del proyecto.
2. Edita ejes, paneles omitidos, pisos, vigas, materiales y sección uniforme de columnas.
3. Selecciona una columna y un tramo. **Calcular edificio** actualiza el modelo y ambos niveles de disipación.
4. Consulta demanda concurrente, interacción biaxial, estribos, distribución sísmica y combinaciones.
5. Registra el armado de cada extremo y consulta columna fuerte–viga débil en el nudo superior de la columna elegida. Se evalúan ambas inversiones de momento por eje cuando todas las vigas que llegan en ese eje tienen `Mnb`.
6. Guarda un proyecto JSON para reproducir sus entradas. El CSV exporta todas las combinaciones de la columna y el piso elegidos.

Un cambio de entradas marca los resultados anteriores y bloquea su exportación hasta recalcular. Los archivos importados se validan antes de sustituir el proyecto. Las capacidades faltantes se conservan como pendientes; un axial fuera del intervalo resistente no produce un contorno biaxial ficticio.

En el CSV estructural, las excentricidades accidentales se expresan como fracción de la dimensión perpendicular: e de Ex / Ly y e de Ey / Lx. En combinaciones sin componente sísmica se exportan como cero. Los esfuerzos conservan sus signos y se expresan en kN y kN·m.

**Anclaje de vigas en nudos DES** usa los diámetros de la cara guardada y admite un detalle distinto para las barras superiores e inferiores. Para ganchos estándar de 90° verifica longitud de desarrollo, diámetro interior y extensión recta. Para barras rectas que terminan, aplica el multiplicador por espesor de vaciado y el aumento de 1,60 a la porción requerida fuera del núcleo. Para barras pasantes compara la dimensión paralela de la columna con 20dᵦ. El alcance es el alma de vigas de concreto de peso normal con barras corrugadas individuales sin epóxico. La posición se confirma con el detalle constructivo. Los datos se guardan por viga, piso y cara, con reconfirmación al cambiar las propiedades del cálculo o el armado. [NSR-10, C.21.7.2](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=396), [C.21.7.5](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=398) y [C.7](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=103).

**Desarrollo en compresión y traslapos** amplía el anclaje DES con la longitud recta embebida de C.12.3, sin reducciones y sin contar el doblez. El traslapo clase B de barras en contacto de igual diámetro usa C.12.2.2 «otros casos» y C.12.15.1. El intervalo se mide dentro de la luz libre desde la cara seleccionada. En DMO se verifica que el traslapo quede fuera de los nudos. En DES se aplican las bandas de 2h, la condición de ausencia de fluencia por flexión y los controles de confinamiento y separación. Los registros se conservan por viga, piso, cara, capa y régimen. [NSR-10, C.12.2](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=230), [C.12.3](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=233), [C.12.15](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=252), [C.21.3.4.5](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=378) y [C.21.5.2.3](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=385).

**Empalmes de columnas** revisa un intervalo por columna, piso y régimen. Usa el diámetro longitudinal y la altura libre del modelo para barras verticales individuales en contacto, del mismo diámetro, sin epóxico y en concreto de peso normal. La opción de tracción usa clase B y C.12.2.2 «otros casos». En DMO, el cálculo en compresión sin descuentos por confinamiento se habilita con una comprobación externa de los esfuerzos de las barras en todo el traslapo bajo las combinaciones mayoradas aplicables. En DES, la longitud se calcula a tracción y el intervalo completo debe quedar dentro de la mitad central de la altura libre. Se contrasta la separación vertical de estribos ingresada con el límite sísmico y la separación transversal de ramas del modelo con 350 mm. La configuración y continuidad del confinamiento se declaran a partir del detalle. El alcance geométrico es el intervalo y la disposición de estribos de la sección base. El registro se conserva en el proyecto, con reconfirmación si cambian las entradas del modelo. [NSR-10 C.12.16–17](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=255), [C.21.6.3–4](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=391) y [Decreto 092 de 2011, C.21.6.3.3](https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0092_2011.htm).

### Visores 3D

El edificio completo permite **girar, acercar, desplazar y seleccionar una columna y un piso con un clic**. La selección actualiza el tramo analizado y su resaltado. El control **Losas** facilita ver el pórtico interior. La planta SVG conserva la lectura de ejes y paneles.

La columna se representa en escala geométrica a partir de b, h, tramo libre, recubrimiento, diámetros, posiciones de barras, ramas y niveles de estribos del régimen DMO/DES seleccionado. Permite mostrar concreto sólido, transparente, abierto mediante un corte longitudinal u oculto. Las barras y los estribos se pueden ocultar por separado. La textura de concreto y el corrugado son ilustrativos; el corte es una herramienta de inspección, no una abertura del elemento.

El refuerzo transversal utiliza barras continuas con dobleces redondeados y ganchos de 135°, con extensión ≥ máx.(6dₜ, 75 mm), según C.7.1.4. El diámetro interior mínimo de doblado sigue C.7.2.2: 4dₜ para estribos No. 3 a No. 5 y 6dₜ para No. 6 a No. 8. La geometría también permite alojar la barra longitudinal abrazada. Las posiciones de las barras de esquina se ajustan a esos dobleces y se comparten entre cálculo, sección SVG y modelo 3D; el área de acero se conserva. Los cierres y ganchos suplementarios alternan entre niveles y se separan en altura para representar su montaje.

La disposición implementada es un cerco perimetral con ganchos suplementarios apoyados en barras longitudinales: ramas X ≤ ny y ramas Y ≤ nx. Se rechazan disposiciones que no alojan los dobleces y extensiones dentro del recubrimiento. La geometría representa el armado base. Las interferencias de montaje, la separación libre entre parejas empalmadas y el apoyo lateral de cada barra requieren revisar el detalle del traslapo.

Las láminas de sección y alzado incluyen ejes, cotas de dimensiones, recubrimiento y longitud de confinamiento, unidades y llamadas del refuerzo. El ancho del alzado se amplifica para facilitar su lectura. Las claves breves explican los resultados en cada sección de la aplicación; las fórmulas y los valores se distinguen del texto auxiliar.

- Ratón: arrastrar gira; rueda acerca; botón derecho y arrastre desplazan.
- Táctil: un dedo gira; dos dedos permiten acercar y desplazar.
- Teclado, con el visor enfocado: flechas giran; `+` y `−` cambian el acercamiento; `Inicio` encuadra.
- Los botones de giro, zoom y encuadre ofrecen controles alternativos.

Se requiere **WebGL 2**. Si no está disponible, se conservan los esquemas SVG y el cálculo numérico. El renderizado se actualiza al interactuar o cambiar datos; no hay un bucle continuo de animación. Se liberan los recursos al sustituir geometrías y cerrar la página.

La biblioteca [Three.js](https://threejs.org/) **0.187.0** y OrbitControls se sirven desde `assets/vendor/three/`, con su licencia MIT. No se cargan desde una CDN. Las copias publicadas se verifican byte por byte contra la dependencia fijada en `package-lock.json` mediante `npm run check`. `npm run vendor:sync` las reproduce desde `node_modules` después de `npm ci`. La dependencia se utiliza para visualización y no interviene en los cálculos estructurales.

### Caso inicial de Santa Marta

| Entrada                        | Valor                                                        |
| ------------------------------ | ------------------------------------------------------------ |
| Municipio                      | Santa Marta, Magdalena · 47001 · Aa = 0,15; Av = 0,10        |
| Perfil / grupo de uso del caso | C / I, sujetos a confirmación del proyecto                   |
| Elevación                      | 12 pisos de 2,80 m                                           |
| Ejes X                         | 0; 7; 15; 22; 28 m                                           |
| Ejes Y                         | 0; 7,5; 15; 21,5 m                                           |
| Panel omitido                  | Primer vano X, tercera fila Y                                |
| Planta resultante              | 556,50 m²; 19 columnas y 29 tramos de viga por piso          |
| D / L superficiales            | 6,3281646655 / 5,00 kN/m²                                    |
| Vigas / losa equivalente       | 0,30 × 0,50 m / 0,12181818 m                                 |
| f′c / fy / fyt / γ concreto    | 21 / 420 / 420 MPa / 24 kN/m³                                |
| Sección inicial                | 400 × 400 mm; 8 barras No. 6; recubrimiento al estribo 40 mm |
| Coeficientes iniciales         | φa = 1; φp = 0,9; φr = 1; R0 DMO = 5; R0 DES = 7             |

La sección inicial se conserva para estudiar el caso y **resulta insuficiente**. No es una sección diseñada ni una recomendación de construcción. El refuerzo, las confirmaciones de hipótesis y las capacidades de vigas son datos editables o pendientes según corresponda. La transferencia de cargas a 45°, las rigideces efectivas y la idealización de apoyos/diafragma deben justificarse para el edificio real.

### Método y comprobaciones implementadas

- Pórtico espacial de barras Euler–Bernoulli; seis grados de libertad por nudo antes de imponer diafragmas rígidos en planta y empotramientos de base. Solución por Cholesky, con límites de tamaño y rechazo de matrices singulares.
- Rigidez Ec = 4700√f′c (MPa), G = Ec/[2(1+ν)], factores efectivos de flexión editables. La rigidez torsional de cada barra usa el mismo factor de su sección.
- Cargas superficiales a las vigas mediante áreas tributarias a 45° y cargas consistentes. Peso propio de vigas descontando la losa equivalente y peso de columnas. Se comprueba el equilibrio gravitacional por reacciones.
- El peso sísmico se concentra por niveles; cada segmento de columna aporta la mitad a cada extremo. La mitad adyacente a la base fija no se incorpora a la masa elevada.
- Fuerza horizontal equivalente (FHE): estimación estática de T mediante Rayleigh, límite Cu·Ta, distribución por Wi·hi^k, torsión inherente del modelo y excentricidad accidental ±5 %. Es una estimación de período, **no un análisis modal**. La comprobación de elegibilidad FHE es parcial y no sustituye revisar A.3.4.2 para el caso específico.
- Combinaciones de resistencia implementadas: 1,4D; 1,2D+1,6L; 1,2D+L±E; 0,9D±E. E combina 100/30 con signos y excentricidades independientes. Se evalúan ambos extremos de columna y siete patrones discretos de L: uniforme, alternados por paneles X/Y y pisos. Solo E se divide por R = φaφpφrR0.
- Sección rectangular con barras simétricas perimetrales: compatibilidad de deformaciones, εcu = 0,003, bloque equivalente, fluencia del acero, concreto desplazado por barras y φ según deformación de tracción. Superficie biaxial con 96 orientaciones y discretización de profundidad del eje neutro; corte al Pu concurrente y comprobación radial de momentos. Límite axial de columna con estribos: 0,75·0,65·Po (C.10.3.6.2).
- Detallado DMO/DES: cuantía, geometría, separación libre, recubrimiento interior base, diámetro de estribos, confinamiento y espaciamientos. Los resultados distinguen el espaciamiento geométrico del límite por área de refuerzo transversal.
- Cortante por capacidad: momentos nominales DMO y probables DES con 1,25fy; alternativa Ω0E donde corresponde. Resistencia conservadora con **Vc = 0, φ = 0,60** y el mayor espaciamiento editado. Si existen axiales fuera del intervalo resistente, Ve permanece pendiente.
- Columna fuerte–viga débil: ΣMnc ≥ 1,2ΣMnb en cada dirección, usando axiales concurrentes de las columnas y la reversión más exigente de capacidades nominales de las vigas en sus caras.

### Diagramas de interacción

La sección dispone de diagramas **P–Mx y P–My** independientes. Cada gráfico distingue la resistencia nominal `Pn–Mn`, la resistencia de diseño `φPn–φMn` y las proyecciones de las combinaciones concurrentes del régimen seleccionado. Los momentos se muestran en magnitud, dado el armado simétrico; los signos se conservan en el cálculo y en el corte biaxial. Las curvas de ambos ejes pueden coincidir en secciones cuadradas con el mismo armado por dirección.

La ventana completa conserva todas las demandas. La ventana de detalle encuadra la resistencia e identifica cuántos puntos quedan fuera de ella. Seleccionar una combinación destaca sus proyecciones y actualiza el corte biaxial a su `Pu`. El corte Mx–My mantiene la misma escala en ambos ejes. La exploración de otro axial no superpone demandas con un `Pu` diferente; un axial fuera del intervalo resistente no genera un contorno ficticio.

P–Mx y P–My comparten las escalas de momento y axial dentro de cada ventana. Una línea discontinua señala el límite axial de diseño. La lectura de la combinación indica cuándo el axial excede por sí solo el intervalo resistente.

El límite para columnas con estribos es **φPn,max = 0,75·0,65·P₀**, según C.10.3.6.2, con `P₀ = [0,85f′c(Ag−As)+fyAs]/1000` en kN para entradas MPa/mm. La versión 0.5.1 corrige el coeficiente 0,80 usado en 0.5.0. Para la sección inicial, `P₀ = 3.769,6848 kN` y `φPn,max = 1.837,72134 kN`. El corte de la curva se obtiene por intersección con ese límite, sin trasladar puntos de mayor axial a una ordenada inferior. Los extremos de tracción y compresión puras tienen momento nulo.

La tabla de estados muestra valores nominales y φ para cada eje. Las etiquetas y las tablas se redondean para facilitar la lectura; los cálculos y las comprobaciones conservan la precisión interna. Los cambios de pendiente de la curva de diseño responden al estado de deformación y a la variación de φ. Las comprobaciones uniaxiales por separado no reemplazan la verificación biaxial.

### Condiciones y alcance del análisis

Las demandas y las verificaciones de concreto usan el pórtico de **primer orden con diafragma rígido**. La página de sismo incluye la amplificación aproximada de A.6 y la comparación elástica con rigidez geométrica bajo D + L nominales. El alcance excluye el análisis de segundo orden de las combinaciones de resistencia, esbeltez local, evaluación completa de irregularidades y restricciones del sistema según amenaza/uso/altura, exposición y durabilidad, apoyo lateral de barras, empalmes mecánicos y soldados, anclaje de barras de losa, tamaño de agregado, detallado completo de vigas, diseño de losas y cimentaciones. La revisión cubre los controles de nudos DMO/DES, el desarrollo de las barras del alma en nudos DES y los traslapos en contacto de vigas según los alcances descritos.

La sección es uniforme en todo el edificio. El pórtico estático usa secciones uniformes y bases empotradas. Las familias de carga implementadas no incluyen viento, nieve, presión de suelo, fluidos o cargas especiales de cubierta. Estas cargas y otros elementos solo quedan representados si están debidamente incorporados a las entradas aplicables. Los siete patrones de carga viva no agotan todas las distribuciones posibles.

Referencias principales: títulos A, B y [C de la NSR-10](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf); [Decreto 092 de 2011](https://normas.cra.gov.co/gestor/docs/decreto_0092_2011.htm) y [Decreto 340 de 2012](https://normas.cra.gov.co/gestor/docs/decreto_0340_2012.htm). Se revisaron también las modificaciones de los decretos 945 de 2017 y 1711 de 2021 para delimitar el alcance. La interfaz identifica las referencias de cada comprobación implementada; una comprobación satisfecha no implica cumplimiento global del edificio.

## Zapatas aisladas

[Zapatas aisladas](zapatas.html) verifica una base rectangular con columna interior y cargas concurrentes. El ejemplo de clase compara el contacto de una base de 3,30 m con las solicitaciones de servicio y mayoradas de los apuntes. La presión admisible neta del ejemplo es 198,4 kPa y las presiones se reproducen con los pesos adicionales en cero. El espesor y el armado iniciales se pueden editar.

El cálculo integra una presión lineal sobre la zona comprimida y verifica el equilibrio en ambos ejes. La tabla muestra las cuatro presiones de esquina y el índice del núcleo para cada combinación. Para el caso mayorado seleccionado se muestran las franjas de corte, su presión media integrada y los tres límites de punzonamiento. En flexión se revisan la parrilla inferior controlada por tracción, el acero mínimo, la distribución de la dirección corta, el espaciamiento y el desarrollo recto. La verificación de aplastamiento en la zapata aplica el área confinante de C.10.14. La transferencia en la interfaz requiere comprobar también el concreto de la columna y el detalle de las barras. [NSR-10 · C.15](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=299) · [NSR-10 · H.4](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/8titulo-h-nsr-100.pdf#page=19).

El tanteo de base cuadrada busca el lado mínimo que satisface contacto completo y presión admisible en servicio. El visor 3D muestra el concreto y las dos capas de la parrilla con el recubrimiento y los diámetros calculados.

Los casos pueden ingresarse manualmente, incluidos los de MIDAS. La importación desde el proyecto activo obtiene acciones concurrentes de la base para D + L y las combinaciones gravitacionales implementadas en el pórtico. El signo de My se convierte a la convención de presión local. El usuario indica los datos geotécnicos, las combinaciones de sismo aplicables y el peso adicional de cada caso.

## Pilas con campana

[Pilas con campana](pilas.html) predimensiona la punta circular con carga axial centrada y cero aporte de fricción lateral. La geometría admite fuste macizo o hueco, campana maciza y carga axial de servicio ajustable. El ejemplo N7 utiliza 200 kPa como hipótesis académica de sensibilidad. La aplicación muestra la relación entre capacidad de punta y diámetro, las dimensiones con el criterio docente de altura y el volumen. El modelo 3D incluye una vista exterior y un corte radial.

Los límites de compresión del fuste se evalúan con los componentes D, L y E ingresados según C.15.11.3. La tabla C.15.11-1 aporta la cuantía, el número mínimo de barras, la longitud de armado y el refuerzo transversal mínimo de referencia. La resistencia local de la campana, la respuesta lateral, el asentamiento y el detalle del dado requieren las acciones y recomendaciones del estudio geotécnico. [NSR-10 · C.15.11](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf#page=306) · [NSR-10 · H.4.4](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/8titulo-h-nsr-100.pdf#page=20).

## Guía de uso

La página [**Ayuda**](ayuda.html) se abre desde la barra superior. Incluye un recorrido para revisar columnas, leer los diagramas de interacción y comprobar cortante, confinamiento y nudos. El ejemplo de Santa Marta desarrolla el límite axial a mano. También hay guías de cargas y combinaciones, vigas y nudos, y respuesta sísmica.

1. **Define el sitio.** Selecciona departamento y municipio. Se cargan `Aa` y `Av`. En **Ingreso manual**, introduce el sitio, sus parámetros y la fuente.
2. **Define las condiciones.** Selecciona perfil de suelo y grupo de uso. Se calculan `Fa`, `Fv` e `I`.
3. **Explora los espectros.** Selecciona un período desde la gráfica, el deslizador o el campo numérico. Consulta sus tres ordenadas y la sustitución numérica.
4. **Conserva el trabajo.** Usa **Guardar caso**, **Abrir caso** o **Datos CSV** en la barra destacada. Cada gráfica tiene su propia descarga SVG.

El ejemplo inicial corresponde a **Medellín, perfil D y grupo I**. Es un caso editable de demostración.

En **Configuración del espectro** puedes modificar el período máximo, el paso de la tabla y el tramo inicial para modos superiores. Esta última opción corresponde exclusivamente a modos distintos del fundamental de la dirección analizada.

### Apariencia

El primer acceso respeta la preferencia del sistema. El control de la cabecera permite cambiar de modo y recordar la elección en el almacenamiento local. Si el navegador restringe ese almacenamiento, el cambio sigue funcionando durante la sesión. Cambiar el tema no modifica las entradas ni los resultados.

### Archivos

| Formato | Contenido                                 | Uso                                               |
| ------- | ----------------------------------------- | ------------------------------------------------- |
| JSON    | Entradas, unidades y período seleccionado | Reabrir el caso y recalcularlo                    |
| CSV     | Ordenadas, parámetros, sitio y fuente     | Analizar los resultados en una hoja de cálculo    |
| SVG     | Gráfica vectorial en el tema seleccionado | Insertar o editar la figura sin perder resolución |

Los casos de la versión interna 0.1 siguen siendo compatibles. La versión del formato JSON se mantiene en `1`, independientemente de la versión de la aplicación. Los archivos se validan antes de modificar las entradas actuales.

El CSV utiliza punto y coma como separador y punto decimal. Sus unidades son `s`, `g`, `m/s` y `m`, aunque se seleccione otra unidad de visualización. Los campos de texto protegen frente a prefijos de fórmula de hojas de cálculo.

### Animación del oscilador

El esquema oscila automáticamente de izquierda a derecha con un período visual asociado a `T`. **Pausar animación** y **Reproducir animación** permiten controlar el movimiento. Cambiar el período actualiza la oscilación; los cambios de tema y de unidades no la reinician.

La posición ilustrativa sigue `u(t) = A sen(2πt/T)`, con amplitud gráfica fija y sin escala física. No es una integración del movimiento sísmico ni una respuesta temporal derivada del espectro. Las curvas normativas y sus valores se calculan de forma independiente.

Para `T < 0,4 s` se utiliza un período visual mínimo de `0,4 s` y se indica explícitamente que el movimiento está ralentizado. En `T = 0`, el límite rígido permanece centrado. Al ocultar la pestaña se suspende el movimiento. Si el navegador solicita movimiento reducido, la animación inicia en pausa; el usuario puede reproducirla explícitamente.

## Fundamento normativo

Fuente: **[NSR-10, Título A, publicado por el IDRD](https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf)**.

| Componente                                          | Referencia                          |
| --------------------------------------------------- | ----------------------------------- |
| `Aa`, `Av` y amenaza municipal                      | Apéndice A-4, páginas A-153 a A-174 |
| Factores de sitio `Fa` y `Fv`                       | Tablas A.2.4-3 y A.2.4-4            |
| Coeficiente de importancia `I`                      | Tabla A.2.5-1                       |
| Pseudoaceleración, pseudovelocidad y desplazamiento | A.2.6.1, A.2.6.2 y A.2.6.3          |

Se conservan las expresiones y coeficientes de las ecuaciones A.2.6-1 a A.2.6-15, para **5 % del amortiguamiento crítico**, sin reducción por `R`. `Fa` se interpola por `Aa` y `Fv` por `Av`; se aplican las columnas extremas fuera de los intervalos intermedios de las tablas.

Cada espectro se evalúa por separado. Los coeficientes redondeados producen pequeños saltos en `Sv` y `Sd` en `TC`; no se fuerza continuidad ni identidad algebraica exacta entre curvas. Se usa la rama izquierda en `TC` y `TL`. En `T = 0` se evalúan los límites finitos de la rama inicial.

`Sa` se expresa como fracción de `g`; su conversión a `m/s²` utiliza `g = 9,80665 m/s²`. `Sv` se expresa en `m/s` y `Sd` en `m`.

### Cobertura y alcance

El catálogo contiene **1.117 localidades únicas** de 32 departamentos y Bogotá, D. C. Los nombres y códigos corresponden al documento normativo y no a una actualización administrativa. Bogotá aparece dos veces con idénticos parámetros; se conserva una entrada y se registran ambas páginas de origen.

Las localidades ausentes pueden utilizar ingreso manual con una fuente documentada. No se atribuyen parámetros por proximidad.

Los perfiles F y los sitios con microzonificación o estudio particular aplicable requieren sus propios espectros. En esos casos se detiene el cálculo general. La aplicación implementa las curvas generales de A.2.6; no genera espectros particulares ni reemplaza estudios de sitio.

El oscilador es conceptual y sin escala. Su movimiento ilustra el período seleccionado y no representa un edificio calculado ni la historia temporal de un sismo.

### Trazabilidad

Cada registro incluye código, parámetros y página de origen. La extracción compara `pypdf` y `pdfplumber`, verifica códigos y amenaza, y deduplica únicamente registros idénticos.

SHA-256 del PDF de 186 páginas utilizado:

```text
8a266a10938bbd91001cf1220d1c3503b0b7eecfa23f6d38a1bbc8685cda565f
```

## Desarrollo local

Para utilizar ambos módulos, sirve la carpeta mediante HTTP. El módulo estructural puede ser bloqueado por el navegador si se abre con `file://`:

```sh
python -m http.server 8765 --bind 127.0.0.1
```

Abrir [localhost:8765](http://127.0.0.1:8765/).

Las herramientas de desarrollo requieren **Node.js 22 o posterior** y npm. Las dependencias de desarrollo no se cargan en la aplicación publicada.

```sh
npm ci --ignore-scripts
npm test
npm run check
npm run format:check
```

Para aplicar el formato uniforme:

```sh
npm run format
```

La verificación continua ejecuta las pruebas, las comprobaciones de integridad y el formato en cada actualización y solicitud de cambios.

### Organización

```text
index.html                  Portada e índice normativo
espectros.html               Interfaz y fundamento de espectros
respuesta-sismica.html       Fuerzas sísmicas y derivas del edificio
cargas.html                  Cargas gravitacionales y combinaciones
estructura.html             Edificio y columnas DMO/DES
ayuda.html                   Guías de cálculo y lectura de resultados
assets/theme.js             Preferencia y cambio de tema
assets/engine.js            Motor numérico NSR-10
assets/charts.js            Gráficas, selección y exportación SVG
assets/oscillator.js        Animación ilustrativa y control de movimiento
assets/cases.js             Validación de casos y celdas CSV
assets/app.js               Coordinación de la interfaz
assets/style.css            Diseño adaptable y ambos modos
assets/project.js           Esquema validado y geometría del proyecto
assets/dead-loads.js        Composición de carga muerta superficial
assets/frame.js             Pórtico 3D, cargas, solución y equilibrio
assets/modal.js             Modos con diafragma rígido y combinación CQC
assets/diaphragm.js         Membranas, masa distribuida y modos del diafragma flexible
assets/spectral-response.js Respuesta espectral por piso y por barra
assets/spectral-checks.js   Derivas de A.6 y envolventes espectrales de B.2.4
assets/reinforcement.js     Geometría compartida de barras, estribos y ganchos
assets/section.js           Compatibilidad, interacción y detallado
assets/building.js          FHE, combinaciones y comparación DMO/DES
assets/structure-worker.js  Cálculo estructural fuera del hilo de interfaz
assets/structure-ui.js      Entradas, proyectos y resultados estructurales
assets/structure-view.js    Modelos y gráficas SVG estructurales
assets/structure-3d.js      Visores WebGL interactivos y selección de elementos
assets/vendor/three/        Biblioteca gráfica local y licencia MIT
assets/structure.css        Interfaz adaptable del módulo estructural
data/municipios.js          Catálogo normativo con trazabilidad
tests/                      Pruebas numéricas y de casos
tools/check_source.cjs      Integridad de HTML, recursos y sintaxis
tools/extract_catalog.py    Extracción reproducible del catálogo
tools/sync_vendor.cjs       Copia y verificación de la biblioteca gráfica
```

Para regenerar el catálogo, con Python, `pypdf` y `pdfplumber`:

```sh
python tools/extract_catalog.py ruta/al/titulo-a-nsr-100.pdf
```

El archivo generado se mantiene fuera del formateador para conservar su reproducibilidad.

### Validación

Las pruebas incluyen espectros y catálogo completo, compatibilidad de casos anteriores, oscilador, soluciones analíticas de barra/ménsula, equilibrio de cargas consistentes y reacciones globales, capacidad axial independiente, deformaciones y φ, flexión biaxial y convergencia angular, combinaciones y conservación de cargas gravitacionales entre DMO/DES, y regresiones de espaciamientos. La geometría de refuerzo se contrasta con radios mínimos, extensiones de ganchos, recubrimiento, ajuste de esquinas, simetría y profundidad efectiva. La revisión de navegador cubre importación/exportación, datos inválidos, actualización del modelo, temas y vistas móviles.

La versión 0.7.0 incluye 101 pruebas automatizadas. Para Santa Marta se contrastaron con un cálculo matricial independiente los períodos, la masa modal, el cortante combinado, las derivas y las acciones en extremos seleccionados, incluidas las del análisis linealizado con P–Δ. Con la membrana ilustrativa y siete modos, el primer período cambia de 4,158 a 5,172 s y la deriva máxima ajustada del centro de masa en Y cambia de 2,814 % a 4,635 % en el piso 3. Los pisos 2 a 4 conservan la indicación de inestabilidad potencial. El contraste con MIDAS descrito a continuación corresponde a los casos estáticos de primer orden.

### Contraste con MIDAS GEN NX

El caso de Santa Marta se contrastó con un pórtico de 12 niveles, 247 nudos y 576 barras, con los mismos empotramientos, diafragmas, secciones y rigideces efectivas. Se ejecutaron 14 casos estáticos: carga muerta, siete patrones de carga viva, cuatro casos sísmicos con excentricidad accidental y dos casos para reconstruir los períodos de Rayleigh. El contraste independiente de las fuerzas por piso reprodujo un cortante basal de 5.645,39 kN en X y en Y.

La diferencia máxima de períodos fue 2,01 × 10⁻⁷ s. En la columna 4B y la viga 4A–4B se compararon 2.016 componentes en los 12 pisos, con diferencias inferiores a 0,0011 kN·m en momentos y 0,0007 kN en fuerzas. Para el primer piso se reconstruyeron las 264 combinaciones por régimen a partir de los resultados básicos de MIDAS, incluidos ambos extremos. Las derivas del caso base fueron 3,386 % en X y 4,036 % en Y. El contraste de resistencias y detallado del Título C se realizó con casos analíticos y de equilibrio.

### Flujo de Git y GitHub

1. Parte de `main` actualizado y crea una rama `feat/...`, `fix/...` o `docs/...`.
2. Conserva commits pequeños y coherentes con mensajes Conventional Commits; separa motor, interfaz y documentación cuando facilite la revisión.
3. Antes de cada commit, revisa estado, archivos preparados y diff. Excluye credenciales, datos privados, rutas locales, libros fuente, capturas y archivos de prueba temporales.
4. Ejecuta las pruebas, integridad y formato; comprueba visualmente los cambios de interfaz.
5. Abre un pull request a `main`, documenta comportamiento, alcance y validación. Integra después de revisar el diff y los checks.
6. Verifica el commit remoto, las acciones y el sitio publicado. No uses force push ni reescribas historial público sin autorización.

El flujo de checks tiene permisos de lectura y acciones fijadas por SHA. Se ejecuta en pull requests y en actualizaciones de `main`, `feat/**` y `fix/**`. La plantilla de PR recoge cambios, validación y alcance. Las reglas efectivas de protección de ramas se administran en GitHub y no quedan activadas por este documento.

## Publicación

Sitio desplegado: **[yojemr.github.io/Espectra-NSR10](https://yojemr.github.io/Espectra-NSR10/)**.

GitHub Pages publica la raíz de `main`. El archivo `.nojekyll` permite servir directamente los recursos y las rutas internas son relativas. Cada cambio en `main` genera un nuevo despliegue, cuyo estado se consulta en **Actions → pages build and deployment**.

El cálculo y los archivos de casos/proyectos se procesan en el navegador. No se envían a un servicio de cálculo. La preferencia de tema se conserva localmente cuando está permitido. No se necesita un despliegue adicional para el modelo estructural.
