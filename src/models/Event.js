const database = require('../db/');
const { DataTypes } = require('sequelize');
const moment = require('moment');

const Event = database.define(
  'events',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      allowNull: false,
      primaryKey: true,
    },
    agent_id: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    pause_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    project_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    parent_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    extension: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    alias: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    type: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    start: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    end: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    channel_in: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    channel_out: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    others: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    validated: {
      type: DataTypes.CHAR(1),
      allowNull: true,
    },
    time_in_call: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    deleted_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    timestamps: false,
    freezeTableName: true,
    defaultScope: {
      attributes: { exclude: ['created_at', 'updated_at', 'deleted_at'] },
    },
  }
);

function getEventPauseStatus(event, pause = null) {
  if (!pause) return false;
  if (event.validated) return false;

  const isLogin = pause.isLogin === '1';
  const isProductive = event.type === 'PRODUTIVO';

  const pauseLimit = parseInt(pause.limit || 0) * 60;
  const pauseTolerance = parseInt(pause.tolerance || 0) * 60;
  const totalLimit = pauseLimit + pauseTolerance; // Limite total de 15 minutos

  const now = moment().unix();
  let delay = 0;
  const start = moment(event.start).unix();
  const duration = now - start;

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

    if (duration > pauseLimit) {
      event.status = 'LATE';
    }

    if (!isProductive && duration > totalLimit) {
      event.status = 'LOCKED';
    }
  }

  // 3. Retorno dos dados do evento
  const data = {
    name: pause.name || '', //nome da pausa
    status: event.status || '', //status do evento
    isLogin: isLogin, //se o evento é login
    isProductive: isProductive, //se o evento é produtivo
    delay: delay, //tempo em atraso apos o tempo limite
    eventtime: duration, //tempo em que o agente esta no evento atual
    eventlate: pauseLimit, //tempo limite para atraso (sem tolerancia)
    eventlimit: totalLimit, //tempo total do evento (limite+tolerancia)
  };

  return data;
}

Event.getEventPauseStatus = getEventPauseStatus;

module.exports = Event;
