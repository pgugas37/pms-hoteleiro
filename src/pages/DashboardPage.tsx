import { useMutation, useQuery } from '@tanstack/react-query'
import { Cake, LogIn, X } from 'lucide-react'
import * as React from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

import { PendingBadge } from '@/components/PendingBadge'
import { ReservationDialog, type ReservationDefaults } from '@/components/ReservationDialog'
import { RoomTile } from '@/components/RoomTile'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS, fetchActorNames } from '@/lib/audit'
import { useAuth } from '@/lib/auth-context'
import { compareRoomNumbers, formatCurrency, toLocalIsoDate } from '@/lib/format'
import { roomStatusVariant } from '@/lib/status'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import * as actions from '@/offline/actions'
import {
  listActiveGuestsForSelect,
  listPaymentsWithReservation,
  listProfiles,
  listReservationsWithRelations,
  listRoomsWithType,
  type RoomOption,
} from '@/offline/queries'
import { useActor } from '@/offline/use-actor'
import { ROLES, ROLE_LABELS, type Role } from '@/types/auth'
import { nightsBetween, type ReservationWithRelations } from '@/types/reservation'
import { ROOM_STATUS_LABELS, type RoomStatus } from '@/types/room'

const STAFF_ROLES: Role[] = ['admin', 'gerente', 'recepcao']
const FINANCE_ROLES: Role[] = ['admin', 'gerente', 'financeiro']
const CLEANING_ROLES: Role[] = ['admin', 'gerente', 'governanca']
const REMINDER_WINDOW_DAYS = 7

/** Ordem da legenda do piso. */
const ROOM_STATUS_ORDER: RoomStatus[] = ['ocupado', 'disponivel', 'limpeza', 'manutencao', 'inativo']
const ROOM_LEGEND_LABELS: Record<RoomStatus, string> = {
  disponivel: 'livres',
  ocupado: 'ocupados',
  limpeza: 'para limpar',
  manutencao: 'em manutenção',
  inativo: 'inativos',
}

type MovementKind = 'atrasado' | 'chegada' | 'saida'
type MovementFilter = 'tudo' | MovementKind

interface Movement {
  kind: MovementKind
  reservation: ReservationWithRelations
}

interface AuditEntry {
  id: number
  action: string
  entity: string
  entity_id: string | null
  actor_id: string | null
  created_at: string
}

function addDaysToDate(date: Date, amount: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + amount)
  return result
}

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** Quantos dias faltam pro próximo aniversário (0 = hoje), comparando só mês/dia, ignorando o ano de nascimento. */
function daysUntilNextBirthday(birthDateIso: string, from: Date): number {
  const birth = new Date(`${birthDateIso}T00:00:00`)
  const fromMidnight = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  let next = new Date(fromMidnight.getFullYear(), birth.getMonth(), birth.getDate())
  if (next < fromMidnight) next = new Date(fromMidnight.getFullYear() + 1, birth.getMonth(), birth.getDate())
  return Math.round((next.getTime() - fromMidnight.getTime()) / (1000 * 60 * 60 * 24))
}

function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

function dayTitle(now: Date): string {
  const label = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function guestLabel(r: ReservationWithRelations): string {
  return r.guests?.full_name ?? 'Hóspede'
}

async function fetchActiveReservations(): Promise<ReservationWithRelations[]> {
  return (await listReservationsWithRelations()).filter((r) => r.status === 'confirmada' || r.status === 'em_andamento')
}

async function fetchRevenueStats(): Promise<{ faturado: number; recebido: number }> {
  const [reservations, payments] = await Promise.all([listReservationsWithRelations(), listPaymentsWithReservation()])
  return {
    faturado: reservations
      .filter((r) => r.status !== 'cancelada')
      .reduce((sum, r) => sum + r.daily_rate * nightsBetween(r.check_in, r.check_out), 0),
    recebido: payments.reduce((sum, p) => sum + Number(p.amount), 0),
  }
}

/** Quanto já foi pago em cada reserva (para mostrar o saldo na saída). */
async function fetchPaidByReservation(): Promise<Map<string, number>> {
  const paid = new Map<string, number>()
  for (const p of await listPaymentsWithReservation()) {
    paid.set(p.reservation_id, (paid.get(p.reservation_id) ?? 0) + Number(p.amount))
  }
  return paid
}

/** Lê o audit_log no servidor (só admin): este bloco precisa de internet. */
async function fetchAuditLog(): Promise<AuditEntry[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select('id, action, entity, entity_id, actor_id, created_at')
    .order('created_at', { ascending: false })
    .limit(8)
  if (error) throw error
  return (data ?? []) as AuditEntry[]
}

/* ---------- Peças ---------- */

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-xl font-bold leading-tight">{children}</h2>
      {aside}
    </div>
  )
}

