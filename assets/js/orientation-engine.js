/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: assets/js/orientation-engine.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Motor matemático puro de cinemática angular para DeviceOrientation.
 *              Calcula diferencias relativas con calibración de centro neutro,
 *              resuelve el cruce de 0°/360° mediante aritmética circular y
 *              aplica zonas muertas deterministas sin acoplamiento a red ni DOM.
 * ============================================================================
 */

import { CONFIG } from "./config.js";

export class OrientationEngine {
  constructor(thresholds = {}) {
    this.thresholds = {
      deadZonePitch: thresholds.deadZonePitch ?? CONFIG.SENSORS.DEAD_ZONE_PITCH_DEG,
      deadZoneRoll: thresholds.deadZoneRoll ?? CONFIG.SENSORS.DEAD_ZONE_ROLL_DEG,
      deadZoneYaw: thresholds.deadZoneYaw ?? CONFIG.SENSORS.DEAD_ZONE_YAW_DEG,
      activePitch: thresholds.activePitch ?? CONFIG.SENSORS.ACTIVE_PITCH_DEG,
      activeRoll: thresholds.activeRoll ?? CONFIG.SENSORS.ACTIVE_ROLL_DEG,
      activeYaw: thresholds.activeYaw ?? CONFIG.SENSORS.ACTIVE_YAW_DEG
    };

    // Ángulos de referencia para calibración de cero relativo
    this.calibration = {
      alpha0: 0.0,
      beta0: 0.0,
      gamma0: 0.0,
      isCalibrated: false
    };
  }

  /**
   * Fija la postura actual del teléfono como centro neutro
   */
  calibrate(alpha, beta, gamma) {
    this.calibration.alpha0 = Number(alpha) || 0.0;
    this.calibration.beta0 = Number(beta) || 0.0;
    this.calibration.gamma0 = Number(gamma) || 0.0;
    this.calibration.isCalibrated = true;
  }

  /**
   * Resetea la calibración a cero absoluto
   */
  resetCalibration() {
    this.calibration.alpha0 = 0.0;
    this.calibration.beta0 = 0.0;
    this.calibration.gamma0 = 0.0;
    this.calibration.isCalibrated = false;
  }

  /**
   * Calcula la diferencia angular mínima entre dos ángulos en grados [0, 360]
   * Resuelve el problema del cruce de cuadrantes (ej. 359° a 2° = +3°, no -357°)
   */
  static computeCircularDifference(currentDeg, referenceDeg) {
    const mod = (((currentDeg - referenceDeg + 540) % 360) + 360) % 360;
    const diff = mod - 180;
    return Number(diff.toFixed(2));
  }

