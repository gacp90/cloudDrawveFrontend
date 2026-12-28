import { Component, DestroyRef, inject } from '@angular/core';
import { ActivationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';

@Component({
  selector: 'app-breadcrumbs',
  templateUrl: './breadcrumbs.component.html',
  styleUrls: ['./breadcrumbs.component.css']
})
export class BreadcrumbsComponent {

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  public page = '';

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is ActivationEnd => event instanceof ActivationEnd),
        filter((event) => event.snapshot.firstChild === null),
        map((event) => event.snapshot.data),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((data) => {
        this.page = data['title'] || '';
        document.title = this.page ? `${this.page} - Cloud Rifari` : 'Cloud Rifari';
      });
  }

}
