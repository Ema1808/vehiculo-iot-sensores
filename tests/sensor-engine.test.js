/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: tests/sensor-engine.test.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Suite completa de pruebas unitarias para OrientationEngine y ShakeEngine.
 *              Valida zona muerta, cruces circulares 0°/360°, sacudidas de dos fases
 *              y cerrojos de enfriamiento inercial.
 * ============================================================================
 */

import { OrientationEngine } from "../assets/js/orientation-engine.js";
import { ShakeEngine } from "../assets/js/shake-engine.js";
import { CommandController } from "../assets/js/command-controller.js";
import { SyntheticSensorData } from "./synthetic-sensor-data.js";
import { CONFIG } from "../assets/js/config.js";

export function runSensorEngineTests() {
  const orientation = new OrientationEngine();
  const shake = new ShakeEngine();
  const results = [];

  function assert(name, condition, details = "") {
    results.push({
      name,
      passed: Boolean(condition),
      details: details || (condition ? "Aserción aprobada" : "Fallo de aserción")
    });
  }

  // --- PRUEBA 1: Zona neutra en reposo ---
  {
    orientation.resetCalibration();
    const data = SyntheticSensorData.createNeutralOrientation();
    const res = orientation.processOrientation(data);
    assert(
      "1. Zona neutra en reposo absoluto genera comando NEUTRAL",
      res.commandName === "NEUTRAL" && res.isNeutral === true,
      `Esperado NEUTRAL, obtenido: ${res.commandName}`
    );
  }

  // --- PRUEBA 2: Ruido inercial dentro de zona muerta (< 10°) ---
  {
    const noisy = SyntheticSensorData.createNoisyNeutral();
    const res = orientation.processOrientation(noisy);
    assert(
      "2. Ruido inercial (Pitch: +6.2°, Roll: -7.1°) se absorbe en zona muerta como NEUTRAL",
      res.commandName === "NEUTRAL" && res.isNeutral === true,
      `Esperado NEUTRAL, obtenido: ${res.commandName} (${res.reason})`
    );
  }

  // --- PRUEBA 3: Inclinación frontal activa AVANZAR ---
  {
    const forward = SyntheticSensorData.createForwardPitch(22.0);
    const res = orientation.processOrientation(forward);
    assert(
      "3. Inclinación frontal (Pitch: +22°) activa AVANZAR [ID: 1]",
      res.commandName === "AVANZAR" && res.commandId === CONFIG.CATALOGO.AVANZAR.id,
      `Esperado AVANZAR(1), obtenido: ${res.commandName}(${res.commandId})`
    );
  }

  // --- PRUEBA 4: Inclinación trasera activa RETROCEDER ---
  {
    const backward = SyntheticSensorData.createBackwardPitch(-24.0);
    const res = orientation.processOrientation(backward);
    assert(
      "4. Inclinación trasera (Pitch: -24°) activa RETROCEDER [ID: 2]",
      res.commandName === "RETROCEDER" && res.commandId === CONFIG.CATALOGO.RETROCEDER.id,
      `Esperado RETROCEDER(2), obtenido: ${res.commandName}(${res.commandId})`
    );
  }

  // --- PRUEBA 5: Inclinación lateral izquierda activa GIRAR_IZQUIERDA ---
  {
    const left = SyntheticSensorData.createLeftRoll(-25.0);
    const res = orientation.processOrientation(left);
    assert(
      "5. Inclinación lateral izquierda (Roll: -25°) activa GIRAR_IZQUIERDA [ID: 3]",
      res.commandName === "GIRAR_IZQUIERDA" && res.commandId === CONFIG.CATALOGO.GIRAR_IZQUIERDA.id,
      `Esperado GIRAR_IZQUIERDA(3), obtenido: ${res.commandName}(${res.commandId})`
    );
  }

  // --- PRUEBA 6: Inclinación lateral derecha activa GIRAR_DERECHA ---
  {
    const right = SyntheticSensorData.createRightRoll(25.0);
    const res = orientation.processOrientation(right);
    assert(
      "6. Inclinación lateral derecha (Roll: +25°) activa GIRAR_DERECHA [ID: 4]",
      res.commandName === "GIRAR_DERECHA" && res.commandId === CONFIG.CATALOGO.GIRAR_DERECHA.id,
      `Esperado GIRAR_DERECHA(4), obtenido: ${res.commandName}(${res.commandId})`
    );
  }

  // --- PRUEBA 7: Rotación azimutal izquierda activa GIRAR_CARRO_IZQ ---
  {
    const leftYaw = SyntheticSensorData.createLeftYaw(25.0); // Δα = +25° antihorario W3C (> +15°)
    const res = orientation.processOrientation(leftYaw);
    assert(
      "7. Rotación azimutal izquierda (Yaw W3C: Δα = +25°) activa GIRAR_CARRO_IZQ [ID: 7]",
      res.commandName === "GIRAR_CARRO_IZQ" && res.commandId === CONFIG.CATALOGO.GIRAR_CARRO_IZQ.id,
      `Esperado GIRAR_CARRO_IZQ(7), obtenido: ${res.commandName}(${res.commandId})`
    );
  }

  // --- PRUEBA 8: Rotación azimutal derecha activa GIRAR_CARRO_DER ---
  {
    const rightYaw = SyntheticSensorData.createRightYaw(340.0); // Δα = -20° horario W3C (< -15°)
    const res = orientation.processOrientation(rightYaw);
    assert(
      "8. Rotación azimutal derecha (Yaw W3C: Δα = -20°) activa GIRAR_CARRO_DER [ID: 8]",
      res.commandName === "GIRAR_CARRO_DER" && res.commandId === CONFIG.CATALOGO.GIRAR_CARRO_DER.id,
      `Esperado GIRAR_CARRO_DER(8), obtenido: ${res.commandName}(${res.commandId})`
    );
  }

  // --- PRUEBA 9: Diferencia circular en cruce 359° -> 2° (+3°) ---
  {
    const diff = OrientationEngine.computeCircularDifference(2.0, 359.0);
    assert(
      "9. Cruce circular 359° a 2° calcula exactamente +3.0° (no -357°)",
      diff === 3.0,
      `Esperado +3.0°, obtenido: ${diff}°`
    );
  }

  // --- PRUEBA 10: Diferencia circular en cruce 2° -> 358° (-4°) ---
  {
    const diff = OrientationEngine.computeCircularDifference(358.0, 2.0);
    assert(
      "10. Cruce circular 2° a 358° calcula exactamente -4.0° (no +356°)",
      diff === -4.0,
      `Esperado -4.0°, obtenido: ${diff}°`
    );
  }

  // --- PRUEBA 11: Calibración de cero relativo ---
  {
    orientation.calibrate(100.0, 15.0, -10.0);
    const atCalibratedPos = { alpha: 100.0, beta: 15.0, gamma: -10.0, timestamp: 1000 };
    const res = orientation.processOrientation(atCalibratedPos);
    assert(
      "11. Calibración de cero relativo (100°, 15°, -10°) resulta en postura NEUTRAL con Δ=0°",
      res.commandName === "NEUTRAL" && res.deltaPitch === 0 && res.deltaRoll === 0 && res.deltaYaw === 0,
      `Deltas obtenidos: P:${res.deltaPitch}°, R:${res.deltaRoll}°, Y:${res.deltaYaw}°`
    );
    orientation.resetCalibration();
  }

  // --- PRUEBA 12: Sacudida vertical Z hacia arriba activa SUBIR_BRAZO ---
  {
    shake.reset();
    const seq = SyntheticSensorData.createShakeUpSequence(1000);
    let shakeConfirmed = null;
    for (const sample of seq) {
      const res = shake.processMotion(sample, sample.timestamp);
      if (res) shakeConfirmed = res;
    }
    assert(
      "12. Sacudida vertical ascendente (+Z impulso + frenado en 180 ms) activa SUBIR_BRAZO [ID: 5]",
      shakeConfirmed !== null && shakeConfirmed.commandName === "SUBIR_BRAZO" && shakeConfirmed.commandId === CONFIG.CATALOGO.SUBIR_BRAZO.id,
      `Esperado SUBIR_BRAZO(5), obtenido: ${shakeConfirmed?.commandName}(${shakeConfirmed?.commandId})`
    );
  }

  // --- PRUEBA 13: Sacudida vertical Z hacia abajo activa BAJAR_BRAZO ---
  {
    shake.reset();
    const seq = SyntheticSensorData.createShakeDownSequence(5000); // timestamp posterior al cooldown
    let shakeConfirmed = null;
    for (const sample of seq) {
      const res = shake.processMotion(sample, sample.timestamp);
      if (res) shakeConfirmed = res;
    }
    assert(
      "13. Sacudida vertical descendente (-Z impulso + frenado en 200 ms) activa BAJAR_BRAZO [ID: 6]",
      shakeConfirmed !== null && shakeConfirmed.commandName === "BAJAR_BRAZO" && shakeConfirmed.commandId === CONFIG.CATALOGO.BAJAR_BRAZO.id,
      `Esperado BAJAR_BRAZO(6), obtenido: ${shakeConfirmed?.commandName}(${shakeConfirmed?.commandId})`
    );
  }

  // --- PRUEBA 14: Cerrojo temporal / Cooldown evita doble conteo ---
  {
    // Inmediatamente después de la sacudida previa (5200 ms), enviamos otro pico a los 5400 ms (< 800 ms cooldown)
    const rebote = { ax: 0, ay: 0, az: 9.0, timestamp: 5400 };
    const resRebote = shake.processMotion(rebote, 5400);
    assert(
      "14. Cerrojo temporal (Cooldown 800 ms) rechaza rebotes inmediatos de aceleración",
      resRebote === null && shake.state === "COOLDOWN",
      `Estado: ${shake.state}, resultado rebote: ${resRebote}`
    );
  }

  // --- PRUEBA 15: Entrada nula devuelve estado seguro NEUTRAL ---
  {
    const resNull = orientation.processOrientation(null);
    assert(
      "15. Entrada nula o sensores desconectados devuelven NEUTRAL seguro",
      resNull.commandName === "NEUTRAL" && resNull.isNeutral === true,
      `Resultado con entrada nula: ${resNull.commandName}`
    );
  }

  // --- PRUEBA 16: Gatillo Hombre Muerto en neutro arma automáticamente y transmite AVANZAR ---
  {
    const dispatched = [];
    const mockApi = {
      enviarMovimiento: async (id) => {
        dispatched.push(id);
        return { ok: true };
      }
    };
    const ctrl = new CommandController(mockApi, null, { isLocalSimulation: false });
    ctrl.updateOrientationInput({ commandName: "NEUTRAL", commandId: null, isNeutral: true }, 1000);
    ctrl.setDeadManPressed(true);
    const armedOk = ctrl.isArmed === true;
    ctrl.updateOrientationInput({ commandName: "AVANZAR", commandId: 1, isNeutral: false }, 1100);
    ctrl.updateOrientationInput({ commandName: "AVANZAR", commandId: 1, isNeutral: false }, 1400);
    assert(
      "16. Hombre Muerto en postura neutra arma automáticamente y despacha AVANZAR [ID: 1]",
      armedOk && dispatched.length === 1 && dispatched[0] === 1,
      `Armado: ${armedOk}, enviados: [${dispatched.join(", ")}]`
    );
  }

  // --- PRUEBA 17: Regresar a zona neutra y soltar Hombre Muerto envía DETENER [ID: 9] ---
  {
    const dispatched = [];
    const mockApi = {
      enviarMovimiento: async (id) => {
        dispatched.push(id);
        return { ok: true };
      }
    };
    const ctrl = new CommandController(mockApi, null, { isLocalSimulation: false });
    ctrl.setDeadManPressed(true);
    ctrl.updateOrientationInput({ commandName: "RETROCEDER", commandId: 2, isNeutral: false }, 2000);
    ctrl.updateOrientationInput({ commandName: "RETROCEDER", commandId: 2, isNeutral: false }, 2300);
    // Regresar a neutro -> debe enviar DETENER (9) una vez
    ctrl.updateOrientationInput({ commandName: "NEUTRAL", commandId: null, isNeutral: true }, 2500);
    // Soltar hombre muerto -> desarma
    ctrl.setDeadManPressed(false);
    assert(
      "17. Retorno a zona neutra emite DETENER [ID: 9] y soltar gatillo desarma el controlador",
      dispatched[0] === 2 && dispatched[1] === 9 && ctrl.isArmed === false,
      `Enviados: [${dispatched.join(", ")}], isArmed: ${ctrl.isArmed}`
    );
  }

  // --- PRUEBA 18: Presionar Hombre Muerto inclinado exige neutro antes de armar ---
  {
    const mockApi = { enviarMovimiento: async () => ({ ok: true }) };
    const ctrl = new CommandController(mockApi, null, { isLocalSimulation: false });
    ctrl.updateOrientationInput({ commandName: "AVANZAR", commandId: 1, isNeutral: false }, 3000);
    ctrl.setDeadManPressed(true);
    const blockedTilted = ctrl.isArmed === false && ctrl.waitingForNeutralToArm === true;
    ctrl.updateOrientationInput({ commandName: "NEUTRAL", commandId: null, isNeutral: true }, 3100);
    const armedAfterNeutral = ctrl.isArmed === true && ctrl.waitingForNeutralToArm === false;
    assert(
      "18. Gatillo presionado fuera de neutro bloquea armado hasta nivelar el teléfono",
      blockedTilted && armedAfterNeutral,
      `Bloqueado inclinado: ${blockedTilted}, armado al nivelar: ${armedAfterNeutral}`
    );
  }

  // --- PRUEBA 19: Giro azimutal dominante (Yaw W3C -35° = 325°) vence a ligera deriva manual en Pitch/Roll (+12°/+11°) ---
  {
    orientation.resetCalibration();
    const mixedYaw = { alpha: 325.0, beta: 12.0, gamma: 11.0, timestamp: 4000 };
    const res = orientation.processOrientation(mixedYaw);
    assert(
      "19. Giro azimutal dominante (Yaw W3C: -35°) activa GIRAR_CARRO_DER [ID: 8] pese a ligera deriva en Pitch/Roll",
      res.commandName === "GIRAR_CARRO_DER" && res.commandId === CONFIG.CATALOGO.GIRAR_CARRO_DER.id,
      `Esperado GIRAR_CARRO_DER(8), obtenido: ${res.commandName}(${res.commandId})`
    );
  }

  return results;
}
