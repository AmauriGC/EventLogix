// VistaTablero: resumen del evento para el staff (Issue #40).
// Todo se calcula con lo guardado en IndexedDB, así el tablero funciona sin red:
// ingresos, recepciones con incidencia, satisfacción y
// registros pendientes contra sincronizados.
self.VistaTablero = (function () {
  var STORE_ACCESOS = 'outbox_accesos';
  var STORE_LOGISTICA = 'outbox_logistica_encuestas';

  var iniciada = false;

  // Referencias a los elementos que se dibujan en iniciar().
  var tarjetaIngresos = null;
  var tarjetaIncidencias = null;
  var tarjetaSatisfaccion = null;
  var tarjetaSync = null;
  var botonActualizar = null;
  var mensaje = null;

  // Si App.avisar ya existe se usa el aviso común de la app; mientras no
  // exista, se usa el <p role="status"> propio de esta vista.
  function avisar(texto, tipo) {
    if (self.App && typeof self.App.avisar === 'function') {
      self.App.avisar(texto, tipo);
      return;
    }
    mensaje.textContent = texto;
    mensaje.className = 'tablero__mensaje tablero__mensaje--' + tipo;
    mensaje.hidden = false;
  }

  function limpiarMensaje() {
    mensaje.textContent = '';
    mensaje.hidden = true;
  }

  // Crea una tarjeta con título, un número grande y una línea de detalle.
  // Regresa las referencias para cambiar los textos al actualizar.
  function crearTarjeta(contenedor, titulo) {
    var tarjeta = document.createElement('article');
    tarjeta.className = 'tablero__tarjeta';

    var encabezado = document.createElement('h3');
    encabezado.className = 'tablero__titulo';
    encabezado.textContent = titulo;

    var valor = document.createElement('p');
    valor.className = 'tablero__valor';
    valor.textContent = '—';

    var detalle = document.createElement('p');
    detalle.className = 'tablero__detalle';

    tarjeta.appendChild(encabezado);
    tarjeta.appendChild(valor);
    tarjeta.appendChild(detalle);
    contenedor.appendChild(tarjeta);

    return { valor: valor, detalle: detalle };
  }

  // Lee los dos outbox al mismo tiempo y redibuja el tablero.
  function actualizar() {
    if (!iniciada) {
      return Promise.resolve();
    }
    botonActualizar.disabled = true; // evita lecturas repetidas por doble toque

    return Promise.all([
      DB.obtenerTodos(STORE_ACCESOS),
      DB.obtenerTodos(STORE_LOGISTICA)
    ])
      .then(function () {
        limpiarMensaje();
      })
      .catch(function (error) {
        console.error('[EventLogix] No se pudo actualizar el tablero:', error);
        avisar('No se pudo leer la información del tablero. Intenta de nuevo.', 'error');
      })
      .then(function () {
        botonActualizar.disabled = false;
      });
  }

  // Construye el tablero con createElement (nada de innerHTML).
  function dibujar(contenedor) {
    var tablero = document.createElement('div');
    tablero.className = 'tablero';

    tarjetaIngresos = crearTarjeta(tablero, 'Total de ingresos');
    tarjetaIncidencias = crearTarjeta(tablero, 'Recepciones con incidencia');
    tarjetaSatisfaccion = crearTarjeta(tablero, 'Promedio de satisfacción');
    tarjetaSync = crearTarjeta(tablero, 'Pendientes de sincronizar');

    botonActualizar = document.createElement('button');
    botonActualizar.type = 'button';
    botonActualizar.className = 'boton boton--primario';
    botonActualizar.textContent = 'Actualizar';
    botonActualizar.addEventListener('click', actualizar);

    mensaje = document.createElement('p');
    mensaje.className = 'tablero__mensaje';
    mensaje.setAttribute('role', 'status');
    mensaje.hidden = true;

    contenedor.appendChild(tablero);
    contenedor.appendChild(botonActualizar);
    contenedor.appendChild(mensaje);
  }

  function iniciar() {
    // Protección: si se llama dos veces no se dibuja un segundo tablero.
    if (iniciada) {
      return;
    }
    var contenedor = document.getElementById('vista-tablero');
    if (!contenedor) {
      return;
    }
    iniciada = true;
    dibujar(contenedor);

    // Al abrir la vista desde el menú se recalcula para ver datos frescos.
    document.addEventListener('click', function (evento) {
      if (evento.target.closest('.menu__boton[data-vista="tablero"]')) {
        actualizar();
      }
    });

    // Sync puede no existir todavía; si existe, se recalcula al terminar
    // de sincronizar para que cambien los pendientes.
    if (self.Sync && typeof self.Sync.alTerminar === 'function') {
      self.Sync.alTerminar(function () {
        actualizar();
      });
    }

    actualizar();
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  return {
    iniciar: iniciar,
    actualizar: actualizar
  };
})();
