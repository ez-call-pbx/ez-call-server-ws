const env = process.env;
const MysqlConfig = require('../config/mysql');

const connectionOptions = {
  ...MysqlConfig,
  database: env.EZCALL_DB_NAME ?? 'ezcall',
};

const Sequelize = require('sequelize');
const sequelize = new Sequelize(connectionOptions.database, connectionOptions.user, connectionOptions.password, {
  dialect: 'mysql',
  host: connectionOptions.host,
  port: connectionOptions.port,
  logging: false, // Desativa o logging de todas as queries
});

module.exports = sequelize;
