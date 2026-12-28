import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type AppTheme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'app_theme';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {

  private readonly themeSubject = new BehaviorSubject<AppTheme>(this.getInitialTheme());
  public readonly theme$ = this.themeSubject.asObservable();

  constructor() {
    this.applyTheme(this.themeSubject.value);
  }

  get currentTheme(): AppTheme {
    return this.themeSubject.value;
  }

  get isDark(): boolean {
    return this.themeSubject.value === 'dark';
  }

  setTheme(theme: AppTheme): void {
    if (this.themeSubject.value === theme) {
      this.applyTheme(theme);
      return;
    }
    this.themeSubject.next(theme);
    this.applyTheme(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignorar errores de almacenamiento (modo privado / cuota)
    }
  }

  toggleTheme(): void {
    this.setTheme(this.isDark ? 'light' : 'dark');
  }

  private getInitialTheme(): AppTheme {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        return saved;
      }
    } catch {
      // Fallback a dark
    }
    const attr = document.documentElement.getAttribute('data-bs-theme');
    return attr === 'light' ? 'light' : 'dark';
  }

  private applyTheme(theme: AppTheme): void {
    document.documentElement.setAttribute('data-bs-theme', theme);
    document.documentElement.style.colorScheme = theme;
  }

}
