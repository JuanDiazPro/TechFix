// cotizador.js - Cotización de servicios (Parte 4)

const formatoMonedaCotizador = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN'
});

function pintarServicios(servicios) {
  const contenedor = document.getElementById('lista-servicios');
  if (!contenedor) {
    return;
  }

  contenedor.innerHTML = '';

  if (servicios.length === 0) {
    const vacio = document.createElement('p');
    vacio.className = 'texto-suave';
    vacio.textContent = 'No hay servicios disponibles en el catálogo.';
    contenedor.appendChild(vacio);
    return;
  }

  servicios.forEach((servicio) => {
    const total = Number(servicio.costoManoObra) + Number(servicio.costoRefaccionBase);

    const etiqueta = document.createElement('label');
    etiqueta.className = 'check-servicio-item';

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'check-servicio';
    check.value = servicio.codigoServicio;
    check.dataset.descripcion = servicio.descripcion;
    check.dataset.manoObra = servicio.costoManoObra;
    check.dataset.refaccion = servicio.costoRefaccionBase;

    etiqueta.appendChild(check);
    etiqueta.appendChild(document.createTextNode(
      ' ' + servicio.descripcion + ' — ' + formatoMonedaCotizador.format(total)
    ));
    contenedor.appendChild(etiqueta);
  });
}

function cargarCatalogo() {
  return obtenerTodos('catalogo_servicios')
    .then((servicios) => {
      if (servicios.length > 0) {
        return servicios;
      }

      return fetch('./api/catalogo.json')
        .then((respuesta) => {
          if (!respuesta.ok) {
            throw new Error('Respuesta ' + respuesta.status);
          }
          return respuesta.json();
        })
        .then((serviciosRemotos) => {
          if (!Array.isArray(serviciosRemotos)) {
            return [];
          }
          return Promise.all(
            serviciosRemotos.map((servicio) => guardarRegistro('catalogo_servicios', servicio))
          ).then(() => serviciosRemotos);
        })
        .catch((error) => {
          console.warn('[TechFix] No se pudo cargar el catálogo:', error.message);
          return [];
        });
    })
    .then((servicios) => {
      pintarServicios(servicios);
      return servicios;
    });
}

function calcularTotales() {}

function detectarGarantia(numeroSerie) {
  return Promise.resolve({ esGarantia: false, folioPrevio: null, dias: 0 });
}

function reiniciarCotizador() {}

document.addEventListener('DOMContentLoaded', () => {
  const lista = document.getElementById('lista-servicios');
  if (!lista) {
    return;
  }

  cargarCatalogo();
});