function FilterButton({
  active,
  count,
  tone = 'neutral',
  onClick,
  children,
}: {
  active: boolean
  count: number
  tone?: 'neutral' | 'alert'
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex min-w-0 flex-1 flex-col items-start gap-1 border-b-[3px] px-3 pb-2.5 pt-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-4',
        active ? 'border-b-primary bg-card' : 'border-b-transparent hover:bg-card/60'
      )}
    >
      <span className="text-xs font-semibold text-muted-foreground">{children}</span>
      <span
        className={cn(
          'font-display-wide text-[30px] font-bold leading-none md:text-[37px]',
          tone === 'alert' && count > 0 ? 'text-oxide' : 'text-foreground'
        )}
      >
        {count}
      </span>
    </button>
  )
}

/* ---------- Página ---------- */

export function DashboardPage() {
  const { profile } = useAuth()
  const actor = useActor()
  const role = profile?.role
  const isAdmin = role === 'admin'
  const isStaff = !!role && STAFF_ROLES.includes(role)
  const canSeeFinance = !!role && FINANCE_ROLES.includes(role)
  const canClean = !!role && CLEANING_ROLES.includes(role)
  const now = React.useMemo(() => new Date(), [])
  const todayStr = toLocalIsoDate(now)

  const [filter, setFilter] = React.useState<MovementFilter>('tudo')
  const [selectedRoomId, setSelectedRoomId] = React.useState<string | null>(null)
  const [booking, setBooking] = React.useState<ReservationDefaults | null>(null)
  const panelRef = React.useRef<HTMLDivElement>(null)

  // No celular a ficha fica abaixo do piso: rola até ela ao escolher um quarto.
  React.useEffect(() => {
    if (!selectedRoomId) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    panelRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [selectedRoomId])

  const { data: rooms, isLoading: loadingRooms } = useQuery({ queryKey: ['rooms-select'], queryFn: listRoomsWithType })
  const { data: active } = useQuery({ queryKey: ['dashboard-active-reservations'], queryFn: fetchActiveReservations })
  const { data: paidByReservation } = useQuery({
    queryKey: ['dashboard-paid'],
    queryFn: fetchPaidByReservation,
    enabled: isStaff || canSeeFinance,
  })
  const { data: guests } = useQuery({ queryKey: ['guests-select'], queryFn: listActiveGuestsForSelect, enabled: isStaff })
  const { data: revenue } = useQuery({ queryKey: ['dashboard-revenue'], queryFn: fetchRevenueStats, enabled: canSeeFinance })
  const { data: userStats } = useQuery({ queryKey: ['dashboard-user-stats'], queryFn: listProfiles, enabled: isAdmin })
  const { data: auditLog, isError: auditError } = useQuery({
    queryKey: ['dashboard-audit-log'],
    queryFn: fetchAuditLog,
    enabled: isAdmin,
  })
  const actorIds = React.useMemo(
    () => Array.from(new Set((auditLog ?? []).map((e) => e.actor_id).filter((id): id is string => !!id))),
    [auditLog]
  )
  const { data: actorNames } = useQuery({
    queryKey: ['dashboard-actor-names', actorIds],
    queryFn: () => fetchActorNames(actorIds),
    enabled: isAdmin && actorIds.length > 0,
  })

  // Ações do dia, direto do painel (funcionam sem internet, como na tela Reservas).
  const checkin = useMutation({
    mutationFn: (id: string) => actions.checkinReservation(actions.requireActor(actor), id),
    onSuccess: () => toast.success('Check-in feito.'),
    onError: (error) => toast.error(actions.actionErrorMessage(error, 'Não foi possível fazer o check-in.')),
  })
  const checkout = useMutation({
    mutationFn: (id: string) => actions.checkoutReservation(actions.requireActor(actor), id),
    onSuccess: () => toast.success('Check-out feito. O quarto foi para a limpeza.'),
    onError: (error) => toast.error(actions.actionErrorMessage(error, 'Não foi possível fazer o check-out.')),
  })
  const markClean = useMutation({
    mutationFn: (roomId: string) => actions.markRoomClean(actions.requireActor(actor), roomId),
    onSuccess: () => toast.success('Quarto liberado.'),
    onError: (error) => toast.error(actions.actionErrorMessage(error, 'Não foi possível marcar como limpo.')),
  })
  const busy = checkin.isPending || checkout.isPending || markClean.isPending

  const roomById = React.useMemo(() => new Map((rooms ?? []).map((r) => [r.id, r])), [rooms])

  const counts = React.useMemo(() => {
    const byStatus = {} as Record<RoomStatus, number>
    for (const status of ROOM_STATUS_ORDER) byStatus[status] = 0
    for (const room of rooms ?? []) byStatus[room.status] += 1
    return byStatus
  }, [rooms])
  const totalRooms = rooms?.length ?? 0

  const movements = React.useMemo(() => {
    const list: Movement[] = []
    for (const r of active ?? []) {
      if (r.status === 'confirmada' && r.check_in < todayStr) list.push({ kind: 'atrasado', reservation: r })
      else if (r.status === 'confirmada' && r.check_in === todayStr) list.push({ kind: 'chegada', reservation: r })
      else if (r.status === 'em_andamento' && r.check_out <= todayStr) list.push({ kind: 'saida', reservation: r })
    }
    const order: Record<MovementKind, number> = { atrasado: 0, chegada: 1, saida: 2 }
    return list.sort(
      (a, b) =>
        order[a.kind] - order[b.kind] ||
        compareRoomNumbers(a.reservation.rooms?.number ?? '', b.reservation.rooms?.number ?? '')
    )
  }, [active, todayStr])

  const movementCount = (kind: MovementKind) => movements.filter((m) => m.kind === kind).length
  const visibleMovements = filter === 'tudo' ? movements : movements.filter((m) => m.kind === filter)

  const balanceOf = React.useCallback(
    (r: ReservationWithRelations) =>
      r.daily_rate * nightsBetween(r.check_in, r.check_out) - (paidByReservation?.get(r.id) ?? 0),
    [paidByReservation]
  )

  // Piso: agrupa por andar quando o cadastro tem andar preenchido.
  const floors = React.useMemo(() => {
    const list = rooms ?? []
    if (!list.some((room) => room.floor && room.floor.trim() !== '')) return [{ floor: null as string | null, rooms: list }]
    const groups = new Map<string, RoomOption[]>()
    for (const room of list) {
      const key = room.floor?.trim() || 'Sem andar'
      groups.set(key, [...(groups.get(key) ?? []), room])
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => (a === 'Sem andar' ? 1 : b === 'Sem andar' ? -1 : compareRoomNumbers(a, b)))
      .map(([floor, list]) => ({ floor, rooms: list }))
  }, [rooms])

  const reminders = React.useMemo(() => {
    const reservations = active ?? []
    const tomorrowStr = toLocalIsoDate(addDaysToDate(now, 1))
    const windowEndStr = toLocalIsoDate(addDaysToDate(now, REMINDER_WINDOW_DAYS))
    const tomorrowArrivals = reservations.filter((r) => r.status === 'confirmada' && r.check_in === tomorrowStr)
    const seen = new Set<string>()
    const birthdays: { guestId: string; name: string; daysUntil: number }[] = []
    for (const r of reservations) {
      const hostedSoon =
        r.status === 'em_andamento' || (r.status === 'confirmada' && r.check_in >= todayStr && r.check_in <= windowEndStr)
      const birthDate = r.guests?.birth_date
      if (!hostedSoon || !birthDate || seen.has(r.guest_id)) continue
      seen.add(r.guest_id)
      const daysUntil = daysUntilNextBirthday(birthDate, now)
      if (daysUntil <= REMINDER_WINDOW_DAYS) birthdays.push({ guestId: r.guest_id, name: guestLabel(r), daysUntil })
    }
    birthdays.sort((a, b) => a.daysUntil - b.daysUntil)
    return { tomorrowArrivals, birthdays }
  }, [active, now, todayStr])

  const roleCounts = React.useMemo(() => {
    const byRole = new Map<Role, number>()
    for (const r of ROLES) byRole.set(r, 0)
    let activeUsers = 0
    for (const user of userStats ?? []) {
      byRole.set(user.role, (byRole.get(user.role) ?? 0) + 1)
      if (user.active) activeUsers++
    }
    return { byRole, active: activeUsers, total: (userStats ?? []).length }
  }, [userStats])

  const selectedRoom = selectedRoomId ? roomById.get(selectedRoomId) : undefined
  const roomStay = selectedRoom ? (active ?? []).find((r) => r.room_id === selectedRoom.id && r.status === 'em_andamento') : undefined
  const roomNext = selectedRoom
    ? (active ?? [])
        .filter((r) => r.room_id === selectedRoom.id && r.status === 'confirmada')
        .sort((a, b) => a.check_in.localeCompare(b.check_in))[0]
    : undefined
  const cleaningRooms = (rooms ?? []).filter((r) => r.status === 'limpeza')
  const firstName = profile?.full_name.split(' ')[0]
  const bandCount = Number(isStaff) + Number(canSeeFinance) + Number(isAdmin)

  function movementDetail(m: Movement): React.ReactNode {
    const r = m.reservation
    const nights = nightsBetween(r.check_in, r.check_out)
    const occupant = r.occupant_name ? ` Ocupante: ${r.occupant_name}.` : ''
    if (m.kind === 'atrasado') return <span className="text-oxide">Era para chegar em {shortDate(r.check_in)}.{occupant}</span>
    if (m.kind === 'chegada') return `Chega hoje, ${nights} noite${nights !== 1 ? 's' : ''}.${occupant}`
    const balance = balanceOf(r)
    const when = r.check_out < todayStr ? `Saída era em ${shortDate(r.check_out)}.` : 'Sai hoje.'
    return (
      <>
        {when}{' '}
        {balance > 0.009 ? (
          <span className="font-semibold text-oxide">Falta receber {formatCurrency(balance)}</span>
        ) : (
          'Pagamento em dia.'
        )}
      </>
    )
  }

  return (
    <div className="page">
      <header>
        <h1 className="font-display-wide text-[30px] font-bold leading-[1.05] tracking-[-0.01em] text-pine md:text-[40px]">
          {dayTitle(now)}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {greeting(now)}
          {firstName ? `, ${firstName}` : ''}. {counts.ocupado} de {totalRooms} quartos ocupados
          {counts.limpeza > 0 ? `, ${counts.limpeza} aguardando limpeza` : ''}.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Coluna do dia */}
        <section aria-labelledby="movimento-titulo" className="min-w-0">
          {isStaff ? (
            <>
              <SectionTitle>
                <span id="movimento-titulo">Movimento de hoje</span>
              </SectionTitle>
              <div
                className="flex divide-x divide-grout border-b border-t-[3px] border-b-grout border-t-pine"
                role="group"
                aria-label="Filtrar movimento"
              >
                <FilterButton active={filter === 'tudo'} count={movements.length} onClick={() => setFilter('tudo')}>
                  Tudo
                </FilterButton>
                <FilterButton
                  active={filter === 'atrasado'}
                  count={movementCount('atrasado')}
                  tone="alert"
                  onClick={() => setFilter('atrasado')}
                >
                  Atrasados
                </FilterButton>
                <FilterButton active={filter === 'chegada'} count={movementCount('chegada')} onClick={() => setFilter('chegada')}>
                  Chegadas
                </FilterButton>
                <FilterButton active={filter === 'saida'} count={movementCount('saida')} onClick={() => setFilter('saida')}>
                  Saídas
                </FilterButton>
              </div>

              {visibleMovements.length === 0 ? (
                <p className="border-b border-grout py-6 text-sm text-muted-foreground">
                  {filter === 'tudo'
                    ? 'Nenhuma chegada ou saída para hoje. As próximas aparecem em "Próximos dias", logo abaixo.'
                    : 'Nada nesta lista agora.'}
                </p>
              ) : (
                <ul>
                  {visibleMovements.map((m) => {
                    const r = m.reservation
                    const room = roomById.get(r.room_id)
                    return (
                      <li key={`${m.kind}-${r.id}`} className="flex items-center gap-3 border-b border-grout py-3">
                        <RoomTile
                          number={r.rooms?.number ?? '?'}
                          status={room?.status ?? 'disponivel'}
                          size="chip"
                          onClick={room ? () => setSelectedRoomId(room.id) : undefined}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-2 font-semibold leading-snug">
                            <span className="truncate">{guestLabel(r)}</span>
                            <PendingBadge entity={`reservations:${r.id}`} />
                          </p>
                          <p className="text-[13px] leading-snug text-muted-foreground">{movementDetail(m)}</p>
                        </div>
                        {m.kind === 'saida' ? (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => checkout.mutate(r.id)}>
                            Fazer check-out
                          </Button>
                        ) : (
                          <Button size="sm" disabled={busy} onClick={() => checkin.mutate(r.id)}>
                            Fazer check-in
                          </Button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
              <p className="mt-3">
                <Link to="/reservas" className="text-sm font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary">
                  Ver todas as reservas
                </Link>
              </p>
            </>
          ) : (
            <>
              <SectionTitle>
                <span id="movimento-titulo">Para limpar agora</span>
              </SectionTitle>
              {cleaningRooms.length === 0 ? (
                <p className="border-y border-grout py-6 text-sm text-muted-foreground">Nenhum quarto esperando limpeza.</p>
              ) : (
                <ul className="border-t border-grout">
                  {cleaningRooms.map((room) => (
                    <li key={room.id} className="flex items-center gap-3 border-b border-grout py-3">
                      <RoomTile number={room.number} status={room.status} size="chip" onClick={() => setSelectedRoomId(room.id)} />
                      <p className="min-w-0 flex-1 font-semibold">
                        Quarto {room.number}
                        <span className="block text-[13px] font-normal text-muted-foreground">{room.room_types?.name}</span>
                      </p>
                      {canClean && (
                        <Button size="sm" disabled={busy} onClick={() => markClean.mutate(room.id)}>
                          Marcar como limpo
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {/* Piso de quartos */}
        <section aria-labelledby="piso-titulo" className="min-w-0">
          <SectionTitle
            aside={
              totalRooms > 0 && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                  {ROOM_STATUS_ORDER.filter((s) => counts[s] > 0 || s === 'ocupado' || s === 'disponivel').map((s) => (
                    <li key={s} className="flex items-center gap-1.5">
                      <RoomTile status={s} size="swatch" />
                      <span className="font-semibold text-foreground">{counts[s]}</span> {ROOM_LEGEND_LABELS[s]}
                    </li>
                  ))}
                </ul>
              )
            }
          >
            <span id="piso-titulo">Quartos</span>
          </SectionTitle>

          {loadingRooms && <p className="text-sm text-muted-foreground">Carregando quartos...</p>}
          {!loadingRooms && totalRooms === 0 && (
            <p className="border-y border-grout py-6 text-sm text-muted-foreground">
              Nenhum quarto cadastrado.{' '}
              <Link to="/quartos" className="font-semibold text-primary underline underline-offset-4">
                Cadastrar quartos
              </Link>
            </p>
          )}

          <div>
            {floors.map((group, index) => (
              <div key={group.floor ?? 'todos'}>
                {/* Entre um andar e outro, a barra de ladrilho decorado, como na barra de um piso de casa. */}
                {index > 0 && <div className="barra-ladrilho barra-fina my-4 h-[11px]" aria-hidden="true" />}
                {group.floor && (
                  <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
                    {group.floor === 'Sem andar' ? 'Sem andar cadastrado' : `Andar ${group.floor}`}
                  </p>
                )}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(3.1rem,1fr))] gap-[3px] p-[1.5px]">
                  {group.rooms.map((room) => (
                    <RoomTile
                      key={room.id}
                      number={room.number}
                      status={room.status}
                      selected={room.id === selectedRoomId}
                      onClick={() => setSelectedRoomId(room.id === selectedRoomId ? null : room.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Ficha do quarto escolhido no piso */}
          <div ref={panelRef} aria-live="polite" className="mt-4 scroll-mt-20">
            {selectedRoom ? (
              <div
                key={selectedRoom.id}
                className="border border-grout bg-card p-4 duration-200 ease-out animate-in fade-in-0 slide-in-from-top-1"
              >
                <div className="flex items-start gap-3">
                  <RoomTile number={selectedRoom.number} status={selectedRoom.status} size="chip" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-bold leading-tight">Quarto {selectedRoom.number}</h3>
                    <p className="text-[13px] text-muted-foreground">
                      {selectedRoom.room_types?.name ?? 'Sem tipo'}
                      {selectedRoom.floor ? `, andar ${selectedRoom.floor}` : ''}
                    </p>
                  </div>
                  <Badge variant={roomStatusVariant(selectedRoom.status)}>{ROOM_STATUS_LABELS[selectedRoom.status]}</Badge>
                  <button
                    type="button"
                    onClick={() => setSelectedRoomId(null)}
                    aria-label="Fechar ficha do quarto"
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <dl className="mt-3 space-y-1.5 border-t border-grout pt-3 text-sm">
                  {roomStay && (
                    <div className="flex flex-wrap justify-between gap-x-3">
                      <dt className="text-muted-foreground">Hospedado</dt>
                      <dd className="text-right font-semibold">
                        {roomStay.occupant_name || guestLabel(roomStay)}, sai {shortDate(roomStay.check_out)}
                        {isStaff && balanceOf(roomStay) > 0.009 && (
                          <span className="block font-normal text-oxide">Falta receber {formatCurrency(balanceOf(roomStay))}</span>
                        )}
                      </dd>
                    </div>
                  )}
                  {roomNext && (
                    <div className="flex flex-wrap justify-between gap-x-3">
                      <dt className="text-muted-foreground">Próxima chegada</dt>
                      <dd className="text-right font-semibold">
                        {guestLabel(roomNext)}, {shortDate(roomNext.check_in)}
                      </dd>
                    </div>
                  )}
                  {!roomStay && !roomNext && <p className="text-muted-foreground">Nenhuma reserva ativa para este quarto.</p>}
                </dl>

                <div className="mt-4 flex flex-wrap gap-2">
                  {isStaff && roomStay && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => checkout.mutate(roomStay.id)}>
                      Fazer check-out
                    </Button>
                  )}
                  {isStaff && !roomStay && roomNext && roomNext.check_in <= todayStr && (
                    <Button size="sm" disabled={busy} onClick={() => checkin.mutate(roomNext.id)}>
                      Fazer check-in
                    </Button>
                  )}
                  {canClean && selectedRoom.status === 'limpeza' && (
                    <Button size="sm" disabled={busy} onClick={() => markClean.mutate(selectedRoom.id)}>
                      Marcar como limpo
                    </Button>
                  )}
                  {isStaff && selectedRoom.status !== 'inativo' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setBooking({
                          room_id: selectedRoom.id,
                          check_in: roomStay && roomStay.check_out > todayStr ? roomStay.check_out : todayStr,
                        })
                      }
                    >
                      Nova reserva neste quarto
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" asChild>
                    <Link to={`/quartos?q=${encodeURIComponent(selectedRoom.number)}`}>Abrir em Quartos</Link>
                  </Button>
                </div>
              </div>
            ) : (
              totalRooms > 0 && (
                <p className="text-[13px] text-muted-foreground">Toque num quarto para ver quem está nele e agir dali mesmo.</p>
              )
            )}
          </div>
        </section>
      </div>

      {/* Depois do dia: o que vem, o dinheiro e a equipe. Uma faixa só, colunas separadas por rejunte. */}
      {bandCount > 0 && (
        <div
          className={cn(
            'grid grid-cols-1 gap-px border-b border-t-[3px] border-b-grout border-t-pine bg-grout',
            bandCount >= 2 && 'md:grid-cols-2',
            bandCount === 3 && 'xl:grid-cols-3 md:[&>*:last-child]:col-span-2 xl:[&>*:last-child]:col-span-1'
          )}
        >
          {isStaff && (
            <section className="space-y-4 bg-background py-5 md:px-6">
              <div>
                <h2 className="text-lg font-bold leading-tight">Próximos dias</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Chegadas de amanhã e aniversários nos próximos {REMINDER_WINDOW_DAYS} dias.
                </p>
              </div>
              {reminders.tomorrowArrivals.length === 0 && reminders.birthdays.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhuma chegada amanhã e nenhum aniversário na semana.</p>
              )}
              {reminders.tomorrowArrivals.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
                    <LogIn className="h-4 w-4 text-mint-strong" /> Chegam amanhã
                  </p>
                  <ul className="space-y-1.5">
                    {reminders.tomorrowArrivals.map((r) => (
                      <li key={r.id} className="flex items-center gap-2.5 text-sm">
                        <span className="w-8 shrink-0 font-display font-bold">{r.rooms?.number ?? '?'}</span>
                        <span className="truncate">{guestLabel(r)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {reminders.birthdays.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
                    <Cake className="h-4 w-4 text-mint-strong" /> Aniversários
                  </p>
                  <ul className="space-y-1.5">
                    {reminders.birthdays.map((b) => (
                      <li key={b.guestId} className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate">{b.name}</span>
                        <Badge variant={b.daysUntil === 0 ? 'success' : 'secondary'}>
                          {b.daysUntil === 0 ? 'Hoje' : b.daysUntil === 1 ? 'Amanhã' : `Em ${b.daysUntil} dias`}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {canSeeFinance && (
            <section className="space-y-4 bg-background py-5 md:px-6">
              <div>
                <h2 className="text-lg font-bold leading-tight">Financeiro</h2>
                <p className="mt-1 text-sm text-muted-foreground">Total acumulado desde o início do sistema.</p>
              </div>
              {revenue ? (
                <dl className="space-y-2 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-muted-foreground">Faturado</dt>
                    <dd className="font-display text-base font-bold">{formatCurrency(revenue.faturado)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-muted-foreground">Recebido</dt>
                    <dd className="font-display text-base font-bold text-mint-strong">{formatCurrency(revenue.recebido)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 border-t border-grout pt-2">
                    <dt className="text-muted-foreground">Falta receber</dt>
                    <dd className="font-display text-base font-bold">{formatCurrency(revenue.faturado - revenue.recebido)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">Calculando...</p>
              )}
              <Link
                to="/financeiro"
                className="inline-block text-sm font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary"
              >
                Abrir financeiro
              </Link>
            </section>
          )}

          {isAdmin && (
            <section className="space-y-4 bg-background py-5 md:px-6">
              <div>
                <h2 className="text-lg font-bold leading-tight">Atividade recente</h2>
                <p className="mt-1 text-sm text-muted-foreground">Últimas alterações em usuários, reservas e pagamentos.</p>
              </div>
              {auditError && <p className="text-sm text-muted-foreground">Precisa de internet para mostrar a atividade recente.</p>}
              {!auditError && (auditLog ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhuma atividade registrada ainda.</p>
              )}
              <ol className="space-y-2.5">
                {(auditLog ?? []).slice(0, 6).map((entry) => (
                  <li key={entry.id} className="text-sm leading-snug">
                    <span className="font-semibold">{entry.actor_id ? actorNames?.[entry.actor_id] ?? 'Alguém' : 'Sistema'}</span>{' '}
                    {AUDIT_ACTION_LABELS[entry.action] ?? entry.action} {AUDIT_ENTITY_LABELS[entry.entity] ?? entry.entity}
                    <span className="block text-xs text-muted-foreground">
                      {new Date(entry.created_at).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-grout pt-3 text-sm">
                <Link to="/auditoria" className="font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary">
                  Histórico completo
                </Link>
                <Link to="/usuarios" className="font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary">
                  Equipe: {roleCounts.active} de {roleCounts.total} ativos
                </Link>
              </p>
              <p className="text-xs text-muted-foreground">
                {ROLES.filter((r) => (roleCounts.byRole.get(r) ?? 0) > 0)
                  .map((r) => `${ROLE_LABELS[r]}: ${roleCounts.byRole.get(r)}`)
                  .join(', ')}
              </p>
            </section>
          )}
        </div>
      )}

      {isStaff && (
        <ReservationDialog
          guests={guests ?? []}
          rooms={rooms ?? []}
          open={booking !== null}
          onOpenChange={(next) => !next && setBooking(null)}
          defaults={booking ?? undefined}
        />
      )}
    </div>
  )
}
