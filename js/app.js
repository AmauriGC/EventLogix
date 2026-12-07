// App: lógica del App Shell (navegación entre vistas e indicador de red).
// Script clásico colgado de self, igual que los demás módulos (ver docs/contratos.md).
self.App = (function () {
  var VISTAS = ['acceso', 'proveedores', 'encuesta', 'tablero'];

  // Muestra solo la vista pedida y marca su botón en el menú.
  function mostrarVista(nombre) {
    if (VISTAS.indexOf(nombre) === -1) {
      return;
    }

    VISTAS.forEach(function (vista) {
      document.getElementById('vista-' + vista).hidden = (vista !== nombre);
    });

    var botones = document.querySelectorAll('.menu__boton');
    botones.forEach(function (boton) {
      boton.classList.toggle('menu__boton--activo', boton.dataset.vista === nombre);
    });
  }

  // navigator.onLine solo dice si hay red local, pero basta para avisar al staff.
  function actualizarEstadoRed() {
    var indicador = document.getElementById('estado-red');
    var enLinea = navigator.onLine;

    indicador.textContent = enLinea ? 'En línea' : 'Sin conexión';
    indicador.classList.toggle('estado-red--online', enLinea);
    indicador.classList.toggle('estado-red--offline', !enLinea);
  }

  function iniciar() {
    document.querySelector('.menu').addEventListener('click', function (evento) {
      var boton = evento.target.closest('.menu__boton');
      if (boton) {
        mostrarVista(boton.dataset.vista);
      }
    });

    window.addEventListener('online', actualizarEstadoRed);
    window.addEventListener('offline', actualizarEstadoRed);
    actualizarEstadoRed();
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  return {
    mostrarVista: mostrarVista
  };
})();
