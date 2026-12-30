GroupDock es una vista de barra lateral en la que creas grupos para tus proyectos o agrupas los espacios de trabajo por estado o etiqueta. Las filas de los espacios de trabajo muestran el estado del agente y pueden incluir la rama, el pull request, las comprobaciones y los servicios.

## Configuración

- Requiere Paseo 0.22.4 o posterior en el daemon y en la app.
- Después de instalarlo, elige **GroupDock** en **Ajustes > Barra lateral**. Elige ahí la barra lateral predeterminada para volver.
- Selecciona el botón de controles deslizantes en la parte superior de la vista para abrir **Preferencias de vista**. Ahí puedes cambiar los campos de las filas, el tamaño de texto, el alto de fila o la sangría.
- **Zoom en este dispositivo**, también en **Preferencias de vista**, cambia el tamaño de toda la lista del 50 % al 200 %. Cada dispositivo guarda su propio nivel.
- Disponible en inglés, chino (simplificado), japonés, coreano, español, francés, portugués (Brasil), ruso y árabe.

## Organizar

- **Estrellas:** colocan un grupo, proyecto o espacio de trabajo al principio de su nivel.
- **Ocultar:** quita un elemento de la lista con un clic. El botón del ojo muestra los elementos ocultos para recuperarlos; la búsqueda también los encuentra.
- **Fijar:** pulsa el pin de un espacio de trabajo para moverlo a la sección de fijados y vuelve a pulsarlo para desfijarlo.
- **Marcos:** una línea y un fondo tenue del color del grupo muestran hasta dónde llega.
- **Crear en un grupo:** el + del grupo crea un espacio de trabajo en uno de sus proyectos o en una carpeta; un proyecto sin grupo se une a él.
- **Grupos y subgrupos:** pon los proyectos en grupos, con un nivel de subgrupos, cada uno con un color y un icono o emoji.
- **Arrastrar para ordenar:** reordena grupos, subgrupos, proyectos y espacios de trabajo fijados, o arrastra un proyecto a otro grupo. En pantallas táctiles, mantén pulsado primero.
- **Contraer:** los grupos y proyectos contraídos muestran un recuento, y un punto de estado cuando algo requiere atención o está en curso. El botón Contraer todo del encabezado contrae o expande todas las secciones a la vez. Las secciones también pueden empezar contraídas.
- **Abrir el primer espacio:** opcional. Un clic en el nombre de un proyecto abre su primer espacio de trabajo, y la flecha contrae el proyecto.
- **Iconos de proyecto:** opcional. Los nombres de los proyectos muestran el icono del proyecto de Paseo, subido en los ajustes del proyecto de Paseo o encontrado en el repositorio, en lugar del icono de GroupDock. Los proyectos sin icono conservan su icono de GroupDock.
- **Programaciones:** bajo el nombre del proyecto, cada programación muestra su próxima ejecución y el resultado de la última, o si está en curso, falló, está en pausa o no se inició a tiempo. Los heartbeats muestran la próxima hora, o si están en pausa o con retraso. Pulsa una programación en curso o un heartbeat para abrir su agente. Se muestran al agrupar por proyecto, para el host en el que se ejecuta la vista, con el proyecto desplegado y sin búsqueda activa. No aparecen las que ya terminaron ni aquellas cuyo proyecto no está en la barra lateral.
- **Agrupar por:** proyecto, estado o etiqueta.
- **Orden:** por nombre, última actividad o fecha de creación, o Manual para arrastrar los espacios de trabajo a un orden guardado. En Manual, Espacios nuevos elige dónde quedan los que no se han arrastrado.
- **Límites:** muestra los pocos espacios de trabajo más recientes de cada sección de proyecto o etiqueta, y oculta los que llevan sin tocarse un número de días fijado. El resto queda tras una fila Mostrar más, el recuento del encabezado sigue siendo el total, el espacio de trabajo abierto siempre se muestra, y la búsqueda o los filtros ignoran los límites.

## Filas de espacios de trabajo

- **Estado:** en curso, requiere entrada, atención, listo o fallido.
- **Línea 1:** el título, cuántos agentes están en ejecución (subagentes incluidos) y la última actividad, cada uno cuando su opción está activada.
- **Agentes en ejecución:** pulsa el número para ver los agentes en ejecución del espacio de trabajo, con los subagentes bajo su agente principal, y abrir uno.
- **Título de fila:** el título, el nombre o la rama del espacio de trabajo.
- **Campos:** rama, proyecto, pull request, comprobaciones, cambios, servicios en ejecución y etiquetas. Pon cada uno en la línea 2 o en la línea 3, u ocúltalo. Las filas fijadas siempre muestran su proyecto.
- **Pull requests:** número y estado, cuando el host los tiene. Pulsa un pull request con enlace para abrirlo en el navegador.
- **Comprobaciones:** con texto, solo con icono u ocultas.
- **Servicios:** servicios en ejecución, con puertos cuando estén disponibles.
- **Filas cortas:** las líneas vacías se ocultan, así que los espacios de trabajo sencillos ocupan una sola línea.
- **Espacios en segundo plano:** ocultos salvo que actives Mostrar espacios en segundo plano.

## Buscar

- **Búsqueda:** coincide con título, rama, proyecto, etiqueta y host. El campo de búsqueda se puede desactivar en Preferencias de vista.
- **Filtros:** por host, proyecto o etiqueta.
- **Ir al actual:** vuelve a mostrar el espacio de trabajo abierto y expande su grupo si hace falta.
- **Ir al más reciente:** muestra el espacio de trabajo con la actividad más reciente.
- **Encabezados fijos:** mantienen a la vista el grupo y el proyecto actuales en la web y en el escritorio.

## Acciones

