import { Component, ElementRef, HostListener, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import Swal from 'sweetalert2';

import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

// EXCEL
import * as XLSX from 'xlsx';

import SwiperCore, { FreeMode, Navigation, Pagination, Scrollbar, A11y, Autoplay, EffectFade } from 'swiper';
// install Swiper modules
SwiperCore.use([FreeMode, Navigation, Pagination, Scrollbar, A11y, Autoplay, EffectFade]);

import { _metodos, Rifa } from 'src/app/models/rifas.model';
import { Ruta } from 'src/app/models/rutas.model';
import { Ticket, _pagos } from 'src/app/models/ticket.model';
import { User } from 'src/app/models/users.model';
import { Movimiento } from 'src/app/models/movimientos.model';

import { FileUploadService } from 'src/app/services/file-upload.service';
import { RifasService } from 'src/app/services/rifas.service';
import { RutasService } from 'src/app/services/rutas.service';
import { TicketsService } from 'src/app/services/tickets.service';
import { UsersService } from 'src/app/services/users.service';
import { MovimientosService } from 'src/app/services/movimientos.service';
import { WhatsappService } from 'src/app/services/whatsapp.service';

import { environment } from '../../../environments/environment';
import { BluetoothService } from 'src/app/services/bluetooth.service';
import { WatiService } from 'src/app/services/wati.service';
import { NgxPrinterService } from 'ngx-printer';
import { ClientesService } from 'src/app/services/clientes.service';
import { Client } from 'src/app/models/clientes.model';
import { SmsService } from 'src/app/services/sms.service';
import { Venta } from 'src/app/models/ventas.model';
import { VentasService } from 'src/app/services/ventas.service';
import { TemplatesService } from 'src/app/services/templates.service';
import { ChatService } from 'src/app/services/chat.service';
import { MetodosService } from 'src/app/services/metodos.service';
import { Metodo } from 'src/app/models/metodos.model';
import { PaymentsService } from 'src/app/services/payments.service';

interface templateIn{
  id: string,
  elementName: string,
  category: string,
  subCategory: string,
  catalogInfo: string,
  customParams: any[],
  status: string,
  body: string,
  bodyOriginal: string,
  header: any,
  footer: any,
}

@Component({
  selector: 'app-rifa',
  templateUrl: './rifa.component.html',
  styleUrls: ['./rifa.component.css']
})
export class RifaComponent implements OnInit {

  public user!: User;
  public base_url = environment.base_url;
  public local_url = environment.local_url;
  public client = environment.client || false;
  public mostrarHoraGlobal: boolean = false;

  public permisos: boolean = false;

  constructor(  private activatedRoute: ActivatedRoute,
                private usersService: UsersService,
                private rifasService: RifasService,
                private ticketsService: TicketsService,
                private rutasService: RutasService,
                private movimientosService: MovimientosService,
                private fileUploadService: FileUploadService,
                private whatsappService: WhatsappService,
                private bluetoothService: BluetoothService,
                private watiService: WatiService,
                private fb: FormBuilder,
                private clientesService: ClientesService,
                private smsService: SmsService,
                private templatesServices: TemplatesService,
                private chatService: ChatService,
                private ventasService: VentasService,
                private printerService: NgxPrinterService,
                private metodosServices: MetodosService,
                private paymentsService: PaymentsService
              ){

    this.user = usersService.user;
    this.modulos = smsService.modulos;
    this.internalApiKey = this.usersService.user.internalApiKey!;

    
    activatedRoute.params.subscribe( ({id}) => {
      this.loadRifa(id);      
    });

  }

  ngOnInit(): void {  

    this.updateTicketGridLayout();
    this.loadMetodos();
    
  }

  /** ======================================================================
   * LOAD METODOS
  ====================================================================== */
  public metodos: Metodo[] = []
  public queryMetodo: any = {
    desde: 0,
    hasta: 100,
    status: true,
    sort: {}
  };

  loadMetodos(){
  
    this.metodosServices.loadMetodos(this.query)
      .subscribe({
        next: ({metodos}) => {
          this.metodos = metodos;
        },
        error: (err) => {
          Swal.fire('Error', err.error.msg, 'error');
        }
    })  
  }

  /** ======================================================================
   * LOAD GANADOR
  ====================================================================== */

  loadGanador(){

    this.ticketsService.loadTickets({rifa: this.rifa.rifid, ganador: true})
        .subscribe( ({tickets}) => {

          this.ganador = tickets[0];

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ================================================================
   *  BUSCAR CLIENTES (MODALES DE RESERVA / ASIGNACIÓN)
  ==================================================================== */
  @ViewChild ('searchIC') searchIC!:ElementRef;
  @ViewChild ('searchICC') searchICC!:ElementRef;
  public listClients: Client[] = [];
  public loadingClientsModal: boolean = false;
  public modalClientSearchTerm: string = '';
  private modalClientSearchTimer: any = null;
  private modalClientSearchReqId: number = 0;

  searchClients(busqueda: string, immediate: boolean = false){
    this.modalClientSearchTerm = busqueda || '';

    if (this.modalClientSearchTimer) {
      clearTimeout(this.modalClientSearchTimer);
      this.modalClientSearchTimer = null;
    }

    const clean = this.modalClientSearchTerm.trim();

    if (clean.length < 2) {
      this.modalClientSearchReqId++;
      this.listClients = [];
      this.loadingClientsModal = false;
      return;
    }

    this.loadingClientsModal = true;

    const execute = () => {
      const reqId = ++this.modalClientSearchReqId;
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = { $regex: escaped, $options: 'i' };

      const query: any = {
        desde: 0,
        hasta: 30,
        status: true,
        $or: [
          { telefono: regex },
          { nombre: regex },
          { correo: regex },
          { cedula: regex },
          { direccion: regex }
        ]
      };

      this.clientesService.loadClientes(query)
        .pipe(
          finalize(() => {
            if (reqId === this.modalClientSearchReqId) {
              this.loadingClientsModal = false;
            }
          })
        )
        .subscribe({
          next: ({clientes}) => {
            if (reqId !== this.modalClientSearchReqId) {
              return;
            }
            this.listClients = clientes || [];
          },
          error: (err) => {
            if (reqId !== this.modalClientSearchReqId) {
              return;
            }
            this.listClients = [];
            Swal.fire('Error', err?.error?.msg || 'No se pudieron buscar clientes', 'error');
          }
        });
    };

    if (immediate) {
      execute();
    } else {
      this.modalClientSearchTimer = setTimeout(execute, 300);
    }
  }

  clearModalClientSearch(){
    if (this.modalClientSearchTimer) {
      clearTimeout(this.modalClientSearchTimer);
      this.modalClientSearchTimer = null;
    }
    this.modalClientSearchReqId++;
    this.modalClientSearchTerm = '';
    this.listClients = [];
    this.loadingClientsModal = false;
    if (this.searchIC?.nativeElement) {
      this.searchIC.nativeElement.value = '';
    }
    if (this.searchICC?.nativeElement) {
      this.searchICC.nativeElement.value = '';
    }
  }

  /** ================================================================
   *  ADD ADVERTENCIAS CLIENTE
  ==================================================================== */
  addAlerts(cid: string){
    document.getElementById('modalTicket')?.setAttribute('inert', '');
    

    Swal.fire({
      title: "Agrega advertencias sobre este clientes para notificaciones futuras o en las proximas rifas.",
      input: "text",
      inputAttributes: {
        autocapitalize: 'off'
      },
      showCancelButton: true,
      confirmButtonText: 'Agregar',
      showLoaderOnConfirm: true,
       preConfirm: (resp)=> {

        return resp;

       }
      
    }).then((result) => {

      if (!result.isConfirmed ) {
        document.getElementById('modalTicket')?.removeAttribute('inert');
        return;
      }

      this.clientesService.updateCliente({alerts: result.value}, cid)
          .subscribe( () =>{

            Swal.fire('Estupendo', 'Se ha agregado la advertencia a este cliente exitosamente', 'success');
            document.getElementById('modalTicket')?.removeAttribute('inert');

          }, (err) => {
            console.log(err);
            document.getElementById('modalTicket')?.removeAttribute('inert');
            Swal.fire('Error', err.error.msg, 'error');            
          })

    });

  }

  /** ================================================================
   *  SELECCIONAR CLIENTE
  ==================================================================== */
  selectClient(client: Client){
    
    if (client.alerts) {
      Swal.fire( 'Atención', client.alerts, 'warning');
    }

    this.searchIC.nativeElement.value = '';
    this.listClients = [],

    this.ticketUpdate.setValue({
      tid: this.ticketSelected.tid!,
      nombre: client.nombre,
      telefono: client.codigo + client.telefono,
      cedula: client.cedula,
      direccion: client.direccion,
      ruta: (client.ruta)? client.ruta._id!:'',
      estado: this.ticketSelected.estado,
      nota: this.ticketSelected.nota || '',
      vendedor: this.user.uid!,
      cobrador: (!this.ticketSelected.cobrador)? this.user.uid! :this.ticketSelected.cobrador._id! || this.ticketSelected.cobrador.uid! ,
      monto: this.ticketSelected.monto,
      disponible: false,
      cliente: client.cid!
    })    

  }

  /** ================================================================
   *  SELECCIONAR CLIENTE Agrupado
  ==================================================================== */
  selectClient2(client: Client){

    this.searchICC.nativeElement.value = '';
    this.listClients = []

    this.ticketUpdate.setValue({
      tid: '',
      nombre: client.nombre,
      telefono: client.codigo + client.telefono,
      cedula: client.cedula,
      direccion: client.direccion,
      ruta: (client.ruta)? client.ruta._id!:'',
      estado: 'Disponible',
      nota: '',
      vendedor: this.user.uid!,
      cobrador: this.user.uid!,
      monto: this.rifa.monto,
      disponible: false,
      cliente: client.cid!
    })    

  }

  /** ================================================================
   *  ACTUALIZAR FECHA
  ==================================================================== */
  @ViewChild('upDate') upDate!: ElementRef;
  actualizarFecha( fecha: any ){
    

    if (fecha.length === 0) {
      Swal.fire('Atención', 'Debes de asignar la nueva fecha de la rifa para actualizarla', 'warning');
      return;
    }

    Swal.fire({
      title: "Estas seguro?",
      text: "De actualizar la fecha de la rifa!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Si, actualizar!",
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        
        fecha = new Date(fecha);

        this.rifasService.updateRifa( {fecha}, this.rifa.rifid! )
            .subscribe( ({ rifa }) => {

              this.rifa.fecha = rifa.fecha;
              this.upDate.nativeElement.value = '';
              Swal.fire('Estupendo', 'Se ha actualizado la fecha exitosamente!', 'success');

            }, (err) => {
              console.log(err);
              Swal.fire('Error', err.error.msg, 'error');
              
            })

      }
    });    

  }

  /** ================================================================
   *  CERRAR RIFA
  ==================================================================== */
  close(abierta: boolean){
    
    let textL;

    if (abierta) {
      abierta = false;
      textL = 'cerrar';

    }else{
      abierta = true;
      textL = 'abrir';
    }

    Swal.fire({
      title: "Estas seguro?",
      text: `De ${textL} la venta de tickets`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: `Si, ${textL}`,
      cancelButtonText: 'Cancelar'
    }).then((result) => {

      if (!result.isConfirmed) {
        return;
      }
      
      this.rifasService.updateRifa({abierta}, this.rifa.rifid!)
          .subscribe( ({rifa}) => {

            this.rifa.abierta = rifa.abierta;
            Swal.fire('Estupendo', 'Se ha actualizado la rifa exitosamente', 'success');

          }, (err) => {
            console.log(err);
            Swal.fire('Error', err.error.msg, 'error');            
          })

    });

  }

  /** ======================================================================
   * LOAD VENDEDORES
  ====================================================================== */
  public vendedores: User[] = [];

  loadVendedores(){

    const query:any = {
      desde: 0,
      hasta: 100000,
      admin: this.rifa.admin,
    }

    this.usersService.loadUsers(query)
        .subscribe( ({ users }) => {

          this.vendedores = users;

        }, (err) => { Swal.fire('Error', err.error.msg, 'error') });

  }

  /** ======================================================================
   * LOAD RUTAS
  ====================================================================== */
  public rutas: Ruta[] = [];
  loadRutas(){    

    let admin = this.rifa.admin;

    this.rutasService.loadRutas({admin, status: true})
        .subscribe( ({rutas, total}) => {          
          this.rutas = rutas;          
        });

  }

  /** ======================================================================
   * LOAD RIFA ID
  ====================================================================== */
  public rifa!: Rifa;
  loadRifa(id: string){

    this.rifasService.loadRifaID(id)
        .subscribe( ({rifa}) => {

          this.rifa = rifa;
          this.query.rifa = rifa.rifid!;
          
          if(this.user.role === 'STAFF'){
            this.permisos = false;
          }

          if(this.user.role === 'ADMIN' || this.user.uid === this.rifa.admin.uid){
            this.permisos = true;
          }

          if(this.user.role === 'SUPER' && this.user.admin._id === this.rifa.admin.uid){
            this.permisos = true;
          }

          this.loadTickets();
          // LOAD VENDEDORES
          this.loadVendedores();
          // LOAD RUTAS
          this.loadRutas();

          this.newRifaForm.setValue({
            name: this.rifa.name,
            monto: this.rifa.monto.toString(),
            loteria: this.rifa.loteria,
            descripcion: this.rifa.descripcion,
            promocion: this.rifa.promocion,
            comision: this.rifa.comision,
            visible: this.rifa.visible,
            lista: this.rifa.lista,
            min: this.rifa.min,
            max: this.rifa.max,
            config: {
              amountSeleted: this.rifa.config?.amountSeleted || false,
              dateSeleted: this.rifa.config?.dateSeleted || false
            }
          })

          this.loadGanador();

          if (this.user.wati) {
            this.loadTemplates();
          }
          

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');
          
        })

  }

  /** ======================================================================
   * LOAD PLANTILLAS WATI
  ====================================================================== */
  public templates: any[] = [];
  loadTemplates(){

    this.watiService.loadPlantilla(this.user.watitoken!, this.user.watilink!)
        .subscribe( (resp: any) => {
          
          for (const temp of resp.messageTemplates) {
            
            if (temp.status === "APPROVED") {
              this.templates.push(temp)
            }

          }          
          
        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error, 'error');          
        })

  }

  /** ======================================================================
   * UPDATE RIFA
  ====================================================================== */
  public newRifaFormSubmitted: boolean = false;
  public newRifaForm = this.fb.group({
    name: ['', [Validators.required]],
    monto: ['', [Validators.required]],
    promocion: 0,
    comision: 0,
    loteria: ['', [Validators.required]],
    descripcion: ['', [Validators.required]],
    visible: false,
    lista: true,
    min: [1, [Validators.min(1)]],
    max: 50,
    config: this.fb.group({
      amountSeleted: [false],
      dateSeleted: [false]
    })
  })

  update(){

    this.newRifaFormSubmitted = true;

    if (this.newRifaForm.invalid) {
      return;
    }

    this.rifasService.updateRifa(this.newRifaForm.value, this.rifa.rifid!)
        .subscribe( ({rifa}) => {          
          
          this.newRifaFormSubmitted = false;

          this.rifa.name = rifa.name;
          this.rifa.monto = rifa.monto;
          this.rifa.promocion = rifa.promocion;
          this.rifa.comision = rifa.comision;
          this.rifa.loteria = rifa.loteria;
          this.rifa.lista = rifa.lista;
          this.rifa.descripcion = rifa.descripcion;
          this.rifa.config = rifa.config;
          
          Swal.fire('Estupendo', 'Se ha actualizado la rifa exitosamente', 'success');

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ======================================================================
   * VALIDATE RIFA
  ====================================================================== */
  validate(campo: string): boolean{

    if (this.newRifaFormSubmitted && this.newRifaForm.get(campo)?.invalid) {
      return true;
    }else{
      return false;
    }

  }


  /** ======================================================================
   * LOAD TICKETS
  ====================================================================== */
  @ViewChild('ticketsViewport') ticketsViewport?: CdkVirtualScrollViewport;

  public tickets: Ticket[] = [];
  public ticketRows: Ticket[][] = [];
  public ticketColumns: number = 4;
  public ticketRowHeight: number = 72;
  public ticketViewportHeight: number = 560;
  public total: number = 0;
  public disponibles: number = 0;
  public apartados: number = 0;
  public pagados: number = 0;
  public loadingTickets: boolean = false;
  public loadingTicketsLabel: string = 'Cargando tickets...';
  private ticketsReqId: number = 0;
  public query: any = {
    desde: 0,
    hasta: 1000,
    sort: {numero: 1}
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.updateTicketGridLayout();
  }

  private updateTicketGridLayout(): void {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1200;
    let cols = 4;
    let rowHeight = 68;

    if (width < 360) {
      cols = 3;
      rowHeight = 68;
    } else if (width < 576) {
      cols = 4;
      rowHeight = 68;
    } else if (width < 768) {
      cols = 5;
      rowHeight = 72;
    } else if (width < 992) {
      cols = 6;
      rowHeight = 74;
    } else if (width < 1200) {
      cols = 7;
      rowHeight = 76;
    } else if (width < 1400) {
      cols = 9;
      rowHeight = 76;
    } else {
      cols = 11;
      rowHeight = 76;
    }

    const changed = cols !== this.ticketColumns || rowHeight !== this.ticketRowHeight;
    this.ticketColumns = cols;
    this.ticketRowHeight = rowHeight;

    if (changed) {
      this.rebuildTicketRows(false);
    }
  }

  private rebuildTicketRows(scrollToTop: boolean = false): void {
    const rows: Ticket[][] = [];
    const cols = Math.max(1, this.ticketColumns);

    for (let i = 0; i < this.tickets.length; i += cols) {
      rows.push(this.tickets.slice(i, i + cols));
    }

    this.ticketRows = rows;

    const maxViewport = (typeof window !== 'undefined' && window.innerWidth < 768) ? 500 : 580;
    this.ticketViewportHeight = rows.length > 0
      ? Math.min(rows.length * this.ticketRowHeight + 12, maxViewport)
      : 0;

    setTimeout(() => {
      this.ticketsViewport?.checkViewportSize();
      if (scrollToTop) {
        this.ticketsViewport?.scrollToIndex(0);
      }
    });
  }

  trackByRowIndex(index: number): number {
    return index;
  }

  trackByTicketId(_index: number, ticket: Ticket): string {
    return ticket.tid || ticket._id || ticket.numero;
  }

  get estadoActivo(): string {
    return this.query.estado || 'total';
  }

  getPorcentajeTickets(cantidad: number): number {
    if (!this.total || this.total <= 0) {
      return 0;
    }
    return Math.round((cantidad / this.total) * 100);
  }

  loadTickets(loadingLabel: string = 'Actualizando tickets...'){

    this.query.rifa = this.rifa.rifid!;

    if (this.user.role === 'STAFF') {
      if (!this.query.estado) {
        this.query.estado = 'Disponible';
      }
    }

    const reqId = ++this.ticketsReqId;
    this.loadingTicketsLabel = loadingLabel;
    this.loadingTickets = true;

    this.ticketsService.loadTickets(this.query)
        .pipe(
          finalize(() => {
            if (reqId === this.ticketsReqId) {
              this.loadingTickets = false;
            }
          })
        )
        .subscribe( ({tickets, total, disponibles, apartados, pagados}) => {

          if (reqId !== this.ticketsReqId) {
            return;
          }

          this.tickets = tickets;
          this.total = total;
          this.disponibles = disponibles;
          this.apartados = apartados;
          this.pagados = pagados;
          this.rebuildTicketRows(true);

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err?.error?.msg || 'No se pudieron cargar los tickets', 'error');          
        })

  }

  /** ======================================================================
   * LOAD TICKETS POR ESTADO
  ====================================================================== */
  searchEstado(estado: string){

    const labels: Record<string, string> = {
      total: 'Cargando todos los tickets...',
      Disponible: 'Filtrando disponibles...',
      Apartado: 'Filtrando apartados...',
      Pagado: 'Filtrando pagados...'
    };

    if (estado === 'total') {
      delete this.query.estado;  
      delete this.query.pagos;  
      delete this.query.$expr;  
    }else{
      this.query.estado = estado;

      if (this.user.role === 'STAFF' && estado !== 'Disponible') {
        this.query.vendedor = this.user.uid;
      }else{
        delete this.query.vendedor;
      }
    }   

    this.loadTickets(labels[estado] || 'Filtrando tickets...');

  }

  /** ================================================================
   *   CAMBIAR PAGINA
  ==================================================================== */
  @ViewChild('mostrar') mostrar!: ElementRef;
  cambiarPagina (valor: number){
    
    this.query.desde += valor;

    if (this.query.desde < 0) {
      this.query.desde = 0;
    }
    
    this.loadTickets();
    
  }

  /** ================================================================
   *   CHANGE LIMITE
  ==================================================================== */
  limiteChange( cantidad: any ){
    this.query.hasta = Number(cantidad);    
    this.loadTickets();
  }

  /** ================================================================
   *   SELECT TICKET
  ==================================================================== */
  public paymentsTicket: _pagos[] = [];
  public totalPaid: number = 0;
  public loadingTicket: boolean = false;
  public ticketSelected!: Ticket;
  public ticketWhatsapp: string = '';

  // Variables nuevas para controlar el modo Individual vs Consolidado
  verTodosTickets: boolean = false;
  todosLosPagosCliente: any[] = [];
  numerosMostrar: string = '';
  montoMostrar: number = 0;
  estadoMostrar: string = '';

  selectTicket(ticket: Ticket) {
    this.loadingTicket = true;
    this.paymentsTicket = [];
    this.totalPaid = 0;
    this.pagosDelTicket = [];
    this.ticketsCliente = [];
    this.todosLosPagosCliente = [];
    this.verTodosTickets = false; // Por defecto abre en vista unitaria

    this.ticketsService.loadTicketID(ticket.tid!)
      .subscribe(({ ticket, ticketsCliente, pagosCliente }: any) => {          
      
        this.ticketSelected = ticket;
        this.ticketsCliente = ticketsCliente || [];
        this.todosLosPagosCliente = pagosCliente || [];

        // Calculamos la vista inicial (Unitaria)
        this.actualizarVistaTicket();
        
        this.tickets.map((tic) => {
          if (tic.tid === (this.ticketSelected.tid || this.ticketSelected._id)) {
            tic.estado = this.ticketSelected.estado;
          }
        });

        setTimeout(() => {
          if (ticket.disponible) {
            this.ticketUpdate.reset({
              tid: ticket.tid!,
              estado: 'Disponible',
              vendedor: this.user.uid!,
              disponible: true
            });
            this.loadingTicket = false;
            return;
          }

          this.loadingTicket = false;
          this.ticketUpdate.setValue({
            tid: ticket.tid!,
            nombre: ticket.nombre,
            telefono: ticket.telefono,
            cedula: ticket.cedula,
            direccion: ticket.direccion || '',
            ruta: (ticket.ruta) ? ticket.ruta._id! : '',
            estado: ticket.estado,
            nota: ticket.nota || '',
            vendedor: this.user.uid!,
            monto: ticket.monto,
            disponible: false,
            cliente: (ticket.cliente) ? ticket.cliente : null,
            cobrador: (ticket.cobrador) ? ticket.cobrador! : ticket.vendedor._id! || ticket.vendedor.uid!
          });
        }, 1000);

      });
  }

  // Función que se ejecuta al cargar y cada vez que el usuario cambia el Toggle
  actualizarVistaTicket() {
    const idActual = this.ticketSelected.tid || this.ticketSelected._id;

    if (this.verTodosTickets && this.ticketsCliente.length > 1) {
      // ==========================================
      // MODO CONSOLIDADO: TODOS LOS TICKETS
      // ==========================================
      this.numerosMostrar = this.ticketsCliente.map(t => `#${t.numero}`).join(', ');
      this.montoMostrar = this.ticketsCliente.reduce((acc, t) => acc + (t.monto || 0), 0);
      this.totalPaid = this.ticketsCliente.reduce((acc, t) => acc + (t.totalPagado || 0), 0);
      
      // Mostramos todos los pagos de todos sus tickets
      this.pagosDelTicket = this.todosLosPagosCliente;
      this.paymentsTicket = []; // Limpiamos legacy o puedes concatenarlos si aún hay viejos

      // Si todos están pagados dice Pagado, si alguno debe dice Abonado/Pendiente
      const restaTotal = this.montoMostrar - this.totalPaid;
      this.estadoMostrar = restaTotal <= 0 ? 'Pagado' : 'Abonado';

    } else {
      // ==========================================
      // MODO UNITARIO: SOLO EL TICKET SELECCIONADO
      // ==========================================
      this.numerosMostrar = `#${this.ticketSelected.numero}`;
      this.montoMostrar = this.ticketSelected.monto || 0;
      this.totalPaid = this.ticketSelected.totalPagado || 0;
      this.estadoMostrar = this.ticketSelected.estado;
      this.paymentsTicket = this.ticketSelected.pagos || [];

      // Filtramos en memoria solo los pagos que pertenecen a este ticket
      if (this.todosLosPagosCliente.length > 0) {
        this.pagosDelTicket = this.todosLosPagosCliente.filter(
          p => (p.ticket?._id || p.ticket) === idActual
        );
      } else if (this.ticketSelected.estado !== 'Disponible') {
        // Respaldo por si aún no actualizas el backend con pagosCliente
        this.cargarPagosDelTicket(idActual!);
      }
    }

    // Reconstruimos el mensaje de WhatsApp con los valores calculados
    let hora = new Date(this.rifa.fecha).getHours();
    let forma = 'AM';
    if (hora > 12) {
      hora -= 12;
      forma = 'PM';
    }
    const minutos = new Date(this.rifa.fecha).getMinutes().toString().padStart(2, '0');
    const etiquetaTicket = (this.verTodosTickets && this.ticketsCliente.length > 1) 
      ? `*Tickets (${this.ticketsCliente.length}):*` 
      : `*Ticket:*`;

    this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n${this.rifa.name} \n${etiquetaTicket} ${this.numerosMostrar} \n*Valor Total:* $${this.montoMostrar.toFixed(2)} \n*Pagado:* $${this.totalPaid.toFixed(2)} \n*Resta:* $${(this.montoMostrar - this.totalPaid).toFixed(2)} \n*Agencia:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth() + 1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${minutos} ${forma}`;
  }



  selectTicket2(ticket: Ticket){

    this.loadingTicket = true;
    this.paymentsTicket = [];
    this.totalPaid = 0;
    this.pagosDelTicket = [];
    this.ticketsCliente = [];

    this.ticketsService.loadTicketID(ticket.tid!)
    .subscribe( ({ticket, ticketsCliente, pagosCliente}) => {          
      
          this.ticketSelected = ticket;
          this.paymentsTicket = ticket.pagos;
          this.ticketsCliente = ticketsCliente;
          this.pagosDelTicket = pagosCliente;

          if (this.paymentsTicket.length > 0) {
            for (const paid of this.paymentsTicket) {
              this.totalPaid += paid.monto;
            }            
          }

          this.totalPaid = ticket.totalPagado!;


          let hora = new Date(this.rifa.fecha).getHours();
          let forma = 'AM';

          if (hora > 12) {
            hora -= 12;
            forma = 'PM';
          }

          if(ticket.estado !== 'Disponible'){
            this.cargarPagosDelTicket(ticket.tid! || ticket._id!);
          }
          
          this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n ${this.rifa.name} \n*Ticket:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Agencia:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma}  `;
          // this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n*Premio:* ${this.rifa.name} \n*Numero:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Loteria:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma}  \n\n Ticket ${this.ticketSelected.estado}, para estar enterado de nuestros sorteos, sigue nuestro canal de Whatsapp e Instagram abajo de dejo los links suerte. \n\n **Instagram** \nhttps://instagram.com/r_aurinegros \n\n **Whatsapp** \n https://whatsapp.com/channel/0029VbAM4QN5fM5hiVUOgQ0N`;
          
          this.tickets.map((tic) => {
            if (tic.tid === (this.ticketSelected.tid || this.ticketSelected._id)) {
              tic.estado = this.ticketSelected.estado;
            }
          });

          setTimeout( () =>{

            if (ticket.disponible) {
              this.ticketUpdate.reset({
                tid: ticket.tid!,
                estado: 'Disponible',
                vendedor: this.user.uid!,
                disponible: true
              });
              this.loadingTicket = false;
              return;
            }

            this.loadingTicket = false;
            this.ticketUpdate.setValue({
              tid: ticket.tid!,
              nombre: ticket.nombre,
              telefono: ticket.telefono,
              cedula: ticket.cedula,
              direccion: ticket.direccion || '',
              ruta: (ticket.ruta)? ticket.ruta._id!:'',
              estado: ticket.estado,
              nota: ticket.nota || '',
              vendedor: this.user.uid!,
              monto: ticket.monto,
              disponible: false,
              cliente: (ticket.cliente)? ticket.cliente: null,
              cobrador: (ticket.cobrador)? ticket.cobrador! : ticket.vendedor._id! || ticket.vendedor.uid!
            })
  
            
          },1000 )

          


        })

  }

  /** ================================================================
   *   RESERVE TICKET
  ==================================================================== */
  public ticketUpdateSubmitted: boolean = false;
  public ticketUpdate: any = this.fb.group({
    tid: [''],
    nombre: ['', [Validators.required]],
    telefono: ['', [Validators.required]],
    cedula: ['', [Validators.required]],
    direccion: ['', [Validators.required]],
    ruta: ['', [Validators.required]],
    estado: 'Disponible',
    nota: '',
    vendedor: '',
    monto: ['', [Validators.required]],
    disponible: false,
    cliente: null,
    cobrador: 'null'
  })

  
  reserveTicket(){

    this.ticketUpdateSubmitted = true;
    
    if (this.ticketUpdate.invalid) {
      return;
    }

    if (this.ticketUpdate.value.estado === 'Disponible') {
      this.ticketUpdate.value.disponible = false;
      Swal.fire('Atención', 'Si el ticket esta disponible, no se puede reservar, limpiar el ticket para reservarlo', 'warning');
      return;
    }
    
    if (this.ticketUpdate.value.ruta === '') {
      this.ticketUpdate.value.disponible = false;
      Swal.fire('Atención', 'Debes de seleccionar una ruta', 'success');
      return;
    }

    if (this.ticketUpdate.value.monto < 0) {
      this.ticketUpdate.value.disponible = false;
      Swal.fire('Atención', 'El monto debe ser un valor positivo', 'success');
      return;
    }

    if (this.ticketUpdate.value.cobrador === 'null') {
      this.ticketUpdate.value.disponible = false;
      Swal.fire('Atención', 'Debes de seleccionar un cobrador', 'success');
      return;
    }

    let formData: any = {
      ticketIds: [this.ticketUpdate.value.tid],
      nombre: this.ticketUpdate.value.nombre,
      telefono: this.ticketUpdate.value.telefono,
      cedula: this.ticketUpdate.value.cedula,
      direccion: this.ticketUpdate.value.direccion,
      ruta: this.ticketUpdate.value.ruta,
      estado: this.ticketUpdate.value.estado,
      nota: this.ticketUpdate.value.nota,
      vendedor: this.ticketUpdate.value.vendedor,
      monto: this.ticketUpdate.value.monto,
      cliente: this.ticketUpdate.value.cliente,
      rifa: this.rifa.rifid || this.rifa._id,
      cobrador: this.ticketUpdate.value.cobrador
    }
    
    this.ticketsService.reserveTickets(formData).subscribe({
      next: (resp: any) => {        

        // 2. Evaluamos si el único ticket enviado cayó en exitosos o fallidos
        if (resp.exitosos && resp.exitosos.length > 0) {
          const ticketReservado = resp.exitosos[0];          

          // Actualizamos la tabla visual
          this.tickets.map((tic) => {
            if (tic.tid === ticketReservado.id) {
              tic.estado = ticketReservado.estado;
              tic.nombre = formData.nombre;
              tic.fecha = ticketReservado.fecha;
            }
          });

          this.ticketUpdateSubmitted = false;

          // Reconstruimos el ticket seleccionado para el mensaje de WhatsApp
          this.ticketSelected = { 
            ...this.ticketUpdate.value,
            numero: ticketReservado.numero,
            estado: ticketReservado.estado,
            fecha: ticketReservado.fecha,
          };

          // Formateo seguro de hora AM/PM
          let hora = new Date(this.rifa.fecha).getHours();
          let minutos = new Date(this.rifa.fecha).getMinutes().toString().padStart(2, '0'); // Evita que los minutos salgan como "5" en vez de "05"
          let forma = 'AM';
          
          if (hora >= 12) {
            if (hora > 12) hora -= 12;
            forma = 'PM';
          } else if (hora === 0) {
            hora = 12;
          }
          
          this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n ${this.rifa.name} \n*Ticket:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Agencia:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${minutos} ${forma}  `;
          
          Swal.fire('Estupendo', 'Se ha reservado el ticket exitosamente', 'success');

        } else if (resp.fallidos && resp.fallidos.length > 0) {
          // El ticket fue tomado por otra persona milisegundos antes
          Swal.fire('Lo sentimos', `Este ticket ya fue reservado por otra persona.`, 'error');
          this.ticketUpdateSubmitted = false;
        }

      }, 
      error: (err) => {
        console.log(err);
        Swal.fire('Error', err.error?.msg || 'Error del servidor', 'error');          
        this.ticketUpdateSubmitted = false;
      }
    });
    

  }

  /** ================================================================
   *   UPDATE TICKET
  ==================================================================== */
  updateTicket(){

    this.ticketUpdateSubmitted = true;
    
    if (this.ticketUpdate.invalid) {
      return;
    }

    if (this.ticketUpdate.value.estado !== 'Disponible') {
      this.ticketUpdate.value.disponible = false;
    }else{
      this.ticketUpdate.value.disponible = true;
    }
    
    if (this.ticketUpdate.value.ruta === '') {
      Swal.fire('Atención', 'Debes de seleccionar una ruta', 'success');
      return;
    }

    if (this.ticketUpdate.value.cobrador === 'null') {
      Swal.fire('Atención', 'Debes de seleccionar un cobrador', 'success');
      return;
    }
    
    this.ticketsService.updateTicket(this.ticketUpdate.value, this.ticketUpdate.value.tid!)
        .subscribe( ({ticket}) => {

          this.tickets.map( (tic) => {
            if (tic.tid === ticket.tid) {
              tic.estado = ticket.estado;
              tic.nombre = ticket.nombre;
            }
          });

          this.ticketUpdateSubmitted = false;
          this.ticketSelected = ticket;

          let hora = new Date(this.rifa.fecha).getHours();
          let forma = 'AM';
          if (hora > 12) {
            hora -= 12;
            forma = 'PM';
          }
          
          this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n ${this.rifa.name} \n*Ticket:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Agencia:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma}  `;
          // this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n*Premio:* ${this.rifa.name} \n*Numero:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Loteria:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma}  \n\n Ticket ${this.ticketSelected.estado}, para estar enterado de nuestros sorteos, sigue nuestro canal de Whatsapp e Instagram abajo de dejo los links suerte. \n\n **Instagram** \nhttps://instagram.com/r_aurinegros \n\n **Whatsapp** \n https://whatsapp.com/channel/0029VbAM4QN5fM5hiVUOgQ0N`;
          
          Swal.fire('Estupendo', 'Se ha actualizado el ticket exitosamente', 'success');

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })
    

  }

  /** ================================================================
   *   VALIDATE UPDATE TICKET
  ==================================================================== */
  validateUpTicket(campo: string): boolean{

    if (this.ticketUpdateSubmitted && this.ticketUpdate.get(campo)?.invalid ) {
      return true;
    }else{
      return false;
    }

  }

  /** ================================================================
   *   CHANGE VENDEDOR TICKET
  ==================================================================== */
  cambiarVendedor(vendedor: string){

    if (vendedor === 'none') {
      Swal.fire('Atención', 'debes de seleccionar un vendedor', 'warning');
      return;
    }

    this.ticketsService.updateVendedorTicket({vendedor}, this.ticketSelected.tid!)
        .subscribe( ({ticket}) => {

          this.ticketSelected.vendedor = ticket.vendedor;

          Swal.fire({
            toast: true,
            title: 'Vendedor Actualizado!',
            timer: 2000,
            icon: 'success',
            position: 'top-right',
            showConfirmButton: false,
          })

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ================================================================
   *   CLEAR TICKETS WEB
  ==================================================================== */
  clearTicketsWeb(p: any, i: any){
    
    Swal.fire({
      title: "Estas seguro de limpiar este pago?",
      text: "Si haces esto!, se eliminara toda la información del ticket o los tickets automaticamente",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Si, limpiar!",
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {

        for (const ticket of p.tickets) {

          setTimeout( () => {
            this.ticketsService.clearTicket(ticket.tid)
                .subscribe( ({ticket}) => {
    
                  this.tickets.map( (tic) => {
                    if (tic.tid === ticket.tid) {
                      tic.estado = ticket.estado;
                      tic.nombre = ticket.nombre;
                    }
                  });
                      
                }, (err) => {
                  console.log(err);
                  Swal.fire('Error', err.error.msg, 'error');              
                })
          }, 300)
          
        }

        Swal.fire('Estupendo', 'Se ha limpiado el ticket exitosamente este pago', 'success');
        this.ticketsAg.splice(i, 1)
        

      }
    });
    

  }


  /** ================================================================
   *   CLEAR TICKET
  ==================================================================== */
  clearTicket(id: string){

    Swal.fire({
      title: "Estas seguro de limpiar el ticket?",
      text: "Si haces esto!, se eliminara toda la información del ticket automaticamente",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Si, limpiar!",
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        
        this.ticketsService.clearTicket(id)
            .subscribe( ({ticket, rezagados}) => {              

              this.tickets.map( (tic) => {
                if (tic.tid === ticket.tid) {
                  tic.estado = ticket.estado;
                  tic.nombre = ticket.nombre;
                }
              });
              
              this.ticketSelected = ticket;
              this.paymentsTicket = [];
              this.totalPaid = ticket.totalPagado!;
              this.rifa.rezagados = rezagados;
              this.pagosDelTicket = [];

              this.ticketUpdate.reset({
                tid: ticket.tid!,
                estado: 'Disponible',
                vendedor: this.user.uid!,
                disponible: true
              });

              Swal.fire('Estupendo', 'Se ha limpiado el ticket exitosamente', 'success');

            }, (err) => {
              console.log(err);
              Swal.fire('Error', err.error.msg, 'error');              
            })

      }
    });

  }

  /** ================================================================
   *   GANADOR TICKET
  ==================================================================== */
  public ganador!: Ticket;
  ganadorTicket(id: string){

    Swal.fire({
      title: "Estas seguro que este ticket a sido el ganador?",
      text: "Si aceptas de que es el ganador, no podras cambiarlo",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Si, es el ticket ganador!",
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {

        let formData = {
          tid: id,
          rifid: this.rifa.rifid
        }
        
        this.ticketsService.ganadorTicket(formData)
            .subscribe( ({ticket}) => {

              this.ganador = ticket;

              this.tickets.map( (tic) => {
                if (tic.tid === ticket.tid) {
                  tic.ganador = true;
                }
              });

              Swal.fire('Estupendo', 'Este ticket a sido seleccionado como el ticket ganador de esta rifa!', 'success');

            }, (err) => {
              console.log(err);
              Swal.fire('Error', err.error.msg, 'error');              
            })

      }
    });

  }
  
  /** ================================================================
   *   UPDATE LIST TICKETS
  ==================================================================== */
  updateListTikcets() {
    this.ticketUpdateSubmitted = true;

    if (this.ticketUpdate.invalid || this.listTicketsSelect.length === 0) {
      return;
    }

    // 1. Extraemos únicamente los IDs de los tickets seleccionados
    const ticketIds = this.listTicketsSelect.map(ticket => ticket.tid);

    // 2. Armamos el payload exacto que espera el nuevo backend
    const payload = {
      ticketIds: ticketIds,
      rifa: this.rifa._id || this.rifa.rifid,
      cliente: this.ticketUpdate.value.cliente,
      nombre: this.ticketUpdate.value.nombre,
      telefono: this.ticketUpdate.value.telefono,
      cedula: this.ticketUpdate.value.cedula,
      direccion: this.ticketUpdate.value.direccion,
      ruta: this.ticketUpdate.value.ruta,
      monto: this.ticketUpdate.value.monto,
      nota: this.ticketUpdate.value.nota,
      estado: this.ticketUpdate.value.estado,
      cobrador: this.ticketUpdate.value.cobrador
    };

    // 3. Una sola petición HTTP al backend
    this.ticketsService.reserveTickets(payload).subscribe({
      next: (resp: any) => {

        // Actualizamos el estado local (UI) solo de los tickets exitosos
        if (resp.exitosos && resp.exitosos.length > 0) {
          resp.exitosos.forEach((exitoso: any) => {
            const index = this.tickets.findIndex(tic => tic.tid === exitoso.id);
            if (index !== -1) {
              this.tickets[index].estado = exitoso.estado;
              this.tickets[index].disponible = false;
              // Si necesitas actualizar el nombre en la tabla visualmente:
              if (payload.cliente && payload.nombre) {
                this.tickets[index].nombre = payload.nombre;
              }
            }
          });
        }

        this.ticketUpdateSubmitted = false;

        // 4. Manejo de Alertas (UX) basado en resultados
        if (resp.fallidos && resp.fallidos.length > 0) {
          // Hubo colisiones o errores (alguien más tomó algunos números)
          const numerosFallidos = resp.fallidos.map((f: any) => f.numero).join(', ');
          
          Swal.fire({
            title: 'Reserva Parcial',
            html: `Se reservaron <b>${resp.exitosos.length}</b> tickets.<br><br>
                   No se pudieron reservar los siguientes números:<br>
                   <b class="text-danger">${numerosFallidos}</b> este ticket ya fue reservado por otra persona.`,
            icon: 'warning'
          });
        } else {
          // Éxito total (100% de los tickets apartados)
          Swal.fire('¡Estupendo!', `Se apartaron los ${resp.exitosos.length} tickets correctamente.`, 'success');
        }

        // 5. Limpieza de variables de estado
        this.listTicketsSelect = [];
        this.ticketUpdate.reset({
          estado: 'Apartado', // Ahora el estado por defecto tras la reserva
          disponible: false
        });
      },
      error: (err: any) => {
        console.error(err);
        Swal.fire('Error', err.error?.msg || 'Error inesperado al comunicar con el servidor', 'error');
        this.ticketUpdateSubmitted = false;
      }
    });
  }

  /** ================================================================
   *   ADD PAID
  ==================================================================== */
  @ViewChild('desc') desc!: ElementRef;
  @ViewChild('monto') monto!: ElementRef;

  addPaid(descripcion: string, monto: any){

    monto = Number(monto);

    if (monto <= 0) {
      Swal.fire('Atención', 'Debes de agregar un monto valido', 'warning');
      return;
    }

    // COMPROBAR QUE EL ABONO NO SEA MAYOR AL TOTAL DEL TICKET
    if ((this.totalPaid + monto) > this.ticketSelected.monto) {
      monto = this.ticketSelected.monto - this.totalPaid;
    }

    let estado = 'Confirmado';

    if (this.user.uid !== this.rifa.admin.uid) {
      estado = 'Pendiente';
    }

    this.totalPaid += monto;
    this.paymentsTicket.push({
      descripcion,
      estado,
      user: this.user.uid,
      monto
    });

    let campos: any = {
      pagos: this.paymentsTicket
    }

    if (this.totalPaid >= this.ticketSelected.monto) {
      campos.estado = 'Pagado';
      this.ticketUpdate.value.estado = 'Pagado';
    }else{
      campos.estado = 'Apartado';
      this.ticketUpdate.value.estado = 'Apartado';
    }

    this.ticketsService.updateTicket(campos, this.ticketUpdate.value.tid!)
        .subscribe( ({ ticket }) => {

          Swal.fire('Estupendo', 'Se ha agregado el pago exitosamente!', 'success');

          this.paymentsTicket = [];
          this.totalPaid = 0;

          this.paymentsTicket = ticket.pagos;
          if (this.paymentsTicket.length > 0) {
            for (const paid of this.paymentsTicket) {
              this.totalPaid += paid.monto;
            }            
          }

          this.tickets.map( (tic) => {
            if (tic.tid === ticket.tid) {
              tic.estado = ticket.estado;
            }
          });

          this.ticketSelected = ticket;

          let hora = new Date(this.rifa.fecha).getHours();
          let forma = 'AM';

          if (hora > 12) {
            hora -= 12;
            forma = 'PM';
          }
          
          this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n ${this.rifa.name} \n*Ticket:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Agencia:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma}  `;
          // this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n*Premio:* ${this.rifa.name} \n*Numero:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Loteria:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma}  \n\n Ticket ${this.ticketSelected.estado}, para estar enterado de nuestros sorteos, sigue nuestro canal de Whatsapp e Instagram abajo de dejo los links suerte. \n\n **Instagram** \nhttps://instagram.com/r_aurinegros \n\n **Whatsapp** \n https://whatsapp.com/channel/0029VbAM4QN5fM5hiVUOgQ0N`;
          

          this.desc.nativeElement.value = '';
          this.monto.nativeElement.value = '';

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })


  }

  /** ================================================================
   *   DELETE PAID
  ==================================================================== */
  deletePaid(i:any){

    Swal.fire({
      title: "Estas seguro?",
      text: "De eliminar este pago!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      cancelButtonText: "Cancelar",
      confirmButtonText: "Si, eliminar!"
    }).then((result) => {
      if (result.isConfirmed) {

        let reduceMonto = this.paymentsTicket[i].monto;
        
        this.paymentsTicket.splice(i, 1);
        this.totalPaid = 0;
        if (this.paymentsTicket.length > 0) {
          for (const paid of this.paymentsTicket) {
            this.totalPaid += paid.monto;
          }            
        }        
        
        let campos: any = {
          pagos: this.paymentsTicket,
          totalPagado: this.ticketSelected.totalPagado! - reduceMonto
        }

        if (campos.totalPagado < 0) {
          campos.totalPagado = 0;
        }

        if (this.totalPaid >= this.ticketSelected.monto) {
          campos.estado = 'Pagado';
          this.ticketUpdate.value.estado = 'Pagado';
        }else{
          campos.estado = 'Apartado';
          this.ticketUpdate.value.estado = 'Apartado';
        }

        this.ticketsService.updateTicket(campos, this.ticketUpdate.value.tid!)
        .subscribe( ({ ticket }) => {

          Swal.fire('Estupendo', 'Se ha agregado el pago exitosamente!', 'success');

          this.paymentsTicket = [];
          this.totalPaid = ticket.totalPagado!;

          /* this.paymentsTicket = ticket.pagos;
          if (this.paymentsTicket.length > 0) {
            for (const paid of this.paymentsTicket) {
              this.totalPaid += paid.monto;
            }            
          } */

          this.tickets.map( (tic) => {
            if (tic.tid === ticket.tid) {
              tic.estado = ticket.estado;
            }
          });

          this.ticketSelected = ticket;

          let hora = new Date(this.rifa.fecha).getHours();
          let forma = 'AM';

          if (hora > 12) {
            hora -= 12;
            forma = 'PM';
          }
          
          this.ticketWhatsapp = `Hola, * ${this.ticketSelected.nombre.toUpperCase()} * \n${this.rifa.admin.empresa || ''} \n ${this.rifa.name} \n*Ticket:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Agencia:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma} `;
          // this.ticketWhatsapp = `Hola, * ${this.ticketSelected.nombre.toUpperCase()} * \n${this.rifa.admin.empresa || ''} \n*Premio:* ${this.rifa.name} \n*Numero:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Loteria:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma} \n\n Ticket ${this.ticketSelected.estado}, para estar enterado de nuestros sorteos, sigue nuestro canal de Whatsapp e Instagram abajo de dejo los links suerte. \n\n **Instagram** \nhttps://instagram.com/r_aurinegros \n\n **Whatsapp** \n https://whatsapp.com/channel/0029VbAM4QN5fM5hiVUOgQ0N`;
          

          this.desc.nativeElement.value = '';
          this.monto.nativeElement.value = '';

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

      }
    });

  }

  /** ================================================================
   *   FILTRAR POR RUTA
  ==================================================================== */
  filterRuta(ruta: string){

    if (ruta === 'Todos') {
      delete this.query.ruta;
      this.loadTickets();
      return;
    }

    this.query.ruta = ruta;
    this.loadTickets();

  }

  /** ================================================================
   *   FILTRAR POR VENDEDOR
  ==================================================================== */
  filterVendedor(vendedor: string){

    if (vendedor === 'Todos') {
      delete this.query.vendedor;
      this.loadTickets();
      return;
    }

    this.query.vendedor = vendedor;
    this.loadTickets();

  }

  /** ================================================================
   *   FILTRAR POR COBRADOR
  ==================================================================== */
  filterCobrador(cobrador: string){

    if (cobrador === 'Todos') {
      delete this.query.cobrador;
      this.loadTickets();
      return;
    }

    this.query.cobrador = cobrador;
    this.loadTickets();

  }

  /** ================================================================
   *   SEARCH TICKET REZAGADO
  ==================================================================== */
  filterRezagados(){

    this.query.pagos = { $size: 0 }; // PAGOS ANTIGUOS
    this.query.totalPagado = { $in: [0, null] }; // TOTAL PAGADO 0
    this.loadTickets();

  }

  /** ================================================================
   *   SEARCH MONTO X
  ==================================================================== */
  filterMonto(monto: any){

    monto = Number(monto);
    if (monto <= 0) {
      Swal.fire('Atención', 'El monto debe ser mayor a 0', 'warning');
      return;
    }

    this.query.$expr = {
      $lt: [
        {
          $reduce: {
            input: "$pagos",
            initialValue: 0,
            in: { $add: ["$$value", "$$this.monto"] }
          }
        },
        monto  // Monto límite
      ]
    }

    this.loadTickets();

  }

  filterRangoMonto(minimo: any, maximo: any) {
      
      const min = Number(minimo);
      const max = Number(maximo);

      if (min < 0 || max <= min) {
          Swal.fire('Atención', 'El rango ingresado no es válido', 'warning');
          return;
      }

      if (min === 0) {
          this.query.totalPagado = { $not: { $gte: max } };
      } else {
          this.query.totalPagado = { $gte: min, $lt: max };
      }

      this.loadTickets();
  }

  /** ================================================================
   *   LIMPIAR FILTRO
  ==================================================================== */
  clearFilters(){
    delete this.query.$expr;
    delete this.query.pagos;
    delete this.query.totalPagado;

    this.loadTickets();
  }

  /** ================================================================
   *   SEARCH TICKET FOR CLIENT & NUMBER (DEBOUNCE + SIN RETRASO DE TECLA)
  ==================================================================== */
  public clientSearchTerm: string = '';
  public numberSearchTerm: string = '';
  private clientSearchTimer: any = null;
  private numberSearchTimer: any = null;
  private lastAppliedClientSearch: string = '';
  private lastAppliedNumberSearch: string = '';

  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  search(busqueda: string, immediate: boolean = false){
    this.clientSearchTerm = busqueda || '';

    if (this.clientSearchTimer) {
      clearTimeout(this.clientSearchTimer);
      this.clientSearchTimer = null;
    }

    const execute = () => {
      const clean = this.clientSearchTerm.trim();

      if (clean.length === 0) {
        if (this.lastAppliedClientSearch === '' && !this.query['$or']) {
          return;
        }
        delete this.query['$or'];
        this.lastAppliedClientSearch = '';
        this.query.desde = 0;
        this.loadTickets('Restaurando tickets...');
        return;
      }

      if (clean.length < 2) {
        if (this.lastAppliedClientSearch !== '') {
          delete this.query['$or'];
          this.lastAppliedClientSearch = '';
          this.query.desde = 0;
          this.loadTickets('Restaurando tickets...');
        }
        return;
      }

      if (clean === this.lastAppliedClientSearch) {
        return;
      }

      const regex = { $regex: this.escapeRegex(clean), $options: 'i' };
      this.query.$or = [
        { telefono: regex },
        { nombre: regex },
        { correo: regex },
        { cedula: regex }
      ];
      this.lastAppliedClientSearch = clean;
      this.query.desde = 0;
      this.loadTickets(`Buscando "${clean}"...`);
    };

    if (immediate || this.clientSearchTerm.trim().length === 0) {
      execute();
    } else {
      this.clientSearchTimer = setTimeout(execute, 400);
    }
  }

  clearClientSearch(){
    this.search('', true);
  }

  /** ================================================================
   *   SEARCH TICKET BY NUMBER (DEBOUNCE + DESDE 1 DÍGITO)
  ==================================================================== */
  searchNumber(busqueda: string, immediate: boolean = false){
    this.numberSearchTerm = busqueda || '';

    if (this.numberSearchTimer) {
      clearTimeout(this.numberSearchTimer);
      this.numberSearchTimer = null;
    }

    const execute = () => {
      const clean = this.numberSearchTerm.trim();

      if (clean.length === 0) {
        if (this.lastAppliedNumberSearch === '' && !this.query['numero']) {
          return;
        }
        delete this.query['numero'];
        this.lastAppliedNumberSearch = '';
        this.query.desde = 0;
        this.loadTickets('Restaurando tickets...');
        return;
      }

      if (clean === this.lastAppliedNumberSearch) {
        return;
      }

      const regex = { $regex: this.escapeRegex(clean), $options: 'i' };
      this.query.numero = regex;
      this.lastAppliedNumberSearch = clean;
      this.query.desde = 0;
      this.loadTickets(`Buscando ticket #${clean}...`);
    };

    if (immediate || this.numberSearchTerm.trim().length === 0) {
      execute();
    } else {
      this.numberSearchTimer = setTimeout(execute, 350);
    }
  }

  clearNumberSearch(){
    this.searchNumber('', true);
  }

  /** ================================================================
   *   ADD PAID
  ==================================================================== */
  @ViewChild('nameM') nameM!: ElementRef;
  @ViewChild('descM') descM!: ElementRef;
  @ViewChild('cuentaM') cuentaM!: ElementRef;
  @ViewChild('tasaM') tasaM!: ElementRef;

  addMetodoPaid(name: string, descripcion: string, cuenta: string, tasa: any, min: any = 0){

    tasa = Number(tasa);
    min = Number(min);
    
    if (name.length === 0 || descripcion.length === 0 || cuenta.length === 0 || tasa <= 0 || min < 0) {
      Swal.fire('Atención', 'Debes de llenar los campos obligatorios', 'warning');
      return;
    }

    this.rifa.metodos.push({
      name,
      descripcion,
      cuenta,
      tasa,
      min
    })

    this.rifasService.updateRifa({metodos: this.rifa.metodos}, this.rifa.rifid!)
        .subscribe( ({ rifa }) => {

          Swal.fire('Estupendo', 'Se ha agregado el metodo pago exitosamente!', 'success');

          this.nameM.nativeElement.value = '';
          this.descM.nativeElement.value = '';
          this.cuentaM.nativeElement.value = '';
          this.tasaM.nativeElement.value = '';

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })


  }

  /** ================================================================
   *   DELETE PAID
  ==================================================================== */
  deleteMetodoPaid(i:any){

    Swal.fire({
      title: "Estas seguro?",
      text: "De eliminar este metodo pago!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      cancelButtonText: "Cancelar",
      confirmButtonText: "Si, eliminar!"
    }).then((result) => {
      if (result.isConfirmed) {
        
        this.rifa.metodos.splice(i, 1);

        this.rifasService.updateRifa({metodos: this.rifa.metodos}, this.rifa.rifid!)
        .subscribe( ({ rifa }) => {

          Swal.fire('Estupendo', 'Se ha eliminado el metodo pago exitosamente!', 'success');

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

      }
    });

  }

  /** ================================================================
   *   EDIT PAID
  ==================================================================== */
  async editMetodoPaid(paid : _metodos){

    // 1. Hacer el modal de Bootstrap "inert" temporalmente
    document.getElementById('addMetodoPaid')?.setAttribute('inert', '');

    const { value: formValues } = await Swal.fire({
      title: 'Editar metodo de pago',
      html:
        `<div class="form-group mb-3">
            <input id="swal-name" type="text" class="form-control" placeholder="Nombre" value="${paid.name}">
            
        </div>
        <div class="form-group mb-3">
            <input id="swal-descripcion" type="text" class="form-control" placeholder="Descripción" value="${paid.descripcion}">
        </div>
        <div class="form-group mb-3">
            <input id="swal-cuenta" type="text" class="form-control" placeholder="Cuenta" value="${paid.cuenta}">
        </div>
        <div class="form-group mb-3">
            <input id="swal-tasa" type="number" min="1" class="form-control" placeholder="Tasa" value="${paid.tasa}">
        </div>
        <div class="form-group mb-3">
            <input id="swal-min" type="number" min="1" class="form-control" placeholder="Compra Minima" value="${paid.min}">
        </div>
        `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Actualizar',
      confirmButtonColor: '#25D366',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        return {
          name: (document.getElementById('swal-name') as HTMLInputElement).value,
          descripcion: (document.getElementById('swal-descripcion') as HTMLInputElement).value,
          cuenta: (document.getElementById('swal-cuenta') as HTMLInputElement).value,
          tasa: (document.getElementById('swal-tasa') as HTMLInputElement).value,
          min: (document.getElementById('swal-min') as HTMLInputElement).value,
        }
      },
      // Opcional: Validación básica
      didOpen: () => {
        Swal.getConfirmButton()?.addEventListener('click', () => {
          const name = (document.getElementById('swal-name') as HTMLInputElement).value;
          const descripcion = (document.getElementById('swal-descripcion') as HTMLInputElement).value;
          const cuenta = (document.getElementById('swal-cuenta') as HTMLInputElement).value;
          const tasa = (document.getElementById('swal-tasa') as HTMLInputElement).value;
          const min = (document.getElementById('swal-min') as HTMLInputElement).value;
          if (!name ||
              !descripcion ||
              !cuenta ||
              !tasa ||
              !min) {
            Swal.showValidationMessage('Todos los campos son requeridos');
          }
        });
      }
    });

    if (formValues) {
      // Actualizamos las variables solo si el usuario confirmó
      
      paid.name = formValues.name
      paid.descripcion = formValues.descripcion
      paid.cuenta = formValues.cuenta
      paid.tasa = formValues.tasa
      paid.min = formValues.min

      this.rifasService.updateRifa({metodos: this.rifa.metodos}, this.rifa.rifid!)
          .subscribe( () => {
            Swal.fire('Estupendo', 'Se ha actualizado el metodo pago exitosamente!', 'success');
          }, (err) => {
            console.log(err);
            Swal.fire('Error', err.error.msg, 'error');            
          })
    }

    document.getElementById('addMetodoPaid')?.removeAttribute('inert');

  }

  /** ================================================================
   *   ADD PAID
  ==================================================================== */
  @ViewChild('nameP') nameP!: ElementRef;
  @ViewChild('descripcionP') descripcionP!: ElementRef;
  @ViewChild('fechaP') fechaP!: ElementRef;

  addPremios(name: string, descripcion: string, fecha: any){
    
    if (name.length === 0 || descripcion.length === 0 || fecha.length === 0) {
      Swal.fire('Atención', 'Debes de llenar los campos obligatorios', 'warning');
      return;
    }

    this.rifa.premios.push({
      name,
      descripcion,
      fecha: new Date(fecha)
    })

    this.rifasService.updateRifa({premios: this.rifa.premios}, this.rifa.rifid!)
        .subscribe( ({ rifa }) => {

          Swal.fire('Estupendo', 'Se ha agregado el premio especial exitosamente!', 'success');

          this.nameP.nativeElement.value = '';
          this.descripcionP.nativeElement.value = '';
          this.fechaP.nativeElement.value = '';

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })


  }

  /** ================================================================
   *   DELETE PAID
  ==================================================================== */
  deletePremio(i:any){

    Swal.fire({
      title: "Estas seguro?",
      text: "De eliminar este premio especial!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      cancelButtonText: "Cancelar",
      confirmButtonText: "Si, eliminar!"
    }).then((result) => {
      if (result.isConfirmed) {
        
        this.rifa.premios.splice(i, 1);

        this.rifasService.updateRifa({premios: this.rifa.premios}, this.rifa.rifid!)
        .subscribe( ({ rifa }) => {

          Swal.fire('Estupendo', 'Se ha eliminado el premio especial exitosamente!', 'success');

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

      }
    });

  }

  /** ================================================================
   *   ACTUALIZAR IMAGEN
  ==================================================================== */
  public imgTempP: any = null;
  public subirImagen!: any;
  cambiarImage(file: any): any{  
    
    this.subirImagen = file.target.files[0];
    
    if (!this.subirImagen) { return this.imgTempP = null }    
    
    const reader = new FileReader();
    const url64 = reader.readAsDataURL(file.target.files[0]);
        
    reader.onloadend = () => {
      this.imgTempP = reader.result;      
    }

  }

  /** ================================================================
   *  SUBIR IMAGEN
  ==================================================================== */
  @ViewChild('fileImg') fileImg!: ElementRef;
  public imgPerfil: string = 'no-image';
  subirImg(type: any){
    
    this.fileUploadService.updateImage( this.subirImagen, type, this.rifa.rifid!)
    .then( 
      (resp:{ date: Date, nombreArchivo: string, ok: boolean }) => {

        if (type === 'rifa') {
          this.rifa.img.push({
            img: resp.nombreArchivo,
            fecha: resp.date
          })          
        }else{
          this.rifa.portada = {
            img: resp.nombreArchivo,
            fecha: resp.date
          }
        }
        
      }
    );
    
    this.fileImg.nativeElement.value = '';
    this.imgTempP = null;
    
  }

  /** ================================================================
   *  ELIMINAR IMAGEN
  ==================================================================== */
  deleImg(img: string){

    this.fileUploadService.deleteFile(img, this.rifa.rifid!, 'rifa')
        .subscribe( (resp: {rifa: Rifa}) => {
          
          this.rifa.img = resp.rifa.img;
          Swal.fire('Estupendo', 'Se ha eliminado la imagen exitosamente!', 'success');
          
        }, (err)  => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        });

  }

  /** ================================================================
   *  CONFIG SWIPER
  ==================================================================== */  
  public config = {
    slidesPerView:1,
    spaceBetween:10,
    centeredSlides: true,
    navigation: true,
    pagination: { clickable: true, dynamicBullets: true },
    breakpoints:{
      '450': {
        slidesPerView: 2,
        spaceBetween: 20,
        centeredSlides: false,
      },
      '640': {
        slidesPerView: 3,
        spaceBetween: 30,
        centeredSlides: false,
      },
      '768': {
        slidesPerView: 3,
        spaceBetween: 40,
        centeredSlides: false,
      },
    }

  }

  /** ================================================================
   *   ENVIAR WHATSAPP
  ==================================================================== */
  public sendM: boolean = false;
  sendWhatsapp(message: string){

    this.sendWhatsappOld(message);
    
  }

  /** ================================================================
   *   ENVIAR WHATSAPP
  ==================================================================== */
  sendWhatsappOld(msg: string){
    
    let text = msg.replaceAll(' ','+').replaceAll('\n' , '%0A');

    // window.open(`https://wa.me/${this.ticketSelected.telefono}?text=${text}`, '_blank')
    window.open(`whatsapp://send?text=${text}&phone=${this.ticketSelected.telefono}`);
    
  }


  /** ================================================================
   *  CLIPBOARD
  ==================================================================== */
  copyToClipboard() {
    document.addEventListener('copy', (e: ClipboardEvent) => {
      e.clipboardData!.setData('text/plain', (`https://rifari.com/rifa/${this.rifa.rifid!}`));
      e.preventDefault();
      document.removeEventListener('copy', null!);
    });
    document.execCommand('copy');
  }

  /** ================================================================
   *   SELECT VARIOS
  ==================================================================== */
  public listTicketsSelect: Ticket[] = [];
  addTicketList(ticket: Ticket){

    const validarItem = this.listTicketsSelect.findIndex( (tic) =>{      
      if (tic.tid === ticket.tid ) {
        return true;
      }else {
        return false;
      }
    });

    if (validarItem === -1) {
      ticket.select = true; 
      this.listTicketsSelect.push(ticket);
    }    

  }

  /** ================================================================
   *   DELET TICKET LIST
  ==================================================================== */
  delTicketList(i: number, ticket: Ticket){
    ticket.select = false;
    this.listTicketsSelect.splice(i,1);
  }

  /** ================================================================
   *   VER INGRESOS
  ==================================================================== */
  public apartadosIng: Ticket[] = [];
  public pagadosIng: Ticket[] = [];
  public pendientes: Ticket[] = [];
  public totalTickets: number = 0;
  public totalApartado: number = 0;
  public totalPendiente: number = 0;
  public totalPendienteCobrar: number = 0;
  public totalPagado: number = 0;
  public totalDescuento: number = 0;
  loadIngresos(){

    this.loadingEgresos = true;

    this.totalTickets = 0;
    this.totalApartado = 0;
    this.totalPendiente = 0;
    this.totalPendienteCobrar = 0;
    this.totalPagado = 0;
    this.totalDescuento = 0;

    this.ticketsService.loadIngresosTickets(this.rifa.rifid!)
        .subscribe( ({apartados, pagados, totalApartado,totalPagado, pendientes, totalDescuento}) => {

          this.apartadosIng = apartados;
          this.pagadosIng = pagados;
          this.totalApartado = totalApartado;
          this.totalPagado = totalPagado;
          this.pendientes = pendientes;
          this.totalDescuento = totalDescuento;

          for (const tick of pendientes) {

            for (const paid of tick.pagos) {
              
              if (paid.estado === 'Pendiente') {                
                this.totalPendiente += paid.monto;
              }

            }
            
          }

          for (const tick of this.apartadosIng) {
            this.totalTickets+= tick.monto;
          }

          this.totalPendienteCobrar = (this.totalTickets - this.totalApartado);

          this.loadEgresos();
          
        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ================================================================
   *   ABONOS PENDIENTES
  ==================================================================== */
  public loadingPendientes:boolean = false;
  loadPaidPen(userid: string = 'none' ){

    this.loadingPendientes = true;
    this.totalPendiente = 0;
    this.pendientes = [];

    let query: any = {
      rifa: this.rifa.rifid
    }

    if (userid !== 'none') {
      query.vendedor = userid;
    }    

    this.ticketsService.loadPagosPendientes(query)
        .subscribe( ({tickets, total}) => {

          this.pendientes = tickets; 
          this.loadingPendientes = false;
          for (const tick of this.pendientes) {

            for (const paid of tick.pagos) {
              
              if (paid.estado === 'Pendiente') {                
                this.totalPendiente += paid.monto;
              }

            }
            
          }
          

        }, (err) => {
          this.loadingPendientes = false;
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  getRutaWebID(rutas:any) {
    const rutaWeb = rutas.find((r:any) => r.name.trim().toLowerCase() === 'web');
    return rutaWeb ? rutaWeb.ruid : null;
  }

  /** ================================================================
   *   COMPRAS WEB
  ==================================================================== */
  public ticketsAg: any[] = [];
  public metodosAg: any[] = [];
  public loadingComprasWeb: boolean = true;
  loadComprasWeb(){

    // console.log(this.rutas);
    let rutaW = this.getRutaWebID(this.rutas);
    this.loadingComprasWeb = true;
    
    this.ticketsService.loadTickets({ rifa: this.rifa.rifid, estado: 'Apartado', ruta: rutaW})
        .subscribe( ({tickets}) => {

          this.loadingComprasWeb = false;
          const grupos: { [clave: string]: any } = {};
          const meto: { [clave: string]: any } = {};

          let metodoDesconocido = {
            name: 'Desconocido',
            tasa: 1,
            descripcion: 'No hay descripcion',
            cuenta: 'verificar capture',
            _id: '00000000001'
          }
          
          
          for (const ticket of tickets) {

            if (ticket.pagos.length === 0) {
              continue;
            }

            if (!ticket.pagos[0].metodo) {
              ticket.pagos[0].metodo = metodoDesconocido;
              // continue
            }

            const telefono = ticket.telefono || '';
            const clave = `${telefono}-${ticket.pagos[0]!.img || ''}`;

            if (!grupos[clave]) {
              grupos[clave] = {
                nombre: ticket.nombre,
                estado: 'Pendiente',
                ver: true,
                referencia: ticket.pagos[0].referencia,
                fecha: ticket.pagos[0].fecha,
                telefono: telefono,
                tasa: ticket.pagos[0].metodo['tasa'] || 1,
                monto: 0,
                equivalencia: 0,
                img: ticket.pagos[0].img,
                metodo: ticket.pagos[0].metodo._id,
                metodoname: ticket.pagos[0].metodo.name,
                tickets: []
              };
            }

            grupos[clave].monto += ticket.monto;
            grupos[clave].equivalencia += ticket.pagos[0].equivalencia;
            grupos[clave].tickets.push(ticket);

            if (!meto[ticket.pagos[0].metodo._id]) {
              meto[ticket.pagos[0].metodo._id] = {
                name: ticket.pagos[0].metodo.name,
                id: ticket.pagos[0].metodo._id,
                monto: 0,
                equivalencia: 0
              }
            }
            

          }

          // Convertir el objeto a array;
          this.ticketsAg = Object.values(grupos);
          this.metodosAg = Object.values(meto);


          this.totalizarMetodos();
          

        }, (err)=> {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }
  /** ================================================================
   *   TOTALIZAR METODOS DE PAGO
  ==================================================================== */
  sanitizeText(text: string): string {
    return text.replace(/\n/g, '<br>');
  }

  /** ================================================================
   *   TOTALIZAR METODOS DE PAGO
  ==================================================================== */
  public totalPaidWeb: number = 0;
  totalizarMetodos(){

    this.totalPaidWeb = 0;
    this.metodosAg.map( meto => {meto.monto = 0; meto.equivalencia = 0})

    this.ticketsAg.map( ti => {

      if (ti.ver) {
        
        this.metodosAg.map( met => {
          if (met.id === ti.metodo) {
            
            met.monto += ti.monto;
            met.equivalencia += ti.equivalencia;
          }        
        })      
        this.totalPaidWeb += ti.monto;
      }

    })    

  }
  
  /** ================================================================
   *   TOTALIZAR METODOS DE PAGO
  ==================================================================== */
  filtrarMetodoWeb(metodo: string){

    if (metodo === 'Todos') {
      this.ticketsAg.map( t => t.ver = true)
    }else{
      this.ticketsAg.map( t => {

        if(t.metodo === metodo){
          t.ver = true
        }else{
          t.ver = false
        }

      })

    }

    this.totalizarMetodos();

  }

  /** ================================================================
   *   PREPARE MENSAJE
  ==================================================================== */
  public wmwb: string = '';
  public wtwb: string = '';
  prepareWhatsappWeb(pago: any, pasarela: boolean = false){

    let numeros: any;    
    if (!pasarela) {
      numeros = pago.tickets.map((t:any) => '*#' + t.numero + '*').join(', ');    
    }else{
      numeros = pago.tickets.map((t:any) => '*#' + t.ticket.numero + '*').join(', ');  
      pago.telefono = pago.codigo+pago.telefono;
      pago.metodoname = 'Wompi';
      pago.referencia = pago.vid;
    }

    if (pago.estado === 'Confirmado' || pago.estado === 'Pagado') {

      // this.wmwb = `Hola ${pago.nombre}, hemos confirmado exitosamente la compra de ${ (pago.tickets.length > 1)? 'tus tickets': 'tu ticket' } @number , con el metodo de pago ${pago.metodoname}, referencia ${pago.referencia}, gracias por tu compra`
      this.wmwb = `Hola ${pago.nombre}, hemos confirmado exitosamente la compra de ${ (pago.tickets.length > 1)? 'tus stickers': 'tu sticker' } @number , con el metodo de pago ${pago.metodoname}, referencia ${pago.referencia}, gracias por tu compra`
      
    }else{
      this.wmwb = `Hola ${pago.nombre}, No hemos podido confirmar la compra de ${ (pago.tickets.length > 1)? 'tus stickers': 'tu sticker' } @number, con el metodo de pago ${pago.metodoname}, referencia ${pago.referencia}, porfavor vuelve a enviarnos los datos por este medio`
    }

    this.wmwb = this.wmwb.replace(/@number/g, numeros);
    this.wtwb = pago.telefono;
    
    this.showWhatsAppForm()

  }

  /** ================================================================
   *   SEND MENSAJE
  ==================================================================== */
  async showWhatsAppForm() {

    // 1. Hacer el modal de Bootstrap "inert" temporalmente
    document.getElementById('comprasWeb')?.setAttribute('inert', '');
    document.getElementById('comprasPasarelas')?.setAttribute('inert', '');
    

    const { value: formValues } = await Swal.fire({
      title: 'Enviar mensaje por WhatsApp',
      html:
        `<div class="form-group mb-3">
          <input id="swal-number" class="form-control" 
                placeholder="Número de teléfono" 
                value="${this.wtwb || ''}">
        </div>
        <div class="form-group mb-3">
          <label>Mensaje</label>
          <textarea id="swal-message" class="form-control" rows="6">${this.wmwb || ''}</textarea>
        </div>`,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: '<i class="bi bi-whatsapp"></i> Enviar',
      confirmButtonColor: '#25D366',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        return {
          number: (document.getElementById('swal-number') as HTMLInputElement).value,
          message: (document.getElementById('swal-message') as HTMLTextAreaElement).value
        }
      },
      // Opcional: Validación básica
      didOpen: () => {
        Swal.getConfirmButton()?.addEventListener('click', () => {
          const number = (document.getElementById('swal-number') as HTMLInputElement).value;
          if (!number) {
            Swal.showValidationMessage('El número es requerido');
          }
        });
      }
    });

    if (formValues) {
      // Actualizamos las variables solo si el usuario confirmó
      this.wtwb = formValues.number;
      this.wmwb = formValues.message;
      
      this.sendWW();
    }

    // 3. Remover el atributo inert después
    document.getElementById('comprasWeb')?.removeAttribute('inert');
    document.getElementById('comprasPasarelas')?.removeAttribute('inert');
  
  }

   /** ================================================================
   *   ENVAIR MENSAJE PAGOS WEB
  ==================================================================== */
  sendWW() {
  if (!this.wtwb) {
    Swal.fire('Error', 'No hay un número de teléfono válido', 'warning');
    return;
  }

  // 1. Limpiar el número (eliminar espacios, guiones o signos +)
  const cleanNumber = this.wtwb.replace(/\D/g, '');

  // 2. Codificar el mensaje para formato URL
  const encodedMessage = encodeURIComponent(this.wmwb || '');

  // 3. Construir el enlace directo de WhatsApp
  const whatsappUrl = `https://api.whatsapp.com/send?phone=${cleanNumber}&text=${encodedMessage}`;

  // 4. Abrir en una pestaña nueva
  window.open(whatsappUrl, '_blank', 'noopener,noreferrer');

  // 5. Notificación Toast de confirmación
  const Toast = Swal.mixin({
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 2000,
    timerProgressBar: true,
    didOpen: (toast) => {
      toast.onmouseenter = Swal.stopTimer;
      toast.onmouseleave = Swal.resumeTimer;
    }
  });

  Toast.fire({
    icon: 'success',
    title: 'Redirigiendo a WhatsApp...'
  });
}

  /** ================================================================
   *   CONFIRMAR PAGOS WEB
  ==================================================================== */
  confirmarPagoWeb(pago: any){

    Swal.fire({
      title: "Estas seguro?",
      text: "De confirmar este pago",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Si, confirmar!",
      cancelButtonText: 'cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        
        pago.estado = 'Confirmado';

        for (const ticket of pago.tickets) {          
          this.confirmarPago(ticket.tid, ticket.pagos[0]._id, 'Confirmado');
        }
      }
    });

  }

  /** ================================================================
   *   VER EGRESOS
  ==================================================================== */
  public loadingEgresos: boolean = false;
  public egresos: Movimiento[] = [];
  public totalMovimiento: number = 0;
  loadEgresos(){    

    let query = {
      desde:0,
      hasta: 5000,
      rifa: this.rifa.rifid!,
      type: 'Salida'
    }

    this.movimientosService.loadMovimientos(query)
        .subscribe( ({movimientos, total, totalMovimiento}) => {

          this.loadingEgresos = false;
          this.egresos = movimientos;
          this.totalMovimiento = totalMovimiento;

        }, (err) => {
          this.loadingEgresos = false;
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ================================================================
   *   ADD EGRESOS
  ==================================================================== */
  @ViewChild ('descE') descE!: ElementRef;
  @ViewChild ('montoE') montoE!: ElementRef;
  addEgresos(descripcion: string, monto: any){

    monto = Number(monto);

    if (!monto || monto <= 0) {
      Swal.fire('Atención', 'Debes de agregar un monto valido', 'warning');
      return;      
    }

    let formData = {
      monto,
      descripcion,
      rifa: this.rifa.rifid,
      type: 'Salida'
    }

    this.movimientosService.createMovimiento(formData)
        .subscribe( ({movimiento}) => {

          movimiento.moid = movimiento._id;

          this.egresos.push(movimiento);
          this.totalMovimiento += movimiento.monto;

          this.descE.nativeElement.value = '';
          this.montoE.nativeElement.value = '';
          Swal.fire('Estupendo', 'Se ha agregado el egreso exitosamente!', 'success');

        })

  }


  /** ================================================================
   *   DELETE EGRESOS
  ==================================================================== */
  deleteEgreso(moid: string){

    Swal.fire({
      title: "Estas seguro?",
      text: "De eliminar este egreso!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Si, eliminar!",
      cancelButtonText: 'cancelar'
    }).then((result) => {
      if (result.isConfirmed) {

        this.movimientosService.deleteMovimiento(moid)
            .subscribe( ({msg}) => {

              Swal.fire('Estupendo', msg, 'success');
              this.loadEgresos();

            }, (err) => {
              console.log(err);
              Swal.fire('Error', err.error.msg, 'error');              
            })

      }
    });

  }

  /** ================================================================
   *   FILTRAR ABONOS PENDIENTES POR VENDEDOR
  ==================================================================== */
  public vendedorSelect: string = '';
  async filterVendedorPendientes(vendedor: string){

    if (vendedor === 'Todos') {
      this.loadPaidPen('none');
    }else{
      this.loadPaidPen(vendedor);
      
    }

    return;

    if(vendedor === 'Todos'){
      this.loadIngresos();
      return;
    }
    
    await this.loadIngresos();
    
    setTimeout(() => {


      let totalPendientesT = 0;
      let pendientesT = this.pendientes.filter( (tick) => {

        // Verifica que tick.vendedor y tick.vendedor._id existan
        if (!tick.vendedor || !tick.vendedor._id) {
          return false;
        }

        // Compara los IDs
        return vendedor === tick.vendedor._id;

      });

      for (const pendienteT of pendientesT) {
        for (const paid of pendienteT.pagos) {

          if (paid.estado === 'Pendiente') {
            totalPendientesT += paid.monto;
          }
          
        }
      }

      this.pendientes = pendientesT;
      this.totalPendiente = totalPendientesT;
      
    }, 500);

  }

  /** ================================================================
   *  CONFIRMAR PAGOS
  ==================================================================== */
  confirmarPago(ticketE: string, pago: string, estado: string){

    this.ticketsService.loadTicketID( ticketE )
        .subscribe( ({ticket}) => {

          ticket.pagos.map( (paid) => {

            if (paid._id === pago) {
              paid.estado = estado
            }

          })

          let totalPago = 0;
          for (const pago of ticket.pagos) {
            if (pago.estado === estado) {
              totalPago += pago.monto;
            }
          }

          if (totalPago >= ticket.monto) {
            ticket.estado = 'Pagado'
          }

          this.ticketsService.updateTicket( {pagos: ticket.pagos, estado: ticket.estado}, ticketE )
              .subscribe( ({ticket} ) => {

                this.pendientes.map( (tick) => {
                  if (tick.tid === ticketE) {
                    
                    tick.pagos.map( (paid) => {
                       
                      if (paid._id === pago) {
                        paid.estado = estado;
                        this.totalPendiente -= paid.monto;
                      }
                    })

                  }
                })

              }, (err) => {
              console.log(err);
              Swal.fire('Error', err.error.msg, 'error');          
            })

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ================================================================
   *   GENERAR QR WHATSAPP
  ==================================================================== */
  public qr!: string;
  public generando: boolean = false;
  generarQR(){

    if (!this.user.whatsapp) {
      Swal.fire('Atención', 'No tienes habilitada esta funcion', 'warning');
      return;
    }

    this.generando = true;
    
    this.whatsappService.generateQR(this.user.uid!, this.user.wp!)
    .subscribe( ({qr}) => {
          this.qr = qr;
          this.generando = false;
        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
          this.generando = false;
        })

  }

  /** ================================================================
   *   LOGOUT WHATSAPP
  ==================================================================== */
  public logoutW: boolean = false;
  logoutWhatsapp(){

    this.logoutW = true;
    Swal.fire({
      title: "Estas seguro?",
      text: "de cerrar la session de whatsapp?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Si, cerrar!",
      cancelButtonText: "cancelar"
    }).then((result) => {
      
      this.whatsappService.logoutWhatsapp(this.user.wp!)
          .subscribe( ({msg, ok}) => {
            this.logoutW = false;
            Swal.fire('Aternción', msg, 'success');

          }, (err) => {
            this.logoutW = false;
            console.log(err);
            Swal.fire('Error', err.error.msg, 'error')
          })

    });

  }

  /** ================================================================
   *   ENVIAR IMG WHATSAPP
  ==================================================================== */
  public sendImage: boolean = false;
  @ViewChild('contentToCapture') contentToCapture!: ElementRef;
  @ViewChild('captionI') captionI!: ElementRef;
  sendImg(caption: string = ''){

    this.sendImage = true;

    if (!this.user.whatsapp) {
      Swal.fire('Atención', 'No tienes habilitada esta funcion', 'warning');
      return;
    }    

    html2canvas(this.contentToCapture.nativeElement, { useCORS: true }).then((canvas) => {
      // Convertir el canvas a data URL (Base64)
      const imageBase64 = canvas.toDataURL('image/png');

      // Si necesitas enviar la imagen como Blob
      canvas.toBlob((blob) => {
        if (blob) {
          // Crear un objeto FormData para enviar la imagen

          if (this.user.wati) {

            this.watiService.sendImage(this.user.watitoken!, this.user.watilink!, this.ticketSelected.telefono, blob, caption)
                .subscribe( (resp) => {

                  this.sendImage = false;

                  const Toast = Swal.mixin({
                    toast: true,
                    position: "top-end",
                    showConfirmButton: false,
                    timer: 2000,
                    timerProgressBar: true,
                    didOpen: (toast) => {
                      toast.onmouseenter = Swal.stopTimer;
                      toast.onmouseleave = Swal.resumeTimer;
                    }
                  });
      
                  Toast.fire({
                    icon: "success",
                    title: 'Se ha enviado el ticket digital exitosamente!'
                  });

                  this.captionI.nativeElement.value = '';

                }, (err) => {
                  console.log(err);
                  Swal.fire('Error', err.error, 'error');
                  
                })
            
          }else{

            this.whatsappService.sendImage(this.user.uid!, this.ticketSelected.telefono, blob, caption, this.user.wp!)
                .subscribe( ({ok, msg}) => {
                  this.sendImage = false;
  
                  const Toast = Swal.mixin({
                    toast: true,
                    position: "top-end",
                    showConfirmButton: false,
                    timer: 2000,
                    timerProgressBar: true,
                    didOpen: (toast) => {
                      toast.onmouseenter = Swal.stopTimer;
                      toast.onmouseleave = Swal.resumeTimer;
                    }
                  });
      
                  Toast.fire({
                    icon: "success",
                    title: msg
                  });
  
                  this.captionI.nativeElement.value = '';
                  
                }, (err) => {
                  console.log(err);
                  Swal.fire('Error', err.error.msg, 'error');
                  this.sendImage = false;
                  
                })
          }


          // Enviar la imagen a la API
          
        }
      }, 'image/png');
    });


  }

  /** ================================================================
   *   ACTUALIZAR IMAGEN
  ==================================================================== */
  @ViewChild('fileImgMasive') fileImgMasive!: ElementRef;
  public imgTempPMasive: any = null;
  public subirImagenMasive!: any;
  public imgMasive: string = 'no-image';

  cambiarImageMasive(file: any): any{    
    
    this.subirImagenMasive = file.target.files[0];
    
    if (!this.subirImagenMasive) { return this.imgTempPMasive = null }    
    
    const reader = new FileReader();
    const url64 = reader.readAsDataURL(file.target.files[0]);
        
    reader.onloadend = () => {
      this.imgTempPMasive = reader.result;      
    }

  }

  /** ================================================================
   *   ADD DECORATOR WHATSAPP MASIVE
  ==================================================================== */
  addDeco(deco: string){

    this.message = this.message+' '+deco;
    this.whatMasive.nativeElement.focus();

  }

  /** ================================================================
   *   WHATSAPP MASIVE 
  ==================================================================== */
  public message: string = '';
  public sendMasive: boolean = false;
  @ViewChild('whatMasive') whatMasive!: ElementRef;
  @ViewChild('addImgMasive') addImgMasive!: ElementRef;
  sendMasiveW(imgS: boolean = false){

    if (!this.user.whatsapp) {
      Swal.fire('Atención', 'No tienes habilitada esta funcion', 'warning');
      return;
    }

    if (this.message.length < 5) {
      Swal.fire('Atención', 'Debes de agregar un mensaje con mas de 5 caracteres', 'warning');
      return;
    }

    let messages: any[] = [];
    this.sendMasive = true;

    const groupedTickets: { [telefono: string]: any[] } = {};

    // Agrupar los tickets por número de teléfono
    for (let i = 0; i < this.tickets.length; i++) {
      const ticket = this.tickets[i];
    
      if (ticket.estado !== 'Disponible') {
        const number = ticket.telefono.trim().replace(/\s/g, '').replace(/[^\d]/g, '');
        if (!groupedTickets[number]) {
          groupedTickets[number] = [];
        }
        groupedTickets[number].push(ticket);
      }
    }

    // Recorrer los grupos por número
    for (const number in groupedTickets) {
      const ticketsPersona = groupedTickets[number];
      const primerTicket = ticketsPersona[0]; // Usamos el primer ticket para obtener nombre, etc.
    
      let mensaje = this.message;
    
      if (mensaje.includes('@name')) {
        mensaje = mensaje.replace(/@name/g, '*' + primerTicket.nombre + '*');
      }
    
      if (mensaje.includes('@premio')) {
        mensaje = mensaje.replace(/@premio/g, '*' + this.rifa.name + '*');
      }
    
      if (mensaje.includes('@empresa')) {
        mensaje = mensaje.replace(/@empresa/g, '*' + (this.rifa.admin.empresa || '') + '*');
      }
    
      if (mensaje.includes('@number')) {
        // Concatenamos todos los números de los tickets
        const numeros = ticketsPersona.map(t => '*#' + t.numero + '*').join(', ');
        mensaje = mensaje.replace(/@number/g, numeros);
      }
    
      messages.push({
        number: number + '@s.whatsapp.net',
        message: mensaje
      });
    }
    
    if (imgS) {
      this.whatsappService.sendMessageMasiveImg(this.user.uid!, {contacts: messages}, this.user.wp!, this.subirImagenMasive)
          .subscribe( ({msg}) => {

            const Toast = Swal.mixin({
              toast: true,
              position: "top-end",
              showConfirmButton: false,
              timer: 2000,
              timerProgressBar: true,
              didOpen: (toast) => {
                toast.onmouseenter = Swal.stopTimer;
                toast.onmouseleave = Swal.resumeTimer;
              }
            });
  
            Toast.fire({
              icon: "success",
              title: msg
            });
            
            this.message = '';
            this.sendMasive = false;

            this.imgTempPMasive = ''; 
            this.fileImgMasive.nativeElement.value = '';
            this.addImgMasive.nativeElement.checked = false;

          }, (err) => {
            console.log(err);
            Swal.fire('Error', err.error.msg, 'error');
            this.sendMasive = false;          
          })
      
    }else{

      this.whatsappService.sendMessageMasive(this.user.uid!, {contacts: messages}, this.user.wp!)
          .subscribe( ({msg}) => {
  
            const Toast = Swal.mixin({
              toast: true,
              position: "top-end",
              showConfirmButton: false,
              timer: 2000,
              timerProgressBar: true,
              didOpen: (toast) => {
                toast.onmouseenter = Swal.stopTimer;
                toast.onmouseleave = Swal.resumeTimer;
              }
            });
  
            Toast.fire({
              icon: "success",
              title: msg
            });
            
            this.message = '';
            this.sendMasive = false;
  
          }, (err) => {
            console.log(err);
            Swal.fire('Error', err.error.msg, 'error');
            this.sendMasive = false;          
          })
    }
    


  }

  /** ================================================================
   *   SELECCIONAR PLANTILLA
  ==================================================================== */
  public templateSelected: any;
  seleccionarPlantilla(plantillaID: string){

    if (plantillaID === 'none') {
      delete this.templateSelected;
      return;
    }

    this.templates.map( temp => {
      if (temp.id === plantillaID) {
        this.templateSelected = temp;
      }
    })

  }

  /** ================================================================
   *   SEND MASIVE WITH WATI
  ==================================================================== */
  sendMassiveWATI() {

    if (!this.user.whatsapp) {
      Swal.fire('Atención', 'No tienes habilitada esta función', 'warning');
      return;
    }

    if (!this.templateSelected || !this.templateSelected.customParams?.length) {
      Swal.fire('Atención', 'Debes seleccionar una plantilla con parámetros', 'warning');
      return;
    }

    const receivers: any[] = [];
    const groupedTickets: { [telefono: string]: any[] } = {};

    // Agrupar los tickets por número de teléfono
    for (const ticket of this.tickets) {
      if (ticket.estado !== 'Disponible') {
        const number = ticket.telefono.trim().replace(/\s/g, '').replace(/[^\d]/g, '');
        if (!groupedTickets[number]) {
          groupedTickets[number] = [];
        }
        groupedTickets[number].push(ticket);
      }
    }

    // Construir estructura receivers
    for (const number in groupedTickets) {
      const ticketsPersona = groupedTickets[number];
      const primerTicket = ticketsPersona[0];

      // Construir parámetros personalizados (basado en la plantilla seleccionada)
      const customParams = this.templateSelected.customParams.map((param: any) => {
        let value = '';

        switch (param.paramName) {
          case 'tickets':
            value = ticketsPersona.map(t => `#${t.numero}`).join(', ');
            break;
          case 'nombre':
          case 'name':
            value = primerTicket.nombre || '';
            break;
          case 'cedula':
            value = primerTicket.cedula || '';
            break;
          case 'empresa':
            value = this.rifa.admin?.empresa || '';
            break;
          case 'premio':
            value = this.rifa?.name || '';
            break;
          default:
            value = '-'; // Por si el campo no existe
        }

        return {
          name: param.paramName,
          value
        };
      });

      receivers.push({
        whatsappNumber: number,
        customParams
      });
    }

    // Construir cuerpo final para WATI
    const body = {
      template_name: this.templateSelected.elementName,
      broadcast_name: this.templateSelected.elementName,
      receivers
    };

    this.watiService.sendTemplateMasive(this.user.watitoken!, this.user.watilink!, body)
        .subscribe( (resp: any) => {

          if (!resp.result) {
            Swal.fire('Error', resp.errors.error, 'error');
            return;       
          }

          Swal.fire('Estupendo', 'se estan enviando todos los mensajes', 'success');

        }, (err) =>{
          console.log(err);
          Swal.fire('Error', err.error, 'error');
          
        })

  }


  /** ================================================================
   *   EXPORTAR EXCEL
  ==================================================================== */
  exportar() {
    Swal.fire({ title: 'Generando Excel...', text: 'Procesando filtros, por favor espere', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    // Armamos el payload con el query actual que tienes en el componente
    let payload = {
        query: this.query,
    };

    payload.query.rifa = this.rifa.rifid || this.rifa._id;

    // Llamamos al servicio (Asegúrate de que use un .post() en tu service.ts)
    this.ticketsService.exportarTicketsExcel(payload).subscribe((resp: any) => {
        Swal.close();
        const ticketsBD = resp.tickets;
        let ticketsExport: any[] = [];

        // ... Mismo ciclo for que te di en la respuesta anterior para armar el Excel ...
        for (const ticket of ticketsBD) {
            let tick: any = {
                Numero: ticket.numero,
                Monto: ticket.monto,
                Nombres: ticket.nombre || '',
                Cedula: ticket.cedula || '',
                Telefono: ticket.telefono || '',
                Direccion: ticket.direccion || '',
                Estado: ticket.estado,
                Ruta: ticket.ruta ? ticket.ruta.name : '',
                Vendedor: ticket.vendedor ? ticket.vendedor.name : '',
                TotalAbonado: ticket.totalPagado || 0 
            };

            if (ticket.historialPagos && ticket.historialPagos.length > 0) {
                for (let i = 0; i < ticket.historialPagos.length; i++) {
                    const pago = ticket.historialPagos[i]; 
                    tick[`Pago${i+1}_USD`] = pago.equivalencia || pago.monto;
                    tick[`Fecha${i+1}`] = new Date(pago.fecha).toLocaleDateString();
                }
            }     
            
            ticketsExport.push(tick);
        }

        const ws = XLSX.utils.json_to_sheet(ticketsExport);
        Object.keys(ws).forEach(cell => {
            if (cell.startsWith('A') && cell !== 'A1') { ws[cell].t = 's'; ws[cell].z = '@'; }
        });
          
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Tickets_Filtrados");
        XLSX.writeFile(wb, `Reporte_Tickets.xls`);

    }, (err) => {
        Swal.fire('Error', err.error.msg, 'error');
        console.log(err);
        
    });
  }

  exportarAgrupado() {
    // Es buena práctica poner un loading, procesar Excel puede congelar la pantalla un segundo
    Swal.fire({ title: 'Agrupando Datos...', text: 'Por favor espere', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    let agrupado: { [telefono: string]: any } = {};
    let maxPagos = 0;

    let payload = {
        query: this.query, 
    };
    payload.query.rifa = this.rifa.rifid || this.rifa._id;

    this.ticketsService.exportarTicketsExcel(payload).subscribe((resp: any) => {
        Swal.close();
        const ticketsBD = resp.tickets;
        
        for (const ticket of ticketsBD) {
            const telefono = ticket.telefono?.trim()?.replace(/\s/g, '') || 'SinTeléfono';

            if (!agrupado[telefono]) {
                agrupado[telefono] = {
                    Nombres: String(ticket.nombre || ''),
                    Cedula: String(ticket.cedula || ''),
                    Telefono: String(ticket.telefono || ''),
                    Direccion: String(ticket.direccion || ''),
                    Números: [],
                    Estados: new Set(),
                    MontoTotal: 0,
                    Abonado: 0,
                    Pagos: [],
                    Ruta: String(ticket.ruta?.name || ''),
                    Vendedor: String(ticket.vendedor?.name || '')
                };
            }

            agrupado[telefono].Números.push(`#${ticket.numero}`);
            agrupado[telefono].Estados.add(ticket.estado);
            agrupado[telefono].MontoTotal += Number(ticket.monto || 0);

            // 🔥 CORRECCIÓN 1: Sumamos directamente el totalPagado que viene de la BD
            agrupado[telefono].Abonado += Number(ticket.totalPagado || 0);

            // 🔥 CORRECCIÓN 2: Iteramos sobre "historialPagos" (que trae los viejos + nuevos)
            if (ticket.historialPagos?.length) {
                for (const pago of ticket.historialPagos) {
                    
                    // 🔥 CORRECCIÓN 3: Priorizamos la equivalencia (USD)
                    const monto = Number(pago.equivalencia || pago.monto || 0);
                    const fecha = pago.fecha ? new Date(pago.fecha).toLocaleDateString() : '';
                    
                    agrupado[telefono].Pagos.push({ monto: String(monto), fecha: String(fecha) });
                }
            }

            // Actualizar el máximo número de pagos
            maxPagos = Math.max(maxPagos, agrupado[telefono].Pagos.length);
        }

        const resultado: any[] = [];

        Object.values(agrupado).forEach((cliente: any) => {
            const row: any = {
                Nombres: cliente.Nombres,
                Cedula: cliente.Cedula,
                Telefono: cliente.Telefono,
                Direccion: cliente.Direccion,
                CantidadTickets: cliente.Números.length, 
                Números: cliente.Números.join(', '),
                Estado: Array.from(cliente.Estados).join(', '),
                MontoTotal: Number(cliente.MontoTotal || 0),
                Abonado: Number(cliente.Abonado || 0),
                Ruta: cliente.Ruta,
                Vendedor: cliente.Vendedor
            };

            // Rellenar todos los pagos hasta maxPagos
            for (let i = 0; i < maxPagos; i++) {
                const pago = cliente.Pagos[i];
                row[`Pago${i + 1}_USD`] = pago ? pago.monto : '';
                row[`Fecha${i + 1}`] = pago ? pago.fecha : '';
            }

            resultado.push(row);
        });

        const ws = XLSX.utils.json_to_sheet(resultado);

        Object.keys(ws).forEach(cell => {
            if ((cell.startsWith('C') || cell.startsWith('B')) && cell !== 'C1' && cell !== 'B1') {
                ws[cell].t = 's';
                ws[cell].z = '@';
            }
        });

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Clientes');

        const title = `${this.rifa.name}_agrupado.xls`;
        XLSX.writeFile(wb, title);

    }, (err) => {
        Swal.fire('Error', err.error?.msg || 'Error al exportar los datos', 'error');
        console.log(err);
    });
  }


//   exportarAgrupado() {
//   let agrupado: { [telefono: string]: any } = {};

//   for (const ticket of this.tickets) {
//     const telefono = ticket.telefono?.trim()?.replace(/\s/g, '') || 'SinTeléfono';

//     if (!agrupado[telefono]) {
//       agrupado[telefono] = {
//         Nombres: String(ticket.nombre || ''),
//         Cedula: String(ticket.cedula || ''),
//         Telefono: String(ticket.telefono || ''),
//         Direccion: String(ticket.direccion || ''),
//         Números: [],
//         Estados: new Set(),
//         MontoTotal: 0,
//         Abonado: 0,
//         Pagos: [],
//         Ruta: String(ticket.ruta?.name || ''),
//         Vendedor: String(ticket.vendedor?.name || '')
//       };
//     }

//     agrupado[telefono].Números.push(`#${ticket.numero}`);
//     agrupado[telefono].Estados.add(ticket.estado);
//     agrupado[telefono].MontoTotal += Number(ticket.monto || 0);

//     if (ticket.pagos?.length) {
//       for (const pago of ticket.pagos) {
//         const monto = Number(pago.monto || 0);
//         const fecha = pago.fecha ? new Date(pago.fecha).toLocaleDateString() : '';
//         agrupado[telefono].Abonado += monto;
//         agrupado[telefono].Pagos.push({ monto: String(monto), fecha: String(fecha) });
//       }
//     }
//   }

//   const resultado: any[] = [];

//   Object.values(agrupado).forEach((cliente: any) => {
//     const row: any = {
//       Nombres: cliente.Nombres,
//       Cedula: cliente.Cedula,
//       Telefono: cliente.Telefono,
//       Direccion: cliente.Direccion,
//       Números: cliente.Números.join(', '),
//       Estado: Array.from(cliente.Estados).join(', '),
//       MontoTotal: Number(cliente.MontoTotal || 0),
//       Abonado: Number(cliente.Abonado || 0),
//       Ruta: cliente.Ruta,
//       Vendedor: cliente.Vendedor
//     };

//     cliente.Pagos.forEach((pago: any, index: number) => {
//       row[`Pago${index + 1}`] = pago.monto;
//       row[`Fecha${index + 1}`] = pago.fecha;
//     });

//     // Sanitizar todos los campos para evitar errores de tipos
//     for (const key in row) {
//       const value = row[key];
//       if (
//         typeof value !== 'string' &&
//         typeof value !== 'number' &&
//         typeof value !== 'boolean'
//       ) {
//         row[key] = String(value ?? '');
//       }

//       // Eliminar NaN o undefined
//       if (value === undefined || value === null || Number.isNaN(value)) {
//         row[key] = '';
//       }
//     }

//     resultado.push(row);
//   });

//   const ws = XLSX.utils.json_to_sheet(resultado);

//   Object.keys(ws).forEach(cell => {
//     if ((cell.startsWith('C') || cell.startsWith('B')) && cell !== 'C1' && cell !== 'B1') {
//       ws[cell].t = 's';
//       ws[cell].z = '@';
//     }
//   });

//   const wb = XLSX.utils.book_new();
//   XLSX.utils.book_append_sheet(wb, ws, 'Clientes');

//   const title = `${this.rifa.name}_agrupado.xls`;
//   XLSX.writeFile(wb, title);
// }


// exportarAgrupado2() {
//   let agrupado: { [telefono: string]: any } = {};

//   for (const ticket of this.tickets) {
//     const telefono = ticket.telefono?.trim()?.replace(/\s/g, '') || 'SinTeléfono';

//     if (!agrupado[telefono]) {
//       agrupado[telefono] = {
//         Nombres: ticket.nombre || '',
//         Cedula: ticket.cedula || '',
//         Telefono: ticket.telefono || '',
//         Direccion: ticket.direccion || '',
//         Números: [],
//         Estados: new Set(),
//         MontoTotal: 0,
//         Abonado: 0,
//         Pagos: [],

//         Ruta: ticket.ruta?.name || '',
//         Vendedor: ticket.vendedor?.name || ''
//       };
//     }

//     // Agregar número y estado
//     agrupado[telefono].Números.push(`#${ticket.numero}`);
//     agrupado[telefono].Estados.add(ticket.estado);
//     agrupado[telefono].MontoTotal += ticket.monto;

//     // Agregar pagos
//     if (ticket.pagos?.length) {
//       for (const pago of ticket.pagos) {
//         agrupado[telefono].Abonado += pago.monto;
//         agrupado[telefono].Pagos.push({
//           monto: pago.monto,
//           fecha: new Date(pago.fecha!).toLocaleDateString()
//         });
//       }
//     }
//   }

//   // Preparar array final para exportar
//   const resultado: any[] = [];

//   Object.values(agrupado).forEach((cliente: any) => {
//     const row: any = {
//       Nombres: cliente.Nombres,
//       Cedula: cliente.Cedula,
//       Telefono: cliente.Telefono,
//       Direccion: cliente.Direccion,
//       Números: cliente.Números.join(', '),
//       Estado: Array.from(cliente.Estados).join(', '),
//       MontoTotal: cliente.MontoTotal,
//       Abonado: cliente.Abonado,
//       Ruta: cliente.Ruta,
//       Vendedor: cliente.Vendedor
//     };

//     // Agregar pagos como columnas Pago1, Fecha1, Pago2...
//     cliente.Pagos.forEach((pago: any, index: number) => {
//       row[`Pago${index + 1}`] = pago.monto;
//       row[`Fecha${index + 1}`] = pago.fecha;
//     });

//     resultado.push(row);
//   });

//   // Exportar con xlsx
//   const ws = XLSX.utils.json_to_sheet(resultado);

//   // Marcar columna A como texto si es necesario (por ejemplo, Cédula o Teléfono)
//   Object.keys(ws).forEach(cell => {
//     if ((cell.startsWith('C') || cell.startsWith('B')) && cell !== 'C1' && cell !== 'B1') {
//       ws[cell].t = 's';
//       ws[cell].z = '@';
//     }
//   });

//   const wb = XLSX.utils.book_new();
//   XLSX.utils.book_append_sheet(wb, ws, 'Clientes');

//   const title = `${this.rifa.name}_agrupado.xls`;
//   XLSX.writeFile(wb, title);
// }


  /** ================================================================
   *   AGREGAR MONTO
  ==================================================================== */
  @ViewChild ('newMontoI') newMontoI!: ElementRef;
  @ViewChild ('newMontoQty') newMontoQty!: ElementRef;
  addMonto(monto: any, qty: any){
    monto = Number(monto);
    qty = Number(qty);

    if (monto < 0 || !monto) {
      Swal.fire('Atención', 'El monto debe ser mayor a cero', 'warning');
      return;
    }

    this.rifa.montos.push({
      monto,
      qty
    })

    this.rifasService.updateRifa({montos: this.rifa.montos}, this.rifa.rifid!)
        .subscribe( ({}) => {

          Swal.fire('Estupendo', 'Se ha agregado el nuevo monto exitosamente', 'success');
          this.newMontoI.nativeElement.value = '';
          this.newMontoQty.nativeElement.value = '';

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ================================================================
   *   ELIMINAR MONTO
  ==================================================================== */
  delMonto(i: any){

    this.rifa.montos.splice(i, 1);

    this.rifasService.updateRifa({montos: this.rifa.montos}, this.rifa.rifid!)
        .subscribe( ({}) => {

          Swal.fire('Estupendo', 'Se ha eliminado el monto exitosamente', 'success');

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })


  }

  /** ================================================================
   *   AGREGAR BOTONES
  ==================================================================== */
  public newBtnFormSubmitted: boolean = false;
  public newBtnForm = this.fb.group({
    name: ['', [Validators.required]],
    monto: [0, [Validators.required, Validators.min(1)]],
    qty: [0, [Validators.required, Validators.min(1)]],
    color: ['#000', [Validators.required]],
    fondo: ['#ffffff', [Validators.required]],
  })

  addBtn(){

    this.newBtnFormSubmitted = true;

    if (this.newBtnForm.invalid) {
      return;
    }

    this.rifa.botones.push({
      name: (this.newBtnForm.value.name)? this.newBtnForm.value.name: '',
      monto: (this.newBtnForm.value.monto)? this.newBtnForm.value.monto : 0,
      qty: (this.newBtnForm.value.qty)? this.newBtnForm.value.qty : 0,
      color: (this.newBtnForm.value.color)? this.newBtnForm.value.color: '',
      fondo: (this.newBtnForm.value.fondo)? this.newBtnForm.value.fondo: ''
    })

    this.rifasService.updateRifa({botones: this.rifa.botones}, this.rifa.rifid!)
        .subscribe( ({rifa}) => {

          this.newBtnFormSubmitted = false;
          this.newBtnForm.reset({
            qty: 0,
            monto: 0,
            color: '#000000',
            fondo: '#ffffff'
          })
          Swal.fire('Estupendo', 'Se ha agregado un boton nuevo', 'success');

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })


  }

  validateBtn(campo: string):boolean{

    if (this.newBtnFormSubmitted && this.newBtnForm.get(campo)?.invalid ) {
      return true;
    } else {
      return false;
    }

  }


  /** ================================================================
   *   ELIMINAR BOTON
  ==================================================================== */
  delBoton(i: any){


    this.rifa.botones.splice(i, 1);

    this.rifasService.updateRifa({botones: this.rifa.botones}, this.rifa.rifid!)
        .subscribe( ({}) => {

          Swal.fire('Estupendo', 'Se ha eliminado el boton exitosamente', 'success');

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ================================================================
   *   CONVERTIR EN BASE64 EL LOGO
  ==================================================================== */
  convertImageToBase64(imageUrl: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous'; // Importante para evitar problemas de CORS
      img.src = imageUrl;

      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));  // Convierte la imagen a Base64
      };

      img.onerror = (error) => reject(error);
    });
  }

  /** ================================================================
   *   WRAP TEXT
  ==================================================================== */
  wrapText(text: string, lineLength: number): string[] {
    const regex = new RegExp(`.{1,${lineLength}}`, 'g');
    return text.match(regex) || [];
  }

  /** ================================================================
   *  PRINT INVOICE
  ==================================================================== */
  @ViewChild('PrintTemplate') PrintTemplateTpl!: TemplateRef<any>;
  printTemplate() {
    this.imprimiendo = true;
    setTimeout(() => {
      this.printerService.printDiv('PrintTemplateTpl');
      this.imprimiendo = false
    }, 500);
  }

  /** ================================================================
   *   printTicket
  ==================================================================== */
  public app = environment.app;
  public imprimiendo: boolean = false;
  async printTicket() {
    
    this.imprimiendo = true;

    const content:any = document.getElementById('captureImprimir')?.innerText;  
    

    if (localStorage.getItem('typePrinter') === 'ESC') {
      this.printTicketImpresora(content);
    }else{
      // this.printTicketImpresora(fullCommand);  
      const comando = await this.generarComandoTSPL();
      this.printTicketImpresora(comando);  
            
    }

  }

  async printTicketImpresora(content: any) {
    if (content) {
      this.bluetoothService.printText(content)
        .then(response => {
          this.imprimiendo = false;
        })
        .catch(error => {
          this.imprimiendo = false;
          console.error(error)
        });
    }
  }

  /** ================================================================
   *   GENERAR TICKET TSPL
  ==================================================================== */
  generarComandoTSPL() {
    let y = 10; // posición vertical inicial
    const salto = 30; // salto vertical por línea (ajustable)
    const comandos: string[] = [];

    // Función auxiliar para agregar línea y sumar Y
    const addLine = (text: string, fontSize = 1, center = false) => {
      const x = center ? Math.max(0, (384 - (text.length * 12 * fontSize)) / 2) : 10;
      comandos.push(`TEXT ${x},${y},"3",0,${fontSize},${fontSize},"${text}"`);
      y += salto * fontSize;
    };

    const wrapText = (text: string, maxChars: number): string[] => {
      const lines = [];
      while (text.length > maxChars) {
        lines.push(text.slice(0, maxChars));
        text = text.slice(maxChars);
      }
      if (text) lines.push(text);
      return lines;
    };

    // --- Comenzamos línea por línea según tu estructura ---
    wrapText(this.rifa.admin.empresa, 23).forEach(line => addLine(line, 1, true));      
    addLine(`#${this.ticketSelected.numero}`, 3, true); // triple tamaño y centrado
    addLine(this.ticketSelected.estado === "Pagado" ? "Pagado" : "Apartado", 1, true);
    addLine("-----------------------");

    wrapText(this.rifa.name, 23).forEach(line => addLine(line));
    addLine("-----------------------");

    addLine(`Precio: ${this.ticketSelected.monto}$`);
    addLine("--------fecha---------");
    
    let fecha = new Date(this.rifa.fecha)

    addLine(`${fecha.getDate()}-${fecha.getMonth()+1}-${fecha.getFullYear()} ${fecha.getHours()}:${fecha.getMinutes()}`);
    addLine("-------loteria--------");

    wrapText(`${this.rifa.loteria}`, 23).forEach(line => addLine(line));
    addLine("-------cliente--------");

    wrapText(this.ticketSelected.nombre, 23).forEach(line => addLine(line));
    wrapText(this.ticketSelected.telefono, 23).forEach(line => addLine(line));
    addLine("--------pagos---------");
    
    this.ticketSelected.pagos.forEach((pago: any) => {

      let fechap = new Date(pago.fecha);

      wrapText(`-- ${pago.monto}$ - ${fechap.getDate()}/${fechap.getMonth()+1}/${fechap.getFullYear()}`, 23).forEach(line => addLine(line));
    });
    addLine("-----------------------");

    let resta = this.ticketSelected.monto;
    for (const pago of this.ticketSelected.pagos) {
      resta -= pago.monto;
    }

    addLine(`resta: ${resta}$`);

    const altoTotal = y + 20;

    const fullCommand = `SIZE 58 mm, ${altoTotal} mm\nOFFSET 0 \nDENSITY 10 \nSPEED 4 \nDIRECTION 1 \nREFERENCE 0,0\nCLS\n${comandos.join('\n')}\nPRINT 1,1`;

    return fullCommand;
  }

  /** ================================================================
   *   DESCARGAR PLANTILLA DE EXCEL
  ==================================================================== */
  plantilla(){

    let tickets = [{
        numero: '001',
        monto: 20,
        estado: 'Apartado',
        cedula: '11111111',
        direccion: 'direccion 1',
        nombre: 'pepito perez',
        telefono: '584247111111',
        ruta: 'nombre de la ruta',
      },
      {
        numero: '221',
        monto: 20,
        estado: 'Pagado',
        cedula: '2222222',
        direccion: 'direccion 2',
        nombre: 'fulanito diaz',
        telefono: '584247222222',
        ruta: 'nombre de la ruta',
    
      }
    ];

    /* generate a worksheet */
    var ws = XLSX.utils.json_to_sheet(tickets);

    // Forzar tipo texto a la columna A (números de tickets)
    Object.keys(ws).forEach(cell => {
      if (cell.startsWith('A') && cell !== 'A1') {
        ws[cell].z = '@'; // z = formato, '@' es texto
        ws[cell].t = 's';  // t = tipo, 's' es string
      }
    });

    /* add to workbook */
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "tickets");

    /* title */
    let title = 'plantilla.xls';

    /* write workbook and force a download */
    XLSX.writeFile(wb, title);
  }

  /** ================================================================
   *   IMPORTAR PRODUCTOS CON EXCEL
  ==================================================================== */
  public arrayExceltUpdate:any;
  public excelUpdate!:File;
  public ticketsMasivesJson: any[] = [];
  public sendExcel: boolean = false;

  selectFileExcel(event: any){
    this.excelUpdate= event.target.files[0]; 
  }

  UploadExcel() {

    this.ticketsMasivesJson = [];

    if (!this.excelUpdate) {
      Swal.fire('Atención', 'No has seleccionado ningun archivo de excel', 'info');
      return;
    }

    this.sendExcel = true;

    let fileReader = new FileReader();
      fileReader.onload = (e) => {

          this.arrayExceltUpdate = fileReader.result;
          var data = new Uint8Array(this.arrayExceltUpdate);
          var arr = new Array();

          for(var i = 0; i != data.length; ++i) arr[i] = String.fromCharCode(data[i]);
          
          var bstr = arr.join("");
          var workbook = XLSX.read(bstr, {type:"binary"});
          var first_sheet_name = workbook.SheetNames[0];
          var worksheet = workbook.Sheets[first_sheet_name];
          
          this.ticketsMasivesJson = XLSX.utils.sheet_to_json(worksheet,{raw:true});

          this.ticketsService.saveTicketMasive({tickets: this.ticketsMasivesJson, rifid: this.rifa.rifid})
              .subscribe( ({msg, ticketsNoEncontrados, rutasSinCoincidencia}) => {

                this.query = {
                  desde: 0,
                  hasta: 1000,
                  sort: {numero: 1}
                }
                this.loadTickets();

                Swal.fire('Estupendo', `${msg} ${(ticketsNoEncontrados.length > 0)? `, Tickets no encontrados o no disponibles ${ticketsNoEncontrados.length}`: ''} ${(rutasSinCoincidencia.length > 0)? `, Rutas no encontradas ${rutasSinCoincidencia.length}`: ''} `, 'success');                
                this.sendExcel = false;
                
              }, (err) => {
                this.sendExcel = false;
                console.log(err);
                Swal.fire('Error', err.error.msg, 'error');                
              })
          

      }
      
      fileReader.readAsArrayBuffer(this.excelUpdate);
  };

  /** ================================================================
   *   LOAD MODULES
  ==================================================================== */
  public modulos: any[] = [];
  loadModules(){

    this.smsService.loadModules()
        .subscribe( ({modulos}) => {

          this.modulos = this.smsService.modulos;                  

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.eror.msg, 'error');          
        })
  }

  /** ================================================================
   *   SELECTED MODULE
  ==================================================================== */
  selectModule(module: any){

    const modulo: any ={
      "path": module.path,    
      "url": this.local_url, 
      "admin": this.user.uid
    }
    
    this.smsService.selectModulo(modulo)
    .subscribe( () => {
        module.activo = true;
        Swal.fire({
          toast: true,
          showConfirmButton: false,
          text: 'Se ha activado el modulo exitosamente!',
          icon: 'success',
          timer: 1500
        })
      
        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  /** ================================================================
   *   ENVIAR SMS
  ==================================================================== */
  public sendS: boolean = false;
  sendSMS(message: string){

    message = message.replace(/[\r\n/*]+/g, ' ').trim();

    if (message.length > 160) {
      Swal.fire('Atención', 'para SMS el maximo de caracteres es de 160', 'warning');
      return;
    }

    if (this.ticketSelected.telefono) {
        
        this.sendS = true;

        this.smsService.sendMessageSMS({message: message, number: '+'+this.ticketSelected.telefono.trim()})
          .subscribe( ({ok, msg}) => {

                this.sendS = false;
  
                const Toast = Swal.mixin({
                  toast: true,
                  position: "top-end",
                  showConfirmButton: false,
                  timer: 2000,
                  timerProgressBar: true,
                  didOpen: (toast) => {
                    toast.onmouseenter = Swal.stopTimer;
                    toast.onmouseleave = Swal.resumeTimer;
                  }
                });
  
                Toast.fire({
                  icon: "success",
                  title: msg
                });
                
              }, (err)=> {
                console.log(err);
                Swal.fire('Error', err.error.msg, 'error');            
                this.sendS = false;
              })  

      }
        
  }

  /** ================================================================
   *   ENVIAR SMS
  ==================================================================== */
  public sendSMasive: boolean = false;
  sendSmsMasives(){

    let messages: any[] = [];
    this.sendSMasive = true;
    
    this.message = this.message.replace(/[\r\n]+/g, '').trim();
    if (this.message.length > 160) {
      Swal.fire('Atención', 'para SMS el maximo de caracteres es de 160', 'warning');
      return;
    }
    
    const groupedTickets: { [telefono: string]: any[] } = {};
    
    // Agrupar los tickets por número de teléfono
    for (let i = 0; i < this.tickets.length; i++) {
      const ticket = this.tickets[i];
    
      if (ticket.estado !== 'Disponible') {
        const number = ticket.telefono.trim().replace(/\s/g, '').replace(/[^\d]/g, '');
        if (!groupedTickets[number]) {
          groupedTickets[number] = [];
        }
        groupedTickets[number].push(ticket);
      }
    }

    // Recorrer los grupos por número
    for (const number in groupedTickets) {
      const ticketsPersona = groupedTickets[number];
      const primerTicket = ticketsPersona[0]; // Usamos el primer ticket para obtener nombre, etc.
      
      let mensaje = this.message;
    
      if (mensaje.includes('@name')) {
        mensaje = mensaje.replace(/@name/g, primerTicket.nombre);
      }
    
      if (mensaje.includes('@premio')) {
        mensaje = mensaje.replace(/@premio/g, this.rifa.name);
      }
    
      if (mensaje.includes('@empresa')) {
        mensaje = mensaje.replace(/@empresa/g, (this.rifa.admin.empresa || ''));
      }
    
      if (mensaje.includes('@number')) {
        // Concatenamos todos los números de los tickets
        const numeros = ticketsPersona.map(t => '#' + t.numero).join(', ');
        mensaje = mensaje.replace(/@number/g, numeros);
      }

      if (number.startsWith('58')) {
        // El número es venezolano 
        messages.push({
          number: '+'+number,
          message: mensaje
        });
      }
    
    }

    this.smsService.sendMessageMasiveSMS({messages})
          .subscribe( ({msg, total}) => {
  
            const Toast = Swal.mixin({
              toast: true,
              position: "top-end",
              showConfirmButton: false,
              timer: 2000,
              timerProgressBar: true,
              didOpen: (toast) => {
                toast.onmouseenter = Swal.stopTimer;
                toast.onmouseleave = Swal.resumeTimer;
              }
            });
  
            Toast.fire({
              icon: "success",
              title: msg
            });
            
            this.message = '';
            this.sendSMasive = false;
  
          }, (err) => {
            console.log(err);
            Swal.fire('Error', err.error.msg, 'error');
            this.sendSMasive = false;          
          })

  }

  /** ================================================================
   *   LLAMAR
  ==================================================================== */
  makeCall(number: string){

    this.smsService.callClient('+'+number)
        .subscribe( () => {

          Swal.fire({
            toast: true,
            text: `Llamando al ${number}`,
            showConfirmButton: false,
            icon: 'success',
            timer: 1500
          })

        }, (err) => {
          console.log(err);
          Swal.fire('Error', err.error.msg, 'error');          
        })

  }

  
  /** ================================================================
   *   COMPRAS POR PASARELAS
  ==================================================================== */
  public ventas: Venta[] = [];
  public totalVentasP: number = 0;
  public loadingComprasPasarelas: boolean = false;
  public queryV: any = {
    desde: 0,
    hasta: 50,
    estado: 'Pagado',
    sort: {fecha: -1}
  };

  loadComprasPasarela(){

    this.queryV.rifa = this.rifa.rifid;
    this.loadingComprasPasarelas = true;
    
    this.ventasService.loadVentasQuery(this.queryV)
    .subscribe( ({ventas, total}) => {
          

          this.loadingComprasPasarelas = false;
          this.ventas = ventas; 
          this.ventas = ventas.map(v => ({ ...v, showTickets: false }));
          this.totalVentasP = total;
          
        },(err) => {
          console.log(err);
          this.loadingComprasPasarelas = false;
          Swal.fire('Error', err.error.msg, 'error');          
        })
  }

  
  /** ================================================================
   *   CAMBIAR PAGINA
  ==================================================================== */
  @ViewChild('mostrarP') mostrarPasarela!: ElementRef;
  cambiarPaginaPasarela (valor: number){
    
    this.queryV.desde += valor;

    if (this.queryV.desde < 0) {
      this.queryV.desde = 0;
    }
    
    this.loadComprasPasarela();
    
  }
  
  /** ================================================================
   *   CHANGE LIMITE
  ==================================================================== */
  limiteChangePasarela( cantidad: any ){  

    this.queryV.hasta = Number(cantidad);    
    this.loadComprasPasarela();

  }

  /** ================================================================
   *   CHANGE STATUS PASARELA
  ==================================================================== */
  statusChangePasarela(estado: string){
    if (estado === 'Todos') {
      delete this.queryV.estado;
    } else {
      this.queryV.estado = estado;  
    }

    this.loadComprasPasarela();
  }

  /** ================================================================
   *   CHANGE DONADOS PASARELA
  ==================================================================== */
  changeDonado(donado: string){
    if (donado === 'Todos') {
      delete this.queryV.donado;
    } else {
      this.queryV.estado = (donado === 'Si')?true:false;  
    }

    this.loadComprasPasarela();
  }

  /** ================================================================
   *   ABRIR SKYDROPX
  ==================================================================== */
  abrirSkydropx(venta: Venta){

    const Toast = Swal.mixin({
      toast: true,
      position: "top-end",
      showConfirmButton: false,
      timer: 2000,
      timerProgressBar: true,
      didOpen: (toast) => {
        toast.onmouseenter = Swal.stopTimer;
        toast.onmouseleave = Swal.resumeTimer;
      }
    });            

    if(venta.donar){

      Toast.fire({
        icon: "success",
        title: 'Esta venta a sido donada por el participante'
      });
      return;

    }

    if (venta.estado !== 'Pagado') {
      Toast.fire({
        icon: "warning",
        title: `Pago ${venta.estado}`
      });
      return;
    }

    if (venta.pais !== 'Colombia') {
      Swal.fire({
        title: 'Venta exterior',
        text: 'El cliente es del exterior, datos del cliente:',
        html: `
          <ul class="list-group">
          <li class="list-group-item text-center"> <strong> INFORMACION DEL CLIENTE</strong></li>
            <li class="list-group-item"> <strong> Nombres:</strong> ${venta.nombre}</li>
            <li class="list-group-item"> <strong> Cedula:</strong> ${venta.cedula}</li>
            <li class="list-group-item"> <strong> Telefono:</strong> ${venta.telefono}</li>
            <li class="list-group-item"> <strong> Pais:</strong> ${venta.pais}</li>
            <li class="list-group-item"> <strong> Estado / Depart.:</strong> ${venta.departamento}</li>
            <li class="list-group-item"> <strong> Ciudad:</strong> ${venta.ciudad}</li>
            <li class="list-group-item text-center"> <strong> INFORMACION DE LA COMPRA</strong></li>
            <li class="list-group-item"> <strong> Producto:</strong> ${venta.item.name}</li>
            <li class="list-group-item"> <strong> Cantidad:</strong> ${venta.item.qty}</li>
            <li class="list-group-item"> <strong> Color:</strong> ${venta.item.color}</li>
            <li class="list-group-item"> <strong> Talla:</strong> ${venta.item.size}</li>
          </ul>

        `,
        icon: 'info',
        showCancelButton: false,
      })

      return;
    }

    if (venta.guia) {
      window.open(venta.guia, '_blank');
      window.open(venta.trackingUrl, '_blank');
    }else{
      this.mostrarDetalleEnvio(venta); 
    }


  }

  mostrarDetalleEnvio(venta: any) {
    const item = venta.item || {};
    const esDonacion = venta.donar;
    
    // HTML estructurado para el modal de SweetAlert2
    const htmlContent = `
      <div style="text-align: left; font-size: 0.9rem; color: #e0e0e0;">
        
        <!-- DETALLES DEL PRODUCTO / ITEM -->
        <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid #444; border-radius: 8px; padding: 12px; margin-bottom: 12px;">
          <div style="color: #f3b111; font-weight: bold; margin-bottom: 8px; font-size: 1rem; border-bottom: 1px solid #444; padding-bottom: 4px;">
            📦 Detalle del Producto
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
            <div><strong>Producto:</strong> ${item.name || 'N/A'}</div>
            <div><strong>Cantidad:</strong> <span class="badge bg-warning text-dark font-monospace">${item.qty || 1} ud(s)</span></div>
            <div><strong>Talla:</strong> ${item.size || 'N/A'}</div>
            <div><strong>Color:</strong> ${item.color || 'N/A'}</div>
            <div><strong>Precio Unit:</strong> $${(item.price || 0).toLocaleString()}</div>
            <div><strong>Total:</strong> $${(venta.monto || 0).toLocaleString()}</div>
          </div>
        </div>

        <!-- DETALLES DEL DESTINATARIO Y ENVÍO -->
        <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid #444; border-radius: 8px; padding: 12px; margin-bottom: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #444; padding-bottom: 4px; margin-bottom: 8px;">
            <span style="color: #f3b111; font-weight: bold; font-size: 1rem;">📍 Destino del Envío</span>
            ${
              esDonacion 
              ? '<span style="background: #198754; color: white; padding: 2px 8px; border-radius: 4px; font-size: 0.75rem;">❤️ DONADO</span>'
              : '<span style="background: #0d6efd; color: white; padding: 2px 8px; border-radius: 4px; font-size: 0.75rem;">🚚 PARA DESPACHO</span>'
            }
          </div>

          ${
            esDonacion 
            ? '<p style="color: #98c379; margin: 0;">El cliente decidió <strong>donar</strong> este producto. No requiere despacho físico.</p>'
            : `
              <div style="line-height: 1.5;">
                <div><strong>Destinatario:</strong> ${venta.nombre}</div>
                <div><strong>Cédula / ID:</strong> ${venta.cedula}</div>
                <div><strong>Teléfono:</strong> +${venta.codigo} ${venta.telefono}</div>
                <div><strong>Correo:</strong> ${venta.correo}</div>
                <div style="margin-top: 6px;"><strong>Ubicación:</strong> ${venta.ciudad}, ${venta.departamento} (${venta.pais})</div>
                <div><strong>Dirección:</strong> ${venta.direccion}</div>
                <div style="margin-top: 4px;"><strong>Estado Envío:</strong> <span style="color: #f3b111;">${venta.statusEnvio || 'Pendiente'}</span></div>
              </div>
            `
          }
        </div>

        <!-- GUÍA DE TRANSPORTE SI YA EXISTE -->
        ${
          venta.guia 
          ? `
            <div style="text-align: center; margin-top: 8px;">
              <a href="${venta.guia}" target="_blank" rel="noopener noreferrer" 
                style="background: #f3b111; color: #000; padding: 8px 16px; border-radius: 6px; text-decoration: none; font-weight: bold; display: inline-block;">
                📄 Ver Guía Skydropx en PDF
              </a>
            </div>
          ` 
          : ''
        }

      </div>
    `;

    Swal.fire({
      title: `<span style="color: #fff; font-size: 1.2rem;">Información de Compra y Despacho</span>`,
      html: htmlContent,
      background: '#1e1e1e',
      showCloseButton: true,
      showConfirmButton: true,
      confirmButtonColor: '#f3b111',
      confirmButtonText: '<span style="color: #000; font-weight: bold;">Cerrar</span>',
      customClass: {
        popup: 'border border-secondary shadow-lg'
      }
    });
  }

  /** ================================================================
   *   API OFICIAL DE WHATSAPP - ENVIAR PLANTILLA
  ==================================================================== */
  
    public templatesApi: any[] = [];
    public templateSelectedApi: any = null;
    public showTemplateModal: boolean = false;
  
  // Función para cargar las plantillas desde Meta
  loadTemplatesApi() {

    let query: any = {
      desde: 0,
      hasta: 1000,
      sort: { createdAt: -1 },
      active: true,
      status: 'APPROVED'
    }

    this.templatesServices.loadTemplates(this.internalApiKey, query).subscribe({
      next: ({templates, total}) => {
        // Meta devuelve un array de plantillas. Filtramos solo las 'APPROVED'
        this.templates = templates;
        this.showTemplateModal = true; // Abrimos el modal una vez cargadas
      },
      error: (err) => {
        console.error('Error al obtener plantillas', err);
        alert('No se pudieron cargar las plantillas de Meta');
      }
    });
  }

  isSending: boolean = false;
  sendingIndex: number = 0;
  showMassTemplateModal: boolean = false;
  public internalApiKey: string = 'none';

  /** ================================================================
   *   ENVIAR MENSAJES MASIVOS
  ==================================================================== */
  //async iniciarEnvioMasivo() {
  async iniciarEnvioMasivo() {
    if (!this.templateSelectedApi) return;
    // ==========================================
    // 1. VALIDACIÓN DE CONTEXTO (MÓDULO RIFAS)
    // ==========================================
    // Aquí SÍ tenemos todas las variables disponibles
    const variablesSoportadasAqui = ['name', 'number', 'saldo'];
    const mapeoPlantilla = this.templateSelectedApi.bodyVariablesMapping || [];
    
    const variablesFaltantes = mapeoPlantilla.filter((v: string) => !variablesSoportadasAqui.includes(v));
    if (variablesFaltantes.length > 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Plantilla no compatible',
        html: `Esta plantilla requiere variables <b>(${variablesFaltantes.join(', ')})</b> que no existen en este módulo.`,
        confirmButtonColor: '#f39c12'
      });
      return;
    }
    this.isSending = true;
    // ==========================================
    // 2. LÓGICA DE AGRUPACIÓN (EL REEMPLAZO DE WATI)
    // ==========================================
    // Usamos un Map para agrupar usando el teléfono limpio como llave (key)
    const ticketsAgrupados = new Map<string, any>();
    // Asumo que iteramos sobre this.tickets (ajusta las propiedades según tu modelo de Mongoose/Angular)

    
    this.tickets.forEach(ticket => {
      if (ticket.disponible) {
        return;
      }

      // Limpieza segura del número de teléfono
      const phone = (ticket.telefono || '').trim().replace(/\s/g, '').replace(/[^\d]/g, '');
      if (!phone) return;

      // Cálculo seguro del saldo pendiente de este ticket (evita NaN y saldos negativos)
      const monto = Number(ticket.monto) || 0;
      const pagado = Number(ticket.totalPagado) || 0;
      const saldoTicket = Math.max(0, monto - pagado);

      if (ticketsAgrupados.has(phone)) {
        const cliente = ticketsAgrupados.get(phone);
        cliente.numeros.push(ticket.numero);
        cliente.saldo = Number((cliente.saldo + saldoTicket).toFixed(2));
      } else {
        ticketsAgrupados.set(phone, {
          phone,
          nombre: ticket.nombre,
          numeros: [ticket.numero],
          saldo: Number(saldoTicket.toFixed(2))
        });
      }
    });
    // ==========================================
    // 3. CONSTRUCCIÓN DEL PAYLOAD FINAL
    // ==========================================
    // Convertimos el Map agrupado en el array que NestJS espera
    const customersPayload = Array.from(ticketsAgrupados.values()).map(grupo => {
      
      // Formateamos los números: ['015', '300'] -> "#015, #300"
      const ticketsString = grupo.numeros.map((n: string) => `#${n}`).join(', ');
      // Mapeo dinámico e inteligente
      const parametrosDinamicos = mapeoPlantilla.map((variable: string) => {
        if (variable === 'name') return grupo.nombre;
        if (variable === 'number') return ticketsString; // Aquí inyectamos el string agrupado
        if (variable === 'saldo') return `${grupo.saldo}$`; // Saldo Pendiente
        
        return ''; 
      }); 
      return {
        phone: grupo.phone,
        customerName: grupo.nombre || '',
        parameters: parametrosDinamicos
      };
    });
    if (customersPayload.length === 0) {
      this.isSending = false;
      Swal.fire('Error', 'No se encontraron tickets con números de teléfono válidos.', 'error');
      return;
    }
    const payload = {
      templateName: this.templateSelectedApi.name,
      langCode: this.templateSelectedApi.language,
      customers: customersPayload
    };

    // ==========================================
    // 4. ENVÍO AL BACKEND
    // ==========================================
    try {
      await this.chatService.sendTemplateBulk(this.internalApiKey, payload).toPromise();
      Swal.fire({
        icon: 'success',
        title: '¡Envío Masivo Iniciado!',
        text: `Se enviarán ${customersPayload.length} mensajes consolidados (agrupando múltiples tickets). El servidor está trabajando.`,
        confirmButtonColor: '#3085d6',
        confirmButtonText: 'Entendido'
      });
    } catch (error: any) {
      console.error('Error al iniciar el envío masivo:', error);
      Swal.fire('Error...', error.error.msg, 'error');
    } finally {
      this.isSending = false;
      this.showMassTemplateModal = false; 
    }
  }

  descargandoPDF: boolean = false;

  generarPDF() {
    this.descargandoPDF = true;

    // Aquí le pasas el mismo objeto 'query' que ya usabas para filtrar la tabla en pantalla
    this.ticketsService.exportarTicketsPDF(this.rifa.rifid!, this.query).subscribe({
      next: (blob: Blob) => {
        // 1. Crear una URL local temporal para el archivo
        const url = window.URL.createObjectURL(blob);
        
        // 2. Crear una etiqueta <a> invisible
        const a = document.createElement('a');
        a.href = url;
        a.download = `tickets-${this.query.estado || 'filtrados'}.pdf`; 
        
        // 3. Simular el clic para iniciar la descarga
        document.body.appendChild(a);
        a.click();
        
        // 4. Limpiar
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        this.descargandoPDF = false;
      },
      error: (err) => {
        console.error('Error descargando el PDF', err);
        alert('No se encontraron tickets con estos filtros o hubo un error.');
        this.descargandoPDF = false;
      }
    });
  }

  /** ================================================================
   *   DESCARGAR IMAGEN DEL TICKET
  ==================================================================== */
  public descargandoImagen: boolean = false;

  descargarTicketComoImagen() {
    this.descargandoImagen = true;
    
    // 1. Apuntamos al div que envuelve el ticket
    const element = document.getElementById('PrintTemplateTpl');    
    
    if (!element) {
      console.error('No se encontró el ticket en el DOM');
      this.descargandoImagen = false;
      return;
    }

    setTimeout(async () => {
      try {
      // 2. Generamos el Canvas original con todo el contenido (sin importar lo largo que sea)
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });

      // 3. Creamos el lienzo estricto de 600x400
      const canvasRedimensionado = document.createElement('canvas');
      canvasRedimensionado.width = 300;
      canvasRedimensionado.height = 600;
      const ctx = canvasRedimensionado.getContext('2d');

      if (ctx) {
        // Pintamos el fondo blanco para rellenar los espacios vacíos
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 300, 600);

        // LA MAGIA: Calculamos el ratio máximo permitido para que no se corte nada
        const ratio = Math.min(300 / canvas.width, 600 / canvas.height);
        
        // Obtenemos las nuevas dimensiones escaladas
        const newWidth = canvas.width * ratio;
        const newHeight = canvas.height * ratio;

        // Centramos el ticket perfectamente en el lienzo de 600x300
        const xOffset = (300 - newWidth) / 2;
        const yOffset = (600 - newHeight) / 2;

        // Dibujamos el ticket comprimido dentro de las dimensiones
        ctx.drawImage(
          canvas, 
          0, 0, canvas.width, canvas.height, // Coordenadas y tamaño original
          xOffset, yOffset, newWidth, newHeight // Nuevas coordenadas y tamaño comprimido
        );
      }

      // 4. Convertimos a imagen base64
      const imgData = canvasRedimensionado.toDataURL('image/png');
      const nombreArchivo = `Ticket-${this.ticketSelected?.numero || 'Rifari'}-${this.ticketSelected?.nombre}.png`;

      // 5. Lógica Inteligente: PC vs Móvil
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

      if (isMobile && navigator.share) {
        // En móviles: Usamos Web Share API para enviarlo directo a WhatsApp
        const blob = await (await fetch(imgData)).blob();
        const file = new File([blob], nombreArchivo, { type: 'image/png' });

        await navigator.share({
          title: 'Ticket de Rifa',
          text: `Aquí tienes tu ticket #${this.ticketSelected?.numero}`,
          files: [file]
        });

        this.descargandoImagen = false;
      } else {
        // En PC: Forzamos la descarga del archivo clásico
        const link = document.createElement('a');
        link.href = imgData;
        link.download = nombreArchivo;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        this.descargandoImagen = false;
      }

    } catch (error) {
      console.error('Error generando la imagen del ticket:', error);
    }
    }, 500); // Timeout de seguridad por si algo falla

    
  }

  /** ================================================================
   *   LOAD PAYMENTS TICKET
  ==================================================================== */
  public pagosDelTicket: any[] = [];
  public nuevoPago: any = {
    metodoId: '',
    descripcion: '',
    monto: null,
    tasa: null,
    equivalencia: null,
    fecha: null
  };

  seleccionarMetodo(): void {
    const metodo = this.metodos.find( m => m._id! || m.metid! === this.nuevoPago.metodoId );
    if (metodo) {
      // Cargamos la tasa por defecto del banco
      this.nuevoPago.tasa = metodo.tasa;     

      // Si ya habían escrito un monto, recalculamos los dólares al instante
      this.calcularDesdeMonto(); 
    }
  }

  calcularDesdeMonto(): void {
    if (this.nuevoPago.monto && this.nuevoPago.tasa && this.nuevoPago.tasa > 0) {
      // Monto / Tasa = Dólares      
      this.nuevoPago.equivalencia = Number((this.nuevoPago.monto / this.nuevoPago.tasa).toFixed(2));
    } else {
      this.nuevoPago.equivalencia = null;
    }
  }

  cargarPagosDelTicket(ticketId: string) {
    // El backend se encarga de todo el trabajo pesado    
    this.pagosDelTicket = [];
    const query = { 
        ticket: ticketId,
        estado: ['Pendiente', 'Confirmado'],
        sort: { fecha: 1 }
    };

    this.paymentsService.loadPayments(query).subscribe((res: any) => {      
       this.pagosDelTicket = res.pagos;       
    });
  }

  calcularDesdeEquivalencia(): void {
    if (this.nuevoPago.equivalencia && this.nuevoPago.monto && this.nuevoPago.equivalencia > 0) {
      // Matemática inversa: Monto / Dólares = Tasa efectiva usada en este negocio
      this.nuevoPago.tasa = Number((this.nuevoPago.monto / this.nuevoPago.equivalencia).toFixed(2));
    }
  }

  public btnpaid: boolean = false;

  addPaidNew(unique: boolean = false): void { 

    this.btnpaid = true;
    const deuda = this.ticketSelected.monto! - this.ticketSelected.totalPagado!;
    
    if (this.nuevoPago.equivalencia > (deuda + 0.05)) {
        Swal.fire('Error', `El abono supera la deuda restante de $${deuda.toFixed(2)}`, 'error');
        this.btnpaid = false;
        return; 
    }

    if (this.nuevoPago.descripcion.trim().length === 0) {
        Swal.fire('Atención', 'La descripción o referencia es obligatoria', 'warning');
        this.btnpaid = false;
        return; 
    }

    const metodoData: any = this.metodos.find( m => m._id! || m.metid! === this.nuevoPago.metodoId );

    // Estructuramos el pago base
    const pagoObject: any = {
          descripcion: this.nuevoPago.descripcion,
          nombre: metodoData.nombre,
          cuenta: metodoData.cuenta,
          tasa: this.nuevoPago.tasa,
          monto: this.nuevoPago.monto,
          equivalencia: this.nuevoPago.equivalencia,
          ticket: this.ticketSelected._id! || this.ticketSelected.tid!,
          ruta: this.ticketSelected.ruta._id || this.ticketSelected.ruta.ruid,
          method: metodoData._id || metodoData.metid,
          rifa: this.ticketSelected.rifa,
          cliente: this.ticketSelected.cliente
    };
    
    // Si el config está habilitado y escribieron una fecha, la agregamos al objeto
    if (this.rifa.config?.dateSeleted && this.nuevoPago.fecha) {
      if (this.nuevoPago.fecha) {
          const fechaIngresada = new Date(this.nuevoPago.fecha);
          const fechaActual = new Date();
          if (fechaIngresada > fechaActual) {
              Swal.fire('Atención', 'La fecha del pago no puede ser mayor a la fecha y hora actual', 'warning');
              this.btnpaid = false;
              return; // Bloquea la petición
          }
          pagoObject.fecha = fechaIngresada;
      }else {
            Swal.fire('Atención', 'Debes seleccionar la fecha del pago', 'warning');
            this.btnpaid = false;
            return;
        }
    }

    const payload = {
      pagos: [ pagoObject ]
    };

    this.paymentsService.createPayment(payload)
      .subscribe(({ok, msg, pagos, resumenTickets}) => {
      // Manejo de errores y reseteo del formulario... 
      
      this.ticketSelected.estado = resumenTickets[0].estadoActual;
      this.ticketSelected.totalPagado = resumenTickets[0].totalAbonado;
      this.totalPaid = this.ticketSelected.totalPagado!;
      this.btnpaid = false;

      // Reseteamos incluyendo la tasa
      this.nuevoPago = { metodoId: '', descripcion: '', monto: null, tasa: null, equivalencia: null, fecha: null };

      let hora = new Date(this.rifa.fecha).getHours();
      let forma = 'AM'
      if (hora > 12) {
        hora -= 12;
        forma = 'PM';
      }
      this.ticketWhatsapp = `Hola, *${this.ticketSelected.nombre}* \n${this.rifa.admin.empresa} \n ${this.rifa.name} \n*Ticket:* ${this.ticketSelected.numero} \n*Valor:* $${this.ticketSelected.monto} \n*Pagado:* $${this.totalPaid} \n*Resta:* $${this.ticketSelected.monto - this.totalPaid} \n*Agencia:* ${this.rifa.loteria} \n*Fecha:* ${new Date(this.rifa.fecha).getDate()}/${new Date(this.rifa.fecha).getMonth()+1}/${new Date(this.rifa.fecha).getFullYear()} ${hora}:${new Date(this.rifa.fecha).getMinutes()} ${forma}  `;
      
      this.cargarPagosDelTicket(this.ticketSelected.tid!);

      if (unique) {
        this.actualizarVistaTicket();
        this.ticketUpdate.value.estado = this.ticketSelected.estado;
        
      }


      this.tickets.map((tic) => {
        if (tic.tid === (this.ticketSelected.tid || this.ticketSelected._id)) {
          tic.estado = this.ticketSelected.estado;
        }
      });

      Swal.fire('Guardado', 'El pago ha sido registrado', 'success');

    }, (err) => {
      this.btnpaid = false;
      Swal.fire('Error', err.error.msg, 'error');
    });
  }

  cancelarPagoAction(pagoId: string) {
    Swal.fire({
      title: '¿Anular este pago?',
      text: "El dinero se restará del ticket y de la cuenta bancaria (si estaba confirmado).",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, anular',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        
        // Llamamos al nuevo endpoint de Node.js
        this.paymentsService.cancelPayment(pagoId, { estadoCancelacion: 'Anulado' })
          .subscribe((res: any) => {            
            
            Swal.fire('Anulado', 'El pago fue revertido con éxito.', 'success');
            
            // Tienes que actualizar el ticket localmente o hacer un fetch del ticket nuevamente
            // para que refleje el nuevo 'totalPagado'
            this.selectTicket(this.ticketSelected);

        }, (err) => {
           Swal.fire('Error', err.error.msg, 'error');
        });
      }
    });
  }

  /** ================================================================
   *   BUSQUEDAS (PAGO MÚLTIPLE)
  ==================================================================== */
  public listClientsMulti: Client[] = [];
  public loadingClientsMulti: boolean = false;
  public searchMultiTerm: string = '';
  private multiSearchTimer: any = null;
  private multiSearchReqId: number = 0;

  nuevaBusquedaMulti(termino: string) {
    this.searchMultiTerm = termino || '';

    // Si ya había un cliente seleccionado y el cajero vuelve a teclear, limpiamos la ficha
    if (this.clienteMulti) {
      this.limpiarMultiAbono(false);
    }

    if (this.multiSearchTimer) {
      clearTimeout(this.multiSearchTimer);
      this.multiSearchTimer = null;
    }

    const clean = this.searchMultiTerm.trim();

    if (clean.length < 2) {
      this.multiSearchReqId++;
      this.listClientsMulti = [];
      this.loadingClientsMulti = false;
      return;
    }

    this.loadingClientsMulti = true;

    this.multiSearchTimer = setTimeout(() => {
      const reqId = ++this.multiSearchReqId;
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = { $regex: escaped, $options: 'i' };

      const query: any = {
        desde: 0,
        hasta: 30,
        status: true,
        $or: [
          { nombre: regex },
          { telefono: regex },
          { cedula: regex },
          { direccion: regex },
          { correo: regex }
        ]
      };

      this.clientesService.loadClientes(query)
        .pipe(
          finalize(() => {
            if (reqId === this.multiSearchReqId) {
              this.loadingClientsMulti = false;
            }
          })
        )
        .subscribe({
          next: ({ clientes }) => {
            if (reqId !== this.multiSearchReqId) {
              return;
            }
            this.listClientsMulti = clientes || [];
          },
          error: (err) => {
            if (reqId !== this.multiSearchReqId) {
              return;
            }
            this.listClientsMulti = [];
            Swal.fire('Error', err?.error?.msg || 'No se pudieron buscar clientes', 'error');
          }
        });
    }, 250);
  }

  limpiarBusquedaMulti() {
    if (this.multiSearchTimer) {
      clearTimeout(this.multiSearchTimer);
      this.multiSearchTimer = null;
    }
    this.multiSearchReqId++;
    this.searchMultiTerm = '';
    this.listClientsMulti = [];
    this.loadingClientsMulti = false;
  }
  

  /** ================================================================
   *   PAGO GLOBAL DE CLIENTE
  ==================================================================== */
  public clienteMulti: any = null;
  public ticketsCliente: any[] = [];
  public deudaTotal: number = 0;
  public abonoGlobal: any = null;
  public abonoRestante: number = 0;
  public loadingDeudas: boolean = false;

  // 1. Al seleccionar el cliente en el buscador
  seleccionarClienteMulti(cliente: any) {
    this.clienteMulti = cliente;
    this.limpiarBusquedaMulti(); // Ocultamos la lista de búsqueda y limpiamos término
    this.loadingDeudas = true; // Encendemos el loading

    // Armamos el query para pedirle al backend SOLO los tickets de este cliente en ESTA rifa
    const queryBackend = {
        rifa: this.rifa._id || this.rifa.rifid,
        cliente: cliente._id || cliente.cid,
        estado: { $ne: 'Pagado' }
    };

    // 🚨 ATENCIÓN: Reemplaza "this.ticketsService.getTickets" por el método real 
    // que usas para buscar tickets en tu API (el mismo que usa tu loadTickets).
    this.ticketsService.loadTickets(queryBackend)
    
      .subscribe({
        next: ({tickets}) =>{

          this.ticketsCliente = tickets.filter((t: Ticket) =>
              t.estado !== 'Pagado' && 
              (t.monto - (t.totalPagado || 0)) > 0
          ).map((t: any) => ({
              ...t,
              deuda: t.monto - (t.totalPagado || 0),
              abonoAplicado: null // Inicializamos el input individual vacío
          }));         

          // 2. Calculamos la deuda general real
          this.deudaTotal = this.ticketsCliente.reduce((acc: number, t: any) => acc + t.deuda, 0);

          this.loadingDeudas = false; // Apagamos el loading

          // 3. Pequeña validación de experiencia de usuario
          if(this.ticketsCliente.length === 0) {
              Swal.fire('Solvente', 'Este cliente no tiene deudas pendientes en esta rifa.', 'info');
          }
        },
        error: (err) => {
          console.error('Error al cargar tickets del cliente:', err);
          Swal.fire('Error', 'No se pudieron cargar los tickets del cliente.', 'error');
          this.loadingDeudas = false;
        }
      });
  }

  // 2. Lógica en cascada: Se ejecuta cuando escriben en el input "Monto a Repartir"
  // Lógica Matemática: Reparto Equitativo
  repartirAbonoEquitativo() {
    if (!this.abonoGlobal || this.abonoGlobal <= 0) {
        this.ticketsCliente.forEach(t => t.abonoAplicado = null);
        this.abonoRestante = 0;
        return;
    }

    // Tope: No dejar que el cajero ponga más dinero que la deuda total
    if (this.abonoGlobal > this.deudaTotal) {
        this.abonoGlobal = this.deudaTotal;
    }

    let montoPorAsignar = this.abonoGlobal;

    // Reiniciamos todos a 0 temporalmente
    this.ticketsCliente.forEach(t => t.abonoAplicado = 0);

    // 1. Ordenamos de menor deuda a mayor deuda.
    // Esto asegura que si a un ticket le sobra plata de su porción, se la pase a los más grandes.
    let ticketsOrdenados = this.ticketsCliente
        .map((t, index) => ({ index, deuda: t.deuda }))
        .sort((a, b) => a.deuda - b.deuda);

    let ticketsRestantes = this.ticketsCliente.length;

    // 2. Repartición dinámica
    for (let item of ticketsOrdenados) {
        // La porción justa es el dinero que queda entre los tickets que faltan
        let abonoJusto = montoPorAsignar / ticketsRestantes;
        let ticketReal = this.ticketsCliente[item.index];

        if (abonoJusto >= ticketReal.deuda) {
            // Si le toca más de lo que debe, solo cobramos su deuda exacta
            ticketReal.abonoAplicado = ticketReal.deuda;
            montoPorAsignar -= ticketReal.deuda;
        } else {
            // Si la deuda es grande, le ponemos su porción justa
            ticketReal.abonoAplicado = abonoJusto;
            montoPorAsignar -= abonoJusto;
        }
        ticketsRestantes--;
    }

    // 3. Formateamos a 2 decimales para la UI
    this.ticketsCliente.forEach(t => {
        if (t.abonoAplicado === 0) {
            t.abonoAplicado = null;
        } else {
            t.abonoAplicado = parseFloat(t.abonoAplicado.toFixed(2));
        }
    });

    // Limpiamos los decimales microscópicos de Javascript
    this.abonoRestante = Math.max(0, parseFloat(montoPorAsignar.toFixed(2)));
  }

  public nuevoAbonoMulti: any = {
      metodoId: '',
      descripcion: '',
      monto: null,
      tasa: null,
      equivalencia: null
  };

  // 1. Cuando seleccionan el "Banco" en el select
  seleccionarMetodoMulti() {
      // Busca el método en tu lista de métodos
      const metodoSeleccionado = this.metodos.find(m => (m._id || m.metid) === this.nuevoAbonoMulti.metodoId);
      if (metodoSeleccionado) {
          this.nuevoAbonoMulti.tasa = metodoSeleccionado.tasa;
          this.calcularDesdeMontoMulti();
      }
  }

  // 2. Si el cajero escribe el monto en Moneda Local (Ej. Bolívares)
  calcularDesdeMontoMulti() {
      if (this.nuevoAbonoMulti.monto >= 0 && this.nuevoAbonoMulti.tasa > 0) {
          this.nuevoAbonoMulti.equivalencia = parseFloat((this.nuevoAbonoMulti.monto / this.nuevoAbonoMulti.tasa).toFixed(2));
      } else {
          this.nuevoAbonoMulti.equivalencia = null;
      }
      
      // Sincronizamos la variable global y ejecutamos el reparto
      this.abonoGlobal = this.nuevoAbonoMulti.equivalencia;
      this.repartirAbonoEquitativo();
  }

  // 3. Si el cajero escribe directo en la casilla de Dólares (USD)
  calcularDesdeEquivalenciaMulti() {
      if (this.nuevoAbonoMulti.equivalencia >= 0 && this.nuevoAbonoMulti.tasa > 0) {
          this.nuevoAbonoMulti.monto = parseFloat((this.nuevoAbonoMulti.equivalencia * this.nuevoAbonoMulti.tasa).toFixed(2));
      } else {
          this.nuevoAbonoMulti.monto = null;
      }
      
      this.abonoGlobal = this.nuevoAbonoMulti.equivalencia;
      this.repartirAbonoEquitativo();
  }

  // 4. MODIFICADO: Cuando el cajero ajusta manualmente un ticket en la tabla
  recalcularGlobalDesdeManual(index: number) {
      const ticket = this.ticketsCliente[index];
      
      if (ticket.abonoAplicado > ticket.deuda) {
          ticket.abonoAplicado = ticket.deuda;
      } else if (ticket.abonoAplicado < 0) {
          ticket.abonoAplicado = null;
      }

      this.abonoGlobal = this.ticketsCliente.reduce((acc, t) => acc + (t.abonoAplicado || 0), 0);
      this.abonoGlobal = parseFloat(this.abonoGlobal.toFixed(2));
      
      // SINCRONIZACIÓN INVERSA: Actualizamos el panel multimoneda
      this.nuevoAbonoMulti.equivalencia = this.abonoGlobal;
      if (this.nuevoAbonoMulti.tasa > 0) {
          this.nuevoAbonoMulti.monto = parseFloat((this.nuevoAbonoMulti.equivalencia * this.nuevoAbonoMulti.tasa).toFixed(2));
      }
  }

  // 4. Limpieza del modal
  limpiarMultiAbono(resetSearch: boolean = true) {
    this.clienteMulti = null;
    this.ticketsCliente = [];
    this.deudaTotal = 0;
    this.abonoGlobal = null;
    this.abonoRestante = 0;
    this.nuevoAbonoMulti = { metodoId: '', descripcion: '', monto: null, tasa: null, equivalencia: null };
    if (resetSearch) {
      this.limpiarBusquedaMulti();
    }
  }

  // 5. Preparar el guardado
  procesarAbonoMultiple() {
    // 1. Filtramos solo los tickets a los que se les asignó dinero real
    const ticketsAPagar = this.ticketsCliente.filter(t => (t.abonoAplicado || 0) > 0);
    
    if (ticketsAPagar.length === 0) {
        Swal.fire('Atención', 'No has asignado ningún monto a los tickets.', 'warning');
        return;
    }

    if (this.nuevoAbonoMulti.descripcion.trim().length === 0) {
        Swal.fire('Atención', 'La descripción o referencia es obligatoria', 'warning');
        return; 
    }

    // 2. Extraemos la data del método de pago
    const metodoData: any = this.metodos.find(m => (m._id || m.metid) === this.nuevoAbonoMulti.metodoId);

    // 3. Validación de Fecha (igual a tu lógica original)
    let fechaIngresada: any = null;
    /* if (this.rifa.config?.dateSeleted) {
        if (this.nuevoAbonoMulti.fecha) {
            fechaIngresada = new Date(this.nuevoAbonoMulti.fecha);
            const fechaActual = new Date();
            if (fechaIngresada > fechaActual) {
                Swal.fire('Atención', 'La fecha del pago no puede ser mayor a la fecha y hora actual', 'warning');
                return;
            }
        } else {
            Swal.fire('Atención', 'Debes seleccionar la fecha del pago', 'warning');
            return;
        }
    } */

    // 4. Mapeamos los tickets para construir el array de objetos "pagoObject"
    const arrayDePagos = ticketsAPagar.map(ticket => {
        const pagoObject: any = {
            descripcion: this.nuevoAbonoMulti.descripcion,
            nombre: metodoData.nombre,
            cuenta: metodoData.cuenta,
            tasa: this.nuevoAbonoMulti.tasa,
            // Calculamos el monto local específico para esta porción de USD
            monto: parseFloat((ticket.abonoAplicado * this.nuevoAbonoMulti.tasa).toFixed(2)),
            equivalencia: ticket.abonoAplicado,
            ticket: ticket._id || ticket.tid,
            ruta: ticket.ruta._id || ticket.ruta.ruid,
            method: metodoData._id || metodoData.metid,
            rifa: ticket.rifa || this.rifa._id || this.rifa.rifid,
            cliente: ticket.cliente
        };

        if (fechaIngresada) {
            pagoObject.fecha = fechaIngresada;
        }

        return pagoObject;
    });

    // 5. Estructuramos el Payload final que tu backend espera
    const payload = {
        pagos: arrayDePagos
    };

    // 6. Mostramos el loading para evitar doble clic
    Swal.fire({
        title: 'Procesando Abonos...',
        html: `Registrando pagos para <b>${ticketsAPagar.length}</b> tickets.`,
        allowOutsideClick: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });

    // 7. Disparamos la única petición al backend
    this.paymentsService.createPayment(payload)
    .subscribe(({ok, msg, pagos, resumenTickets}) => {
        
        Swal.fire('Guardado', 'Los pagos masivos han sido registrados', 'success');
        
        // Cerramos el modal
        
        // Limpiamos los datos del modal
        this.limpiarMultiAbono();

        // Asegúrate de usar el método que recarga tus estadísticas y tickets visuales
        this.loadTickets(); 
        
    }, (err) => {
        console.error('Error en pagos múltiples:', err);
        Swal.fire('Error', err.error?.msg || 'Hubo un error procesando el pago', 'error');
    });
  }

}
