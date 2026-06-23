const express = require('express');
const cors = require('cors');
const WebSocket = require('ws');
const Bull = require('bull');
const { createClient } = require('redis');
const PHPUnserialize = require('php-unserialize');

const log = require('./helpers/logger');
const Cache = require('./libs/Cache');
const serverConfig = require('./config/server');
const redisConfig = require('./config/redis');
const EventController = require('./controllers/EventController');

/**
 * App Configuration start
 */

// Função de estratégia de reconexão
function reconnectStrategy(retries) {
  log.warn(`Tentativa de reconexão #${retries}...`);
  // Tempo de espera entre reconexões (em milissegundos)
  const delay = Math.min(retries * 1000, 300000); // Incrementa o tempo de espera até um máximo de 5 minutos (300000 ms)
  return delay;
}

/**
 * Retorna Agentes Logados
 */
async function getLoggedEventsFromCache() {
  return await Cache.dataKeys('app:Event:Agent:login:*');
}

/**
 * Carregar Agentes Pausados
 */
async function getPausedEventsFromCache() {
  return await Cache.dataKeys('app:Event:Agent:pause:*');
}

/**
 * Retorna o login do agente
 * @param {string} extension
 * @returns
 */
async function getAgentLoginFromCache(extension) {
  return await Cache.get(`app:Event:Agent:login:${extension}`);
}

/**
 * Retorna os ramais que solicitaram desbloqueio
 * @returns
 */
async function getUnlockedRequestsFromCache() {
  return await Cache.dataKeysIndex('app:Event:Agent:unlock-request:*');
}

class Server {
  constructor() {
    this.app = express();
    this.setupExpress();
    this.setupWebSocket();
    this.setupGracefulShutdown();
    this.eventStatus = new Map();
  }

  /**
   * Inicia um evento de login
   * @param {object} event
   * @returns
   */
  startAgentLogin(event) {
    this.addEventController(event)
      .then((eventStatus) => {
        log.info('Agente logado: ', eventStatus);
      })
      .catch((error) => {
        log.error('Erro ao iniciar login do agente:', error);
      });
  }

  /**
   * Inicia um evento de pausa
   * @param {object} event
   * @returns
   */
  startAgentEvent(event) {
    //adiciona evento ao EventController se apenas nao for validado
    this.addEventController(event)
      .then((eventStatus) => {
        log.info('Agente pausado: ', eventStatus);
      })
      .catch((error) => {
        log.error('Erro ao iniciar evento do agente:', error);
      });
  }

  /**
   * Conecta ao Redis e configura as filas
   * @returns {Promise<void>}
   */
  async connectRedis() {
    try {
      await redisClient.connect();
      await subscriber.connect();
      await this.setupRedisQueues();
      await this.loadInitialState();
    } catch (err) {
      log.error('Erro ao conectar no Redis: ', err);
    }
  }

  /**
   * Configura as filas do Redis
   * @returns {Promise<void>}
   */
  async setupRedisQueues() {
    this.notificacaoQueue = new Bull('notificacaoQueue', {
      redis: {
        host: redisConfig.host,
        username: redisConfig.username,
        password: redisConfig.password,
        port: redisConfig.port,
      },
    });

    await this.setupQueueProcessor();
  }

  /**
   * Configura o processador da fila de notificações
   */
  async setupQueueProcessor() {
    await this.notificacaoQueue.empty();
    // Processa as tarefas da fila
    this.notificacaoQueue.process(async (job) => {
      const { extension, status } = job.data;

      log.debug('Processando notificação [', extension, '] [', status, ']');

      if (status === 'LOCKED_REPEAT') {
        // Envia a notificação de LOCKED
        this.enviarNotificacao(extension, 'LOCKED');
      } else {
        // Envia a notificação normalmente
        this.enviarNotificacao(extension, status);

        if (status === 'LOCKED') {
          // Após enviar a notificação de LOCKED, agendar repetições a cada 30 segundos
          await this.agendarNotificacaoLockedRepetitiva(extension);
        }
      }
    });
  }

