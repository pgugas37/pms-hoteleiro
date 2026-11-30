import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'

import { ReservationDialog } from '@/components/ReservationDialog'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { listActiveGuestsForSelect, listRoomsWithType } from '@/offline/queries'
import type { Role } from '@/types/auth'

const BOOKING_ROLES: Role[] = ['admin', 'gerente', 'recepcao']

/** "Nova reserva" na barra de cima: abre o mesmo formulário da tela Reservas, de qualquer tela. */
export function NewReservationButton() {
  const { profile } = useAuth()
  const canBook = !!profile && BOOKING_ROLES.includes(profile.role)
  const { data: guests } = useQuery({ queryKey: ['guests-select'], queryFn: listActiveGuestsForSelect, enabled: canBook })
  const { data: rooms } = useQuery({ queryKey: ['rooms-select'], queryFn: listRoomsWithType, enabled: canBook })

  if (!canBook) return null

  return (
    <ReservationDialog
      guests={guests ?? []}
      rooms={rooms ?? []}
      trigger={
        <Button aria-label="Nova reserva" className="px-3 sm:px-4">
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Nova reserva</span>
        </Button>
      }
    />
  )
}
