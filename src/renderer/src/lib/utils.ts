import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * `cn` is the standard shadcn-style class-merger:
 *   cn('px-2', condition && 'bg-red', className)
 * clsx handles conditionals; twMerge resolves Tailwind conflicts so the
 * last class always wins.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
