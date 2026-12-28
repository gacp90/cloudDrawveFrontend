import { Component, ElementRef, HostListener, NgZone, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { io } from 'socket.io-client';
import Swal from 'sweetalert2';

import { User } from 'src/app/models/users.model';
import { ChatService } from 'src/app/services/chat.service';
import { ClientesService } from 'src/app/services/clientes.service';
import { ThemeService } from 'src/app/services/theme.service';
import { UsersService } from 'src/app/services/users.service';

@Component({
  selector: 'app-mensajes',
  templateUrl: './mensajes.component.html',
  styleUrls: ['./mensajes.component.css']
})
export class MensajesComponent implements OnInit, OnDestroy {

  public readonly themeService = inject(ThemeService);
  private readonly ngZone = inject(NgZone);

  public user!: User;
  public internalApiKey: string = 'token_secreto_rifari_123';
  private socket: any;

  @ViewChild('scrollMe') private myScrollContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('messageInput') private messageInput?: ElementRef<HTMLTextAreaElement>;

  constructor(
    private chatService: ChatService,
    private usersService: UsersService,
    private clientesService: ClientesService
  ) {
    this.user = usersService.user;
    this.internalApiKey = this.user.internalApiKey!;
  }

  ngOnInit(): void {
    this.clearLegacyChatStorage();
    this.loadChatList();
    this.setupSocketConnection();
    this.bindDeviceChangeListener();
  }

  private clearLegacyChatStorage(): void {
    try {
      const keySuffix = this.internalApiKey || 'default';
      localStorage.removeItem(`wa_chat_seen_${keySuffix}`);
      localStorage.removeItem(`wa_chat_preview_${keySuffix}`);
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  ngOnDestroy(): void {
    if (this.socket) {
      this.socket.disconnect();
    }
    this.unbindDeviceChangeListener();
    this.cleanupRecordingResources();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.showEmojiPicker) {
      this.showEmojiPicker = false;
    } else if (this.imageSelected) {
      this.closeImageModal();
    } else if (this.chatParaEditar) {
      this.cerrarModal();
    }
  }

  /** ======================================================================
   * CHATS Y BÚSQUEDA
  ====================================================================== */
  chats: any[] = [];
  chatSearchTerm: string = '';
  loadingChats: boolean = false;
  loadingHistory: boolean = false;
  selectedChat: any = null;
  messages: any[] = [];
  newMessageText: string = '';
  sendingText: boolean = false;
  sendingMedia: boolean = false;

  get filteredChats(): any[] {
    const term = this.chatSearchTerm.trim().toLowerCase();
    if (!term) {
      return this.chats;
    }

    return this.chats.filter((chat) => {
      const name = (chat.customerName || '').toLowerCase();
      const phone = (chat.customerPhone || '').toLowerCase();
      const preview = this.extractMessageText(chat.lastMessage, chat).toLowerCase();
      return name.includes(term) || phone.includes(term) || preview.includes(term);
    });
  }

  getInitials(chat: any): string {
    const label = (chat?.customerName || chat?.customerPhone || '?').trim();
    const parts = label.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return label.slice(0, 2).toUpperCase();
  }

  private readonly multimediaTagRegex = /^\[Multimedia:\s*([a-zA-Z0-9_-]+)\]$/i;

  private extractRealTextFromMessage(msg: any): string {
    if (!msg) return '';
    if (typeof msg === 'string') {
      const clean = msg.replace(/\s+/g, ' ').trim();
      return this.multimediaTagRegex.test(clean) ? '' : clean;
    }

    const candidates = [
      typeof msg?.content === 'string' ? msg.content : '',
      typeof msg?.content?.text === 'string' ? msg.content.text : '',
      typeof msg?.content?.text?.body === 'string' ? msg.content.text.body : '',
      typeof msg?.content?.body === 'string' ? msg.content.body : '',
      typeof msg?.content?.caption === 'string' ? msg.content.caption : '',
      typeof msg?.text === 'string' ? msg.text : '',
      typeof msg?.text?.body === 'string' ? msg.text.body : '',
      typeof msg?.body === 'string' ? msg.body : '',
      typeof msg?.message === 'string' ? msg.message : ''
    ];

    for (const candidate of candidates) {
      const clean = candidate.replace(/\s+/g, ' ').trim();
      if (clean && !this.multimediaTagRegex.test(clean)) {
        return clean;
      }
    }

    return '';
  }

  private extractMessageText(msg: any, chat?: any): string {
    const fromMsg = this.extractRealTextFromMessage(msg);
    if (fromMsg) {
      return fromMsg;
    }

    if (typeof chat?.ultimoMensaje === 'string') {
      const clean = chat.ultimoMensaje.replace(/\s+/g, ' ').trim();
      if (clean && !this.multimediaTagRegex.test(clean)) {
        return clean;
      }
    }

    return '';
  }

  private resolveMessageType(msg: any, chat?: any): string {
    if (msg?.type) {
      return String(msg.type).toLowerCase();
    }
    if (typeof chat?.ultimoMensaje === 'string') {
      const match = chat.ultimoMensaje.trim().match(this.multimediaTagRegex);
      if (match?.[1]) {
        return match[1].toLowerCase();
      }
    }
    return '';
  }

  private truncatePreview(text: string, maxLength: number = 42): string {
    const clean = (text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLength) {
      return clean;
    }
    return `${clean.slice(0, maxLength).trimEnd()}...`;
  }

  getLastMessagePreview(chat: any): string {
    const msg = chat?.lastMessage;
    const type = this.resolveMessageType(msg, chat);
    const text = this.extractMessageText(msg, chat);

    if (text) {
      if (type === 'image') return `📷 ${this.truncatePreview(text, 38)}`;
      if (type === 'video') return `🎬 ${this.truncatePreview(text, 38)}`;
      if (type === 'document') return `📄 ${this.truncatePreview(text, 38)}`;
      return this.truncatePreview(text, 42);
    }

    if (!msg && !type) {
      return 'Sin mensajes';
    }

    switch (type) {
      case 'image': return '📷 Imagen';
      case 'audio':
      case 'voice': return '🎤 Nota de voz';
      case 'video': return '🎬 Video';
      case 'document': return `📄 ${this.truncatePreview(this.getDocumentTitle(msg), 34)}`;
      case 'sticker': return '✨ Sticker';
      case 'template': return '📋 Plantilla enviada';
      case 'text':
      case 'button': return '💬 Mensaje de texto';
      default: return '📎 Archivo adjunto';
    }
  }

  loadChatList(): void {
    this.loadingChats = true;
    this.chatService.getChatList(this.internalApiKey).subscribe({
      next: (data) => {
        this.chats = (data || []).map((chat) => ({
          ...chat,
          unreadCount: Math.max(0, Number(chat?.unreadCount) || 0)
        }));
        this.loadingChats = false;
      },
      error: (err) => {
        console.error('Error cargando lista de chats:', err);
        this.loadingChats = false;
      }
    });
  }

  private sendReadReceipt(wamid?: string, customerPhone?: string): void {
    if (!wamid && !customerPhone) return;
    this.chatService.marcarComoLeido(this.internalApiKey, { wamid, customerPhone }).subscribe({
      error: (err) => console.error('Error al marcar como leído', err)
    });
  }

  selectChat(chat: any): void {
    if (this.isRecording) {
      this.cancelVoiceRecording();
    }

    this.selectedChat = chat;
    this.showEmojiPicker = false;
    this.failedMediaKeys.clear();
    this.loadingHistory = true;

    const customerPhone = chat.customerPhone;
    const hadUnread = (chat.unreadCount || 0) > 0;

    // Actualización inmediata en UI
    this.selectedChat.unreadCount = 0;

    this.chatService.getChatHistory(this.internalApiKey, customerPhone).subscribe({
      next: (msgs) => {
        this.messages = (msgs || []).reverse();
        this.loadingHistory = false;

        const lastMsg = this.messages[this.messages.length - 1];
        if (lastMsg) {
          this.selectedChat.lastMessage = lastMsg;
        }

        // Buscar el último mensaje entrante (inbound) real para enviar read-status a Meta y MongoDB
        const lastInbound = [...this.messages]
          .reverse()
          .find((m) => m?.direction === 'inbound' && m?.wamid);

        if (hadUnread || lastInbound?.wamid) {
          this.sendReadReceipt(lastInbound?.wamid || this.selectedChat.lastMessage?.wamid, customerPhone);
        }

        if (!this.selectedChat.customerName) {
          this.selectedChat.buscandoNombre = true;

          this.clientesService.loadClienteForPhone(customerPhone).subscribe({
            next: (res: any) => {
              if (res?.ok && res?.nombre) {
                const newName = res.nombre.trim();
                this.updateCustomerNameInBackend(customerPhone, newName, this.selectedChat);
              } else {
                this.selectedChat.isUnknown = true;
              }
            },
            error: () => {
              this.selectedChat.isUnknown = true;
              this.selectedChat.buscandoNombre = false;
            },
            complete: () => {
              this.selectedChat.buscandoNombre = false;
            }
          });
        }

        this.scrollToBottom();
      },
      error: (err) => {
        console.error('Error cargando historial', err);
        this.loadingHistory = false;
      }
    });
  }

  backToChatList(): void {
    if (this.isRecording) {
      this.cancelVoiceRecording();
    }
    this.showEmojiPicker = false;
    this.selectedChat = null;
  }

  /** ======================================================================
   * ENVÍO DE MENSAJES DE TEXTO Y EMOJIS
  ====================================================================== */
  showEmojiPicker: boolean = false;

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

  toggleEmojiPicker(): void {
    this.showEmojiPicker = !this.showEmojiPicker;
  }

  addEmoji(event: any): void {
    const emoji = event?.emoji?.native;
    if (!emoji) {
      return;
    }

    const inputEl = this.messageInput?.nativeElement;
    if (inputEl) {
      const start = inputEl.selectionStart ?? this.newMessageText.length;
      const end = inputEl.selectionEnd ?? this.newMessageText.length;
      this.newMessageText =
        this.newMessageText.substring(0, start) +
        emoji +
        this.newMessageText.substring(end);

      setTimeout(() => {
        inputEl.focus();
        const pos = start + emoji.length;
        inputEl.setSelectionRange(pos, pos);
        this.autoResizeTextarea();
      }, 0);
    } else {
      this.newMessageText += emoji;
    }
  }

  onInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  autoResizeTextarea(): void {
    const el = this.messageInput?.nativeElement;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }

  sendMessage(): void {
    if (!this.newMessageText.trim() || !this.selectedChat || this.sendingText) {
      return;
    }

    const to = this.selectedChat.customerPhone;
    const message = this.newMessageText.trim();

    this.newMessageText = '';
    this.showEmojiPicker = false;
    this.sendingText = true;

    setTimeout(() => this.autoResizeTextarea(), 0);

    this.chatService.sendToWhatsApp(this.internalApiKey, to, message).subscribe({
      next: (res: any) => {
        this.sendingText = false;
        if (res?.success) {
          this.appendMessageIfNew(res.data);
          this.scrollToBottom();
          this.promoteChatWithMessage(to, res.data);
        }
      },
      error: (err) => {
        this.sendingText = false;
        this.newMessageText = message;
        console.error('Error enviando:', err);
        Swal.fire('Error', err?.error?.message || 'No se pudo enviar el mensaje', 'error');
      }
    });
  }

  private promoteChatWithMessage(phone: string, messageData: any): void {
    const chatIdx = this.chats.findIndex((c) => c.customerPhone === phone);
    if (chatIdx !== -1) {
      this.chats[chatIdx].lastMessage = messageData;
      this.chats[chatIdx].unreadCount = 0;
      const [moved] = this.chats.splice(chatIdx, 1);
      this.chats.unshift(moved);
    }
  }

  private scrollToBottom(): void {
    try {
      setTimeout(() => {
        if (this.myScrollContainer?.nativeElement) {
          const el = this.myScrollContainer.nativeElement;
          el.scrollTop = el.scrollHeight;
        }
      }, 80);
    } catch {
      // Ignorar si la vista aún no está montada
    }
  }

  /** ======================================================================
   * ARCHIVOS E IMÁGENES (SOPORTE HÍBRIDO SPACES/CDN + HISTÓRICO + EXPIRACIÓN)
  ====================================================================== */
  imageSelected: string | null = null;
  imageModalError: boolean = false;
  private readonly failedMediaKeys = new Set<string>();

  getMediaUrl(fileName?: string | null): string {
    return this.chatService.getMediaUrl(fileName);
  }

  private getMediaKey(msg: any, index?: number): string {
    const id = msg?.wamid || msg?.mid || msg?._id || msg?.content?.mediaId || msg?.content?.fileName;
    return id ? String(id) : `idx_${index ?? 0}`;
  }

  markMediaFailed(msg: any, index?: number): void {
    this.failedMediaKeys.add(this.getMediaKey(msg, index));
  }

  isMediaExpired(msg: any, index?: number): boolean {
    if (!this.getMediaUrl(msg?.content?.fileName)) {
      return true;
    }
    return this.failedMediaKeys.has(this.getMediaKey(msg, index));
  }

  getDocumentTitle(msg: any): string {
    const caption = typeof msg?.content?.caption === 'string' ? msg.content.caption.trim() : '';
    if (caption && !/^https?:\/\//i.test(caption)) {
      return caption;
    }

    const rawFile = typeof msg?.content?.fileName === 'string' ? msg.content.fileName.trim() : '';
    if (rawFile) {
      const withoutQuery = rawFile.split('?')[0].split('#')[0];
      const segments = withoutQuery.split('/').filter(Boolean);
      const lastSegment = segments[segments.length - 1] || '';
      if (lastSegment) {
        try {
          return decodeURIComponent(lastSegment);
        } catch {
          return lastSegment;
        }
      }
    }

    return 'Documento adjunto';
  }

  private appendMessageIfNew(message: any): void {
    if (!message) {
      return;
    }

    const existingIdx = this.messages.findIndex((m) =>
      (message.wamid && m?.wamid === message.wamid) ||
      (message.mid && m?.mid === message.mid) ||
      (message._id && m?._id === message._id)
    );

    if (existingIdx !== -1) {
      this.messages[existingIdx] = { ...this.messages[existingIdx], ...message };
    } else {
      this.messages.push(message);
    }
  }

  openImage(fileName?: string | null): void {
    const url = this.getMediaUrl(fileName);
    if (!url) {
      return;
    }
    this.imageModalError = false;
    this.imageSelected = url;
  }

  closeImageModal(): void {
    this.imageSelected = null;
    this.imageModalError = false;
  }

  onFileSelected(event: any): void {
    const input = event.target as HTMLInputElement;
    const file: File | undefined = input.files?.[0];
    if (!file || !this.selectedChat) {
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      Swal.fire('Archivo muy pesado', 'El tamaño máximo permitido es de 10 MB.', 'warning');
      input.value = '';
      return;
    }

    this.uploadAndSendFile(file);
    input.value = '';
  }

  uploadAndSendFile(file: File, isVoiceNote: boolean = false): void {
    if (!this.selectedChat) {
      this.voiceState = 'idle';
      return;
    }

    const to = this.selectedChat.customerPhone;
    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('to', to);

    this.sendingMedia = true;
    this.sendingMediaLabel = isVoiceNote ? 'Enviando nota de voz...' : 'Enviando archivo multimedia...';
    if (isVoiceNote) {
      this.voiceState = 'sending';
    }
    this.showEmojiPicker = false;

    this.chatService.sendFileToWhatsApp(this.internalApiKey, formData).subscribe({
      next: (res: any) => {
        this.sendingMedia = false;
        if (isVoiceNote) {
          this.voiceState = 'idle';
        }
        if (res?.success) {
          this.appendMessageIfNew(res.data);
          this.scrollToBottom();
          this.promoteChatWithMessage(to, res.data);
        }
      },
      error: (err) => {
        this.sendingMedia = false;
        if (isVoiceNote) {
          this.voiceState = 'idle';
        }
        console.error('Error subiendo archivo', err);
        Swal.fire('Error', err?.error?.message || 'No se pudo enviar el archivo o nota de voz.', 'error');
      }
    });
  }

  /** ======================================================================
   * SOCKET Y SONIDO
  ====================================================================== */
  playNotificationSound(): void {
    try {
      const audio = new Audio('assets/sounds/notificacion.mp3');
      audio.load();
      audio.play().catch(() => {});
    } catch {
      // Ignorar bloqueo de autoplay
    }
  }

  setupSocketConnection(): void {
    if (!this.internalApiKey) {
      return;
    }

    if (this.socket) {
      this.socket.disconnect();
    }

    this.socket = io('https://wpdemo.rifari.com', {
      auth: { 'x-api-key': this.internalApiKey },
      query: { 'x-api-key': this.internalApiKey },
      transports: ['websocket'],
      reconnection: true
    });

    this.socket.on('connect', () => {
      this.socket.emit('join_channel', this.internalApiKey);
    });

    this.socket.on('connect_error', (error: any) => {
      console.error('Error de conexión socket:', error.message);
    });

    this.socket.on('new_message', (payload: any) => {
      const { message, customer } = payload;
      const isInbound = message?.direction === 'inbound';
      const isCurrentChat = !!(this.selectedChat && this.selectedChat.customerPhone === customer);

      if (isInbound) {
        this.playNotificationSound();
      }
      if (isCurrentChat) {
        this.appendMessageIfNew(message);
        this.scrollToBottom();
        if (isInbound && message?.wamid) {
          this.sendReadReceipt(message.wamid, customer);
        }
      }
      this.updateChatListFromSocket(customer, message);
    });
  }

  private updateChatListFromSocket(customer: string, message: any): void {
    const isInbound = message?.direction === 'inbound';
    const isCurrentChat = !!(this.selectedChat && this.selectedChat.customerPhone === customer);
    const index = this.chats.findIndex((c) => c.customerPhone === customer);

    if (index !== -1) {
      this.chats[index].lastMessage = message;

      if (isInbound && !isCurrentChat) {
        this.chats[index].unreadCount = (this.chats[index].unreadCount || 0) + 1;
      } else if (!isInbound || isCurrentChat) {
        this.chats[index].unreadCount = 0;
      }

      const [chatToMove] = this.chats.splice(index, 1);
      this.chats.unshift(chatToMove);
    } else {
      this.chats.unshift({
        _id: customer,
        customerPhone: customer,
        lastMessage: message,
        unreadCount: isInbound && !isCurrentChat ? 1 : 0
      });
    }
  }

  /** ======================================================================
   * NOTAS DE VOZ (MÁQUINA DE ESTADOS + FALLBACK AUTOMÁTICO DE MICRÓFONO)
  ====================================================================== */
  voiceState: 'idle' | 'starting' | 'recording' | 'processing' | 'sending' = 'idle';
  sendingMediaLabel: string = 'Enviando archivo multimedia...';
  recordingSeconds: number = 0;
  voiceLevels: number[] = [15, 20, 25, 20, 15];
  activeMicLabel: string = '';
  availableMics: MediaDeviceInfo[] = [];
  selectedMicId: string = '';
  noMicSignal: boolean = false;

  get isRecording(): boolean {
    return this.voiceState === 'recording';
  }

  private recordingStartedAt: number = 0;
  private recordingTimer: any = null;
  private cancelNextRecording: boolean = false;
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private levelRafId: number | null = null;
  private peakMicLevel: number = 0;
  private activeAudioMime: string = 'audio/webm;codecs=opus';
  private activeAudioExtension: string = 'webm';
  private readonly deviceChangeHandler = () => {
    this.ngZone.run(() => {
      this.refreshAudioInputs();
    });
  };

  private bindDeviceChangeListener(): void {
    try {
      navigator.mediaDevices?.addEventListener?.('devicechange', this.deviceChangeHandler);
    } catch {
      // Navegadores antiguos sin addEventListener en mediaDevices
    }
  }

  private unbindDeviceChangeListener(): void {
    try {
      navigator.mediaDevices?.removeEventListener?.('devicechange', this.deviceChangeHandler);
    } catch {
      // Ignorar
    }
  }

  get formattedRecordingTime(): string {
    const mins = Math.floor(this.recordingSeconds / 60);
    const secs = this.recordingSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private resolveSupportedAudioMime(): { mimeType: string; extension: string } {
    if (typeof MediaRecorder === 'undefined') {
      return { mimeType: 'audio/webm', extension: 'webm' };
    }

    // Priorizar WebM/Opus porque el backend procesa /tmp/input_*.webm con FFmpeg
    const candidates = [
      { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
      { mimeType: 'audio/webm', extension: 'webm' },
      { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
      { mimeType: 'audio/mp4', extension: 'm4a' }
    ];

    for (const candidate of candidates) {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    }

    return { mimeType: '', extension: 'webm' };
  }

  private async refreshAudioInputs(): Promise<void> {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.availableMics = devices.filter((d) => d.kind === 'audioinput');

      // Si el micrófono que estaba seleccionado se desconectó (ej. Bluetooth apagado), limpiarlo
      if (this.selectedMicId && !this.availableMics.some((m) => m.deviceId === this.selectedMicId)) {
        this.selectedMicId = '';
      }
    } catch {
      this.availableMics = [];
    }
  }

  private async acquireMicrophoneStream(): Promise<MediaStream> {
    // Primero intentamos con el micrófono preferido si sigue conectado
    if (this.selectedMicId) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: this.selectedMicId } }
        });
      } catch (err: any) {
        // Si el dispositivo anterior ya no existe (Bluetooth apagado / USB desconectado),
        // limpiamos la preferencia y hacemos fallback automático al micrófono predeterminado
        if (err?.name !== 'NotAllowedError' && err?.name !== 'PermissionDeniedError') {
          this.selectedMicId = '';
        } else {
          throw err;
        }
      }
    }

    // Fallback universal: micrófono predeterminado actual (laptop, USB, móvil, Bluetooth activo)
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  }

  async onMicChange(deviceId: string): Promise<void> {
    this.selectedMicId = deviceId;
    if (this.voiceState === 'recording') {
      this.cancelVoiceRecording();
      setTimeout(() => this.startRecording(), 180);
    }
  }

  private startMicLevelMonitor(stream: MediaStream): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyserNode = this.audioContext.createAnalyser();
      this.analyserNode.fftSize = 256;
      source.connect(this.analyserNode);

      const dataArray = new Uint8Array(this.analyserNode.fftSize);
      this.peakMicLevel = 0;
      this.noMicSignal = false;

      const tick = () => {
        if (!this.analyserNode || this.voiceState !== 'recording') return;

        this.analyserNode.getByteTimeDomainData(dataArray);
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const centered = (dataArray[i] - 128) / 128;
          sumSquares += centered * centered;
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        const level = Math.min(100, Math.round(rms * 380));

        if (level > this.peakMicLevel) {
          this.peakMicLevel = level;
        }

        const elapsed = Date.now() - this.recordingStartedAt;
        this.noMicSignal = elapsed > 1500 && this.peakMicLevel < 2;

        const base = Math.max(14, level);
        this.voiceLevels = [
          Math.max(14, Math.min(100, Math.round(base * 0.65))),
          Math.max(18, Math.min(100, Math.round(base * 0.95))),
          Math.max(20, Math.min(100, base)),
          Math.max(18, Math.min(100, Math.round(base * 0.85))),
          Math.max(14, Math.min(100, Math.round(base * 0.55)))
        ];

        this.levelRafId = requestAnimationFrame(tick);
      };

      this.levelRafId = requestAnimationFrame(tick);
    } catch {
      // Si el navegador bloquea AudioContext, seguimos grabando normal
    }
  }

  async startRecording(): Promise<void> {
    if (!this.selectedChat || this.voiceState !== 'idle' || this.sendingMedia) {
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      Swal.fire(
        'No compatible',
        'Tu navegador o conexión no permite grabar audio. Asegúrate de usar HTTPS y permisos de micrófono.',
        'warning'
      );
      return;
    }

    // Feedback inmediato desde el primer clic/tap
    this.showEmojiPicker = false;
    this.cancelNextRecording = false;
    this.voiceState = 'starting';

    try {
      this.mediaStream = await this.acquireMicrophoneStream();
      await this.refreshAudioInputs();

      const audioTrack = this.mediaStream.getAudioTracks()[0];
      this.activeMicLabel = audioTrack?.label || 'Micrófono predeterminado';
      if (audioTrack?.getSettings) {
        const activeId = audioTrack.getSettings().deviceId || '';
        if (activeId) {
          this.selectedMicId = activeId;
        }
      }

      const { mimeType, extension } = this.resolveSupportedAudioMime();
      this.activeAudioMime = mimeType || 'audio/webm';
      this.activeAudioExtension = extension;

      const options: MediaRecorderOptions = mimeType
        ? { mimeType, audioBitsPerSecond: 128000 }
        : { audioBitsPerSecond: 128000 };

      this.mediaRecorder = new MediaRecorder(this.mediaStream, options);
      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        this.ngZone.run(async () => {
          const shouldCancel = this.cancelNextRecording;
          const chunks = [...this.audioChunks];
          const recorderMime = this.mediaRecorder?.mimeType || this.activeAudioMime || 'audio/webm';
          const cleanMime = recorderMime.split(';')[0];
          const ext = this.activeAudioExtension || 'webm';
          const peakCaptured = this.peakMicLevel;
          const micName = this.activeMicLabel;

          this.cleanupRecordingResources(false);

          if (shouldCancel) {
            this.voiceState = 'idle';
            return;
          }

          const audioBlob = new Blob(chunks, { type: cleanMime });

          if (audioBlob.size < 1000) {
            this.voiceState = 'idle';
            Swal.fire(
              'Audio muy corto o vacío',
              'No se capturó suficiente audio. Verifica que tu micrófono esté activo y graba al menos 1 segundo.',
              'info'
            );
            return;
          }

          if (peakCaptured < 2) {
            const confirm = await Swal.fire({
              title: 'No se detectó sonido',
              text: `El micrófono "${micName}" no registró voz (puede estar silenciado o seleccionado otro dispositivo en tu equipo). ¿Deseas enviarlo de todas formas?`,
              icon: 'warning',
              showCancelButton: true,
              confirmButtonText: 'Enviar igual',
              cancelButtonText: 'Cancelar'
            });
            if (!confirm.isConfirmed) {
              this.voiceState = 'idle';
              return;
            }
          }

          const audioFile = new File(
            [audioBlob],
            `voice_note_${Date.now()}.${ext}`,
            { type: cleanMime }
          );

          this.uploadAndSendFile(audioFile, true);
        });
      };

      // Sin timeslice: genera un contenedor WebM íntegro y completo al detener
      this.mediaRecorder.start();
      this.recordingStartedAt = Date.now();
      this.recordingSeconds = 0;
      this.voiceState = 'recording';
      this.startMicLevelMonitor(this.mediaStream);

      this.recordingTimer = setInterval(() => {
        this.recordingSeconds++;
      }, 1000);
    } catch (err: any) {
      console.error('Error accediendo al micrófono:', err);
      this.cleanupRecordingResources();

      let title = 'No se pudo activar el micrófono';
      let msg = 'Verifica que tu dispositivo tenga un micrófono conectado y habilitado.';

      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        title = 'Permiso requerido';
        msg = 'Debes permitir el acceso al micrófono en tu navegador para grabar notas de voz.';
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        title = 'Sin micrófono disponible';
        msg = 'No se encontró ningún micrófono activo en este dispositivo.';
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        title = 'Micrófono ocupado';
        msg = 'Otro programa está usando el micrófono o el dispositivo de audio se acaba de desconectar. Intenta nuevamente.';
      }

      Swal.fire(title, msg, 'warning');
    }
  }

  stopAndSendRecording(): void {
    if (!this.mediaRecorder || this.voiceState !== 'recording') {
      return;
    }

    // Feedback inmediato: deshabilita doble clic y muestra estado "Preparando..."
    this.cancelNextRecording = false;
    this.voiceState = 'processing';

    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }

    const elapsed = Date.now() - this.recordingStartedAt;
    const minDurationMs = 700;

    const finalizeStop = () => {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      } else {
        this.cleanupRecordingResources();
      }
    };

    if (elapsed < minDurationMs) {
      setTimeout(finalizeStop, minDurationMs - elapsed);
    } else {
      finalizeStop();
    }
  }

  cancelVoiceRecording(): void {
    if (this.voiceState === 'idle') {
      return;
    }

    this.cancelNextRecording = true;

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    } else {
      this.cleanupRecordingResources();
    }
  }

  private cleanupRecordingResources(resetState: boolean = true): void {
    if (resetState) {
      this.voiceState = 'idle';
    }
    this.recordingSeconds = 0;
    this.recordingStartedAt = 0;
    this.audioChunks = [];
    this.noMicSignal = false;
    this.voiceLevels = [15, 20, 25, 20, 15];

    if (this.levelRafId !== null) {
      cancelAnimationFrame(this.levelRafId);
      this.levelRafId = null;
    }

    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
      this.analyserNode = null;
    }

    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    this.mediaRecorder = null;
  }

  /** ======================================================================
   * CONTACTO MANUAL
  ====================================================================== */
  private updateCustomerNameInBackend(phone: string, name: string, chatRef: any): void {
    chatRef.customerName = name;
    chatRef.isUnknown = false;

    this.chatService.updateCustomerName(this.internalApiKey, {
      customerPhone: phone,
      newName: name
    }).subscribe({
      error: (err) => console.error('Error guardando nombre:', err)
    });
  }

  chatParaEditar: any = null;
  nuevoNombreManual: string = '';

  abrirModalNuevoCliente(chat: any): void {
    this.chatParaEditar = chat;
    this.nuevoNombreManual = '';
  }

  guardarNombreManual(): void {
    if (!this.nuevoNombreManual.trim() || !this.chatParaEditar) {
      return;
    }

    const phone = this.chatParaEditar.customerPhone || this.chatParaEditar._id;
    const name = this.nuevoNombreManual.trim();

    this.updateCustomerNameInBackend(phone, name, this.chatParaEditar);
    this.cerrarModal();
  }

  cerrarModal(): void {
    this.chatParaEditar = null;
    this.nuevoNombreManual = '';
  }

}
