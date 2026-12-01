/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: assets/js/command-controller.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Controlador de seguridad y máquina de estados determinista.
 *              Implementa Hombre Muerto (Dead-Man Switch), filtro antirrebote
 *              (debounce 250 ms), exclusión mutua, suspensión por sacudida
 *              y coordinación de transmisión REST / WSS.
 * ============================================================================
 */

import { CONFIG } from "./config.js";

export class CommandController {
  constructor(apiClient, wsClient, options = {}) {
    this.apiClient = apiClient;
    this.wsClient = wsClient;

    // Estados de operación
    this.isArmed = options.isArmed ?? CONFIG.DEFAULTS.ARMED; // false
    this.isLocalSimulation = options.isLocalSimulation ?? CONFIG.DEFAULTS.LOCAL_SIMULATION; // true
    this.isDeadManPressed = false; // Requiere toque físico continuo
    this.lastIsNeutral = true; // Postura actual en zona neutra
    this.waitingForNeutralToArm = false; // Espera retorno a neutro al presionar gatillo inclinado
    this.vehicleId = options.vehicleId || CONFIG.VEHICLE.DEFAULT_ID;

    // Estados de comando y temporizadores
    this.currentActiveCommand = "NEUTRAL";
    this.lastDispatchedHttpCommand = null;
    this.pendingCommand = "NEUTRAL";
    this.pendingCommandStartTime = 0;
    this.lastSensorDataTime = performance.now();
    this.lastHttpSendTime = 0;

    // Suspensión temporal por sacudida de actuador (500 ms)
    this.isOrientationSuspended = false;
    this.suspensionEndTime = 0;

    // Parámetros de seguridad
    this.debounceMs = options.debounceMs || CONFIG.SENSORS.DEBOUNCE_STABLE_MS;
    this.minSendIntervalMs = options.minSendIntervalMs || CONFIG.SENSORS.SEND_INTERVAL_MIN_MS;
    this.shakePulseMs = options.shakePulseMs || CONFIG.SENSORS.SHAKE_SIMULATED_PULSE_MS;

    // Callbacks
    this.onCommandStateChange = options.onCommandStateChange || null;
    this.onHttpDispatched = options.onHttpDispatched || null;
    this.onHttpAccepted = options.onHttpAccepted || null;
    this.onHttpError = options.onHttpError || null;
    this.onSafetyAlert = options.onSafetyAlert || null;

    this._bindVisibilityWatchdog();
  }

  setArmed(armed) {
    const next = Boolean(armed);
    if (next && !this.isDeadManPressed) {
      if (typeof this.onSafetyAlert === "function") {
        this.onSafetyAlert({ reason: "ARMADO_RECHAZADO_REQUIERE_HOMBRE_MUERTO" });
      }
      return false;
    }

    if (next && !this.lastIsNeutral) {
      this.waitingForNeutralToArm = true;
      if (typeof this.onSafetyAlert === "function") {
        this.onSafetyAlert({ reason: "ESPERANDO_NEUTRO_PARA_ARMAR" });
      }
      return false;
    }

    this.isArmed = next;
    this.waitingForNeutralToArm = false;
    if (this.isArmed) {
      // Reiniciar estado activo para que el primer gesto estable tras armar siempre se transmita
      this.currentActiveCommand = "NEUTRAL";
      this.pendingCommand = "NEUTRAL";
      this._notifyStateChange({
        command: "NEUTRAL",
        commandId: null,
        context: { reason: "Sistema ARMADO y listo" },
        isArmed: this.isArmed,
        isLocal: this.isLocalSimulation,
        isDeadMan: this.isDeadManPressed,
        waitingNeutral: false,
        timestamp: performance.now()
      });
    } else {
      this.triggerEmergencyStop("DESARMADO_POR_USUARIO");
    }
    return true;
  }

  setLocalSimulation(local) {
    this.isLocalSimulation = Boolean(local);
    this._notifyStateChange({
      command: this.currentActiveCommand,
      commandId: CONFIG.CATALOGO[this.currentActiveCommand]?.id ?? null,
      context: { reason: this.isLocalSimulation ? "Modo Simulación Local" : "Modo Enlace AWS Real" },
      isArmed: this.isArmed,
      isLocal: this.isLocalSimulation,
      isDeadMan: this.isDeadManPressed,
      waitingNeutral: this.waitingForNeutralToArm,
      timestamp: performance.now()
    });
  }

  setVehicleId(id) {
    this.vehicleId = Number(id);
  }

