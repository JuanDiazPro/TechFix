// recepcion.js - Formulario de recepción y bandeja de órdenes (Parte 2)

let clientesCache = [];

const formatoMoneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

function abrirFotoAmpliada(src) {
  const visor = document.createElement('div');
  visor.className = 'visor-foto';

  const imagen = document.createElement('img');
  imagen.src = src;
  imagen.alt = 'Evidencia del equipo ampliada';

  visor.appendChild(imagen);
  visor.addEventListener('click', () => visor.remove());
  document.body.appendChild(visor);
}

function mostrarMensaje(id, texto, esError) {
  const elemento = document.getElementById(id);
  if (!elemento) {
    return;
  }
  elemento.textContent = texto;
  elemento.classList.toggle('error', Boolean(esError));
  elemento.classList.toggle('ok', !esError && texto !== '');
}

function valorCampo(id) {
  const elemento = document.getElementById(id);
  return elemento ? elemento.value.trim() : '';
}

function pintarClientes(clientes) {
  const select = document.getElementById('id-cliente');
  if (!select) {
    return;
  }

  select.innerHTML = '<option value="">Selecciona un cliente</option>';
  clientes.forEach((cliente) => {
    const opcion = document.createElement('option');
    opcion.value = cliente.idCliente;
    opcion.textContent = cliente.nombreCompleto;
    opcion.dataset.lat = cliente.latitudDomicilio;
    opcion.dataset.lng = cliente.longitudDomicilio;
    opcion.dataset.direccion = cliente.direccion;
    select.appendChild(opcion);
  });
}

function mostrarDatosCliente() {
  const destino = document.getElementById('datos-cliente');
  if (!destino) {
    return;
  }

  const id = Number(valorCampo('id-cliente'));
  const cliente = clientesCache.find((c) => c.idCliente === id);
  destino.textContent = cliente
    ? cliente.nombreCompleto + ' · ' + cliente.telefono + ' · ' + cliente.direccion
    : '';
}

function sincronizarClientes(clientes) {
  return obtenerTodos('clientes_frecuentes')
    .then((guardados) => {
      const idsNuevos = clientes.map((cliente) => cliente.idCliente);
      const sobrantes = guardados.filter((cliente) => idsNuevos.indexOf(cliente.idCliente) === -1);

      return Promise.all(
        sobrantes.map((cliente) => eliminarRegistro('clientes_frecuentes', cliente.idCliente))
      ).then(() => Promise.all(
        clientes.map((cliente) => actualizarRegistro('clientes_frecuentes', cliente))
      ));
    });
}

function cargarClientes() {
  // La lista se refresca desde la API en cada arranque con red, para que los
  // cambios del catálogo lleguen también a los dispositivos que ya tenían datos.
  return fetch('./api/clientes.json')
    .then((respuesta) => {
      if (!respuesta.ok) {
        throw new Error('Respuesta ' + respuesta.status);
      }
      return respuesta.json();
    })
    .then((clientes) => {
      if (!Array.isArray(clientes) || clientes.length === 0) {
        throw new Error('Formato de clientes inválido');
      }
      return sincronizarClientes(clientes).then(() => clientes);
    })
    .catch((error) => {
      console.warn('[TechFix] Sin red para clientes, se usa la copia local:', error.message);
      return obtenerTodos('clientes_frecuentes');
    })
    .then((clientes) => {
      if (!Array.isArray(clientes) || clientes.length === 0) {
        mostrarMensaje('mensaje-formulario', 'No se pudo cargar la lista de clientes.', true);
        return;
      }
      clientesCache = clientes;
      pintarClientes(clientes);
    })
    .catch((error) => {
      console.error('[TechFix] No se pudieron cargar los clientes:', error);
      mostrarMensaje('mensaje-formulario', 'No se pudo cargar la lista de clientes.', true);
    });
}

function cargarTecnicos() {
  const select = document.getElementById('id-tecnico');

  return fetch('./api/tecnicos.json')
    .then((respuesta) => {
      if (!respuesta.ok) {
        throw new Error('Respuesta ' + respuesta.status);
      }
      return respuesta.json();
    })
    .then((tecnicos) => {
      if (!Array.isArray(tecnicos) || !select) {
        return;
      }

      select.innerHTML = '<option value="">Selecciona un técnico</option>';
      tecnicos.filter((t) => t.activo).forEach((tecnico) => {
        const opcion = document.createElement('option');
        opcion.value = tecnico.idTecnico;
        opcion.textContent = tecnico.nombre + ' (' + tecnico.especialidad + ')';
        select.appendChild(opcion);
      });
    })
    .catch((error) => {
      console.error('[TechFix] No se pudieron cargar los técnicos:', error);
      mostrarMensaje('mensaje-formulario', 'No se pudo cargar la lista de técnicos.', true);
    });
}

