# TechFix Campo

PWA de recepción, diagnóstico en sitio y trazabilidad de reparaciones para talleres de soporte técnico.

## Descripción

TechFix Campo está pensada para el técnico que recibe equipos en el domicilio del cliente, en sótanos o zonas industriales donde la señal móvil es inestable o nula. La aplicación permite:

- Registrar una orden de servicio completa sin conexión y guardarla en el dispositivo.
- Documentar el estado físico del equipo con fotografías tomadas en el momento de la recepción.
- Comprobar con GPS que la visita a domicilio se realizó en la dirección del cliente.
- Detectar reingresos por garantía y cotizar con las tarifas fijas del catálogo.
- Enviar las órdenes pendientes cuando vuelve la conexión, incluso con la pestaña cerrada.
- Consultar en el taller el estatus de cada reparación y métricas de atención.

La aplicación es una sola página con tres vistas (Recepción, Órdenes y Panel), escrita en JavaScript vanilla, sin frameworks ni librerías externas y sin herramientas de compilación. Toda la asincronía se resuelve con promesas explícitas.

Como GitHub Pages solo publica archivos estáticos, la API se simula en dos partes: la lectura se hace desde los archivos JSON de la carpeta `api/` y la escritura se envía a un servicio público de pruebas. Las fotografías de evidencia nunca salen del dispositivo: permanecen en IndexedDB y en el envío solo viaja el conteo de imágenes.

## Estructura de archivos

```
TechFix/
├── index.html          App Shell con las tres vistas
├── styles.css          Estilos mobile-first
├── manifest.json       Identidad e instalación de la PWA
├── sw.js               Service Worker: caché y sincronización
├── app.js              Navegación, instalación e indicador de red
├── db-helper.js        Mini-wrapper promisificado de IndexedDB
├── recepcion.js        Formulario y bandeja de órdenes
├── camera-helper.js    Cámara y compresión de evidencias
├── geo-helper.js       Geolocalización y validación de domicilio
├── sync.js             Respaldo de sincronización desde la interfaz
├── cotizador.js        Catálogo, totales y garantía
├── panel.js            Cambios de estatus y métricas
├── README.md
├── icons/
│   ├── icon-192.png
│   └── icon-512.png
└── api/
    ├── catalogo.json   Tarifas de servicios y refacciones
    ├── tecnicos.json   Plantilla de técnicos
    ├── clientes.json   Clientes frecuentes con domicilio
    └── ordenes.json    Historial de órdenes entregadas
```

## Cómo probar en local

El Service Worker solo funciona en contextos seguros, así que la aplicación no puede abrirse con doble clic sobre `index.html`. Hay que servirla:

```bash
python -m http.server 8080
```

Después abrir `http://localhost:8080` en el navegador. En la primera visita el Service Worker se registra; recargar una vez para que tome el control de la página.

Para revisar el estado:

1. Herramientas de desarrollo, pestaña **Application**.
2. **Manifest**: debe mostrar los dos iconos y el modo `standalone`, sin advertencias.
3. **Service Workers**: debe aparecer `sw.js` activo.
4. **Cache Storage**: debe existir `techfix-static-v9` con el App Shell completo.
5. Activar **Offline** en la pestaña **Network** y recargar: la aplicación debe abrir igual.

## Instalación en Android e iOS

**Android (Chrome y navegadores basados en Chromium)**

Cuando el navegador considera que la aplicación cumple los requisitos, dispara el evento `beforeinstallprompt`. La aplicación lo intercepta y muestra el botón "Instalar app" en la barra superior. Al pulsarlo se abre el diálogo nativo de instalación y, si el usuario acepta, la PWA queda en la pantalla de inicio y se abre en modo `standalone`, sin barra de direcciones.

**iPhone y iPad (Safari)**

Safari no dispara `beforeinstallprompt`: Apple no permite que una página invoque por JavaScript el diálogo de instalación. Por eso la aplicación detecta el dispositivo con la cadena de usuario y, si no se está ejecutando ya como aplicación instalada, muestra una guía con los pasos manuales:

