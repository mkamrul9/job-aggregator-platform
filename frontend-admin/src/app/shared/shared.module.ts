// frontend-admin/src/app/shared/shared.module.ts
import { NgModule } from '@angular/core';
import { DialogComponent } from './dialog.component';
import { IconComponent } from './icon.component';
import { LabelPipe, WhenPipe } from './text.pipes';

const PARTS = [DialogComponent, IconComponent, LabelPipe, WhenPipe];

@NgModule({ imports: PARTS, exports: PARTS })
export class SharedModule {}
