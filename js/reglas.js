// Reglas: reglas de negocio RN-01 a RN-05 (ver docs/enunciado.md §3).
// Script clásico colgado de self, igual que los demás módulos (ver docs/contratos.md §8).
// No toca el DOM: solo decide y regresa Promesas; las vistas muestran el resultado.
self.Reglas = (function () {
  var STORE_ACCESOS = 'outbox_accesos';
  var STORE_PADRON = 'padron_asistentes';

  // Se guarda el evento la primera vez para no pedir el JSON en cada validación.
  var eventoCargado = null;

  // Folio que no choca entre teléfonos: PREFIJO-timestamp-aleatorio (contratos §9).
  function generarFolio(prefijo) {
    var aleatorio = Math.floor(1000 + Math.random() * 9000);
    return prefijo + '-' + Date.now() + '-' + aleatorio;
  }

  // Fecha local YYYY-MM-DD. Se usa la local (no toISOString, que es UTC)
  // para que un ingreso de noche no cuente como de otro día.
  function fechaLocal(valor) {
    var fecha = new Date(valor);
    var mes = String(fecha.getMonth() + 1).padStart(2, '0');
    var dia = String(fecha.getDate()).padStart(2, '0');
    return fecha.getFullYear() + '-' + mes + '-' + dia;
  }

  // D5: el "turno actual" es el día. Un registro cuenta si es de hoy.
  function esDeHoy(registro) {
    return fechaLocal(registro.timestampIngreso) === fechaLocal(Date.now());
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

  // RN-01: un folio entra una sola vez por sala por día.
  function validarCheckIn(folioBoleto, idSala) {
    var asistente;

    return DB.obtener(STORE_PADRON, folioBoleto)
      .then(function (encontrado) {
        if (!encontrado) {
          return { ok: false, motivo: 'NO_EN_PADRON' };
        }

        asistente = encontrado;

        return DB.buscarPorIndice(STORE_ACCESOS, 'folioBoleto', folioBoleto)
          .then(function (registros) {
            // Los duplicado_bloqueado son solo bitácora (D2): no cuentan como ingreso.
            var previos = registros.filter(function (registro) {
              return registro.idSala === idSala &&
                esDeHoy(registro) &&
                registro.estatusSync !== 'duplicado_bloqueado';
            });

            // yaIngreso viene del padrón (ingreso registrado en otro lado); no sabemos la hora.
            if (previos.length === 0 && asistente.yaIngreso !== true) {
              return { ok: true, asistente: asistente };
            }

            var horaPrevia = previos.length > 0 ? previos[0].timestampIngreso : null;

            return guardarDuplicado(folioBoleto, idSala).then(function () {
              return {
                ok: false,
                motivo: 'DOBLE_CHECKIN',
                horaPrevia: horaPrevia,
                asistente: asistente
              };
            });
          });
      });
  }

  // D2: el intento bloqueado se guarda como bitácora; el sync lo ignora
  // porque solo envía los 'pendiente'.
  function guardarDuplicado(folioBoleto, idSala) {
    return DB.guardar(STORE_ACCESOS, {
      folioCheckIn: generarFolio('DUP'),
      folioBoleto: folioBoleto,
      idSala: idSala,
      timestampIngreso: new Date().toISOString(),
      fotoGafeteBase64: null,
      metodoValidacion: 'padron_local',
      estatusSync: 'duplicado_bloqueado'
    });
  }

  // Guarda el ingreso válido en el outbox (después de validarCheckIn y validarAforo).
  // metodoValidacion: 'padron_local' o 'alta_sitio'.
  function registrarIngreso(folioBoleto, idSala, fotoGafeteBase64, metodoValidacion) {
    var registro = {
      folioCheckIn: generarFolio('CHK'),
      folioBoleto: folioBoleto,
      idSala: idSala,
      timestampIngreso: new Date().toISOString(),
      fotoGafeteBase64: fotoGafeteBase64 || null,
      metodoValidacion: metodoValidacion,
      estatusSync: 'pendiente'
    };

    return DB.guardar(STORE_ACCESOS, registro).then(function () {
      return registro;
    });
  }

  return {
    cargarEvento: cargarEvento,
    generarFolio: generarFolio,
    validarCheckIn: validarCheckIn,
    registrarIngreso: registrarIngreso
  };
})();
