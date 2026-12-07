// VistaEncuesta: encuesta de salida en modo kiosco (RN-07).
// El asistente elige de 1 a 5 estrellas, deja un comentario opcional y envía.
// El registro se guarda en el outbox (sirve sin red) y el formulario se
// reinicia solo para que la siguiente persona lo use en el mismo equipo.
self.VistaEncuesta = (function () {
  var MAX_COMENTARIO = 200;

  // Estado de la vista: se guarda aquí para no leerlo del DOM cada vez.
  var estrellasElegidas = 0;
  var iniciada = false;

  // Referencias a los elementos que se dibujan en iniciar().
  var formulario = null;
  var botonesEstrella = [];
  var campoComentario = null;
  var botonEnviar = null;
  var mensaje = null;

  // Marca como elegidas las estrellas de la 1 a la n y habilita Enviar.
  function elegirEstrellas(n) {
    estrellasElegidas = n;
    botonesEstrella.forEach(function (boton, indice) {
      var encendida = indice < n;
      boton.textContent = encendida ? '★' : '☆';
      boton.classList.toggle('encuesta__estrella--activa', encendida);
      // aria-pressed le dice al lector de pantalla cuál quedó seleccionada.
      boton.setAttribute('aria-pressed', indice === n - 1 ? 'true' : 'false');
    });
    botonEnviar.disabled = (n === 0);
  }

  function enviar(evento) {
    evento.preventDefault(); // el formulario no debe recargar la página
  }

  // Construye el formulario con createElement (nada de innerHTML).
  function dibujar(contenedor) {
    formulario = document.createElement('form');
    formulario.className = 'encuesta';

    // Estrellas: un grupo de botones con nombre accesible.
    var grupo = document.createElement('fieldset');
    grupo.className = 'encuesta__estrellas';
    var leyenda = document.createElement('legend');
    leyenda.textContent = '¿Cómo calificas el evento?';
    grupo.appendChild(leyenda);

    for (var i = 1; i <= 5; i++) {
      var boton = document.createElement('button');
      boton.type = 'button'; // type="button" para que no envíe el formulario
      boton.className = 'encuesta__estrella';
      boton.textContent = '☆';
      boton.dataset.valor = String(i);
      boton.setAttribute('aria-label', i === 1 ? '1 estrella' : i + ' estrellas');
      boton.setAttribute('aria-pressed', 'false');
      boton.addEventListener('click', function (e) {
        elegirEstrellas(Number(e.currentTarget.dataset.valor));
      });
      botonesEstrella.push(boton);
      grupo.appendChild(boton);
    }

    // Comentario opcional.
    var etiqueta = document.createElement('label');
    etiqueta.className = 'encuesta__etiqueta';
    etiqueta.htmlFor = 'encuesta-comentario';
    etiqueta.textContent = 'Comentario (opcional)';

    campoComentario = document.createElement('textarea');
    campoComentario.id = 'encuesta-comentario';
    campoComentario.className = 'encuesta__comentario';
    campoComentario.maxLength = MAX_COMENTARIO;
    campoComentario.rows = 3;

    botonEnviar = document.createElement('button');
    botonEnviar.type = 'submit';
    botonEnviar.className = 'boton boton--primario';
    botonEnviar.textContent = 'Enviar';
    botonEnviar.disabled = true; // hasta que se elijan estrellas

    mensaje = document.createElement('p');
    mensaje.className = 'encuesta__mensaje';
    mensaje.setAttribute('role', 'status');
    mensaje.hidden = true;

    formulario.appendChild(grupo);
    formulario.appendChild(etiqueta);
    formulario.appendChild(campoComentario);
    formulario.appendChild(botonEnviar);
    formulario.appendChild(mensaje);
    formulario.addEventListener('submit', enviar);

    contenedor.appendChild(formulario);
  }

  function iniciar() {
    // Protección: si se llama dos veces no se dibuja un segundo formulario.
    if (iniciada) {
      return;
    }
    var contenedor = document.getElementById('vista-encuesta');
    if (!contenedor) {
      return;
    }
    iniciada = true;
    dibujar(contenedor);
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  return {
    iniciar: iniciar
  };
})();
