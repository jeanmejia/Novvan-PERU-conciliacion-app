import type { AbonoTipo } from '../api/abonos';

export interface EntidadAbono {
  /** Code written in the XLS (ABONO_ENTIDAD.CODIGO). */
  codigo: string;
  /** Frontend key (ABONO_ENTIDAD.CLAVE_APP), the same used for the system sales. */
  clave: string;
  nombre: string;
}

export interface AbonoConfig {
  tipo: AbonoTipo;
  pestana: string;
  /** Header of the entity column in the template. */
  columna: 'OPERADOR' | 'RETAILER' | 'BANCO';
  /** Entity name for messages and the breakdown title ("Desglose por operador"). */
  singular: string;
  plantilla: string;
  entidades: EntidadAbono[];
}

const plantilla = (archivo: string) => `${import.meta.env.BASE_URL}plantillas/${archivo}`;

/** Must match the ABONO_ENTIDAD catalog in docs/db/abonos_oracle11g.sql. */
export const ABONOS: Record<AbonoTipo, AbonoConfig> = {
  OB: {
    tipo: 'OB',
    pestana: 'VENTA DE RECARGAS OB',
    columna: 'OPERADOR',
    singular: 'operador',
    plantilla: plantilla('Plantilla_Abonos_OperadoresBus.xlsx'),
    entidades: [
      { codigo: 'CTGA', clave: 'ctga', nombre: 'CTGA' },
      { codigo: 'CJMF', clave: 'cjmf', nombre: 'CJMF' },
      { codigo: 'CFE', clave: 'futuro', nombre: 'FUTURO EXPRESS (CPAB)' },
      { codigo: 'CNA', clave: 'nueva', nombre: 'NUEVA ALTERNATIVA (CPAB)' },
    ],
  },
  RED: {
    tipo: 'RED',
    pestana: 'RED DE RECARGAS',
    columna: 'RETAILER',
    singular: 'retailer',
    plantilla: plantilla('Plantilla_Abonos_RedRecargas.xlsx'),
    entidades: [
      { codigo: 'FULL CARGA', clave: 'fullcarga', nombre: 'FULLCARGA' },
      { codigo: 'NIUBIZ', clave: 'niubiz', nombre: 'NIUBIZ' },
      { codigo: 'CELL POWER', clave: 'cellpower', nombre: 'CELL POWER' },
      { codigo: 'TAMBO', clave: 'tambo', nombre: 'TAMBO' },
    ],
  },
  RVB: {
    tipo: 'RVB',
    pestana: 'RECARGAS VIRTUALES',
    columna: 'BANCO',
    singular: 'banco',
    plantilla: plantilla('Plantilla_Abonos_RVBancos.xlsx'),
    entidades: [
      { codigo: 'SCOTIABANK', clave: 'scotiabank', nombre: 'SCOTIABANK' },
      { codigo: 'BBVA', clave: 'bbva', nombre: 'BBVA' },
      { codigo: 'IBK', clave: 'interbank', nombre: 'INTERBANK' },
      { codigo: 'BCP', clave: 'bcp', nombre: 'BCP' },
    ],
  },
};
