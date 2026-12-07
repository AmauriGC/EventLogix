// VistaProveedores: recepción de proveedores en el muelle de carga (D1).
// Orden de la recepción: datos de la entrega → zona de descarga (RN-04,
// GPS o Plan B) → foto de evidencia si hay incidencia (RN-05) → firmar.
// Las reglas las decide Reglas; esta vista solo pide los datos, abre GPS y
// cámara (siempre después de App.prePermiso) y muestra los resultados.
self.VistaProveedores = (function () {
  var STORE = 'outbox_logistica_encuestas';

  var iniciada = false;
  var contenedor = null;

  // Datos cargados al iniciar.
  var proveedores = [];
  var puertas = [];

  // Campos del formulario.
  var selectProveedor = null;
  var detalleProveedor = null;
  var selectPuerta = null;
  var campoCantidad = null;
  var selectCondicion = null;

  // Zona de descarga (RN-04): null hasta validar la ubicación.
  // { validacionZona, distanciaMetros, posicion }
  var zona = null;
  var resultadoZona = null;
  var campoAnden = null;
  var etiquetaAnden = null;

  // Deshabilita todos los botones mientras una promesa está en curso: evita
  // pedir el GPS o abrir la cámara dos veces por doble toque.
  function ponerOcupado(ocupado) {
    contenedor.querySelectorAll('button').forEach(function (boton) {
      boton.disabled = ocupado;
    });
  }

  // Crea un <label> + campo con el mismo id para que tocar el texto enfoque el campo.
  function crearCampo(padre, id, texto, campo) {
    var etiqueta = document.createElement('label');
    etiqueta.className = 'proveedores__etiqueta';
    etiqueta.htmlFor = id;
    etiqueta.textContent = texto;
    campo.id = id;
    campo.className = 'proveedores__campo';
    padre.appendChild(etiqueta);
    padre.appendChild(campo);
    return campo;
  }

  function crearSeccion(titulo) {
    var seccion = document.createElement('section');
    seccion.className = 'proveedores__seccion';
    var encabezado = document.createElement('h3');
    encabezado.className = 'proveedores__titulo';
    encabezado.textContent = titulo;
    seccion.appendChild(encabezado);
    contenedor.appendChild(seccion);
    return seccion;
  }

  function crearBoton(texto, clase, alTocar) {
    var boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'boton ' + clase;
    boton.textContent = texto;
    boton.addEventListener('click', alTocar);
    return boton;
  }

  function llenarSelect(select, lista, valor, texto) {
    select.textContent = ''; // borra las opciones anteriores
    lista.forEach(function (elemento) {
      var opcion = document.createElement('option');
      opcion.value = elemento[valor];
      opcion.textContent = texto(elemento);
      select.appendChild(opcion);
    });
  }

  function buscarPor(lista, campo, valor) {
    var encontrados = lista.filter(function (elemento) {
      return elemento[campo] === valor;
    });
    return encontrados.length > 0 ? encontrados[0] : null;
  }

  function proveedorElegido() {
    return buscarPor(proveedores, 'idProveedor', selectProveedor.value);
  }

  function puertaElegida() {
    return buscarPor(puertas, 'idPuerta', selectPuerta.value);
  }

  // Muestra lo pactado y propone esa cantidad como la recibida.
  function alCambiarProveedor() {
    var proveedor = proveedorElegido();
    if (!proveedor) {
      detalleProveedor.textContent = '';
      return;
    }
    detalleProveedor.textContent = 'Pactado: ' + proveedor.cantidadPactada + ' · ' +
      proveedor.recursoEntregado + ' · ' + proveedor.horaPactada + ' h';
    campoCantidad.value = proveedor.cantidadPactada;
  }

  function dibujarEntrega() {
    var seccion = crearSeccion('1 · Entrega');

    selectProveedor = crearCampo(seccion, 'prov-proveedor', 'Proveedor', document.createElement('select'));
    selectProveedor.addEventListener('change', alCambiarProveedor);

    detalleProveedor = document.createElement('p');
    detalleProveedor.className = 'proveedores__detalle';
    seccion.appendChild(detalleProveedor);

    selectPuerta = crearCampo(seccion, 'prov-puerta', 'Muelle o puerta', document.createElement('select'));

    campoCantidad = document.createElement('input');
    campoCantidad.type = 'number';
    campoCantidad.min = '0';
    campoCantidad.inputMode = 'numeric';
    crearCampo(seccion, 'prov-cantidad', 'Cantidad recibida', campoCantidad);

    selectCondicion = crearCampo(seccion, 'prov-condicion', 'Condición de la entrega', document.createElement('select'));
    llenarSelect(selectCondicion, [
      { valor: 'completa', texto: 'Completa' },
      { valor: 'incompleta', texto: 'Incompleta' },
      { valor: 'danada', texto: 'Dañada' }
    ], 'valor', function (opcion) { return opcion.texto; });
  }

  // ---------- RN-04: zona de descarga ----------

  // Al cambiar de muelle, la validación anterior ya no sirve.
  function olvidarZona() {
    zona = null;
    resultadoZona.textContent = 'Sin validar.';
    resultadoZona.className = 'proveedores__resultado';
    campoAnden.value = '';
    campoAnden.hidden = true;
    etiquetaAnden.hidden = true;
  }

  function mostrarZona(resultado, posicion) {
    zona = {
      validacionZona: resultado.validacionZona,
      distanciaMetros: resultado.distanciaMetros === undefined ? null : resultado.distanciaMetros,
      posicion: posicion
    };

    var precision = posicion ? ' (precisión ±' + posicion.precisionMetros + ' m)' : '';
    var esPlanB = resultado.validacionZona === 'plan_b_manual';

    if (resultado.validacionZona === 'dentro_zona') {
      resultadoZona.textContent = '✔ Dentro de zona: a ' + resultado.distanciaMetros + ' m del muelle' + precision + '.';
      App.avisar('Ubicación validada: dentro de la zona de descarga.', 'ok');
    } else if (resultado.validacionZona === 'fuera_zona_descarga') {
      resultadoZona.textContent = '✘ Fuera de zona: a ' + resultado.distanciaMetros + ' m (más de ' +
        Geo.RADIO_DESCARGA_METROS + ' m)' + precision + '. Se registrará como fuera_zona_descarga.';
      App.avisar('Fuera de la zona de descarga: la recepción quedará marcada.', 'error');
    } else {
      resultadoZona.textContent = 'Plan B: escribe el número de andén o puerta física.';
    }

    resultadoZona.className = 'proveedores__resultado proveedores__resultado--' + resultado.validacionZona;
    campoAnden.hidden = !esPlanB;
    etiquetaAnden.hidden = !esPlanB;
    if (esPlanB) {
      campoAnden.focus();
    }
  }

  // Textos de los rechazos de App.prePermiso y Geo.obtenerPosicion.
  var MOTIVOS_GPS = {
    CANCELADO: 'Sin ubicación: se usa el Plan B.',
    OCUPADO: 'Ya hay otra solicitud de permiso abierta.',
    DENEGADO: 'Permiso de ubicación denegado: se usa el Plan B.',
    TIMEOUT: 'El GPS no respondió (muelle techado o subterráneo): se usa el Plan B.',
    NO_DISPONIBLE: 'No hay GPS disponible: se usa el Plan B.'
  };

  // Puerta interior: directo al Plan B, sin pedir el GPS.
  // Puerta exterior: pre-permiso → GPS → Reglas.validarZona. Cualquier
  // rechazo (incluido "Ahora no") también termina en Plan B (RN-04).
  function validarUbicacion() {
    var puerta = puertaElegida();
    if (!puerta) {
      App.avisar('Elige un muelle o puerta.', 'info');
      return;
    }

    if (puerta.esInteriorSinGPS) {
      Reglas.validarZona(puerta, null).then(function (resultado) {
        mostrarZona(resultado, null);
      });
      return;
    }

    ponerOcupado(true);
    App.prePermiso('Ubicación',
      'Usamos tu ubicación una sola vez para validar que la descarga sea a menos de ' +
      Geo.RADIO_DESCARGA_METROS + ' m del muelle.')
      .then(function () {
        return Geo.obtenerPosicion(10000);
      })
      .then(function (posicion) {
        return Reglas.validarZona(puerta, posicion).then(function (resultado) {
          mostrarZona(resultado, posicion);
        });
      }, function (motivo) {
        if (motivo === 'OCUPADO') {
          App.avisar(MOTIVOS_GPS.OCUPADO, 'info');
          return;
        }
        App.avisar(MOTIVOS_GPS[motivo] || 'No se obtuvo la ubicación: se usa el Plan B.', 'info');
        return Reglas.validarZona(puerta, motivo).then(function (resultado) {
          mostrarZona(resultado, null);
        });
      })
      .catch(function (error) {
        console.error('[EventLogix] Falló la validación de zona:', error);
        App.avisar('No se pudo validar la zona. Intenta de nuevo.', 'error');
      })
      .then(function () {
        ponerOcupado(false);
      });
  }

  function dibujarZona() {
    var seccion = crearSeccion('2 · Zona de descarga (RN-04)');

    seccion.appendChild(crearBoton('Validar ubicación', 'boton--primario', validarUbicacion));

    resultadoZona = document.createElement('p');
    seccion.appendChild(resultadoZona);

    campoAnden = document.createElement('input');
    campoAnden.type = 'text';
    campoAnden.placeholder = 'Ej. Andén 3';
    crearCampo(seccion, 'prov-anden', 'Número de andén (Plan B)', campoAnden);
    etiquetaAnden = campoAnden.previousSibling;

    selectPuerta.addEventListener('change', olvidarZona);
    olvidarZona();
  }

  function dibujar() {
    dibujarEntrega();
    dibujarZona();
  }

  // Lee proveedores y puertas. Si el padrón aún no está en IndexedDB (nadie
  // abrió Acceso), se carga aquí; sin red se usa lo que ya haya guardado.
  function cargarDatos() {
    var lecturaProveedores = DB.obtenerTodos('proveedores_logistica').then(function (lista) {
      if (lista.length > 0) {
        return lista;
      }
      return DB.cargarPadron().then(function () {
        return DB.obtenerTodos('proveedores_logistica');
      });
    });

    return Promise.all([lecturaProveedores, Reglas.cargarEvento()])
      .then(function (resultados) {
        proveedores = resultados[0];
        puertas = resultados[1].puertasAcceso;

        llenarSelect(selectProveedor, proveedores, 'idProveedor', function (proveedor) {
          return proveedor.empresa;
        });
        llenarSelect(selectPuerta, puertas, 'idPuerta', function (puerta) {
          return puerta.nombrePuerta + (puerta.esInteriorSinGPS ? ' (interior, sin GPS)' : '');
        });
        alCambiarProveedor();
      })
      .catch(function (error) {
        console.error('[EventLogix] No se pudieron cargar proveedores o puertas:', error);
        App.avisar('No se pudieron cargar los proveedores. Abre la app una vez con internet.', 'error');
      });
  }

  function iniciar() {
    // Protección: si se llama dos veces no se dibuja una segunda vista.
    if (iniciada) {
      return;
    }
    contenedor = document.getElementById('vista-proveedores');
    if (!contenedor) {
      return;
    }
    iniciada = true;
    dibujar();
    cargarDatos();
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  return {
    iniciar: iniciar
  };
})();
