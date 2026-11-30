# Aplicación Web Móvil de Electrónica Sensorial para IoT (IMU-SENSOR-APP)
### Práctica 5.2 — Control Inercial por Teléfono Inteligente (DeviceOrientation y DeviceMotion)

[![Licencia](https://img.shields.io/badge/Licencia-MIT-green.svg)](LICENSE)
[![Estándar W3C](https://img.shields.io/badge/W3C-DeviceOrientation%20%26%20Motion-blue.svg)](https://www.w3.org/TR/orientation-event/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%7C%20AWS%20EC2-orange.svg)](https://vehiculo-iot-excavadora.duckdns.org/docs)
[![Amazon RDS](https://img.shields.io/badge/DB-Amazon%20RDS%20MySQL-yellow.svg)](https://vehiculo-iot-excavadora.duckdns.org)
[![WebSocket](https://img.shields.io/badge/WSS-RFC%206455-brightgreen.svg)](https://vehiculo-iot-excavadora.duckdns.org)
[![Pruebas Unitarias](https://img.shields.io/badge/Pruebas%20Unitarias-15%2F15%20Aprobadas-success.svg)](tests/)

---

## 1. Descripción del Proyecto

Aplicación web móvil modular e independiente diseñada para el control inercial de la **Excavadora IoT #1** utilizando la **Unidad de Medición Inercial (IMU)** integrada en smartphones (giroscopio y acelerómetro) mediante las especificaciones estándar **W3C DeviceOrientationEvent** y **DeviceMotionEvent**.

La aplicación opera sobre **HTTPS/WSS**, comunicándose de manera determinista con los endpoints atómicos de **FastAPI en AWS EC2** y la base de datos **Amazon RDS**, transmitiendo comandos al vehículo e incorporando mecanismos de seguridad industrial como **Hombre Muerto (Dead-Man Switch)**, paradas de emergencia prioritarias y filtrado de sacudidas de doble fase.

---

## 2. Contratos Reales de Red y Arquitectura de Datos

La aplicación se enlaza directamente a los servicios en la nube desarrollados en las prácticas previas:

| Parámetro | Valor de Producción | Protocolo / RFC |
|:---|:---|:---|
| **API Base URL** | `https://vehiculo-iot-excavadora.duckdns.org` | HTTPS / TLS 1.3 (AWS EC2) |
| **Canal WebSocket** | `wss://vehiculo-iot-excavadora.duckdns.org/ws/vehiculos/1` | WSS / RFC 6455 |
| **Documentación Swagger** | `https://vehiculo-iot-excavadora.duckdns.org/docs` | OpenAPI 3.0 |
| **ID de Vehículo** | `1` | Excavadora IoT #1 (Chasis Principal) |
| **Endpoint REST de Control** | `POST /vehiculos/1/movimiento` | Transacción atómica en RDS |
| **Diagnóstico de API** | `GET /` | Health check del servidor |
| **Diagnóstico de RDS** | `GET /vehiculos/1/estado` | Estado actual de conexión en base de datos |

### Esquema Atómico de Solicitud HTTP REST
```json
POST /vehiculos/1/movimiento
Content-Type: application/json

{
  "id_comando": 1,
  "origen": "APP-SENSORES-IOT"
}
```

### Esquema de Evento Broadcast por WebSocket
```json
{
  "tipo": "MOVIMIENTO_INDIVIDUAL",
  "id_vehiculo": 1,
  "id_comando": 1,
  "comando": "AVANZAR",
  "codigo": 1,
  "origen": "APP-SENSORES-IOT",
  "timestamp": "2026-11-30T23:45:00.000Z"
}
```

---

## 3. Matriz de Comandos y Cinemática Inercial (11 Comandos en RDS)

Todos los comandos están mapeados sin solapamiento hacia la IMU móvil:

| ID | Comando | Eje Sensorial | Regla Biomecánica / Umbral | Acción en Excavadora |
|:---:|:---|:---:|:---|:---|
| **1** | **AVANZAR** | Pitch (+β) | Inclinación hacia adelante $\Delta \beta > +10^\circ$ | Marcha de orugas adelante |
| **2** | **RETROCEDER** | Pitch (-β) | Inclinación hacia atrás $\Delta \beta < -10^\circ$ | Marcha de orugas reversa |
| **3** | **GIRAR_IZQUIERDA** | Roll (-γ) | Inclinación lateral izquierda $\Delta \gamma < -10^\circ$ | Giro de orugas a la izquierda |
| **4** | **GIRAR_DERECHA** | Roll (+γ) | Inclinación lateral derecha $\Delta \gamma > +10^\circ$ | Giro de orugas a la derecha |
| **5** | **SUBIR_BRAZO** | Aceleración (+Z) | Sacudida vertical ascendente $|a_z| > 5.0\,\text{m/s}^2$ | Elevar pluma del brazo |
| **6** | **BAJAR_BRAZO** | Aceleración (-Z) | Sacudida vertical descendente $|a_z| > 5.0\,\text{m/s}^2$ | Descender pluma del brazo |
| **7** | **GIRAR_CARRO_IZQ** | Yaw (-α) | Giro azimutal horizontal $\Delta \alpha < -15^\circ$ | Rotación de cabina a la izquierda |
| **8** | **GIRAR_CARRO_DER** | Yaw (+α) | Giro azimutal horizontal $\Delta \alpha > +15^\circ$ | Rotación de cabina a la derecha |
| **9** | **DETENER** | Global | Zona neutra, soltar hombre muerto o botón STOP | Parada de emergencia inmediata |
| **25**| **LUCES** | Pantalla | Botón táctil auxiliar en interfaz | Alternar faros LED frontales |
| **26**| **SONIDO** | Pantalla | Botón táctil auxiliar en interfaz | Alternar claxon / motor |

---

## 4. Arquitectura de Software y Principios SOLID

El código está estructurado en módulos **JavaScript ES6+ puros**, sin dependencias de frameworks:

```text
vehiculo-iot-sensores/
├── index.html                   # Interfaz móvil responsive con visualizador 3D y HUD
├── assets/
│   ├── css/
│   │   └── style.css            # Estilos glassmorphism, transformaciones 3D y dark theme
│   ├── js/
│   │   ├── config.js            # Contratos reales, endpoints, catálogo y umbrales (SRP)
│   │   ├── sensor-manager.js    # Permisos iOS/Android y listeners de DeviceOrientation/Motion
│   │   ├── orientation-engine.js# Motor matemático: Euler, diferencia circular y zona muerta
│   │   ├── shake-engine.js      # Motor matemático de sacudidas de 2 fases y cooldown
│   │   ├── command-controller.js# Máquina de estados, Hombre Muerto (Dead-Man) y STOP
│   │   ├── api-client.js        # Cliente HTTP REST con Fetch, AbortController y JWT
│   │   ├── ws-client.js         # Cliente WebSocket nativo con reconexión exponencial
│   │   ├── ui.js                # Renderizado del modelo 3D del teléfono, telemetría y consola
│   │   └── app.js               # Orquestador del ciclo de vida y eventos DOM
│   └── favicon.svg              # Icono vectorial inercial temático
├── tests/
│   ├── synthetic-sensor-data.js # Generador de fixtures deterministas
│   ├── sensor-engine.test.js    # Suite de 15 pruebas unitarias automatizadas
│   └── run-node.js              # Ejecutor para Node.js
├── vercel.json                  # Configuración de despliegue en la nube
└── package.json                 # Metadatos del proyecto y script de pruebas
```

---

## 5. Protocolos de Seguridad Industrial Implementados

1. **Estado Inicial Seguro:** Inicia en **`MODO: SIMULACIÓN LOCAL`** y **`DESARMADO`**. No transmite tráfico de red al abrirse.
2. **Hombre Muerto (*Dead-Man's Switch*):**  
   Requiere que el operador mantenga el pulgar presionado sobre el botón táctil dedicado en pantalla. Al soltar el dedo por cualquier motivo, el sistema se desarma de inmediato y emite una orden atómica de **`DETENER` (ID: 9)**.
3. **Watchdog de Visibilidad y Desenfoque:**  
   Si el usuario bloquea el teléfono, recibe una notificación emergente o cambia de pestaña (`visibilitychange` / `pagehide`), se desarma el sistema y se solicita STOP prioritario.
4. **Filtro de Diferencia Circular para Yaw ($\alpha$):**  
   Resuelve matemáticamente el salto $359^\circ \rightarrow 0^\circ$ evitando giros bruscos o falsas lecturas azimutales:
   $$\Delta \alpha = ((\alpha - \alpha_{\text{calibrado}} + 540) \pmod{360}) - 180$$
5. **Detector de Sacudida de Doble Fase con Cerrojo (*Cooldown 800 ms*):**  
   Exige una fase inicial de aceleración impulsiva ($|a_z| > 5\,\text{m/s}^2$) seguida de frenado en una ventana de $100-350\,\text{ms}$. Tras la confirmación, se activa un bloqueo temporal de $800\,\text{ms}$ para evitar que el rebote de la mano cuente como un segundo gesto accidental.

---

## 6. Compatibilidad Móvil (Android e iOS)

* **Android / Chrome / Edge:**  
  Las APIs `deviceorientation` y `devicemotion` operan de forma nativa siempre que la página se sirva bajo un contexto seguro **HTTPS** (como GitHub Pages o Vercel).
* **iOS / Safari (iPhone/iPad con iOS 13+):**  
  Apple exige que la solicitud de permisos se dispare estrictamente por un **gesto explícito de usuario** (clic en botón). `sensor-manager.js` invoca `DeviceOrientationEvent.requestPermission()` y `DeviceMotionEvent.requestPermission()` dentro del callback del botón *"Activar Sensores Inerciales"*.
* **Navegadores de Escritorio (Sin Sensores Físicos):**  
  La aplicación incluye un **Simulador Virtual de Sensores** integrado en un acordeón retráctil, permitiendo auditar el comportamiento inercial mediante controles deslizantes de Pitch, Roll, Yaw y botones de sacudida Z.

---

## 7. Ejecución de Pruebas Unitarias

La suite incluye 15 pruebas unitarias independientes de la red y del DOM:

```bash
node tests/run-node.js
```

### Resultado de la Batería:
```text
=== BATERÍA DE PRUEBAS UNITARIAS: ELECTRÓNICA SENSORIAL IoT (IMU 5.2) ===
[PASS] 1. Zona neutra en reposo absoluto genera comando NEUTRAL
[PASS] 2. Ruido inercial (Pitch: +6.2°, Roll: -7.1°) se absorbe en zona muerta como NEUTRAL
[PASS] 3. Inclinación frontal (Pitch: +22°) activa AVANZAR [ID: 1]
[PASS] 4. Inclinación trasera (Pitch: -24°) activa RETROCEDER [ID: 2]
[PASS] 5. Inclinación lateral izquierda (Roll: -25°) activa GIRAR_IZQUIERDA [ID: 3]
[PASS] 6. Inclinación lateral derecha (Roll: +25°) activa GIRAR_DERECHA [ID: 4]
[PASS] 7. Rotación azimutal izquierda (Yaw: Δα = -20°) activa GIRAR_CARRO_IZQ [ID: 7]
[PASS] 8. Rotación azimutal derecha (Yaw: Δα = +25°) activa GIRAR_CARRO_DER [ID: 8]
[PASS] 9. Cruce circular 359° a 2° calcula exactamente +3.0° (no -357°)
[PASS] 10. Cruce circular 2° a 358° calcula exactamente -4.0° (no +356°)
[PASS] 11. Calibración de cero relativo (100°, 15°, -10°) resulta en postura NEUTRAL con Δ=0°
[PASS] 12. Sacudida vertical ascendente (+Z impulso + frenado en 180 ms) activa SUBIR_BRAZO [ID: 5]
[PASS] 13. Sacudida vertical descendente (-Z impulso + frenado en 200 ms) activa BAJAR_BRAZO [ID: 6]
[PASS] 14. Cerrojo temporal (Cooldown 800 ms) rechaza rebotes inmediatos de aceleración
[PASS] 15. Entrada nula o sensores desconectados devuelven NEUTRAL seguro

Resumen: 15 / 15 pruebas aprobadas.
✓ Todos los motores inerciales validados deterministamente.
```

---

## 8. Guía de Integración Futura en CONTROL (Práctica 4.1)

Para integrar este módulo inercial en la aplicación de control principal sin duplicar código ni alterar los contratos existentes:
1. Copiar los archivos [orientation-engine.js](assets/js/orientation-engine.js), [shake-engine.js](assets/js/shake-engine.js) y [sensor-manager.js](assets/js/sensor-manager.js) a la carpeta de módulos de `CONTROL`.
2. Como los motores matemáticos son puros y desacoplados del DOM, basta con importar `OrientationEngine` y alimentar los resultados calculados directamente al `CommandController` ya existente en `CONTROL`.
3. Conectar la salida del botón de Hombre Muerto con el switch de habilitación general.

---

## 9. Autoría y Créditos
* **Autor:** Emanuel González Mayorga
* **Materia / Especialidad:** Residencia Profesional / Práctica 5.2 — Electrónica Sensorial para IoT
* **Tecnologías:** W3C DeviceOrientation, DeviceMotion, HTML5, CSS3 3D Transforms, Bootstrap 5, ES6+, FastAPI, AWS EC2, Amazon RDS MySQL.
