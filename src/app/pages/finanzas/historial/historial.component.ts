import { Component, ElementRef, HostListener, OnInit, ViewChild } from '@angular/core';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { User } from 'src/app/models/users.model';
import { MetodosService } from 'src/app/services/metodos.service';
import { PaymentsService } from 'src/app/services/payments.service';
import { RifasService } from 'src/app/services/rifas.service';
import { RutasService } from 'src/app/services/rutas.service';
import { UsersService } from 'src/app/services/users.service';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';

import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-historial',
  templateUrl: './historial.component.html',
  styleUrls: ['./historial.component.css']
})
export class HistorialComponent implements OnInit {

  @ViewChild('paymentsViewport') paymentsViewport?: CdkVirtualScrollViewport;
  public pagosList: any[] = [];
  public totalRegistros: number = 0;
  public loadingPagos: boolean = false;
  public paymentRowHeight: number = 76;
  public paymentViewportHeight: number = 560;
  public base_url = environment.base_url; // environment.base_url

  // Listas para llenar los <select>
  public rifasList: any[] = [];
  public vendedoresList: any[] = [];
  public rutasList: any[] = [];
  public metodosList: any[] = [];

  // Objeto Maestro de Filtros
  public filtros: any = {
    desde: 0,
    hasta: 50,
    sort: { fecha: -1 },
    rifa: '',
    vendedor: '',
    ruta: '',
    method: '',
    estado: 'Pendiente',
    fechaInicio: '',
    fechaFin: ''
  };

  public user!: User;

  constructor(
    private activatedRoute: ActivatedRoute,
    private usersService: UsersService,
    private metodosService: MetodosService,
    private rifasService: RifasService,
    private rutasService: RutasService,
    private paymentsService: PaymentsService
  ) { 
    this.user = usersService.user;
  }

  ngOnInit(): void {
    this.updatePaymentsViewportHeight();
    this.cargarListasSelects();

    // Capturamos si la secretaria viene desde un ticket o rifa (usando queryParams)
    this.activatedRoute.queryParams.subscribe(params => {
      if (params['rifaId']) this.filtros.rifa = params['rifaId'];
      if (params['estado']) this.filtros.estado = params['estado'];
      
      this.cargarPagos();
    });
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.updatePaymentsViewportHeight();
  }

  get rangoInicio(): number {
    if (this.pagosList.length === 0) return 0;
    return Number(this.filtros.desde || 0) + 1;
  }

  get rangoFin(): number {
    return Number(this.filtros.desde || 0) + this.pagosList.length;
  }

  private updatePaymentsViewportHeight(): void {
    const winH = typeof window !== 'undefined' ? window.innerHeight : 900;
    const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;

    let ratio = 0.62;
    let minCap = 460;
    if (winW < 768) {
      ratio = 0.58;
      minCap = 400;
    } else if (winW >= 1600) {
      ratio = 0.72;
      minCap = 660;
    } else if (winW >= 1200) {
      ratio = 0.66;
      minCap = 540;
    }

    const maxViewport = Math.max(minCap, Math.round(winH * ratio));
    const contentHeight = this.pagosList.length * this.paymentRowHeight + 8;

    this.paymentViewportHeight = this.pagosList.length > 0
      ? Math.min(contentHeight, maxViewport)
      : 0;

    setTimeout(() => {
      this.paymentsViewport?.checkViewportSize();
    });
  }

  trackByPagoId(index: number, pago: any): string {
    return pago?.payid || pago?._id || String(index);
  }

  // Carga paralela de todas las opciones para los filtros
  cargarListasSelects() {
    // Ejemplo:
    this.rifasService.loadRifas({abierta: true, admin: (this.user.role === 'ADMIN')? this.user.uid! : this.user.admin }).subscribe((res: any) => this.rifasList = res.rifas);
    this.usersService.loadUsers({status: true}).subscribe((res: any) => this.vendedoresList = res.users);
    this.metodosService.loadMetodos({status: true, hasta: 1000}).subscribe((res: any) => this.metodosList = res.metodos);
    this.rutasService.loadRutas({status: true, admin: (this.user.role === 'ADMIN')? this.user.uid! : this.user.admin }).subscribe((res: any) => this.rutasList = res.rutas);
    
  }

