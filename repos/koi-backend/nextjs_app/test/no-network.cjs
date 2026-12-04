// Loaded only by verification commands, never by the shipped application.
// Block sockets as well as fetch so SDKs cannot accidentally wake hosted AI.
const deny = () => { throw new Error('Network disabled for local KOI verification. Use an injected fixture.'); };
require('node:net').Socket.prototype.connect = deny;
require('node:tls').connect = deny;
globalThis.fetch = deny;