- **Menú del espacio de trabajo:** copiar ruta o rama, renombrar, fijar, etiquetas y archivar con un paso de confirmación.
- **Cambiar nombre:** en el escritorio, haz doble clic en el nombre de un espacio de trabajo, escribe el nuevo título y pulsa Intro.
- **Menú del proyecto:** nuevo espacio de trabajo, copiar ruta, color e icono, mover a un grupo y archivar espacios de trabajo.
- **Menú del grupo:** editar, nuevo subgrupo, mover un subgrupo a otro grupo o convertirlo en grupo principal, contraer o expandir todos los proyectos y eliminar.
- **Archivado en bloque:** archiva a la vez muchos espacios de trabajo de un proyecto, con selecciones rápidas para los listos, fusionados e inactivos. Los espacios de trabajo en curso, que requieren entrada, fijados o abiertos en ese momento, y los que tienen un pull request abierto o en borrador, no se seleccionan por defecto.

## Tarjetas

Selecciona **GroupDock** encima de la lista de la barra lateral para ver todos los espacios de trabajo como tarjetas con su conversación en vivo.

- **Conversaciones:** lee y responde a los agentes en las tarjetas, con el cuadro de mensajes de Paseo y una pestaña por conversación abierta.
- **Mismo orden que la barra lateral:** grupos, estrellas, fijados y ocultos coinciden, y los cambios van en ambos sentidos. Arrastra una tarjeta por su título, o por su agarre en pantallas táctiles, para reordenar espacios de trabajo y proyectos o mover un proyecto a otro grupo.
- **Encontrar:** filtra por estado y grupo, busca, elige cualquier número de columnas u ordena por última finalización. Ese orden solo cambia al actualizarlo.
- **Archivos:** en la web y en la app de escritorio, un enlace a un archivo se abre junto a las tarjetas: HTML, PDF, Word (.docx, .docm), imágenes, Markdown y texto de hasta 30 MB. Una flecha lo abre en su espacio de trabajo. Un enlace a una carpeta muestra sus archivos. El archivo se lee en el host solo al pulsar su enlace. Los PDF se abren con PDF Glide si ese plugin (0.21.0 o posterior) está activo en el host; si no, con el visor del navegador. Arrastra el borde de ese panel para cambiar su ancho, que se guarda en el dispositivo; pulsa el borde dos veces para volver a media pantalla. Los archivos Markdown se pueden leer en claro, sepia, verde u oscuro, con la fuente, el tamaño del texto, el interlineado y los márgenes que elijas, que se guardan en el dispositivo. Un archivo HTML también se puede abrir en el navegador del equipo que lo tiene: el host sirve entonces la página y los scripts, estilos, imágenes, fuentes y archivos multimedia de su carpeta en una dirección local temporal, que requiere un navegador compatible con direcciones .localhost, como Chrome, Edge o Firefox. Si una página no muestra nada en el panel, GroupDock indica las causas que ha podido encontrar. En el navegador, la página funciona como cualquier otra página web, con acceso a la red, así que abre solo páginas de confianza. Un enlace a un archivo sin vista previa, como un ZIP o un Excel, inicia la descarga al momento si Paseo Large Download 0.5.1 o posterior está activo en el host.
- **Conversaciones nuevas:** inicia una en la tarjeta con el proveedor que elijas: en una tarjeta vacía o con + junto a las pestañas. Aparece el editor de mensajes de Paseo, donde puedes cambiar el modelo y el modo antes del primer mensaje. Al pulsar la ruta bajo una conversación aparecen las del espacio de trabajo para cambiar entre ellas.
- **Búsqueda:** con Chat Finder 0.2.0 o posterior en el mismo host, la lupa de cada tarjeta busca en su conversación, o en todas, junto a las tarjetas.
- **En un teléfono:** una tarjeta ocupa toda la pantalla. Desliza hacia los lados para pasar a la siguiente, arriba y abajo para recorrer la conversación, o pulsa la posición (3/12) para ver la lista de tarjetas. Allí las tarjetas se reordenan en la barra lateral.
- **De un vistazo:** estado, próxima ejecución programada, uso del contexto y límites de uso semanales.
- Las tarjetas están en inglés y japonés. En los demás idiomas se muestran en inglés.

## Acceso a datos

- Lee espacios de trabajo, proyectos, agentes y hosts de tus hosts de Paseo conectados, incluidos los detalles de pull requests, comprobaciones y servicios.
- Con los iconos de proyecto de Paseo activados, lee la imagen del icono del proyecto en el host: la subida en los ajustes del proyecto de Paseo o un archivo de icono en la carpeta del proyecto.
- Con Mostrar programaciones activado, lee las programaciones con el comando `paseo schedule` del host cada 30 segundos. Nunca las cambia.
- Mientras las tarjetas están abiertas, lee el uso semanal con el comando `paseo usage` del host, las próximas ejecuciones en los archivos de programación de Paseo y la hora de la última respuesta en la base de datos de Paseo, en modo de solo lectura. Los nombres de las cuentas de uso no se envían a la app.
- Solo cambia un espacio de trabajo (renombrar, fijar, etiquetas, archivar) cuando eliges esa acción.
- Los grupos, el orden de los proyectos, los colores e iconos de los encabezados, las preferencias de vista y el orden manual de los espacios de trabajo y de los fijados se guardan en los ajustes del plugin en el host de Paseo y los comparten sus dispositivos.
- Los filtros y el estado contraído se guardan en cada dispositivo.
- No contacta con ningún servicio fuera de Paseo. Los enlaces de pull requests se abren en tu navegador.
- Al elegir una carpeta, muestra los nombres de carpetas del host. Crea una carpeta nueva allí solo si escribes un nombre y pulsas Crear carpeta. Solo crea el espacio de trabajo cuando lo confirmas.