  public resumen: any = null;

  /** ================================================================
   *   CAMBIAR PAGINA
  ==================================================================== */
  @ViewChild('mostrar') mostrar!: ElementRef;
  cambiarPagina (valor: number){
    
    this.filtros.desde += valor;

    if (this.filtros.desde < 0) {
      this.filtros.desde = 0;
    }
    
    this.cargarPagos();
    
  }

  limpiarFiltros() {
    this.filtros = {
      desde: 0,
      hasta: 50,
      sort: { fecha: -1 },
      rifa: '',
      vendedor: '',
      ruta: '',
      method: '',
      estado: '',
      fechaInicio: '',
      fechaFin: ''
    };
    this.cargarPagos();
  }

  aplicarFiltros() {
    this.filtros.desde = 0;
    this.filtros.hasta = Number(this.filtros.hasta) || 50;
    this.cargarPagos();
  }

  // --------------------------------------------------------
  // LÓGICA DE CHECKBOXES
  // --------------------------------------------------------
  public pagosSeleccionados: string[] = [];
  togglePago(id: string) {
    const index = this.pagosSeleccionados.indexOf(id);
    if (index === -1) {
      this.pagosSeleccionados.push(id);
    } else {
      this.pagosSeleccionados.splice(index, 1);
    }
  }

  toggleAll(event: any) {
    if (event.target.checked) {
      // CORRECCIÓN: Extraemos el 'payid' en lugar del '_id'
      this.pagosSeleccionados = this.pagosList
        .filter(p => p.estado === 'Pendiente')
        .map(p => p.payid || p._id); // Dejamos el fallback por seguridad
    } else {
      this.pagosSeleccionados = [];
    }
  }

  // --------------------------------------------------------
  // ACCIONES HTTP (CONFIRMAR)
  // --------------------------------------------------------
  confirmarIndividual(pagoId: string) {
    this.pagosSeleccionados = [pagoId];
    this.confirmarLote();
  }

