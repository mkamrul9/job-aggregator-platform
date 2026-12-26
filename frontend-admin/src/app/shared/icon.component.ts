// frontend-admin/src/app/shared/icon.component.ts
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

const PATHS = {
  overview: 'M4 13h6V4H4v9Zm0 7h6v-4H4v4Zm10 0h6v-9h-6v9Zm0-16v4h6V4h-6Z',
  sources: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.500 18.400 12 21c-2.500-2.600-3.800-5.700-3.800-9S9.500 5.600 12 3Z',
  jobs: 'M4 8h16v11H4V8Zm5 0V5h6v3M4 13h16',
  processing: 'M20 11a8 8 0 0 0-14-4.500L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4.500L20 15m0 5v-5h-5',
  reports: 'M5 21V4h11l-1.500 4L16 12H5',
  activity: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
  chevron: 'm6 9 6 6 6-6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  external: 'M14 5h5v5M19 5l-8 8M11 6H5v13h13v-6',
  signout: 'M10 5H5v14h5M15 8l4 4-4 4M19 12H9',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 4 4',
};

export type IconName = keyof typeof PATHS;

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="size" [attr.height]="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path [attr.d]="path" />
    </svg>
  `,
  styles: [':host { display: inline-flex; flex-shrink: 0; }'],
})
export class IconComponent {
  @Input({ required: true }) name!: IconName;
  @Input() size = 20;

  get path(): string {
    return PATHS[this.name];
  }
}