  /**
   * Procesa la lectura de orientación y devuelve el comando telemétrico
   * @param {Object} rawData - { alpha, beta, gamma, timestamp }
   * @returns {Object} { commandName, commandId, deltaPitch, deltaRoll, deltaYaw, score, isNeutral }
   */
  processOrientation(rawData) {
    if (!rawData) {
      return {
        commandName: "NEUTRAL",
        commandId: null,
        isNeutral: true,
        deltaPitch: 0,
        deltaRoll: 0,
        deltaYaw: 0,
        score: 0.0,
        reason: "SIN_DATOS"
      };
    }

    const { alpha = 0, beta = 0, gamma = 0 } = rawData;

    // 1. Cálculo de deltas relativos respecto a la calibración neutra
    const deltaPitch = Number((beta - this.calibration.beta0).toFixed(2));   // Inclinación frontal/trasera
    const deltaRoll = Number((gamma - this.calibration.gamma0).toFixed(2));  // Inclinación lateral
    const deltaYaw = OrientationEngine.computeCircularDifference(alpha, this.calibration.alpha0); // Rotación cabina

    const absPitch = Math.abs(deltaPitch);
    const absRoll = Math.abs(deltaRoll);
    const absYaw = Math.abs(deltaYaw);

    // 2. Comprobación de Zona Neutra (Todos los ejes dentro de su umbral muerto)
    const inPitchDeadZone = absPitch <= this.thresholds.deadZonePitch;
    const inRollDeadZone = absRoll <= this.thresholds.deadZoneRoll;
    const inYawDeadZone = absYaw <= this.thresholds.deadZoneYaw;

    if (inPitchDeadZone && inRollDeadZone && inYawDeadZone) {
      return {
        commandName: "NEUTRAL",
        commandId: null,
        isNeutral: true,
        deltaPitch,
        deltaRoll,
        deltaYaw,
        score: 1.0,
        reason: "ZONA_NEUTRA"
      };
    }

    // 3. Resolución por Eje Dominante (exceso sobre su respectiva zona muerta)
    // Evita que una ligera deriva manual en Pitch/Roll (~11°) eclipse un giro intencional de cabina en Yaw (30°+)
    const excessPitch = inPitchDeadZone ? 0 : absPitch - this.thresholds.deadZonePitch;
    const excessRoll = inRollDeadZone ? 0 : absRoll - this.thresholds.deadZoneRoll;
    const excessYaw = inYawDeadZone ? 0 : absYaw - this.thresholds.deadZoneYaw;

    // Prioridad por eje dominante: Giro de cabina azimutal (Yaw/Alpha) si su exceso supera a Pitch y Roll
    // Convención W3C verificada en teléfono real: girar a la izquierda (antihorario) incrementa α (+Δα);
    // girar a la derecha (horario) decrementa α (-Δα).
    if (excessYaw > 0 && excessYaw > excessPitch && excessYaw > excessRoll) {
      if (deltaYaw > 0) {
        const score = Math.min(1.0, absYaw / this.thresholds.activeYaw);
        return {
          commandName: "GIRAR_CARRO_IZQ",
          commandId: CONFIG.CATALOGO.GIRAR_CARRO_IZQ.id,
          isNeutral: false,
          deltaPitch,
          deltaRoll,
          deltaYaw,
          score: Number(score.toFixed(2)),
          reason: `Yaw azimutal izq: +${deltaYaw}°`
        };
      } else {
        const score = Math.min(1.0, absYaw / this.thresholds.activeYaw);
        return {
          commandName: "GIRAR_CARRO_DER",
          commandId: CONFIG.CATALOGO.GIRAR_CARRO_DER.id,
          isNeutral: false,
          deltaPitch,
          deltaRoll,
          deltaYaw,
          score: Number(score.toFixed(2)),
          reason: `Yaw azimutal der: ${deltaYaw}°`
        };
      }
    }

    // Marcha longitudinal (Pitch: AVANZAR / RETROCEDER) si domina sobre Roll y Yaw
    if (excessPitch > 0 && excessPitch >= excessRoll) {
      if (deltaPitch > 0) {
        // Inclinación hacia adelante
        const score = Math.min(1.0, absPitch / this.thresholds.activePitch);
        return {
          commandName: "AVANZAR",
          commandId: CONFIG.CATALOGO.AVANZAR.id,
          isNeutral: false,
          deltaPitch,
          deltaRoll,
          deltaYaw,
          score: Number(score.toFixed(2)),
          reason: `Pitch frontal: +${deltaPitch}°`
        };
      } else {
        // Inclinación hacia atrás
        const score = Math.min(1.0, absPitch / this.thresholds.activePitch);
        return {
          commandName: "RETROCEDER",
          commandId: CONFIG.CATALOGO.RETROCEDER.id,
          isNeutral: false,
          deltaPitch,
          deltaRoll,
          deltaYaw,
          score: Number(score.toFixed(2)),
          reason: `Pitch trasero: ${deltaPitch}°`
        };
      }
    }

    // Giro de orugas (Roll: GIRAR_IZQUIERDA / GIRAR_DERECHA)
    if (excessRoll > 0) {
      if (deltaRoll < 0) {
        // Inclinación a la izquierda
        const score = Math.min(1.0, absRoll / this.thresholds.activeRoll);
        return {
          commandName: "GIRAR_IZQUIERDA",
          commandId: CONFIG.CATALOGO.GIRAR_IZQUIERDA.id,
          isNeutral: false,
          deltaPitch,
          deltaRoll,
          deltaYaw,
          score: Number(score.toFixed(2)),
          reason: `Roll izquierdo: ${deltaRoll}°`
        };
      } else {
        // Inclinación a la derecha
        const score = Math.min(1.0, absRoll / this.thresholds.activeRoll);
        return {
          commandName: "GIRAR_DERECHA",
          commandId: CONFIG.CATALOGO.GIRAR_DERECHA.id,
          isNeutral: false,
          deltaPitch,
          deltaRoll,
          deltaYaw,
          score: Number(score.toFixed(2)),
          reason: `Roll derecho: +${deltaRoll}°`
        };
      }
    }

    return {
      commandName: "NEUTRAL",
      commandId: null,
      isNeutral: true,
      deltaPitch,
      deltaRoll,
      deltaYaw,
      score: 1.0,
      reason: "ZONA_NEUTRA"
    };
  }
}