  confirmarLote() {
    if (this.pagosSeleccionados.length === 0) return;

    Swal.fire({
      title: '¿Confirmar transacciones?',
      text: `Se aprobarán ${this.pagosSeleccionados.length} pagos y el dinero ingresará al saldo de los bancos correspondientes.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#28a745',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, confirmar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {

        console.log(this.pagosSeleccionados);
        
        
        this.paymentsService.updatePaymentLote(this.pagosSeleccionados).subscribe((res: any) => {
          Swal.fire('¡Confirmados!', res.msg, 'success');
          
          this.pagosSeleccionados = []; // Limpiamos la selección
          this.cargarPagos(); // Recargamos la tabla para ver los nuevos estados

          // Importante: desmarcar el checkbox maestro visualmente
          const chkAll = document.getElementById('chkAll') as HTMLInputElement;
          if (chkAll) chkAll.checked = false;

        }, err => {
          Swal.fire('Error', err.error.msg, 'error');
        });

      } else {
        // Si cancelan, limpiamos si fue un intento individual
        if (this.pagosSeleccionados.length === 1) this.pagosSeleccionados = [];
      }
    });
  }

  // --------------------------------------------------------
  // ACCIONES HTTP (ANULAR)
  // --------------------------------------------------------
  anularPago(pago: any) {
    Swal.fire({
      title: 'Rechazar o Anular',
      text: `¿Estás seguro de anular el pago por $${pago.equivalencia}? Esta acción afectará el ticket y la cuenta bancaria si ya estaba confirmado.`,
      icon: 'warning',
      input: 'select',
      inputOptions: {
        'Anulado': 'Error de Tipeo / Anular',
        'Rechazado': 'Transferencia Falsa / Rechazar'
      },
      inputPlaceholder: 'Selecciona el motivo',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Procesar',
      cancelButtonText: 'Cancelar',
      inputValidator: (value) => {
        return new Promise((resolve) => {
          if (value !== '') { resolve(''); } 
          else { resolve('Debes seleccionar un motivo'); }
        });
      }
    }).then((result) => {
      if (result.isConfirmed) {
        
        const motivo = result.value;

        // CORRECCIÓN: Usamos pago.payid en la petición HTTP
        const idDelPago = pago.payid || pago._id;

        this.paymentsService.cancelPayment(idDelPago, { estadoCancelacion: motivo }).subscribe((res: any) => {
          Swal.fire('Procesado', res.msg, 'success');
          this.cargarPagos();
        }, err => {
          Swal.fire('Error', err.error.msg, 'error');
        });
      }
    });
  }

  public exportandoExcel: boolean = false;
  // Helper para no duplicar la lógica de filtros y zonas horarias
  private construirPayloadFiltros(): any {
    const payloadQuery: any = {};

    Object.keys(this.filtros).forEach(key => {
      if (this.filtros[key] !== '' && this.filtros[key] !== null) {
        payloadQuery[key] = this.filtros[key];
      }
    });

    if (this.filtros.fechaInicio && this.filtros.fechaFin) {
      const startDate = new Date(`${this.filtros.fechaInicio}T00:00:00`);
      const endDate = new Date(`${this.filtros.fechaFin}T23:59:59.999`);
      payloadQuery.fechaInicio = startDate.toISOString();
      payloadQuery.fechaFin = endDate.toISOString();
    }

    return payloadQuery;
  }

  cargarPagos() {
    this.loadingPagos = true;
    const payloadQuery = this.construirPayloadFiltros();

    this.paymentsService.loadPayments(payloadQuery)
      .pipe(finalize(() => { this.loadingPagos = false; }))
      .subscribe({
        next: ({ pagos, total, resumen }) => {
          this.resumen = resumen ? resumen : null;
          this.pagosList = pagos || [];
          this.totalRegistros = total || 0;
          this.updatePaymentsViewportHeight();
          setTimeout(() => {
            this.paymentsViewport?.checkViewportSize();
            this.paymentsViewport?.scrollToIndex(0);
          });
        },
        error: (error: any) => {
          console.log(error);
        }
      });
  }

  // --------------------------------------------------------
  // EXPORTAR A EXCEL (TODOS LOS REGISTROS FILTRADOS)
  // --------------------------------------------------------
  exportarExcel() {
    if (this.totalRegistros === 0) {
      Swal.fire('Sin datos', 'No hay pagos para exportar con los filtros actuales.', 'info');
      return;
    }

    this.exportandoExcel = true;

    const payloadQuery = this.construirPayloadFiltros();
    payloadQuery.desde = 0;
    payloadQuery.hasta = this.totalRegistros; // Trae todos los registros filtrados (verifica que el backend no limite el máximo)

    this.paymentsService.loadPayments(payloadQuery).subscribe({
      next: ({ pagos, resumen }) => {
        if (!pagos || pagos.length === 0) {
          this.exportandoExcel = false;
          Swal.fire('Sin datos', 'No se encontraron pagos para exportar.', 'info');
          return;
        }

        // 1. Mapear filas con valores numéricos reales en montos y tasa
        const filasPagos = pagos.map((pago: any) => ({
          '# Ticket': pago.ticket?.numero || 'N/A',
          'Cliente / Comprador': pago.cliente?.nombre || pago.nombre || 'Sin registrar',
          'Banco / Método': pago.method?.nombre || 'N/A',
          'Descripción': pago.descripcion || '',
          'Referencia': pago.referencia || '',
          'Monto Local': Number(pago.monto) || 0,
          'Moneda': pago.method?.moneda || '',
          'Tasa': Number(pago.tasa) || 1,
          'Equivalente (USD)': Number(pago.equivalencia) || 0,
          'Fecha': this.formatearFechaExcel(pago.fecha),
          'Vendedor': pago.vendedor?.name || 'N/A',
          'Ruta': pago.ruta?.name || 'Sin Ruta',
          'Estado': pago.estado || ''
        }));

        const workbook = XLSX.utils.book_new();
        const wsPagos = XLSX.utils.json_to_sheet(filasPagos);

        // Anchos de columna cómodos para lectura
        wsPagos['!cols'] = [
          { wch: 12 }, // # Ticket
          { wch: 26 }, // Cliente
          { wch: 20 }, // Banco / Método
          { wch: 24 }, // Descripción
          { wch: 20 }, // Referencia
          { wch: 14 }, // Monto Local
          { wch: 10 }, // Moneda
          { wch: 10 }, // Tasa
          { wch: 18 }, // Equivalente (USD)
          { wch: 22 }, // Fecha
          { wch: 22 }, // Vendedor
          { wch: 18 }, // Ruta
          { wch: 14 }  // Estado
        ];

        // Formato numérico y autofiltro en la tabla
        if (wsPagos['!ref']) {
          wsPagos['!autofilter'] = { ref: wsPagos['!ref'] };
          const range = XLSX.utils.decode_range(wsPagos['!ref']);

          for (let r = 1; r <= range.e.r; r++) {
            const cellMonto = wsPagos[XLSX.utils.encode_cell({ r, c: 5 })];
            if (cellMonto && cellMonto.t === 'n') cellMonto.z = '#,##0.00';

            const cellTasa = wsPagos[XLSX.utils.encode_cell({ r, c: 7 })];
            if (cellTasa && cellTasa.t === 'n') cellTasa.z = '#,##0.00';

            const cellUSD = wsPagos[XLSX.utils.encode_cell({ r, c: 8 })];
            if (cellUSD && cellUSD.t === 'n') cellUSD.z = '$#,##0.00';
          }
        }

        XLSX.utils.book_append_sheet(workbook, wsPagos, 'Historial de Pagos');

        // 2. Segunda hoja: Resumen por método (si el backend lo devolvió)
        if (resumen && resumen.porMetodo?.length > 0) {
          const filasResumen: any[] = resumen.porMetodo.map((m: any) => ({
            'Banco / Método': m._id || 'N/A',
            'Total USD': Number(m.totalUSD) || 0,
            'Total Moneda Local': Number(m.totalMonedaLocal) || 0
          }));

          filasResumen.push({
            'Banco / Método': 'TOTAL GENERAL',
            'Total USD': Number(resumen.granTotalUSD) || 0,
            'Total Moneda Local': ''
          });

          const wsResumen = XLSX.utils.json_to_sheet(filasResumen);
          wsResumen['!cols'] = [{ wch: 24 }, { wch: 16 }, { wch: 20 }];

          if (wsResumen['!ref']) {
            const rRange = XLSX.utils.decode_range(wsResumen['!ref']);
            for (let r = 1; r <= rRange.e.r; r++) {
              const cellTotalUSD = wsResumen[XLSX.utils.encode_cell({ r, c: 1 })];
              if (cellTotalUSD && cellTotalUSD.t === 'n') cellTotalUSD.z = '$#,##0.00';

              const cellTotalLocal = wsResumen[XLSX.utils.encode_cell({ r, c: 2 })];
              if (cellTotalLocal && cellTotalLocal.t === 'n') cellTotalLocal.z = '#,##0.00';
            }
          }

          XLSX.utils.book_append_sheet(workbook, wsResumen, 'Resumen');
        }

        // 3. Nombre de archivo descriptivo según los filtros
        const estado = this.filtros.estado ? this.filtros.estado.toLowerCase() : 'todos';
        const fechaNombre = (this.filtros.fechaInicio && this.filtros.fechaFin)
          ? `${this.filtros.fechaInicio}_a_${this.filtros.fechaFin}`
          : new Date().toISOString().slice(0, 10);

        XLSX.writeFile(workbook, `historial_pagos_${estado}_${fechaNombre}.xlsx`);
        this.exportandoExcel = false;
      },
      error: (err) => {
        console.error('Error al exportar Excel:', err);
        this.exportandoExcel = false;
        Swal.fire('Error', 'No se pudo generar el archivo de Excel.', 'error');
      }
    });
  }

  private formatearFechaExcel(fecha: string | Date): string {
    if (!fecha) return '';
    const d = new Date(fecha);
    if (isNaN(d.getTime())) return '';

    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();

    let horas = d.getHours();
    const minutos = String(d.getMinutes()).padStart(2, '0');
    const ampm = horas >= 12 ? 'PM' : 'AM';
    horas = horas % 12 || 12;

    return `${dd}/${mm}/${yyyy} ${String(horas).padStart(2, '0')}:${minutos} ${ampm}`;
  }

}
