const database = require('../db/');
const Sequelize = require('sequelize');

const EventDaily = database.define(
  'events_daily',
  {
    id: {
      type: Sequelize.INTEGER,
      autoIncrement: true,
      allowNull: false,
      primaryKey: true,
    },
    agent_id: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    pause_id: {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: {
        model: 'pauses',
        key: 'id',
      },
      onDelete: 'SET NULL',
    },
    project_id: {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: {
        model: 'projects',
        key: 'id',
      },
      onDelete: 'SET NULL',
    },
    parent_id: {
      type: Sequelize.INTEGER,
      allowNull: true,
    },
    extension: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    alias: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    type: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    start: {
      type: Sequelize.DATE,
      allowNull: true,
    },
    end: {
      type: Sequelize.DATE,
      allowNull: true,
    },
    duration: {
      type: Sequelize.INTEGER,
      allowNull: true,
    },
    status: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    channel_in: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    channel_out: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    others: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    validated: {
      type: Sequelize.CHAR(1),
      allowNull: true,
    },
    time_in_call: {
      type: Sequelize.INTEGER,
      allowNull: true,
    },
    created_at: {
      type: Sequelize.DATE,
      allowNull: true,
    },
    updated_at: {
      type: Sequelize.DATE,
      allowNull: true,
    },
    deleted_at: {
      type: Sequelize.DATE,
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

module.exports = EventDaily;
