import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'

import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-[3px] border px-2 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        // Positivo/ativo (menta de cimento)
        default: 'border-transparent bg-status-free/25 text-mint-strong',
        // Neutro
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        destructive: 'border-transparent bg-oxide/12 text-oxide',
        outline: 'border-input bg-transparent text-muted-foreground',
        // Variantes de situação (ver src/lib/status.ts)
        success: 'border-transparent bg-status-free/25 text-mint-strong',
        info: 'border-transparent bg-status-confirmed/12 text-status-confirmed',
        warning: 'border-transparent bg-ochre/20 text-[hsl(35_75%_27%)]',
        solid: 'border-transparent bg-pine text-primary-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
