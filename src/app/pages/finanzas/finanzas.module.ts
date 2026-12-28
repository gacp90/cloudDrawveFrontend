import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ScrollingModule } from '@angular/cdk/scrolling';

import { FinanzasRoutingModule } from './finanzas-routing.module';
import { HistorialComponent } from './historial/historial.component';
import { ReportesComponent } from './reportes/reportes.component';
import { FormsModule } from '@angular/forms';


@NgModule({
  declarations: [
    HistorialComponent,
    ReportesComponent
  ],
  exports:[
    HistorialComponent,

  ],
  imports: [
    CommonModule,
    FinanzasRoutingModule,
    FormsModule,
    ScrollingModule
  ]
})
export class FinanzasModule { }