  /**
   * Carrega o estado inicial dos agentes logados e pausados
   * @returns {Promise<void>}
   */
  async loadInitialState() {
    const [logins, pauses, unlockRequests] = await Promise.all([
      getLoggedEventsFromCache(),
      getPausedEventsFromCache(),
      getUnlockedRequestsFromCache(),
    ]);

    const loginPromises = logins.map((login) => this.startAgentLogin(login));
    const pausePromises = pauses.map((pause) => this.startAgentEvent(pause));
    const unlockPromises = unlockRequests.map((unlockRequest) => {
      log.debug('Unlock Request: ', unlockRequest);
      const message = {
        subject: 'unlock-request',
        content: unlockRequest,
      };
      return this.sendBroadcastMessage(message);
    });

    await Promise.all([...loginPromises, ...pausePromises, ...unlockPromises]);

    log.debug('Agentes logados e pausados carregados');
  }

  /**
   * Adiciona o EventController da extensão
   * @param {object} event
   * @returns
   */
  async addEventController(event, isUpdate = false) {
    const { extension, alias, validated } = event;
    //remove a verificacao de evento para o ramal caso exista;
    this.removeEventController(extension);
    log.debug((isUpdate ? 'Atualiza' : 'Adiciona') + ` evento [${alias}] para [${extension}]`);

    const agentEvent = new EventController(event);
    const eventStatus = await agentEvent.getEventStatus();
    this.eventStatus.set(extension, agentEvent);

    //so agenda se o evento for valido
    if (validated) {
      return eventStatus;
    }

    this.agendarNotificacoes(eventStatus)
      .then(() => {
        log.debug('Notificações agendadas para: ', extension);
      })
      .catch((err) => {
        log.error('Erro ao agendar notificações para: ', extension, err);
      });

    return eventStatus;
  }

  /**
   * Atualiza o EventController da extensão
   * @param {object} event
   * @returns {Promise<object>}
   */
  async updateEventController(event) {
    log.debug('Atualiza evento para: ', event.extension);
    return this.addEventController(event, true);
  }

  /**
   * Remove o EventController da extensão
   * @param {string} extension
   * @returns
   */
  removeEventController(extension) {
    if (this.eventStatus.has(extension)) {
      log.debug('Remove status do evento para: ', extension);
      this.eventStatus.delete(extension);
    }
  }

  /**
   * Remove todas as notificações agendadas para a extensão.
   * @param {string} extension - Identificador do ramal.
   */
  async removerTodasNotificacoesDoRamal(extension) {
    await this.removerNotificacaoLate(extension);
    await this.removerNotificacaoLock(extension);
    await this.removerNotificacaoLockedRepetitiva(extension);
  }

  /**
   * Envia uma mensagem para a extensão.
   * @param {*} message
   * @returns {Promise<object>} Mensagem enviada
   */
  sendBroadcastMessage(message) {
    return new Promise((resolve, reject) => {
      publishEventStatus(message.content || {});

      this.wss.clients.forEach((client) => {
        client.send(JSON.stringify(message), (err) => {
          if (err) {
            log.error('Erro ao enviar mensagem para cliente WebSocket:', err);
            reject(err);
            return;
          }
          resolve(message);
          return;
        });
      });
    });
  }

  /**
   * Envia uma mensagem para o cliente.
   * @param {*} client
   * @param {*} message
   * @returns {Promise<object>} Mensagem enviada
   */
  sendMessage(client, message) {
    return new Promise((resolve, reject) => {
      client.send(JSON.stringify(message), (err) => {
        if (err) {
          log.error('Erro ao enviar mensagem para cliente WebSocket:', err);
          reject(err);
          return;
        }
        // log('Mensagem enviada para cliente WebSocket:', message);
        resolve(message);
      });
    });
  }

