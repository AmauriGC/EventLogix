// VistaTablero: resumen del evento para el staff (Issue #40).
// Todo se calcula con lo guardado en IndexedDB, así el tablero funciona sin red:
// aforo por sala, ingresos, recepciones con incidencia, satisfacción y
// registros pendientes contra sincronizados.
self.VistaTablero = (function () {
  var STORE_ACCESOS = 'outbox_accesos';
  var STORE_LOGISTICA = 'outbox_logistica_encuestas';

  var iniciada = false;

  // Referencias a los elementos que se dibujan en iniciar().
  var listaAforo = null;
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

  // ---------- Cálculos (no tocan el DOM, solo cuentan) ----------

  function contarPorEstatus(registros, estatus) {
    return registros.filter(function (registro) {
      return registro.estatusSync === estatus;
    }).length;
  }

  // Los intentos de doble check-in se guardan en el mismo outbox (D2),
  // por eso no cuentan como ingresos y se muestran aparte.
  function resumirAccesos(accesos) {
    var bloqueados = contarPorEstatus(accesos, 'duplicado_bloqueado');
    return {
      ingresos: accesos.length - bloqueados,
      bloqueados: bloqueados
    };
  }

  // Incidencia = la entrega llegó incompleta o dañada (RN-05).
  function resumirRecepciones(logistica) {
    var recepciones = logistica.filter(function (registro) {
      return registro.tipoRegistro === 'recepcion_proveedor';
    });
    var incidencias = recepciones.filter(function (registro) {
      return registro.condicionEntrega === 'incompleta' ||
        registro.condicionEntrega === 'danada';
    });
    return { incidencias: incidencias.length, total: recepciones.length };
  }

  // Regresa el promedio como texto con 1 decimal, o '—' si nadie ha contestado.
  function resumirEncuestas(logistica) {
    var encuestas = logistica.filter(function (registro) {
      return registro.tipoRegistro === 'encuesta_salida';
    });
    if (encuestas.length === 0) {
      return { promedio: '—', respuestas: 0 };
    }
    var suma = 0;
    encuestas.forEach(function (registro) {
      suma += Number(registro.calificacionEstrellas);
    });
    return {
      promedio: (suma / encuestas.length).toFixed(1),
      respuestas: encuestas.length
    };
  }

  // Se juntan los dos outbox porque ambos se sincronizan con la API.
  function resumirSync(accesos, logistica) {
    var todos = accesos.concat(logistica);
    return {
      pendientes: contarPorEstatus(todos, 'pendiente'),
      sincronizados: contarPorEstatus(todos, 'sincronizado')
    };
  }

  // ---------- Dibujo ----------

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

  function escribirTarjeta(tarjeta, valor, detalle) {
    tarjeta.valor.textContent = valor;
    tarjeta.detalle.textContent = detalle;
  }

  function mostrarResumen(accesos, logistica) {
    var ingresos = resumirAccesos(accesos);
    var recepciones = resumirRecepciones(logistica);
    var encuestas = resumirEncuestas(logistica);
    var sync = resumirSync(accesos, logistica);

    escribirTarjeta(tarjetaIngresos, String(ingresos.ingresos),
      'Doble check-in bloqueado: ' + ingresos.bloqueados);
    escribirTarjeta(tarjetaIncidencias, recepciones.incidencias + ' / ' + recepciones.total,
      'Entregas incompletas o dañadas');
    escribirTarjeta(tarjetaSatisfaccion, encuestas.promedio,
      encuestas.respuestas === 1 ? '1 respuesta' : encuestas.respuestas + ' respuestas');
    escribirTarjeta(tarjetaSync, String(sync.pendientes),
      'Pendientes · Sincronizados: ' + sync.sincronizados);
  }

  // Una fila por sala: nombre, "aforo / cupo" y una barra <progress>.
  // salas es null cuando Reglas no está disponible o no pudo calcular.
  function dibujarAforo(salas) {
    listaAforo.textContent = ''; // borra las filas anteriores

    if (salas === null) {
      var aviso = document.createElement('li');
      aviso.textContent = 'Aforo no disponible';
      listaAforo.appendChild(aviso);
      return;
    }

    salas.forEach(function (sala) {
      var llena = sala.aforoActual >= sala.cupoMaximo;

      var fila = document.createElement('li');
      fila.className = 'tablero__sala';
      if (llena) {
        fila.classList.add('tablero__sala--llena');
      }

      var texto = document.createElement('span');
      texto.textContent = sala.nombreSala + ': ' + sala.aforoActual + ' / ' +
        sala.cupoMaximo + (llena ? ' (llena)' : '');

      // <progress> no acepta value mayor que max, por eso se topa al cupo.
      var barra = document.createElement('progress');
      barra.max = sala.cupoMaximo;
      barra.value = Math.min(sala.aforoActual, sala.cupoMaximo);
      barra.setAttribute('aria-label', 'Ocupación de ' + sala.nombreSala);

      fila.appendChild(texto);
      fila.appendChild(barra);
      listaAforo.appendChild(fila);
    });
  }

  // Si Reglas no existe o falla (por ejemplo, sin eventos.json en caché),
  // se resuelve con null para que el resto del tablero sí se muestre.
  function leerAforo() {
    if (!self.Reglas || typeof self.Reglas.aforoPorSala !== 'function') {
      return Promise.resolve(null);
    }
    return self.Reglas.aforoPorSala().catch(function (error) {
      console.error('[EventLogix] No se pudo calcular el aforo:', error);
      return null;
    });
  }

  // Lee los dos outbox y el aforo al mismo tiempo y redibuja el tablero.
  function actualizar() {
    if (!iniciada) {
      return Promise.resolve();
    }
    botonActualizar.disabled = true; // evita lecturas repetidas por doble toque

    return Promise.all([
      DB.obtenerTodos(STORE_ACCESOS),
      DB.obtenerTodos(STORE_LOGISTICA),
      leerAforo()
    ])
      .then(function (resultados) {
        mostrarResumen(resultados[0], resultados[1]);
        dibujarAforo(resultados[2]);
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

    // Aforo por sala: es una lista, no un solo número.
    var tarjetaAforo = document.createElement('article');
    tarjetaAforo.className = 'tablero__tarjeta tablero__tarjeta--aforo';
    var tituloAforo = document.createElement('h3');
    tituloAforo.className = 'tablero__titulo';
    // El aforo cuenta solo los ingresos de hoy (D5: el turno es el día).
    tituloAforo.textContent = 'Aforo por sala (hoy)';
    listaAforo = document.createElement('ul');
    listaAforo.className = 'tablero__salas';
    tarjetaAforo.appendChild(tituloAforo);
    tarjetaAforo.appendChild(listaAforo);
    tablero.appendChild(tarjetaAforo);

    // A diferencia del aforo, aquí se cuentan todos los días guardados.
    tarjetaIngresos = crearTarjeta(tablero, 'Total de ingresos (todos los días)');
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
