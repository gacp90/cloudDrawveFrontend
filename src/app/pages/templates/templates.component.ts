import { Component, HostListener, OnInit, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Template } from 'src/app/models/template.model';
import { TemplatesService } from 'src/app/services/templates.service';
import { ThemeService } from 'src/app/services/theme.service';
import { UsersService } from 'src/app/services/users.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-templates',
  templateUrl: './templates.component.html',
  styleUrls: ['./templates.component.css']
})
export class TemplatesComponent implements OnInit {
  
  public readonly themeService = inject(ThemeService);
  private readonly sanitizer = inject(DomSanitizer);

  public internalApiKey: string = 'none';
  public businessDisplayName: string = 'WhatsApp Business';
  
  // Variables de la tabla
  public templates: any[] = []; // Usamos any o tu modelo extendido para leer los botones y headerContent
  public total: number = 0;
  public cargandoLista: boolean = false;
  public sincronizando: boolean = false;
  public autoSyncRealizado: boolean = false;
  
  // Variables para la Vista Previa (Modal)
  public plantillaSeleccionada: any = null;
  public mostrarModalPreview: boolean = false;
  public previewDarkMode: boolean = true;
  public previewMediaError: boolean = false;
  public formattedBodyHtml: SafeHtml = '';

  public query: any = {
    desde: 0,
    hasta: 50,
    active: true,
    sort: {
      createdAt: -1
    }
  }
  
  constructor(  
    private templatesService: TemplatesService,
    private userService: UsersService
  ) { 
    this.internalApiKey = this.userService.user.internalApiKey!;
    this.businessDisplayName = this.userService.user?.empresa || this.userService.user?.name || 'WhatsApp Business';
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.mostrarModalPreview) {
      this.cerrarVistaPrevia();
    }
  }

  ngOnInit(): void { 
    this.loadTemplates();
  }

  // ==========================================
  // CARGAR PLANTILLAS
  // ==========================================
  loadTemplates() {
    this.cargandoLista = true;

    this.templatesService.loadTemplates(this.internalApiKey, this.query)
      .subscribe({
        next: (res: any) => {
          this.templates = res.templates;
          this.total = res.total;
          this.cargandoLista = false;

          // Verificamos si hay alguna pendiente para auto-sincronizar
          const hayPendientes = this.templates.some(p => p.status === 'PENDING');
          
          if (hayPendientes && !this.autoSyncRealizado) {
            this.autoSyncRealizado = true; 
            this.sincronizarConMeta(true); // Silencioso
          }
        },
        error: (err) => {
          console.error('Error al cargar templates:', err);
          this.cargandoLista = false;
        }
      });
  }

  // ==========================================
  // SINCRONIZAR CON META
  // ==========================================
  sincronizarConMeta(silencioso: boolean = false) {
    this.sincronizando = true;
    
    this.templatesService.syncTemplates(this.internalApiKey).subscribe({
      next: (res: any) => {
        this.sincronizando = false;
        
        if (!silencioso) {
          Swal.fire({
            icon: 'success',
            title: 'Sincronización completada',
            text: `Se han actualizado los estados desde Meta.`,
            timer: 2000,
            showConfirmButton: false
          });
        }
        
        this.autoSyncRealizado = true; 
        this.loadTemplates(); 
      },
      error: (err) => {
        console.error('Error sincronizando', err);
        this.sincronizando = false;
        if (!silencioso) {
          Swal.fire('Error', 'No se pudo sincronizar con Meta en este momento.', 'error');
        }
      }
    });
  }

  // ==========================================
  // ACTIVAR / DESACTIVAR
  // ==========================================
  toggleActiva(plantilla: any) {
    const estadoAnterior = !plantilla.active; 

    this.templatesService.toggleTemplateActive(this.internalApiKey, plantilla._id, plantilla.active)
      .subscribe({
        next: (res) => {
          // Toast sutil en lugar de un alert intrusivo
          const Toast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 3000,
            timerProgressBar: true,
          });
          Toast.fire({
            icon: 'success',
            title: `Plantilla ${plantilla.active ? 'activada' : 'desactivada'}`
          });
        },
        error: (err) => {
          console.error('Error al cambiar estado', err);
          Swal.fire('Error', 'No se pudo cambiar el estado.', 'error');
          plantilla.active = estadoAnterior; // Revertir visualmente
        }
      });
  }

  // ==========================================
  // ELIMINAR PLANTILLA
  // ==========================================
  /* eliminarPlantilla(plantilla: any) {
    Swal.fire({
      title: `¿Eliminar '${plantilla.name}'?`,
      text: "Se borrará de tu base de datos local. Esta acción no se puede deshacer.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.templatesService.deleteTemplate(this.internalApiKey, plantilla.name).subscribe({
          next: () => {
            Swal.fire('Eliminada', 'La plantilla ha sido borrada.', 'success');
            this.loadTemplates();
          },
          error: (err) => Swal.fire('Error', 'No se pudo eliminar la plantilla.', 'error')
        });
      }
    });
  } */

  // ==========================================
  // VISTA PREVIA (MODAL)
  // ==========================================
  abrirVistaPrevia(plantilla: any) {
    this.plantillaSeleccionada = plantilla;
    this.previewDarkMode = this.themeService.isDark;
    this.previewMediaError = false;
    this.formattedBodyHtml = this.formatWhatsAppBody(plantilla?.bodyText);
    this.mostrarModalPreview = true;
  }

  cerrarVistaPrevia() {
    this.mostrarModalPreview = false;
    this.plantillaSeleccionada = null;
    this.previewMediaError = false;
    this.formattedBodyHtml = '';
  }

  togglePreviewTheme(dark: boolean): void {
    this.previewDarkMode = dark;
  }

  getButtonLabel(btn: any): string {
    if (!btn) return '';
    return typeof btn === 'string' ? btn : (btn.text || btn.label || '');
  }

  getButtonIcon(btn: any): string {
    const type = String(btn?.type || '').toUpperCase();
    if (type === 'URL') return 'bi-box-arrow-up-right';
    if (type === 'PHONE_NUMBER') return 'bi-telephone';
    if (type === 'COPY_CODE') return 'bi-copy';
    return 'bi-reply';
  }

  getDocumentPreviewName(content?: string): string {
    const raw = (content || '').trim();
    if (!raw) return 'Documento adjunto';
    const clean = raw.split('?')[0].split('#')[0];
    const parts = clean.split('/').filter(Boolean);
    const last = parts[parts.length - 1] || raw;
    try {
      return decodeURIComponent(last);
    } catch {
      return last;
    }
  }

  private formatWhatsAppBody(rawText?: string): SafeHtml {
    if (!rawText) {
      return '';
    }

    const escaped = String(rawText)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const formatted = escaped
      .replace(/\{\{(\d+)\}\}/g, '<span class="wa-var-chip">&#123;&#123;$1&#125;&#125;</span>')
      .replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>')
      .replace(/_([^_\n]+)_/g, '<em>$1</em>')
      .replace(/~([^~\n]+)~/g, '<del>$1</del>');

    return this.sanitizer.bypassSecurityTrustHtml(formatted);
  }

  /** ================================================================
   *   CHANGE LIMITE
  ==================================================================== */
  limiteChange( cantidad: any ){  

    this.query.hasta = Number(cantidad);    
    this.loadTemplates();

  }

  /** ================================================================
   *   CHANGE ORDEN
  ==================================================================== */
  statusChange( orden: any ){  

    if (orden === 'Activos') {
      this.query.active = true      
    } else {
      this.query.active = false;
    } 

    this.loadTemplates();

  }


}