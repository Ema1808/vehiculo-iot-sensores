/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: assets/js/ui.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Controlador de interfaz de usuario, representación 3D de inclinación
 *              en tiempo real, HUD telemétrico, consola y controles seguros.
 * ============================================================================
 */

import { CONFIG } from "./config.js";

export class UIManager {
  constructor() {
    this._cacheDOM();
  }

  _cacheDOM() {
    // Modelo 3D del teléfono
    this.phoneModel = document.getElementById("phone-3d-model");
    this.screenContent = document.getElementById("phone-screen-content");

    // Telemetría Angular
    this.valAlpha = document.getElementById("val-alpha");
    this.valBeta = document.getElementById("val-beta");
    this.valGamma = document.getElementById("val-gamma");
    this.valDeltaAlpha = document.getElementById("val-delta-alpha");
    this.valDeltaBeta = document.getElementById("val-delta-beta");
    this.valDeltaGamma = document.getElementById("val-delta-gamma");

    // Telemetría de Aceleración Lineal
    this.valAx = document.getElementById("val-ax");
    this.valAy = document.getElementById("val-ay");
    this.valAz = document.getElementById("val-az");
    this.barAx = document.getElementById("bar-ax");
    this.barAy = document.getElementById("bar-ay");
    this.barAz = document.getElementById("bar-az");

    // HUD Telemétrico de Comandos
    this.lblGestureName = document.getElementById("hud-gesture-name");
    this.lblGestureReason = document.getElementById("hud-gesture-reason");
    this.lblCommandReq = document.getElementById("hud-command-req");
    this.lblHttpAccept = document.getElementById("hud-http-accept");
    this.lblWssLastEvent = document.getElementById("hud-wss-last-event");

    // Insignias de Conectividad Superior
    this.badgeApi = document.getElementById("badge-api-status");
    this.badgeWss = document.getElementById("badge-wss-status");
    this.badgeRds = document.getElementById("badge-rds-status");
    this.badgeMode = document.getElementById("badge-mode-status");
    this.badgeArmed = document.getElementById("badge-armed-status");

    // Hombre Muerto (Dead-Man Switch)
    this.btnDeadMan = document.getElementById("btn-dead-man");
    this.deadManStatusText = document.getElementById("dead-man-status-text");

    // Consola de Auditoría
    this.auditTerminal = document.getElementById("audit-terminal");
  }

  /**
   * Actualiza la rotación 3D del teléfono en pantalla
   */
  updatePhoneVisualizer(alpha, beta, gamma, deltaYaw = 0) {
    if (!this.phoneModel) return;

    // Limitamos visualmente para evitar volteretas extremas en CSS
    const clampedBeta = Math.max(-85, Math.min(85, beta || 0));
    const clampedGamma = Math.max(-85, Math.min(85, gamma || 0));
    const clampedYaw = Math.max(-55, Math.min(55, deltaYaw || 0));

    // En CSS 3D: rotateX inclina adelante/atrás (Pitch), rotateY lateral (Roll), rotateZ(-Yaw) coincide con giro antihorario W3C
    this.phoneModel.style.transform = `rotateX(${-clampedBeta}deg) rotateY(${clampedGamma}deg) rotateZ(${-clampedYaw}deg)`;

    if (this.screenContent) {
      this.screenContent.textContent = `P:${clampedBeta.toFixed(0)}° R:${clampedGamma.toFixed(0)}° Y:${clampedYaw.toFixed(0)}°`;
    }
  }

  /**
   * Actualiza los valores numéricos angulares y deltas
   */
  updateAngularTelemetry(alpha, beta, gamma, deltaAlpha = 0, deltaBeta = 0, deltaGamma = 0) {
    if (this.valAlpha) this.valAlpha.textContent = `${alpha.toFixed(1)}°`;
    if (this.valBeta) this.valBeta.textContent = `${beta.toFixed(1)}°`;
    if (this.valGamma) this.valGamma.textContent = `${gamma.toFixed(1)}°`;

    if (this.valDeltaAlpha) this.valDeltaAlpha.textContent = `Δ: ${deltaAlpha > 0 ? "+" : ""}${deltaAlpha.toFixed(1)}°`;
    if (this.valDeltaBeta) this.valDeltaBeta.textContent = `Δ: ${deltaBeta > 0 ? "+" : ""}${deltaBeta.toFixed(1)}°`;
    if (this.valDeltaGamma) this.valDeltaGamma.textContent = `Δ: ${deltaGamma > 0 ? "+" : ""}${deltaGamma.toFixed(1)}°`;
  }