  /**
   * Envia uma mensagem para o cliente.
   * @param {*} client
   */
  onClientConnect(client) {
    this.eventStatus.forEach((eventController) => {
      eventController
        .getEventStatus()
        .then((eventStatus) => {
          const message = {
            subject: 'event-status',
            content: eventStatus,
          };
          client.send(JSON.stringify(message));
        })
        .catch((err) => {
          log.error('Erro ao enviar status do evento:', err);
        });
    });
  }

  /**
   * Envia a notificação via WebSocket para o ramal especificado.
   * @param {string} extension - Identificador do ramal.
   * @returns {<Promise>}
   */
  enviarNotificacao(extension) {
    return new Promise((resolve, reject) => {
      if (!this.eventStatus.has(extension)) {
        return reject('Evento não encontrado');
      }
      const eventInstance = this.eventStatus.get(extension);

      eventInstance
        .getEventStatus()
        .then((eventStatus) => {
          const message = {
            subject: 'event-status',
            content: eventStatus,
          };
          log.debug('Enviando notificação:', message);
          this.sendBroadcastMessage(message).then(resolve).catch(reject);
        })
        .catch(reject);
    });
  }

  /**
   * Agenda as notificações de LATE e LOCKED com base no estado atual da pausa.
   * @param {object} pausa - Objeto contendo os dados da pausa.
   */
  async agendarNotificacoes(pausa) {
    const extension = pausa.extension;
    const status = pausa.status;

    // Remover agendamentos existentes
    await this.removerTodasNotificacoesDoRamal(extension);

    const eventTimeMs = pausa.eventTime * 1000; // Tempo total no evento em ms
    const eventLateMs = pausa.eventLate * 1000; // Tempo para LATE em ms
    const eventLimitMs = pausa.eventLimit * 1000; // Tempo para LOCKED em ms

    // Cálculo dos delays
    const lateDelay = eventLateMs - eventTimeMs;
    const lockDelay = eventLimitMs - eventTimeMs;

    // Garantir que os delays não sejam negativos
    const adjustedLateDelay = lateDelay > 0 ? lateDelay : 0;
    const adjustedLockDelay = lockDelay > 0 ? lockDelay : 0;

    if (status === 'ABERTO') {
      // Agendar notificação de LATE
      if (lateDelay >= 0) {
        log.debug(`Agendando notificação de [LATE] para a extension ${extension} em ${adjustedLateDelay}ms.`);
        await this.notificacaoQueue.add(
          { extension, status: 'LATE' },
          {
            delay: adjustedLateDelay,
            jobId: `late_${extension}`,
            removeOnComplete: true,
            removeOnFail: true,
          }
        );
      } else {
        log.debug(`A extension ${extension} já está em LATE ou LOCKED.`);
      }

      // Agendar notificação de LOCKED
      if (lockDelay >= 0) {
        log.debug(`Agendando notificação de [LOCKED] para a extension ${extension} em ${adjustedLockDelay}ms.`);
        await this.notificacaoQueue.add(
          { extension, status: 'LOCKED' },
          {
            delay: adjustedLockDelay,
            jobId: `lock_${extension}`,
            removeOnComplete: true,
            removeOnFail: true,
          }
        );
      } else {
        // Já passou do tempo de LOCKED, enviar notificação imediatamente
        await this.enviarNotificacao(extension, 'LOCKED');
        await this.agendarNotificacaoLockedRepetitiva(extension);
      }
    } else if (status === 'LATE') {
      // Agendar notificação de LOCKED
      if (lockDelay >= 0) {
        log.debug(`Agendando notificação de [LOCKED] para a extension [${extension}] em ${adjustedLockDelay}ms.`);
        await this.notificacaoQueue.add(
          { extension, status: 'LOCKED' },
          {
            delay: adjustedLockDelay,
            jobId: `lock_${extension}`,
            removeOnComplete: true,
            removeOnFail: true,
          }
        );
      } else {
        // Já passou do tempo de LOCKED, enviar notificação imediatamente
        await this.enviarNotificacao(extension, 'LOCKED');
        await this.agendarNotificacaoLockedRepetitiva(extension);
      }
    } else if (status === 'LOCKED') {
      // Iniciar notificações de LOCKED repetitivas imediatamente
      await this.agendarNotificacaoLockedRepetitiva(extension);
    }
  }

