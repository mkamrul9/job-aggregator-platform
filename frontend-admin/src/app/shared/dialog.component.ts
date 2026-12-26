// frontend-admin/src/app/shared/dialog.component.ts
import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, ViewChild } from '@angular/core';
import { IconComponent } from './icon.component';

/** Pop-up window. Put buttons in an element marked `dialogActions`. */
@Component({
  selector: 'app-dialog',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="modal-backdrop" (mousedown)="onBackdrop($event)">
      <div #panel class="modal" role="dialog" aria-modal="true" [attr.aria-label]="heading" tabindex="-1">
        <div class="modal-head">
          <div>
            <h2 class="section-title">{{ heading }}</h2>
            <p class="hint">{{ subheading }}</p>
          </div>
          <button type="button" class="btn-icon -mr-2 -mt-1" aria-label="Close" (click)="closed.emit()">
            <app-icon name="close" />
          </button>
        </div>
        <div class="modal-body"><ng-content /></div>
        <div class="modal-foot"><ng-content select="[dialogActions]" /></div>
      </div>
    </div>
  `,
})
export class DialogComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) heading!: string;
  @Input() subheading = '';
  @Output() closed = new EventEmitter<void>();
  @ViewChild('panel') private panel!: ElementRef<HTMLElement>;

  private readonly openedFrom = document.activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    this.panel.nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.openedFrom?.focus?.({ preventScroll: true });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  /** Keeps Tab inside the window while it is open. */
  @HostListener('keydown.tab', ['$event'])
  @HostListener('keydown.shift.tab', ['$event'])
  onTab(event: KeyboardEvent): void {
    const items = this.panel.nativeElement.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select, textarea, a[href]',
    );
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === this.panel.nativeElement)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closed.emit();
  }
}
