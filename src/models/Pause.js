const database = require('../db/');
const Sequelize = require('sequelize');

const Pause = database.define(
  'pauses',
  {
    id: {
      type: Sequelize.INTEGER,
      autoIncrement: true,
      allowNull: false,
      primaryKey: true,
    },
    name: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    description: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    type: {
      type: Sequelize.STRING,
      allowNull: true,
    },
    limit: {
      type: Sequelize.INTEGER,
      allowNull: true,
    },
    tolerance: {
      type: Sequelize.INTEGER,
      allowNull: true,
    },
    active: {
      type: Sequelize.CHAR(1),
      allowNull: true,
    },
    isLogin: {
      type: Sequelize.CHAR(1),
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

module.exports = Pause;
