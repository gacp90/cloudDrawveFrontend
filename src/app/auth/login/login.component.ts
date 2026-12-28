import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import Swal from 'sweetalert2';

import { UsersService } from 'src/app/services/users.service';
import { ThemeService } from 'src/app/services/theme.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent {

  public readonly themeService = inject(ThemeService);
  public client = environment.client || false;
  public showPassword = false;
  public isSubmitting = false;

  constructor(
    private router: Router,
    private fb: FormBuilder,
    private usersService: UsersService
  ) {}

  /** =============================================================
   * LOGIN
  =============================================================== */
  public formSubmitted = false;
  public loginForm = this.fb.group({
    email: [localStorage.getItem('email') || '', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(3)]],
    remember: [!!localStorage.getItem('email')]
  });

  login(): void {
    this.formSubmitted = true;

    if (this.loginForm.invalid || this.isSubmitting) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;

    this.usersService.login(this.loginForm.value)
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: (resp) => {
          if (resp === false) {
            Swal.fire('Atención', 'Credenciales incorrectas, por favor verifica el email o contraseña', 'warning');
            return;
          }

          if (this.loginForm.value.remember) {
            localStorage.setItem('email', this.loginForm.value.email || '');
          } else {
            localStorage.removeItem('email');
          }

          this.router.navigateByUrl('/');
        },
        error: (err) => {
          Swal.fire('Error', err?.error?.msg || 'No se pudo iniciar sesión', 'error');
        }
      });
  }

  /** =============================================================
   * VALIDAR CAMPOS
  =============================================================== */
  validate(campo: string): boolean {
    const control = this.loginForm.get(campo);
    return !!(control?.invalid && (this.formSubmitted || control.touched));
  }

  /** =============================================================
   * RECUPERAR CONTRASEÑA
  =============================================================== */
  public formPassSubmitted = false;
  public btnFormPass = false;
  public formPassRee = this.fb.group({
    email: ['', [Validators.required, Validators.email]]
  });

  rePass(): void {
    this.formPassSubmitted = true;

    if (this.formPassRee.invalid || this.btnFormPass) {
      this.formPassRee.markAllAsTouched();
      return;
    }

    this.btnFormPass = true;

    this.usersService.recuperarPassword(this.formPassRee.value)
      .pipe(finalize(() => (this.btnFormPass = false)))
      .subscribe({
        next: () => {
          Swal.fire(
            'Estupendo',
            'Se ha enviado un correo con tu nueva contraseña. Verifica también la carpeta de spam o correo no deseado.',
            'success'
          );
          this.formPassRee.reset();
          this.formPassSubmitted = false;
        },
        error: (err) => {
          Swal.fire('Error', err?.error?.msg || 'No se pudo procesar la solicitud', 'error');
        }
      });
  }

  /** =============================================================
   * VALIDAR CAMPOS PASS
  =============================================================== */
  validatePass(campo: string): boolean {
    const control = this.formPassRee.get(campo);
    return !!(control?.invalid && (this.formPassSubmitted || control.touched));
  }

}
