const amiConfig = require('../config/ami');
const log = require('./logger');

const AMI = new require('asterisk-manager')(amiConfig.port, amiConfig.ip, amiConfig.login, amiConfig.pass, true);

AMI.on('error', function (err) {
  log('AMI error: ', err.message);
});

AMI.keepConnected();

module.exports = AMI;
