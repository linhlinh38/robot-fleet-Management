const cluster = require('cluster');
const os = require('os');

const WORKERS = Number(process.env.WORKERS) || os.cpus().length || 2;

if (cluster.isPrimary) {
  console.log(`Master ${process.pid} starting ${WORKERS} workers`);

  for (let i = 0; i < WORKERS; i++) {
    const worker = cluster.fork();
    console.log(`Forked worker pid=${worker.process.pid}`);

    worker.on('message', (msg) => {
      if (msg && msg.type === 'telemetry' && msg.telemetry) {
        for (const id in cluster.workers) {
          const target = cluster.workers[id];
          if (target && target.process.pid !== msg.origin) {
            target.send(msg);
          }
        }
      }
    });
  }

  cluster.on('exit', (worker, code, signal) => {
    console.warn(`Worker ${worker.process.pid} exited (code=${code}, signal=${signal}), restarting`);
    const nw = cluster.fork();
    console.log(`Restarted worker pid=${nw.process.pid}`);
    nw.on('message', (msg) => {
      if (msg && msg.type === 'telemetry' && msg.telemetry) {
        for (const id in cluster.workers) {
          const target = cluster.workers[id];
          if (target && target.process.pid !== msg.origin) {
            target.send(msg);
          }
        }
      }
    });
  });
} else {
  // Worker: start the server
  const { startServer } = require('./app.js');
  startServer().catch((err) => {
    console.error('Worker failed to start server:', err);
    process.exit(1);
  });
}
