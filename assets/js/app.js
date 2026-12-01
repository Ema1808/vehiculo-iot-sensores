/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: assets/js/app.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Orquestador principal de Electrónica Sensorial para IoT. Enlaza
 *              sensores inerciales, motores matemáticos, controlador de hombre
 *              muerto, clientes REST/WSS y la interfaz de usuario móvil.
 * ============================================================================
 */

import { CONFIG } from "./config.js";
import { SensorManager } from "./sensor-manager.js";
import { OrientationEngine } from "./orientation-engine.js";
import { ShakeEngine } from "./shake-engine.js";
import { CommandController } from "./command-controller.js";
import { ApiClient } from "./api-client.js";
import { WebSocketClient } from "./ws-client.js";
import { UIManager } from "./ui.js";

class App {
  constructor() {
    this.ui = new UIManager();
    this.apiClient = new ApiClient();
    this.wsClient = new WebSocketClient();
    this.orientationEngine = new OrientationEngine();
    this.shakeEngine = new ShakeEngine();

    this.commandController = new CommandController(this.apiClient, this.wsClient, {
      onCommandStateChange: (state) => this._handleCommandChange(state),
      onHttpDispatched: (info) => this._handleHttpDispatched(info),
      onHttpAccepted: (info) => this._handleHttpAccepted(info),
      onHttpError: (info) => this._handleHttpError(info),
      onSafetyAlert: (info) => this._handleSafetyAlert(info)
    });

    this.sensorManager = new SensorManager({
      onOrientationData: (data) => this._handleOrientationData(data),
      onMotionData: (data) => this._handleMotionData(data),
      onPermissionChange: (perm) => this.ui.log(`Permiso de sensores inerciales: ${perm}`, "info"),
      onError: (err) => this.ui.log(`Error de sensores: ${err.message}`, "error")
    });

    this.lastRawOrientation = { alpha: 0, beta: 0, gamma: 0 };
    this.pendingAutoCalibrate = false;
    this.healthIntervalId = null;
  }

  async init() {
    this.ui.log("Iniciando Aplicación de Electrónica Sensorial para IoT...", "info");
    this._bindDOMEvents();
    this._setupWebSocket();
    this._checkNetworkDiagnostics();
    this._startHealthPolling();

    // Estado inicial seguro
    this.ui.updateHUD({
      command: "NEUTRAL",
      commandId: null,
      isArmed: this.commandController.isArmed,
      isLocal: this.commandController.isLocalSimulation,
      isDeadMan: false,
      waitingNeutral: false
    });
  }

  _syncArmButtonUI(isArmed) {
    const btnToggleArm = document.getElementById("btn-toggle-arm");
    if (!btnToggleArm) return;
    btnToggleArm.className = isArmed
      ? "btn btn-danger btn-sm-mobile px-2 py-2 fw-bold w-100"
      : "btn btn-outline-warning btn-sm-mobile px-2 py-2 fw-bold w-100";
    btnToggleArm.innerHTML = isArmed
      ? `<i class="bi bi-shield-slash me-1"></i> Armado`
      : `<i class="bi bi-shield-check me-1"></i> Armar`;
  }

