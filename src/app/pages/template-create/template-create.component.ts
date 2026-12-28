import { Component, HostListener, inject } from '@angular/core';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';

import { TemplatesService } from 'src/app/services/templates.service';
import { ThemeService } from 'src/app/services/theme.service';
import { UsersService } from 'src/app/services/users.service';

// Detecta emojis pictográficos y variantes Unicode (ES2018+)
const EMOJI_REGEX = /\p{Extended_Pictographic}/u;
const EMOJI_STRIP_REGEX = /[\p{Extended_Pictographic}\u200D\uFE0F]/gu;
const STARTS_WITH_EMOJI_REGEX = /^[\p{Extended_Pictographic}\u200D\uFE0F]/u;
const ENDS_WITH_EMOJI_REGEX = /[\p{Extended_Pictographic}\u200D\uFE0F]$/u;
const STARTS_WITH_VAR_REGEX = /^\{\{[^}]+\}\}/;
const ENDS_WITH_VAR_REGEX = /\{\{[^}]+\}\}$/;

@Component({
  selector: 'app-template-create',
  templateUrl: './template-create.component.html',
  styleUrls: ['./template-create.component.css']
})
export class TemplateCreateComponent {

  public readonly themeService = inject(ThemeService);

  public internalApiKey: string = '';
  public sendTemplate: boolean = false;
  public quickReplyEmojiWarning: boolean = false;
  public nameAutoCorrectedHint: boolean = false;

  // El modelo base
  nuevaPlantilla = {
    name: '',
    category: 'MARKETING',
    language: 'es',
    headerType: 'NONE', // 'NONE', 'TEXT', 'IMAGE', 'VIDEO'
    headerText: '',
    bodyText: '',
    footerText: '',
    quickReplies: [] as { text: string }[]
  };

  // Multimedia
  archivoSeleccionado: File | null = null;
  vistaPreviaUrl: string | ArrayBuffer | null = null;

  // Variables y Respuestas Rápidas
  nuevaRespuesta: string = '';
  variablesDetectadas: string[] = [];
  ejemplosVariables: { [key: string]: string } = {};

  // Emojis
  mostrarEmojis: boolean = false;
  public readonly emojiI18n = {
    search: 'Buscar emoji...',
    notfound: 'No se encontraron emojis',
    categories: {
      search: 'Resultados',
      recent: 'Recientes',
      people: 'Caras y personas',
      nature: 'Naturaleza',
      foods: 'Comida y bebida',
      activity: 'Actividades',
      places: 'Viajes y lugares',
      objects: 'Objetos',
      symbols: 'Símbolos',
      flags: 'Banderas'
    }
  };

