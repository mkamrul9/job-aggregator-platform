// frontend-admin/src/app/features/support/support.component.spec.ts
import { ComponentFixture, TestBed, fakeAsync, tick, flush } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of } from 'rxjs';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { SupportComponent } from './support.component';
import { OperationsService } from '../../core/services/operations.service';
import { AuthService } from '../../core/services/auth.service';
import { SupportReport } from '../../core/models/operations.models';
import { SharedModule } from '../../shared/shared.module';

const opsReport = (): SupportReport => ({
  id: 'rpt',
  referenceNum: 'RPT-1',
  reportType: 'BROKEN_LINK',
  description: 'Link 404',
  status: 'RECEIVED',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
});

describe('SupportComponent', () => {
  let component: SupportComponent;
  let fixture: ComponentFixture<SupportComponent>;
  let opsService: OperationsService;
  let authService: AuthService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SharedModule, FormsModule, HttpClientTestingModule],
      declarations: [SupportComponent],
      providers: [OperationsService, AuthService]
    }).compileComponents();

    fixture = TestBed.createComponent(SupportComponent);
    component = fixture.componentInstance;
    opsService = TestBed.inject(OperationsService);
    authService = TestBed.inject(AuthService);
    authService.switchRole('OPERATOR');
    fixture.detectChanges();
  });

  it('should create support component', () => {
    expect(component).toBeTruthy();
  });

  it('should display candidate support reports', () => {
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent || '';
    expect(text).toContain('User reports');
    expect(text).toContain('RPT-20261028-1001');
    expect(text).toContain('Broken link');
  });

  it('shows the job name with links, or says why there is none', () => {
    const base = opsReport();
    spyOn(opsService, 'getSupportReports').and.returnValue(of([
      { ...base, id: '1', jobId: 'job-1', jobTitle: 'Go Developer', jobCompany: 'Example Ltd', jobUrl: 'https://example.com/jobs/1' },
      { ...base, id: '2', jobId: 'job-2', jobRemoved: true },
      { ...base, id: '3', jobId: 'job-3' },
      { ...base, id: '4' }
    ]));
    component.loadReports();
    fixture.detectChanges();

    const cells = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('td[data-label="Job"]'));
    expect(cells[0].textContent).toContain('Go Developer');
    expect(cells[0].textContent).toContain('Example Ltd');
    expect(cells[0].textContent).not.toContain('job-1');
    expect(Array.from(cells[0].querySelectorAll('a')).map(a => a.getAttribute('href'))).toEqual(['/jobs/job-1', 'https://example.com/jobs/1']);
    expect(cells[1].textContent).toContain('no longer on the site');
    expect(cells[2].textContent).toContain('could not be loaded');
    expect(cells[3].textContent).toContain('Not about one job');
  });

  it('should open triage modal and save report status resolution', fakeAsync(() => {
    const dummyReport: SupportReport = {
      id: 'rpt_001_881',
      referenceNum: 'RPT-20261028-1001',
      reportType: 'BROKEN_LINK',
      description: 'Link 404',
      status: 'RECEIVED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    component.openTriageModal(dummyReport);
    expect(component.selectedReportForTriage).toBe(dummyReport);

    component.triageTargetStatus = 'RESOLVED';
    component.triageNotes = 'Fixed URL link';

    component.saveTriage();
    tick(500);
    expect(component.selectedReportForTriage).toBeNull();
    flush();
  }));
});
