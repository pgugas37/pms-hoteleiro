import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as React from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { GuestDialog } from '@/components/GuestDialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatCurrency, toLocalIsoDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { reservationSchema, type ReservationInput } from '@/lib/validations'
import * as actions from '@/offline/actions'
import { overlappingRoomIds, seasonalRateFor, type RoomOption } from '@/offline/queries'
import { useActor } from '@/offline/use-actor'
import type { Guest } from '@/types/guest'
import {
  CANCELLATION_REASON_LABELS,
  RESERVATION_STATUS_LABELS,
  nightsBetween,
  type ReservationWithRelations,
} from '@/types/reservation'

type GuestOption = Pick<Guest, 'id' | 'full_name'>

export interface ReservationDefaults {
  room_id?: string
  check_in?: string
  check_out?: string
}

interface ReservationDialogProps {
  /** Reserva existente (edição). Sem ela, o diálogo cria uma nova. */
  reservation?: ReservationWithRelations
  guests: GuestOption[]
  rooms: RoomOption[]
  /** Botão que abre o diálogo. Sem ele, o diálogo é aberto por `open`/`onOpenChange`. */
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Quarto e datas já escolhidos (ex.: aberto a partir de um ladrilho livre do quadro). */
  defaults?: ReservationDefaults
}

