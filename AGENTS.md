# AGENTS.md — Cloud Rifari Frontend (`cloudDrawveFrontend`)

Guía rápida de arquitectura, convenciones y flujo de trabajo para agentes de IA y desarrolladores que trabajen en este repositorio.

---

## 1. Resumen del proyecto

Frontend web (y empaquetable móvil con Capacitor Android) de **Cloud Rifari / Drawve**, aplicación de gestión de rifas, tickets, clientes, vendedores, finanzas/pagos, plantillas e integración de chat en tiempo real con WhatsApp Cloud API.

---

## 2. Stack técnico

- **Framework:** Angular `16.2.x` + TypeScript `~5.1.3` + RxJS `~7.8.0`
- **UI y Estilos:**
  - **Bootstrap `5.3.3`** (`bootstrap.min.css` y `bootstrap.bundle.min.js`)
  - **Bootstrap Icons `1.11.3`** (`bi bi-*` — sin dependencias de jQuery ni plantilla heredada Admin Pro)
  - **`@ng-bootstrap/ng-bootstrap` `15.1.2`** (compatible con Angular 16 + Bootstrap 5.3)
  - **`@angular/cdk` `16.2.x`** (`ScrollingModule` para listas virtuales en rifas con miles de tickets)
  - **Tema dual claro/oscuro** gestionado mediante `ThemeService` y `data-bs-theme` + variables CSS globales en `src/styles.scss`
- **Tiempo real y mensajería:** `socket.io-client` `4.8.x`, `@ctrl/ngx-emoji-mart` `9.3.x`
- **Utilidades y exportación:** `sweetalert2`, `html2canvas`, `jspdf`, `xlsx`, `angularx-qrcode`, `ngx-printer`, `swiper`, `esc-pos-encoder`
- **Móvil / Impresión térmica:** `@capacitor/core`, `@capacitor/android`, `@capacitor/app`, `cordova-plugin-bluetooth-serial`

> **Nota sobre dependencias:** existe un conflicto heredado de *peer dependencies* con `ngx-printer`. Al instalar nuevos paquetes usar:
> ```bash
> npm install --legacy-peer-deps
> ```

---

## 3. Estructura de carpetas

```text
src/
├── assets/                   # Recursos propios optimizados (imágenes, sonidos, íconos)
├── environments/             # Configuración de entornos (no hardcodear secretos aquí)
├── styles.scss               # Sistema de diseño global (variables, tema dual, tarjetas, tablas, modales)
└── app/
    ├── auth/                 # Autenticación (login, register)
    ├── guards/               # Guards de rutas y autenticación
    ├── interfaces/           # Interfaces TypeScript compartidas
    ├── models/               # Modelos de dominio (User, Rifa, Ticket, etc.)
    ├── nopagefound/          # Vista 404
    ├── pipes/                # Pipes reutilizables (ej. imagen, whatsappMedia)
    ├── services/             # Servicios HTTP, estado y utilidades
    │   ├── chat.service.ts           # API de chat WhatsApp + resolución híbrida de URLs multimedia
    │   ├── theme.service.ts          # Control de tema claro/oscuro (data-bs-theme)
    │   ├── rifas.service.ts          # Gestión de rifas
    │   ├── tickets.service.ts        # Gestión y consulta de tickets
    │   ├── clientes.service.ts       # Gestión de clientes
    │   ├── payments.service.ts       # Pagos y finanzas
    │   ├── templates.service.ts      # Plantillas de WhatsApp
    │   ├── whatsapp.service.ts       # Configuración y envío WhatsApp
    │   └── ...                       # users, rutas, metodos, movimientos, ventas, products, bluetooth, etc.
    ├── shared/               # Layout y componentes comunes (header, sidebar, breadcrumbs, footer)
    └── pages/                # Módulos y vistas principales del panel
        ├── dashboard/        # Panel principal de rifas (portadas 9:16 y carátula por defecto)
        ├── rifa/             # Gestión de rifa, KPIs, Virtual Scroll de tickets, pago múltiple y ticket digital
        ├── mensajes/         # Chat estilo WhatsApp Web (Socket.IO, emojis, notas de voz WebM/Opus, multimedia CDN)
        ├── clientes/         # Listado y alta de clientes (búsqueda con debounce)
        ├── usuarios/         # Gestión de vendedores/usuarios
        ├── finanzas/         # Historial de pagos y reportes
        ├── pagos/            # Módulo de pagos
        ├── metodos/          # Métodos de pago
        ├── rutas/            # Rutas de cobranza
        ├── products/         # Productos
        ├── templates/        # Listado de plantillas de WhatsApp
        ├── template-create/  # Creador de plantillas con validaciones de reglas de Meta
        ├── whatsapp-settings/# Configuración del canal de WhatsApp
        └── perfil/           # Perfil de usuario
```

---

## 4. Arquitectura y convenciones clave

