import * as React from 'react'

import simboloUrl from '@/assets/brand/millenium-simbolo.png'
import wordmarkUrl from '@/assets/brand/millenium-wordmark-branco.png'

// Um pedaço de piso de ladrilho hidráulico, o mesmo desenho do quadro de quartos do painel.
// A cada poucos ladrilhos entra um verde (ocupado), como num piso de casa com ladrilhos alternados.
const FLOOR_TILES = Array.from({ length: 36 }, (_, i) => ((i % 9) + Math.floor(i / 9)) % 4 === 0)

function TileFloor({ className }: { className?: string }) {
  return (
    <div className={className} aria-hidden="true">
      <div className="barra-ladrilho h-[22px] border-y-[3px] border-mint" />
      <div className="grid grid-cols-[repeat(9,72px)] gap-[3px] bg-pine-soft p-[3px]">
        {FLOOR_TILES.map((green, i) => (
          <span key={i} className={green ? 'ladrilho-ocupado aspect-square' : 'ladrilho-disponivel aspect-square'} />
        ))}
      </div>
    </div>
  )
}
/** Moldura das telas públicas (login, configuração inicial, definir senha). */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col overflow-hidden bg-pine p-12 text-white lg:flex">
        <div className="barra-ladrilho absolute inset-x-0 top-0 h-[22px] border-b-[3px] border-mint" aria-hidden="true" />
        <img src={wordmarkUrl} alt="Millenium Hotel" className="relative z-10 mt-4 h-10 w-auto self-start" />
        <div className="relative z-10 mt-20 max-w-sm">
          <p className="font-display-wide text-[34px] font-bold leading-[1.12]">
            Reservas, quartos e financeiro do hotel no mesmo painel.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-white/75">Acesso restrito à equipe do Millenium Hotel.</p>
        </div>
        <TileFloor className="pointer-events-none absolute -bottom-[52px] left-0 w-[700px]" />
      </aside>

      <main className="flex items-center justify-center px-6 py-12 md:px-12">
        <div className="w-full max-w-sm">
          <img src={simboloUrl} alt="Millenium Hotel" className="mb-10 h-12 w-12 lg:hidden" />
          {children}
        </div>
      </main>
    </div>
  )
}

export function AuthHeading({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="font-display-wide text-[34px] font-bold leading-tight text-pine">{title}</h1>
      {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>}
    </div>
  )
}