  _bindDOMEvents() {
    // 1. Activar / Detener Sensores
    const btnToggleSensors = document.getElementById("btn-toggle-sensors");
    btnToggleSensors?.addEventListener("click", async () => {
      if (this.sensorManager.isActive) {
        this.sensorManager.stop();
        this.pendingAutoCalibrate = false;
        btnToggleSensors.className = "btn btn-primary btn-sm-mobile px-2 py-2 fw-bold w-100";
        btnToggleSensors.innerHTML = `<i class="bi bi-play-circle-fill me-1"></i> Activar Sensores`;
        this.commandController.triggerEmergencyStop("SENSORES_DETENIDOS");
        this.ui.log("Sensores inerciales desactivados y listeners liberados.", "info");
      } else {
        try {
          this.ui.log("Solicitando acceso a sensores IMU (Giroscopio y Acelerómetro)...", "info");
          this.pendingAutoCalibrate = true;
          const ok = await this.sensorManager.start();
          if (ok) {
            btnToggleSensors.className = "btn btn-outline-danger btn-sm-mobile px-2 py-2 fw-semibold w-100";
            btnToggleSensors.innerHTML = `<i class="bi bi-stop-circle-fill me-1"></i> Detener Sensores`;
            this.ui.log("Sensores inerciales activos. Auto-calibrando postura inicial...", "success");

            // Verificar tras 2 segundos si el dispositivo entrega lecturas reales
            setTimeout(() => {
              if (this.sensorManager.isActive && !this.sensorManager.hasReceivedRealData) {
                this.ui.log("Aviso: No se reciben eventos IMU del dispositivo. Verifica permisos de movimiento en el navegador o usa el Simulador de Escritorio.", "warning");
              }
            }, 2000);
          }
        } catch (err) {
          this.pendingAutoCalibrate = false;
          this.ui.log(`Fallo al activar sensores: ${err.message}`, "error");
        }
      }
    });

    // 2. Calibración de Centro Neutro
    const btnCalibrate = document.getElementById("btn-calibrate");
    btnCalibrate?.addEventListener("click", () => this.calibrateCenter());

    // 3. Conmutar Modo Simulación Local / Enlace AWS Real
    const btnToggleMode = document.getElementById("btn-toggle-mode");
    btnToggleMode?.addEventListener("click", () => {
      const nextLocal = !this.commandController.isLocalSimulation;
      this.commandController.setLocalSimulation(nextLocal);
      btnToggleMode.className = nextLocal
        ? "btn btn-outline-info btn-sm-mobile px-2 py-2 fw-semibold w-100"
        : "btn btn-success btn-sm-mobile px-2 py-2 fw-semibold w-100";
      btnToggleMode.innerHTML = nextLocal
        ? `<i class="bi bi-laptop me-1"></i> Modo: Simulación Local`
        : `<i class="bi bi-cloud-arrow-up-fill me-1"></i> Modo: Enlace AWS Real`;
      this.ui.setHttpState(nextLocal ? "LOCAL" : "ACCEPTED", nextLocal ? "Simulación local" : "Enlace AWS Real");
      this.ui.log(`Modo operativo cambiado a: ${nextLocal ? "Simulación Local" : "Enlace AWS Real"}.`, "info");
    });

    // 4. Conmutar Armado / Desarmado
    const btnToggleArm = document.getElementById("btn-toggle-arm");
    btnToggleArm?.addEventListener("click", () => {
      const nextArmed = !this.commandController.isArmed;
      const success = this.commandController.setArmed(nextArmed);
      this._syncArmButtonUI(this.commandController.isArmed);
      if (success) {
        this.ui.log(`Sistema ${nextArmed ? "ARMADO" : "DESARMADO"}.`, nextArmed ? "warning" : "info");
      } else if (nextArmed) {
        const btnDeadMan = document.getElementById("btn-dead-man");
        const statusText = document.getElementById("dead-man-status-text");
        btnDeadMan?.scrollIntoView({ behavior: "smooth", block: "center" });
        btnDeadMan?.classList.add("waiting-neutral");
        if (statusText) {
          statusText.textContent = "👇 MANTÉN PRESIONADO AQUÍ PARA ARMAR";
        }
      }
    });

    // 5. Botón de Parada de Emergencia Absoluta (STOP Prioritario)
    const btnStop = document.getElementById("btn-stop-emergency");
    btnStop?.addEventListener("click", () => {
      this.commandController.triggerEmergencyStop("BOTON_STOP_PRIORITARIO");
      this.ui.log("¡PARADA DE EMERGENCIA ACTIVADA POR USUARIO!", "danger");
    });

    // 6. Gatillo de Hombre Muerto (Dead-Man Switch — Pointer Events con captura táctil segura)
    const btnDeadMan = document.getElementById("btn-dead-man");
    if (btnDeadMan) {
      let activePointerId = null;

      const activateDeadMan = (e) => {
        e.preventDefault();
        if (activePointerId !== null) return;
        activePointerId = e.pointerId;
        try {
          btnDeadMan.setPointerCapture(e.pointerId);
        } catch {
          // Algunos navegadores no permiten capture en eventos sintéticos
        }
        this.commandController.setDeadManPressed(true);
        this._syncArmButtonUI(this.commandController.isArmed);
      };

      const deactivateDeadMan = (e) => {
        if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
          return;
        }
        e.preventDefault();
        activePointerId = null;
        this.commandController.setDeadManPressed(false);
        this._syncArmButtonUI(this.commandController.isArmed);
      };

      btnDeadMan.addEventListener("pointerdown", activateDeadMan);
      btnDeadMan.addEventListener("pointerup", deactivateDeadMan);
      btnDeadMan.addEventListener("pointercancel", deactivateDeadMan);
      btnDeadMan.addEventListener("lostpointercapture", deactivateDeadMan);
      btnDeadMan.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    // Atajo de teclado (Barra espaciadora) como Hombre Muerto en Simulador de Escritorio
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && !e.repeat && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "BUTTON") {
        e.preventDefault();
        this.commandController.setDeadManPressed(true);
        this._syncArmButtonUI(this.commandController.isArmed);
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "Space" && this.commandController.isDeadManPressed) {
        e.preventDefault();
        this.commandController.setDeadManPressed(false);
        this._syncArmButtonUI(this.commandController.isArmed);
      }
    });

    // 7. Botones de Mecanismos Auxiliares
    this._bindAuxiliaryButtons();

    // 8. Controles del Simulador de Escritorio (Sliders y Sacudida Virtual)
    this._bindDesktopSimulator();
  }

  _bindAuxiliaryButtons() {
    const bindBtn = (id, cmdName, cmdId) => {
      document.getElementById(id)?.addEventListener("click", () => {
        this.commandController.dispatchAuxiliaryCommand(cmdName, cmdId);
        this.ui.log(`Comando auxiliar activado: ${cmdName} [ID: ${cmdId}]`, "info");
      });
    };

    bindBtn("btn-cmd-luces", "LUCES", CONFIG.CATALOGO.LUCES.id);
    bindBtn("btn-cmd-sonido", "SONIDO", CONFIG.CATALOGO.SONIDO.id);
  }

  _bindDesktopSimulator() {
    const sliderAlpha = document.getElementById("sim-slider-alpha");
    const sliderBeta = document.getElementById("sim-slider-beta");
    const sliderGamma = document.getElementById("sim-slider-gamma");
    const lblAlpha = document.getElementById("label-sim-alpha");
    const lblBeta = document.getElementById("label-sim-beta");
    const lblGamma = document.getElementById("label-sim-gamma");
    const btnSimShakeUp = document.getElementById("btn-sim-shake-up");
    const btnSimShakeDown = document.getElementById("btn-sim-shake-down");

    const onSliderChange = () => {
      const a = Number(sliderAlpha?.value || 0);
      const b = Number(sliderBeta?.value || 0);
      const g = Number(sliderGamma?.value || 0);
      if (lblAlpha) lblAlpha.textContent = `${a}°`;
      if (lblBeta) lblBeta.textContent = `${b}°`;
      if (lblGamma) lblGamma.textContent = `${g}°`;
      this.sensorManager.injectOrientation(a, b, g);
    };

    sliderAlpha?.addEventListener("input", onSliderChange);
    sliderBeta?.addEventListener("input", onSliderChange);
    sliderGamma?.addEventListener("input", onSliderChange);

    // Simular sacudida hacia arriba (+Z) de 2 fases
    btnSimShakeUp?.addEventListener("click", () => {
      this.ui.log("Simulando sacudida vertical ascendente (+Z)...", "info");
      const t = performance.now();
      this.sensorManager.injectMotion(0, 0, 7.5, t);
      setTimeout(() => this.sensorManager.injectMotion(0, 0, -2.5, t + 150), 150);
    });

    // Simular sacudida hacia abajo (-Z) de 2 fases
    btnSimShakeDown?.addEventListener("click", () => {
      this.ui.log("Simulando sacudida vertical descendente (-Z)...", "info");
      const t = performance.now();
      this.sensorManager.injectMotion(0, 0, -7.5, t);
      setTimeout(() => this.sensorManager.injectMotion(0, 0, 2.5, t + 150), 150);
    });
  }

  calibrateCenter() {
    this.orientationEngine.calibrate(
      this.lastRawOrientation.alpha,
      this.lastRawOrientation.beta,
      this.lastRawOrientation.gamma
    );
    this.ui.log(`Centro neutro calibrado [α: ${this.lastRawOrientation.alpha}°, β: ${this.lastRawOrientation.beta}°, γ: ${this.lastRawOrientation.gamma}°].`, "success");
  }

  _handleOrientationData(data) {
    this.lastRawOrientation = data;

    // Auto-calibrar al recibir el primer dato real del giroscopio
    if (this.pendingAutoCalibrate) {
      this.pendingAutoCalibrate = false;
      this.calibrateCenter();
    }

    // 1. Motor cinemático angular
    const orientationResult = this.orientationEngine.processOrientation(data);

    // 2. Actualizar visualizador 3D y telemetría
    this.ui.updatePhoneVisualizer(data.alpha, data.beta, data.gamma, orientationResult.deltaYaw);
    this.ui.updateAngularTelemetry(
      data.alpha,
      data.beta,
      data.gamma,
      orientationResult.deltaYaw,
      orientationResult.deltaPitch,
      orientationResult.deltaRoll
    );

    // 3. Alimentar controlador de seguridad
    this.commandController.updateOrientationInput(orientationResult, data.timestamp);
  }

  _handleMotionData(data) {
    // 1. Motor inercial de sacudidas Z
    const shakeResult = this.shakeEngine.processMotion(data, data.timestamp);

    // 2. Actualizar telemetría de aceleración
    this.ui.updateMotionTelemetry(data.ax, data.ay, data.az);

    // 3. Si hay sacudida confirmada, despachar al controlador
    if (shakeResult && shakeResult.isShake) {
      this.ui.log(shakeResult.reason, "warning");
      this.commandController.handleShakeEvent(shakeResult, data.timestamp);
    }
  }

  _handleCommandChange(state) {
    this.ui.updateHUD(state);
    this._syncArmButtonUI(state.isArmed);
    if (state.command !== "NEUTRAL") {
      this.ui.log(`Gesto sensorial detectado: ${state.command} (${state.context?.reason || "Válido"})`, state.command === "DETENER" ? "danger" : "info");
    }
  }

  _handleHttpDispatched({ commandName, commandId, vehicleId }) {
    this.ui.setHttpState("SENDING");
    this.ui.log(`Enviando POST /vehiculos/${vehicleId}/movimiento [ID: ${commandId} ${commandName}]...`, "info");
  }

  _handleHttpAccepted({ commandName, commandId, response }) {
    this.ui.setHttpState("ACCEPTED", "200 OK");
    this.ui.log(`HTTP 200: Comando ${commandName} aceptado por servidor AWS.`, "success");
  }

  _handleHttpError({ commandName, error }) {
    this.ui.setHttpState("ERROR", error.message);
    this.ui.log(`Fallo HTTP al enviar ${commandName}: ${error.message}`, "error");
  }

  _handleSafetyAlert({ reason }) {
    if (reason === "ARMADO_RECHAZADO_REQUIERE_HOMBRE_MUERTO") {
      this.ui.log("Seguridad: Mantén presionado el gatillo dorado de Hombre Muerto para armar y transmitir.", "warning");
      return;
    }
    if (reason === "ESPERANDO_NEUTRO_PARA_ARMAR") {
      this.ui.log("Seguridad: Nivela el teléfono en zona neutra (o pulsa Calibrar) para armar.", "warning");
      return;
    }
    this.ui.log(`ALERTA DE SEGURIDAD: ${reason}. Deteniendo vehículo.`, "danger");
  }

  _setupWebSocket() {
    this.wsClient.onOpen = () => {
      this.ui.setNetworkStatus({ wss: "ONLINE" });
      this.ui.log("Enlace WebSocket establecido con AWS EC2.", "success");
    };

    this.wsClient.onMessage = (data) => {
      this.ui.setWssLastEvent(data);
      if (data && data.tipo === "MOVIMIENTO_INDIVIDUAL") {
        const nombreCmd = this.ui.resolveDisplayCommand(data);
        this.ui.log(`WSS Broadcast: ${nombreCmd} [ID: ${data.id_comando}] desde ${data.origen}`, "info");
      }
    };

    this.wsClient.onError = () => {
      this.ui.setNetworkStatus({ wss: "ERROR" });
    };

    this.wsClient.onClose = () => {
      this.ui.setNetworkStatus({ wss: "OFFLINE" });
    };

    this.wsClient.connect();
  }

  async _checkNetworkDiagnostics() {
    // 1. Diagnóstico API
    try {
      const health = await this.apiClient.checkHealth();
      const isOnline = Boolean(health && (health.estado === "En línea" || health.status === "online" || health.sistema || health.status_code === 200));
      this.ui.setNetworkStatus({ api: isOnline ? "ONLINE" : "OFFLINE" });
    } catch {
      this.ui.setNetworkStatus({ api: "OFFLINE" });
    }

    // 2. Diagnóstico RDS
    try {
      const estado = await this.apiClient.checkRdsStatus();
      this.ui.setNetworkStatus({ rds: estado ? "Disponible" : "Sin verificar" });
    } catch {
      this.ui.setNetworkStatus({ rds: "Sin verificar" });
    }
  }

  _startHealthPolling() {
    this.healthIntervalId = setInterval(() => {
      this._checkNetworkDiagnostics();
    }, CONFIG.NETWORK.POLLING_HEALTH_MS);
  }
}

// Inicialización automática tras cargar DOM
window.addEventListener("DOMContentLoaded", () => {
  window.__APP__ = new App();
  window.__APP__.init();
});
