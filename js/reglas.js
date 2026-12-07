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

  // D4: aforo = aforoActual del JSON + ingresos de hoy en el outbox de esa sala.
  // Así se calcula sin red, con lo que está guardado en el teléfono.
  function contarAforo(sala) {
    return DB.buscarPorIndice(STORE_ACCESOS, 'idSala', sala.idSala)
      .then(function (registros) {
        var ingresosHoy = registros.filter(function (registro) {
          return esDeHoy(registro) && registro.estatusSync !== 'duplicado_bloqueado';
        });
        return sala.aforoActual + ingresosHoy.length;
      });
  }

  // Busca la sala por su id dentro del evento; regresa null si no existe.
  function buscarSala(evento, idSala) {
    var encontrada = evento.salas.filter(function (sala) {
      return sala.idSala === idSala;
    });
    return encontrada.length > 0 ? encontrada[0] : null;
  }

  // Para el tablero: aforo de todas las salas a la vez con Promise.all.
  function aforoPorSala() {
    return cargarEvento().then(function (evento) {
      var cuentas = evento.salas.map(function (sala) {
        return contarAforo(sala).then(function (aforoActual) {
          return {
            idSala: sala.idSala,
            nombreSala: sala.nombreSala,
            aforoActual: aforoActual,
            cupoMaximo: sala.cupoMaximo
          };
        });
      });
      return Promise.all(cuentas);
    });
  }

  // RN-02: si la sala está llena se bloquea y se sugiere otra con lugar.
  function validarAforo(idSala) {
    return cargarEvento().then(function (evento) {
      var sala = buscarSala(evento, idSala);

      if (!sala) {
        return { ok: false, motivo: 'SALA_NO_EXISTE' };
      }

      return contarAforo(sala).then(function (aforoActual) {
        if (aforoActual < sala.cupoMaximo) {
          return { ok: true, aforoActual: aforoActual, cupoMaximo: sala.cupoMaximo };
        }

        return aforoPorSala().then(function (salas) {
          var conLugar = salas.filter(function (otra) {
            return otra.idSala !== idSala && otra.aforoActual < otra.cupoMaximo;
          });

          return {
            ok: false,
            motivo: 'SALA_LLENA',
            aforoActual: aforoActual,
            cupoMaximo: sala.cupoMaximo,
            salaAlterna: conLugar.length > 0 ? conLugar[0] : null
          };
        });
      });
    });
  }

  // RN-03: alta en sitio (no hay asistente) o asistente sin foto.
  // Si ya se le tomó foto en un ingreso anterior, se reutiliza esa: no se
  // guarda en el padrón porque cargarPadron() lo vuelve a llenar con el JSON
  // (foto null) cada vez que se abre la app.
  // Resuelve { ok, requiere, foto }: foto es la que se usa si no requiere.
  function requiereFoto(asistente) {
    if (!asistente) {
      return Promise.resolve({ ok: true, requiere: true, foto: null });
    }
    if (asistente.fotoCredencialBase64) {
      return Promise.resolve({ ok: true, requiere: false, foto: asistente.fotoCredencialBase64 });
    }

    return DB.buscarPorIndice(STORE_ACCESOS, 'folioBoleto', asistente.folioBoleto)
      .then(function (registros) {
        var conFoto = registros.filter(function (registro) {
          return registro.fotoGafeteBase64;
        });
        if (conFoto.length > 0) {
          return { ok: true, requiere: false, foto: conFoto[0].fotoGafeteBase64 };
        }
        return { ok: true, requiere: true, foto: null };
      });
  }

  // TEMPORAL: respaldo por si geo-helper.js (Cristian) aún no existe.
  // Se borra al integrar y se usa solo Geo.distanciaMetros.
  function haversineLocal(lat1, lng1, lat2, lng2) {
    var RADIO_TIERRA = 6371000; // metros
    var aRad = Math.PI / 180;
    var dLat = (lat2 - lat1) * aRad;
    var dLng = (lng2 - lng1) * aRad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * aRad) * Math.cos(lat2 * aRad) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return RADIO_TIERRA * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // RN-04: dentro de 100 m de la puerta, fuera de zona, o Plan B manual
  // cuando la puerta es techada o no hay posición. Geo rechaza con textos
  // ('TIMEOUT', 'DENEGADO', 'NO_DISPONIBLE', 'CANCELADO'); un texto no tiene
  // .lat, y sin este filtro la distancia daría NaN y NaN > 100 es false,
  // o sea "dentro_zona" sin GPS.
  function validarZona(puerta, posicion) {
    if (puerta.esInteriorSinGPS || !posicion || typeof posicion.lat !== 'number') {
      return Promise.resolve({ ok: true, validacionZona: 'plan_b_manual' });
    }

    var hayGeo = typeof Geo !== 'undefined';
    var calcular = hayGeo ? Geo.distanciaMetros : haversineLocal;
    var umbral = hayGeo && Geo.RADIO_DESCARGA_METROS ? Geo.RADIO_DESCARGA_METROS : 100;

    var distanciaMetros = Math.round(
      calcular(posicion.lat, posicion.lng, puerta.latitudRef, puerta.longitudRef)
    );

    if (distanciaMetros > umbral) {
      return Promise.resolve({
        ok: false,
        validacionZona: 'fuera_zona_descarga',
        distanciaMetros: distanciaMetros
      });
    }

    return Promise.resolve({
      ok: true,
      validacionZona: 'dentro_zona',
      distanciaMetros: distanciaMetros
    });
  }

  // RN-05: entrega incompleta, dañada o con menos de lo pactado exige foto.
  function requiereEvidencia(entrega, proveedor) {
    var motivo = null;

    if (entrega.condicionEntrega === 'incompleta') {
      motivo = 'INCOMPLETA';
    } else if (entrega.condicionEntrega === 'danada') {
      motivo = 'DANADA';
    } else if (Number(entrega.cantidadRecibida) < Number(proveedor.cantidadPactada)) {
      motivo = 'CANTIDAD_MENOR';
    }

    return Promise.resolve({ ok: true, requiere: motivo !== null, motivo: motivo });
  }

  return {
    cargarEvento: cargarEvento,
    generarFolio: generarFolio,
    validarCheckIn: validarCheckIn,
    registrarIngreso: registrarIngreso,
    validarAforo: validarAforo,
    aforoPorSala: aforoPorSala,
    requiereFoto: requiereFoto,
    validarZona: validarZona,
    requiereEvidencia: requiereEvidencia
  };
})();
