import { Pipe, PipeTransform } from '@angular/core';
import { ChatService } from 'src/app/services/chat.service';

@Pipe({
  name: 'whatsappMedia'
})
export class WhatsappMediaPipe implements PipeTransform {

  constructor(private chatService: ChatService) {}

  transform(fileName?: string | null): string {
    return this.chatService.getMediaUrl(fileName);
  }

}
