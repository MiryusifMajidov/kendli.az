// A small stand-in for apps/api's chat gateway, for KtorChatSocketTest: accepts the token "good", echoes "typing"
// and cuts the first connection to test reconnecting. Run from the repository after `npm ci`.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.env.SIFTE_NODE_ROOT ?? process.cwd(), 'apps/api/package.json'));
const { Server } = require('socket.io');

const http = createServer();
const io = new Server(http, { pingInterval: 1000, pingTimeout: 1000 });
let sessions = 0;
io.of('/chat').on('connection', (client) => {
  if (client.handshake.auth.token !== 'good') return client.disconnect(true);
  sessions += 1;
  const first = sessions === 1;
  client.on('typing', ({ conversationId }) => {
    client.emit('typing', { conversationId, userId: 'server' });
    if (first) setTimeout(() => client.conn.close(), 200);
  });
});
http.listen(3977, () => console.log('ready'));