1. Tocar el botón **Compartir**.
2. Elegir **Agregar a inicio**.
3. Confirmar con **Agregar**.

El icono de la pantalla de inicio se toma de la etiqueta `<link rel="apple-touch-icon">`, que apunta a `icons/icon-192.png`.

En iOS, Safari y la PWA instalada no comparten los permisos de cámara ni de ubicación: al abrir la aplicación instalada por primera vez, el sistema vuelve a pedir autorización. La aplicación siempre muestra una tarjeta de pre-permiso antes de encender la cámara o pedir la ubicación, de modo que el usuario entienda para qué se usan esos permisos antes de que aparezca el diálogo del sistema.

## Base de datos (IndexedDB)

La aplicación guarda sus datos en la base `techfix-db` (versión 1), con cuatro *object stores*:

| Store | Llave | Índices | Contenido |
| --- | --- | --- | --- |
| `catalogo_servicios` | `codigoServicio` | ninguno | Copia local del catálogo de tarifas |
| `clientes_frecuentes` | `idCliente` | ninguno | Clientes sembrados desde `api/clientes.json` |
| `outbox_ordenes` | `folioOrden` | `por_estatus_sync`, `por_serie` | Órdenes de servicio (bandeja de salida) |
| `bitacora_taller` | `id` autoincremental | `por_serie`, `por_folio` | Eventos de recepción, cambios de estatus y entregas |

**Wrapper promisificado.** `db-helper.js` envuelve cada operación de IndexedDB en `new Promise`. Las escrituras (`add`, `put`, `delete`) se resuelven en `tx.oncomplete` y no en `req.onsuccess`, porque solo `oncomplete` garantiza que la transacción ya se confirmó en disco. El mismo archivo se carga en el Service Worker con `importScripts`, por eso no usa el DOM.

**Patrón Outbox.** Al guardar una recepción, la orden se escribe primero en `outbox_ordenes` con `estatusSync: 'pendiente'` y después se intenta el `POST`. Si el servidor responde, la orden no se borra: solo cambia a `sincronizado`. Si no hay red, se queda en `pendiente` y se registra la etiqueta de sincronización para reenviarla después. El cuerpo del envío se arma con `prepararPayloadOrden`, que quita las fotos y agrega `totalFotos`, de modo que las imágenes nunca salen del dispositivo.

**Bloqueo de datos sincronizados (RN-07).** `actualizarOrden` aplica una lista blanca cuando la orden ya está sincronizada: solo permite cambiar estatus, prueba funcional, pagos, fecha de entrega e historial. Cualquier otro campo (equipo, fotos, cliente, ubicación) se ignora y se avisa en consola.

**Versionamiento.** Los stores e índices solo se pueden crear en `onupgradeneeded`, que se ejecuta cuando la base no existe o cuando sube `DB_VERSION`. Para agregar un store nuevo hay que subir la versión.

**Purga.** El botón "Purgar sincronizadas" borra con `Promise.all` las órdenes que ya están en el servidor, usando el índice `por_estatus_sync`.

## Estrategias de caché (Service Worker)

El Service Worker administra tres contenedores versionados:

| Contenedor | Contenido | Estrategia |
| --- | --- | --- |
| `techfix-static-v9` | App Shell: HTML, estilos, manifest, módulos JavaScript e iconos | Cache First |
| `techfix-catalogo-v1` | `api/catalogo.json`, `api/clientes.json`, `api/tecnicos.json` | Cache First con TTL |
| `techfix-dynamic-v1` | `api/ordenes.json` | Network First con respaldo en caché |

**Cache First para el App Shell.** Los archivos de la interfaz se buscan primero en caché. Si no están, se descargan, se guardan y se entregan. Así la aplicación abre de inmediato y funciona sin red.

