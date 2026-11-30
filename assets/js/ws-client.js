/**
 * ============================================================================
 * PROYECTO: APLICACIÓN WEB DE ELECTRÓNICA SENSORIAL PARA IoT (IMU-SENSOR-APP)
 * ARCHIVO: assets/js/ws-client.js
 * AUTOR: Emanuel González Mayorga · 2026
 * DESCRIPCIÓN: Cliente WebSocket nativo con reconexión exponencial y correlación
 *              de eventos telemétricos broadcast de FastAPI.
 * ============================================================================
 */

import { CONFIG } from "./config.js";

export class WebSocketClient {
  constructor(url = CONFIG.NETWORK.WS_URL, options = {}) {
    this.url = url;
    this.ws = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = options.maxReconnectAttempts || CONFIG.NETWORK.WS_RECONNECT_MAX;
    this.baseDelayMs = options.baseDelayMs || CONFIG.NETWORK.WS_RECONNECT_BASE_DELAY_MS;

    // Callbacks
    this.onOpen = options.onOpen || null;
    this.onMessage = options.onMessage || null;
    this.onError = options.onError || null;
    this.onClose = options.onClose || null;
    this.onStatusChange = options.onStatusChange || null;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this._notifyStatus("CONNECTING");

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = (evt) => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this._notifyStatus("OPEN");
        if (typeof this.onOpen === "function") this.onOpen(evt);
      };

      this.ws.onmessage = (evt) => {
        let parsed = null;
        try {
          parsed = JSON.parse(evt.data);
        } catch {
          parsed = { tipo: "RAW_TEXT", data: evt.data };
        }

        if (typeof this.onMessage === "function") {
          this.onMessage(parsed, evt);
        }
      };

      this.ws.onerror = (err) => {
        this._notifyStatus("ERROR");
        if (typeof this.onError === "function") this.onError(err);
      };

      this.ws.onclose = (evt) => {
        this.isConnected = false;
        this._notifyStatus("CLOSED");
        if (typeof this.onClose === "function") this.onClose(evt);

        // Intento de reconexión con retroceso exponencial
        this._scheduleReconnect();
      };
    } catch (err) {
      this._notifyStatus("ERROR");
      if (typeof this.onError === "function") this.onError(err);
      this._scheduleReconnect();
    }
  }

  disconnect() {
    this.reconnectAttempts = this.maxReconnectAttempts; // Evita reintentos programados
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this._notifyStatus("CLOSED");
  }

  _scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this._notifyStatus("FAILED");
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(30000, this.baseDelayMs * Math.pow(1.5, this.reconnectAttempts - 1));

    setTimeout(() => {
      if (!this.isConnected) {
        this.connect();
      }
    }, delay);
  }

  _notifyStatus(status) {
    if (typeof this.onStatusChange === "function") {
      this.onStatusChange({ status, isConnected: this.isConnected, attempts: this.reconnectAttempts });
    }
  }
}
