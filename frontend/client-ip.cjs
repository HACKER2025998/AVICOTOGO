// Transmet à l'API la vraie adresse du visiteur. Une valeur envoyée par le visiteur lui-même est écrasée,
// sauf derrière notre propre serveur HTTPS (TRUST_PROXY=true).
const http = require('node:http')
const emit = http.Server.prototype.emit
http.Server.prototype.emit = function (event, req, ...rest) {
  if (event === 'request' && !(process.env.TRUST_PROXY === 'true' && req.headers['x-forwarded-for']))
    req.headers['x-forwarded-for'] = (req.socket.remoteAddress || '').replace(/^::ffff:/, '')
  return emit.call(this, event, req, ...rest)
}