**Cache First con TTL para el catálogo.** El catálogo de servicios, la lista de clientes y la plantilla de técnicos cambian poco, pero no son eternos: el catálogo vence a las 12 horas y los clientes y técnicos a las 24. Cuando el Service Worker recibe una respuesta de la red, clona el cuerpo y construye una nueva `Response` con una cabecera propia, `x-sw-timestamp`, porque las cabeceras de una respuesta original son inmutables. Al recuperar el recurso desde la caché compara esa marca con la hora actual. Si la diferencia supera el TTL, pide una copia nueva a la red. Si no hay red, entrega la copia local aunque haya expirado, para que el técnico conserve las tarifas en campo.

**Network First para el historial de órdenes.** El historial se consulta primero en la red para mostrar siempre el estado más reciente. La respuesta se guarda en `techfix-dynamic-v1` con su marca de tiempo y, si la red falla, se responde desde la caché dinámica. Esa caché está limitada a 25 registros: cuando se supera el límite, la función `limpiarCacheLimitado` elimina el elemento más antiguo (`keys[0]`) y vuelve a comprobar, aplicando una política FIFO.

**Versionamiento y purga.** Los nombres de los contenedores llevan el sufijo de versión (`-v1`). En el evento `activate` el Service Worker recorre `caches.keys()` y elimina cualquier contenedor que no esté en la lista blanca. Cuando se publique una versión nueva de los archivos basta con subir el sufijo a `-v2` para que la anterior se borre y el usuario reciba el App Shell actualizado. Al final de `activate` se llama a `clients.claim()` para que la página quede controlada sin necesidad de recargar.

**Rutas relativas.** Todas las rutas del manifiesto, del precaché y del registro del Service Worker son relativas (`./`), porque GitHub Pages publica el proyecto dentro de un subdirectorio con el nombre del repositorio.

Para comprobar la expiración del TTL durante una demostración se puede bajar `TTL_CATALOGO` a 15 segundos, recargar, esperar unos segundos y ver en la consola que el recurso se vuelve a pedir a la red. Con la red desconectada, en cambio, se entrega la copia local vencida.

## Sincronización en segundo plano

Cuando una orden no puede enviarse, se guarda en `outbox_ordenes` con `estatusSync: 'pendiente'` y se registra la etiqueta `techfix-sync-ordenes` en el Service Worker mediante la Background Sync API. El navegador despierta al Service Worker cuando detecta conectividad, incluso con la pestaña cerrada: `sincronizarOrdenesSW()` lee las órdenes pendientes, las envía con `fetch` y las marca como `sincronizado` con una transacción de IndexedDB. Al terminar, `postMessage` avisa a las pestañas abiertas y la bandeja se repinta sin recargar.

En Safari/iOS no existe `SyncManager`. Allí el respaldo es el evento `online` y un barrido al abrir la aplicación. El listener de `online` está condicionado con `!('SyncManager' in window)` para que en Chrome no se dupliquen envíos: si ambos hilos leyeran la cola al mismo tiempo, la misma orden se enviaría dos veces. Si el cambio de estatus ocurre con la aplicación ya conectada, el envío se intenta en ese momento.

Los cambios de estatus, la prueba funcional y la liquidación vuelven a marcar la orden como `pendiente` y se encolan como una nueva transacción. Los datos de recepción (fotos, número de serie y coordenadas) siguen bloqueados por la regla RN-07.

## Reglas de negocio

Las reglas se validan en la interfaz y, cuando aplica, también en la capa de datos.

