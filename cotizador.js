// cotizador.js - Cotización de servicios (Parte 4)

function cargarCatalogo() { return Promise.resolve([]); }
function calcularTotales() {}
function detectarGarantia(numeroSerie) {
  return Promise.resolve({ esGarantia: false, folioPrevio: null, dias: 0 });
}
function reiniciarCotizador() {}
