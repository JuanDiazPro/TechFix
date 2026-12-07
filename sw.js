// sw.js - Service Worker: App Shell, TTL y control de cuota

importScripts('./db-helper.js');

const CACHE_STATIC_NAME = 'techfix-static-v11';
const CACHE_CATALOGO_NAME = 'techfix-catalogo-v3';
const CACHE_DYNAMIC_NAME = 'techfix-dynamic-v1';
const DYNAMIC_LIMIT = 25;
const TTL_CATALOGO = 12 * 60 * 60;
const TTL_CLIENTES = 24 * 60 * 60;
const LISTA_BLANCA = [CACHE_STATIC_NAME, CACHE_CATALOGO_NAME, CACHE_DYNAMIC_NAME];

const STATIC_FILES = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './db-helper.js',
  './camera-helper.js',
  './geo-helper.js',
  './cotizador.js',
  './sync.js',
  './recepcion.js',
  './panel.js',
  './app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon-180.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_STATIC_NAME)
      .then((cache) => cache.addAll(STATIC_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((nombres) => {
        return Promise.all(
          nombres.map((nombre) => {
            if (!LISTA_BLANCA.includes(nombre)) {
              return caches.delete(nombre);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

function limpiarCacheLimitado(nombreCache, maxElementos) {
  return caches.open(nombreCache)
    .then((cache) => {
      return cache.keys()
        .then((llaves) => {
          if (llaves.length > maxElementos) {
            return cache.delete(llaves[0])
              .then(() => limpiarCacheLimitado(nombreCache, maxElementos));
          }
        });
    });
}

function crearRespuestaConTimestamp(respuestaOriginal) {
  const nuevasCabeceras = new Headers(respuestaOriginal.headers);
  nuevasCabeceras.append('x-sw-timestamp', Date.now().toString());

  return respuestaOriginal.blob()
    .then((cuerpo) => {
      return new Response(cuerpo, {
        status: respuestaOriginal.status,
        statusText: respuestaOriginal.statusText,
        headers: nuevasCabeceras
      });
    });
}

function esRespuestaFresca(respuesta, maxSegundos) {
  if (!respuesta) {
    return false;
  }

  const marca = respuesta.headers.get('x-sw-timestamp');
  if (!marca) {
    return false;
  }

  const edadSegundos = (Date.now() - parseInt(marca, 10)) / 1000;
  return edadSegundos < maxSegundos;
}

function cacheFirst(request) {
  return caches.match(request)
    .then((respuestaCache) => {
      if (respuestaCache) {
        return respuestaCache;
      }

      return fetch(request)
        .then((respuestaRed) => {
          if (respuestaRed && respuestaRed.status === 200 && respuestaRed.type === 'basic') {
            const copia = respuestaRed.clone();
            return caches.open(CACHE_STATIC_NAME)
              .then((cache) => cache.put(request, copia))
              .then(() => respuestaRed);
          }
          return respuestaRed;
        })
        .catch(() => {
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          throw new Error('Recurso no disponible sin conexión: ' + request.url);
        });
    });
}

function cacheFirstConTTL(request, maxSegundos) {
  return caches.match(request)
    .then((respuestaCache) => {
      if (respuestaCache && esRespuestaFresca(respuestaCache, maxSegundos)) {
        return respuestaCache;
      }

      return fetch(request)
        .then((respuestaRed) => {
          if (!respuestaRed || !respuestaRed.ok) {
            return respuestaRed;
          }

          return crearRespuestaConTimestamp(respuestaRed)
            .then((respuestaConTimestamp) => {
              return caches.open(CACHE_CATALOGO_NAME)
                .then((cache) => {
                  return cache.put(request, respuestaConTimestamp.clone())
                    .then(() => respuestaConTimestamp);
                });
            });
        })
        .catch(() => {
          // Sin red se entrega la copia local aunque haya expirado,
          // para que el técnico conserve las tarifas en campo.
          if (respuestaCache) {
            return respuestaCache;
          }

          return new Response(
            JSON.stringify({ error: true, mensaje: 'Sin conexión y sin datos locales disponibles.' }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' }
            }
          );
        });
    });
}

function networkFirst(request) {
  return fetch(request)
    .then((respuestaRed) => {
      if (respuestaRed.status !== 200) {
        return respuestaRed;
      }

      return crearRespuestaConTimestamp(respuestaRed)
        .then((respuestaConTimestamp) => {
          return caches.open(CACHE_DYNAMIC_NAME)
            .then((cache) => {
              return cache.put(request, respuestaConTimestamp.clone())
                .then(() => {
                  limpiarCacheLimitado(CACHE_DYNAMIC_NAME, DYNAMIC_LIMIT);
                  return respuestaConTimestamp;
                });
            });
        });
    })
    .catch(() => {
      return caches.match(request)
        .then((respuestaCache) => {
          if (respuestaCache) {
            return respuestaCache;
          }

          return new Response(
            JSON.stringify({ error: true, mensaje: 'La conexión falló y no hay historial guardado en este dispositivo.' }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' }
            }
          );
        });
    });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET') {
    return;
  }

  if (url.origin !== location.origin) {
    return;
  }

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

  if (url.pathname.includes('/api/')) {
    return;
  }

  event.respondWith(cacheFirst(event.request));
});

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
