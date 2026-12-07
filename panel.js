// panel.js - Panel de taller (Parte 4)

const MS_DIA_PANEL = 24 * 60 * 60 * 1000;
const ORDEN_ESTATUS_PANEL = ['recibido', 'diagnostico', 'reparado', 'entregado'];

function mostrarMensajeTaller(id, texto, esError) {
  const elemento = document.getElementById(id);
  if (!elemento) {
    return;
  }
  elemento.textContent = texto;
  elemento.classList.toggle('error', Boolean(esError));
  elemento.classList.toggle('ok', !esError && texto !== '');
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
    ubicacionDiscrepante: false,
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
  return obtenerPorId('outbox_ordenes', folioOrden)
    .then((orden) => {
      if (!orden) {
        mostrarMensajeTaller('mensaje-ordenes', 'No existe la orden ' + folioOrden + '.', true);
        return null;
      }

      const indiceActual = ORDEN_ESTATUS_PANEL.indexOf(orden.estatusReparacion);
      const indiceNuevo = ORDEN_ESTATUS_PANEL.indexOf(nuevoEstatus);

      if (indiceNuevo !== indiceActual + 1) {
        mostrarMensajeTaller('mensaje-ordenes',
          'No se puede pasar de ' + orden.estatusReparacion + ' a ' + nuevoEstatus + '.', true);
        return null;
      }

      if (nuevoEstatus === 'entregado') {
        const faltantes = [];
        if (Number(orden.saldoPendiente) > 0) {
          faltantes.push('liquidar el saldo pendiente');
        }
        if (orden.pruebaFuncional !== true) {
          faltantes.push('registrar la prueba funcional');
        }
        if (faltantes.length > 0) {
          mostrarMensajeTaller('mensaje-ordenes',
            'Antes de entregar falta ' + faltantes.join(' y ') + '.', true);
          return null;
        }
      }

      const ahora = Date.now();
      const historial = Array.isArray(orden.historialEstatus) ? orden.historialEstatus.slice() : [];
      historial.push({ estatus: nuevoEstatus, fecha: ahora });

      const cambios = {
        estatusReparacion: nuevoEstatus,
        estatusSync: 'pendiente',
        historialEstatus: historial
      };
      if (nuevoEstatus === 'entregado') {
        cambios.fechaEntrega = ahora;
      }

      return actualizarOrden(folioOrden, cambios)
        .then((actualizada) => guardarRegistro('bitacora_taller', {
          folioOrden: folioOrden,
          numeroSerie: actualizada.equipo.numeroSerie,
          tipoEvento: nuevoEstatus === 'entregado' ? 'entrega' : 'cambio_estatus',
          estatusReparacion: nuevoEstatus,
          fecha: ahora,
          nota: ''
        }))
        .then(() => registrarSyncOrdenes())
        .then(() => {
          mostrarMensajeTaller('mensaje-ordenes',
            'Orden ' + folioOrden + ' actualizada a ' + nuevoEstatus + '.', false);
          return Promise.all([renderizarOrdenes(), renderizarPanel()]);
        });
    })
    .catch((error) => {
      console.error('[TechFix] No se pudo cambiar el estatus:', error);
      mostrarMensajeTaller('mensaje-ordenes', 'No se pudo actualizar la orden.', true);
    });
}

function registrarPruebaFuncional(folioOrden) {
  return obtenerPorId('outbox_ordenes', folioOrden)
    .then((orden) => {
      if (!orden) {
        mostrarMensajeTaller('mensaje-ordenes', 'No existe la orden ' + folioOrden + '.', true);
        return null;
      }

      const nuevoValor = !orden.pruebaFuncional;

      return actualizarOrden(folioOrden, {
        pruebaFuncional: nuevoValor,
        estatusSync: 'pendiente'
      })
        .then(() => registrarSyncOrdenes())
        .then(() => {
          mostrarMensajeTaller('mensaje-ordenes',
            'Prueba funcional ' + (nuevoValor ? 'registrada' : 'retirada') + ' en ' + folioOrden + '.', false);
          return Promise.all([renderizarOrdenes(), renderizarPanel()]);
        });
    })
    .catch((error) => {
      console.error('[TechFix] No se pudo registrar la prueba funcional:', error);
      mostrarMensajeTaller('mensaje-ordenes', 'No se pudo actualizar la prueba funcional.', true);
    });
}

function liquidarOrden(folioOrden) {
  return obtenerPorId('outbox_ordenes', folioOrden)
    .then((orden) => {
      if (!orden) {
        mostrarMensajeTaller('mensaje-ordenes', 'No existe la orden ' + folioOrden + '.', true);
        return null;
      }

      return actualizarOrden(folioOrden, {
        anticipoPagado: orden.costoTotal,
        saldoPendiente: 0,
        estatusSync: 'pendiente'
      })
        .then(() => registrarSyncOrdenes())
        .then(() => {
          mostrarMensajeTaller('mensaje-ordenes', 'Orden ' + folioOrden + ' liquidada.', false);
          return Promise.all([renderizarOrdenes(), renderizarPanel()]);
        });
    })
    .catch((error) => {
      console.error('[TechFix] No se pudo liquidar la orden:', error);
      mostrarMensajeTaller('mensaje-ordenes', 'No se pudo liquidar la orden.', true);
    });
}

