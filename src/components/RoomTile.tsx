import { cn } from '@/lib/utils'
import { ROOM_STATUS_LABELS, type RoomStatus } from '@/types/room'

/** Classe do desenho de cada situação (definidas em index.css). */
const LADRILHO_CLASS: Record<RoomStatus, string> = {
  disponivel: 'ladrilho-disponivel',
  ocupado: 'ladrilho-ocupado',
  limpeza: 'ladrilho-limpeza',
  manutencao: 'ladrilho-manutencao',
  inativo: 'ladrilho-inativo',
}

interface RoomTileProps {
  number?: string
  status: RoomStatus
  /** board: piso do painel; chip: ao lado de um nome em lista; swatch: legenda, sem número. */
  size?: 'board' | 'chip' | 'swatch'
  selected?: boolean
  onClick?: () => void
  className?: string
}

/**
 * Um ladrilho hidráulico: o desenho diz a situação do quarto (não só a cor) e o número
 * fica numa plaquinha clara no meio, legível em qualquer desenho.
 */
export function RoomTile({ number, status, size = 'board', selected, onClick, className }: RoomTileProps) {
  const label = number ? `Quarto ${number}, ${ROOM_STATUS_LABELS[status].toLowerCase()}` : ROOM_STATUS_LABELS[status]
  const base = cn(
    'relative grid shrink-0 place-items-center',
    LADRILHO_CLASS[status],
    // O rejunte sai de cada ladrilho (1,5 px de cada lado do vão de 3 px), não do fundo da grade.
    size === 'board' && 'aspect-square w-full min-w-0 shadow-[0_0_0_1.5px_hsl(var(--grout))]',
    size === 'chip' && 'h-10 w-10',
    size === 'swatch' && 'h-4 w-4',
    className
  )

  const plate = number && size !== 'swatch' && (
    <span
      className={cn(
        'bg-card px-1 font-display font-bold leading-none text-foreground',
        size === 'board' ? 'py-[3px] text-[15px]' : 'py-0.5 text-[13px]'
      )}
    >
      {number}
    </span>
  )

  if (!onClick) {
    return (
      <span className={base} role={size === 'swatch' ? undefined : 'img'} aria-label={size === 'swatch' ? undefined : label} aria-hidden={size === 'swatch' || undefined}>
        {plate}
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={selected}
      title={label}
      className={cn(
        base,
        'transition-[filter,transform] duration-150 hover:brightness-[0.93] focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected && 'z-10 outline outline-[3px] outline-offset-[-3px] outline-foreground'
      )}
    >
      {plate}
    </button>
  )
}
