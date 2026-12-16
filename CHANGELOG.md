# Historial de cambios

## 0.7.1 — 2026-12-16

- Diseño de zapatas aisladas con tanteo de base cuadrada, presiones por combinación, punzonamiento biaxial, cortante por cara, flexión y desarrollo de la parrilla.
- Predimensionamiento de pilas con campana a compresión centrada por punta, con fuste macizo o hueco, sensibilidad geotécnica y comprobaciones básicas de compresión y refuerzo mínimo.
- Visores 3D interactivos para la parrilla de la zapata y el corte radial de la pila. Acceso desde C · Concreto y Ayuda.
- 109 pruebas automatizadas y contraste de la zapata N7 de Santa Marta con los 15 escenarios del informe de cimentaciones.

## 0.7.0 — 2026-12-11

- Navegación por capítulo, guía de Ayuda y resúmenes del proyecto con claves de lectura y revisión de irregularidades en planta y altura.
- Estabilidad estática de entrepiso mediante Q y comparación de primer y segundo orden con rigidez geométrica bajo D + L nominales.
- Análisis modal con animación, masa participante, combinación CQC y ajuste de cortante basal. Comparación de diafragmas rígido y flexible con rigidez de membrana editable.
- Respuesta espectral por piso y por barra. Verificación de derivas del centro de masa, aviso de estabilidad y comparación modal con P–Δ.
- Envolventes espectrales por componente para B.2.4-5 y B.2.4-7, con siete patrones de carga viva y selección DMO/DES.
- 101 pruebas automatizadas, contraste matricial independiente y verificación en navegador de los recorridos de sismo, cargas y ayuda.

## 0.6.0 — 2026-12-04

- Portada de la herramienta con mapa colombiano de amenaza sísmica, capítulos navegables y estilos por título. Secciones independientes para sismo, cargas y concreto con el proyecto activo compartido.
- Desglose de cargas muertas, consulta de cargas vivas por uso y distribución de cargas tributarias a vigas. Envolventes y casos concurrentes con siete patrones de carga viva.
- Verificaciones de flexión y cortante de vigas, armado por cara del nudo y resistencias nominales y probables. Comprobaciones de nudos DMO y DES, anclajes de vigas y traslapos de vigas y columnas.
- Selección gráfica del pórtico, la columna y el piso, con vistas 2D y 3D y proyectos exportables.
- Contraste del pórtico de primer orden de Santa Marta con 14 casos estáticos en MIDAS GEN NX, controles analíticos de concreto y recorridos de navegador.

## 0.5.1 — 2026-11-12

- Diagramas P–Mx y P–My con resistencia nominal, resistencia de diseño y demandas de todas las combinaciones; selección de combinación y ventana de resistencia.
- Límite axial corregido a 0,75φP₀ para columnas con estribos, según C.10.3.6.2. El límite del caso inicial cambia de 1.960,24 a 1.837,72 kN; P₀ nominal y las cargas actuantes se conservan.
- Intersección del contorno con el límite axial y extremos exactos de compresión y tracción puras.
- Corte biaxial con igual escala en ambos ejes, axial editable para exploración y demandas superpuestas únicamente al mismo axial.
- Tabla de estados nominales y φ por eje; comprobación independiente de fuerzas y momentos mediante equilibrio rectangular.
- Recursos y dependencias del Web Worker identificados por versión para actualizar los cálculos publicados.

## 0.5.0 — 2026-11-12

- Módulo de edificio y columnas integrado con los espectros, partiendo de la planta del proyecto de Santa Marta.
- Modelo 3D de pórticos, cargas consistentes, comprobación de equilibrio, FHE y comparación DMO/DES con combinaciones concurrentes.
- Sección rectangular, interacción biaxial por compatibilidad, esquemas de refuerzo y comprobaciones preliminares de confinamiento y cortante.
- Columna fuerte–viga débil con capacidades nominales de vigas ingresadas y documentadas por el usuario.
- Proyectos JSON validados, exportación CSV, resultados anteriores identificados al editar y cálculo en Web Worker.
- Vistas 3D/planta, selección de columna/piso, temas y adaptación móvil; enlace al espectro del sitio seleccionado.
- Visores 3D interactivos con giro, desplazamiento, acercamiento y encuadre. Selección de columna/piso sobre el edificio y concreto sólido, transparente, en corte u oculto en el detalle de refuerzo.
- Three.js local con versión fija, licencia y verificación reproducible; cálculo independiente del visor y alternativa SVG cuando WebGL 2 no está disponible.
- Pruebas analíticas, de equilibrio y de regresión; límites explícitos de primer orden y verificaciones pendientes.
- Desarrollo en rama, plantilla de PR, checks en ramas de trabajo y documentación del flujo de contribución.
- Tablas de comprobaciones y fuerzas completas, unidades explícitas y metadatos de excentricidad diferenciados de los casos de solo gravedad.
- Estribos continuos con dobleces y ganchos de 135°; posiciones de barras compartidas por cálculo y visores, con ajuste de esquinas al radio interior.
- Láminas de planta, sección y alzado con cotas y ejes; claves de lectura en los dos módulos y jerarquía tipográfica para distinguir resultados de ayuda funcional.

## 0.4.0 — 2026-10-18

- Agrega un botón visible para abrir el repositorio de GitHub desde la página.
- Acredita a Juan Esteban Maya Rodriguez como autor en el README.

## 0.3.0 — 2026-10-18

- Sustituye la deformación fija del esquema por una oscilación continua asociada al período seleccionado.
- Incorpora controles de reproducir y pausar, límite rígido en T = 0 y ralentización explícita para períodos cortos.
- Respeta la preferencia de movimiento reducido y suspende la animación cuando la pestaña está oculta.
- Conserva los cálculos espectrales y la compatibilidad de casos anteriores.
- Documenta el comportamiento y el alcance ilustrativo de la animación.

## 0.2.0 — 2026-10-18

- Aviso de JavaScript al inicio de la página.
- Modos claro y oscuro, preferencia del sistema y persistencia local cuando está disponible.
- Gráficas y exportaciones SVG adaptadas al tema seleccionado.
- Acciones de guardar, abrir y exportar destacadas junto a los resultados.
- Oscilador ampliado, visible en escritorio y móvil.
- Separación de temas, gráficas y archivos de casos en módulos específicos.
- Validación de archivos, compatibilidad con casos anteriores y mejores contrastes.
- Formato uniforme, comprobaciones de integridad y verificación continua en GitHub.
- README con acceso a la aplicación publicada, guía de uso y documentación de desarrollo.

## 0.1.0 — 2026-10-18

Versión inicial, identificada internamente como 0,1.

- Tres espectros elásticos conforme a A.2.6 de la NSR-10.
- Catálogo de 1.117 localidades del Apéndice A-4 e ingreso manual.
- Consulta por período, exportación CSV y SVG, guardado y apertura de casos.
- Interfaz adaptable y verificación numérica del motor.
