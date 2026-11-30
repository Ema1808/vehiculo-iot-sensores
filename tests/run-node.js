/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: tests/run-node.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Ejecutor de pruebas automatizado para Node.js (ES Modules).
 * ============================================================================
 */

import { runSensorEngineTests } from "./sensor-engine.test.js";

console.log("=== BATERÍA DE PRUEBAS UNITARIAS: ELECTRÓNICA SENSORIAL IoT (IMU 5.2) ===");
const results = runSensorEngineTests();

let passedCount = 0;
results.forEach(r => {
  if (r.passed) {
    passedCount++;
    console.log(`[PASS] ${r.name}`);
  } else {
    console.error(`[FAIL] ${r.name} --> ${r.details}`);
  }
});

console.log(`\nResumen: ${passedCount} / ${results.length} pruebas aprobadas.`);

if (passedCount === results.length) {
  console.log("✓ Todos los motores inerciales validados deterministamente.");
  process.exit(0);
} else {
  console.error("✗ Se detectaron fallos en la batería de pruebas.");
  process.exit(1);
}
