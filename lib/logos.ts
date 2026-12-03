// Logos for the header. The images are from Icons8 (https://icons8.com) and live in public/.
export const logos = [
  { id: 'origami', name: 'Origami', style: 'Classic', src: '/icons8-origami.svg' },
  { id: 'watercolor-owl', name: 'Owl', style: 'Watercolor', src: '/logos/watercolor-owl.png' },
  {
    id: 'watercolor-stork',
    name: 'Flying Stork',
    style: 'Watercolor',
    src: '/logos/watercolor-stork.png',
  },
  {
    id: 'watercolor-pelican',
    name: 'Pelican',
    style: 'Watercolor',
    src: '/logos/watercolor-pelican.png',
  },
  {
    id: 'watercolor-falcon',
    name: 'Falcon',
    style: 'Watercolor',
    src: '/logos/watercolor-falcon.png',
  },
  {
    id: 'watercolor-unicorn',
    name: 'Unicorn',
    style: 'Watercolor',
    src: '/logos/watercolor-unicorn.png',
  },
  {
    id: 'watercolor-dragon',
    name: 'Dragon',
    style: 'Watercolor',
    src: '/logos/watercolor-dragon.png',
  },
  { id: 'neon-owl', name: 'Owl', style: 'Neon', src: '/logos/neon-owl.png' },
  { id: 'neon-pelican', name: 'Pelican', style: 'Neon', src: '/logos/neon-pelican.png' },
  { id: 'neon-flamingo', name: 'Flamingo', style: 'Neon', src: '/logos/neon-flamingo.png' },
  { id: 'neon-origami', name: 'Origami', style: 'Neon', src: '/logos/neon-origami.png' },
  { id: 'neon-unicorn', name: 'Unicorn', style: 'Neon', src: '/logos/neon-unicorn.png' },
  { id: 'neon-pegasus', name: 'Pegasus', style: 'Neon', src: '/logos/neon-pegasus.png' },
  { id: 'neon-dragon', name: 'Dragon', style: 'Neon', src: '/logos/neon-dragon.png' },
] as const

export type Logo = (typeof logos)[number]
export type LogoId = Logo['id']

export const defaultLogoId: LogoId = 'origami'

export function isLogoId(value: unknown): value is LogoId {
  return logos.some((logo) => logo.id === value)
}

export function getLogoById(id: LogoId): Logo {
  return logos.find((logo) => logo.id === id) ?? logos[0]
}
