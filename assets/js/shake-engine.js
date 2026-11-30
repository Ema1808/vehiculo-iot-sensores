/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: assets/js/shake-engine.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Motor matemático puro de detección inercial de sacudidas en el
 *              eje vertical Z (Subir / Bajar Brazo). Implementa máquina de
 *              estados de dos fases (aceleración impulsiva + frenado) y cerrojo
 *              temporal (cooldown de 800 ms) para evitar falsos rebotes.
 * ============================================================================
 */

import { CONFIG } from "./config.js";

export class ShakeEngine {
  constructor(options = {}) {
    this.threshold = options.threshold ?? CONFIG.SENSORS.SHAKE_THRESHOLD_ACCEL; // 5.0 m/s²
    this.windowMinMs = options.windowMinMs ?? CONFIG.SENSORS.SHAKE_WINDOW_MIN_MS; // 100 ms
    this.windowMaxMs = options.windowMaxMs ?? CONFIG.SENSORS.SHAKE_WINDOW_MAX_MS; // 350 ms
    this.cooldownMs = options.cooldownMs ?? CONFIG.SENSORS.SHAKE_COOLDOWN_MS;   // 800 ms

    // Estado interno del clasificador
    this.state = "IDLE"; // "IDLE" | "IMPULSE" | "COOLDOWN"
    this.direction = null; // "UP" (+Z) | "DOWN" (-Z)
    this.impulseStartTime = 0;
    this.peakAccel = 0;
    this.lastConfirmedTime = 0;
  }

  /**
   * Resetea el estado interno a reposo
   */
  reset() {
    this.state = "IDLE";
    this.direction = null;
    this.impulseStartTime = 0;
    this.peakAccel = 0;
  }

  /**
   * Procesa una muestra de aceleración lineal Z
   * @param {Object} motionData - { ax, ay, az, intervalMs, timestamp }
   * @returns {Object|null} Retorna el evento confirmado de sacudida o null
   */
  processMotion(motionData, now = performance.now()) {
    if (!motionData) return null;

    const az = Number(motionData.az) || 0;
    const absAz = Math.abs(az);

    // 1. Fase de Bloqueo / Cooldown (800 ms tras confirmar una sacudida)
    if (this.state === "COOLDOWN") {
      if (now - this.lastConfirmedTime < this.cooldownMs) {
        return null; // Enfriamiento activo: ignora rebotes residuales
      }
      this.state = "IDLE";
      this.direction = null;
    }

    // 2. Estado de Reposo (IDLE): Esperando impulso inicial que supere el umbral de 5 m/s²
    if (this.state === "IDLE") {
      if (absAz >= this.threshold) {
        this.state = "IMPULSE";
        this.direction = az > 0 ? "UP" : "DOWN";
        this.impulseStartTime = now;
        this.peakAccel = absAz;
      }
      return null;
    }

    // 3. Estado de Impulso Activo (IMPULSE): Esperando frenado / inversión en la ventana de tiempo
    if (this.state === "IMPULSE") {
      const elapsed = now - this.impulseStartTime;

      // Actualizar pico máximo registrado
      if (absAz > this.peakAccel) {
        this.peakAccel = absAz;
      }

      // Si se venció la ventana máxima (> 350 ms) sin frenado adecuado, fue un movimiento lento: cancelar
      if (elapsed > this.windowMaxMs) {
        this.reset();
        return null;
      }

      // Dentro de la ventana válida (100 ms a 350 ms) comprobamos la fase de frenado / inversión
      if (elapsed >= this.windowMinMs) {
        const isBraking = (this.direction === "UP" && az < -1.5) ||
                          (this.direction === "DOWN" && az > 1.5) ||
                          (absAz < this.threshold * 0.35); // Retorno a reposo tras pico

        if (isBraking) {
          // ¡Sacudida legítima de dos fases confirmada!
          const confirmedDirection = this.direction;
          const peak = this.peakAccel;

          this.state = "COOLDOWN";
          this.lastConfirmedTime = now;
          this.reset();
          this.state = "COOLDOWN"; // Mantiene cooldown

          const isUp = confirmedDirection === "UP";
          return {
            isShake: true,
            commandName: isUp ? "SUBIR_BRAZO" : "BAJAR_BRAZO",
            commandId: isUp ? CONFIG.CATALOGO.SUBIR_BRAZO.id : CONFIG.CATALOGO.BAJAR_BRAZO.id,
            direction: confirmedDirection,
            peakAccel: Number(peak.toFixed(2)),
            durationMs: Math.round(elapsed),
            reason: `Sacudida ${confirmedDirection} confirmada (${peak.toFixed(1)} m/s² en ${Math.round(elapsed)} ms)`
          };
        }
      }
    }

    return null;
  }
}
