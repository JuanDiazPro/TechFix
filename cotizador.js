// cotizador.js - Cotización de servicios (Parte 4)

const formatoMonedaCotizador = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN'
});

const DIAS_GARANTIA_COTIZADOR = 30;
const MS_DIA_COTIZADOR = 24 * 60 * 60 * 1000;

let equipoAutocompletado = null;

function completarEquipoDesdeGarantia(equipo) {
  const valores = {
    'tipo-equipo': equipo.tipoEquipo || '',
    'marca': equipo.marca || '',
    'modelo': equipo.modelo || '',
    'falla-reportada': equipo.fallaReportada || '',
    'condicion-estetica': equipo.condicionEstetica || ''
  };
  const aplicados = {};

  Object.keys(valores).forEach((id) => {
    const campo = document.getElementById(id);
    if (!campo) {
      return;
    }

    const valorPrevio = equipoAutocompletado ? equipoAutocompletado[id] : '';
    // No pisa lo que el técnico ya escribió: completa campos vacíos o que
    // todavía conservan el valor autocompletado en una garantía anterior.
    if (campo.value === '' || campo.value === valorPrevio) {
      campo.value = valores[id];
      aplicados[id] = valores[id];
    }
  });

  equipoAutocompletado = aplicados;
}

function limpiarEquipoAutocompletado() {
  if (!equipoAutocompletado) {
    return;
  }

  Object.keys(equipoAutocompletado).forEach((id) => {
    const campo = document.getElementById(id);
    if (campo && campo.value === equipoAutocompletado[id]) {
      campo.value = '';
    }
  });

  equipoAutocompletado = null;
}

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

function valorCampoCotizador(id) {
  const elemento = document.getElementById(id);
  return elemento ? String(elemento.value).trim() : '';
}

function escribirTextoCotizador(id, texto) {
  const elemento = document.getElementById(id);
  if (elemento) {
    elemento.textContent = texto;
  }
}

function escribirValorCotizador(id, valor) {
  const elemento = document.getElementById(id);
  if (elemento) {
    elemento.value = valor;
  }
}

function sumarServiciosMarcados() {
  let manoObra = 0;
  let refacciones = 0;

  document.querySelectorAll('.check-servicio:checked').forEach((check) => {
    manoObra += Number(check.dataset.manoObra) || 0;
    refacciones += Number(check.dataset.refaccion) || 0;
  });

  return { manoObra: manoObra, refacciones: refacciones };
}

function calcularTotales() {
  const totales = sumarServiciosMarcados();
  const esGarantia = valorCampoCotizador('es-garantia') === 'true';
  const manoObra = esGarantia ? 0 : totales.manoObra;
  const total = manoObra + totales.refacciones;
  const minimoAnticipo = total * 0.3;
  const requiereAnticipo = total > 1500 && !esGarantia;
  const anticipo = Number(valorCampoCotizador('anticipo-pagado')) || 0;

  escribirTextoCotizador('total-mano-obra-texto', formatoMonedaCotizador.format(manoObra));
  escribirTextoCotizador('total-refacciones-texto', formatoMonedaCotizador.format(totales.refacciones));
  escribirTextoCotizador('total-costo-texto', formatoMonedaCotizador.format(total));
  escribirValorCotizador('costo-total', total);

  const campoAnticipo = document.getElementById('campo-anticipo');
  const botonGuardar = document.getElementById('btn-guardar-orden');

  if (requiereAnticipo) {
    if (campoAnticipo) {
      campoAnticipo.hidden = false;
    }
    escribirTextoCotizador('mensaje-anticipo',
      'Anticipo mínimo: ' + formatoMonedaCotizador.format(minimoAnticipo) + ' (30 % del total).');
    if (botonGuardar) {
      botonGuardar.disabled = anticipo < minimoAnticipo;
    }
  } else {
    if (campoAnticipo) {
      campoAnticipo.hidden = true;
    }
    escribirValorCotizador('anticipo-pagado', 0);
    escribirTextoCotizador('mensaje-anticipo', '');
    if (botonGuardar) {
      botonGuardar.disabled = false;
    }
  }

  const anticipoAplicado = requiereAnticipo ? anticipo : 0;
  const saldo = total - anticipoAplicado;
  escribirValorCotizador('saldo-pendiente-valor', saldo);
  escribirTextoCotizador('saldo-pendiente-texto', formatoMonedaCotizador.format(saldo));
}