function leerServiciosMarcados() {
  return Array.from(document.querySelectorAll('.check-servicio:checked')).map((check) => ({
    codigoServicio: check.value,
    descripcion: check.dataset.descripcion,
    costoManoObra: Number(check.dataset.manoObra),
    costoRefaccionBase: Number(check.dataset.refaccion)
  }));
}

function validarFormulario(fotos) {
  const obligatorios = [
    ['id-cliente', 'Selecciona un cliente.'],
    ['id-tecnico', 'Selecciona un técnico.'],
    ['numero-serie', 'Captura el número de serie.'],
    ['tipo-equipo', 'Selecciona el tipo de equipo.'],
    ['marca', 'Captura la marca.'],
    ['modelo', 'Captura el modelo.'],
    ['falla-reportada', 'Describe la falla reportada.'],
    ['condicion-estetica', 'Selecciona la condición estética.']
  ];

  const faltante = obligatorios.find((par) => valorCampo(par[0]) === '');
  if (faltante) {
    return faltante[1];
  }

  if (fotos.length < 1) {
    return 'Agrega al menos una foto del equipo';
  }

  if (fotos.length > MAX_FOTOS_EVIDENCIA) {
    return 'Solo se permiten ' + MAX_FOTOS_EVIDENCIA + ' fotos como evidencia del equipo.';
  }

  if (document.getElementById('es-domicilio').checked) {
    const metodo = valorCampo('geo-metodo');
    if (metodo === '') {
      return 'Registra la ubicación de la visita a domicilio.';
    }
    if (metodo === 'manual' && valorCampo('geo-referencia') === '') {
      return 'Captura la calle y colonia de referencia.';
    }
    if (valorCampo('geo-alerta') === 'true' && valorCampo('geo-nota') === '') {
      return 'La ubicación está lejos del domicilio: agrega una nota aclaratoria.';
    }
  }

  const total = Number(valorCampo('costo-total')) || 0;
  const anticipo = Number(valorCampo('anticipo-pagado')) || 0;
  const esGarantia = valorCampo('es-garantia') === 'true';
  if (total > 1500 && !esGarantia && anticipo < total * 0.3) {
    return 'Las órdenes mayores a $1,500 requieren un anticipo de al menos el 30 %.';
  }

  return '';
}

function construirOrden(fotos) {
  const ahora = Date.now();
  const esDomicilio = document.getElementById('es-domicilio').checked;
  const metodo = valorCampo('geo-metodo');
  const lat = valorCampo('geo-lat');
  const lng = valorCampo('geo-lng');
  const precision = valorCampo('geo-precision');

  return {
    folioOrden: 'TF-' + ahora,
    idCliente: Number(valorCampo('id-cliente')),
    idTecnicoAsignado: valorCampo('id-tecnico'),
    fechaRecepcion: ahora,
    esDomicilio: esDomicilio,
    equipo: {
      numeroSerie: valorCampo('numero-serie'),
      tipoEquipo: valorCampo('tipo-equipo'),
      marca: valorCampo('marca'),
      modelo: valorCampo('modelo'),
      fallaReportada: valorCampo('falla-reportada'),
      accesoriosRecibidos: Array.from(document.querySelectorAll('input[name="accesorios"]:checked')).map((c) => c.value),
      condicionEstetica: valorCampo('condicion-estetica'),
      fotosEvidenciaBase64: fotos
    },
    serviciosCotizados: leerServiciosMarcados(),
    esGarantia: valorCampo('es-garantia') === 'true',
    costoTotal: Number(valorCampo('costo-total')) || 0,
    anticipoPagado: Number(valorCampo('anticipo-pagado')) || 0,
    saldoPendiente: Number(valorCampo('saldo-pendiente-valor')) || 0,
    pruebaFuncional: false,
    estatusReparacion: 'recibido',
    geolocalizacionRecepcion: esDomicilio ? {
      latitud: metodo === 'gps' && lat !== '' ? Number(lat) : null,
      longitud: metodo === 'gps' && lng !== '' ? Number(lng) : null,
      precisionMetros: precision !== '' ? Number(precision) : null,
      metodo: metodo,
      referencia: valorCampo('geo-referencia'),
      nota: valorCampo('geo-nota')
    } : null,
    ubicacionDiscrepante: valorCampo('geo-alerta') === 'true',
    estatusSync: 'pendiente',
    fechaEntrega: null,
    historialEstatus: [{ estatus: 'recibido', fecha: ahora }]
  };
}

