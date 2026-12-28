import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';

import { environment } from '../../environments/environment';
import { BehaviorSubject, tap } from 'rxjs';
import { UsersService } from './users.service';
const wp_url = environment.wp_url;

interface _message{
  number: string,
  message: string
}

@Injectable({
  providedIn: 'root'
})
export class WhatsappService {

  constructor(  private http: HttpClient
  ) { }

  public channel: any;
  private readonly channelSubject = new BehaviorSubject<any>(null);
  public readonly channel$ = this.channelSubject.asObservable();
  
  /** ================================================================
   *  GENERATE QR
  ==================================================================== */
  generateQR(id: string, wp: string){
    return this.http.get<{ok: boolean, qr: string}>( `${wp}/api/whatsapp/qr/${id}`);
  }

  /** ================================================================
   *  SEND MESSAGE
  ==================================================================== */
  sendMessage(id: string, message: _message, wp: string){
    return this.http.post<{ok: boolean, msg: string}>( `${wp}/api/whatsapp/send/${id}`, message);
  }

  /** ================================================================
   *  SEND IMAGE
  ==================================================================== */
  sendImage(id: string, number: string, img: any, caption: string = '', wp: string){

    const formData = new FormData();
    formData.append('image', img);
    formData.append('caption', caption);

    return this.http.post<{ok: boolean, msg: string}>( `${wp}/api/whatsapp/send-iamge/${id}/${number}`, formData);
  }

  /** ================================================================
   *  SEND MESSAGE MASIVE
  ==================================================================== */
  sendMessageMasive(id: string, message: any, wp: string){
    return this.http.post<{ok: boolean, msg: string}>( `${wp}/api/whatsapp/masive/${id}`, message);
  }

  /** ================================================================
   *  SEND MESSAGE MASIVE WITH IMG
  ==================================================================== */
  sendMessageMasiveImg(id: string, message: any, wp: string, img: any){
    
    const formData = new FormData();
  
    // Agregamos la imagen al FormData
    formData.append('image', img);

    // Convertimos el mensaje en un string JSON y lo agregamos
    formData.append('message', JSON.stringify(message));    

    return this.http.post<{ok: boolean, msg: string}>( `${wp}/api/whatsapp/masive/img/${id}`, formData);
  }

  /** ================================================================
   *  LOGOUT
  ==================================================================== */
  logoutWhatsapp(wp: string){
    return this.http.get<{ok: boolean, msg: string}>( `${wp}/api/whatsapp/logout`);
  }

  /** ================================================================
   *  CHECK STATUS
  ==================================================================== */
  checkTokenAndRegister(payloadBackend: any){
    return this.http.post(`${wp_url}/whatsapp/exchange-token`, payloadBackend);
  }

  /** ================================================================
   *  HEALT STATUS
  ==================================================================== */
  healt(apiKey: string){
    const headers = new HttpHeaders({ 'x-api-key': apiKey });
    return this.http.get(`${wp_url}/whatsapp/health`, { headers })
      .pipe(
        tap( (resp: any) => {
          this.channel = resp.data;
          this.channelSubject.next(resp.data);
        })
      )
  }

}
