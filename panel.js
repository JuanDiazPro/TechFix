// panel.js - Panel de taller (Parte 4)

const MS_DIA_PANEL = 24 * 60 * 60 * 1000;

function mostrarMensajeTaller(id, texto, esError) {
  const elemento = document.getElementById(id);
  if (!elemento) {
    return;
  }
  elemento.textContent = texto;
  elemento.classList.toggle('error', Boolean(esError));
  elemento.classList.toggle('exito', !esError && texto !== '');
}

function crearOrdenHistorial(registro) {
  const fechaEntrega = Date.now() - Number(registro.diasAtras) * MS_DIA_PANEL;
  const fechaRecepcion = fechaEntrega - 2 * MS_DIA_PANEL;
  const costoTotal = Number(registro.costoTotal) || 0;

  return {
    folioOrden: registro.folioOrden,
    idCliente: 3,
    idTecnicoAsignado: 'T01',
    fechaRecepcion: fechaRecepcion,
    esDomicilio: false,
    equipo: {
      numeroSerie: registro.numeroSerie,
      tipoEquipo: registro.tipoEquipo,
      marca: registro.marca,
      modelo: registro.modelo,
      fallaReportada: registro.fallaReportada,
      accesoriosRecibidos: [],
      condicionEstetica: 'sin_danos',
      fotosEvidenciaBase64: []
    },
    serviciosCotizados: [],
    esGarantia: false,
    costoTotal: costoTotal,
    anticipoPagado: costoTotal,
    saldoPendiente: 0,
    pruebaFuncional: true,
    estatusReparacion: 'entregado',
    geolocalizacionRecepcion: null,
    alertaUbicacion: false,
    estatusSync: 'sincronizado',
    fechaEntrega: fechaEntrega,
    historialEstatus: [
      { estatus: 'recibido', fecha: fechaRecepcion },
      { estatus: 'entregado', fecha: fechaEntrega }
    ]
  };
}

function importarRegistroHistorial(registro) {
  return obtenerPorId('outbox_ordenes', registro.folioOrden)
    .then((existente) => {
      if (existente) {
        return null;
      }

      const orden = crearOrdenHistorial(registro);

      return guardarRegistro('outbox_ordenes', orden)
        .then(() => obtenerPorIndice('bitacora_taller', 'por_folio', orden.folioOrden))
        .then((eventos) => {
          const tieneEntrega = eventos.some((evento) => evento.tipoEvento === 'entrega');
          if (tieneEntrega) {
            return null;
          }

          return guardarRegistro('bitacora_taller', {
            folioOrden: orden.folioOrden,
            numeroSerie: orden.equipo.numeroSerie,
            tipoEvento: 'entrega',
            estatusReparacion: 'entregado',
            fecha: orden.fechaEntrega,
            nota: ''
          });
        });
    });
}

function importarHistorial() {
  return fetch('./api/ordenes.json')
    .then((respuesta) => {
      if (!respuesta.ok) {
        throw new Error('Respuesta ' + respuesta.status);
      }
      return respuesta.json();
    })
    .then((registros) => {
      if (!Array.isArray(registros)) {
        return;
      }
      return Promise.all(registros.map((registro) => importarRegistroHistorial(registro)));
    })
    .catch((error) => {
      // Sin red no se importa historial; la app sigue funcionando con lo que ya hay en el dispositivo.
      console.warn('[TechFix] No se pudo importar el historial:', error.message);
    });
}

function cambiarEstatusOrden(folioOrden, nuevoEstatus) {
  return Promise.resolve();
}

function registrarPruebaFuncional(folioOrden) {
  return Promise.resolve();
}

function liquidarOrden(folioOrden) {
  return Promise.resolve();
}

function renderizarPanel() {}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('panel-metricas')) {
    return;
  }

  importarHistorial().then(() => {
    renderizarPanel();
    if (typeof renderizarOrdenes === 'function') {
      renderizarOrdenes();
    }
  });
});
