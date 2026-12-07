// camera-helper.js - Cámara y evidencia fotográfica (Parte 3)
// RN-01 y RN-02: 1 a 3 fotos del equipo, comprimidas a 800 px JPEG 0.7.

const MAX_FOTOS_EVIDENCIA = 3;
const ANCHO_MAXIMO_FOTO = 800;
const CALIDAD_FOTO = 0.7;

let streamActual = null;
let modoCamaraActual = 'environment';
let fotosEvidencia = [];
let camaraAutorizada = false;

function mostrarErrorCamara(texto) {
  const mensaje = document.getElementById('mensaje-camara');
  if (!mensaje) {
    return;
  }
  mensaje.textContent = texto;
  mensaje.classList.add('error');
}

function limpiarErrorCamara() {
  const mensaje = document.getElementById('mensaje-camara');
  if (!mensaje) {
    return;
  }
  mensaje.textContent = '';
  mensaje.classList.remove('error');
}

function detenerCamaraActiva() {
  if (streamActual) {
    streamActual.getTracks().forEach((track) => track.stop());
    streamActual = null;
  }

  const visor = document.getElementById('visor-camara');
  if (visor) {
    visor.srcObject = null;
  }
}

function mensajePermisoDenegado() {
  const esIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (esIOS) {
    return 'El permiso de cámara está bloqueado. En iPhone: Ajustes → Safari → Cámara → Permitir. Si lo bloqueaste en la app instalada, quitá el icono de inicio, borrá los datos del sitio y volvé a agregarla.';
  }
  return 'El permiso de cámara está bloqueado. Habilitalo desde el candado de la barra de direcciones y volvé a intentar.';
}

function iniciarCamara(modo) {
  // Alternar de cámara exige parar los tracks previos: un track activo por dispositivo.
  detenerCamaraActiva();
  limpiarErrorCamara();

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    mostrarErrorCamara('Este navegador no permite usar la cámara. Abrí la aplicación con HTTPS.');
    return Promise.reject(new Error('getUserMedia no disponible'));
  }

  const panel = document.getElementById('panel-camara');
  const aviso = document.getElementById('aviso-camara');

  // El panel debe estar visible antes de asignar el stream: iOS no reproduce
  // el video si el elemento está oculto en ese momento.
  if (aviso) {
    aviso.hidden = true;
  }
  if (panel) {
    panel.hidden = false;
  }

  return new Promise((resolve, reject) => {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: modo }, audio: false })
      .then((stream) => {
        streamActual = stream;
        camaraAutorizada = true;

        const visor = document.getElementById('visor-camara');
        if (visor) {
          visor.srcObject = stream;
          const reproduccion = visor.play();
          if (reproduccion && reproduccion.catch) {
            reproduccion.catch(() => {});
          }
        }

        // En iOS el primer cuadro puede tardar; si nunca llega, se avisa.
        setTimeout(() => {
          const actual = document.getElementById('visor-camara');
          if (streamActual && actual && actual.videoWidth === 0) {
            mostrarErrorCamara('La cámara no entregó imagen. Cerrá otras aplicaciones que la estén usando y volvé a intentar.');
          }
        }, 2500);

        resolve(stream);
      })
      .catch((error) => {
        camaraAutorizada = false;
        if (panel) {
          panel.hidden = true;
        }
        if (aviso) {
          aviso.hidden = true;
        }

        let texto = 'No se pudo encender la cámara. Intentalo de nuevo.';
        if (error && error.name === 'NotAllowedError') {
          texto = mensajePermisoDenegado();
        } else if (error && error.name === 'NotFoundError') {
          texto = 'No se encontró ninguna cámara en este dispositivo.';
        } else if (error && (error.name === 'NotReadableError' || error.name === 'TrackStartError')) {
          texto = 'La cámara está ocupada por otra aplicación. Cerrala e intentalo de nuevo.';
        }
        mostrarErrorCamara(texto);
        reject(error);
      });
  });
}

function eliminarFoto(indice) {
  if (indice < 0 || indice >= fotosEvidencia.length) {
    return;
  }
  fotosEvidencia.splice(indice, 1);
  pintarGaleria();
}

function pintarGaleria() {
  const galeria = document.getElementById('galeria-fotos');
  const contador = document.getElementById('contador-fotos');
  const boton = document.getElementById('btn-preparar-camara');
  const campo = document.getElementById('fotos-evidencia');

  if (campo) {
    campo.value = JSON.stringify(fotosEvidencia.map((foto) => foto.base64));
  }
  if (contador) {
    contador.textContent = fotosEvidencia.length + ' de ' + MAX_FOTOS_EVIDENCIA + ' fotos';
  }
  if (galeria) {
    galeria.innerHTML = '';
    fotosEvidencia.forEach((foto, indice) => {
      const contenedor = document.createElement('div');
      contenedor.className = 'miniatura';

      const miniatura = document.createElement('img');
      miniatura.src = foto.base64;
      miniatura.alt = 'Evidencia del equipo recibido';

      const borrar = document.createElement('button');
      borrar.type = 'button';
      borrar.className = 'btn-borrar-foto';
      borrar.dataset.indice = String(indice);
      borrar.setAttribute('aria-label', 'Eliminar esta foto');
      borrar.textContent = '×';

      contenedor.append(miniatura, borrar);
      galeria.appendChild(contenedor);
    });
  }
  if (boton) {
    boton.disabled = fotosEvidencia.length >= MAX_FOTOS_EVIDENCIA;
  }
}

