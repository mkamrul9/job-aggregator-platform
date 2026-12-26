'use strict';

// service-notification/index.js
const express = require('express');
const { Kafka, logLevel } = require('kafkajs');
const nodemailer = require('nodemailer');
const promClient = require('prom-client');
const http = require('http');
const { Server } = require('socket.io');

const { DurableNotificationStore } = require('./src/storage');
const { DeliveryDispatcher } = require('./src/dispatcher');
const { evaluateJobMatch } = require('./src/matcher');
const { createNotificationRouter } = require('./src/routes');
const { verifyUnsubscribeToken, verifyCandidateSessionToken } = require('./src/crypto');
const { DurableNotificationWorker } = require('./src/worker');
const { processJobBatch } = require('./src/batch-matcher');

const KAFKA_BROKER = process.env.KAFKA_BROKER || 'localhost:9092';
const TOPIC = process.env.KAFKA_TOPIC || 'job.ingested.v1';
const PORT = process.env.PORT || 4000;
const SOCKET_CORS_ORIGIN = (
  process.env.SOCKET_CORS_ORIGIN || 'http://localhost:4200,http://localhost:3003'
).split(',');
// Without a mail server, alerts are kept in the local mailbox instead of being sent
const NOTIFICATION_MODE = (process.env.NOTIFICATION_MODE || (process.env.SMTP_HOST ? 'SMTP' : 'CAPTURE')).toUpperCase();

if (process.env.NODE_ENV === 'production') {
  if (!['CAPTURE', 'SMTP'].includes(NOTIFICATION_MODE)) {
    throw new Error(`Invalid NOTIFICATION_MODE "${NOTIFICATION_MODE}". Expected CAPTURE or SMTP.`);
  }
}

// 1. Prometheus Metrics Setup
const register = new promClient.Registry();
promClient.collectDefaultMetrics({ register });

const emailsSentCounter = new promClient.Counter({
  name: 'job_notifications_sent_total',
  help: 'Total number of job match emails sent or captured for candidates',
  registers: [register],
});

const evaluationsCounter = new promClient.Counter({
  name: 'notification_evaluations_total',
  help: 'Total job alert evaluations performed against candidate subscriptions',
  registers: [register],
});

const deliveriesCounter = new promClient.Counter({
  name: 'notification_deliveries_total',
  help: 'Total notification delivery outcomes by status and channel',
  labelNames: ['status', 'channel'],
  registers: [register],
});

// 2. Default Store & Dispatcher Instances
const defaultStore = new DurableNotificationStore();

function createTransporter() {
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT, 10) || 587,
      secure: parseInt(process.env.SMTP_PORT, 10) === 465,
      pool: true,
      ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } } : {}),
    });
  }
  if (NOTIFICATION_MODE === 'SMTP' && process.env.NODE_ENV === 'production') {
    throw new Error('SMTP_HOST is required in production when NOTIFICATION_MODE=SMTP.');
  }
  // Safe default: JSON transport for non-production environments to avoid accidental real sends
  return nodemailer.createTransport({
    jsonTransport: true,
  });
}

const defaultDispatcher = new DeliveryDispatcher({
  store: defaultStore,
  transporter: createTransporter(),
  mode: NOTIFICATION_MODE,
  metrics: {
    emailsSentCounter,
    deliveriesCounter,
  },
});

/**
 * Creates and configures the Express application.
 */
function createNotificationApp(options = {}) {
  const customRegister = options.register || register;
  const store = options.store || defaultStore;
  const dispatcher = options.dispatcher || defaultDispatcher;

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // 3. Health Check Endpoints
  const handleHealth = (req, res) => {
    if (req.query.details === 'true' || req.query.detailed === 'true') {
      const stats = store.getStats();
      return res.status(200).json({
        status: 'Notification Service is running.',
        mode: dispatcher.mode,
        uptime: process.uptime(),
        store: {
          totalDeliveries: stats.totalDeliveries,
          activeSubscriptions: stats.activeSubscriptions,
          suppressions: stats.totalSuppressions,
        },
      });
    }
    res.status(200).json({ status: 'Notification Service is running.' });
  };
  app.get('/health', handleHealth);
  app.get('/api/v1/notifications/health', handleHealth);
  app.get('/api/notifications/health', handleHealth);

  // 4. Prometheus Metrics Endpoints
  const handleMetrics = async (req, res) => {
    res.set('Content-Type', customRegister.contentType);
    res.end(await customRegister.metrics());
  };
  app.get('/metrics', handleMetrics);
  app.get('/api/v1/notifications/metrics', handleMetrics);

  // 5. Mount API Routes (Direct and Gateway-stripped paths)
  const router = createNotificationRouter({
    store,
    dispatcher,
    metrics: { emailsSentCounter, deliveriesCounter, evaluationsCounter },
  });
  app.use('/api/v1/notifications', router);
  app.use('/', router);

  return app;
}

/**
 * Strictly sanitizes public job payloads before broadcasting on public streams.
 */