### Sistema de diseño y estilos (`src/styles.scss`)
- **Tema dual obligatorio:** Toda vista o componente nuevo debe verse correctamente en modo oscuro (`data-bs-theme="dark"`) y modo claro (`data-bs-theme="light"`), usando tokens CSS definidos en `src/styles.scss` en lugar de colores fijos sin contraste.
- **Tablas estandarizadas:** Usar las clases compartidas `.app-table-card`, `.app-data-table`, `.app-badge-*` y `.app-row-action`.
- **Iconografía:** Usar exclusivamente **Bootstrap Icons** (`bi bi-*`). No reintroducir clases heredadas (`ti-*`, `mdi-*`, `fa-*`, `ci-*`) ni jQuery.
- **Bootstrap 5:** Usar atributos `data-bs-*` y utilidades de BS 5 (`ms-*`, `me-*`, `ps-*`, `pe-*`, `form-switch`, etc.).
- **Ticket digital:** El comprobante/ticket para captura/impresión (`#PrintTemplateTpl` en `rifa.component.html`) se mantiene forzado en modo claro (`data-bs-theme="light"`) sin importar el tema activo.

### Rendimiento y UX
- **Virtual Scroll en rifas:** El tablero de tickets en `pages/rifa` usa `CdkVirtualScrollViewport` (`@angular/cdk/scrolling`) para renderizar rifas de miles de tickets con fluidez, conservando los colores de estado (verde disponible, amarillo pendiente, rojo pagado) con texto blanco legible.
- **Búsquedas con debounce:** Los buscadores de tickets y clientes escuchan `(input)` con *debounce* (rxjs `Subject` + `debounceTime`) y botón de limpieza rápido; evitar peticiones HTTP en cada tecla vía `(keydown)`.

### Módulo de Chat WhatsApp (`pages/mensajes` y `services/chat.service.ts`)
- **Sin caché local agresiva:** La lista de chats, el contador `unreadCount` y el historial provienen del backend (`GET /api/chat/list`, `GET /api/chat/history`) y eventos en tiempo real (`new_message` vía Socket.IO). No almacenar historiales completos en `localStorage`.
- **Resolución multimedia híbrida (`ChatService.getMediaUrl` / pipe `whatsappMedia`):**
  - Si `content.fileName` es una URL completa (`http://` o `https://`, proveniente de almacenamiento de objetos / CDN), se usa directamente.
  - Si es un nombre de archivo histórico (sin esquema), se resuelve contra `${wp_url}/media/whatsapp/${fileName}`.
- **Expiración de archivos (> 60 días):** Las etiquetas `<img>`, `<video>` y `<audio>` manejan `(error)` para mostrar un estado visual limpio (`.wa-media-expired`) sin romper el diseño.
- **Notas de voz:** Se graban con `MediaRecorder` priorizando `audio/webm;codecs=opus` (sin `timeslice`), con medidor de nivel (`AnalyserNode`), fallback automático de micrófono si un dispositivo se desconecta y máquina de estados `voiceState` dentro de `NgZone`.

### Plantillas de WhatsApp (`pages/template-create`)
- Incluye validaciones preventivas contra rechazos de Meta: nombres en minúsculas con guion bajo (`_`), encabezados válidos sin abuso de mayúsculas, cuerpo sin iniciar ni terminar con variables/emojis, footer sin mayúsculas completas y respuestas rápidas sin emojis.

---

## 5. Comandos principales

| Acción | Comando |
|---|---|
| Instalar dependencias | `npm install --legacy-peer-deps` |
| Servidor de desarrollo (`localhost:4200`) | `npm start` o `npx ng serve --port 4200` |
| Compilación de producción (salida definida en `angular.json`) | `npm run build` |
| Verificar compilación sin sobrescribir `../drawveBackend/public` | `npx ng build --output-path=dist/verify-build` |
| Compilación en modo vigilancia (desarrollo) | `npm run watch` |
| Ejecutar pruebas unitarias (Karma / Jasmine) | `npm test` |

> **Importante sobre `outputPath`:** En `angular.json`, el `outputPath` por defecto apunta a `../drawveBackend/public`. Para pruebas locales de compilación sin tocar el backend, usar siempre `--output-path=dist/verify-build` y eliminar la carpeta temporal al finalizar.

---

## 6. Reglas de Git y seguridad

- **Idioma:** Mensajes de commit con *Conventional Commits* en español (`feat(...)`, `fix(...)`, `refactor(...)`, `docs(...)`).
- **Ramas:** No trabajar directamente sobre `main`; desarrollar en ramas descriptivas (`feat/...`, `fix/...`, `refactor/...`).
- **Seguridad:** Nunca commitear API keys, tokens, credenciales, IPs privadas ni archivos temporales de compilación.
- **Verificación previa al cierre:** Confirmar que `ng build` finaliza sin errores de TypeScript/compilación y revisar `git status` / `git diff` antes de hacer commit.
