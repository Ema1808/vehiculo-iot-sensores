/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * PRÁCTICA: 5.2 — Sensores Inerciales (Acelerómetro y Giroscopio) en Dispositivos Móviles
 * ARCHIVO: assets/js/config.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Contratos reales de red AWS EC2, endpoints REST, canal WebSocket,
 *              catálogo atómico de 11 comandos en Amazon RDS y umbrales inerciales.
 * ============================================================================
 */

export const CONFIG = {
  // --- 1. CONTRATOS REALES DE RED (AWS EC2 / DUCKDNS) ---
  NETWORK: {
    API_BASE_URL: "https://vehiculo-iot-excavadora.duckdns.org",
    WS_URL: "wss://vehiculo-iot-excavadora.duckdns.org/ws/vehiculos/1",
    SWAGGER_DOCS: "https://vehiculo-iot-excavadora.duckdns.org/docs",
    ORIGEN_TRANSMISION: "APP-SENSORES-IOT",
    TIMEOUT_MS: 6000,
    POLLING_HEALTH_MS: 12000,
    WS_RECONNECT_MAX: 8,
    WS_RECONNECT_BASE_DELAY_MS: 2000
  },

  // --- 2. VEHÍCULO OBJETIVO ---
  VEHICLE: {
    DEFAULT_ID: 1,
    NAME: "Excavadora IoT #1 (Sensores Móvil IMU)"
  },

  // --- 3. ENDPOINTS ATÓMICOS VERIFICADOS (FASTAPI) ---
  ENDPOINTS: {
    HEALTH: "/",
    ESTADO: (id = 1) => `/vehiculos/${id}/estado`,
    COMANDOS: (id = 1) => `/vehiculos/${id}/comandos`,
    MOVIMIENTO: (id = 1) => `/vehiculos/${id}/movimiento`,
    AUTH_LOGIN: "/auth/login",
    AUTH_ME: "/auth/me"
  },

  // --- 4. CATÁLOGO ATÓMICO EN AMAZON RDS (11 COMANDOS) ---
  CATALOGO: {
    AVANZAR: {
      id: 1,
      codigo: 1,
      nombre: "AVANZAR",
      categoria: "ORUGAS",
      desc: "Mover orugas adelante",
      sensor: "Inclinación frontal (Pitch: +β)",
      icono: "bi-arrow-up-circle-fill"
    },
    RETROCEDER: {
      id: 2,
      codigo: 2,
      nombre: "RETROCEDER",
      categoria: "ORUGAS",
      desc: "Mover orugas atrás",
      sensor: "Inclinación trasera (Pitch: -β)",
      icono: "bi-arrow-down-circle-fill"
    },
    GIRAR_IZQUIERDA: {
      id: 3,
      codigo: 3,
      nombre: "GIRAR_IZQUIERDA",
      categoria: "ORUGAS",
      desc: "Giro orugas izquierda",
      sensor: "Inclinación lateral izquierda (Roll: -γ)",
      icono: "bi-arrow-left-circle-fill"
    },
    GIRAR_DERECHA: {
      id: 4,
      codigo: 4,
      nombre: "GIRAR_DERECHA",
      categoria: "ORUGAS",
      desc: "Giro orugas derecha",
      sensor: "Inclinación lateral derecha (Roll: +γ)",
      icono: "bi-arrow-right-circle-fill"
    },
    SUBIR_BRAZO: {
      id: 5,
      codigo: 5,
      nombre: "SUBIR_BRAZO",
      categoria: "MECANISMOS",
      desc: "Elevar pluma/brazo",
      sensor: "Sacudida vertical ascendente (+Z)",
      icono: "bi-chevron-double-up"
    },
    BAJAR_BRAZO: {
      id: 6,
      codigo: 6,
      nombre: "BAJAR_BRAZO",
      categoria: "MECANISMOS",
      desc: "Descender pluma/brazo",
      sensor: "Sacudida vertical descendente (-Z)",
      icono: "bi-chevron-double-down"
    },
    GIRAR_CARRO_IZQ: {
      id: 7,
      codigo: 7,
      nombre: "GIRAR_CARRO_IZQ",
      nombreRds: "ABRIR_PALA",
      categoria: "CABINA",
      desc: "Rotación cabina izquierda",
      sensor: "Giro azimutal a la izquierda (Yaw: -α)",
      icono: "bi-arrow-counterclockwise"
    },
    GIRAR_CARRO_DER: {
      id: 8,
      codigo: 8,
      nombre: "GIRAR_CARRO_DER",
      nombreRds: "CERRAR_PALA",
      categoria: "CABINA",
      desc: "Rotación cabina derecha",
      sensor: "Giro azimutal a la derecha (Yaw: +α)",
      icono: "bi-arrow-clockwise"
    },
    DETENER: {
      id: 9,
      codigo: 9,
      nombre: "DETENER",
      categoria: "SEGURIDAD",
      desc: "Parada de emergencia (STOP)",
      sensor: "Zona neutra, soltar habilitación o STOP prioritario",
      icono: "bi-octagon-fill"
    },
    LUCES: {
      id: 25,
      codigo: 25,
      nombre: "LUCES",
      categoria: "AUXILIAR",
      desc: "Alternar faros LED frontales",
      sensor: "Botón táctil en pantalla",
      icono: "bi-lightbulb-fill"
    },
    SONIDO: {
      id: 26,
      codigo: 26,
      nombre: "SONIDO",
      categoria: "AUXILIAR",
      desc: "Alternar bocina / claxon",
      sensor: "Botón táctil en pantalla",
      icono: "bi-volume-up-fill"
    }
  },

  // --- 5. PARÁMETROS GEOMÉTRICOS Y UMBRALES INERCIALES ---
  SENSORS: {
    // Zonas muertas angulares (Grados)
    DEAD_ZONE_PITCH_DEG: 10.0,   // ±10° Pitch (Adelante/Atrás)
    DEAD_ZONE_ROLL_DEG: 10.0,    // ±10° Roll (Giro de Orugas Izq/Der)
    DEAD_ZONE_YAW_DEG: 15.0,     // ±15° Yaw/Alpha (Rotación de Cabina)

    // Inclinación requerida para activación plena (Grados)
    ACTIVE_PITCH_DEG: 18.0,
    ACTIVE_ROLL_DEG: 18.0,
    ACTIVE_YAW_DEG: 25.0,

    // Tiempos y estabilidad (ms)
    DEBOUNCE_STABLE_MS: 250,     // Ventana de confirmación de gesto sostenido
    SEND_INTERVAL_MIN_MS: 300,   // Límite de tasa de transmisión HTTP REST

    // Parámetros de detección de sacudida vertical (m/s² y ms)
    SHAKE_THRESHOLD_ACCEL: 5.0,  // Umbral neto de aceleración Z en m/s²
    SHAKE_WINDOW_MIN_MS: 100,    // Duración mínima de la fase de aceleración
    SHAKE_WINDOW_MAX_MS: 350,    // Ventana máxima para detectar el frenado
    SHAKE_COOLDOWN_MS: 800,      // Bloqueo tras sacudida para evitar rebotes
    SHAKE_SIMULATED_PULSE_MS: 500// Duración del pulso de movimiento para actuador
  },

  // --- 6. ESTADOS INICIALES PREDETERMINADOS ---
  DEFAULTS: {
    ARMED: false,                // Desarmado por seguridad al iniciar
    LOCAL_SIMULATION: true,      // Modo simulación local por defecto
    DEAD_MAN_ENABLED: true,      // Exigir pulsación continua de Hombre Muerto
    DEFAULT_VEHICLE_ID: 1
  }
};
