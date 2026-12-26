// frontend-admin/src/app/features/overview/overview.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterModule } from '@angular/router';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { OverviewComponent } from './overview.component';
import { OperationsService } from '../../core/services/operations.service';
import { AuthService } from '../../core/services/auth.service';
import { SharedModule } from '../../shared/shared.module';

describe('OverviewComponent', () => {
  let component: OverviewComponent;
  let fixture: ComponentFixture<OverviewComponent>;
  let opsService: OperationsService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [
        SharedModule,
        RouterModule.forRoot([]),
        HttpClientTestingModule
      ],
      declarations: [OverviewComponent],
      providers: [OperationsService, AuthService]
    }).compileComponents();

    fixture = TestBed.createComponent(OverviewComponent);
    component = fixture.componentInstance;
    opsService = TestBed.inject(OperationsService);
    fixture.detectChanges();
  });

  it('should create overview component', () => {
    expect(component).toBeTruthy();
  });

  it('should render telemetry KPI cards and 7-service fleet table', () => {
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent || '';
    expect(text).toContain('Job sources on');
    expect(text).toContain('New in the last hour');
    expect(text).toContain('Rejected jobs');
    expect(text).toContain('Parts of the site');
    expect(text).toContain('Job collector');
    expect(text).toContain('Job processing');
    expect(text).toContain('Saved jobs');
    expect(text).toContain('Job search');
  });

  it('should trigger burst from overview quick actions', () => {
    spyOn(opsService, 'triggerBurst');
    component.onTriggerBurst();
    expect(opsService.triggerBurst).toHaveBeenCalled();
  });
});
