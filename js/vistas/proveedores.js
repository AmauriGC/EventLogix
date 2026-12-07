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

  // Evidencia (RN-05): la foto se exige solo si hay incidencia.
  var requiereFoto = false;
  var evidencia = null; // data URL JPEG 800 px
  var seccionEvidencia = null;
  var motivoEvidencia = null;
  var video = null;
  var fotoEvidencia = null;
  var botonAbrirCamara = null;
  var botonCapturar = null;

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
    campoCantidad.value = String(proveedor.cantidadPactada);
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

  // ---------- RN-05: evidencia fotográfica ----------

  function entregaActual() {
    return {
      condicionEntrega: selectCondicion.value,
      cantidadRecibida: Number(campoCantidad.value)
    };
  }

  // Apaga la cámara y deja los botones como al inicio. Se llama al capturar,
  // al dejar de requerir foto, al firmar y al salir de la vista.
  function apagarCamara() {
    Camara.detener();
    video.srcObject = null;
    video.hidden = true;
    botonCapturar.hidden = true;
    botonAbrirCamara.hidden = false;
  }

  function olvidarEvidencia() {
    evidencia = null;
    fotoEvidencia.removeAttribute('src');
    fotoEvidencia.hidden = true;
    botonAbrirCamara.textContent = 'Abrir cámara trasera';
  }

  // Pregunta a Reglas si esta entrega exige foto y muestra u oculta la sección.
  function revisarEvidencia() {
    var proveedor = proveedorElegido();
    if (!proveedor) {
      return Promise.resolve();
    }

    var entrega = entregaActual();
    return Reglas.requiereEvidencia(entrega, proveedor).then(function (resultado) {
      requiereFoto = resultado.requiere;
      seccionEvidencia.hidden = !requiereFoto;

      if (!requiereFoto) {
        apagarCamara();
        olvidarEvidencia();
        return;
      }

      var textos = {
        INCOMPLETA: 'La entrega llegó incompleta',
        DANADA: 'La entrega llegó dañada',
        CANTIDAD_MENOR: 'Llegó menos de lo pactado (' + entrega.cantidadRecibida + ' de ' + proveedor.cantidadPactada + ')'
      };
      motivoEvidencia.textContent = textos[resultado.motivo] +
        ': toma al menos 1 foto de evidencia antes de firmar.';
    });
  }

  var MOTIVOS_CAMARA = {
    CANCELADO: 'Sin foto de evidencia no se puede firmar esta recepción.',
    OCUPADO: 'Ya hay otra solicitud de permiso abierta.',
    DENEGADO: 'Permiso de cámara denegado. Actívalo en los ajustes del sitio.',
    NO_DISPONIBLE: 'No se encontró una cámara disponible en este equipo.'
  };

  // Pre-permiso → cámara TRASERA ('environment'), la que apunta a la carga.
  function abrirCamara() {
    ponerOcupado(true);
    App.prePermiso('Cámara',
      'Tomamos una foto de evidencia de la entrega con la cámara trasera.')
      .then(function () {
        return Camara.iniciar(video, 'environment');
      })
      .then(function () {
        video.hidden = false;
        botonCapturar.hidden = false;
        botonAbrirCamara.hidden = true;
      })
      .catch(function (motivo) {
        App.avisar(MOTIVOS_CAMARA[motivo] || 'No se pudo abrir la cámara.', motivo === 'CANCELADO' ? 'info' : 'error');
      })
      .then(function () {
        ponerOcupado(false);
      });
  }

  // 800 px y JPEG 0.7 (RN-06); después se apaga la cámara.
  function capturar() {
    ponerOcupado(true);
    Camara.capturar(video, Camara.ANCHO_LOGISTICA)
      .then(function (foto) {
        evidencia = foto;
        fotoEvidencia.src = foto;
        fotoEvidencia.hidden = false;
        apagarCamara();
        botonAbrirCamara.textContent = 'Repetir foto';
        App.avisar('Foto de evidencia lista.', 'ok');
      })
      .catch(function (error) {
        console.error('[EventLogix] No se pudo capturar la evidencia:', error);
        App.avisar('No se pudo tomar la foto. Intenta de nuevo.', 'error');
      })
      .then(function () {
        ponerOcupado(false);
      });
  }

  function dibujarEvidencia() {
    seccionEvidencia = crearSeccion('3 · Evidencia (RN-05)');
    seccionEvidencia.hidden = true;

    motivoEvidencia = document.createElement('p');
    motivoEvidencia.className = 'proveedores__detalle';
    seccionEvidencia.appendChild(motivoEvidencia);

    // autoplay playsinline muted: sin playsinline, iPhone abre el video en
    // pantalla completa.
    video = document.createElement('video');
    video.className = 'proveedores__video';
    video.autoplay = true;
    video.muted = true;
    video.setAttribute('playsinline', '');
    video.hidden = true;
    seccionEvidencia.appendChild(video);

    fotoEvidencia = document.createElement('img');
    fotoEvidencia.className = 'proveedores__foto';
    fotoEvidencia.alt = 'Foto de evidencia de la entrega';
    fotoEvidencia.hidden = true;
    seccionEvidencia.appendChild(fotoEvidencia);

    botonAbrirCamara = crearBoton('Abrir cámara trasera', 'boton--secundario', abrirCamara);
    botonCapturar = crearBoton('Tomar foto', 'boton--primario', capturar);
    botonCapturar.hidden = true;
    seccionEvidencia.appendChild(botonAbrirCamara);
    seccionEvidencia.appendChild(botonCapturar);

    selectCondicion.addEventListener('change', revisarEvidencia);
    campoCantidad.addEventListener('input', revisarEvidencia);
    selectProveedor.addEventListener('change', revisarEvidencia);
  }

  // ---------- Firmar: guardar en el outbox ----------

  // Deja la vista lista para la siguiente recepción.
  function reiniciar() {
    apagarCamara();
    olvidarEvidencia();
    olvidarZona();
    selectCondicion.value = 'completa';
    alCambiarProveedor();
    return revisarEvidencia();
  }

  // Revisa que no falte nada antes de firmar; regresa el texto del
  // problema o null si todo está bien.
  function faltaAlgo() {
    var cantidad = campoCantidad.value.trim();
    if (!proveedorElegido()) {
      return 'Elige el proveedor.';
    }
    if (cantidad === '' || Number(cantidad) < 0 || isNaN(Number(cantidad))) {
      return 'Escribe la cantidad recibida.';
    }
    if (!zona) {
      return 'Valida la ubicación (paso 2) antes de firmar.';
    }
    if (zona.validacionZona === 'plan_b_manual' && campoAnden.value.trim() === '') {
      return 'Plan B: escribe el número de andén.';
    }
    if (requiereFoto && !evidencia) {
      return 'Falta la foto de evidencia (paso 3).';
    }
    return null;
  }

  // Guarda la recepción en el outbox como 'pendiente' y pide el sync: con
  // red se envía en segundos; sin red, cuando vuelva (Background Sync).
  function firmar() {
    var problema = faltaAlgo();
    if (problema) {
      App.avisar(problema, 'error');
      return;
    }

    var proveedor = proveedorElegido();
    var posicion = zona.posicion;
    var registro = {
      folioRegistro: Reglas.generarFolio('LOG'),
      tipoRegistro: 'recepcion_proveedor',
      idProveedor: proveedor.idProveedor,
      cantidadRecibida: Number(campoCantidad.value),
      condicionEntrega: selectCondicion.value,
      coordenadasPuerta: posicion
        ? { lat: posicion.lat, lng: posicion.lng, precisionMetros: posicion.precisionMetros }
        : null,
      validacionZona: zona.validacionZona,
      andenManual: zona.validacionZona === 'plan_b_manual' ? campoAnden.value.trim() : null,
      evidenciaFotoBase64: requiereFoto ? evidencia : null,
      calificacionEstrellas: null,
      timestamp: new Date().toISOString(),
      estatusSync: 'pendiente'
    };

    ponerOcupado(true);
    DB.guardar(STORE, registro)
      .then(function () {
        Sync.encolar();
        App.avisar('Recepción de ' + proveedor.empresa + ' registrada (' + registro.folioRegistro + ').', 'ok');
        return reiniciar();
      })
      .catch(function (error) {
        console.error('[EventLogix] No se pudo guardar la recepción:', error);
        App.avisar('No se pudo guardar la recepción. Intenta de nuevo.', 'error');
      })
      .then(function () {
        ponerOcupado(false);
      });
  }

  function dibujarFirma() {
    var seccion = crearSeccion('4 · Firmar recepción');
    seccion.appendChild(crearBoton('Firmar recepción', 'boton--primario', firmar));
  }

  function dibujar() {
    dibujarEntrega();
    dibujarZona();
    dibujarEvidencia();
    dibujarFirma();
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
        return revisarEvidencia();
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

    // Al cambiar a otra vista se apaga la cámara para que el foco no se
    // quede encendido.
    document.addEventListener('click', function (evento) {
      var boton = evento.target.closest('.menu__boton');
      if (boton && boton.dataset.vista !== 'proveedores') {
        apagarCamara();
      }
    });

    cargarDatos();
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  return {
    iniciar: iniciar
  };
})();
