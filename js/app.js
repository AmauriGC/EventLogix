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

  // Pre-permiso: la app explica para qué necesita la cámara o el GPS y solo
  // si la persona toca "Continuar" se pide el permiso real del navegador.
  // Si el navegador lo niega una vez, ya no vuelve a preguntar; por eso se
  // pregunta primero aquí.
  // Resuelve con "Continuar"; rechaza con 'CANCELADO' con "Ahora no" o Esc,
  // y con 'OCUPADO' si ya hay otra tarjeta abierta.
  function prePermiso(titulo, motivo) {
    return new Promise(function (resolve, reject) {
      var tarjeta = document.getElementById('pre-permiso');

      // Una tarjeta a la vez: si no, showModal() falla y la primera
      // promesa se quedaría con un listener de más.
      if (tarjeta.open) {
        reject('OCUPADO');
        return;
      }

      document.getElementById('pre-permiso-titulo').textContent = titulo;
      document.getElementById('pre-permiso-motivo').textContent = motivo;

      // returnValue es el value del botón que cerró el <dialog>;
      // con Esc queda vacío y cuenta como "Ahora no".
      tarjeta.returnValue = '';
      tarjeta.addEventListener('close', function () {
        if (tarjeta.returnValue === 'continuar') {
          resolve();
        } else {
          reject('CANCELADO');
        }
      }, { once: true });

      tarjeta.showModal();
    });
  }

  var DURACION_AVISO = { ok: 3000, info: 4000, error: 6000 };

  // Muestra un mensaje que se quita solo. tipo: 'ok' (verde), 'error' (rojo)
  // o 'info'. Los errores duran más porque suelen ser un bloqueo que hay que
  // leer con calma (por ejemplo, el doble check-in).
  function avisar(texto, tipo) {
    if (!DURACION_AVISO[tipo]) {
      tipo = 'info';
    }

    var aviso = document.createElement('div');
    aviso.className = 'aviso aviso--' + tipo;
    aviso.textContent = texto; // textContent y no innerHTML: el texto puede traer datos capturados
    document.getElementById('avisos').appendChild(aviso);

    setTimeout(function () {
      aviso.remove();
    }, DURACION_AVISO[tipo]);
  }

  // iPadOS se presenta como Mac, por eso también se revisa la pantalla táctil.
  function esIOS() {
    var ua = navigator.userAgent;
    return /iPhone|iPad|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  // navigator.standalone solo existe en Safari; display-mode cubre a los demás.
  function estaInstalada() {
    return navigator.standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
  }

  // Muestra la guía de instalación manual en iOS, salvo que ya esté
  // instalada o que el usuario la haya cerrado antes.
  function mostrarGuiaIOS() {
    if (!esIOS() || estaInstalada() || localStorage.getItem('eventlogix-guia-ios') === 'cerrada') {
      return;
    }

    var guia = document.getElementById('guia-ios');
    guia.hidden = false;

    document.getElementById('guia-ios-cerrar').addEventListener('click', function () {
      guia.hidden = true;
      localStorage.setItem('eventlogix-guia-ios', 'cerrada');
    });
  }

  // Botón propio de instalar (Android/Chrome). Chrome lanza
  // beforeinstallprompt cuando la app cumple los requisitos (manifest + SW);
  // se guarda el evento para mostrar su aviso hasta que la persona toque
  // nuestro botón. Safari no lanza este evento: ahí está la guía de iOS.
  var eventoInstalar = null;

  // Se escucha desde que carga el script y no hasta DOMContentLoaded:
  // si el SW ya controla la página, Chrome puede lanzar el evento antes.
  window.addEventListener('beforeinstallprompt', function (evento) {
    evento.preventDefault(); // evita el aviso automático de Chrome
    eventoInstalar = evento;
    actualizarBotonInstalar();
  });

  window.addEventListener('appinstalled', function () {
    eventoInstalar = null;
    actualizarBotonInstalar();
  });

  // El botón solo se toca si el DOM ya existe; si el evento llegó antes,
  // iniciar() vuelve a llamar a esta función.
  function actualizarBotonInstalar() {
    var boton = document.getElementById('boton-instalar');
    if (boton) {
      boton.hidden = (eventoInstalar === null);
    }
  }

  function prepararInstalacion() {
    document.getElementById('boton-instalar').addEventListener('click', function () {
      if (!eventoInstalar) {
        return;
      }

      eventoInstalar.prompt();
      eventoInstalar.userChoice.then(function (eleccion) {
        console.log('[EventLogix] Instalación:', eleccion.outcome);
        // El evento solo sirve una vez; si dijo que no, Chrome lo vuelve
        // a lanzar más adelante y el botón reaparece.
        eventoInstalar = null;
        actualizarBotonInstalar();
      });
    });

    actualizarBotonInstalar();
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
    mostrarGuiaIOS();
    registrarServiceWorker();
    prepararInstalacion();
  }

  // Ruta con ./ para que el alcance del SW sea solo la carpeta de la app.
  function registrarServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return;
    }

    navigator.serviceWorker.register('./sw.js')
      .then(function (registro) {
        console.log('[EventLogix] Service Worker registrado en', registro.scope);
      })
      .catch(function (error) {
        console.error('[EventLogix] No se pudo registrar el Service Worker:', error);
      });
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  return {
    mostrarVista: mostrarVista,
    prePermiso: prePermiso,
    avisar: avisar
  };
})();