  constructor(
    private templatesService: TemplatesService,
    private userService: UsersService,
    private router: Router
  ) {
    this.internalApiKey = this.userService.user.internalApiKey!;
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.mostrarEmojis) {
      this.mostrarEmojis = false;
    }
  }

  // ==========================================
  // REGLAS Y VALIDACIONES ANTI-ERRORES DE META
  // ==========================================
  private isAllUppercase(text: string): boolean {
    const trimmed = (text || '').trim();
    const letters = trimmed.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ]/g, '');
    if (letters.length < 3) {
      return false;
    }
    return letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  }

  private toSentenceCase(text: string): string {
    const trimmed = (text || '').trim().toLowerCase();
    if (!trimmed) return '';
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }

  // 1. Sanitización en vivo del nombre de plantilla (minúsculas + _ en lugar de espacios)
  onNameChange(rawValue: string): void {
    const normalized = (rawValue || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[\s-]+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
      .replace(/_+/g, '_');

    this.nameAutoCorrectedHint = rawValue !== normalized;
    this.nuevaPlantilla.name = normalized;
  }

  get nameError(): string | null {
    const val = this.nuevaPlantilla.name.trim();
    if (!val) return null;
    if (!/^[a-z0-9][a-z0-9_]*$/.test(val)) {
      return 'Solo minúsculas, números y guión bajo (_). Debe iniciar con letra o número.';
    }
    if (val.endsWith('_')) {
      return 'Evita terminar el nombre con guión bajo (_).';
    }
    return null;
  }

  // 2. Validación de Encabezado tipo TEXT
  get headerTextError(): string | null {
    if (this.nuevaPlantilla.headerType !== 'TEXT') {
      return null;
    }
    const val = this.nuevaPlantilla.headerText.trim();
    if (!val) {
      return 'Debes escribir un texto para el encabezado o cambiarlo a "Sin encabezado".';
    }
    if (this.isAllUppercase(val)) {
      return 'Meta suele rechazar encabezados escritos TODO EN MAYÚSCULAS.';
    }
    return null;
  }

  corregirHeaderMayusculas(): void {
    this.nuevaPlantilla.headerText = this.toSentenceCase(this.nuevaPlantilla.headerText);
  }

  // 3. Validación del Body (no iniciar ni terminar con variable ni emoji)
  get bodyErrors(): string[] {
    const errors: string[] = [];
    const trimmed = this.nuevaPlantilla.bodyText.trim();
    if (!trimmed) {
      return errors;
    }

    if (STARTS_WITH_VAR_REGEX.test(trimmed)) {
      errors.push('El mensaje no puede iniciar con una variable (ej. escribe "Hola {{name}}...").');
    }
    if (ENDS_WITH_VAR_REGEX.test(trimmed)) {
      errors.push('El mensaje no puede terminar con una variable (cierra con texto o puntuación).');
    }
    if (STARTS_WITH_EMOJI_REGEX.test(trimmed)) {
      errors.push('El mensaje no puede iniciar con un emoji. Comienza con una palabra.');
    }
    if (ENDS_WITH_EMOJI_REGEX.test(trimmed)) {
      errors.push('El mensaje no puede terminar con un emoji. Cierra con texto o un punto.');
    }

    return errors;
  }

  // 4. Validación del Footer (no todo en mayúsculas)
  get footerError(): string | null {
    const val = this.nuevaPlantilla.footerText.trim();
    if (!val) return null;
    if (this.isAllUppercase(val)) {
      return 'Evita escribir el pie de página TODO EN MAYÚSCULAS.';
    }
    return null;
  }

  corregirFooterMayusculas(): void {
    this.nuevaPlantilla.footerText = this.toSentenceCase(this.nuevaPlantilla.footerText);
  }

  // 5. Sanitización en vivo de Respuestas Rápidas (sin emojis)
  onQuickReplyInput(value: string): void {
    if (EMOJI_REGEX.test(value || '')) {
      this.quickReplyEmojiWarning = true;
      this.nuevaRespuesta = (value || '').replace(EMOJI_STRIP_REGEX, '');
    } else {
      this.quickReplyEmojiWarning = false;
      this.nuevaRespuesta = value;
    }
  }

  get hasMetaValidationIssues(): boolean {
    const quickRepliesHasEmoji = this.nuevaPlantilla.quickReplies.some((qr) => EMOJI_REGEX.test(qr.text));
    return !!(
      this.nameError ||
      this.headerTextError ||
      this.bodyErrors.length > 0 ||
      this.footerError ||
      quickRepliesHasEmoji
    );
  }

  get previewBodyText(): string {
    const raw = this.nuevaPlantilla.bodyText;
    if (!raw) {
      return 'El contenido de tu mensaje aparecerá aquí...';
    }
    return raw.replace(/\{\{([^}]+)\}\}/g, (full, key) => {
      const ejemplo = this.ejemplosVariables[key]?.trim();
      return ejemplo ? ejemplo : full;
    });
  }

  // ==========================================
  // MULTIMEDIA: SELECCIÓN Y VISTA PREVIA
  // ==========================================
  onFileSelected(event: any): void {
    const file: File = event.target.files[0];
    if (!file) {
      this.limpiarArchivo();
      return;
    }

    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');

    if (this.nuevaPlantilla.headerType === 'IMAGE' && !isImage) {
      Swal.fire('Error', 'Seleccionaste "Imagen" pero subiste otro formato.', 'error');
      this.limpiarArchivo();
      return;
    }

    if (this.nuevaPlantilla.headerType === 'VIDEO' && !isVideo) {
      Swal.fire('Error', 'Seleccionaste "Video" pero subiste otro formato.', 'error');
      this.limpiarArchivo();
      return;
    }

    const maxSizeMB = isVideo ? 16 : 5;
    if (file.size / (1024 * 1024) > maxSizeMB) {
      Swal.fire('Archivo muy pesado', `El límite para ${isVideo ? 'videos es de 16MB' : 'imágenes es de 5MB'}.`, 'warning');
      this.limpiarArchivo();
      return;
    }

    this.archivoSeleccionado = file;

    if (isImage) {
      const reader = new FileReader();
      reader.onload = () => (this.vistaPreviaUrl = reader.result);
      reader.readAsDataURL(file);
    } else {
      this.vistaPreviaUrl = null;
    }
  }

  limpiarArchivo(): void {
    this.archivoSeleccionado = null;
    this.vistaPreviaUrl = null;
    if (['IMAGE', 'VIDEO'].includes(this.nuevaPlantilla.headerType)) {
      const fileInput = document.getElementById('mediaInput') as HTMLInputElement;
      if (fileInput) fileInput.value = '';
    }
  }

  cambioHeaderType(): void {
    this.limpiarArchivo();
    this.nuevaPlantilla.headerText = '';
  }

  // ==========================================
  // CUERPO DEL MENSAJE Y VARIABLES
  // ==========================================
  insertarVariable(variable: string, inputElement: HTMLTextAreaElement): void {
    const start = inputElement.selectionStart ?? this.nuevaPlantilla.bodyText.length;
    const end = inputElement.selectionEnd ?? this.nuevaPlantilla.bodyText.length;
    const textoActual = this.nuevaPlantilla.bodyText;

    this.nuevaPlantilla.bodyText = textoActual.substring(0, start) + variable + textoActual.substring(end);
    this.actualizarVariables();

    setTimeout(() => {
      inputElement.focus();
      inputElement.setSelectionRange(start + variable.length, start + variable.length);
    }, 0);
  }

  actualizarVariables(): void {
    const regex = /\{\{([^}]+)\}\}/g;
    let match;
    const encontradas = new Set<string>();

    while ((match = regex.exec(this.nuevaPlantilla.bodyText)) !== null) {
      encontradas.add(match[1]);
    }

    this.variablesDetectadas = Array.from(encontradas);

    this.variablesDetectadas.forEach((v) => {
      if (!this.ejemplosVariables[v]) this.ejemplosVariables[v] = '';
    });
  }

  // ==========================================
  // RESPUESTAS RÁPIDAS
  // ==========================================
  agregarRespuestaRapida(): void {
    const sinEmojis = (this.nuevaRespuesta || '').replace(EMOJI_STRIP_REGEX, '').trim();
    if (EMOJI_REGEX.test(this.nuevaRespuesta || '')) {
      this.quickReplyEmojiWarning = true;
    }
    if (!sinEmojis) {
      this.nuevaRespuesta = '';
      return;
    }

    if (this.nuevaPlantilla.quickReplies.length >= 3) {
      Swal.fire('Límite alcanzado', 'Meta solo permite un máximo de 3 respuestas rápidas.', 'warning');
      return;
    }

    this.nuevaPlantilla.quickReplies.push({ text: sinEmojis.slice(0, 25) });
    this.nuevaRespuesta = '';
    this.quickReplyEmojiWarning = false;
  }

  eliminarRespuestaRapida(index: number): void {
    this.nuevaPlantilla.quickReplies.splice(index, 1);
  }

  // ==========================================
  // GUARDAR Y ENVIAR AL BACKEND
  // ==========================================
  public textoEstado: string = '';

  async guardarYEnviar(): Promise<void> {
    // Normalización final del nombre
    this.onNameChange(this.nuevaPlantilla.name);
    this.nuevaPlantilla.name = this.nuevaPlantilla.name.replace(/^_+|_+$/g, '');

    if (!this.nuevaPlantilla.name || !this.nuevaPlantilla.bodyText.trim()) {
      Swal.fire('Campos obligatorios', 'El nombre de la plantilla y el mensaje principal son obligatorios.', 'warning');
      return;
    }

    if (this.nameError) {
      Swal.fire('Nombre inválido', this.nameError, 'warning');
      return;
    }

    if (this.headerTextError) {
      Swal.fire('Revisa el encabezado', this.headerTextError, 'warning');
      return;
    }

    if (this.bodyErrors.length > 0) {
      Swal.fire('Revisa el mensaje principal', this.bodyErrors.join(' '), 'warning');
      return;
    }

    if (this.footerError) {
      Swal.fire('Revisa el pie de página', this.footerError, 'warning');
      return;
    }

    const quickReplyInvalid = this.nuevaPlantilla.quickReplies.some((qr) => EMOJI_REGEX.test(qr.text));
    if (quickReplyInvalid) {
      Swal.fire('Respuestas rápidas', 'Las respuestas rápidas de Meta no pueden contener emojis.', 'warning');
      return;
    }

    const faltanEjemplos = this.variablesDetectadas.some((v) => !this.ejemplosVariables[v]?.trim());
    if (faltanEjemplos) {
      Swal.fire('Faltan ejemplos', 'Meta exige un texto de ejemplo para cada variable dinámica.', 'warning');
      return;
    }

    if (['IMAGE', 'VIDEO'].includes(this.nuevaPlantilla.headerType) && !this.archivoSeleccionado) {
      Swal.fire('Falta archivo', 'Seleccionaste un encabezado multimedia pero no adjuntaste ningún archivo.', 'warning');
      return;
    }

    this.sendTemplate = true;
    this.mostrarEmojis = false;
    this.textoEstado = 'Auditando con IA (Protección Anti-bloqueos)...';

    const textoCompleto = `
      Encabezado: ${this.nuevaPlantilla.headerText}
      Cuerpo: ${this.nuevaPlantilla.bodyText}
      Pie de página: ${this.nuevaPlantilla.footerText}
      Botones: ${this.nuevaPlantilla.quickReplies.map((q) => q.text).join(' | ')}
    `;

    this.templatesService.validarPlantillaIA(textoCompleto, this.internalApiKey, this.archivoSeleccionado || undefined)
      .subscribe({
        next: (aiResponse: any) => {
          if (aiResponse.aprobado) {
            this.textoEstado = 'IA Aprobada. Confirmando envío...';

            Swal.fire({
              icon: 'success',
              title: '¡Plantilla Aprobada por IA!',
              text: 'Tu plantilla ha pasado la auditoría de seguridad y será enviada a revisión en Meta.',
              confirmButtonText: 'Enviar a Meta',
              cancelButtonText: 'Cancelar',
              showCancelButton: true
            }).then((result) => {
              if (result.isConfirmed) {
                this.textoEstado = 'Subiendo plantilla a Meta...';
                this.ejecutarEnvioAMeta();
              } else {
                this.sendTemplate = false;
              }
            });
          } else {
            this.sendTemplate = false;
            this.mostrarModalRechazoIA(aiResponse);
          }
        },
        error: (err: any) => {
          console.error('Error en la IA:', err);
          this.sendTemplate = false;
          Swal.fire('Error de Validación', err.error?.msg || 'Ocurrió un error al auditar la plantilla.', 'error');
        }
      });
  }

  // ==========================================
  // ENVÍO A META
  // ==========================================
  private ejecutarEnvioAMeta(): void {
    const regex = /\{\{([^}]+)\}\}/g;
    let match;
    const ordenVariables: string[] = [];
    while ((match = regex.exec(this.nuevaPlantilla.bodyText)) !== null) {
      ordenVariables.push(match[1]);
    }
    const metaExamplesArray = ordenVariables.map((variable) => this.ejemplosVariables[variable].trim());

    const payload = {
      name: this.nuevaPlantilla.name.trim().toLowerCase().replace(/\s+/g, '_'),
      language: this.nuevaPlantilla.language,
      category: this.nuevaPlantilla.category,
      headerType: this.nuevaPlantilla.headerType,
      headerText: this.nuevaPlantilla.headerText.trim(),
      bodyText: this.nuevaPlantilla.bodyText.trim(),
      footerText: this.nuevaPlantilla.footerText.trim(),
      quickReplies: this.nuevaPlantilla.quickReplies.map((qr) => qr.text.trim()),
      exampleBodyText: metaExamplesArray.length > 0 ? [metaExamplesArray] : []
    };

    let request$;
    if (['IMAGE', 'VIDEO'].includes(this.nuevaPlantilla.headerType)) {
      const formData = new FormData();
      formData.append('file', this.archivoSeleccionado!);
      formData.append('templateData', JSON.stringify(payload));
      request$ = this.templatesService.crearPlantillaMedia(this.internalApiKey, formData);
    } else {
      request$ = this.templatesService.createTemplate(this.internalApiKey, payload);
    }

    request$.subscribe({
      next: () => {
        Swal.fire({
          icon: 'success',
          title: '¡Plantilla enviada a revisión!',
          text: 'La plantilla superó la IA y fue registrada en Meta exitosamente.',
          confirmButtonText: 'Ver mis plantillas'
        }).then(() => {
          this.router.navigate(['/dashboard/plantillas']);
        });
        this.sendTemplate = false;
      },
      error: (err: any) => {
        console.error('Error al enviar plantilla a Meta:', err);
        Swal.fire('Error de Meta', err.error?.msg || 'Error al comunicarse con Meta.', 'error');
        this.sendTemplate = false;
      }
    });
  }

  // ==========================================
  // MODAL DE RECHAZO DE IA
  // ==========================================
  private mostrarModalRechazoIA(aiResponse: any): void {
    let sugerenciasHtml = '';

    if (aiResponse.plantillas_sugeridas && aiResponse.plantillas_sugeridas.length > 0) {
      const listaLi = aiResponse.plantillas_sugeridas.map((s: string) => {
        const textoEscapado = s.replace(/'/g, "\\'");
        return `
          <div style="margin-bottom: 12px; padding: 14px; background-color: #f8f9fa; border-left: 4px solid #10b981; border-radius: 8px;">
            <p style="margin-bottom: 10px; font-size: 0.92em; color: #1e293b;">${s}</p>
            <button
              onclick="navigator.clipboard.writeText('${textoEscapado}').then(() => { this.innerHTML = '<i class=\\'bi bi-check-lg\\'></i> ¡Copiado!'; setTimeout(() => this.innerHTML = '<i class=\\'bi bi-files\\'></i> Copiar Plantilla', 2000); })"
              style="background: #e2e8f0; border: 1px solid #cbd5e1; color: #1e293b; padding: 4px 10px; border-radius: 6px; cursor: pointer; font-size: 0.8em; font-weight: 600;">
              <i class="bi bi-files"></i> Copiar Plantilla
            </button>
          </div>
        `;
      }).join('');

      sugerenciasHtml = `
        <hr style="margin: 18px 0;">
        <div style="text-align: left;">
          <h5 style="color: #10b981; font-weight: 700; margin-bottom: 8px;">
            <i class="bi bi-lightbulb"></i> Plantillas Seguras Sugeridas:
          </h5>
          <p style="font-size: 0.85em; color: #64748b; margin-bottom: 12px;">Haz clic en "Copiar" y reemplaza tu texto actual con una opción optimizada:</p>
          ${listaLi}
        </div>
      `;
    }

    Swal.fire({
      icon: 'error',
      title: '¡Riesgo de Bloqueo Detectado!',
      html: `
        <div style="text-align: left; font-size: 0.95em;">
          <p style="color: #dc3545; font-weight: 600;">Nuestra IA interna de seguridad detuvo este envío para proteger tu número de WhatsApp.</p>
          <p><strong>Motivo detectado:</strong> ${aiResponse.motivo_rechazo}</p>
        </div>
        ${sugerenciasHtml}
      `,
      width: '720px',
      confirmButtonText: 'Cerrar y corregir mi texto',
      confirmButtonColor: '#3b82f6',
      allowOutsideClick: false
    });
  }

  // ==========================================
  // EMOJIS
  // ==========================================
  addEmoji(event: any, inputElement: HTMLTextAreaElement): void {
    const emoji = event?.emoji?.native;
    if (!emoji) return;

    const start = inputElement.selectionStart ?? this.nuevaPlantilla.bodyText.length;
    const end = inputElement.selectionEnd ?? this.nuevaPlantilla.bodyText.length;
    const textoActual = this.nuevaPlantilla.bodyText;

    this.nuevaPlantilla.bodyText = textoActual.substring(0, start) + emoji + textoActual.substring(end);
    this.actualizarVariables();

    setTimeout(() => {
      inputElement.focus();
      inputElement.setSelectionRange(start + emoji.length, start + emoji.length);
    }, 0);
  }

  toggleEmojis(): void {
    this.mostrarEmojis = !this.mostrarEmojis;
  }

}
