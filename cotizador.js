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

function detectarGarantia(numeroSerie) {
  return Promise.resolve({ esGarantia: false, folioPrevio: null, dias: 0 });
}

function reiniciarCotizador() {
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

  cargarCatalogo().then(calcularTotales);
});
