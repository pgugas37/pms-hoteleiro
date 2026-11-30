import type { BadgeProps } from '@/components/ui/badge'
import type { ReservationStatus } from '@/types/reservation'
import type { RoomStatus } from '@/types/room'

type BadgeVariant = NonNullable<BadgeProps['variant']>

/**
 * Cores de situação usadas no sistema inteiro (etiquetas, piso de quartos, Mapa de ocupação).
 * Regra: verde ladrilho = hóspede no quarto, azul ladrilho = reserva confirmada, menta = livre,
 * ocre = limpeza, óxido = manutenção/cancelamento. No piso, cada situação também tem um desenho
 * próprio (ver RoomTile e index.css).
 */
export function reservationStatusVariant(status: ReservationStatus): BadgeVariant {
  if (status === 'confirmada') return 'info'
  if (status === 'em_andamento') return 'solid'
  if (status === 'cancelada') return 'destructive'
  return 'outline'
}

export function roomStatusVariant(status: RoomStatus): BadgeVariant {
  if (status === 'disponivel') return 'success'
  if (status === 'ocupado') return 'solid'
  if (status === 'limpeza') return 'warning'
  if (status === 'manutencao') return 'destructive'
  return 'outline'
}

/** Cor sólida (barra de ocupação, marcas pequenas). */
export const ROOM_STATUS_DOT: Record<RoomStatus, string> = {
  disponivel: 'bg-status-free',
  ocupado: 'bg-status-occupied',
  limpeza: 'bg-status-cleaning',
  manutencao: 'bg-status-maintenance',
  inativo: 'bg-status-inactive',
}
