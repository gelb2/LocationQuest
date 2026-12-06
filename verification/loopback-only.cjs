// Loaded only by the disposable web and worker tests.
const { appendFileSync } = require('node:fs');
const dns = require('node:dns');
const { syncBuiltinESMExports } = require('node:module');
const { Socket } = require('node:net');

// A host name the test serves over HTTPS on this computer (check_hosted_server.py): the client metadata document the server fetches,
// or the game itself for the deployment check. The name resolves to an address the server's fetch takes as public, and a connection
// to it on 443 goes to the test's HTTPS server instead; nothing connects to the stand-in address. The server's own address check and
// the certificate check (NODE_EXTRA_CA_CERTS) run as in production.
const served = process.env.LOCATIONQUEST_TEST_HTTPS_HOST;
const servedPort = Number(process.env.LOCATIONQUEST_TEST_HTTPS_PORT);
const standIn = '1.1.1.1';
if (served) {
  const lookup = dns.lookup;
  dns.lookup = function (name, options, callback) {
    if (name !== served) return lookup.apply(this, arguments);
    const done = typeof options === 'function' ? options : callback;
    const all = typeof options === 'object' && options !== null && options.all;
    process.nextTick(() => all ? done(null, [{ address: standIn, family: 4 }]) : done(null, standIn, 4));
  };
  syncBuiltinESMExports();
}
const here = address => {
  if (address !== standIn) throw new Error('The HTTPS test host resolved an unexpected address');
  return '127.0.0.1';
};

const original = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const options = typeof first === 'object' ? first
    : typeof first === 'string' ? { path: first } : { host: args[1] };
  if (served && options.host === served && Number(options.port) === 443) {
    const own = options.lookup ?? dns.lookup;
    options.port = servedPort;
    options.servername ??= served;
    options.lookup = (name, settings, done) => own(name, settings, (error, address, family) => {
      if (error) return done(error);
      if (Array.isArray(address)) return done(null, address.map(each => ({ ...each, address: here(each.address) })));
      done(null, here(address), family);
    });
    return original.apply(this, args);
  }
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
