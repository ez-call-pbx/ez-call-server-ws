const { DataTypes } = require('sequelize');
const database = require('../db/');

const Agent = database.define(
  'agents',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      allowNull: false,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    active: {
      type: DataTypes.CHAR(1),
      allowNull: true,
    },
    observation: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    profile: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    extension: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    project_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    shift: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    hiring_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    termination_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    entry_time: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    break1_time: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    lunch_time: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    break2_time: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    exit_time: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    overtime_start: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    overtime_end: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    agent_login: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    agent_password: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    auto_login: {
      type: DataTypes.CHAR(1),
      allowNull: true,
    },
    login_hour_active: {
      type: DataTypes.CHAR(1),
      allowNull: true,
    },
    login_lock_active: {
      type: DataTypes.CHAR(1),
      allowNull: true,
    },
    phone1: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    phone2: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    custom_fields: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    account_code: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    hash: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    context: {
      type: DataTypes.STRING(100),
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

module.exports = Agent;
