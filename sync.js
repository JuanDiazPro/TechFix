// sync.js - Sincronización (Parte 3)
// Background Sync como respaldo principal; el evento online solo actúa sin SyncManager.

const TAG_SYNC_ORDENES = 'techfix-sync-ordenes';

function registrarSyncOrdenes() {
  // Sin Background Sync (Safari/iOS) no hay evento que despierte al Service Worker:
  // si hay red, se envía en el momento. Si no, el evento online hará el barrido.
  if (!('serviceWorker' in navigator) || !('SyncManager' in window)) {
    if (navigator.onLine) {
      return sincronizarPendientesManual();
    }
    return Promise.resolve();
  }

  return navigator.serviceWorker.ready
    .then((registro) => registro.sync.register(TAG_SYNC_ORDENES))
    .catch((error) => {
      console.warn('[TechFix] No se pudo registrar Background Sync:', error.message);
    });
}

function enviarOrdenPendiente(orden) {
  return fetch(API_ORDENES_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(prepararPayloadOrden(orden))
  })
    .then((respuesta) => {
      if (!respuesta.ok) {
        throw new Error('Respuesta ' + respuesta.status);
      }
      return actualizarOrden(orden.folioOrden, { estatusSync: 'sincronizado' });
    });
}

function sincronizarPendientesManual() {
  return obtenerTodos('outbox_ordenes')
    .then((ordenes) => {
      const pendientes = ordenes.filter((orden) => orden.estatusSync === 'pendiente');
      return Promise.all(pendientes.map((orden) => enviarOrdenPendiente(orden)))
        .then(() => pendientes.length);
    })
    .then((cantidad) => {
      if (cantidad > 0) {
        console.info('[TechFix] Órdenes sincronizadas manualmente:', cantidad);
      }
      if (typeof renderizarOrdenes === 'function') {
        renderizarOrdenes();
      }
      if (typeof renderizarPanel === 'function') {
        renderizarPanel();
      }
      return cantidad;
    })
    .catch((error) => {
      console.warn('[TechFix] La sincronización manual falló, las órdenes siguen en cola:', error.message);
      return 0;
    });
}

document.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (evento) => {
      if (evento.data && evento.data.tipo === 'ORDENES_SINCRONIZADAS') {
        if (typeof renderizarOrdenes === 'function') {
          renderizarOrdenes();
        }
        if (typeof renderizarPanel === 'function') {
          renderizarPanel();
        }
      }
    });
  }

  window.addEventListener('online', () => {
    // Con SyncManager el envío lo hace el Service Worker; duplicarlo aquí reenviaría las órdenes.
    if (!('SyncManager' in window)) {
      sincronizarPendientesManual();
    }
  });

  // En Safari/iOS, abrir la app cuando ya hay red no dispara el evento 'online',
  // así que se intenta un barrido al iniciar.
  if (!('SyncManager' in window)) {
    sincronizarPendientesManual();
  }
});