  /**
   * Agenda notificações de LOCKED a cada 30 segundos.
   * @param {string} extension - Identificador da extension.
   */
  async agendarNotificacaoLockedRepetitiva(extension) {
    // Verificar se já existe um job repetitivo
    const existingJobs = await this.notificacaoQueue.getRepeatableJobs();
    const jobExists = existingJobs.some((job) => job.id === `locked_repeat_${extension}`);
    log.debug(`Agendando notificação de [LOCKED_REPEAT] para a extension [${extension}].`);

    try {
      await this.notificacaoQueue.add(
        { extension, status: 'LOCKED_REPEAT' },
        {
          jobId: `locked_repeat_${extension}`,
          repeat: {
            every: 30000, // A cada 30 segundos
            immediately: true,
          },
          removeOnComplete: true,
          removeOnFail: true,
        }
      );
    } catch (error) {
      throw new Error(`Erro ao agendar notificação de [LOCKED_REPEAT]: ${error.message}`);
    }
  }

  /**
   * Remove a notificação agendada de LATE para a extension.
   * @param {string} extension - Identificador da extension.
   */
  async removerNotificacaoLate(extension) {
    if (!(await this.notificacaoQueue.getJob(`late_${extension}`))) {
      return;
    }
    log.debug('Remover notificação [LATE]: ', extension);
    await this.notificacaoQueue.removeJobs(`late_${extension}`);
  }

  /**
   * Remove a notificação agendada de LOCKED para a extension.
   * @param {string} extension - Identificador da extension.
   */
  async removerNotificacaoLock(extension) {
    //verifica se existe um job agendado para a extension:
    if (!(await this.notificacaoQueue.getJob(`lock_${extension}`))) {
      return;
    }
    log.debug('Remover notificação [LOCKED]: ', extension);
    await this.notificacaoQueue.removeJobs(`lock_${extension}`);
  }

  /**
   * Remove a notificação repetitiva de LOCKED para a extension.
   * @param {string} extension - Identificador da extension.
   */
  async removerNotificacaoLockedRepetitiva(extension) {
    const repeatableJobs = await this.notificacaoQueue.getRepeatableJobs();
    if (!repeatableJobs) {
      return;
    }

    log.debug('Remover notificação [LOCKED_REPEAT]: ', extension);
    try {
      for (const job of repeatableJobs) {
        if (job.id === `locked_repeat_${extension}`) {
          await this.notificacaoQueue.removeRepeatableByKey(job.key);
          log.debug('Removido notificacao [LOCKED_REPEAT] ', job.key, ' para: ', extension);
          break;
        }
      }
    } catch (error) {
      throw new Error(`Erro ao remover notificação [LOCKED_REPEAT]: ${error.message}`);
    }
  }

  /**
   * Configura o servidor WebSocket e eventos do Asterisk
   */
  setupWebSocket() {
    log.debug('Configurando servidor WebSocket...');
    this.wss = new WebSocket.Server({ server: this.server });

    this.wss.on('connection', (client, req) => {
      // Verificar o token do cliente
      const token = req.headers.cookie || '';
      const pageToken = this.getPageToken(token);
      this.authenticate(pageToken)
        .then((auth) => {
          log.debug('Cliente autenticado: [', auth.data.name, ']');

          this.onClientConnect(client);
          log.debug('Novo cliente conectado. Total:', this.wss?.clients?.size || 0);
        })
        .catch((err) => {
          const content = {
            message: err.message,
            redirect: '/ezcall/login',
          };
          const message = { subject: 'error', content };
          this.sendMessage(client, message).finally(() => {
            client.close();
          });

          log.warn('Erro na autenticação do cliente:', err.message);
        });

      client.on('close', () => {
        log.debug('Cliente desconectado. Ainda conectados:', this.wss?.clients?.size || 0);
      });
    });

    this.wss.on('error', (err) => {
      log.error('Erro no servidor WebSocket:', err);
    });

    this.wss.on('close', () => {
      log.info('Servidor WebSocket encerrado');
    });
  }

