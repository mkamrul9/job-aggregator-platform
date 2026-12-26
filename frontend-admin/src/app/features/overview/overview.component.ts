// frontend-admin/src/app/features/overview/overview.component.ts
import { Component, OnInit } from '@angular/core';
import { EMPTY, Observable, catchError } from 'rxjs';
import { OperationsService } from '../../core/services/operations.service';
import { orShowError } from '../../shared/load-error';
import { AuthService } from '../../core/services/auth.service';
import {
  SystemHealth,
  PipelineTelemetry,
  ConnectionState
} from '../../core/models/operations.models';

@Component({
    selector: 'app-overview',
    templateUrl: './overview.component.html',
    styleUrls: ['./overview.component.scss'],
    standalone: false
})
export class OverviewComponent implements OnInit {
  health$!: Observable<SystemHealth[]>;
  telemetry$!: Observable<PipelineTelemetry>;
  connectionState$!: Observable<ConnectionState>;

  loadError = '';

  constructor(
    public opsService: OperationsService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    this.health$ = this.opsService.getHealth().pipe(orShowError(this));
    this.telemetry$ = this.opsService.getTelemetry().pipe(
      catchError(() => {
        this.loadError = 'We could not load the numbers. Reload the page, or sign in again if your access key has expired.';
        return EMPTY;
      })
    );
    this.connectionState$ = this.opsService.getConnectionState();
  }

  onTriggerBurst(): void {
    this.opsService.triggerBurst();
  }

  onResetDemo(): void {
    this.opsService.resetDemo();
  }
}