function manejarAccionOrden(evento) {
  const boton = evento.target.closest('button[data-accion]');
  if (!boton) {
    return;
  }

  const orden = boton.closest('.orden');
  if (!orden) {
    return;
  }

  const folio = orden.dataset.folio;
  const accion = boton.dataset.accion;

  if (accion === 'prueba') {
    registrarPruebaFuncional(folio);
    return;
  }

  if (accion === 'liquidar') {
    liquidarOrden(folio);
    return;
  }

  if (accion === 'diagnostico' || accion === 'reparado' || accion === 'entregado') {
    cambiarEstatusOrden(folio, accion);
  }
}

function calcularPromedioAtencion(ordenes) {
  const entregadas = ordenes.filter((orden) =>
    orden.estatusReparacion === 'entregado' &&
    typeof orden.fechaEntrega === 'number' &&
    typeof orden.fechaRecepcion === 'number'
  );

  if (entregadas.length === 0) {
    return 0;
  }

  const sumaMs = entregadas.reduce(
    (suma, orden) => suma + (orden.fechaEntrega - orden.fechaRecepcion),
    0
  );

  return sumaMs / entregadas.length / 3600000;
}

function pintarMetricas(ordenes) {
  const contenedor = document.getElementById('panel-metricas');
  if (!contenedor) {
    return;
  }

  const pendientes = ordenes.filter((orden) => orden.estatusSync === 'pendiente').length;
  const garantias = ordenes.filter((orden) => orden.esGarantia === true).length;
  const promedio = calcularPromedioAtencion(ordenes);

  const metricas = [
    { valor: String(ordenes.length), etiqueta: 'Órdenes totales' },
    { valor: String(pendientes), etiqueta: 'Pendientes de sincronizar' },
    { valor: String(garantias), etiqueta: 'En garantía' },
    { valor: promedio.toFixed(1) + ' h', etiqueta: 'Promedio de atención' }
  ];

  contenedor.innerHTML = '';

  metricas.forEach((metrica) => {
    const bloque = document.createElement('div');
    bloque.className = 'metrica';

    const valor = document.createElement('span');
    valor.className = 'metrica-valor';
    valor.textContent = metrica.valor;

    const etiqueta = document.createElement('span');
    etiqueta.className = 'metrica-etiqueta';
    etiqueta.textContent = metrica.etiqueta;

    bloque.append(valor, etiqueta);
    contenedor.appendChild(bloque);
  });
}

function pintarFallas(ordenes) {
  const lista = document.getElementById('lista-fallas');
  if (!lista) {
    return;
  }

  const conteo = {};
  ordenes.forEach((orden) => {
    const falla = ((orden.equipo && orden.equipo.fallaReportada) || '').trim().toLowerCase();
    if (falla === '') {
      return;
    }
    conteo[falla] = (conteo[falla] || 0) + 1;
  });

  const fallas = Object.keys(conteo)
    .map((falla) => ({ falla: falla, total: conteo[falla] }))
    .sort((a, b) => b.total - a.total || a.falla.localeCompare(b.falla))
    .slice(0, 5);

  lista.innerHTML = '';

  if (fallas.length === 0) {
    const vacio = document.createElement('li');
    vacio.className = 'texto-suave';
    vacio.textContent = 'Sin fallas registradas.';
    lista.appendChild(vacio);
    return;
  }

  fallas.forEach((item) => {
    const li = document.createElement('li');
    li.textContent = item.falla + ' — ' + item.total;
    lista.appendChild(li);
  });
}

function renderizarPanel() {
  if (!document.getElementById('panel-metricas')) {
    return Promise.resolve();
  }

  return obtenerTodos('outbox_ordenes')
    .then((ordenes) => {
      pintarMetricas(ordenes);
      pintarFallas(ordenes);
    })
    .catch((error) => {
      console.error('[TechFix] No se pudo calcular el panel:', error);
      mostrarMensajeTaller('mensaje-panel', 'No se pudieron calcular las métricas.', true);
    });
}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('panel-metricas')) {
    return;
  }

  const lista = document.getElementById('lista-ordenes');
  if (lista) {
    lista.addEventListener('click', manejarAccionOrden);
  }

  const botonActualizar = document.getElementById('btn-actualizar-panel');
  if (botonActualizar) {
    botonActualizar.addEventListener('click', renderizarPanel);
  }

  importarHistorial().then(() => {
    renderizarPanel();
    if (typeof renderizarOrdenes === 'function') {
      renderizarOrdenes();
    }
  });
});
