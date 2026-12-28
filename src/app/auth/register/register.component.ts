import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import Swal from 'sweetalert2';

import { UsersService } from 'src/app/services/users.service';
import { ThemeService } from 'src/app/services/theme.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css']
})
export class RegisterComponent implements OnInit {

  private readonly destroyRef = inject(DestroyRef);
  public readonly themeService = inject(ThemeService);

  public client = environment.client || false;
  public showPassword = false;
  public showRepassword = false;
  public isSubmitting = false;

  constructor(
    private router: Router,
    private fb: FormBuilder,
    private usersService: UsersService,
    private activatedRoute: ActivatedRoute
  ) {
    this.activatedRoute.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ referCode }) => {
        if (referCode) {
          localStorage.setItem('referCode', referCode);
        } else {
          localStorage.setItem('referCode', '');
        }
      });
  }

  ngOnInit(): void {
    if (this.client) {
      this.router.navigateByUrl('/login');
    }
  }

  /** =============================================================
   * REGISTER
  =============================================================== */
  public registerFormSubmitted = false;
  public registerForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    name: ['', [Validators.required]],
    phone: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(4)]],
    repassword: ['', [Validators.required]],
    referredBy: '',
    terms: [false, [Validators.requiredTrue]]
  });

  get passwordsMismatch(): boolean {
    const pass = this.registerForm.get('password')?.value;
    const repass = this.registerForm.get('repassword')?.value;
    return !!(repass && pass !== repass && (this.registerFormSubmitted || this.registerForm.get('repassword')?.touched));
  }

  register(): void {
    if (this.client) {
      this.router.navigateByUrl('/login');
      return;
    }

    this.registerFormSubmitted = true;

    if (this.registerForm.invalid || this.isSubmitting) {
      this.registerForm.markAllAsTouched();
      return;
    }

    if (this.registerForm.value.password !== this.registerForm.value.repassword) {
      Swal.fire('Error', 'Las contraseñas no coinciden', 'error');
      return;
    }

    const payload = {
      ...this.registerForm.value,
      referredBy: localStorage.getItem('referCode') || ''
    };

    this.isSubmitting = true;

    this.usersService.createUser(payload)
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: ({ ok }) => {
          if (ok) {
            Swal.fire('Estupendo', 'Tu cuenta ha sido creada con éxito.', 'success');
            this.router.navigateByUrl('/login');
          }
        },
        error: (err) => {
          Swal.fire('Error', err?.error?.msg || 'No se pudo completar el registro', 'error');
        }
      });
  }

  /** =============================================================
   * VALIDAR CAMPOS
  =============================================================== */
  validate(campo: string): boolean {
    const control = this.registerForm.get(campo);
    return !!(control?.invalid && (this.registerFormSubmitted || control.touched));
  }

}
