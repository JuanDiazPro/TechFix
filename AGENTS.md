# TechFix Campo — Guía de trabajo del equipo

Proyecto: PWA de recepción, diagnóstico en sitio y trazabilidad de reparaciones.
Materia: Desarrollo de Aplicaciones Web Progresivas.
Equipo: 4 integrantes.

---

## 0. Cómo se usa este archivo

1. Si alguien pide **"me toca la parte 1"**, **"parte 2"**, **"parte 3"** o **"parte 4"**, hay que ejecutar únicamente la sección de esa parte (secciones 5 a 8) y nada más.
2. Antes de escribir una línea de código, leer completa la **sección 3 (contrato congelado)**. Ahí están los nombres exactos de archivos, tablas, campos del DOM, cachés y mensajes.
3. Si algo no está definido en este archivo, **no se inventa**: se avisa al dueño del repositorio y se acuerda antes de programar.
4. Nunca se editan archivos de otra parte. La única excepción permitida es el bloque marcado de `sw.js` para la parte 3.
5. Cada parte termina con la aplicación funcionando, sin errores en consola y con la lista de verificación cumplida.

Orden de integración obligatorio: **1 → 2 → 3 → 4**. Cada parte supone que la anterior ya está integrada en `main`.

---

## 1. Qué es la aplicación

TechFix Campo la usa un técnico que recibe equipos en el domicilio del cliente, muchas veces sin señal. La PWA debe:

- Registrar la orden completa sin internet y guardarla en `IndexedDB`.
- Tomar de 1 a 3 fotos del equipo como evidencia del estado en que se recibe.
- Comprobar con GPS que la visita a domicilio se hizo donde dice el cliente.
- Detectar automáticamente si el equipo vuelve por garantía.
- Cotizar con tarifas fijas del catálogo y exigir anticipo del 30 % en órdenes caras.
- Enviar la orden cuando vuelva la señal, incluso con la pestaña cerrada.
- Mostrar en el taller el estatus de cada reparación y métricas de tiempos y fallas.

Vistas de la aplicación (todo en una sola página, sin router):

1. **Recepción**: formulario de la orden.
2. **Órdenes**: bandeja local con estatus de sincronización y acciones de taller.
3. **Panel**: métricas de atención y fallas frecuentes.

---

## 2. Reglas técnicas obligatorias

Romper cualquiera de estas reglas significa perder la materia.

1. **100 % JavaScript Vanilla.** Prohibido React, Angular, Vue, jQuery, Workbox, Dexie, idb, PouchDB o cualquier librería externa.
2. **Cero `async` / `await`.** Toda la asincronía se escribe con `new Promise((resolve, reject) => ...)`, `.then()`, `.catch()` y `Promise.all()`. Tampoco se usa `for await`.
3. **Rutas relativas siempre** (`./index.html`, `./sw.js`, `./api/catalogo.json`). Nunca rutas que empiecen con `/`, porque GitHub Pages publica en un subdirectorio.
4. **Sin herramientas de build.** No hay `package.json`, ni npm, ni bundler, ni tests, ni linters. Los archivos se sirven tal cual.
5. **Sin módulos ES.** No se usa `import` / `export`. Son scripts clásicos con funciones globales, para que `importScripts('./db-helper.js')` funcione en el Service Worker.
6. **Sin clases.** Funciones y objetos literales. `const` para lo que no cambia, `let` para el estado.
7. **Nada de `localStorage`** para datos de la aplicación.
8. **Todo el texto de la interfaz en español**, sin emojis en el código.
9. **Comentarios pocos y técnicos**: solo donde explican un porqué. No se comenta lo obvio.

---

## 3. Contrato congelado

### 3.1 Árbol de archivos

```
TechFix/
├── index.html
├── styles.css
├── manifest.json
├── sw.js
├── app.js
├── db-helper.js
├── recepcion.js
├── camera-helper.js
├── geo-helper.js
├── sync.js
├── cotizador.js
├── panel.js
├── README.md
├── AGENTS.md
├── CLAUDE.md
├── icons/
│   ├── icon-192.png
│   └── icon-512.png
├── api/
│   ├── catalogo.json
│   ├── tecnicos.json
│   ├── clientes.json
│   └── ordenes.json
└── INFO/            (apuntes de clase; no se modifican)
```

### 3.2 Quién edita qué

| Archivo | Dueño | Otros |
|---|---|---|
| `index.html` | Parte 1 | nadie más lo edita |
| `styles.css` | Parte 1 | nadie más lo edita |
| `manifest.json` | Parte 1 | nadie |
| `app.js` | Parte 1 | nadie |
| `api/*.json` | Parte 1 | nadie |
| `icons/*.png` | Parte 1 | nadie |
| `sw.js` | Parte 1 | la parte 3 agrega **solo** el bloque marcado al final |
| `db-helper.js` | Parte 2 | nadie |
| `recepcion.js` | Parte 2 | nadie |
| `camera-helper.js` | Parte 3 | nadie |
| `geo-helper.js` | Parte 3 | nadie |
| `sync.js` | Parte 3 | nadie |
| `cotizador.js` | Parte 4 | nadie |
| `panel.js` | Parte 4 | nadie |
| `README.md` | todos | cada parte completa solo su sección |
| `AGENTS.md` | todos | se cambia solo por acuerdo del equipo |

### 3.3 Base de datos `techfix-db` versión 1

Cuatro *object stores*:

| Store | `keyPath` | Índices | Quién escribe |
|---|---|---|---|
| `catalogo_servicios` | `codigoServicio` | ninguno | Parte 4 (siembra desde `api/catalogo.json`) |
| `clientes_frecuentes` | `idCliente` | ninguno | Parte 2 (siembra desde `api/clientes.json`) |
| `outbox_ordenes` | `folioOrden` | `por_estatus_sync` → `estatusSync`, `por_serie` → `equipo.numeroSerie` | Parte 2 y Parte 4 |
| `bitacora_taller` | `id` (`autoIncrement: true`) | `por_serie` → `numeroSerie`, `por_folio` → `folioOrden` | Parte 2 y Parte 4 |

La versión de la base solo se sube si hay que crear stores nuevos. Si se agrega un store y no se sube `DB_VERSION`, el navegador lanza `InvalidStateError` al intentar crearlo.

### 3.4 Modelos de datos

**Cliente** (`api/clientes.json` y `clientes_frecuentes`)

```js
{
  idCliente: 1,
  nombreCompleto: "María López",
  telefono: "5512345678",
  direccion: "Av. Juárez 123, Col. Centro",
  latitudDomicilio: 19.4326,
  longitudDomicilio: -99.1332,
  clienteFrecuente: true
}
```

**Técnico** (solo Cache API, no se guarda en IndexedDB)

```js
{ idTecnico: "T01", nombre: "Luis Ramírez", especialidad: "computo", activo: true }
```

Especialidades válidas: `computo`, `telefonia`, `linea_blanca`.

**Servicio** (`api/catalogo.json` y `catalogo_servicios`)

```js
{
  codigoServicio: "CS-01",
  descripcion: "Diagnóstico de equipo de cómputo",
  costoManoObra: 250,
  costoRefaccionBase: 0,
  tiempoEstimadoHoras: 1,
  aplicaGarantia: true
}
```

**Orden de servicio** (`outbox_ordenes`)

```js
{
  folioOrden: "TF-1730000000000",
  idCliente: 1,
  idTecnicoAsignado: "T01",
  fechaRecepcion: 1730000000000,
  esDomicilio: true,
  equipo: {
    numeroSerie: "SN-001",
    tipoEquipo: "computo",
    marca: "Lenovo",
    modelo: "ThinkPad E14",
    fallaReportada: "No enciende",
    accesoriosRecibidos: ["cargador", "cable"],
    condicionEstetica: "rayones",
    fotosEvidenciaBase64: ["data:image/jpeg;base64,..."]
  },
  serviciosCotizados: [
    { codigoServicio: "CS-01", descripcion: "Diagnóstico de equipo de cómputo", costoManoObra: 250, costoRefaccionBase: 0 }
  ],
  esGarantia: false,
  costoTotal: 250,
  anticipoPagado: 0,
  saldoPendiente: 250,
  pruebaFuncional: false,
  estatusReparacion: "recibido",
  geolocalizacionRecepcion: {
    latitud: 19.4326,
    longitud: -99.1332,
    precisionMetros: 12,
    metodo: "gps",
    referencia: "",
    nota: ""
  },
  alertaUbicacion: false,
  estatusSync: "pendiente",
  fechaEntrega: null,
  historialEstatus: [{ estatus: "recibido", fecha: 1730000000000 }]
}
```

Valores permitidos:

- `tipoEquipo`: `computo`, `telefonia`, `linea_blanca`
- `condicionEstetica`: `sin_danos`, `rayones`, `golpes`, `pantalla_danada`, `piezas_faltantes`
- `estatusReparacion`: `recibido`, `diagnostico`, `reparado`, `entregado`
- `estatusSync`: `pendiente`, `sincronizado`, `rechazado`
- `geolocalizacionRecepcion.metodo`: `gps`, `manual`