  /**
   * Actualiza el estado del gatillo de Hombre Muerto (Dead-Man Switch).
   * - Al mantener presionado en postura neutra: ARMA automáticamente el sistema.
   * - Al mantener presionado fuera de neutro: espera retorno a neutro antes de armar.
   * - Al soltar el dedo: desarma de inmediato el sistema y solicita STOP prioritario.
   */
  setDeadManPressed(pressed) {
    const nextPressed = Boolean(pressed);
    if (nextPressed === this.isDeadManPressed) return;
    this.isDeadManPressed = nextPressed;

    if (this.isDeadManPressed) {
      if (this.lastIsNeutral) {
        this.isArmed = true;
        this.waitingForNeutralToArm = false;
        this.currentActiveCommand = "NEUTRAL";
        this.pendingCommand = "NEUTRAL";
        this._notifyStateChange({
          command: "NEUTRAL",
          commandId: null,
          context: { reason: "Gatillo activo — Mueve el teléfono" },
          isArmed: true,
          isLocal: this.isLocalSimulation,
          isDeadMan: true,
          waitingNeutral: false,
          timestamp: performance.now()
        });
      } else {
        this.isArmed = false;
        this.waitingForNeutralToArm = true;
        this._notifyStateChange({
          command: "NEUTRAL",
          commandId: null,
          context: { reason: "Nivela el teléfono a zona neutra para armar" },
          isArmed: false,
          isLocal: this.isLocalSimulation,
          isDeadMan: true,
          waitingNeutral: true,
          timestamp: performance.now()
        });
        if (typeof this.onSafetyAlert === "function") {
          this.onSafetyAlert({ reason: "ESPERANDO_NEUTRO_PARA_ARMAR" });
        }
      }
    } else {
      // Usuario soltó el botón de hombre muerto
      this.waitingForNeutralToArm = false;
      if (this.isArmed) {
        this.isArmed = false;
        this.triggerEmergencyStop("HOMBRE_MUERTO_LIBERADO");
      } else {
        this._notifyStateChange({
          command: "NEUTRAL",
          commandId: null,
          context: { reason: "Desarmado (seguro)" },
          isArmed: false,
          isLocal: this.isLocalSimulation,
          isDeadMan: false,
          waitingNeutral: false,
          timestamp: performance.now()
        });
      }
    }
  }

  /**
   * Recibe la interpretación de orientación continua
   */
  updateOrientationInput(orientationResult, now = performance.now()) {
    this.lastSensorDataTime = now;
    this.lastIsNeutral = Boolean(!orientationResult || orientationResult.isNeutral);

    // Auto-armar si el usuario mantiene presionado el gatillo y acaba de llegar a zona neutra
    if (this.isDeadManPressed && !this.isArmed && this.waitingForNeutralToArm && this.lastIsNeutral) {
      this.isArmed = true;
      this.waitingForNeutralToArm = false;
      this.currentActiveCommand = "NEUTRAL";
      this.pendingCommand = "NEUTRAL";
      this._notifyStateChange({
        command: "NEUTRAL",
        commandId: null,
        context: { reason: "Postura neutra confirmada — ARMADO" },
        isArmed: true,
        isLocal: this.isLocalSimulation,
        isDeadMan: true,
        waitingNeutral: false,
        timestamp: now
      });
    }

    // Si la orientación está suspendida tras una sacudida de pala, comprobar si ya concluyó el pulso
    if (this.isOrientationSuspended) {
      if (now < this.suspensionEndTime) {
        return; // Mantener suspendido
      }
      // Reanudar sólo cuando el usuario regrese a zona neutra
      if (orientationResult && orientationResult.isNeutral) {
        this.isOrientationSuspended = false;
      } else {
        return; // Esperando zona neutra antes de reactivar marcha
      }
    }

    const rawCommand = orientationResult ? orientationResult.commandName : "NEUTRAL";
    const commandId = orientationResult ? orientationResult.commandId : null;

    // Si es comando neutro (dentro de zona muerta)
    if (rawCommand === "NEUTRAL") {
      if (this.currentActiveCommand !== "NEUTRAL" && this.currentActiveCommand !== "DETENER") {
        this._executeCommand("NEUTRAL", null, orientationResult, now);
      }
      this.pendingCommand = "NEUTRAL";
      return;
    }

    // Filtro antirrebote (Debounce de 250 ms)
    if (rawCommand !== this.pendingCommand) {
      this.pendingCommand = rawCommand;
      this.pendingCommandStartTime = now;
      return;
    }

    const durationInPending = now - this.pendingCommandStartTime;

    // Si el gesto inercial se mantuvo constante y estable durante al menos 250 ms
    if (durationInPending >= this.debounceMs) {
      if (this.pendingCommand !== this.currentActiveCommand) {
        this._executeCommand(this.pendingCommand, commandId, orientationResult, now);
      }
    }
  }

  /**
   * Recibe un evento de sacudida inercial confirmada (Subir / Bajar Brazo)
   */
  handleShakeEvent(shakeResult, now = performance.now()) {
    if (!shakeResult || !shakeResult.isShake) return;

    // Una sacudida suspende momentáneamente la orientación para aislar el movimiento del brazo
    this.isOrientationSuspended = true;
    this.suspensionEndTime = now + this.shakePulseMs;

    this._executeCommand(shakeResult.commandName, shakeResult.commandId, shakeResult, now);
  }

  /**
   * Disparo de comando auxiliar manual (Luces, Sonido, Giros de Cabina por botón)
   */
  dispatchAuxiliaryCommand(commandName, commandId, now = performance.now()) {
    this._executeCommand(commandName, commandId, { reason: "BOTON_AUXILIAR" }, now);
  }

