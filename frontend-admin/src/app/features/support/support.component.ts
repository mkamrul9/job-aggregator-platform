// frontend-admin/src/app/features/support/support.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Observable, Subject, takeUntil } from 'rxjs';
import { OperationsService } from '../../core/services/operations.service';
import { orShowError } from '../../shared/load-error';
import { toLabel } from '../../shared/text.pipes';
import { AuthService } from '../../core/services/auth.service';
import { SupportReport } from '../../core/models/operations.models';

@Component({
  selector: 'app-support',
  templateUrl: './support.component.html',
  styleUrls: ['./support.component.scss'],
  standalone: false
})
export class SupportComponent implements OnInit, OnDestroy {
  reports$!: Observable<SupportReport[]>;
  selectedStatus = 'ALL';

  selectedReportForTriage: SupportReport | null = null;
  triageTargetStatus: 'RECEIVED' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED' = 'RESOLVED';
  triageNotes = '';
  statusMessage = '';
  loadError = '';
  readonly statuses: SupportReport['status'][] = ['RECEIVED', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'];

  private destroy$ = new Subject<void>();
  private notificationTimer: any = null;

  constructor(
    public opsService: OperationsService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    this.loadReports();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.notificationTimer) {
      clearTimeout(this.notificationTimer);
    }
  }

  loadReports(): void {
    this.reports$ = this.opsService.getSupportReports(this.selectedStatus).pipe(orShowError(this));
  }

  onStatusFilterChange(): void {
    this.loadReports();
  }

  openTriageModal(report: SupportReport): void {
    if (!this.authService.canMutate()) {
      alert('Your account can look but not make changes.');
      return;
    }
    this.selectedReportForTriage = report;
    this.triageTargetStatus = report.status === 'RECEIVED' ? 'IN_REVIEW' : 'RESOLVED';
    this.triageNotes = report.operatorNotes || '';
  }

  closeTriageModal(): void {
    this.selectedReportForTriage = null;
    this.triageNotes = '';
  }

  saveTriage(): void {
    if (!this.selectedReportForTriage) return;
    const report = this.selectedReportForTriage;

    this.opsService.triageSupportReport(report.id, this.triageTargetStatus, this.triageNotes).pipe(takeUntil(this.destroy$)).subscribe({
      next: (updated) => {
        this.statusMessage = `Report ${updated.referenceNum} is now "${toLabel(updated.status)}".`;
        this.closeTriageModal();
        this.loadReports();
        if (this.notificationTimer) clearTimeout(this.notificationTimer);
        this.notificationTimer = setTimeout(() => this.statusMessage = '', 4000);
      },
      error: (err) => {
        alert(`The report was not saved. ${err.message}`);
      }
    });
  }
}