function ocultarAvisoGarantia() {
  const aviso = document.getElementById('aviso-garantia');
  if (aviso) {
    aviso.hidden = true;
    aviso.textContent = '';
  }
}

function detectarGarantia(numeroSerie) {
  const serie = String(numeroSerie || '').trim();

  if (serie === '') {
    escribirValorCotizador('es-garantia', 'false');
    limpiarEquipoAutocompletado();
    ocultarAvisoGarantia();
    calcularTotales();
    return Promise.resolve({ esGarantia: false, folioPrevio: null, dias: 0 });
  }

  return obtenerPorIndice('bitacora_taller', 'por_serie', serie)
    .then((registros) => {
      const hoy = Date.now();
      const candidatos = registros
        .filter((registro) => registro.estatusReparacion === 'entregado')
        .filter((registro) => hoy - registro.fecha < DIAS_GARANTIA_COTIZADOR * MS_DIA_COTIZADOR)
        .sort((a, b) => b.fecha - a.fecha);

      if (candidatos.length === 0) {
        escribirValorCotizador('es-garantia', 'false');
        limpiarEquipoAutocompletado();
        ocultarAvisoGarantia();
        calcularTotales();
        return { esGarantia: false, folioPrevio: null, dias: 0 };
      }

      const reciente = candidatos[0];
      const dias = Math.floor((hoy - reciente.fecha) / MS_DIA_COTIZADOR);
      escribirValorCotizador('es-garantia', 'true');

      return obtenerPorId('outbox_ordenes', reciente.folioOrden)
        .catch(() => null)
        .then((ordenPrevia) => {
          if (ordenPrevia && ordenPrevia.equipo) {
            completarEquipoDesdeGarantia(ordenPrevia.equipo);
          }

          const aviso = document.getElementById('aviso-garantia');
          if (aviso) {
            aviso.textContent = 'Garantía vigente: el folio ' + reciente.folioOrden +
              ' se entregó hace ' + dias + (dias === 1 ? ' día' : ' días') +
              '. La mano de obra no se cobra. Se completaron los datos del equipo: revisalos antes de guardar.';
            aviso.hidden = false;
          }

          calcularTotales();
          return { esGarantia: true, folioPrevio: reciente.folioOrden, dias: dias };
        });
    })
    .catch((error) => {
      console.warn('[TechFix] No se pudo consultar la garantía:', error.message);
      escribirValorCotizador('es-garantia', 'false');
      limpiarEquipoAutocompletado();
      ocultarAvisoGarantia();
      calcularTotales();
      return { esGarantia: false, folioPrevio: null, dias: 0 };
    });
}

function reiniciarCotizador() {
  limpiarEquipoAutocompletado();

  document.querySelectorAll('.check-servicio').forEach((check) => {
    check.checked = false;
  });

  escribirTextoCotizador('total-mano-obra-texto', formatoMonedaCotizador.format(0));
  escribirTextoCotizador('total-refacciones-texto', formatoMonedaCotizador.format(0));
  escribirTextoCotizador('total-costo-texto', formatoMonedaCotizador.format(0));
  escribirValorCotizador('costo-total', 0);
  escribirValorCotizador('es-garantia', 'false');

  const avisoGarantia = document.getElementById('aviso-garantia');
  if (avisoGarantia) {
    avisoGarantia.hidden = true;
    avisoGarantia.textContent = '';
  }

  const campoAnticipo = document.getElementById('campo-anticipo');
  if (campoAnticipo) {
    campoAnticipo.hidden = true;
  }

  escribirValorCotizador('anticipo-pagado', 0);
  escribirTextoCotizador('mensaje-anticipo', '');
  escribirValorCotizador('saldo-pendiente-valor', 0);
  escribirTextoCotizador('saldo-pendiente-texto', formatoMonedaCotizador.format(0));

  const botonGuardar = document.getElementById('btn-guardar-orden');
  if (botonGuardar) {
    botonGuardar.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const lista = document.getElementById('lista-servicios');
  if (!lista) {
    return;
  }

  lista.addEventListener('change', calcularTotales);

  const anticipo = document.getElementById('anticipo-pagado');
  if (anticipo) {
    anticipo.addEventListener('change', calcularTotales);
  }

  const serie = document.getElementById('numero-serie');
  if (serie) {
    serie.addEventListener('change', () => detectarGarantia(serie.value));
  }

  cargarCatalogo().then(calcularTotales);
});
