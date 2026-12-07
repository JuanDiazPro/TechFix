// camera-helper.js - Cámara y evidencia fotográfica (Parte 3)
// RN-01 y RN-02: 1 a 3 fotos del equipo, comprimidas a 800 px JPEG 0.7.

const MAX_FOTOS_EVIDENCIA = 3;
const ANCHO_MAXIMO_FOTO = 800;
const CALIDAD_FOTO = 0.7;

let streamActual = null;
let modoCamaraActual = 'environment';
let fotosEvidencia = [];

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

function iniciarCamara(modo) {
  // Alternar de cámara exige parar los tracks previos: un track activo por dispositivo.
  detenerCamaraActiva();

  const mensaje = document.getElementById('mensaje-camara');
  if (mensaje) {
    mensaje.textContent = '';
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (mensaje) {
      mensaje.textContent = 'Este navegador no permite usar la cámara.';
    }
    return Promise.reject(new Error('getUserMedia no disponible'));
  }

  return new Promise((resolve, reject) => {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: modo }, audio: false })
      .then((stream) => {
        streamActual = stream;
        const visor = document.getElementById('visor-camara');
        if (visor) {
          visor.srcObject = stream;
        }
        const panel = document.getElementById('panel-camara');
        if (panel) {
          panel.hidden = false;
        }
        const aviso = document.getElementById('aviso-camara');
        if (aviso) {
          aviso.hidden = true;
        }
        resolve(stream);
      })
      .catch((error) => {
        let texto = 'No se pudo encender la cámara. Inténtalo de nuevo.';
        if (error && error.name === 'NotAllowedError') {
          texto = 'El permiso de cámara fue denegado. Habilítalo en los ajustes del navegador.';
        } else if (error && error.name === 'NotFoundError') {
          texto = 'No se encontró ninguna cámara en este dispositivo.';
        }
        if (mensaje) {
          mensaje.textContent = texto;
        }
        reject(error);
      });
  });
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
    fotosEvidencia.forEach((foto) => {
      const miniatura = document.createElement('img');
      miniatura.src = foto.base64;
      miniatura.alt = 'Evidencia del equipo recibido';
      galeria.appendChild(miniatura);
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

    if (!streamActual || !visor || !canvas || visor.videoWidth === 0) {
      reject(new Error('La cámara no está activa.'));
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
  const mensaje = document.getElementById('mensaje-camara');
  if (mensaje) {
    mensaje.textContent = '';
  }
  pintarGaleria();
}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('btn-preparar-camara')) {
    return;
  }

  // Pre-permiso: el primer clic solo informa, nunca se pide acceso al cargar la página.
  document.getElementById('btn-preparar-camara').addEventListener('click', () => {
    if (fotosEvidencia.length >= MAX_FOTOS_EVIDENCIA) {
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
      console.warn('[TechFix] No se pudo capturar la foto:', error.message);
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
