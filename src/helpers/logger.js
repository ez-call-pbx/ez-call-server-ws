const serverConfig = require('../config/server');
const moment = require('moment-timezone');


const LOG_LEVELS = {
  ERROR: 'ERROR',
  WARN: 'WARN',
  INFO: 'INFO',
  DEBUG: 'DEBUG',
};

const LOG_LEVEL_PRIORITY = {
  [LOG_LEVELS.ERROR]: 1,
  [LOG_LEVELS.WARN]: 2,
  [LOG_LEVELS.INFO]: 3,
  [LOG_LEVELS.DEBUG]: 4,
};

class Logger {
  constructor() {
    // Define o nível mínimo de log baseado na config ou usa ERROR como padrão
    this.logLevel = serverConfig.logLevel || LOG_LEVELS.ERROR;
    this.timezone = serverConfig.timezone || 'America/Sao_Paulo'
  }

  shouldLog(messageLevel) {
    const currentLevelPriority = LOG_LEVEL_PRIORITY[this.logLevel];
    const messageLevelPriority = LOG_LEVEL_PRIORITY[messageLevel];
    return messageLevelPriority <= currentLevelPriority;
  }

  _log(level, ...args) {
    if (!this.shouldLog(level)) {
      return;
    }

    const timestamp = moment()
      .tz(this.timezone)
      .format('YYYY-MM-DD HH:mm:ss.SSS');

    const prefix = `[${timestamp}] [${level}]`;

    if (level === LOG_LEVELS.ERROR || level === LOG_LEVELS.WARN) {
      console.error(prefix, ...args);
      return;
    }

    console.log(prefix, ...args);
  }

  setLogLevel(level) {
    if (LOG_LEVELS[level]) {
      this.logLevel = level;
    }
  }

  error(...args) {
    this._log(LOG_LEVELS.ERROR, ...args);
  }

  warn(...args) {
    this._log(LOG_LEVELS.WARN, ...args);
  }

  info(...args) {
    this._log(LOG_LEVELS.INFO, ...args);
  }

  debug(...args) {
    this._log(LOG_LEVELS.DEBUG, ...args);
  }
}

module.exports = new Logger();
