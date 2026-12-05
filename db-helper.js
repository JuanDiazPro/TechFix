// db-helper.js - Acceso a IndexedDB (Parte 2)

const DB_NAME = 'techfix-db';
const DB_VERSION = 1;
const API_ORDENES_URL = 'https://jsonplaceholder.typicode.com/posts';

function abrirDB() { return Promise.resolve(null); }
function guardarRegistro(nombreStore, datos) { return Promise.resolve(null); }
function obtenerTodos(nombreStore) { return Promise.resolve([]); }
function obtenerPorId(nombreStore, llave) { return Promise.resolve(null); }
function obtenerPorIndice(nombreStore, indice, valor) { return Promise.resolve([]); }
function actualizarRegistro(nombreStore, datos) { return Promise.resolve(true); }
function eliminarRegistro(nombreStore, llave) { return Promise.resolve(true); }
function actualizarOrden(folioOrden, cambios) { return Promise.resolve(null); }
function prepararPayloadOrden(orden) { return orden; }