Si la ubicación se captura a mano, `latitud` y `longitud` van en `null` y `referencia` es obligatoria.

**Bitácora** (`bitacora_taller`)

```js
{
  id: 1,
  folioOrden: "TF-1730000000000",
  numeroSerie: "SN-001",
  tipoEvento: "recepcion",
  estatusReparacion: "recibido",
  fecha: 1730000000000,
  nota: ""
}
```

`tipoEvento`: `recepcion`, `cambio_estatus`, `entrega`.

### 3.5 API simulada

GitHub Pages es estático, así que la API se simula en dos partes:

- **Lectura (`GET`)**: archivos JSON dentro del repositorio.
  - `./api/catalogo.json`
  - `./api/tecnicos.json`
  - `./api/clientes.json`
  - `./api/ordenes.json` (historial de órdenes ya entregadas)
- **Escritura (`POST`)**: `https://jsonplaceholder.typicode.com/posts`, igual que en la práctica de Outbox.

Reglas de la escritura:

- La constante es `API_ORDENES_URL` y vive en `db-helper.js`.
- El cuerpo del POST se arma con `prepararPayloadOrden(orden)`, que quita `fotosEvidenciaBase64` y agrega `totalFotos`. Las imágenes nunca salen del dispositivo.
- Un POST exitoso no borra la orden: solo cambia `estatusSync` a `sincronizado`.
- Un POST fallido deja la orden en `pendiente` y registra la etiqueta de sincronización.
- Cuando el Service Worker no tiene red ni copia local, responde con estado `503` y el cuerpo `{ error: true, mensaje }`. Quien consume un JSON de `./api/` debe comprobar `respuesta.ok` y que el resultado sea un arreglo antes de recorrerlo.

`api/ordenes.json` usa fechas relativas (`diasAtras`) para que la demostración de garantía siga funcionando el día de la defensa:

```json
[
  { "folioOrden": "TF-0001", "numeroSerie": "SN-DEMO-001", "tipoEquipo": "computo", "marca": "Lenovo", "modelo": "ThinkPad E14", "fallaReportada": "No enciende", "diasAtras": 10, "costoTotal": 1250, "estatusReparacion": "entregado" },
  { "folioOrden": "TF-0002", "numeroSerie": "SN-DEMO-002", "tipoEquipo": "telefonia", "marca": "Samsung", "modelo": "Galaxy A32", "fallaReportada": "Pantalla estrellada", "diasAtras": 45, "costoTotal": 1900, "estatusReparacion": "entregado" },
  { "folioOrden": "TF-0003", "numeroSerie": "SN-DEMO-003", "tipoEquipo": "linea_blanca", "marca": "Mabe", "modelo": "LMA7112", "fallaReportada": "No centrifuga", "diasAtras": 5, "costoTotal": 600, "estatusReparacion": "entregado" }
]
```

### 3.6 Contrato de interfaz (HTML exacto)

`index.html` se escribe una sola vez en la parte 1 y no se vuelve a tocar. Cualquier módulo que necesite datos de otro los lee de estos elementos.

```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#0f172a">
  <title>TechFix Campo</title>
  <link rel="manifest" href="./manifest.json">
  <link rel="apple-touch-icon" href="./icons/icon-192.png">
  <link rel="stylesheet" href="./styles.css">
</head>
<body>

  <header class="topbar">
    <div class="marca">
      <h1>TechFix Campo</h1>
      <small>Recepción y trazabilidad</small>
    </div>
    <div class="acciones-topbar">
      <span id="badge-red" class="badge online">En línea</span>
      <button type="button" id="btn-instalar" hidden>Instalar app</button>
    </div>
  </header>

  <div id="instrucciones-ios" class="aviso" hidden>
    <p>Para instalar en iPhone: toca el botón <strong>Compartir</strong> y elige <strong>Agregar a inicio</strong>.</p>
    <button type="button" id="btn-cerrar-ios">Entendido</button>
  </div>

  <nav class="tabs" id="tabs">
    <button type="button" class="tab activo" data-vista="vista-recepcion">Recepción</button>
    <button type="button" class="tab" data-vista="vista-ordenes">Órdenes</button>
    <button type="button" class="tab" data-vista="vista-panel">Panel</button>
  </nav>

  <main>

    <section id="vista-recepcion" class="vista activa">
      <form id="form-recepcion" novalidate>

        <fieldset class="tarjeta">
          <legend>Cliente y técnico</legend>

          <label for="id-cliente">Cliente</label>
          <select id="id-cliente" required></select>
          <p id="datos-cliente" class="texto-suave"></p>

          <label for="id-tecnico">Técnico asignado</label>
          <select id="id-tecnico" required></select>

          <label class="check">
            <input type="checkbox" id="es-domicilio">
            Recepción a domicilio
          </label>
        </fieldset>

        <fieldset class="tarjeta">
          <legend>Equipo</legend>

          <label for="numero-serie">Número de serie</label>
          <input type="text" id="numero-serie" required placeholder="SN-0001">

          <p id="aviso-garantia" class="aviso" hidden></p>
          <input type="hidden" id="es-garantia" value="false">

          <label for="tipo-equipo">Tipo de equipo</label>
          <select id="tipo-equipo" required>
            <option value="">Selecciona</option>
            <option value="computo">Cómputo</option>
            <option value="telefonia">Telefonía</option>
            <option value="linea_blanca">Línea blanca</option>
          </select>

          <label for="marca">Marca</label>
          <input type="text" id="marca" required>

          <label for="modelo">Modelo</label>
          <input type="text" id="modelo" required>

          <label for="falla-reportada">Falla reportada</label>
          <textarea id="falla-reportada" required></textarea>

          <label for="condicion-estetica">Condición estética</label>
          <select id="condicion-estetica" required>
            <option value="">Selecciona</option>
            <option value="sin_danos">Sin daños</option>
            <option value="rayones">Rayones</option>
            <option value="golpes">Golpes</option>
            <option value="pantalla_danada">Pantalla dañada</option>
            <option value="piezas_faltantes">Piezas faltantes</option>
          </select>

          <p class="etiqueta-grupo">Accesorios recibidos</p>
          <div class="grupo-checks" id="grupo-accesorios">
            <label class="check"><input type="checkbox" name="accesorios" value="cargador"> Cargador</label>
            <label class="check"><input type="checkbox" name="accesorios" value="cable"> Cable</label>
            <label class="check"><input type="checkbox" name="accesorios" value="funda"> Funda</label>
            <label class="check"><input type="checkbox" name="accesorios" value="base"> Base</label>
            <label class="check"><input type="checkbox" name="accesorios" value="otro"> Otro</label>
          </div>
        </fieldset>

        <fieldset class="tarjeta">
          <legend>Evidencia fotográfica</legend>
          <p class="texto-suave">Se necesitan entre 1 y 3 fotos del equipo para dejar constancia del estado en que se recibe.</p>

          <button type="button" id="btn-preparar-camara">Agregar foto</button>

          <div id="aviso-camara" class="aviso" hidden>
            <p>La cámara se usa solo para tomar la evidencia del equipo. Las fotos se guardan en este dispositivo y no se envían a internet.</p>
            <button type="button" id="btn-confirmar-camara">Encender cámara</button>
            <button type="button" id="btn-cancelar-camara">Cancelar</button>
          </div>

          <div id="panel-camara" hidden>
            <video id="visor-camara" autoplay playsinline muted></video>
            <div class="fila-botones">
              <button type="button" id="btn-capturar-foto">Capturar</button>
              <button type="button" id="btn-alternar-camara">Cambiar cámara</button>
              <button type="button" id="btn-apagar-camara">Apagar</button>
            </div>
          </div>

          <canvas id="canvas-foto" hidden></canvas>
          <p id="mensaje-camara" class="mensaje"></p>
          <div id="galeria-fotos" class="galeria"></div>
          <p id="contador-fotos" class="texto-suave">0 de 3 fotos</p>
          <input type="hidden" id="fotos-evidencia" value="[]">
        </fieldset>

        <fieldset class="tarjeta" id="bloque-domicilio" hidden>
          <legend>Visita a domicilio</legend>

          <button type="button" id="btn-preparar-geo">Registrar mi ubicación</button>

          <div id="aviso-geo" class="aviso" hidden>
            <p>Usamos tu ubicación para comprobar que la visita se realizó en el domicilio del cliente. Solo se guardan las coordenadas de esta recepción.</p>
            <button type="button" id="btn-confirmar-geo">Compartir ubicación</button>
            <button type="button" id="btn-saltar-geo">Capturar referencia manual</button>
          </div>

          <p id="resultado-geo" class="texto-suave"></p>

          <div id="panel-geo-manual" hidden>
            <label for="geo-referencia">Calle y colonia de referencia</label>
            <input type="text" id="geo-referencia" placeholder="Calle, número, colonia">
          </div>

          <div id="alerta-ubicacion" class="aviso-error" hidden>
            <p>La ubicación registrada está a más de 200 metros del domicilio del cliente.</p>
            <label for="geo-nota">Nota aclaratoria (obligatoria)</label>
            <textarea id="geo-nota"></textarea>
          </div>

          <input type="hidden" id="geo-lat" value="">
          <input type="hidden" id="geo-lng" value="">
          <input type="hidden" id="geo-precision" value="">
          <input type="hidden" id="geo-metodo" value="">
          <input type="hidden" id="geo-alerta" value="false">
        </fieldset>

        <fieldset class="tarjeta">
          <legend>Servicios y refacciones</legend>

          <div id="lista-servicios" class="lista-servicios"></div>

          <div class="resumen">
            <p>Mano de obra: <span id="total-mano-obra-texto">$0.00</span></p>
            <p>Refacciones: <span id="total-refacciones-texto">$0.00</span></p>
            <p class="total">Total: <span id="total-costo-texto">$0.00</span></p>
          </div>

          <div id="campo-anticipo" hidden>
            <label for="anticipo-pagado">Anticipo recibido</label>
            <input type="number" id="anticipo-pagado" min="0" step="0.01" value="0">
            <p id="mensaje-anticipo" class="texto-suave"></p>
          </div>

          <p>Saldo pendiente: <span id="saldo-pendiente-texto">$0.00</span></p>

          <input type="hidden" id="costo-total" value="0">
          <input type="hidden" id="saldo-pendiente-valor" value="0">
        </fieldset>

        <p id="mensaje-formulario" class="mensaje" role="alert"></p>
        <button type="submit" id="btn-guardar-orden" class="btn-principal">Guardar orden de servicio</button>

      </form>
    </section>

    <section id="vista-ordenes" class="vista">
      <div class="barra-seccion">
        <h2>Órdenes registradas</h2>
        <button type="button" id="btn-purgar">Purgar sincronizadas</button>
      </div>
      <p id="mensaje-ordenes" class="mensaje" role="alert"></p>
      <ul id="lista-ordenes" class="lista-ordenes"></ul>
    </section>

    <section id="vista-panel" class="vista">
      <div class="barra-seccion">
        <h2>Panel de taller</h2>
        <button type="button" id="btn-actualizar-panel">Actualizar</button>
      </div>
      <p id="mensaje-panel" class="mensaje" role="alert"></p>
      <div id="panel-metricas" class="metricas"></div>
      <h3>Fallas más frecuentes</h3>
      <ul id="lista-fallas" class="lista-fallas"></ul>
    </section>

  </main>

  <script src="./db-helper.js"></script>
  <script src="./camera-helper.js"></script>
  <script src="./geo-helper.js"></script>
  <script src="./cotizador.js"></script>
  <script src="./sync.js"></script>
  <script src="./recepcion.js"></script>
  <script src="./panel.js"></script>
  <script src="./app.js"></script>
</body>
</html>
```

