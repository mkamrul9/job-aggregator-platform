// frontend-admin/src/app/features/catalog/catalog.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Observable, Subject, Subscription, takeUntil } from 'rxjs';
import { OperationsService } from '../../core/services/operations.service';
import { orShowError } from '../../shared/load-error';
import { toLabel } from '../../shared/text.pipes';
import { AuthService } from '../../core/services/auth.service';
import { ModerationJob, SourceConnector } from '../../core/models/operations.models';

@Component({
  selector: 'app-catalog',
  templateUrl: './catalog.component.html',
  styleUrls: ['./catalog.component.scss'],
  standalone: false
})
export class CatalogComponent implements OnInit, OnDestroy {
  jobs: ModerationJob[] = [];
  totalJobs = 0;
  isLoading = false;

  searchQuery = '';
  selectedSource = 'ALL';
  selectedStatus = 'ALL';
  currentPage = 1;
  pageSize = 10;

  selectedJobForInspection: ModerationJob | null = null;
  selectedJobForAction: { job: ModerationJob; action: 'EXPIRE' | 'FLAG' | 'UNFLAG' | 'HIDE' | 'RESTORE' } | null = null;
  moderationReason = '';
  statusMessage = '';
  loadError = '';

  sources$!: Observable<SourceConnector[]>;
  readonly statuses: ModerationJob['status'][] = ['ACTIVE', 'EXPIRED', 'FLAGGED', 'HIDDEN'];
  readonly actionText = {
    EXPIRE: 'Mark as expired',
    FLAG: 'Flag this job',
    UNFLAG: 'Remove the flag',
    HIDE: 'Hide this job',
    RESTORE: 'Show this job again',
  };

  private jobsRequest?: Subscription;
  private destroy$ = new Subject<void>();
  private notificationTimer: any = null;

  constructor(
    public opsService: OperationsService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    this.sources$ = this.opsService.getSources().pipe(orShowError(this));
    this.loadJobs();
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.totalJobs / this.pageSize));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.notificationTimer) {
      clearTimeout(this.notificationTimer);
    }
  }

  loadJobs(): void {
    this.isLoading = true;
    // Drop the previous request so a slow old answer can't replace a newer one
    this.jobsRequest?.unsubscribe();
    this.jobsRequest = this.opsService.getJobs({
      query: this.searchQuery,
      source: this.selectedSource,
      status: this.selectedStatus,
      page: this.currentPage,
      limit: this.pageSize
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.jobs = res.jobs;
        this.totalJobs = res.total;
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        this.loadError = 'We could not load the jobs. Reload the page, or sign in again if your access key has expired.';
      }
    });
  }

  onSearchChange(): void {
    this.currentPage = 1;
    this.loadJobs();
  }

  onFilterChange(): void {
    this.currentPage = 1;
    this.loadJobs();
  }

  nextPage(): void {
    if (this.currentPage * this.pageSize < this.totalJobs) {
      this.currentPage++;
      this.loadJobs();
    }
  }

  prevPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.loadJobs();
    }
  }

  onInspect(job: ModerationJob): void {
    this.selectedJobForInspection = job;
  }

  closeInspection(): void {
    this.selectedJobForInspection = null;
  }

  promptAction(job: ModerationJob, action: 'EXPIRE' | 'FLAG' | 'UNFLAG' | 'HIDE' | 'RESTORE'): void {
    if (!this.authService.canMutate()) {
      alert('Your account can look but not make changes.');
      return;
    }
    this.selectedJobForAction = { job, action };
    this.moderationReason = '';
  }

  closeActionModal(): void {
    this.selectedJobForAction = null;
    this.moderationReason = '';
  }

  confirmModerationAction(): void {
    if (!this.selectedJobForAction) return;
    const { job, action } = this.selectedJobForAction;
    const reason = this.moderationReason.trim() || `Administrative ${action} executed by ${this.authService.currentUser?.name || 'Operator'}`;

    this.opsService.moderateJob(job.id, action, reason).pipe(takeUntil(this.destroy$)).subscribe({
      next: (updated) => {
        this.statusMessage = `Saved. "${job.title}" is now "${toLabel(updated.status)}".`;
        this.closeActionModal();
        this.loadJobs();
        if (this.notificationTimer) clearTimeout(this.notificationTimer);
        this.notificationTimer = setTimeout(() => this.statusMessage = '', 4000);
      },
      error: (err) => {
        alert(`That did not work. ${err.message}`);
      }
    });
  }
}