  /**
   * Ejecuta o conmuta el comando confirmado
   */
  async _executeCommand(commandName, commandId, context, now) {
    const previousCommand = this.currentActiveCommand;
    this.currentActiveCommand = commandName;

    this._notifyStateChange({
      command: commandName,
      commandId,
      previous: previousCommand,
      context,
      isArmed: this.isArmed,
      isLocal: this.isLocalSimulation,
      isDeadMan: this.isDeadManPressed,
      waitingNeutral: this.waitingForNeutralToArm,
      timestamp: now
    });

    // En simulación local no se transmite a la red
    if (this.isLocalSimulation) {
      return;
    }

    // Si no está armado, no transmite movimientos de marcha o actuadores mecánicos
    // (Luces y Sonido son auxiliares no cinéticos y STOP siempre tiene prioridad)
    const isNonMotionAux = commandName === "LUCES" || commandName === "SONIDO";
    if (!this.isArmed && commandName !== "DETENER" && !isNonMotionAux) {
      return;
    }

    // Al regresar a zona neutra desde un movimiento activo, enviar DETENER (ID: 9) una sola vez
    if (commandName === "NEUTRAL") {
      if (this.lastDispatchedHttpCommand && this.lastDispatchedHttpCommand !== "DETENER") {
        this.lastHttpSendTime = now;
        this.lastDispatchedHttpCommand = "DETENER";
        await this._dispatchHttpRequest("DETENER", CONFIG.CATALOGO.DETENER.id);
      }
      return;
    }

    // Evitar duplicados idénticos consecutivos en red (salvo sacudidas/auxiliares o STOP)
    if (
      commandName === this.lastDispatchedHttpCommand &&
      commandName !== "DETENER" &&
      context?.reason !== "BOTON_AUXILIAR" &&
      !context?.isShake
    ) {
      return;
    }

    // Límite de tasa para no saturar HTTP REST
    if (now - this.lastHttpSendTime < this.minSendIntervalMs && commandName !== "DETENER") {
      return;
    }

    this.lastHttpSendTime = now;
    this.lastDispatchedHttpCommand = commandName;
    await this._dispatchHttpRequest(commandName, commandId);
  }

  /**
   * Transmite el comando al endpoint atómico de FastAPI en AWS
   */
  async _dispatchHttpRequest(commandName, commandId) {
    if (!commandId) return;

    if (typeof this.onHttpDispatched === "function") {
      this.onHttpDispatched({ commandName, commandId, vehicleId: this.vehicleId });
    }

    try {
      const response = await this.apiClient.enviarMovimiento(
        commandId,
        CONFIG.NETWORK.ORIGEN_TRANSMISION,
        this.vehicleId
      );

      if (typeof this.onHttpAccepted === "function") {
        this.onHttpAccepted({ commandName, commandId, response });
      }
    } catch (err) {
      if (typeof this.onHttpError === "function") {
        this.onHttpError({ commandName, commandId, error: err });
      }

      // Si falla la comunicación en vivo, desarmamos por precaución
      this.isArmed = false;
      this._notifyStateChange({
        command: "DETENER",
        commandId: CONFIG.CATALOGO.DETENER.id,
        context: { reason: "Desarmado por fallo de comunicación" },
        isArmed: false,
        isLocal: this.isLocalSimulation,
        isDeadMan: this.isDeadManPressed,
        waitingNeutral: false,
        timestamp: performance.now()
      });
    }
  }

  /**
   * Parada de emergencia manual o automática (STOP Prioritario)
   */
  triggerEmergencyStop(reason = "PARADA_MANUAL") {
    const now = performance.now();
    this.pendingCommand = "DETENER";
    this.pendingCommandStartTime = now;
    this.currentActiveCommand = "DETENER";

    this._notifyStateChange({
      command: "DETENER",
      commandId: CONFIG.CATALOGO.DETENER.id,
      context: { reason },
      reason,
      isArmed: this.isArmed,
      isLocal: this.isLocalSimulation,
      isDeadMan: this.isDeadManPressed,
      waitingNeutral: false,
      timestamp: now
    });

    if (typeof this.onSafetyAlert === "function") {
      this.onSafetyAlert({ reason, timestamp: new Date().toISOString() });
    }

    // Si no es simulación local, emite el STOP por HTTP a AWS de inmediato
    if (!this.isLocalSimulation) {
      this.lastDispatchedHttpCommand = "DETENER";
      this._dispatchHttpRequest("DETENER", CONFIG.CATALOGO.DETENER.id);
    }
  }

  /**
   * Desarma el sistema si el usuario minimiza el navegador, cambia de pestaña o bloquea el móvil
   */
  _bindVisibilityWatchdog() {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          if (this.isArmed) {
            this.isArmed = false;
            this.triggerEmergencyStop("PANTALLA_OCULTA_O_BLOQUEADA");
          }
        }
      });
    }

    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => {
        if (this.isArmed) {
          this.isArmed = false;
          this.triggerEmergencyStop("PAGINA_DESCARGADA");
        }
      });
    }
  }

  _notifyStateChange(state) {
    if (typeof this.onCommandStateChange === "function") {
      this.onCommandStateChange(state);
    }
  }
}
