/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: tests/synthetic-sensor-data.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Generador determinista de fixtures de orientación y movimiento
 *              para pruebas unitarias automatizadas.
 * ============================================================================
 */

export class SyntheticSensorData {
  static createNeutralOrientation() {
    return { alpha: 0.0, beta: 0.0, gamma: 0.0, absolute: false, timestamp: 1000 };
  }

  static createNoisyNeutral() {
    return { alpha: 5.0, beta: 6.2, gamma: -7.1, absolute: false, timestamp: 1000 };
  }

  static createForwardPitch(pitchDeg = 22.0) {
    return { alpha: 0.0, beta: pitchDeg, gamma: 2.0, absolute: false, timestamp: 1000 };
  }

  static createBackwardPitch(pitchDeg = -24.0) {
    return { alpha: 0.0, beta: pitchDeg, gamma: -1.0, absolute: false, timestamp: 1000 };
  }

  static createLeftRoll(rollDeg = -25.0) {
    return { alpha: 0.0, beta: 3.0, gamma: rollDeg, absolute: false, timestamp: 1000 };
  }

  static createRightRoll(rollDeg = 25.0) {
    return { alpha: 0.0, beta: -2.0, gamma: rollDeg, absolute: false, timestamp: 1000 };
  }

  static createLeftYaw(yawDeg = 25.0) { // +25° antihorario W3C (giro a la izquierda)
    return { alpha: yawDeg, beta: 2.0, gamma: 0.0, absolute: false, timestamp: 1000 };
  }

  static createRightYaw(yawDeg = 340.0) { // -20° horario W3C (giro a la derecha)
    return { alpha: yawDeg, beta: -1.0, gamma: 0.0, absolute: false, timestamp: 1000 };
  }

  static createShakeUpSequence(startTime = 1000) {
    return [
      { ax: 0.1, ay: 0.2, az: 1.0, timestamp: startTime },
      { ax: 0.2, ay: 0.1, az: 7.8, timestamp: startTime + 80 },   // Fase 1: Impulso ascendente
      { ax: 0.1, ay: -0.1, az: -3.2, timestamp: startTime + 180 }, // Fase 2: Frenado / Inversión
      { ax: 0.0, ay: 0.0, az: 0.2, timestamp: startTime + 350 }   // Reposo
    ];
  }

  static createShakeDownSequence(startTime = 1000) {
    return [
      { ax: 0.1, ay: 0.2, az: -0.5, timestamp: startTime },
      { ax: 0.2, ay: 0.1, az: -8.2, timestamp: startTime + 90 },  // Fase 1: Impulso descendente
      { ax: 0.1, ay: -0.1, az: 3.5, timestamp: startTime + 200 },  // Fase 2: Frenado / Inversión
      { ax: 0.0, ay: 0.0, az: -0.1, timestamp: startTime + 380 }  // Reposo
    ];
  }
}
