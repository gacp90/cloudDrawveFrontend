import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { User } from 'src/app/models/users.model';
import { ThemeService } from 'src/app/services/theme.service';
import { UsersService } from 'src/app/services/users.service';
import { WhatsappService } from 'src/app/services/whatsapp.service';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css']
})
export class HeaderComponent implements OnInit {

  private readonly destroyRef = inject(DestroyRef);

  @Input() sidebarCollapsed = false;
  @Output() toggleSidebar = new EventEmitter<void>();
  @Output() toggleMobileSidebar = new EventEmitter<void>();

  public user?: User;
  public channelHealth: any;

  constructor(
    private usersService: UsersService,
    private whatssappService: WhatsappService,
    public themeService: ThemeService
  ) {
    this.user = usersService.user;
  }

  ngOnInit(): void {
    this.whatssappService.channel$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((channel) => {
        if (channel) {
          this.channelHealth = channel;
        }
      });

    if (this.whatssappService.channel) {
      this.channelHealth = this.whatssappService.channel;
    } else if (this.user?.internalApiKey) {
      this.whatssappService.healt(this.user.internalApiKey).subscribe({
        error: () => {}
      });
    }
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  logout(): void {
    this.usersService.logout();
  }

}
