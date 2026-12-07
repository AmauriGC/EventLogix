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
    contenedor.appendChild(mensaje);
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
    cargarDatos();
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  return {
    iniciar: iniciar
  };
})();
