/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: assets/js/api-client.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Cliente HTTP REST robusto con AbortController, validación previa
 *              contra el catálogo de Amazon RDS y gestión segura de tokens JWT.
 * ============================================================================
 */

import { CONFIG } from "./config.js";

export class ApiClient {
  constructor(baseUrl = CONFIG.NETWORK.API_BASE_URL, defaultTimeout = CONFIG.NETWORK.TIMEOUT_MS) {
    this.baseUrl = baseUrl;
    this.defaultTimeout = defaultTimeout;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), options.timeout || this.defaultTimeout);

    // Inyección de token JWT si existe una sesión activa
    let authHeaders = {};
    if (typeof sessionStorage !== "undefined") {
      const token = sessionStorage.getItem("iot_auth_token");
      if (token) {
        authHeaders = { "Authorization": `Bearer ${token}` };
      }
    }

    const config = {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        ...authHeaders,
        ...(options.headers || {})
      }
    };

    try {
      const response = await fetch(url, config);
      clearTimeout(timeoutId);

      const isJson = (response.headers.get("content-type") || "").includes("application/json");
      const data = isJson ? await response.json() : await response.text();

      if (!response.ok) {
        const errorDetail = (typeof data === "object" && data.detail)
          ? data.detail
          : `Error HTTP ${response.status}: ${response.statusText}`;
        throw new Error(errorDetail);
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error.name === "AbortError") {
        throw new Error("Tiempo de espera agotado al conectar con el servidor AWS EC2.");
      }
      throw error;
    }
  }

  get(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: "GET" });
  }

  post(endpoint, body = {}, options = {}) {
    return this.request(endpoint, {
      ...options,
      method: "POST",
      body: JSON.stringify(body)
    });
  }

  // --- MÉTODOS DE OPERACIÓN REAL ---

  async checkHealth() {
    return await this.get(CONFIG.ENDPOINTS.HEALTH);
  }

  async checkRdsStatus(vehicleId = CONFIG.VEHICLE.DEFAULT_ID) {
    return await this.get(CONFIG.ENDPOINTS.ESTADO(vehicleId));
  }

  async getComandos(vehicleId = CONFIG.VEHICLE.DEFAULT_ID) {
    return await this.get(CONFIG.ENDPOINTS.COMANDOS(vehicleId));
  }

  async enviarMovimiento(idComando, origen = CONFIG.NETWORK.ORIGEN_TRANSMISION, vehicleId = CONFIG.VEHICLE.DEFAULT_ID) {
    const numId = Number(idComando);

    // Validación preventiva en cliente contra el catálogo real de Amazon RDS
    const existeEnCatalogo = Object.values(CONFIG.CATALOGO).some(c => c.id === numId);
    if (!existeEnCatalogo) {
      throw new Error(`Comando inválido (ID ${idComando}). No existe en el catálogo autorizado de Amazon RDS.`);
    }

    const payload = {
      id_comando: numId,
      origen: String(origen).substring(0, 30)
    };

    return await this.post(CONFIG.ENDPOINTS.MOVIMIENTO(vehicleId), payload);
  }

  async login(email, password) {
    const res = await this.post(CONFIG.ENDPOINTS.AUTH_LOGIN, { email, password });
    if (res && res.access_token && typeof sessionStorage !== "undefined") {
      sessionStorage.setItem("iot_auth_token", res.access_token);
      sessionStorage.setItem("iot_user", JSON.stringify(res.user));
    }
    return res;
  }
}