### 3.7 Contrato entre módulos

**Datos que se pasan por el DOM (nadie llama funciones de otra parte):**

| Dato | Elemento | Lo escribe | Lo lee |
|---|---|---|---|
| Fotos en base64 (JSON) | `#fotos-evidencia` | Parte 3 | Parte 2 |
| Coordenadas y método | `#geo-lat`, `#geo-lng`, `#geo-precision`, `#geo-metodo` | Parte 3 | Parte 2 |
| Alerta de ubicación | `#geo-alerta` (`"true"` / `"false"`) | Parte 3 | Parte 2 |
| Total, anticipo y saldo | `#costo-total`, `#saldo-pendiente-valor` | Parte 4 | Parte 2 |
| Bandera de garantía | `#es-garantia` (`"true"` / `"false"`) | Parte 4 | Parte 2 |
| Servicios elegidos | `.check-servicio:checked` con `data-*` | Parte 4 (render) | Parte 2 |
| Coordenadas del cliente | `#id-cliente option[data-lat][data-lng]` | Parte 2 | Parte 3 |

**Funciones públicas:**

```
db-helper.js        abrirDB, guardarRegistro, obtenerTodos, obtenerPorId,
                    obtenerPorIndice, actualizarRegistro, eliminarRegistro,
                    actualizarOrden, prepararPayloadOrden
recepcion.js        cargarClientes, cargarTecnicos, manejarEnvioOrden,
                    enviarOrden, renderizarOrdenes, purgarSincronizadas
camera-helper.js    iniciarCamara, detenerCamaraActiva, capturarFoto,
                    obtenerFotosEvidencia, limpiarEvidencia
geo-helper.js       obtenerUbicacionActual, consultarEstadoPermisoGeo,
                    calcularDistanciaMetros, limpiarGeo
sync.js             registrarSyncOrdenes, sincronizarPendientesManual
cotizador.js        cargarCatalogo, calcularTotales, detectarGarantia,
                    reiniciarCotizador
panel.js            importarHistorial, cambiarEstatusOrden,
                    registrarPruebaFuncional, liquidarOrden, renderizarPanel
app.js              verificarEntornoIOS, actualizarIndicadorRed,
                    inicializarInstalacion, inicializarNavegacion,
                    registrarServiceWorker
```

Cada archivo se inicializa solo cuando el DOM está listo y su contenedor existe:

```js
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('form-recepcion');
  if (!form) return;
  // listeners del módulo
});
```

**Nombres exactos de caché, TTL y mensajes:**

```js
const CACHE_STATIC_NAME  = 'techfix-static-v1';
const CACHE_CATALOGO_NAME = 'techfix-catalogo-v1';
const CACHE_DYNAMIC_NAME = 'techfix-dynamic-v1';
const DYNAMIC_LIMIT = 25;                 // FIFO para ./api/ordenes.json
const TTL_CATALOGO = 12 * 60 * 60;        // 12 horas
const TTL_CLIENTES = 24 * 60 * 60;        // 24 horas (clientes y técnicos)
```

- Cabecera inyectada por el Service Worker: `x-sw-timestamp`.
- Etiqueta de sincronización: `techfix-sync-ordenes`.
- Mensaje del Service Worker a las pestañas: `{ tipo: 'ORDENES_SINCRONIZADAS', timestamp }`.
- Folio: `'TF-' + Date.now()`.

### 3.8 Reglas de negocio y su dueño

| Regla | Dueño | Dónde vive | Cómo se demuestra |
|---|---|---|---|
| RN-01 Evidencia obligatoria (1 a 3 fotos) | Parte 3 captura / Parte 2 bloquea | `camera-helper.js`, `manejarEnvioOrden` | Guardar sin fotos muestra error |
| RN-02 Compresión a 800 px JPEG 0.7 | Parte 3 | `camera-helper.js` con `<canvas>` | Peso de la foto en DevTools |
| RN-03 GPS, 200 m y plan B manual | Parte 3 / Parte 2 valida nota | `geo-helper.js`, `manejarEnvioOrden` | Alerta y nota obligatoria |
| RN-04 Reingreso por garantía (30 días) | Parte 4 | `detectarGarantia` | Serie `SN-DEMO-001` |
| RN-05 Total, anticipo 30 % y saldo | Parte 4 / Parte 2 valida al guardar | `calcularTotales`, `manejarEnvioOrden` | Servicio CS-03 |
| RN-06 Entrega con saldo 0 y prueba funcional | Parte 4 | `cambiarEstatusOrden` | Entregar sin liquidar |
| RN-07 Bloqueo de datos sincronizados | Parte 2 | `actualizarOrden` con lista blanca | Cambiar estatus sin alterar recepción |

---

## 4. Resumen de una línea por archivo

| Archivo | Qué hace |
|---|---|
| `index.html` | App Shell con las tres vistas y todos los campos |
| `styles.css` | Estilos mobile-first del shell |
| `manifest.json` | Identidad e instalación de la PWA |
| `sw.js` | Precaché, TTL, FIFO y sincronización en segundo plano |
| `app.js` | Navegación, instalación, guía iOS e indicador de red |
| `db-helper.js` | Mini-wrapper promisificado de IndexedDB y reglas de bloqueo |
| `recepcion.js` | Formulario, validaciones, guardado y bandeja de órdenes |
| `camera-helper.js` | Cámara, pre-permiso, compresión y evidencias |
| `geo-helper.js` | Geolocalización, pre-permiso, distancia y plan B |
| `sync.js` | Background Sync, respaldo con `online` y mensajes |
| `cotizador.js` | Catálogo, totales, garantía y anticipo |
| `panel.js` | Cambios de estatus y métricas del taller |

Antes de programar cada parte, si los apuntes de clase están en `INFO/`, conviene releer el que corresponde: `Estrategias de Caché.txt`, `Persistencia Estructurada...txt`, `Patrón Outbox...txt`, `Background Sync...txt`, `Geolocalizacion.txt`, `Instalabilidad Nativa.txt` y `Consideraciones Críticas para Usuarios con iPhone.txt`. Los nombres, el estilo y las promesas de este proyecto siguen esos apuntes.

---

## 5. PARTE 1 — Arquitectura base, caché e instalabilidad

