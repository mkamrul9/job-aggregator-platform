// frontend-admin/src/app/layout/sidebar/sidebar.component.ts
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IconName } from '../../shared/icon.component';
import { AuthService } from '../../core/services/auth.service';

@Component({
    selector: 'app-sidebar',
    templateUrl: './sidebar.component.html',
    styleUrls: ['./sidebar.component.scss'],
    standalone: false
})
export class SidebarComponent {
  @Input() mobileOpen = false;
  @Output() closeDrawer = new EventEmitter<void>();

  readonly items: { link: string; label: string; icon: IconName }[] = [
    { link: '/overview', label: 'Overview', icon: 'overview' },
    { link: '/sources', label: 'Job sources', icon: 'sources' },
    { link: '/catalog', label: 'Job listings', icon: 'jobs' },
    { link: '/queues', label: 'Processing', icon: 'processing' },
    { link: '/support', label: 'User reports', icon: 'reports' },
    { link: '/audit', label: 'Activity log', icon: 'activity' },
  ];

  constructor(public authService: AuthService) {}

  onLinkClick(): void {
    if (this.mobileOpen) {
      this.closeDrawer.emit();
    }
  }
}