  /**
   * Autentica o cliente com base no token da página
   * @param {string} pageToken
   * @returns {Promise<object>} Dados de autenticação do usuário
   */
  async authenticate(pageToken) {
    if (!pageToken) {
      throw new Error('Token da página não fornecido');
    }

    const sessionKey = `sessions:${pageToken}`;
    const session = await Cache.getRaw(sessionKey);

    if (!session) {
      throw new Error('Sessão não encontrada ou expirada');
    }

    let sessionData;
    try {
      sessionData = PHPUnserialize.unserializeSession(session);
    } catch (error) {
      throw new Error('Erro ao desserializar a sessão');
    }

    const auth = sessionData?.auth;
    if (!auth) {
      throw new Error('Dados de autenticação não encontrados na sessão');
    }

    const role = auth.role;
    if (role === 'AGENT') {
      throw new Error('Acesso negado para agentes');
    }

    return auth;
  }

  /**
   * Configura o servidor Express
   */
  setupExpress() {
    this.app.use(cors({ origin: '*' }));
    this.app.use(express.json());

    this.app.use((req, res, next) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Methods', 'PUT, GET, POST, DELETE, OPTIONS, PATCH');
      res.header(
        'Access-Control-Allow-Headers',
        'Origin, X-Requested-With, Content-Type, Accept, Authorization, Access-Control-Allow-Credentials'
      );
      res.header('Access-Control-Allow-Credentials', 'true');
      next();
    });

    const port = serverConfig.isProduction ? serverConfig.port : 3004;
    const host = serverConfig.isProduction ? serverConfig.host : 'localhost';

