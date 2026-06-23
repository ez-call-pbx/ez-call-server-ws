const Cache = require('../libs/Cache');
const moment = require('moment');

class EventController {
  // Propriedades privadas
  #currentEvent = null;
  #currentPause = null;
  #lastEventStatus = null;

  // Constantes
  static DEFAULT_INTERVAL = 30000;
  static MIN_INTERVAL = 1000;
  static CACHE_KEYS = {
    PAUSE: 'app:Pause:active:',
    PROJECT: 'app:Project:active:',
    LOGIN: 'app:Event:Agent:login:',
    PAUSE_EVENT: 'app:Event:Agent:pause:',
    LOGIN_LOCKED: 'app:Event:Agent:login-locked:',
    LAST_CALL: 'app:Call:Extension:',
  };

  constructor(event) {
    if (!event) {
      throw new Error('Evento é obrigatório');
    }
    this.extension = event.extension;
    //armazena o evento atual
    this.#currentEvent = event;
  }

  /**
   * Busca informações da pausa
   * @param {string} id
   * @returns {Promise<Object>}
   */
  async getPauseInfo(id) {
    try {
      const data = await this.#getCacheData(EventController.CACHE_KEYS.PAUSE + id);
      return data;
    } catch (error) {
      this.#handleError('Erro ao buscar informações da pausa:', error);
      return null;
    }
  }

  /**
   * Busca informações do login do agente
   * @returns {Promise<Object>}
   */
  async getAgentLogin() {
    return this.#getCacheData(EventController.CACHE_KEYS.LOGIN + this.extension);
  }

  /**
   * Busca informações da pausa do agente
   * @returns {Promise<Object>}
   */
  async getAgentPause() {
    return this.#getCacheData(EventController.CACHE_KEYS.PAUSE_EVENT + this.extension);
  }

  /**
   * Verifica se o login do agente está bloqueado
   * @returns {Promise<boolean>}
   */
  async getEventPause() {
    return this.#getCacheData(EventController.CACHE_KEYS.PAUSE_EVENT + this.extension);
  }

  /**
   * Verifica se o login do agente está bloqueado
   * @returns {Promise<boolean>}
   */
  async checkLockedLogin() {
    try {
      const data = await this.#getCacheData(EventController.CACHE_KEYS.LOGIN_LOCKED + this.extension);
      return !!data;
    } catch (error) {
      this.#handleError('Erro ao verificar login bloqueado:', error);
      return false;
    }
  }

  /**
   * Busca informações do último chamado
   * @returns {Promise<Object>}
   */
  async getLastCall() {
    return this.#getCacheData(EventController.CACHE_KEYS.LAST_CALL + this.extension + ':last-call');
  }

  async #getCacheData(key, retryCount = 3) {
    try {
      return await Cache.get(key);
    } catch (error) {
      if (retryCount > 0) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return this.#getCacheData(key, retryCount - 1);
      }
      throw error;
    }
  }

  /**
   * Manipula erros
   * @param {*} message
   * @param {*} error
   */
  #handleError(message, error) {
    console.error(message, error);
  }

  /**
   * Calcula o status do evento
   * @param {Object} event
   */
  async getEventStatus() {
    const event = this.#currentEvent;
    const pause = this.#currentPause ?? (await this.getPauseInfo(this.#currentEvent.pause_id));
    if (!pause) throw new Error('Pausa não encontrada');
    const isValidated = event.validated;

    const isLogin = pause.isLogin === '1';
    const isProductive = event.type === 'PRODUTIVO';

    const pauseLimit = parseInt(pause.limit || 0);
    const pauseTolerance = parseInt(pause.tolerance || 0);
    const totalLimit = pauseLimit + pauseTolerance; // Limite total de 15 minutos

    let delay = 0;
    const now = moment().unix();
    const start = moment(event.start).unix();
    const duration = now - start;

    if (!isValidated) {
      // 1. Cálculo de atraso no login
      if (isLogin) {
        const entry = event.entry_time ? moment(event.entry_time).unix() : start;
        if (start > entry) {
          delay = start - entry;
        }

        // Verifica se o atraso excede os limites
        if (delay > pauseLimit) {
          event.status = 'LATE';
        }

        if (delay > totalLimit) {
          event.status = 'LOCKED';
        }
      } else {
        // 2. Cálculo de atraso na pausa (não produtiva)
        if (duration > pauseLimit) {
          delay = duration - pauseLimit;
        }

        if (duration >= pauseLimit) {
          event.status = 'LATE';
        }

        if (!isProductive && duration >= totalLimit) {
          event.status = 'LOCKED';
        }
      }
    }

    // 3. Retorno dos dados do evento
    const data = {
      id: event.id || '', //id do evento
      start: event.start || '', //data de inicio do evento
      projectId: event.project_id || '', //id do projeto
      extension: event.extension || '', //ramal do agente
      agentId: event.agent_id || '', //id do agente
      pauseId: pause.id || '', //id da pausa
      name: pause.name || '', //nome da pausa
      status: event.status || '', //status do evento
      isLogin: isLogin, //se o evento é login
      validated: isValidated, //se o evento foi validado (AJUDA A DEBUGAR)
      isProductive: isProductive, //se o evento é produtivo
      delay: delay, //tempo em atraso apos o tempo limite
      eventTime: duration, //tempo em que o agente esta no evento atual
      eventLate: pauseLimit, //tempo limite para atraso (sem tolerancia)
      eventLimit: totalLimit, //tempo total do evento (limite+tolerancia)
    };

    return data;
  }
}

module.exports = EventController;