function sanitizePublicJobData(jobData) {
  if (!jobData || typeof jobData !== 'object') return null;
  const sanitized = {
    id: String(jobData.id || jobData.source_job_id || ''),
    title: String(jobData.title || ''),
    company: String(jobData.company || ''),
    location: String(jobData.location || ''),
    remote_eligibility: jobData.remote_eligibility || jobData.remoteEligibility || 'unknown',
    url: String(jobData.url || ''),
    published_at: jobData.published_at || jobData.publishedAt || jobData.collected_at || new Date().toISOString(),
    skills: Array.isArray(jobData.skills) ? jobData.skills.map(String) : [],
    source: String(jobData.source || 'aggregator'),
  };
  if (jobData.source_job_id) {
    sanitized.source_job_id = String(jobData.source_job_id);
  }
  if (jobData.description) {
    sanitized.description = String(jobData.description);
  }
  return sanitized;
}

/**
 * Processes a single job event received via Kafka or direct injection.
 */
async function processJobNotification(
  messageValue,
  {
    io,
    transporter,
    counter = emailsSentCounter,
    matchedUsers,
    store = defaultStore,
    dispatcher = defaultDispatcher,
  } = {}
) {
  if (!messageValue) return null;

  let raw;
  try {
    raw = JSON.parse(messageValue.toString());
  } catch (err) {
    console.error('❌ Failed to parse message value JSON:', err);
    return null;
  }

  // Support versioned SeekersEventEnvelope as well as legacy flat message
  const isEnvelope = Boolean(raw && raw.event_type && raw.payload);
  const eventId = isEnvelope ? raw.event_id : raw.id;
  const correlationId = isEnvelope ? raw.correlation_id : null;
  const causationId = isEnvelope ? raw.causation_id : null;
  const jobData = isEnvelope ? raw.payload : raw;

  // 1. Broadcast sanitized job to connected WebSocket clients (Public stream only)
  if (io) {
    const publicJob = sanitizePublicJobData(jobData);
    if (publicJob) {
      io.emit('live-job-feed', publicJob);
    }
  }

  // Idempotency check: deduplicate notification evaluation if event already processed
  if (eventId && store && store.hasEventReceipt(eventId)) {
    return jobData;
  }

  // 2. Backward compatibility: if matchedUsers & transporter passed directly (e.g. in legacy tests)
  if (Array.isArray(matchedUsers) && matchedUsers.length > 0 && transporter) {
    for (const user of matchedUsers) {
      try {
        await transporter.sendMail({
          from: '"Job Aggregator" <alerts@jobaggregator.local>',
          to: user.email,
          subject: `New Job Match: ${jobData.title} at ${jobData.company}`,
          text: `Hello ${user.name},\n\nWe found a new job matching your skills!\n\nTitle: ${jobData.title}\nCompany: ${jobData.company}\nLink: ${jobData.url}\n\nGood luck!`,
        });
        if (counter) counter.inc();
        console.log(`📧 Notification prepared for ${user.email}`);
      } catch (error) {
        console.error(`❌ Failed to send email to ${user.email}:`, error);
      }
    }
    return jobData;
  }

  // 3. Durable P11 evaluation: retrieve active subscriptions from store
  const subscriptionsToEvaluate = store ? store.listSubscriptions({ activeOnly: true }) : [];
  evaluationsCounter.inc(subscriptionsToEvaluate.length);

  for (const sub of subscriptionsToEvaluate) {
    const match = evaluateJobMatch(jobData, sub, {
      isSuppressed: (email) => (store ? store.isSuppressed(email) : false),
    });

    if (match.matches) {
      if (dispatcher) {
        await dispatcher.dispatchAlert({
          subscription: sub,
          jobs: [jobData],
          correlationId,
          causationId: eventId,
        });
      }
    }
  }

  // Record receipt in store
  if (eventId && store) {
    store.recordEventReceipt(eventId, isEnvelope ? raw.event_type : 'jobs.new');
  }

  return jobData;
}

/**
 * Reads newly ingested jobs in batches, retrying until Kafka is reachable.
 */
function startAlertConsumer(io) {
  const kafka = new Kafka({ clientId: 'notification-service', brokers: KAFKA_BROKER.split(','), logLevel: logLevel.WARN });
  const consumer = kafka.consumer({ groupId: 'email-notification-group', sessionTimeout: 45000 });
  const start = async () => {
    try {
      await consumer.connect();
      await consumer.subscribe({ topic: TOPIC, fromBeginning: true });
      await consumer.run({
        eachBatchAutoResolve: false,
        eachBatch: async ({ batch, heartbeat, isRunning, isStale, resolveOffset }) => {
          for (let i = 0; i < batch.messages.length && isRunning() && !isStale(); i += 200) {
            const messages = batch.messages.slice(i, i + 200);
            const events = messages.flatMap((m) => {
              try {
                return [JSON.parse(m.value.toString())];
              } catch {
                return [];
              }
            });
            await processJobBatch(events, { store: defaultStore, onEvaluated: (n) => evaluationsCounter.inc(n) });
            // A crawl adds thousands of jobs; connected browsers only need a taste of what is new
            for (const e of events.slice(0, 5)) {
              const job = sanitizePublicJobData({ ...e.payload, id: e.payload?.job_id, url: e.payload?.canonical_url });
              if (job) io.emit('live-job-feed', job);
            }
            resolveOffset(messages[messages.length - 1].offset);
            await heartbeat();
          }
        },
      });
      console.log(`✅ Notification Service listening to: ${TOPIC}`);
    } catch (err) {
      console.error('❌ Kafka unavailable, retrying in 5s:', err.message);
      setTimeout(start, 5000);
    }
  };
  consumer.on(consumer.events.CRASH, ({ payload }) => {
    if (!payload.restart) setTimeout(start, 5000);
  });
  start();
  return consumer;
}

