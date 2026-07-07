import { Client } from "./clientes.model";
import { Rifa } from "./rifas.model";
import { Ruta } from "./rutas.model";
import { User } from "./users.model";

export interface _pagos{
    descripcion: string,
    monto: number,
    estado: string,
    equivalencia?: number,
    metodo?: any,
    web?: boolean,
    referencia?: string,
    img?: string,
    user?: any,
    fecha?: Date,
    name?: string,
    _id?: string
}

export interface _particion{
    cliente: Client,
    nombre: string,
    cedula: string,
    telefono: string,
    codigo: string,
    montoAsignado: number,
    totalPagado: number,
    estadoDeuda: string
}

export class Ticket{

    constructor(

        public numero: string,
        public monto: number,
        public nombre: string,
        public telefono: string,
        public cedula: string,
        public direccion: string,
        public ruta: Ruta,
        public rifa: Rifa,
        public estado: string,
        public vendedor: User,
        public pagos: _pagos[],
        public nota: string,
        public status: boolean,
        public disponible: boolean,
        public ganador: boolean,
        public select: boolean,
        public img: any[],
        public compradores?: _particion[],
        public compartido?: boolean,
        public totalPagado?: number,
        public _id?: string,
        public tid?: string,
        public cliente?: string,
        public cobrador?: User,
        public fecha?: Date,
    ){}

}