function capturarFoto() {
  return new Promise((resolve, reject) => {
    const visor = document.getElementById('visor-camara');
    const canvas = document.getElementById('canvas-foto');

    if (fotosEvidencia.length >= MAX_FOTOS_EVIDENCIA) {
      reject(new Error('Ya se registraron las ' + MAX_FOTOS_EVIDENCIA + ' fotos permitidas.'));
      return;
    }

    if (!streamActual || !visor || !canvas) {
      reject(new Error('La cámara no está activa.'));
      return;
    }

    if (visor.videoWidth === 0) {
      reject(new Error('La cámara todavía no muestra imagen. Esperá un segundo y volvé a capturar.'));
      return;
    }

    const escala = Math.min(1, ANCHO_MAXIMO_FOTO / visor.videoWidth);
    canvas.width = Math.round(visor.videoWidth * escala);
    canvas.height = Math.round(visor.videoHeight * escala);
    canvas.getContext('2d').drawImage(visor, 0, 0, canvas.width, canvas.height);

    const base64 = canvas.toDataURL('image/jpeg', CALIDAD_FOTO);
    // El LED se apaga en cuanto se capturó la evidencia: la cámara no queda encendida en fondo.
    detenerCamaraActiva();

    const panel = document.getElementById('panel-camara');
    if (panel) {
      panel.hidden = true;
    }

    const foto = {
      base64: base64,
      ancho: canvas.width,
      alto: canvas.height,
      // Un carácter base64 equivale aprox. a 3/4 de byte; la cabecera data: no es cuerpo de imagen.
      pesoKB: Math.round(((base64.length - base64.indexOf(',') - 1) * 3 / 4) / 1024)
    };

    fotosEvidencia.push(foto);
    pintarGaleria();
    resolve(foto);
  });
}

function obtenerFotosEvidencia() {
  return fotosEvidencia.map((foto) => foto.base64);
}

function limpiarEvidencia() {
  detenerCamaraActiva();
  fotosEvidencia = [];

  const panel = document.getElementById('panel-camara');
  if (panel) {
    panel.hidden = true;
  }
  const aviso = document.getElementById('aviso-camara');
  if (aviso) {
    aviso.hidden = true;
  }
  limpiarErrorCamara();
  pintarGaleria();
}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('btn-preparar-camara')) {
    return;
  }

  const galeria = document.getElementById('galeria-fotos');
  if (galeria) {
    galeria.addEventListener('click', (evento) => {
      const boton = evento.target.closest('.btn-borrar-foto');
      if (!boton) {
        return;
      }
      eliminarFoto(Number(boton.dataset.indice));
    });
  }

  // Pre-permiso: el primer clic solo informa, nunca se pide acceso al cargar la página.
  // Una vez que el usuario autorizó la cámara en esta sesión, los siguientes clics
  // abren la cámara directamente.
  document.getElementById('btn-preparar-camara').addEventListener('click', () => {
    if (fotosEvidencia.length >= MAX_FOTOS_EVIDENCIA) {
      return;
    }

    if (camaraAutorizada) {
      iniciarCamara(modoCamaraActual).catch(() => {});
      return;
    }

    const aviso = document.getElementById('aviso-camara');
    if (aviso) {
      aviso.hidden = false;
    }
  });

  document.getElementById('btn-confirmar-camara').addEventListener('click', () => {
    iniciarCamara(modoCamaraActual).catch(() => {});
  });

  document.getElementById('btn-cancelar-camara').addEventListener('click', () => {
    const aviso = document.getElementById('aviso-camara');
    if (aviso) {
      aviso.hidden = true;
    }
  });

  document.getElementById('btn-capturar-foto').addEventListener('click', () => {
    capturarFoto().catch((error) => {
      mostrarErrorCamara(error.message);
    });
  });

  document.getElementById('btn-alternar-camara').addEventListener('click', () => {
    modoCamaraActual = modoCamaraActual === 'environment' ? 'user' : 'environment';
    iniciarCamara(modoCamaraActual).catch(() => {});
  });

  document.getElementById('btn-apagar-camara').addEventListener('click', () => {
    detenerCamaraActiva();
    const panel = document.getElementById('panel-camara');
    if (panel) {
      panel.hidden = true;
    }
  });
});
