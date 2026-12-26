// frontend-admin/src/app/features/login/login.component.ts
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { AppMode, OperatorRole } from '../../core/models/operations.models';

@Component({
    selector: 'app-login',
    templateUrl: './login.component.html',
    styleUrls: ['./login.component.scss'],
    standalone: false
})
export class LoginComponent implements OnInit {
  selectedMode: AppMode = 'demo';
  selectedRole: OperatorRole = 'ADMIN';

  readonly roles: { role: OperatorRole; help: string }[] = [
    { role: 'ADMIN', help: 'Can change everything' },
    { role: 'OPERATOR', help: 'Can manage jobs and reports' },
    { role: 'READ_ONLY', help: 'Can look, but not change anything' },
  ];

  liveToken = '';
  errorMessage = '';

  constructor(
    public authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.selectedMode = this.authService.currentMode;
    this.selectedRole = this.authService.currentRole;
  }

  setMode(mode: AppMode): void {
    this.selectedMode = mode;
    this.authService.setMode(mode);
  }

  selectRole(role: OperatorRole): void {
    this.selectedRole = role;
    this.authService.switchRole(role);
  }

  onEnterDemo(): void {
    this.authService.setMode('demo');
    this.authService.switchRole(this.selectedRole);
    this.router.navigate(['/overview']);
  }

  async onLoginLive(): Promise<void> {
    if (!this.liveToken.trim()) {
      this.errorMessage = 'Enter your staff access key.';
      return;
    }
    this.errorMessage = '';
    try {
      await this.authService.verifyAndLoginLive(this.liveToken.trim());
      this.router.navigate(['/overview']);
    } catch (err: any) {
      this.errorMessage = this.explain(String(err?.message ?? ''));
    }
  }

  /** Server messages are written for developers; say what the person can do instead. */
  private explain(reason: string): string {
    if (/expired/i.test(reason)) return 'That key has expired. Ask for a new one.';
    if (/fetch|network/i.test(reason)) return 'We could not reach the site. Check your connection and try again.';
    return 'That key did not work. Check it and try again.';
  }
}