Dueño de: `index.html`, `styles.css`, `manifest.json`, `sw.js`, `app.js`, `api/*.json`, `icons/*.png`, esqueleto de `README.md` y stubs de los módulos.

### 5.1 Tareas

1. **Crear los iconos** `icons/icon-192.png` y `icons/icon-512.png` con esas medidas exactas. Si no hay imágenes a mano, generarlas sin dependencias con PowerShell:

   ```powershell
   Add-Type -AssemblyName System.Drawing
   New-Item -ItemType Directory -Force icons | Out-Null
   foreach ($s in 192,512) {
     $bmp = New-Object System.Drawing.Bitmap($s,$s)
     $g = [System.Drawing.Graphics]::FromImage($bmp)
     $g.Clear([System.Drawing.Color]::FromArgb(15,23,42))
     $fuente = New-Object System.Drawing.Font("Arial",[int]($s/3),[System.Drawing.FontStyle]::Bold)
     $formato = New-Object System.Drawing.StringFormat
     $formato.Alignment = 'Center'
     $formato.LineAlignment = 'Center'
     $rect = New-Object System.Drawing.RectangleF(0,0,$s,$s)
     $g.DrawString("TF",$fuente,[System.Drawing.Brushes]::White,$rect,$formato)
     $bmp.Save("$PWD\icons\icon-$s.png",[System.Drawing.Imaging.ImageFormat]::Png)
     $g.Dispose()
     $bmp.Dispose()
   }
   ```

2. **Crear `api/catalogo.json`** exactamente con estos seis servicios:

   ```json
   [
     { "codigoServicio": "CS-01", "descripcion": "Diagnóstico de equipo de cómputo", "costoManoObra": 250, "costoRefaccionBase": 0, "tiempoEstimadoHoras": 1, "aplicaGarantia": true },
     { "codigoServicio": "CS-02", "descripcion": "Cambio de disco SSD 480 GB", "costoManoObra": 350, "costoRefaccionBase": 900, "tiempoEstimadoHoras": 2, "aplicaGarantia": true },
     { "codigoServicio": "CS-03", "descripcion": "Cambio de pantalla de celular", "costoManoObra": 400, "costoRefaccionBase": 1500, "tiempoEstimadoHoras": 3, "aplicaGarantia": false },
     { "codigoServicio": "CS-04", "descripcion": "Reparación de tarjeta de carga", "costoManoObra": 300, "costoRefaccionBase": 250, "tiempoEstimadoHoras": 2, "aplicaGarantia": true },
     { "codigoServicio": "CS-05", "descripcion": "Mantenimiento de lavadora", "costoManoObra": 450, "costoRefaccionBase": 150, "tiempoEstimadoHoras": 2, "aplicaGarantia": true },
     { "codigoServicio": "CS-06", "descripcion": "Cambio de bomba de refrigerador", "costoManoObra": 500, "costoRefaccionBase": 700, "tiempoEstimadoHoras": 3, "aplicaGarantia": true }
   ]
   ```

   `CS-03` da un total de $1,900 para poder demostrar el anticipo del 30 %.

3. **Crear `api/tecnicos.json`**:

   ```json
   [
     { "idTecnico": "T01", "nombre": "Luis Ramírez", "especialidad": "computo", "activo": true },
     { "idTecnico": "T02", "nombre": "Ana Torres", "especialidad": "telefonia", "activo": true },
     { "idTecnico": "T03", "nombre": "Carlos Méndez", "especialidad": "linea_blanca", "activo": true },
     { "idTecnico": "T04", "nombre": "Sofía Castro", "especialidad": "computo", "activo": false }
   ]
   ```

4. **Crear `api/clientes.json`**:

   ```json
   [
     { "idCliente": 1, "nombreCompleto": "María López", "telefono": "5512345678", "direccion": "Av. Juárez 123, Col. Centro", "latitudDomicilio": 19.4326, "longitudDomicilio": -99.1332, "clienteFrecuente": true },
     { "idCliente": 2, "nombreCompleto": "Jorge Hernández", "telefono": "5598765432", "direccion": "Calle 5 de Mayo 45, Col. Roma", "latitudDomicilio": 19.4167, "longitudDomicilio": -99.1600, "clienteFrecuente": false },
     { "idCliente": 3, "nombreCompleto": "Taller El Roble", "telefono": "5555551234", "direccion": "Av. Insurgentes 900, Col. Del Valle", "latitudDomicilio": 19.3800, "longitudDomicilio": -99.1700, "clienteFrecuente": true },
     { "idCliente": 4, "nombreCompleto": "Rosa Martínez", "telefono": "5544332211", "direccion": "Cerrada de los Pinos 8, Col. Narvarte", "latitudDomicilio": 19.3900, "longitudDomicilio": -99.1500, "clienteFrecuente": false }
   ]
   ```

5. **Crear `api/ordenes.json`** con el contenido de la sección 3.5.

6. **Crear `manifest.json`**:

   ```json
   {
     "name": "TechFix Campo",
     "short_name": "TechFix",
     "description": "Recepción, diagnóstico en sitio y trazabilidad de reparaciones.",
     "start_url": "./index.html",
     "scope": "./",
     "display": "standalone",
     "background_color": "#0f172a",
     "theme_color": "#0f172a",
     "orientation": "portrait",
     "icons": [
       { "src": "./icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable" },
       { "src": "./icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
     ]
   }
   ```

7. **Crear `index.html`** copiando el bloque de la sección 3.6 sin cambiar ni un `id`.

8. **Crear `styles.css`** mobile-first. Debe incluir las clases usadas en el HTML: `.topbar`, `.marca`, `.acciones-topbar`, `.badge` con `.online` / `.offline` / `.pendiente` / `.sincronizado`, `.tabs`, `.tab`, `.activo`, `.vista`, `.tarjeta`, `.check`, `.grupo-checks`, `.galeria`, `.fila-botones`, `.aviso`, `.aviso-error`, `.mensaje`, `.texto-suave`, `.lista-servicios`, `.resumen`, `.lista-ordenes`, `.orden`, `.orden-cabecera`, `.orden-acciones`, `.metricas`, `.metrica`, `.metrica-valor`, `.metrica-etiqueta`, `.lista-fallas`, `.barra-seccion`, `.etiqueta-grupo`, `.btn-principal`. Un solo punto de quiebre en 720 px para escritorio. Nada de animaciones ni fuentes externas.

9. **Crear `app.js`** con estas funciones y su inicialización:

   - `verificarEntornoIOS()`: detecta `/iPad|iPhone|iPod/` y `window.navigator.standalone` o `matchMedia('(display-mode: standalone)')`; si es iOS y no está instalada, muestra `#instrucciones-ios`. El botón `#btn-cerrar-ios` la vuelve a ocultar.
   - `inicializarInstalacion()`: guarda el evento `beforeinstallprompt`, muestra `#btn-instalar` y al hacer clic llama `prompt()` y encadena `.userChoice.then(...)`.
   - `inicializarNavegacion()`: alterna `.activa` entre `.tab` y `.vista` según `data-vista`.
   - `actualizarIndicadorRed()`: pinta `#badge-red` con "En línea" / "Sin conexión" y las clases `online` / `offline`.
   - `registrarServiceWorker()`: `navigator.serviceWorker.register('./sw.js')` dentro de `if ('serviceWorker' in navigator)`.
   - Escuchar `online` y `offline` para el indicador. No se sincroniza nada aquí: eso es de la parte 3.

10. **Crear `sw.js`** con esta estructura, en este orden:

    ```js
    importScripts('./db-helper.js');

    const CACHE_STATIC_NAME   = 'techfix-static-v1';
    const CACHE_CATALOGO_NAME = 'techfix-catalogo-v1';
    const CACHE_DYNAMIC_NAME  = 'techfix-dynamic-v1';
    const DYNAMIC_LIMIT = 25;
    const TTL_CATALOGO = 12 * 60 * 60;
    const TTL_CLIENTES = 24 * 60 * 60;

    const STATIC_FILES = [
      './', './index.html', './styles.css', './manifest.json',
      './db-helper.js', './camera-helper.js', './geo-helper.js',
      './cotizador.js', './sync.js', './recepcion.js', './panel.js', './app.js',
      './icons/icon-192.png', './icons/icon-512.png'
    ];
    ```

    - `install`: `caches.open(CACHE_STATIC_NAME)` + `cache.addAll(STATIC_FILES)` + `self.skipWaiting()`.
    - `activate`: purga con lista blanca (`[CACHE_STATIC_NAME, CACHE_CATALOGO_NAME, CACHE_DYNAMIC_NAME]`) y termina con `self.clients.claim()`.
    - `limpiarCacheLimitado(nombreCache, maxElementos)`: FIFO recursivo que borra `keys[0]` mientras se supere el límite.
    - `crearRespuestaConTimestamp(respuestaOriginal)`: copia las cabeceras, agrega `x-sw-timestamp` con `Date.now()`, lee `.blob()` y devuelve una `Response` nueva.
    - `esRespuestaFresca(respuesta, maxSegundos)`: compara `x-sw-timestamp` contra la hora actual.
    - `cacheFirst(request)`: shell de la aplicación.
    - `cacheFirstConTTL(request, maxSegundos)`: catálogo, clientes y técnicos.
    - `networkFirst(request)`: `./api/ordenes.json`, guarda en `techfix-dynamic-v1` y llama a `limpiarCacheLimitado` con 25.
    - Router `fetch`:

      ```js
      self.addEventListener('fetch', (event) => {
        const url = new URL(event.request.url);
        if (event.request.method !== 'GET') return;
        if (url.origin !== location.origin) return;

        if (url.pathname.endsWith('/api/ordenes.json')) {
          event.respondWith(networkFirst(event.request));
          return;
        }
        if (url.pathname.endsWith('/api/catalogo.json')) {
          event.respondWith(cacheFirstConTTL(event.request, TTL_CATALOGO));
          return;
        }
        if (url.pathname.endsWith('/api/clientes.json') || url.pathname.endsWith('/api/tecnicos.json')) {
          event.respondWith(cacheFirstConTTL(event.request, TTL_CLIENTES));
          return;
        }
        if (url.pathname.includes('/api/')) return;

        event.respondWith(cacheFirst(event.request));
      });
      ```

    - Al final del archivo, dejar el hueco marcado (la parte 3 lo reemplaza, nadie más lo toca):

      ```js
      // --- INICIO BLOQUE PARTE 3: sincronización en segundo plano ---
      // --- FIN BLOQUE PARTE 3 ---
      ```