function manejarEnvioOrden(evento) {
  evento.preventDefault();
  const form = evento.target;

  let fotos = [];
  try {
    fotos = JSON.parse(valorCampo('fotos-evidencia') || '[]');
  } catch (error) {
    fotos = [];
  }

  // RN-04: la garantía se vuelve a consultar antes de generar el folio, porque el
  // formulario puede enviarse sin salir del campo de número de serie (con Enter).
  detectarGarantia(valorCampo('numero-serie'))
    .then(() => {
      const error = validarFormulario(fotos);
      if (error) {
        mostrarMensaje('mensaje-formulario', error, true);
        return null;
      }

      const orden = construirOrden(fotos);

      return guardarRegistro('bitacora_taller', {
        folioOrden: orden.folioOrden,
        numeroSerie: orden.equipo.numeroSerie,
        tipoEvento: 'recepcion',
        estatusReparacion: 'recibido',
        fecha: orden.fechaRecepcion,
        nota: ''
      })
        .then(() => enviarOrden(orden))
        .then(() => {
          limpiarEvidencia();
          limpiarGeo();
          reiniciarCotizador();
          form.reset();
          mostrarDatosCliente();
          renderizarOrdenes();
          mostrarMensaje('mensaje-formulario', 'Orden ' + orden.folioOrden + ' guardada.', false);
        });
    })
    .catch((errorGuardado) => {
      console.error('[TechFix] No se pudo guardar la orden:', errorGuardado);
      mostrarMensaje('mensaje-formulario', 'No se pudo guardar la orden en el dispositivo.', true);
    });
}

// Patrón Outbox: la orden se persiste primero como pendiente y solo después se intenta enviar.
function enviarOrden(orden) {
  return actualizarRegistro('outbox_ordenes', orden)
    .then(() => fetch(API_ORDENES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prepararPayloadOrden(orden))
    }))
    .then((respuesta) => {
      if (!respuesta.ok) {
        throw new Error('Respuesta ' + respuesta.status);
      }
      orden.estatusSync = 'sincronizado';
      return actualizarRegistro('outbox_ordenes', orden);
    })
    .catch((error) => {
      console.warn('[TechFix] Orden en cola para sincronizar:', orden.folioOrden, error.message);
      orden.estatusSync = 'pendiente';
      return actualizarRegistro('outbox_ordenes', orden).then(() => registrarSyncOrdenes());
    })
    .then(() => renderizarOrdenes());
}

