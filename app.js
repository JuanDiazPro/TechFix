// app.js - Navegación, instalación e indicador de red

let eventoInstalacionDiferido = null;

function verificarEntornoIOS() {
  const esIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const estaInstalada = window.navigator.standalone === true ||
                        window.matchMedia('(display-mode: standalone)').matches;
  const guia = document.getElementById('instrucciones-ios');

  if (esIOS && !estaInstalada && guia) {
    guia.hidden = false;
  }
}

function inicializarInstalacion() {
  const boton = document.getElementById('btn-instalar');

  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault();
    eventoInstalacionDiferido = evento;
    if (boton) {
      boton.hidden = false;
    }
  });

  if (!boton) {
    return;
  }

  boton.addEventListener('click', () => {
    if (!eventoInstalacionDiferido) {
      return;
    }

    eventoInstalacionDiferido.prompt();
    eventoInstalacionDiferido.userChoice.then((resultado) => {
      if (resultado.outcome === 'accepted') {
        boton.hidden = true;
      }
      eventoInstalacionDiferido = null;
    });
  });

  window.addEventListener('appinstalled', () => {
    boton.hidden = true;
  });
}

function inicializarNavegacion() {
  const pestanas = document.querySelectorAll('.tab');

  pestanas.forEach((pestana) => {
    pestana.addEventListener('click', () => {
      pestanas.forEach((otra) => otra.classList.remove('activo'));
      pestana.classList.add('activo');

      document.querySelectorAll('.vista').forEach((vista) => {
        vista.classList.remove('activa');
      });

      const destino = document.getElementById(pestana.dataset.vista);
      if (destino) {
        destino.classList.add('activa');
      }

      window.scrollTo(0, 0);
    });
  });
}

function actualizarIndicadorRed() {
  const badge = document.getElementById('badge-red');
  if (!badge) {
    return;
  }

  const enLinea = navigator.onLine;
  badge.textContent = enLinea ? 'En línea' : 'Sin conexión';
  badge.classList.toggle('online', enLinea);
  badge.classList.toggle('offline', !enLinea);
}

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    return;
  }

  navigator.serviceWorker.register('./sw.js')
    .then((registro) => {
      console.log('[TechFix] Service Worker activo en:', registro.scope);
    })
    .catch((error) => {
      console.error('[TechFix] No se pudo registrar el Service Worker:', error);
    });
}

// El evento beforeinstallprompt puede dispararse antes de DOMContentLoaded,
// por eso el escuchador se registra en cuanto se carga este archivo.
inicializarInstalacion();

document.addEventListener('DOMContentLoaded', () => {
  const cerrarIOS = document.getElementById('btn-cerrar-ios');
  if (cerrarIOS) {
    cerrarIOS.addEventListener('click', () => {
      document.getElementById('instrucciones-ios').hidden = true;
    });
  }

  verificarEntornoIOS();
  actualizarIndicadorRed();
  inicializarNavegacion();
  registrarServiceWorker();
});

window.addEventListener('online', actualizarIndicadorRed);
window.addEventListener('offline', actualizarIndicadorRed);