11. **Crear los stubs** de los módulos que harán las otras partes, con la cabecera y las firmas exactas. Sirven para que la aplicación no marque errores mientras las demás partes avanzan.

    `db-helper.js`:

    ```js
    // db-helper.js - Acceso a IndexedDB (Parte 2)

    const DB_NAME = 'techfix-db';
    const DB_VERSION = 1;
    const API_ORDENES_URL = 'https://jsonplaceholder.typicode.com/posts';

    function abrirDB(){ return Promise.resolve(null); }
    function guardarRegistro(nombreStore, datos){ return Promise.resolve(null); }
    function obtenerTodos(nombreStore){ return Promise.resolve([]); }
    function obtenerPorId(nombreStore, llave){ return Promise.resolve(null); }
    function obtenerPorIndice(nombreStore, indice, valor){ return Promise.resolve([]); }
    function actualizarRegistro(nombreStore, datos){ return Promise.resolve(true); }
    function eliminarRegistro(nombreStore, llave){ return Promise.resolve(true); }
    function actualizarOrden(folioOrden, cambios){ return Promise.resolve(null); }
    function prepararPayloadOrden(orden){ return orden; }
    ```

    `recepcion.js`:

    ```js
    // recepcion.js - Formulario de recepción y bandeja de órdenes (Parte 2)

    function cargarClientes(){ return Promise.resolve(); }
    function cargarTecnicos(){ return Promise.resolve(); }
    function renderizarOrdenes(){}
    function purgarSincronizadas(){}
    ```

    `camera-helper.js`:

    ```js
    // camera-helper.js - Cámara y evidencia fotográfica (Parte 3)

    function iniciarCamara(modo){ return Promise.resolve(); }
    function detenerCamaraActiva(){}
    function capturarFoto(){ return Promise.resolve(null); }
    function obtenerFotosEvidencia(){ return []; }
    function limpiarEvidencia(){}
    ```

    `geo-helper.js`:

    ```js
    // geo-helper.js - Geolocalización (Parte 3)

    function obtenerUbicacionActual(opciones){ return Promise.resolve(null); }
    function consultarEstadoPermisoGeo(){ return Promise.resolve('prompt'); }
    function calcularDistanciaMetros(lat1, lon1, lat2, lon2){ return 0; }
    function limpiarGeo(){}
    ```

    `sync.js`:

    ```js
    // sync.js - Sincronización (Parte 3)

    function registrarSyncOrdenes(){ return Promise.resolve(); }
    function sincronizarPendientesManual(){ return Promise.resolve(); }
    ```

    `cotizador.js`:

    ```js
    // cotizador.js - Cotización de servicios (Parte 4)

    function cargarCatalogo(){ return Promise.resolve([]); }
    function calcularTotales(){}
    function detectarGarantia(numeroSerie){ return Promise.resolve({ esGarantia: false, folioPrevio: null, dias: 0 }); }
    function reiniciarCotizador(){}
    ```

    `panel.js`:

    ```js
    // panel.js - Panel de taller (Parte 4)

    function importarHistorial(){ return Promise.resolve(); }
    function cambiarEstatusOrden(folioOrden, nuevoEstatus){ return Promise.resolve(); }
    function registrarPruebaFuncional(folioOrden){ return Promise.resolve(); }
    function liquidarOrden(folioOrden){ return Promise.resolve(); }
    function renderizarPanel(){}
    ```

12. **Crear `README.md`** con estos encabezados, en este orden, y completar solo los que le tocan a la parte 1:

    ```md
    # TechFix Campo

    ## Descripción
    ## Estructura de archivos
    ## Cómo probar en local
    ## Instalación en Android e iOS
    ## Base de datos (IndexedDB)
    ## Estrategias de caché (Service Worker)
    ## Sincronización en segundo plano
    ## Reglas de negocio
    ## Panel de taller
    ## Despliegue en GitHub Pages
    ## Créditos del equipo
    ```

    La parte 1 escribe: Descripción, Estructura, Cómo probar en local, Instalación, Estrategias de caché y Despliegue. Las demás secciones las completan las otras partes.

### 5.2 Lo que NO hace la parte 1

- No implementa cámara, geolocalización, IndexedDB, cotizador, sincronización ni métricas. Solo los stubs.
- No cambia `DB_NAME`, `CACHE_*` ni ningún `id`.
- No despliega en GitHub Pages ni toca la configuración del repositorio.

### 5.3 Verificación de la parte 1

1. Abrir la app y comprobar que no hay errores en la consola.
2. DevTools → Application → Manifest: sin advertencias, con los dos iconos.
3. DevTools → Application → Service Workers: activo, con scope en el subdirectorio.
4. Cache Storage: `techfix-static-v1` contiene el App Shell completo.
5. Modo Offline + recargar: la app abre y las tres pestañas cambian de vista.
6. DevTools → Network: al pedir `./api/catalogo.json` la respuesta trae `x-sw-timestamp`.
7. Desconectar la red y recargar: el catálogo sigue saliendo desde `techfix-catalogo-v1`.
8. En Safari de iPhone (o con el user agent simulado): aparece la guía de instalación.
9. Buscar `async` y `await` en el proyecto: no debe haber ninguna coincidencia.

### 5.4 Preguntas de defensa de la parte 1

- ¿Por qué el App Shell usa `Cache First` y `./api/ordenes.json` usa `Network First`?
- ¿Por qué no se puede modificar la `Response` original y hay que clonarla con `.blob()`?
- Si en `activate` no se purgan las cachés viejas, ¿qué versión de los archivos vería el usuario?
- ¿Qué pasaría si en `register()` se usara `'/sw.js'` en vez de `'./sw.js'`?

---

## 6. PARTE 2 — Persistencia con IndexedDB y patrón Outbox

Dueña de: `db-helper.js` y `recepcion.js`.
Requiere que la parte 1 esté integrada.

### 6.1 Tareas

1. **Verificar la base**: `index.html` tiene todos los `id` del contrato, existen `api/*.json` y los stubs de los módulos.

2. **Escribir `db-helper.js`** completo, sin tocar el DOM, porque el mismo archivo se carga en el Service Worker con `importScripts`.

   - `abrirDB()`: `new Promise` sobre `indexedDB.open(DB_NAME, DB_VERSION)`. En `onupgradeneeded` crear los cuatro stores con sus índices exactos. Resolver en `onsuccess`, rechazar en `onerror`.
   - `guardarRegistro(nombreStore, datos)`: transacción `readwrite`, `store.add(datos)`, resolver en `tx.oncomplete` con la llave generada.
   - `obtenerTodos(nombreStore)`: transacción `readonly`, `store.getAll()`, resolver en `req.onsuccess`.
   - `obtenerPorId(nombreStore, llave)`: `store.get(llave)`, resolver con el objeto o `null`.
   - `obtenerPorIndice(nombreStore, indice, valor)`: `store.index(indice).getAll(valor)`.
   - `actualizarRegistro(nombreStore, datos)`: `store.put(datos)`, resolver en `tx.oncomplete`.
   - `eliminarRegistro(nombreStore, llave)`: `store.delete(llave)`, resolver en `tx.oncomplete`.
   - `actualizarOrden(folioOrden, cambios)`: lee la orden con `obtenerPorId`, aplica los cambios y guarda con `actualizarRegistro`. **RN-07**: si la orden tiene `estatusSync === 'sincronizado'`, solo se aplican estas llaves:

     ```js
     const CAMPOS_EDITABLES_SINCRONIZADA = [
       'estatusReparacion', 'estatusSync', 'pruebaFuncional',
       'anticipoPagado', 'saldoPendiente', 'fechaEntrega', 'historialEstatus'
     ];
     ```

     Cualquier otro campo se ignora y se avisa por consola. La función devuelve la orden actualizada.
   - `prepararPayloadOrden(orden)`: devuelve una copia sin `equipo.fotosEvidenciaBase64`, con `equipo.totalFotos` y sin datos que no viajan al servidor simulado.

