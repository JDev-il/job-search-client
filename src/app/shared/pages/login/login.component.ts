import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { NotificationsStatusEnum } from '../../../core/models/enum/messages.enum';
import { ActionLablesEnum, ButtonsEnum } from '../../../core/models/enum/utils.enum';
import { LoginModel } from '../../../core/models/forms.interface';
import { UserLogin } from '../../../core/models/users.interface';
import { AuthService } from '../../../core/services/auth.service';
import { ApiConfigService } from '../../../core/services/configuration.service';
import { BaseDialogComponent } from '../../base/dialog-base.component';
import { GoogleComponent } from '../../components/google/google.component';
import { LegalLinksComponent } from '../../components/legal-links/legal-links.component';
import { SpinnerComponent } from '../../components/spinner/spinner.component';
import { HoverDirective } from '../../directives/hover.directive';
import { MaterialDirective } from '../../directives/material.directive';
import { SnackBarDirective } from '../../directives/snackbar.directive';
import { DataService } from '../../services/data.service';
import { GmailConnectionService } from '../../services/gmail-connection.service';
import { RoutingService } from '../../services/routing.service';
import { WindowService } from '../../services/window.service';

@Component({
  selector: 'app-login',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MaterialDirective,
    HoverDirective,
    SpinnerComponent,
    GoogleComponent,
    LegalLinksComponent,
    SnackBarDirective
  ],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss', '../../style/form-layout.style.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginComponent extends BaseDialogComponent implements OnInit {
  @ViewChild('snackBarRef') snackBar!: SnackBarDirective;
  private apiConfig = inject(ApiConfigService);
  public loginForm!: FormGroup<LoginModel>;
  public loginText = ButtonsEnum.login;

  constructor(
    private fb: FormBuilder,
    private dataService: DataService,
    private routingService: RoutingService,
    private authService: AuthService,
    private gmailConnection: GmailConnectionService,
    private windowService: WindowService,
    private cd: ChangeDetectorRef,
    dialog: MatDialog
  ) {
    super(dialog);
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', Validators.required]
    });
    this.dataService.setSpinnerState(false);
  }

  ngOnInit(): void {
    if (this.authService.isBrowser) {
      const params = new URLSearchParams(this.windowService.search());
      const token = params.get('google_token');
      if (token) {
        this.authService.setToken(token);
        // Sign-in result (?gmail=...). Navigating to the dashboard drops the whole query string.
        // No param means nothing: the Gmail status is checked once the layout loads.
        this.gmailConnection.consumeResultFromUrl({ strip: false });
        this.routingService.toDashboard();
      }
    }
  }

  public signInWithGoogle(): void {
    if (this.authService.isBrowser) {
      window.location.href = this.apiConfig.buildInternalUrl(
        this.apiConfig.internal.auth.path,
        this.apiConfig.internal.auth.google
      );
    }
  }

  public get spinnerState(): boolean {
    return this.dataService.spinnerState();
  }

  public get loginbuttonText() {
    return this.dataService.buttonText();
  }

  public toRegister(): void {
    this.loginForm.reset();
    this.routingService.toRegister();
  }

  public submitLogin(): void {
    if (this.loginForm.valid) {
      const loginForm = <UserLogin>{
        email: this.loginForm.value.email,
        password: this.loginForm.value.password
      };
      const notificationType = this.dataService.notificationsType;
      this.dataService.loginUser(loginForm).subscribe({
        next: (user: UserLogin | null) => {
          if (user !== null && user.auth_token) {
            this.dataService.setSpinnerState(true);
            this.authService.setToken(user.auth_token);
            this.snackBar.openSnackBar({ message: notificationType.success.login.message, title: NotificationsStatusEnum.successlog }, ActionLablesEnum.ok);
          } else {
            this.snackBar.openSnackBar({ message: notificationType.fail.invalidUser.message, title: NotificationsStatusEnum.error }, ActionLablesEnum.close);
            this.loginForm.reset();
          }
        },
        error: () => {
          this.snackBar.openSnackBar({ message: notificationType.fail.userLogin.message, title: NotificationsStatusEnum.error }, ActionLablesEnum.dismiss);
          this.loginForm.reset();
        },
        complete: () => this.cd.detectChanges()
      });
    }
  }
}