function formatearFecha(marca) {
  return new Date(marca).toLocaleString('es-MX', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

function crearElementoOrden(orden) {
  const equipo = orden.equipo || {};
  const cliente = clientesCache.find((c) => c.idCliente === orden.idCliente);
  const totalFotos = (equipo.fotosEvidenciaBase64 || []).length;
  const geo = orden.geolocalizacionRecepcion;
  const ubicacion = geo ? (geo.metodo === 'gps' ? 'GPS' : 'Manual') : 'Taller';

  const li = document.createElement('li');
  li.className = 'orden';
  li.dataset.folio = orden.folioOrden;
  li.dataset.sync = orden.estatusSync;

  const cabecera = document.createElement('div');
  cabecera.className = 'orden-cabecera';
  const folio = document.createElement('strong');
  folio.textContent = orden.folioOrden;
  const badgeSync = document.createElement('span');
  badgeSync.className = 'badge ' + orden.estatusSync;
  badgeSync.textContent = orden.estatusSync;
  const badgeEstatus = document.createElement('span');
  badgeEstatus.className = 'badge estatus-' + orden.estatusReparacion;
  badgeEstatus.textContent = orden.estatusReparacion;
  cabecera.append(folio, badgeSync, badgeEstatus);
  li.appendChild(cabecera);

  const lineas = [
    [equipo.numeroSerie + ' · ' + equipo.marca + ' ' + equipo.modelo + ' · ' + (cliente ? cliente.nombreCompleto : 'Cliente ' + orden.idCliente), ''],
    [formatoMoneda.format(orden.costoTotal || 0) + ' · saldo ' + formatoMoneda.format(orden.saldoPendiente || 0), ''],
    [totalFotos + (totalFotos === 1 ? ' foto' : ' fotos') + ' · ' + ubicacion + ' · ' + formatearFecha(orden.fechaRecepcion), 'texto-suave']
  ];
  if (orden.estatusSync === 'sincronizado') {
    lineas.push(['Datos de recepción bloqueados', 'texto-suave']);
  }

  lineas.forEach((linea) => {
    const p = document.createElement('p');
    p.textContent = linea[0];
    if (linea[1]) {
      p.className = linea[1];
    }
    li.appendChild(p);
  });

  const fotos = equipo.fotosEvidenciaBase64 || [];
  if (fotos.length > 0) {
    const galeria = document.createElement('div');
    galeria.className = 'galeria galeria-orden';

    fotos.forEach((foto, indice) => {
      // Las órdenes viejas guardaban objetos con metadatos en lugar del data URL.
      const src = typeof foto === 'string' ? foto : (foto && foto.base64);
      if (!src) {
        return;
      }

      const miniatura = document.createElement('img');
      miniatura.src = src;
      miniatura.alt = 'Evidencia ' + (indice + 1) + ' del equipo ' + (equipo.numeroSerie || '');
      miniatura.title = 'Toca para ampliar';
      miniatura.addEventListener('click', () => abrirFotoAmpliada(src));
      galeria.appendChild(miniatura);
    });

    if (galeria.children.length > 0) {
      li.appendChild(galeria);
    }
  }

  const acciones = document.createElement('div');
  acciones.className = 'orden-acciones';
  [
    ['diagnostico', 'Diagnóstico'],
    ['reparado', 'Reparado'],
    ['prueba', 'Prueba funcional'],
    ['liquidar', 'Liquidar'],
    ['entregado', 'Entregar']
  ].forEach((par) => {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.dataset.accion = par[0];
    boton.textContent = par[1];
    acciones.appendChild(boton);
  });
  li.appendChild(acciones);

  return li;
}

function renderizarOrdenes() {
  const lista = document.getElementById('lista-ordenes');
  if (!lista) {
    return Promise.resolve();
  }

  return obtenerTodos('outbox_ordenes')
    .then((ordenes) => {
      ordenes.sort((a, b) => b.fechaRecepcion - a.fechaRecepcion);
      lista.innerHTML = '';

      if (ordenes.length === 0) {
        const vacio = document.createElement('li');
        vacio.className = 'texto-suave';
        vacio.textContent = 'No hay órdenes registradas en este dispositivo.';
        lista.appendChild(vacio);
        return;
      }

      ordenes.forEach((orden) => lista.appendChild(crearElementoOrden(orden)));
    })
    .catch((error) => {
      console.error('[TechFix] No se pudieron leer las órdenes:', error);
      mostrarMensaje('mensaje-ordenes', 'No se pudieron leer las órdenes guardadas.', true);
    });
}

function purgarSincronizadas() {
  return obtenerPorIndice('outbox_ordenes', 'por_estatus_sync', 'sincronizado')
    .then((sincronizadas) => Promise.all(
      sincronizadas.map((orden) => eliminarRegistro('outbox_ordenes', orden.folioOrden))
    ))
    .then((borradas) => {
      mostrarMensaje('mensaje-ordenes', borradas.length + ' órdenes sincronizadas eliminadas del dispositivo.', false);
      return renderizarOrdenes();
    })
    .catch((error) => {
      console.error('[TechFix] No se pudo purgar:', error);
      mostrarMensaje('mensaje-ordenes', 'No se pudieron eliminar las órdenes sincronizadas.', true);
    });
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('form-recepcion');
  if (!form) {
    return;
  }

  form.addEventListener('submit', manejarEnvioOrden);
  document.getElementById('id-cliente').addEventListener('change', mostrarDatosCliente);

  const botonPurgar = document.getElementById('btn-purgar');
  if (botonPurgar) {
    botonPurgar.addEventListener('click', purgarSincronizadas);
  }

  Promise.all([cargarClientes(), cargarTecnicos()]).then(renderizarOrdenes);
});