function addDays(iso: string, amount: number): string {
  const date = new Date(`${iso}T00:00:00`)
  date.setDate(date.getDate() + amount)
  return toLocalIsoDate(date)
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

function blankValues(defaults?: ReservationDefaults): ReservationInput {
  const today = toLocalIsoDate(new Date())
  const checkIn = defaults?.check_in ?? today
  return {
    guest_id: '',
    room_id: defaults?.room_id ?? '',
    check_in: checkIn,
    check_out: defaults?.check_out ?? addDays(checkIn, 1),
    adults: 1,
    children: 0,
    daily_rate: 0,
    status: 'confirmada',
    occupant_name: '',
    notes: '',
  }
}

function valuesFrom(reservation: ReservationWithRelations): ReservationInput {
  return {
    guest_id: reservation.guest_id,
    room_id: reservation.room_id,
    check_in: reservation.check_in,
    check_out: reservation.check_out,
    adults: reservation.adults,
    children: reservation.children,
    daily_rate: reservation.daily_rate,
    status: reservation.status,
    occupant_name: reservation.occupant_name ?? '',
    notes: reservation.notes ?? '',
  }
}

/**
 * Campo de hóspede com busca: digita parte do nome e escolhe na lista (setas + Enter também).
 * Substitui o select com todos os hóspedes, que ficava longo demais para rolar.
 */
function GuestPicker({
  guests,
  value,
  onChange,
  invalid,
}: {
  guests: GuestOption[]
  value: string
  onChange: (id: string) => void
  invalid?: boolean
}) {
  const listId = React.useId()
  const selected = guests.find((g) => g.id === value)
  const [query, setQuery] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState(0)

  const matches = React.useMemo(() => {
    const term = normalize(query.trim())
    const list = term ? guests.filter((g) => normalize(g.full_name).includes(term)) : guests
    return list.slice(0, 7)
  }, [guests, query])

  function pick(guest: GuestOption) {
    onChange(guest.id)
    setQuery('')
    setOpen(false)
  }

  return (
    <div className="relative">
      <Input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid}
        autoComplete="off"
        placeholder="Digite o nome do hóspede"
        value={open ? query : selected?.full_name ?? query}
        onFocus={() => {
          setOpen(true)
          setActive(0)
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((i) => Math.min(i + 1, matches.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((i) => Math.max(i - 1, 0))
          } else if (e.key === 'Enter' && open && matches[active]) {
            e.preventDefault()
            pick(matches[active])
          } else if (e.key === 'Escape' && open) {
            e.stopPropagation()
            setOpen(false)
          }
        }}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg shadow-pine/10"
        >
          {matches.length === 0 && (
            <li className="px-2 py-2 text-sm text-muted-foreground">
              Nenhum hóspede com esse nome. Use "Cadastrar hóspede" acima.
            </li>
          )}
          {matches.map((guest, index) => (
            <li
              key={guest.id}
              role="option"
              aria-selected={guest.id === value}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(guest)
              }}
              onMouseEnter={() => setActive(index)}
              className={cn(
                'cursor-pointer rounded-md px-2 py-1.5 text-sm',
                index === active && 'bg-accent',
                guest.id === value && 'font-semibold'
              )}
            >
              {guest.full_name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ReservationDialog({
  reservation,
  guests,
  rooms,
  trigger,
  open: openProp,
  onOpenChange,
  defaults,
}: ReservationDialogProps) {
  const queryClient = useQueryClient()
  const actor = useActor()
  const [openState, setOpenState] = React.useState(false)
  const open = openProp ?? openState
  const isEdit = !!reservation

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<ReservationInput>({
    resolver: zodResolver(reservationSchema),
    defaultValues: reservation ? valuesFrom(reservation) : blankValues(defaults),
  })

  /** Diária: tarifa sazonal do dia de entrada, se houver; senão o preço base do tipo de quarto. */
  const applyRate = React.useCallback(
    (roomId: string, checkIn: string) => {
      const room = rooms.find((r) => r.id === roomId)
      if (!room?.room_types) return
      const base = room.room_types.base_price
      setValue('daily_rate', base)
      if (checkIn) {
        seasonalRateFor(room.room_types.id, checkIn).then((rate) => {
          if (rate !== null) setValue('daily_rate', rate)
        })
      }
    },
    [rooms, setValue]
  )

  function setOpen(next: boolean) {
    if (next && !reservation) {
      const values = blankValues(defaults)
      reset(values)
      if (values.room_id) applyRate(values.room_id, values.check_in)
    }
    if (next && reservation) reset(valuesFrom(reservation))
    setOpenState(next)
    onOpenChange?.(next)
  }

  // Aberto por fora (open/onOpenChange): prepara o formulário com o quarto e as datas recebidos.
  React.useEffect(() => {
    if (openProp && !reservation) {
      const values = blankValues(defaults)
      reset(values)
      if (values.room_id) applyRate(values.room_id, values.check_in)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openProp])

  const checkIn = watch('check_in')
  const checkOut = watch('check_out')
  const roomId = watch('room_id')
  const dailyRate = Number(watch('daily_rate')) || 0
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0

  // Quartos já reservados nas datas escolhidas: aparecem marcados e não podem ser escolhidos.
  const { data: busyRoomIds } = useQuery({
    queryKey: ['rooms-busy', checkIn, checkOut, reservation?.id ?? null],
    queryFn: () => overlappingRoomIds(checkIn, checkOut, reservation?.id),
    enabled: open && !!checkIn && !!checkOut && checkOut > checkIn,
  })

  const saveReservation = useMutation({
    mutationFn: async (values: ReservationInput) => {
      const fields: actions.ReservationFields = {
        guest_id: values.guest_id,
        room_id: values.room_id,
        check_in: values.check_in,
        check_out: values.check_out,
        adults: values.adults,
        children: values.children,
        daily_rate: values.daily_rate,
        occupant_name: values.occupant_name || null,
        notes: values.notes || null,
      }
      const who = actions.requireActor(actor)
      if (reservation) await actions.updateReservation(who, reservation.id, fields)
      else await actions.createReservation(who, fields)
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Reserva atualizada.' : 'Reserva criada.')
      setOpen(false)
    },
    onError: (error) => toast.error(actions.actionErrorMessage(error, 'Não foi possível salvar a reserva.')),
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : openProp === undefined ? (
        <DialogTrigger asChild>
          <Button
            variant={isEdit ? 'outline' : 'default'}
            size={isEdit ? 'sm' : 'default'}
            disabled={!isEdit && (guests.length === 0 || rooms.length === 0)}
          >
            {isEdit ? 'Editar' : 'Nova reserva'}
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar reserva' : 'Nova reserva'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Altere o que precisar e salve.' : 'Hóspede, quarto e datas. A diária vem preenchida pela tarifa do quarto.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit((values) => saveReservation.mutate(values))} className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Hóspede</Label>
              <GuestDialog
                trigger={
                  <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs">
                    Cadastrar hóspede
                  </Button>
                }
                onSaved={(newGuest) => {
                  queryClient.invalidateQueries({ queryKey: ['guests-select'] })
                  setValue('guest_id', newGuest.id, { shouldValidate: true })
                }}
              />
            </div>
            <Controller
              control={control}
              name="guest_id"
              render={({ field }) => (
                <GuestPicker guests={guests} value={field.value} onChange={field.onChange} invalid={!!errors.guest_id} />
              )}
            />
            {errors.guest_id && <p className="text-sm text-destructive">{errors.guest_id.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="check_in">Entrada</Label>
              <Input
                id="check_in"
                type="date"
                {...register('check_in', {
                  onChange: (e) => {
                    const value = e.target.value as string
                    const roomId = getValues('room_id')
                    if (roomId && value) applyRate(roomId, value)
                    if (value && getValues('check_out') <= value) setValue('check_out', addDays(value, 1))
                  },
                })}
              />
              {errors.check_in && <p className="text-sm text-destructive">{errors.check_in.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="check_out">Saída</Label>
              <Input id="check_out" type="date" {...register('check_out')} />
              {errors.check_out && <p className="text-sm text-destructive">{errors.check_out.message}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Quarto</Label>
            <Controller
              control={control}
              name="room_id"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value)
                    applyRate(value, getValues('check_in'))
                  }}
                >
                  <SelectTrigger aria-invalid={!!errors.room_id}>
                    <SelectValue placeholder="Escolha o quarto" />
                  </SelectTrigger>
                  <SelectContent>
                    {rooms.map((room) => {
                      const busy = busyRoomIds?.has(room.id) ?? false
                      return (
                        <SelectItem key={room.id} value={room.id} disabled={busy}>
                          {room.number} {room.room_types?.name ? `(${room.room_types.name})` : ''}
                          {busy ? ', ocupado nessas datas' : ''}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.room_id && <p className="text-sm text-destructive">{errors.room_id.message}</p>}
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="adults">Adultos</Label>
              <Input id="adults" type="number" min={1} {...register('adults')} />
              {errors.adults && <p className="text-sm text-destructive">{errors.adults.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="children">Crianças</Label>
              <Input id="children" type="number" min={0} {...register('children')} />
              {errors.children && <p className="text-sm text-destructive">{errors.children.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="daily_rate">Diária (R$)</Label>
              <Input id="daily_rate" type="number" step="0.01" min={0} {...register('daily_rate')} />
              {errors.daily_rate && <p className="text-sm text-destructive">{errors.daily_rate.message}</p>}
            </div>
          </div>

          <p className="flex items-baseline justify-between gap-3 border-y border-grout py-2.5 text-sm">
            <span className="text-muted-foreground">
              {nights > 0 ? `${nights} noite${nights !== 1 ? 's' : ''}` : 'Escolha a entrada e a saída'}
            </span>
            {nights > 0 &&
              (roomId ? (
                <span className="font-display text-base font-bold">Total {formatCurrency(nights * dailyRate)}</span>
              ) : (
                <span className="text-muted-foreground">Escolha o quarto para ver o total</span>
              ))}
          </p>

          {isEdit && (
            <div className="space-y-1 text-sm text-muted-foreground">
              <p>
                Situação: {RESERVATION_STATUS_LABELS[reservation.status]}. Para mudar, use check-in, check-out ou
                cancelar na lista.
              </p>
              {reservation.status === 'cancelada' && reservation.cancellation_reason && (
                <p>
                  Motivo do cancelamento: {CANCELLATION_REASON_LABELS[reservation.cancellation_reason]}
                  {reservation.cancellation_notes ? `. ${reservation.cancellation_notes}` : ''}
                </p>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="occupant_name">Quem fica no quarto (opcional)</Label>
              <Input id="occupant_name" placeholder="Se for outra pessoa" {...register('occupant_name')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Observações (opcional)</Label>
              <Input id="notes" {...register('notes')} />
            </div>
          </div>

          <DialogFooter>
            <Button type="submit" disabled={saveReservation.isPending}>
              {saveReservation.isPending ? 'Salvando...' : isEdit ? 'Salvar alterações' : 'Criar reserva'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
