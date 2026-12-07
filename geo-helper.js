// geo-helper.js - Geolocalización (Parte 3)
// RN-03: comprobar la visita a domicilio y ofrecer plan B manual si el GPS falla.

let geoAutorizada = false;

function traducirErrorGeolocalizacion(error) {
  if (!error) {
    return 'No se pudo obtener la ubicación.';
  }
  switch (error.code) {
    case 1:
      return 'El permiso de ubicación está bloqueado. En iPhone: Ajustes → Safari → Ubicación → Permitir, o tocá «aA» en la barra de direcciones → Ajustes del sitio web → Ubicación → Permitir.';
    case 2:
      return 'La ubicación no está disponible en este momento.';
    case 3:
      return 'Se agotó el tiempo de espera para obtener la ubicación.';
    default:
      return 'No se pudo obtener la ubicación.';
  }
}

function obtenerUbicacionActual(opciones) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Este navegador no permite obtener la ubicación.'));
      return;
    }

    const configuracion = opciones || {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 30000
    };

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        resolve({
          latitud: posicion.coords.latitude,
          longitud: posicion.coords.longitude,
          precisionMetros: posicion.coords.accuracy,
          timestamp: posicion.timestamp
        });
      },
      (error) => {
        reject(new Error(traducirErrorGeolocalizacion(error)));
      },
      configuracion
    );
  });
}

function consultarEstadoPermisoGeo() {
  if (!navigator.permissions || !navigator.permissions.query) {
    return Promise.resolve('prompt');
  }

  // Safari puede lanzar el error de forma síncrona, no como promesa rechazada.
  try {
    return navigator.permissions.query({ name: 'geolocation' })
      .then((estado) => estado.state)
      .catch(() => 'prompt');
  } catch (error) {
    return Promise.resolve('prompt');
  }
}

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const RADIO_TIERRA_M = 6371000;
  const aRadianes = (grados) => (grados * Math.PI) / 180;

  const dLat = aRadianes(lat2 - lat1);
  const dLon = aRadianes(lon2 - lon1);
  const senoLat = Math.sin(dLat / 2);
  const senoLon = Math.sin(dLon / 2);
  const a = senoLat * senoLat
    + Math.cos(aRadianes(lat1)) * Math.cos(aRadianes(lat2)) * senoLon * senoLon;

  return 2 * RADIO_TIERRA_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function limpiarGeo() {
  const ids = ['geo-lat', 'geo-lng', 'geo-precision', 'geo-metodo', 'geo-alerta', 'geo-referencia', 'geo-nota'];
  ids.forEach((id) => {
    const campo = document.getElementById(id);
    if (campo) {
      campo.value = id === 'geo-alerta' ? 'false' : '';
    }
  });

  const resultado = document.getElementById('resultado-geo');
  if (resultado) {
    resultado.textContent = '';
  }
  const alerta = document.getElementById('alerta-ubicacion');
  if (alerta) {
    alerta.hidden = true;
  }
  const panelManual = document.getElementById('panel-geo-manual');
  if (panelManual) {
    panelManual.hidden = true;
  }
  const esDomicilio = document.getElementById('es-domicilio');
  if (esDomicilio) {
    esDomicilio.checked = false;
  }
  const bloque = document.getElementById('bloque-domicilio');
  if (bloque) {
    bloque.hidden = true;
  }
}

function abrirPlanBManual() {
  const panelManual = document.getElementById('panel-geo-manual');
  if (panelManual) {
    panelManual.hidden = false;
  }
  const campoMetodo = document.getElementById('geo-metodo');
  if (campoMetodo) {
    campoMetodo.value = 'manual';
  }
  const alerta = document.getElementById('alerta-ubicacion');
  if (alerta) {
    alerta.hidden = true;
  }
  const resultado = document.getElementById('resultado-geo');
  if (resultado) {
    resultado.textContent = 'Ubicación manual: captura la calle y colonia de referencia.';
  }
}

function etiquetaPrecision(precisionMetros) {
  return precisionMetros < 30 ? 'Precisión alta' : 'Ubicación aproximada';
}

