'use strict';

class DurableNotificationWorker {
  /**
   * @param {Object} options
   * @param {import('./storage').DurableNotificationStore} options.store
   * @param {import('./dispatcher').DeliveryDispatcher} options.dispatcher
   * @param {string} [options.userServiceUrl]
   * @param {number} [options.intervalMs=2000]
   */
  constructor({
    store,
    dispatcher,
    userServiceUrl = process.env.USER_SERVICE_URL,
    intervalMs = 2000,
    serviceKey = process.env.INTERNAL_SERVICE_KEY,
    syncIntervalMs = 60000,
  }) {
    this.store = store;
    this.dispatcher = dispatcher;
    this.userServiceUrl = userServiceUrl;
    this.intervalMs = intervalMs;
    this.serviceKey = serviceKey;
    this.syncIntervalMs = syncIntervalMs;
    this.nextSyncAt = 0;
    this.timer = null;
    this.isRunning = false;
    this.isProcessing = false;
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.timer = setInterval(async () => {
      await this.runOnce().catch((err) => {
        console.error('[NotificationWorker] Loop error:', err.message);
      });
    }, this.intervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  stop() {
    this.isRunning = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Executes a single pass over due retries, pending preference syncs, and digests.
   */
  async runOnce() {
    if (this.isProcessing) return;
    this.isProcessing = true;
    try {
      await this.syncAlerts();
      await this.processDueRetries();
      await this.processPendingSyncTasks();
      await this.processDueDigests();
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Pulls the alerts candidates created in service-user, so they can be matched and emailed.
   */
  async syncAlerts() {
    if (!this.userServiceUrl || !this.serviceKey || Date.now() < this.nextSyncAt) return;
    this.nextSyncAt = Date.now() + this.syncIntervalMs;
    try {
      const alerts = [];
      let after = '';
      do {
        const res = await fetch(`${this.userServiceUrl}/internal/alerts?after=${encodeURIComponent(after)}`, {
          headers: { 'X-Service-Key': this.serviceKey },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const page = await res.json();
        alerts.push(...page.items);
        after = page.next || '';
      } while (after);
      this.store.syncSubscriptions(alerts);
    } catch (err) {
      console.warn('[NotificationWorker] Could not refresh alerts:', err.message);
    }
  }

  async processDueRetries() {
    const dueDeliveries = this.store.findDueRetries(Date.now());
    for (const delivery of dueDeliveries) {
      const claimed = this.store.claimDeliveryForAttempt(delivery.id, 60000);
      if (!claimed) continue; // Already leased or fenced

      const subscription = claimed.storedSubscription || this.store.getSubscription(claimed.subscriptionId);
      const jobs = claimed.storedJobs || [];

      if (!subscription || jobs.length === 0) {
        this.store.saveDeliveryOutcome({
          deliveryId: claimed.id,
          leaseToken: claimed.leaseToken,
          providerStatus: 'FAILED_TERMINAL',
          error: 'Stored job or subscription payload missing for retry recovery',
        });
        continue;
      }

      await this.dispatcher.executeDeliveryAttempt({
        delivery: claimed,
        subscription,
        jobs,
        correlationId: claimed.correlationId,
        causationId: claimed.causationId,
      });
    }
  }

  async processPendingSyncTasks() {
    const pendingTasks = this.store.listPendingSyncTasks();
    if (!this.userServiceUrl || pendingTasks.length === 0) return;

    for (const task of pendingTasks) {
      if (task.type === 'ALERT_UNSUBSCRIBE') {
        try {
          const res = await fetch(`${this.userServiceUrl}/users/alerts/unsubscribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: task.payload.token }),
            signal: AbortSignal.timeout(3000),
          });
          if (res.ok) {
            this.store.updateSyncTask(task.id, { status: 'CONFIRMED' });
          } else {
            const backoffMs = Math.min(30000, 1000 * Math.pow(2, task.attemptCount || 1));
            this.store.updateSyncTask(task.id, {
              status: 'PENDING',
              error: `HTTP ${res.status}`,
              nextRetryAt: new Date(Date.now() + backoffMs).toISOString(),
            });
          }
        } catch (err) {
          const backoffMs = Math.min(30000, 1000 * Math.pow(2, task.attemptCount || 1));
          this.store.updateSyncTask(task.id, {
            status: 'PENDING',
            error: err.message,
            nextRetryAt: new Date(Date.now() + backoffMs).toISOString(),
          });
        }
      }
    }
  }

  async processDueDigests(now = new Date()) {
    const pendingDigests = this.store.listPendingDigests().filter((d) => !d.dueAt || d.dueAt <= now.toISOString());
    for (const digest of pendingDigests) {
      const subscription = this.store.getSubscription(digest.subscriptionId);
      if (subscription && subscription.active && digest.jobs.length > 0) {
        await this.dispatcher.dispatchAlert({
          subscription: { ...subscription, frequency: 'IMMEDIATE', totalMatches: digest.totalMatches }, // Flush buffered jobs
          jobs: digest.jobs,
        });
      }
      this.store.clearPendingDigest(digest.subscriptionId, digest.windowKey);
    }
  }
}

module.exports = {
  DurableNotificationWorker,
};

