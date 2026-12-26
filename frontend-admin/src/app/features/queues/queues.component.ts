// frontend-admin/src/app/features/queues/queues.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { EMPTY, Observable, Subject, catchError, takeUntil } from 'rxjs';
import { OperationsService } from '../../core/services/operations.service';
import { orShowError } from '../../shared/load-error';
import { AuthService } from '../../core/services/auth.service';
import {
  QueueMetrics,
  DeadLetterItem,
  ReconcileReport,
  ReindexResult
} from '../../core/models/operations.models';

@Component({
  selector: 'app-queues',
  templateUrl: './queues.component.html',
  styleUrls: ['./queues.component.scss'],
  standalone: false
})
export class QueuesComponent implements OnInit, OnDestroy {
  metrics$!: Observable<QueueMetrics>;
  deadLetters$!: Observable<DeadLetterItem[]>;

  selectedDlqItem: DeadLetterItem | null = null;
  reconcileDryRun = true;
  reconcileReport: ReconcileReport | null = null;
  reindexResult: ReindexResult | null = null;

  isReconciling = false;
  isReindexing = false;
  isReplaying = false;
  statusMessage = '';
  loadError = '';

  private destroy$ = new Subject<void>();
  private notificationTimer: any = null;

  constructor(
    public opsService: OperationsService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    this.loadQueues();
  }

  private loadQueues(): void {
    this.metrics$ = this.opsService.getQueueMetrics().pipe(
      catchError(() => EMPTY) // the list below reports the problem
    );
    this.deadLetters$ = this.opsService.getDeadLetters().pipe(orShowError(this));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.notificationTimer) {
      clearTimeout(this.notificationTimer);
    }
  }

  onInspectDlq(item: DeadLetterItem): void {
    this.selectedDlqItem = item;
  }

  closeDlqModal(): void {
    this.selectedDlqItem = null;
  }

  onReplayDlq(item: DeadLetterItem): void {
    if (!this.authService.canMutate()) {
      alert('Your account can look but not make changes.');
      return;
    }
    this.isReplaying = true;
    this.opsService.replayDeadLetter(item.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.isReplaying = false;
        this.statusMessage = 'The job passed its checks and is now on the site.';
        this.loadQueues();
        if (this.notificationTimer) clearTimeout(this.notificationTimer);
        this.notificationTimer = setTimeout(() => this.statusMessage = '', 5000);
      },
      error: (err) => {
        this.isReplaying = false;
        alert(`The job was not added. ${err.message}`);
      }
    });
  }

  onDiscardDlq(item: DeadLetterItem): void {
    if (!this.authService.canMutate()) {
      alert('Your account can look but not make changes.');
      return;
    }
    if (!confirm('Remove this rejected job? You cannot undo this.')) {
      return;
    }
    this.opsService.discardDeadLetter(item.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.statusMessage = 'Rejected job removed.';
        this.loadQueues();
        if (this.notificationTimer) clearTimeout(this.notificationTimer);
        this.notificationTimer = setTimeout(() => this.statusMessage = '', 4000);
      },
      error: (err) => {
        alert(`The job was not removed. ${err.message}`);
      }
    });
  }

  onTriggerReconcile(): void {
    this.triggerReconcile();
  }

  onTriggerReindex(): void {
    this.triggerReindex();
  }

  triggerReconcile(): void {
    if (!this.authService.isAdmin()) {
      alert('Only an admin can do this.');
      return;
    }
    this.isReconciling = true;
    this.reconcileReport = null;

    this.opsService.reconcileCatalog(this.reconcileDryRun).pipe(takeUntil(this.destroy$)).subscribe({
      next: (report) => {
        this.isReconciling = false;
        this.reconcileReport = report;
        this.statusMessage = 'Search check finished.';
        if (this.notificationTimer) clearTimeout(this.notificationTimer);
        this.notificationTimer = setTimeout(() => this.statusMessage = '', 6000);
      },
      error: (err) => {
        this.isReconciling = false;
        alert(`The check did not finish. ${err.message}`);
      }
    });
  }

  triggerReindex(): void {
    if (!this.authService.isAdmin()) {
      alert('Only an admin can do this.');
      return;
    }
    if (!confirm('Rebuild search now? People can keep searching while it runs.')) {
      return;
    }

    this.isReindexing = true;
    this.reindexResult = null;

    this.opsService.reindexCatalog().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isReindexing = false;
        this.reindexResult = res;
        this.statusMessage = 'Search was rebuilt.';
        if (this.notificationTimer) clearTimeout(this.notificationTimer);
        this.notificationTimer = setTimeout(() => this.statusMessage = '', 7000);
      },
      error: (err) => {
        this.isReindexing = false;
        alert(`The rebuild did not finish. ${err.message}`);
      }
    });
  }
}