3. **Escribir `recepcion.js`**:

   - `cargarClientes()`: primero `obtenerTodos('clientes_frecuentes')`; si está vacío, `fetch('./api/clientes.json')`, guarda cada cliente con `guardarRegistro` y pinta. Guarda la lista en una variable del módulo (`clientesCache`) para poder mostrar el nombre del cliente en la bandeja sin volver a consultar la base. Pinta `#id-cliente` con una opción por cliente, guardando `data-lat`, `data-lng` y `data-direccion`. Al cambiar la selección, escribe `#datos-cliente` con nombre, teléfono y dirección.
   - `cargarTecnicos()`: `fetch('./api/tecnicos.json')`, pinta solo los `activo: true` en `#id-tecnico`. Si la red falla, el Service Worker responde desde su caché.
   - `manejarEnvioOrden(evento)`:

     1. `evento.preventDefault()`.
     2. Validar cliente, técnico, serie, tipo, marca, modelo, falla y condición. Si falta algo, mensaje en `#mensaje-formulario` y `return`.
     3. **RN-01**: leer `JSON.parse(#fotos-evidencia.value || '[]')`. Si hay menos de 1 foto, bloquear con el mensaje "Agrega al menos una foto del equipo".
     4. **RN-03**: si `#es-domicilio` está marcado, exigir `#geo-metodo` distinto de vacío y, si `#geo-alerta` es `"true"`, exigir `#geo-nota`. Si el método es `manual`, exigir `#geo-referencia`.
     5. **RN-05**: si el total es mayor a 1500 y no es garantía, comprobar que el anticipo sea al menos el 30 %. Si no, bloquear.
     6. Armar la orden completa según el modelo, con `folioOrden: 'TF-' + Date.now()`, `estatusSync: 'pendiente'` y `historialEstatus` con el evento `recibido`. Los servicios se leen de los checkboxes marcados (`.check-servicio:checked`): por cada uno se guarda `{ codigoServicio: value, descripcion: data-descripcion, costoManoObra: Number(data-mano-obra), costoRefaccionBase: Number(data-refaccion) }`. Los accesorios se leen de `input[name="accesorios"]:checked`.
     7. Guardar la bitácora de recepción en `bitacora_taller`.
     8. Llamar a `enviarOrden(orden)`.
     9. Al terminar: `limpiarEvidencia()`, `limpiarGeo()`, `reiniciarCotizador()`, `form.reset()`, `renderizarOrdenes()` y mensaje de éxito.

   - `enviarOrden(orden)`: `fetch(API_ORDENES_URL, { method: 'POST', ... })` con `prepararPayloadOrden(orden)`. Si responde `ok`, guardar la orden con `estatusSync: 'sincronizado'`. En `.catch()`, guardar con `'pendiente'` y llamar a `registrarSyncOrdenes()`. En ambos casos, al final `renderizarOrdenes()`.
   - `renderizarOrdenes()`: `obtenerTodos('outbox_ordenes')`, ordenar por `fechaRecepcion` descendente y pintar `#lista-ordenes`. Cada orden se pinta exactamente así:

     ```html
     <li class="orden" data-folio="TF-1730000000000" data-sync="pendiente">
       <div class="orden-cabecera">
         <strong>TF-1730000000000</strong>
         <span class="badge pendiente">pendiente</span>
         <span class="badge estatus-recibido">recibido</span>
       </div>
       <p>SN-001 · Lenovo ThinkPad E14 · María López</p>
       <p>$1,900.00 · saldo $1,330.00</p>
       <p class="texto-suave">2 fotos · GPS · 05/12/2026, 10:30</p>
       <p class="texto-suave">Datos de recepción bloqueados</p>
       <div class="orden-acciones">
         <button type="button" data-accion="diagnostico">Diagnóstico</button>
         <button type="button" data-accion="reparado">Reparado</button>
         <button type="button" data-accion="prueba">Prueba funcional</button>
         <button type="button" data-accion="liquidar">Liquidar</button>
         <button type="button" data-accion="entregado">Entregar</button>
       </div>
     </li>
     ```

     Los botones no los programa esta parte: solo se pintan para que la parte 4 los escuche por delegación. La nota "Datos de recepción bloqueados" aparece solo si `estatusSync === 'sincronizado'`. Si hay más de 3 fotos, `fotos` se muestra igual; el límite lo controla la parte 3.
   - `purgarSincronizadas()`: borrar con `Promise.all` todas las órdenes con `estatusSync === 'sincronizado'`, volver a pintar y avisar en `#mensaje-ordenes`.
   - Inicialización: en `DOMContentLoaded`, si existe `#form-recepcion`, conectar el `submit`, el botón `#btn-purgar`, y encadenar `Promise.all([cargarClientes(), cargarTecnicos()]).then(renderizarOrdenes)`.

4. **No tocar**: `index.html`, `styles.css`, `sw.js`, `app.js` ni los archivos de las partes 3 y 4.

### 6.2 Verificación de la parte 2

1. DevTools → Application → IndexedDB → `techfix-db`: aparecen los cuatro stores.
2. Guardar una orden sin fotos: se bloquea con mensaje (RN-01).
3. Guardar una orden con foto, en modo Offline: queda en `outbox_ordenes` con `estatusSync: 'pendiente'`.
4. Recargar la página: la orden sigue en `#lista-ordenes`.
5. Con red, guardar otra orden: queda `'sincronizado'` y el POST se ve en Network.
6. "Purgar sincronizadas" elimina solo las sincronizadas.
7. En DevTools, editar una orden sincronizada desde código y comprobar que `actualizarOrden` ignora los campos bloqueados (RN-07).

### 6.3 Preguntas de defensa de la parte 2

- ¿Por qué se resuelve la promesa en `tx.oncomplete` y no en `req.onsuccess`?
- ¿Por qué `get` y `put` pueden convivir en la misma transacción `readwrite`, y qué pasaría en `readonly`?
- ¿Qué ocurre si se agrega un store nuevo sin subir `DB_VERSION`?
- ¿Cómo evita `actualizarOrden` que se modifiquen las fotos de una orden ya sincronizada?

---

## 7. PARTE 3 — Sincronización en segundo plano y módulos de hardware

Dueña de: `camera-helper.js`, `geo-helper.js`, `sync.js` y el bloque marcado de `sw.js`.
Requiere que la parte 2 esté integrada.

### 7.1 Tareas

1. **Verificar la base**: `db-helper.js` ya abre los stores reales y las órdenes se guardan en IndexedDB.

2. **Escribir `camera-helper.js`**:

   - Estado del módulo: `streamActual`, `modoCamaraActual = 'environment'` y `fotosEvidencia = []`.
   - `iniciarCamara(modo)`: primero `detenerCamaraActiva()`, luego `getUserMedia({ video: { facingMode: modo }, audio: false })`. Asignar el stream a `#visor-camara`, mostrar `#panel-camara` y ocultar `#aviso-camara`. En `.catch`, distinguir `NotAllowedError` y `NotFoundError` con mensajes en `#mensaje-camara`.
   - `detenerCamaraActiva()`: `getTracks().forEach(track => track.stop())`, `srcObject = null`, `streamActual = null`.
   - `capturarFoto()`: dibujar el frame en `#canvas-foto` con ancho máximo 800 px manteniendo proporción y `toDataURL('image/jpeg', 0.7)`. **Apagar la cámara inmediatamente después** con `detenerCamaraActiva()`. Agregar la imagen a `fotosEvidencia`, actualizar `#fotos-evidencia` con `JSON.stringify`, pintar la miniatura en `#galeria-fotos`, actualizar `#contador-fotos` y deshabilitar `#btn-preparar-camara` al llegar a 3. Devolver una promesa con `{ base64, ancho, alto, pesoKB }`.
   - `obtenerFotosEvidencia()`: devuelve una copia del arreglo.
   - `limpiarEvidencia()`: vacía el arreglo, la galería, el contador y el campo oculto; vuelve a habilitar el botón.
   - Inicialización: el clic en `#btn-preparar-camara` solo muestra `#aviso-camara` (nunca se pide permiso al cargar la página). `#btn-confirmar-camara` arranca la cámara, `#btn-cancelar-camara` cierra el aviso, `#btn-capturar-foto` llama a `capturarFoto()`, `#btn-alternar-camara` invierte `modoCamaraActual` y `#btn-apagar-camara` apaga y cierra el panel.

