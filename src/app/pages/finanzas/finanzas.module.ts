import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { FinanzasRoutingModule } from './finanzas-routing.module';
import { HistorialComponent } from './historial/historial.component';
import { ReportesComponent } from './reportes/reportes.component';
import { FormsModule } from '@angular/forms';
import { ImagenPipe } from 'src/app/pipes/imagen.pipe';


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
    FormsModule
  ]
})
export class FinanzasModule { }