function procesarUbicacionGPS(ubicacion) {
  geoAutorizada = true;

  const campoLat = document.getElementById('geo-lat');
  const campoLng = document.getElementById('geo-lng');
  const campoPrecision = document.getElementById('geo-precision');
  const campoMetodo = document.getElementById('geo-metodo');
  const campoAlerta = document.getElementById('geo-alerta');
  const resultado = document.getElementById('resultado-geo');
  const alerta = document.getElementById('alerta-ubicacion');

  if (campoLat) campoLat.value = String(ubicacion.latitud);
  if (campoLng) campoLng.value = String(ubicacion.longitud);
  if (campoPrecision) campoPrecision.value = String(Math.round(ubicacion.precisionMetros));
  if (campoMetodo) campoMetodo.value = 'gps';

  const opcionCliente = document.querySelector('#id-cliente option:checked');
  const latCliente = opcionCliente ? Number(opcionCliente.dataset.lat) : NaN;
  const lngCliente = opcionCliente ? Number(opcionCliente.dataset.lng) : NaN;

  let texto = 'Latitud: ' + ubicacion.latitud.toFixed(6)
    + ' · Longitud: ' + ubicacion.longitud.toFixed(6)
    + ' · ' + etiquetaPrecision(ubicacion.precisionMetros);

  if (campoAlerta) {
    campoAlerta.value = 'false';
  }
  if (alerta) {
    alerta.hidden = true;
  }

  // RN-03: solo se marca discrepancia cuando la medición es confiable (50 m o mejor).
  if (!isNaN(latCliente) && !isNaN(lngCliente)) {
    const distancia = calcularDistanciaMetros(ubicacion.latitud, ubicacion.longitud, latCliente, lngCliente);
    texto += ' · Distancia al domicilio: ' + Math.round(distancia) + ' m';

    if (ubicacion.precisionMetros <= 50 && distancia > 200) {
      if (campoAlerta) {
        campoAlerta.value = 'true';
      }
      if (alerta) {
        alerta.hidden = false;
      }
    }
  }

  if (resultado) {
    resultado.textContent = texto;
  }
}

function manejarFalloGeo(error) {
  abrirPlanBManual();
  const resultado = document.getElementById('resultado-geo');
  if (resultado) {
    resultado.textContent = error.message + ' También podés capturar la calle y colonia de referencia.';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('btn-preparar-geo')) {
    return;
  }

  const esDomicilio = document.getElementById('es-domicilio');
  esDomicilio.addEventListener('change', () => {
    const bloque = document.getElementById('bloque-domicilio');
    if (bloque) {
      bloque.hidden = !esDomicilio.checked;
    }
  });

  // Pre-permiso: se consulta el estado del permiso antes de llamar al GPS.
  // Si ya se autorizó en esta sesión, se pide directamente.
  document.getElementById('btn-preparar-geo').addEventListener('click', () => {
    if (geoAutorizada) {
      obtenerUbicacionActual()
        .then(procesarUbicacionGPS)
        .catch(manejarFalloGeo);
      return;
    }

    consultarEstadoPermisoGeo().then((estado) => {
      if (estado === 'granted') {
        obtenerUbicacionActual()
          .then(procesarUbicacionGPS)
          .catch(manejarFalloGeo);
        return;
      }
      if (estado === 'denied') {
        manejarFalloGeo(new Error('El permiso de ubicación está bloqueado en este navegador.'));
        return;
      }
      const aviso = document.getElementById('aviso-geo');
      if (aviso) {
        aviso.hidden = false;
      }
    });
  });

  document.getElementById('btn-confirmar-geo').addEventListener('click', () => {
    const aviso = document.getElementById('aviso-geo');
    if (aviso) {
      aviso.hidden = true;
    }
    obtenerUbicacionActual()
      .then(procesarUbicacionGPS)
      .catch(manejarFalloGeo);
  });

  document.getElementById('btn-saltar-geo').addEventListener('click', () => {
    const aviso = document.getElementById('aviso-geo');
    if (aviso) {
      aviso.hidden = true;
    }
    abrirPlanBManual();
  });
});