3. **Escribir `geo-helper.js`**:

   - `traducirErrorGeolocalizacion(error)`: códigos 1, 2 y 3 con mensajes claros.
   - `obtenerUbicacionActual(opciones)`: `new Promise` sobre `getCurrentPosition`, con `enableHighAccuracy: true`, `timeout: 8000` y `maximumAge: 30000`. Resolver con `{ latitud, longitud, precisionMetros, timestamp }`.
   - `consultarEstadoPermisoGeo()`: si no existe `navigator.permissions`, resolver `'prompt'`.
   - `calcularDistanciaMetros(lat1, lon1, lat2, lon2)`: fórmula de Haversine, resultado en metros.
   - `limpiarGeo()`: limpia los cinco campos ocultos, `#geo-referencia`, `#geo-nota`, `#resultado-geo`, oculta `#alerta-ubicacion` y `#panel-geo-manual`.
   - Inicialización:
     - `#es-domicilio` muestra u oculta `#bloque-domicilio`.
     - `#btn-preparar-geo` consulta el permiso. Si es `granted`, pide la ubicación; si es `prompt`, muestra `#aviso-geo`; si es `denied`, abre el plan B manual.
     - `#btn-confirmar-geo` llama a `obtenerUbicacionActual()`. Al resolver: llenar `#geo-lat`, `#geo-lng`, `#geo-precision`, `#geo-metodo = 'gps'`. Leer las coordenadas del cliente desde la opción seleccionada de `#id-cliente` (`data-lat`, `data-lng`). Calcular la distancia.
     - **RN-03**: si `precisionMetros <= 50` y la distancia supera 200 m, mostrar `#alerta-ubicacion` y poner `#geo-alerta = 'true'`. Si la precisión es mayor a 50 m, mostrar "Ubicación aproximada" y no marcar discrepancia.
     - Si falla el GPS o el usuario elige el plan B: mostrar `#panel-geo-manual`, poner `#geo-metodo = 'manual'` y guardar la referencia de `#geo-referencia`.
     - Mostrar en `#resultado-geo` la latitud, la longitud y la etiqueta de precisión ("Precisión alta" si es menor a 30 m, "Ubicación aproximada" si es mayor).

4. **Escribir `sync.js`**:

   - `registrarSyncOrdenes()`: si existe `serviceWorker` y `'SyncManager' in window`, usar `navigator.serviceWorker.ready` y `registro.sync.register('techfix-sync-ordenes')`. Si no, no hace nada: el respaldo es el evento `online`.
   - `sincronizarPendientesManual()`: lee con `obtenerTodos('outbox_ordenes')`, filtra `estatusSync === 'pendiente'`, envía cada una con `fetch(API_ORDENES_URL)` usando `prepararPayloadOrden`, marca con `actualizarOrden(folio, { estatusSync: 'sincronizado' })` dentro de un `Promise.all` y termina con `renderizarOrdenes()` y `renderizarPanel()`.
   - Inicialización: escuchar `navigator.serviceWorker.addEventListener('message', ...)` y, cuando llegue `ORDENES_SINCRONIZADAS`, volver a pintar órdenes y panel. Escuchar `online` y ejecutar `sincronizarPendientesManual()` **solo si `!('SyncManager' in window)`**, para no duplicar envíos con el Service Worker.

5. **Agregar el bloque de sincronización en `sw.js`**, únicamente entre las marcas de la parte 3:

   ```js
   // --- INICIO BLOQUE PARTE 3: sincronización en segundo plano ---

   function notificarClientesSincronizacion(){
     return self.clients.matchAll({ type: 'window', includeUncontrolled: true })
       .then((clientes) => {
         clientes.forEach((cliente) => {
           cliente.postMessage({ tipo: 'ORDENES_SINCRONIZADAS', timestamp: Date.now() });
         });
       });
   }

   function sincronizarOrdenesSW(){
     return obtenerTodos('outbox_ordenes')
       .then((ordenes) => {
         const pendientes = ordenes.filter((item) => item.estatusSync === 'pendiente');
         if (pendientes.length === 0) return;

         const envios = pendientes.map((orden) => {
           return fetch(API_ORDENES_URL, {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify(prepararPayloadOrden(orden))
           })
             .then((respuesta) => {
               if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
               return actualizarOrden(orden.folioOrden, { estatusSync: 'sincronizado' });
             });
         });

         return Promise.all(envios).then(notificarClientesSincronizacion);
       });
   }

   self.addEventListener('sync', (event) => {
     if (event.tag !== 'techfix-sync-ordenes') return;
     event.waitUntil(
       sincronizarOrdenesSW().catch((error) => {
         console.error('[SW] Falló la sincronización, el navegador reintentará:', error);
         throw error;
       })
     );
   });

   // --- FIN BLOQUE PARTE 3 ---
   ```

   Si hiciera falta otro ajuste en `sw.js`, solo se permite dentro de ese bloque.

6. **No tocar**: `index.html`, `styles.css`, ni los archivos de las otras partes.

### 7.2 Verificación de la parte 3

1. Al abrir la app no aparece ningún diálogo de cámara ni de ubicación.
2. "Agregar foto" muestra primero la tarjeta de pre-permiso.
3. Capturar 3 fotos: el botón se deshabilita y no permite la cuarta.
4. En DevTools → Application → IndexedDB, la foto guardada pesa menos que la original y el ancho es 800 px o menos.
5. Tras capturar, el LED de la cámara se apaga (`track.stop()`).
6. "Cambiar cámara" funciona en el teléfono sin congelarse.
7. Con domicilio marcado, "Registrar mi ubicación" pide permiso solo después del segundo clic.
8. Si la distancia supera 200 m, aparece la alerta y no se puede guardar sin nota.
9. Guardar una orden en modo Offline, cerrar la pestaña, reconectar: el evento `sync` envía la orden y al reabrir aparece `sincronizado`.
10. En un navegador sin `SyncManager`, el evento `online` hace el reenvío y no se duplica con el Service Worker.

### 7.3 Preguntas de defensa de la parte 3

- ¿Por qué el `<video>` necesita `autoplay playsinline muted`?
- ¿Por qué se ejecuta `track.stop()` antes de alternar de cámara?
- ¿Por qué el evento `online` está condicionado con `!('SyncManager' in window)`?
- ¿Por qué el Service Worker no puede llamar a `renderizarOrdenes()` y cómo lo resuelve `postMessage`?
- ¿Por qué relanzar el error dentro del `sync` hace que el navegador reintente?

---

## 8. PARTE 4 — Cotizador, estatus y panel de taller

Dueña de: `cotizador.js`, `panel.js` y las secciones de README "Reglas de negocio" y "Panel de taller" (más los créditos del equipo).
Requiere que la parte 3 esté integrada.

### 8.1 Tareas

1. **Verificar la base**: las órdenes se guardan, la cámara y el GPS llenan sus campos ocultos y la sincronización funciona.

2. **Escribir `cotizador.js`**:

   - `cargarCatalogo()`: `obtenerTodos('catalogo_servicios')`; si está vacío, `fetch('./api/catalogo.json')`, guardar cada servicio y devolver la lista. Si la respuesta no es `ok` o no es un arreglo, devolver una lista vacía.
   - Pintar `#lista-servicios` con un checkbox por servicio:

     ```html
     <label class="check-servicio-item">
       <input type="checkbox" class="check-servicio" value="CS-03"
              data-descripcion="Cambio de pantalla de celular"
              data-mano-obra="400" data-refaccion="1500">
       Cambio de pantalla de celular — $1,900.00
     </label>
     ```

   - `calcularTotales()`:
     - Sumar mano de obra y refacciones de los checkboxes marcados.
     - Si `#es-garantia` vale `"true"`, la mano de obra se muestra en $0.00 (**RN-04**).
     - Escribir `#total-mano-obra-texto`, `#total-refacciones-texto`, `#total-costo-texto` y el oculto `#costo-total`.
     - **RN-05**: si el total supera $1,500 y no es garantía, mostrar `#campo-anticipo`, calcular el mínimo del 30 %, escribirlo en `#mensaje-anticipo` y deshabilitar `#btn-guardar-orden` mientras el anticipo sea menor al mínimo. Si no aplica, ocultar el campo y poner el anticipo en 0.
     - Calcular y escribir `#saldo-pendiente-valor` y `#saldo-pendiente-texto`.
   - `detectarGarantia(numeroSerie)`: `obtenerPorIndice('bitacora_taller', 'por_serie', numeroSerie)`, filtrar los registros con `estatusReparacion === 'entregado'` y `Date.now() - fecha < 30 días`, tomar el más reciente y devolver `{ esGarantia, folioPrevio, dias }`. Si hay garantía, escribir `#es-garantia = 'true'`, mostrar `#aviso-garantia` con el folio y los días, y recalcular totales. Si no, dejarlo en `"false"` y ocultar el aviso.
   - `reiniciarCotizador()`: desmarcar servicios, volver los totales a $0.00, poner `#es-garantia` en `"false"`, ocultar `#campo-anticipo` y `#aviso-garantia`, limpiar `#mensaje-anticipo` y habilitar el botón de guardar.
   - Inicialización: cargar catálogo y pintar; escuchar `change` en `#lista-servicios` y en `#anticipo-pagado` para recalcular; escuchar `change` en `#numero-serie` para `detectarGarantia`.