| Regla | Comportamiento |
| --- | --- |
| RN-01 Evidencia obligatoria | La orden no se guarda sin al menos una foto y la cámara no permite más de tres. |
| RN-02 Compresión de evidencia | Cada foto se dibuja en un `<canvas>` de 800 px de ancho máximo y se exporta como JPEG con calidad 0.7 antes de guardarse en IndexedDB. |
| RN-03 Ubicación de la visita | Con recepción a domicilio se exige ubicación por GPS o referencia manual. Si el GPS tiene precisión de 50 m o mejor y la distancia al domicilio supera 200 m, se muestra una alerta y se exige una nota aclaratoria. |
| RN-04 Reingreso por garantía | Al capturar el número de serie se consulta la bitácora. Si existe una entrega de la misma serie en los últimos 30 días, la orden se marca como garantía, se muestra el folio previo y la mano de obra se cobra en $0.00; solo se suman las refacciones. |
| RN-05 Totales, anticipo y saldo | Los precios salen del catálogo y no se editan a mano. Si el total supera $1,500 y la orden no es garantía, se exige un anticipo mínimo del 30 % y el botón de guardar permanece deshabilitado hasta cubrirlo. El saldo pendiente es el total menos el anticipo. |
| RN-06 Entrega de la orden | Solo se puede entregar una orden reparada que tenga la prueba funcional registrada y el saldo pendiente en cero. |
| RN-07 Protección de datos sincronizados | Cuando una orden ya se envió al servidor, `actualizarOrden` solo permite cambiar estatus, sincronización, prueba funcional, pagos, fecha de entrega e historial. El equipo, las fotos, el cliente y la ubicación quedan bloqueados. |

El flujo de estatus es estricto: `recibido → diagnostico → reparado → entregado`. Cualquier salto se rechaza desde la bandeja de órdenes.

## Panel de taller

La vista Panel se calcula con las órdenes guardadas en `outbox_ordenes`:

- **Órdenes totales**: todas las órdenes del dispositivo, incluidas las importadas del historial.
- **Pendientes de sincronizar**: órdenes con `estatusSync: 'pendiente'`.
- **En garantía**: órdenes marcadas con `esGarantia: true`.
- **Promedio de atención**: promedio en horas entre `fechaRecepcion` y `fechaEntrega` de las órdenes entregadas.
- **Fallas más frecuentes**: agrupación de `equipo.fallaReportada` en minúsculas; se muestran las cinco fallas con más casos.

Al abrir la aplicación se importa `api/ordenes.json` como historial de demostración: cada registro se guarda como orden entregada y sincronizada, con su evento de entrega en la bitácora. Esa importación es idempotente (no duplica folios) y sirve para que la detección de garantía de RN-04 tenga datos desde el primer uso. El botón **Actualizar** vuelve a calcular las métricas; el botón **Purgar sincronizadas** de la vista Órdenes no borra el historial de forma permanente, porque se vuelve a importar al recargar si existe red o copia en caché.

Las acciones de taller se ejecutan desde la bandeja de órdenes por delegación de eventos:

- **Diagnóstico**, **Reparado** y **Entregar** cambian el estatus validando la secuencia y, para la entrega, RN-06.
- **Prueba funcional** alterna la bandera `pruebaFuncional`.
- **Liquidar** simula el pago: deja `anticipoPagado` igual al total y el saldo en cero.

Cada cambio de estatus devuelve la orden a la cola de sincronización (`estatusSync: 'pendiente'`), registra el evento en `bitacora_taller` y notifica al Service Worker para reenviarla sin tocar los datos de recepción.

## Despliegue en GitHub Pages

1. Subir el contenido del repositorio a la rama `prod`.
2. En GitHub, entrar a **Settings** y luego a **Pages**.
3. En *Source* elegir **Deploy from a branch**, seleccionar la rama `prod` y la carpeta `/ (root)`.
4. Guardar y esperar un par de minutos a que GitHub publique la URL.
5. Abrir la URL `https://usuario.github.io/TechFix/` en Chrome.
6. En **Application** comprobar que el manifiesto no tenga advertencias, que el Service Worker esté activo con el *scope* del subdirectorio y que `techfix-static-v9` contenga el App Shell.
7. Abrir la misma URL en el teléfono e instalarla.

Para publicar una actualización de los archivos hay que subir el sufijo de las cachés en `sw.js` (por ejemplo de `-v9` a `-v10`). De lo contrario el navegador seguirá sirviendo la copia anterior.

## Créditos del equipo

Integrantes: Juan José Díaz Barroso, Adrián Uxue Chávez Martínez, Elías Manuel Márquez Bailón y Leonardo Martínez Vázquez.
