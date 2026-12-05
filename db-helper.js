// db-helper.js - Acceso a IndexedDB (Parte 2)
// Se carga en la página y en el Service Worker (importScripts), por eso no toca el DOM.

const DB_NAME = 'techfix-db';
const DB_VERSION = 1;
const API_ORDENES_URL = 'https://jsonplaceholder.typicode.com/posts';

const CAMPOS_EDITABLES_SINCRONIZADA = [
  'estatusReparacion', 'estatusSync', 'pruebaFuncional',
  'anticipoPagado', 'saldoPendiente', 'fechaEntrega', 'historialEstatus'
];

function abrirDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    // Solo aquí se pueden crear stores e índices; corre cuando la base no existe o sube DB_VERSION.
    request.onupgradeneeded = (evento) => {
      const db = evento.target.result;

      if (!db.objectStoreNames.contains('catalogo_servicios')) {
        db.createObjectStore('catalogo_servicios', { keyPath: 'codigoServicio' });
      }

      if (!db.objectStoreNames.contains('clientes_frecuentes')) {
        db.createObjectStore('clientes_frecuentes', { keyPath: 'idCliente' });
      }

      if (!db.objectStoreNames.contains('outbox_ordenes')) {
        const outbox = db.createObjectStore('outbox_ordenes', { keyPath: 'folioOrden' });
        outbox.createIndex('por_estatus_sync', 'estatusSync', { unique: false });
        outbox.createIndex('por_serie', 'equipo.numeroSerie', { unique: false });
      }

      if (!db.objectStoreNames.contains('bitacora_taller')) {
        const bitacora = db.createObjectStore('bitacora_taller', { keyPath: 'id', autoIncrement: true });
        bitacora.createIndex('por_serie', 'numeroSerie', { unique: false });
        bitacora.createIndex('por_folio', 'folioOrden', { unique: false });
      }
    };

    request.onsuccess = (evento) => resolve(evento.target.result);
    request.onerror = (evento) => reject(evento.target.error);
  });
}

// Las escrituras se resuelven en tx.oncomplete: req.onsuccess no garantiza que el commit ya ocurrió.
function guardarRegistro(nombreStore, datos) {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(nombreStore, 'readwrite');
    const req = tx.objectStore(nombreStore).add(datos);
    let llave = null;

    req.onsuccess = () => { llave = req.result; };
    tx.oncomplete = () => resolve(llave);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

function obtenerTodos(nombreStore) {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(nombreStore, 'readonly');
    const req = tx.objectStore(nombreStore).getAll();

    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  }));
}

function obtenerPorId(nombreStore, llave) {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(nombreStore, 'readonly');
    const req = tx.objectStore(nombreStore).get(llave);

    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  }));
}

function obtenerPorIndice(nombreStore, indice, valor) {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(nombreStore, 'readonly');
    const req = tx.objectStore(nombreStore).index(indice).getAll(valor);

    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  }));
}

function actualizarRegistro(nombreStore, datos) {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(nombreStore, 'readwrite');
    tx.objectStore(nombreStore).put(datos);

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

function eliminarRegistro(nombreStore, llave) {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(nombreStore, 'readwrite');
    tx.objectStore(nombreStore).delete(llave);

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

// RN-07: una orden sincronizada conserva intactos los datos de recepción (equipo, fotos, cliente, GPS).
function actualizarOrden(folioOrden, cambios) {
  return obtenerPorId('outbox_ordenes', folioOrden).then((orden) => {
    if (!orden) {
      throw new Error('No existe la orden ' + folioOrden);
    }

    const bloqueada = orden.estatusSync === 'sincronizado';

    Object.keys(cambios).forEach((campo) => {
      if (bloqueada && CAMPOS_EDITABLES_SINCRONIZADA.indexOf(campo) === -1) {
        console.warn('[TechFix] Campo bloqueado en orden sincronizada, se ignora:', campo);
        return;
      }
      orden[campo] = cambios[campo];
    });

    return actualizarRegistro('outbox_ordenes', orden).then(() => orden);
  });
}

// Las fotos nunca salen del dispositivo: solo viaja el conteo.
function prepararPayloadOrden(orden) {
  const copia = JSON.parse(JSON.stringify(orden));
  const fotos = (orden.equipo && orden.equipo.fotosEvidenciaBase64) || [];

  if (copia.equipo) {
    delete copia.equipo.fotosEvidenciaBase64;
    copia.equipo.totalFotos = fotos.length;
  }

  delete copia.estatusSync;
  return copia;
}