  /**
   * Actualiza los valores y barras de aceleración lineal
   */
  updateMotionTelemetry(ax, ay, az) {
    if (this.valAx) this.valAx.textContent = `${ax.toFixed(2)}`;
    if (this.valAy) this.valAy.textContent = `${ay.toFixed(2)}`;
    if (this.valAz) this.valAz.textContent = `${az.toFixed(2)}`;

    // Normalización de barras a rango ±15 m/s²
    const toPercent = (val) => Math.min(100, Math.max(0, ((val + 15) / 30) * 100));

    if (this.barAx) this.barAx.style.width = `${toPercent(ax)}%`;
    if (this.barAy) this.barAy.style.width = `${toPercent(ay)}%`;
    if (this.barAz) this.barAz.style.width = `${toPercent(az)}%`;
  }

  /**
   * Actualiza el HUD telemétrico con el comando activo
   */
  updateHUD(state) {
    if (!state) return;

    // 1. Gesto Detectado
    if (this.lblGestureName) {
      this.lblGestureName.textContent = state.command || "NEUTRAL";
      this.lblGestureName.className = `badge fs-5 px-3 py-1 ${this._getCommandBadgeClass(state.command)}`;
    }

    if (this.lblGestureReason) {
      this.lblGestureReason.textContent = state.context?.reason || "Zona Neutra";
    }

    // 2. Comando Solicitado
    if (this.lblCommandReq) {
      const idStr = state.commandId != null ? `[ID: ${state.commandId}]` : "--";
      this.lblCommandReq.textContent = `${state.command || "NEUTRAL"} ${idStr}`;
    }

    // 3. Estado Armado / Desarmado
    if (this.badgeArmed) {
      if (state.isArmed) {
        this.badgeArmed.textContent = "ARMADO";
        this.badgeArmed.className = "badge bg-danger px-2 py-1";
      } else {
        this.badgeArmed.textContent = "DESARMADO";
        this.badgeArmed.className = "badge bg-secondary px-2 py-1";
      }
    }

    // 4. Modo Simulación Local vs Enlace AWS Real
    if (this.badgeMode) {
      if (state.isLocal) {
        this.badgeMode.textContent = "MODO: LOCAL";
        this.badgeMode.className = "badge bg-info text-dark px-2 py-1";
      } else {
        this.badgeMode.textContent = "MODO: AWS REAL";
        this.badgeMode.className = "badge bg-success px-2 py-1";
      }
    }

    // 5. Hombre Muerto
    this.setDeadManVisual(state.isDeadMan, state.waitingNeutral);
  }

  /**
   * Actualiza el aspecto visual del botón de Hombre Muerto
   */
  setDeadManVisual(isHeld, waitingNeutral = false) {
    if (!this.btnDeadMan) return;

    this.btnDeadMan.classList.remove("active-held", "waiting-neutral");

    if (isHeld && waitingNeutral) {
      this.btnDeadMan.classList.add("waiting-neutral");
      if (this.deadManStatusText) {
        this.deadManStatusText.textContent = "NIVELA EL TELÉFONO A NEUTRO PARA ARMAR";
      }
    } else if (isHeld) {
      this.btnDeadMan.classList.add("active-held");
      if (this.deadManStatusText) {
        this.deadManStatusText.textContent = "HABILITADO — MUEVE EL TELÉFONO";
      }
    } else {
      if (this.deadManStatusText) {
        this.deadManStatusText.textContent = "MANTÉN PRESIONADO PARA HABILITAR";
      }
    }
  }

