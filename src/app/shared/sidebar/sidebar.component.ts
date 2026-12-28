import { Component, EventEmitter, Input, Output } from '@angular/core';
import { User } from 'src/app/models/users.model';
import { ThemeService } from 'src/app/services/theme.service';
import { UsersService } from 'src/app/services/users.service';

type SidebarGroup = 'dashboard' | 'finanzas' | 'sistema';

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.css']
})
export class SidebarComponent {

  @Input() collapsed = false;
  @Input() mobileOpen = false;
  @Output() closeMobile = new EventEmitter<void>();
  @Output() toggleCollapse = new EventEmitter<void>();

  public user?: User;

  public openGroups: Record<SidebarGroup, boolean> = {
    dashboard: true,
    finanzas: true,
    sistema: true
  };

  constructor(
    private usersService: UsersService,
    public themeService: ThemeService
  ) {
    this.user = usersService.user;
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  toggleGroup(group: SidebarGroup): void {
    if (this.collapsed && !this.mobileOpen) {
      this.toggleCollapse.emit();
      this.openGroups[group] = true;
      return;
    }
    this.openGroups[group] = !this.openGroups[group];
  }

  onNavigate(): void {
    if (this.mobileOpen) {
      this.closeMobile.emit();
    }
  }

}