/**
 * Boots the server, Socket.io, and Kafka consumer.
 */
async function startServer() {
  const app = createNotificationApp({
    store: defaultStore,
    dispatcher: defaultDispatcher,
  });
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: SOCKET_CORS_ORIGIN,
      methods: ['GET', 'POST'],
    },
  });

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NOTIFICATION_MODE && process.env.NOTIFICATION_MODE.toUpperCase() === 'SMTP');

  io.use((socket, next) => {
    const candidateId = socket.handshake.auth?.candidateId || socket.handshake.query?.candidateId;
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    const serviceSecret =
      socket.handshake.auth?.serviceSecret ||
      socket.handshake.headers?.['x-service-secret'] ||
      socket.handshake.headers?.['x-service-key'];

    // If candidateId is asserted to join candidate room, require authentication
    if (candidateId) {
      const configuredKey = process.env.INTERNAL_SERVICE_KEY;

      if (isProduction) {
        if (!configuredKey || configuredKey === 'seekers-internal-service-p11') {
          return next(
            new Error(
              'CONFIGURATION_ERROR: INTERNAL_SERVICE_KEY must be configured in production mode. Default keys prohibited.'
            )
          );
        }
        if (serviceSecret && serviceSecret === configuredKey) {
          socket.data.candidateId = candidateId;
          socket.data.authenticated = true;
          return next();
        }
      } else {
        const expectedKey = configuredKey || 'seekers-internal-service-p11';
        if (serviceSecret && serviceSecret === expectedKey) {
          socket.data.candidateId = candidateId;
          socket.data.authenticated = true;
          return next();
        }
        if (process.env.NOTIFICATION_ALLOW_ANON_DEMO === 'true') {
          socket.data.candidateId = candidateId;
          socket.data.authenticated = true;
          return next();
        }
      }

      if (!token) {
        return next(new Error('AUTHENTICATION_REQUIRED: token is required to join candidate room'));
      }

      // Explicitly reject unsubscribe tokens for candidate room authentication!
      const unverifiedUnsub = verifyUnsubscribeToken(token);
      if (unverifiedUnsub.valid) {
        return next(
          new Error(
            'INVALID_TOKEN_PURPOSE: Unsubscribe tokens cannot be used to authenticate candidate rooms'
          )
        );
      }

      // Verify dedicated candidate session token
      const sessionVerified = verifyCandidateSessionToken(token);
      if (sessionVerified.valid && sessionVerified.candidateId === candidateId) {
        socket.data.candidateId = candidateId;
        socket.data.authenticated = true;
        return next();
      }

      return next(new Error('FORBIDDEN: token does not match candidateId or is expired/invalid'));
    }

    // Anonymous public connection (can listen to 'live-job-feed')
    socket.data.authenticated = false;
    return next();
  });

  io.on('connection', (socket) => {
    // Only join personal candidate room if authenticated
    if (socket.data.candidateId && socket.data.authenticated) {
      socket.join(`candidate:${socket.data.candidateId}`);
    }
    socket.on('disconnect', () => {});
  });

  // Start background durable retry, digest, and preference sync worker
  const worker = new DurableNotificationWorker({
    store: defaultStore,
    dispatcher: defaultDispatcher,
    userServiceUrl: process.env.USER_SERVICE_URL,
    intervalMs: 3000,
  });
  worker.start();

  // The API (including unsubscribe links) must work even while Kafka is unreachable
  const consumer = startAlertConsumer(io);

  server.listen(PORT, () => {
    console.log(`🚀 Notification Express server running on port ${PORT} [Mode: ${NOTIFICATION_MODE}]`);
  });

  return {
    app,
    server,
    io,
    consumer,
    store: defaultStore,
    dispatcher: defaultDispatcher,
    worker,
  };
}

// Auto-start if executed directly
if (require.main === module) {
  startServer().catch((err) => {
    console.error('Fatal startup error:', err);
    process.exit(1);
  });
}

module.exports = {
  createNotificationApp,
  processJobNotification,
  register,
  emailsSentCounter,
  evaluationsCounter,
  deliveriesCounter,
  defaultStore,
  defaultDispatcher,
  startServer,
  DurableNotificationWorker,
};
