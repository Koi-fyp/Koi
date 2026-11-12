// Verification server guard: allow local HTTP/IPC, reject every external socket.
const net = require('node:net');
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const normalized = Array.isArray(args[0]) ? args[0] : args;
  const first = normalized[0];
  const options = first && typeof first === 'object' ? first : { port: first, host: typeof normalized[1] === 'string' ? normalized[1] : 'localhost' };
  if (!options.path && !['localhost', '127.0.0.1', '::1', undefined].includes(options.host)) {
    throw new Error('External network disabled for local KOI verification.');
  }
  return connect.apply(this, args);
};
const originalFetch = globalThis.fetch;
if (originalFetch) globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('External fetch disabled for local KOI verification.');
  return originalFetch(input, init);
};