    this.server = this.app
      .listen(port, host, () => {
        log.debug(`Servidor Express está rodando no host `, host, ' e na porta ', port);
        // Conectar ao Redis (caso tenha erro ele auto-conecta)
        this.connectRedis();
      })
      .on('error', (err) => {
        log.error('Erro ao iniciar servidor Express:', err);
        process.exit(1);
      });
  }

  /**
   * Configura o encerramento gracioso do servidor
   */
  setupGracefulShutdown() {
    const shutdown = async () => {
      log.debug('Iniciando encerramento gracioso...');

      // Fecha servidor WebSocket
      this.wss.close(() => {
        log.debug('Servidor WebSocket fechado');
      });

      // Fecha conexões existentes
      this.wss.clients.forEach((client) => {
        log.debug('Terminando conexão com cliente WebSocket...');
        client.terminate();
      });

      // Fecha servidor HTTP
      this.server.close(() => {
        log.debug('Servidor HTTP fechado');
        process.exit(0);
      });

      // Força encerramento após timeout
      setTimeout(() => {
        log.debug('Forçando encerramento após timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
    process.on('uncaughtException', (err) => {
      log.error('Exceção não capturada:', err);
      shutdown();
    });
  }

  /**
   * Extrai o token da página a partir dos cookies
   * @param {string} cookie
   * @returns {string|null} Token da página ou null
   */
  getPageToken(cookie) {
    if (!cookie) return null;
    const ezcallCookie = cookie.split(';').find((c) => c.trim().startsWith('EZCALL='));
    const pageToken = ezcallCookie ? ezcallCookie.split('=')[1] : null;
    return pageToken;
  }
}

const redisClient = createClient({
  username: redisConfig.username,
  password: redisConfig.password,
  socket: {
    host: redisConfig.host,
    port: redisConfig.port,
    reconnectStrategy,
  },
});

/**
 * Publica o status do evento
 * @param {object} content
 * @returns {void}
 */
const publishEventStatus = (content) => {
  content._from = 'ez-call-event-service';

  const message = {
    subject: 'event-update',
    content,
  };

  redisClient
    .publish('event-status', JSON.stringify(message))
    .then(() => {
      log.debug('Publicado evento: ', message);
    })
    .catch((err) => {
      log.error('Erro ao publicar evento: ', err);
    });
};

const subscriber = redisClient.duplicate();
subscriber.on('error', (err) => {
  log.error('Erro subscriber: ', err.message);
});

// subscriber.subscribe('call-status', (message, channel) => {
//   const data = JSON.parse(message);
//   const { subject, content } = data;
//   log.debug('Call Status: ', channel, subject, content);
// });

//escuta os eventos enviado para o servidor principal
subscriber
  .subscribe('server-command', (event) => {
    const data = JSON.parse(event);
    const { subject, content } = data;

    log.debug('Server command: ', subject, content);
    switch (subject) {
      case 'unlock-request':
        //envia variavel unlockRequested, para remove-la usar eventos [unlocked]
        // REMOVED: server.updateExtensionData(content, { unlockRequested: true });
        server.sendBroadcastMessage(data);
        break;
      default:
        //
        break;
    }
  })
  .then(() => {
    log.debug('Subscribed to server-command');
  });

//escuta os eventos enviados pelos agentes
subscriber
  .subscribe('agent-event', (event) => {
    const data = JSON.parse(event);
    const { subject, content } = data;

    switch (subject) {
      case 'agent-login':
        //content: objeto
        //verifica se um EventController para esta extensão já existe, se não, cria um novo;
        //se existir, atualiza os dados do login.
        server.addEventController(content).then((eventStatus) => {
          const message = {
            subject: 'event-status',
            content: eventStatus,
          };
          server.sendBroadcastMessage(message);
        });

        break;

      case 'agent-pause':
        //content: objeto
        //verifica se um EventController para esta extensão já existe, se não, cria um novo;
        //se existir, atualiza os dados da pausa.
        server.updateEventController(content).then((eventStatus) => {
          const message = {
            subject: 'event-status',
            content: eventStatus,
          };
          server.sendBroadcastMessage(message);
        });
        break;

      case 'agent-login-locked':
        //content: objeto
        //inicia a verificacao do login bloqueado
        //verifica se um EventController para esta extensão já existe, se não, cria um novo;
        //se existir, atualiza os dados do login.
        server.updateEventController(content).then((eventStatus) => {
          const message = {
            subject: 'event-status',
            content: eventStatus,
          };
          server.sendBroadcastMessage(message);
        });
        break;

      case 'agent-pause-locked':
        //content: objeto
        //bloqueia uma pausa
        //verifica se um EventController para esta extensão já existe, se não, cria um novo;
        server.updateEventController(content).then((eventStatus) => {
          const message = {
            subject: 'event-status',
            content: eventStatus,
          };
          server.sendBroadcastMessage(message);
        });
        break;

      case 'agent-logout':
        server.removerTodasNotificacoesDoRamal(content);
        server.removeEventController(content);
        server.sendBroadcastMessage(data);
        break;
      case 'agent-unpause':
      case 'agent-pause-unlocked':
      case 'agent-login-unlocked':
        //pegar os dados do login do ramal
        getAgentLoginFromCache(content).then((event) => {
          if (event) {
            server.updateEventController(event).then((eventStatus) => {
              const message = {
                subject: 'event-status',
                content: eventStatus,
              };
              server.sendBroadcastMessage(message);
            });
          }
        });

        server.removerTodasNotificacoesDoRamal(content);
        server.removeEventController(content);
        server.sendBroadcastMessage(data);

        break;
      default:
        log.warn(`Comando desconhecido: ${subject}`);
        break;
    }
  })
  .then(() => {
    log.debug('Subscribed to agent-event');
  });

const server = new Server();
module.exports = server.server;
