/** Icône de chaque espèce. */
import { Bird, Feather, PawPrint, PiggyBank, Rabbit } from 'lucide-react'
const I: Record<string, typeof Bird> = { hen: Bird, rooster: Bird, quail: Feather, rabbit: Rabbit, pig: PiggyBank }
export const SpeciesIcon = ({ k, size = 22 }: { k?: string; size?: number }) => {
  const X = I[k ?? ''] ?? PawPrint
  return <X size={size} />
}