  /**
   * Estado de aceptación HTTP REST
   */
  setHttpState(status, message = "") {
    if (!this.lblHttpAccept) return;

    switch (status) {
      case "SENDING":
        this.lblHttpAccept.className = "badge bg-warning text-dark font-monospace";
        this.lblHttpAccept.textContent = "Enviando...";
        break;
      case "ACCEPTED":
        this.lblHttpAccept.className = "badge bg-success font-monospace";
        this.lblHttpAccept.textContent = message || "200 OK";
        break;
      case "ERROR":
        this.lblHttpAccept.className = "badge bg-danger font-monospace";
        this.lblHttpAccept.textContent = `Error: ${message || "Fallo"}`;
        break;
      case "LOCAL":
      default:
        this.lblHttpAccept.className = "badge bg-secondary font-monospace";
        this.lblHttpAccept.textContent = "Simulación local";
        break;
    }
  }

  /**
   * Resuelve el nombre operativo de cabina/comando a partir del ID del catálogo
   */
  resolveDisplayCommand(event) {
    if (!event || typeof event !== "object") return "";
    const id = Number(event.id_comando);
    if (id === CONFIG.CATALOGO.GIRAR_CARRO_IZQ.id) return "GIRAR_CARRO_IZQ";
    if (id === CONFIG.CATALOGO.GIRAR_CARRO_DER.id) return "GIRAR_CARRO_DER";
    return event.comando || (event.id_comando != null ? `ID ${event.id_comando}` : "");
  }

  /**
   * Último evento recibido por WebSocket
   */
  setWssLastEvent(event) {
    if (!this.lblWssLastEvent) return;

    if (typeof event === "object") {
      const tipo = event.tipo || "EVENTO";
      const cmd = this.resolveDisplayCommand(event);
      const origen = event.origen ? `[${event.origen}]` : "";
      this.lblWssLastEvent.textContent = `${tipo}: ${cmd} ${origen}`.trim();
    } else {
      this.lblWssLastEvent.textContent = String(event).substring(0, 50);
    }
  }

  /**
   * Actualiza insignias de conectividad del backend
   */
  setNetworkStatus({ api = null, wss = null, rds = null }) {
    if (api && this.badgeApi) {
      this.badgeApi.textContent = `API: ${api}`;
      this.badgeApi.className = `badge ${api === "ONLINE" ? "bg-success" : "bg-danger"}`;
    }
    if (wss && this.badgeWss) {
      this.badgeWss.textContent = `WSS: ${wss}`;
      this.badgeWss.className = `badge ${wss === "ONLINE" ? "bg-success" : (wss === "CONNECTING" ? "bg-warning text-dark" : "bg-danger")}`;
    }
    if (rds && this.badgeRds) {
      this.badgeRds.textContent = `RDS: ${rds}`;
      this.badgeRds.className = `badge ${rds === "Disponible" ? "bg-success" : (rds === "Sin verificar" ? "bg-secondary" : "bg-danger")}`;
    }
  }

  /**
   * Imprime un registro en la consola de auditoría con fecha/hora local
   */
  log(message, type = "info") {
    if (!this.auditTerminal) return;

    const timeStr = new Date().toLocaleTimeString("es-MX", { hour12: false });
    const entry = document.createElement("div");

    let colorClass = "text-light";
    if (type === "success") colorClass = "text-success";
    if (type === "warning") colorClass = "text-warning";
    if (type === "error" || type === "danger") colorClass = "text-danger";
    if (type === "info") colorClass = "text-info";

    // Sanitización obligatoria con textContent
    entry.className = `${colorClass} mb-1`;
    entry.textContent = `[${timeStr}] ${message}`;

    this.auditTerminal.appendChild(entry);
    this.auditTerminal.scrollTop = this.auditTerminal.scrollHeight;

    // Mantener límite de 80 entradas
    while (this.auditTerminal.children.length > 80) {
      this.auditTerminal.removeChild(this.auditTerminal.firstChild);
    }
  }

  _getCommandBadgeClass(cmd) {
    switch (cmd) {
      case "AVANZAR": return "badge-cmd-avanzar";
      case "RETROCEDER": return "badge-cmd-retroceder";
      case "GIRAR_IZQUIERDA":
      case "GIRAR_DERECHA": return "badge-cmd-girar";
      case "SUBIR_BRAZO":
      case "BAJAR_BRAZO":
      case "GIRAR_CARRO_IZQ":
      case "GIRAR_CARRO_DER": return "badge-cmd-mecanismo";
      case "DETENER": return "badge-cmd-detener";
      default: return "badge-cmd-neutral";
    }
  }
}
