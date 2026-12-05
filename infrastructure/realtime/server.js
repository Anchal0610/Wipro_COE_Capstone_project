import { createServer } from 'node:http';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import { Server } from 'socket.io';

const publisher = createClient({ url: process.env.REDIS_URL ?? 'redis://localhost:6379' });
const subscriber = publisher.duplicate();
for (const client of [publisher, subscriber]) {
  client.on('error', error => console.error('Redis connection error', error.message));
}

const server = createServer((request, response) => {
  if (request.url !== '/healthz') {
    response.writeHead(404).end();
    return;
  }
  const ready = publisher.isReady && subscriber.isReady;
  response.writeHead(ready ? 200 : 503).end(ready ? 'ready' : 'unavailable');
});
const io = new Server(server);

await Promise.all([publisher.connect(), subscriber.connect()]);
io.adapter(createAdapter(publisher, subscriber));
server.listen(3001, '0.0.0.0');

function shutdown() {
  io.close(() => {
    publisher.destroy();
    subscriber.destroy();
  });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
