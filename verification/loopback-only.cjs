// Loaded only by the disposable web and worker tests.
const { appendFileSync } = require('node:fs');
const { Socket } = require('node:net');

const original = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const options = typeof first === 'object' ? first
    : typeof first === 'string' ? { path: first } : { host: args[1] };
  const allowed = options.path
    ? options.path === process.env.LOCATIONQUEST_TEST_DB_SOCKET
    : options.host === undefined || typeof options.host === 'function' ||
      ['localhost', '127.0.0.1', '::1'].includes(options.host);
  if (!allowed) {
    appendFileSync(process.env.LOCATIONQUEST_TEST_EGRESS_LOG, 'external connection attempted\n');
    throw new Error('External connections are disabled in the local workflow test');
  }
  return original.apply(this, args);
};
