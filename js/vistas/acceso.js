// VistaAcceso: check-in de asistentes en la puerta de cada sala (Issue #36).
// Orquesta las reglas: RN-01 (doble check-in), RN-02 (aforo) y RN-03 (foto
// obligatoria en alta en sitio o sin foto en el padrón). Todo se valida con
// lo guardado en IndexedDB, así que funciona sin red.
self.VistaAcceso = (function () {
  var iniciada = false;

  // Salas del evento (de eventos.json) para el <select> y la credencial.
  var salas = [];

  // Referencias a los elementos que se dibujan en iniciar().
  var contenedor = null;
  var formulario = null;
  var campoFolio = null;
  var selectSala = null;
  var botonValidar = null;
  var mensaje = null;

  // Alta en sitio: para quien no está en el padrón.
  var panelAlta = null;
  var campoNombre = null;
  var campoCorreo = null;
  var selectTipo = null;

  // Paso de foto (RN-03): cámara frontal para el gafete.
  var panelFoto = null;
  var video = null;
  var botonTomar = null;
  var botonCapturar = null;

  // Credencial digital que se muestra al permitir el acceso.
  var credencial = null;
  var credencialFoto = null;
  var credencialNombre = null;
  var credencialDatos = null;
  var credencialCodigo = null;

  // Código visual: cuadrícula de 8 x 8 celdas de 10 px.
  var CELDAS = 8;
  var TAM_CELDA = 10;

  // Ingreso que ya pasó RN-01 y RN-02 y solo espera la foto.
  var pendiente = null;

  // Solo se muestra un paso a la vez (formulario, alta, foto o credencial).
  var pasos = [];

  // Si App.avisar ya existe se usa el aviso común de la app (verde 'ok',
  // rojo 'error'); si no, se usa el <p role="status"> propio de esta vista.
  function avisar(texto, tipo) {
    if (self.App && typeof self.App.avisar === 'function') {
      self.App.avisar(texto, tipo);
      return;
    }
    mensaje.textContent = texto;
    mensaje.className = 'acceso__mensaje acceso__mensaje--' + tipo;
    mensaje.hidden = false;
  }

  function limpiarMensaje() {
    mensaje.textContent = '';
    mensaje.hidden = true;
  }

  // Deshabilita todos los botones de la vista mientras una promesa está en
  // curso: evita registros dobles por doble toque y abrir la cámara dos veces.
  function ponerOcupado(ocupado) {
    var botones = contenedor.querySelectorAll('button');
    botones.forEach(function (boton) {
      boton.disabled = ocupado;
    });
  }

  // Crea un <label> + campo con el mismo id para que tocar el texto enfoque el campo.
  function crearCampo(padre, id, texto, campo) {
    var etiqueta = document.createElement('label');
    etiqueta.className = 'acceso__etiqueta';
    etiqueta.htmlFor = id;
    etiqueta.textContent = texto;
    campo.id = id;
    campo.className = 'acceso__campo';
    padre.appendChild(etiqueta);
    padre.appendChild(campo);
    return campo;
  }

  // Oculta todos los pasos y muestra solo el pedido.
  function mostrarPaso(paso) {
    pasos.forEach(function (otro) {
      otro.hidden = (otro !== paso);
    });
  }

  // Apaga la cámara y regresa el paso de foto a su estado inicial.
  // typeof: camera-helper.js puede no estar cargado todavía.
  function apagarCamara() {
    if (typeof Camara !== 'undefined') {
      Camara.detener();
    }
    video.srcObject = null;
    video.hidden = true;
    botonCapturar.hidden = true;
    botonTomar.hidden = false;
  }

  // Deja la vista lista para el siguiente asistente.
  function reiniciar() {
    apagarCamara();
    pendiente = null;
    campoFolio.value = '';
    campoNombre.value = '';
    campoCorreo.value = '';
    selectTipo.value = 'general';
    limpiarMensaje();
    mostrarPaso(formulario);
    campoFolio.focus();
  }

  // Una <option> por sala: se muestra el nombre y se guarda el idSala.
  function llenarSalas() {
    selectSala.textContent = ''; // borra las opciones anteriores
    salas.forEach(function (sala) {
      var opcion = document.createElement('option');
      opcion.value = sala.idSala;
      opcion.textContent = sala.nombreSala;
      selectSala.appendChild(opcion);
    });
  }

  function nombreDeSala(idSala) {
    var encontrada = salas.filter(function (sala) {
      return sala.idSala === idSala;
    });
    return encontrada.length > 0 ? encontrada[0].nombreSala : idSala;
  }

  // Hora local HH:MM de una fecha ISO (la del ingreso previo o la del registro).
  function horaLocal(fechaISO) {
    var fecha = new Date(fechaISO);
    var horas = String(fecha.getHours()).padStart(2, '0');
    var minutos = String(fecha.getMinutes()).padStart(2, '0');
    return horas + ':' + minutos;
  }

  // RN-01: el aviso rojo dice quién y a qué hora entró. horaPrevia es null
  // cuando el padrón ya lo trae como ingresado (no sabemos la hora).
  function avisarDobleCheckIn(resultado) {
    var nombre = resultado.asistente ? resultado.asistente.nombreCompleto : 'Este folio';
    var detalle = resultado.horaPrevia
      ? 'ya ingresó a esta sala a las ' + horaLocal(resultado.horaPrevia)
      : 'ya tiene un ingreso registrado';
    avisar('Acceso bloqueado: ' + nombre + ' ' + detalle, 'error');
  }

  // RN-02: sala llena en rojo, con la sugerencia de otra sala con lugar.
  function avisarAforo(resultado) {
    if (resultado.motivo === 'SALA_LLENA') {
      var sugerencia = resultado.salaAlterna
        ? 'Sugerencia: ' + resultado.salaAlterna.nombreSala
        : 'No hay salas con lugar.';
      avisar('Sala llena (' + resultado.aforoActual + '/' + resultado.cupoMaximo + '). ' +
        sugerencia, 'error');
      return;
    }
    avisar('La sala elegida no existe en el evento.', 'error');
  }

  // Guarda el ingreso en el outbox como 'pendiente' y pide sincronizar.
  function registrar(datos, foto) {
    return Reglas.registrarIngreso(datos.folio, datos.idSala, foto, datos.metodo)
      .then(function (registro) {
        // Sync puede no existir todavía; si no está, el registro sigue
        // pendiente en el outbox y se enviará cuando exista el módulo.
        if (self.Sync && typeof self.Sync.encolar === 'function') {
          self.Sync.encolar();
        }
        avisar('Acceso permitido', 'ok');
        mostrarCredencial(registro, datos.asistente);
        return registro;
      });
  }

  // Número a partir de un texto: cada carácter suma su código multiplicado
  // por 31. El mismo texto siempre da el mismo número (es determinista).
  // % 65537 mantiene el número chico para que no pierda precisión.
  function hashTexto(texto) {
    var hash = 0;
    for (var i = 0; i < texto.length; i++) {
      hash = (hash * 31 + texto.charCodeAt(i)) % 65537;
    }
    return hash;
  }

  // Dibuja una cuadrícula de 8 x 8 a partir del folioCheckIn. El hash del
  // folio es la semilla; para cada celda se calcula el siguiente número con
  // la fórmula (n * 75 + 74) % 65537 y la celda es negra si pasa de la mitad.
  // Así folios casi iguales dan dibujos muy distintos.
  // NO es un QR real: generar un QR requiere una librería y el proyecto no
  // permite librerías; sirve como sello visual único de cada ingreso.
  function dibujarCodigo(lienzo, folio) {
    lienzo.width = CELDAS * TAM_CELDA;
    lienzo.height = CELDAS * TAM_CELDA;
    var ctx = lienzo.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.fillStyle = '#000000';

    var numero = hashTexto(folio);
    for (var fila = 0; fila < CELDAS; fila++) {
      for (var columna = 0; columna < CELDAS; columna++) {
        numero = (numero * 75 + 74) % 65537;
        if (numero > 32768) {
          ctx.fillRect(columna * TAM_CELDA, fila * TAM_CELDA, TAM_CELDA, TAM_CELDA);
        }
      }
    }
  }

  function agregarDato(etiqueta, valor) {
    var dato = document.createElement('p');
    dato.className = 'credencial__dato';
    dato.textContent = etiqueta + ': ' + valor; // textContent: los datos los captura alguien
    credencialDatos.appendChild(dato);
  }

  // Muestra la credencial con la foto del registro (o la del padrón).
  function mostrarCredencial(registro, asistente) {
    credencialFoto.src = registro.fotoGafeteBase64 || asistente.fotoCredencialBase64 || '';
    credencialFoto.alt = 'Foto de ' + asistente.nombreCompleto;
    credencialNombre.textContent = asistente.nombreCompleto;

    credencialDatos.textContent = ''; // borra los datos del asistente anterior
    agregarDato('Pase', asistente.tipoPase);
    agregarDato('Sala', nombreDeSala(registro.idSala));
    agregarDato('Folio', registro.folioCheckIn);
    agregarDato('Hora', horaLocal(registro.timestampIngreso));

    dibujarCodigo(credencialCodigo, registro.folioCheckIn);
    mostrarPaso(credencial);
  }

  // Flujo completo de un ingreso, en orden: RN-01 → RN-02 → RN-03.
  // Cada paso es una promesa; si una regla bloquea, se avisa y la cadena
  // termina ahí (regresa sin seguir al siguiente paso).
  // metodo: 'padron_local' o 'alta_sitio'.
  function procesarIngreso(folio, idSala, metodo) {
    return Reglas.validarCheckIn(folio, idSala).then(function (checkIn) {
      if (checkIn.motivo === 'DOBLE_CHECKIN') {
        avisarDobleCheckIn(checkIn);
        return;
      }
      if (checkIn.motivo === 'NO_EN_PADRON') {
        avisar('El folio ' + folio + ' no está en el padrón. Puedes darlo de alta.', 'info');
        mostrarPaso(panelAlta);
        campoNombre.focus();
        return;
      }

      return Reglas.validarAforo(idSala).then(function (aforo) {
        if (!aforo.ok) {
          avisarAforo(aforo);
          return;
        }

        return Reglas.requiereFoto(checkIn.asistente).then(function (foto) {
          var datos = {
            folio: folio,
            idSala: idSala,
            metodo: metodo,
            asistente: checkIn.asistente
          };
          if (foto.requiere) {
            // No se registra nada todavía: sin foto no hay ingreso.
            pendiente = datos;
            mostrarPaso(panelFoto);
            return;
          }
          // La del padrón o la de un ingreso anterior (ver Reglas.requiereFoto).
          return registrar(datos, foto.foto);
        });
      });
    });
  }

  function validar(evento) {
    evento.preventDefault(); // el formulario no debe recargar la página
    limpiarMensaje();

    // Los folios del padrón van en mayúsculas (BOL-0001).
    var folio = campoFolio.value.trim().toUpperCase();
    if (folio === '') {
      avisar('Escribe el folio del boleto.', 'info');
      return;
    }
    if (selectSala.value === '') {
      avisar('No hay salas cargadas. Recarga la app con internet.', 'error');
      return;
    }

    ponerOcupado(true);
    procesarIngreso(folio, selectSala.value, 'padron_local')
      .catch(function (error) {
        console.error('[EventLogix] No se pudo validar el ingreso:', error);
        avisar('No se pudo validar el ingreso. Intenta de nuevo.', 'error');
      })
      .then(function () {
        ponerOcupado(false);
      });
  }

  // Alta en sitio (RN-03): se crea el asistente con un folio nuevo y se
  // guarda PRIMERO en el padrón; así el mismo flujo de validarCheckIn lo
  // encuentra y el folio también queda protegido contra doble check-in (RN-01).
  function darDeAlta() {
    var nombre = campoNombre.value.trim();
    if (nombre === '') {
      avisar('Escribe el nombre completo.', 'info');
      campoNombre.focus();
      return;
    }

    var nuevo = {
      folioBoleto: Reglas.generarFolio('BOL'),
      nombreCompleto: nombre,
      correo: campoCorreo.value.trim(),
      tipoPase: selectTipo.value,
      fotoCredencialBase64: null, // sin foto: requiereFoto la pedirá
      yaIngreso: false
    };
    var idSala = selectSala.value;

    ponerOcupado(true);
    DB.guardar('padron_asistentes', nuevo)
      .then(function () {
        return procesarIngreso(nuevo.folioBoleto, idSala, 'alta_sitio');
      })
      .catch(function (error) {
        console.error('[EventLogix] No se pudo dar de alta:', error);
        avisar('No se pudo guardar el alta. Intenta de nuevo.', 'error');
      })
      .then(function () {
        ponerOcupado(false);
      });
  }

  function dibujarAlta() {
    panelAlta = document.createElement('div');
    panelAlta.className = 'acceso__alta';
    panelAlta.hidden = true;

    var titulo = document.createElement('h3');
    titulo.className = 'acceso__titulo';
    titulo.textContent = 'Alta en sitio';
    panelAlta.appendChild(titulo);

    campoNombre = document.createElement('input');
    campoNombre.type = 'text';
    campoNombre.required = true;
    crearCampo(panelAlta, 'acceso-nombre', 'Nombre completo', campoNombre);

    campoCorreo = document.createElement('input');
    campoCorreo.type = 'email';
    crearCampo(panelAlta, 'acceso-correo', 'Correo (opcional)', campoCorreo);

    selectTipo = crearCampo(panelAlta, 'acceso-tipo', 'Tipo de pase',
      document.createElement('select'));
    ['general', 'vip', 'ponente'].forEach(function (tipo) {
      var opcion = document.createElement('option');
      opcion.value = tipo;
      opcion.textContent = tipo;
      selectTipo.appendChild(opcion);
    });

    var botonAlta = document.createElement('button');
    botonAlta.type = 'button';
    botonAlta.className = 'boton boton--primario';
    botonAlta.textContent = 'Registrar y continuar';
    botonAlta.addEventListener('click', darDeAlta);

    var botonCancelar = document.createElement('button');
    botonCancelar.type = 'button';
    botonCancelar.className = 'boton boton--secundario';
    botonCancelar.textContent = 'Cancelar';
    botonCancelar.addEventListener('click', reiniciar);

    panelAlta.appendChild(botonAlta);
    panelAlta.appendChild(botonCancelar);
    contenedor.appendChild(panelAlta);
  }

  // Mensajes de los rechazos de App.prePermiso y Camara.iniciar.
  function avisarErrorCamara(error) {
    if (error === 'CANCELADO') {
      avisar('Sin foto no se puede emitir la credencial.', 'info');
    } else if (error === 'OCUPADO') {
      avisar('Ya hay otra solicitud de permiso abierta.', 'info');
    } else if (error === 'DENEGADO') {
      avisar('Permiso de cámara denegado. Actívalo en los ajustes del sitio para tomar la foto.', 'error');
    } else if (error === 'NO_DISPONIBLE') {
      avisar('No se encontró una cámara disponible en este equipo.', 'error');
    } else {
      console.error('[EventLogix] Error de cámara:', error);
      avisar('No se pudo abrir la cámara. Intenta de nuevo.', 'error');
    }
  }

  // Regla del profe: la cámara solo se pide DESPUÉS del pre-permiso, nunca
  // al abrir la app. Si dice "Ahora no", el navegador ni siquiera pregunta.
  function tomarFoto() {
    ponerOcupado(true);
    App.prePermiso('Cámara',
      'Necesitamos tu foto para tu gafete digital. Solo se guarda en este dispositivo hasta sincronizar.')
      .then(function () {
        return Camara.iniciar(video, 'user'); // 'user' = cámara frontal
      })
      .then(function () {
        video.hidden = false;
        botonTomar.hidden = true;
        botonCapturar.hidden = false;
      })
      .catch(avisarErrorCamara)
      .then(function () {
        ponerOcupado(false);
      });
  }

  // Captura comprimida a 600 px, JPEG 0.7 (RN-06), apaga la cámara y
  // registra el ingreso con esa foto.
  function capturar() {
    ponerOcupado(true);
    Camara.capturar(video, Camara.ANCHO_RETRATO)
      .then(function (foto) {
        apagarCamara();
        return registrar(pendiente, foto);
      })
      .catch(function (error) {
        console.error('[EventLogix] No se pudo capturar o registrar:', error);
        avisar('No se pudo guardar la foto. Intenta de nuevo.', 'error');
      })
      .then(function () {
        ponerOcupado(false);
      });
  }

  function dibujarFoto() {
    panelFoto = document.createElement('div');
    panelFoto.className = 'acceso__foto';
    panelFoto.hidden = true;

    var texto = document.createElement('p');
    texto.textContent = 'Este asistente necesita foto para su credencial.';
    panelFoto.appendChild(texto);

    // autoplay playsinline muted: sin playsinline, Safari en iPhone abre el
    // video en pantalla completa; muted permite que arranque solo.
    // Se ponen como atributo y como propiedad porque algunos navegadores
    // solo respetan uno de los dos al crear el video desde JS.
    video = document.createElement('video');
    video.className = 'acceso__video';
    video.setAttribute('autoplay', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.hidden = true;
    panelFoto.appendChild(video);

    botonTomar = document.createElement('button');
    botonTomar.type = 'button';
    botonTomar.className = 'boton boton--primario';
    botonTomar.textContent = 'Tomar foto';
    botonTomar.addEventListener('click', tomarFoto);

    botonCapturar = document.createElement('button');
    botonCapturar.type = 'button';
    botonCapturar.className = 'boton boton--primario';
    botonCapturar.textContent = 'Capturar';
    botonCapturar.hidden = true;
    botonCapturar.addEventListener('click', capturar);

    var botonCancelar = document.createElement('button');
    botonCancelar.type = 'button';
    botonCancelar.className = 'boton boton--secundario';
    botonCancelar.textContent = 'Cancelar';
    botonCancelar.addEventListener('click', reiniciar);

    panelFoto.appendChild(botonTomar);
    panelFoto.appendChild(botonCapturar);
    panelFoto.appendChild(botonCancelar);
    contenedor.appendChild(panelFoto);
  }

  function dibujarCredencial() {
    credencial = document.createElement('article');
    credencial.className = 'credencial';
    credencial.hidden = true;

    credencialFoto = document.createElement('img');
    credencialFoto.className = 'credencial__foto';

    credencialNombre = document.createElement('h3');
    credencialNombre.className = 'credencial__nombre';

    credencialDatos = document.createElement('div');
    credencialDatos.className = 'credencial__datos';

    credencialCodigo = document.createElement('canvas');
    credencialCodigo.className = 'credencial__codigo';
    credencialCodigo.setAttribute('role', 'img');
    credencialCodigo.setAttribute('aria-label', 'Código visual del ingreso');

    var botonSiguiente = document.createElement('button');
    botonSiguiente.type = 'button';
    botonSiguiente.className = 'boton boton--primario';
    botonSiguiente.textContent = 'Siguiente asistente';
    botonSiguiente.addEventListener('click', reiniciar);

    credencial.appendChild(credencialFoto);
    credencial.appendChild(credencialNombre);
    credencial.appendChild(credencialDatos);
    credencial.appendChild(credencialCodigo);
    credencial.appendChild(botonSiguiente);
    contenedor.appendChild(credencial);
  }

  // Construye el formulario con createElement (nada de innerHTML).
  function dibujar() {
    formulario = document.createElement('form');
    formulario.className = 'acceso__formulario';

    campoFolio = document.createElement('input');
    campoFolio.type = 'text';
    campoFolio.placeholder = 'BOL-0001';
    campoFolio.autocomplete = 'off';
    crearCampo(formulario, 'acceso-folio', 'Folio del boleto', campoFolio);

    selectSala = crearCampo(formulario, 'acceso-sala', 'Sala',
      document.createElement('select'));

    botonValidar = document.createElement('button');
    botonValidar.type = 'submit';
    botonValidar.className = 'boton boton--primario';
    botonValidar.textContent = 'Validar ingreso';
    formulario.appendChild(botonValidar);
    formulario.addEventListener('submit', validar);

    mensaje = document.createElement('p');
    mensaje.className = 'acceso__mensaje';
    mensaje.setAttribute('role', 'status');
    mensaje.hidden = true;

    contenedor.appendChild(formulario);
    dibujarAlta();
    dibujarFoto();
    dibujarCredencial();
    contenedor.appendChild(mensaje);

    pasos = [formulario, panelAlta, panelFoto, credencial];
  }

  // Sin cargarPadron el store padron_asistentes está vacío y todo folio
  // saldría "no está en el padrón". Si falla (sin red y sin caché) se sigue
  // con lo que ya se haya guardado antes en IndexedDB.
  function cargarDatos() {
    ponerOcupado(true);

    var padron = DB.cargarPadron().catch(function (error) {
      console.error('[EventLogix] No se pudo cargar el padrón:', error);
      avisar('No se pudo actualizar el padrón; se usa el guardado en el teléfono.', 'error');
    });

    return Promise.all([padron, Reglas.cargarEvento()])
      .then(function (resultados) {
        salas = resultados[1].salas;
        llenarSalas();
      })
      .catch(function (error) {
        console.error('[EventLogix] No se pudieron cargar las salas:', error);
        avisar('No se pudieron cargar las salas del evento.', 'error');
      })
      .then(function () {
        ponerOcupado(false);
      });
  }

  function iniciar() {
    // Protección: si se llama dos veces no se dibuja un segundo formulario.
    if (iniciada) {
      return;
    }
    contenedor = document.getElementById('vista-acceso');
    if (!contenedor) {
      return;
    }
    iniciada = true;
    dibujar();

    // Al cambiar a otra vista se apaga la cámara para que el foco no se
    // quede encendido. El ingreso pendiente se conserva: al volver solo
    // hay que tocar "Tomar foto" otra vez.
    document.addEventListener('click', function (evento) {
      var boton = evento.target.closest('.menu__boton');
      if (boton && boton.dataset.vista !== 'acceso') {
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