3. **Escribir `panel.js`**:

   - `importarHistorial()`: `fetch('./api/ordenes.json')`. Por cada registro, si no existe una orden con ese `folioOrden`, calcular `fechaEntrega = Date.now() - diasAtras * 86400000` y `fechaRecepcion = fechaEntrega - 2 * 86400000`, y guardar en `outbox_ordenes` una orden completa con estos valores fijos: `idCliente: 3`, `idTecnicoAsignado: 'T01'`, `esDomicilio: false`, `serviciosCotizados: []`, `esGarantia: false`, `geolocalizacionRecepcion: null`, `alertaUbicacion: false`, `equipo` con los datos del registro y `fotosEvidenciaBase64: []`, `accesoriosRecibidos: []`, `condicionEstetica: 'sin_danos'`. Además, `estatusSync: 'sincronizado'`, `estatusReparacion: 'entregado'`, `pruebaFuncional: true`, `anticipoPagado = costoTotal`, `saldoPendiente: 0` y `historialEstatus` con recepción y entrega. Guardar también en `bitacora_taller` el evento `entrega` si no existe por `por_folio`. En `.catch` solo avisar por consola: sin red no se importa historial.
   - `cambiarEstatusOrden(folioOrden, nuevoEstatus)`:
     - Leer la orden con `obtenerPorId`.
     - Validar el orden de los estados: `recibido → diagnostico → reparado → entregado`. Si no corresponde, mensaje en `#mensaje-ordenes` y salir.
     - **RN-06**: para `entregado`, exigir `saldoPendiente <= 0` y `pruebaFuncional === true`. Si no, mensaje explicando qué falta y salir.
     - Actualizar con `actualizarOrden` los campos `estatusReparacion`, `estatusSync: 'pendiente'`, `fechaEntrega` (solo al entregar) y `historialEstatus` con el nuevo evento. Esto cumple **RN-07**: solo cambia el estatus y vuelve a la cola.
     - Guardar el evento en `bitacora_taller` con `tipoEvento: 'cambio_estatus'` (o `'entrega'`).
     - Llamar a `registrarSyncOrdenes()`, luego a `renderizarOrdenes()` y `renderizarPanel()`.
   - `registrarPruebaFuncional(folioOrden)`: alternar `pruebaFuncional` con `actualizarOrden` y avisar en `#mensaje-ordenes`.
   - `liquidarOrden(folioOrden)`: poner `anticipoPagado = costoTotal` y `saldoPendiente = 0` con `actualizarOrden`. Es la forma de simular el pago antes de entregar.
   - `renderizarPanel()`: `obtenerTodos('outbox_ordenes')` y calcular:
     - Total de órdenes.
     - Órdenes pendientes de sincronizar.
     - Órdenes en garantía.
     - Tiempo promedio de atención en horas de las entregadas: `(fechaEntrega - fechaRecepcion) / 3600000`.
     - Fallas más frecuentes: agrupar `equipo.fallaReportada` en minúsculas y mostrar las cinco primeras con su conteo.
     Pintar `#panel-metricas` con bloques `.metrica` y `#lista-fallas` con un `<li>` por falla.
   - Delegación de eventos en `#lista-ordenes`: leer `event.target.dataset.accion` y el `data-folio` del `li` más cercano (`.closest('.orden')`), y llamar a la función correspondiente (`diagnostico` y `reparado` y `entregado` van a `cambiarEstatusOrden`).
   - Inicialización: `importarHistorial().then(...)` y luego pintar panel y órdenes; el botón `#btn-actualizar-panel` vuelve a calcular.

4. **Completar el README** en las secciones "Reglas de negocio" y "Panel de taller", y llenar "Créditos del equipo" con los cuatro nombres reales (pedirlos al equipo, no inventarlos).

5. **No tocar**: `index.html`, `styles.css`, `sw.js`, `db-helper.js`, `recepcion.js`, `camera-helper.js`, `geo-helper.js` ni `sync.js`.

### 8.2 Verificación de la parte 4

1. Marcar CS-03: total $1,900, aparece el campo de anticipo y el mínimo es $570 (30 %). Con $500 no se puede guardar; con $570 sí.
2. Escribir `SN-DEMO-001`: aparece el aviso de garantía con el folio `TF-0001` y la mano de obra queda en $0.00.
3. Escribir `SN-DEMO-002`: no hay garantía (45 días).
4. En Órdenes, cambiar una orden de `recibido` a `diagnostico` y luego a `reparado`.
5. Intentar "Entregar" con saldo pendiente: se bloquea (RN-06).
6. "Liquidar" y luego "Prueba funcional" permiten entregar.
7. Panel: se ven las órdenes importadas del historial, el promedio de horas y las fallas más frecuentes.
8. Cambiar el estatus de una orden sincronizada: se conservan fotos, serie y coordenadas (RN-07) y la orden vuelve a `pendiente`.

### 8.3 Preguntas de defensa de la parte 4

- ¿Cómo se calcula el total y por qué las tarifas no se pueden editar a mano?
- ¿Cómo se detecta una garantía y por qué se usa la bitácora y no solo la orden?
- ¿Por qué "Entregar" exige saldo cero y prueba funcional?
- ¿Qué campos se actualizan al cambiar el estatus de una orden ya sincronizada y por qué?

---

## 9. Git, autoría y despliegue

### 9.1 Ramas

Cada parte trabaja en su propia rama y el dueño del repositorio integra a `main` en orden.

```bash
git checkout main
git pull
git checkout -b parte-1
# programar
git add .
git commit -m "Parte 1: app shell, manifiesto y estrategias de cache"
git push -u origin parte-1
```

Para las partes 2, 3 y 4, igual pero cambiando el número en la rama y en el mensaje. La rama de cada parte debe salir de `main` ya actualizado con las partes anteriores.

### 9.2 Reglas de autoría

- Cada integrante configura su identidad antes de commitear:

  ```bash
  git config user.name "Nombre Apellido"
  git config user.email "correo@ejemplo.com"
  ```

- Los commits se firman con el nombre real de la persona. No se agrega `Co-Authored-By`, ni `Generated with`, ni `Powered by`, ni créditos a asistentes, generadores de código o herramientas externas.
- No se usan mensajes de commit genéricos ("update", "fix"). Se describe el módulo: "Parte 2: wrapper de IndexedDB y registro de ordenes".
- El README no menciona herramientas de generación de código. Solo explica el proyecto y las decisiones técnicas.
- No se reescribe el historial: nada de `git commit --amend` sobre commits ya subidos, `push --force` ni `reset --hard`.
- No se borran ni renombran archivos de otras partes.

### 9.3 Despliegue

El despliegue en GitHub Pages lo hace el dueño del repositorio cuando estén las cuatro partes integradas. Ninguna parte:

- crea ramas `gh-pages` ni workflows de GitHub Actions;
- cambia la configuración de Pages;
- sube credenciales, tokens o archivos `.env`.

---

## 10. Lista de verificación final del equipo

Antes de la defensa, con las cuatro partes integradas:

1. La PWA se instala desde el teléfono y abre en modo `standalone`.
2. Con modo avión, la app abre, permite registrar una orden completa y tomar fotos.
3. Ninguna petición usa rutas absolutas (`/`).
4. No hay `async` ni `await` en ningún archivo:

   ```bash
   grep -rn "async\|await" --include="*.js" .
   ```

5. No hay librerías externas ni `package.json`.
6. En DevTools → Application se ven las tres cachés con el nombre correcto y `x-sw-timestamp` en el catálogo.
7. La orden creada offline queda `pendiente`; al volver la red y cerrar la pestaña, el `sync` la envía.
8. Las siete reglas de negocio se pueden demostrar en menos de cinco minutos.
9. El panel muestra órdenes importadas, promedio de atención y fallas frecuentes.
10. El README explica los cuatro stores y las estrategias de caché.
11. `git log --format="%an %s"` muestra commits de los cuatro integrantes.
12. No aparece ninguna mención a herramientas de generación en código, README ni commits.

## 11. Guion de la demostración (5 minutos)

1. Instalar la PWA desde el teléfono y abrirla sin barra del navegador.
2. Activar modo avión.
3. Registrar una orden: cliente, técnico, serie `SN-DEMO-001`, foto con pre-permiso, domicilio con GPS (o plan B), servicio CS-03, anticipo del 30 %.
4. Guardar: la orden queda `pendiente` en la bandeja.
5. Cerrar la PWA por completo.
6. Desactivar modo avión y esperar el `sync`.
7. Volver a abrir: la orden aparece `sincronizado`, con las fotos intactas.
8. Cambiar el estatus a diagnóstico y mostrar que la recepción quedó bloqueada.
9. Abrir el panel y mostrar métricas.

## 12. Si el contrato no alcanza

Si una tarea necesita un elemento, una función o un nombre que no está en este archivo:

1. No inventarlo dentro de la parte.
2. Avisar al dueño del repositorio con la propuesta concreta.
3. Si el equipo lo aprueba, se actualiza `AGENTS.md` en un commit aparte y recién después se programa.
