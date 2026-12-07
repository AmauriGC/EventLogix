// Reglas: reglas de negocio RN-01 a RN-05 (ver docs/enunciado.md §3).
// Script clásico colgado de self, igual que los demás módulos (ver docs/contratos.md §8).
// No toca el DOM: solo decide y regresa Promesas; las vistas muestran el resultado.
self.Reglas = (function () {
  // Se guarda el evento la primera vez para no pedir el JSON en cada validación.
  var eventoCargado = null;

  // Folio que no choca entre teléfonos: PREFIJO-timestamp-aleatorio (contratos §9).
  function generarFolio(prefijo) {
    var aleatorio = Math.floor(1000 + Math.random() * 9000);
    return prefijo + '-' + Date.now() + '-' + aleatorio;
  }

  // Lee ./data/eventos.json una sola vez y lo guarda en memoria.
  function cargarEvento() {
    if (eventoCargado) {
      return Promise.resolve(eventoCargado);
    }

    return fetch('./data/eventos.json')
      .then(function (respuesta) {
        // fetch no rechaza con un 404; hay que revisarlo a mano.
        if (!respuesta.ok) {
          throw new Error('No se pudo leer eventos.json (' + respuesta.status + ')');
        }
        return respuesta.json();
      })
      .then(function (evento) {
        eventoCargado = evento;
        return evento;
      });
  }

  return {
    cargarEvento: cargarEvento,
    generarFolio: generarFolio
  };
})();
