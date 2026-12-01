/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: assets/js/sensor-manager.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Administrador de permisos W3C (iOS 13+ y Android), captura de
 *              deviceorientation / devicemotion, normalización de pantalla y
 *              desconexión segura de listeners.
 * ============================================================================
 */

export class SensorManager {
  constructor(options = {}) {
    this.isActive = false;
    this.isSupported = {
      orientation: false,
      motion: false
    };
    this.permissionState = "prompt"; // "prompt" | "granted" | "denied" | "unsupported"
    this.hasReceivedRealData = false;

    // Callbacks
    this.onOrientationData = options.onOrientationData || null;
    this.onMotionData = options.onMotionData || null;
    this.onPermissionChange = options.onPermissionChange || null;
    this.onError = options.onError || null;

    // Handlers enlazados para addEventListener / removeEventListener
    this._boundOrientationHandler = this._handleOrientation.bind(this);
    this._boundMotionHandler = this._handleMotion.bind(this);

    this._checkAvailability();
  }

  /**
   * Comprueba si las APIs existen en el navegador
   */
  _checkAvailability() {
    this.isSupported.orientation = typeof window !== "undefined" && "DeviceOrientationEvent" in window;
    this.isSupported.motion = typeof window !== "undefined" && "DeviceMotionEvent" in window;
  }

  /**
   * Solicita permisos explícitos (obligatorio en iOS 13+ mediante gesto de usuario)
   */
  async requestPermissions() {
    if (!this.isSupported.orientation && !this.isSupported.motion) {
      this.permissionState = "unsupported";
      this._notifyPermission();
      throw new Error("Las APIs de DeviceOrientation y DeviceMotion no están soportadas en este navegador.");
    }

    // 1. Caso iOS 13+ (Safari requiere solicitud explícita dentro del mismo gesto de usuario)
    const hasOrientPerm = typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function";
    const hasMotionPerm = typeof DeviceMotionEvent !== "undefined" &&
      typeof DeviceMotionEvent.requestPermission === "function";

    if (hasOrientPerm || hasMotionPerm) {
      try {
        // Invocar ambas promesas sincrónicamente para preservar el gesto de usuario en Safari iOS
        const orientPromise = hasOrientPerm ? DeviceOrientationEvent.requestPermission() : Promise.resolve("granted");
        const motionPromise = hasMotionPerm
          ? DeviceMotionEvent.requestPermission().catch(() => "denied")
          : Promise.resolve("granted");

        const [orientationRes, motionRes] = await Promise.all([orientPromise, motionPromise]);

        if (orientationRes === "granted" || motionRes === "granted") {
          this.permissionState = "granted";
        } else {
          this.permissionState = "denied";
          throw new Error("Permiso de sensores inerciales denegado por el usuario en iOS.");
        }
      } catch (err) {
        this.permissionState = "denied";
        this._notifyPermission();
        throw err;
      }
    } else {
      // 2. Caso Android / Chrome / Escritorio (Permitido automáticamente sobre HTTPS)
      this.permissionState = "granted";
    }

    this._notifyPermission();
    return this.permissionState === "granted";
  }

  /**
   * Inicia la captura continua de datos inerciales
   */
  async start() {
    if (this.isActive) return true;

    if (this.permissionState !== "granted") {
      await this.requestPermissions();
    }

    if (this.permissionState !== "granted") {
      return false;
    }

    window.addEventListener("deviceorientation", this._boundOrientationHandler, true);
    window.addEventListener("devicemotion", this._boundMotionHandler, true);
    this.isActive = true;
    return true;
  }

  /**
   * Detiene la captura y retira los listeners del navegador
   */
  stop() {
    if (!this.isActive) return;

    window.removeEventListener("deviceorientation", this._boundOrientationHandler, true);
    window.removeEventListener("devicemotion", this._boundMotionHandler, true);
    this.isActive = false;
    this.hasReceivedRealData = false;
  }

  /**
   * Normaliza la orientación respecto al giro de pantalla del dispositivo
   */
  getScreenAngle() {
    if (typeof window !== "undefined") {
      if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === "number") {
        return window.screen.orientation.angle;
      }
      if (typeof window.orientation === "number") {
        return window.orientation;
      }
    }
    return 0;
  }

  _handleOrientation(event) {
    if (event.alpha === null && event.beta === null && event.gamma === null) {
      return; // Datos nulos (sensores ausentes o emulador sin configurar)
    }

    this.hasReceivedRealData = true;

    // Normalización de ángulos crudos
    let alpha = event.alpha ?? 0; // [0, 360] Yaw
    let beta = event.beta ?? 0;   // [-180, 180] Pitch
    let gamma = event.gamma ?? 0; // [-90, 90] Roll

    // Compensar rotación de pantalla si el teléfono está en horizontal (Landscape)
    const screenAngle = this.getScreenAngle();
    if (screenAngle === 90) {
      const temp = beta;
      beta = -gamma;
      gamma = temp;
    } else if (screenAngle === 270 || screenAngle === -90) {
      const temp = beta;
      beta = gamma;
      gamma = -temp;
    } else if (screenAngle === 180) {
      beta = -beta;
      gamma = -gamma;
    }

    const payload = {
      alpha: Number(alpha.toFixed(2)),
      beta: Number(beta.toFixed(2)),
      gamma: Number(gamma.toFixed(2)),
      absolute: Boolean(event.absolute),
      timestamp: performance.now()
    };

    if (typeof this.onOrientationData === "function") {
      this.onOrientationData(payload);
    }
  }

  _handleMotion(event) {
    // accelerationIncludingGravity vs acceleration (sin gravedad)
    const acc = event.acceleration;
    const accG = event.accelerationIncludingGravity;

    let ax = 0, ay = 0, az = 0;
    let hasLinearAcc = false;

    if (acc && (acc.x !== null || acc.y !== null || acc.z !== null)) {
      ax = acc.x ?? 0;
      ay = acc.y ?? 0;
      az = acc.z ?? 0;
      hasLinearAcc = true;
    } else if (accG && (accG.x !== null || accG.y !== null || accG.z !== null)) {
      // Si el sensor no proporciona aceleración pura sin gravedad,
      // se aproxima restando la constante terrestre ~9.81 m/s² en Z
      ax = accG.x ?? 0;
      ay = accG.y ?? 0;
      az = (accG.z ?? 9.81) - 9.81;
    }

    const payload = {
      ax: Number(ax.toFixed(2)),
      ay: Number(ay.toFixed(2)),
      az: Number(az.toFixed(2)),
      intervalMs: event.interval || 16,
      hasLinearAcc,
      timestamp: performance.now()
    };

    if (typeof this.onMotionData === "function") {
      this.onMotionData(payload);
    }
  }

  /**
   * Permite inyectar lecturas sintéticas para pruebas unitarias o simulación de escritorio
   */
  injectOrientation(alpha, beta, gamma, timestamp = performance.now()) {
    if (typeof this.onOrientationData === "function") {
      this.onOrientationData({ alpha, beta, gamma, absolute: false, timestamp });
    }
  }

  injectMotion(ax, ay, az, timestamp = performance.now()) {
    if (typeof this.onMotionData === "function") {
      this.onMotionData({ ax, ay, az, intervalMs: 16, hasLinearAcc: true, timestamp });
    }
  }

  _notifyPermission() {
    if (typeof this.onPermissionChange === "function") {
      this.onPermissionChange(this.permissionState);
    }
  }
}
