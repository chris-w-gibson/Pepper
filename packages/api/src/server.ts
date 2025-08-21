import 'dotenv/config';
import buildApp, { build } from './app';
import { JobScheduler } from './jobs';

const start = async () => {
  const server = buildApp();
  const jobScheduler = new JobScheduler();

  try {
    const port = parseInt(process.env.PORT || '3000', 10);
    const host = process.env.HOST || '0.0.0.0';

    await server.listen({ port, host });
    console.log(`🌶️  Pepper API running on http://${host}:${port}`);

    // Start background jobs
    jobScheduler.start();

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      console.log('SIGTERM received, shutting down gracefully...');
      jobScheduler.stop();
      await server.close();
      process.exit(0);
    });
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

if (require.main === module) {
  start();
}

export { build as buildServer };
