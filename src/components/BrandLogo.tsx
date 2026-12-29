import { cn } from '@/lib/cn';

export type BrandLogoVariant = 'original' | 'black' | 'white';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: BrandLogoVariant;
  className?: string;
}

const LOGO_SRC: Record<BrandLogoVariant, string> = {
  original: '/logo.png',
  black: '/logo-black.png',
  white: '/logo-white.png',
};

const CIMMA_SRC: Record<'black' | 'white', string> = {
  black: '/logo-cimma-black.png',
  white: '/logo-cimma-white.png',
};

export function BrandLogo({
  size = 'md',
  variant = 'original',
  className,
}: BrandLogoProps) {
  const dims =
    size === 'sm'
      ? 'w-22'
      : size === 'lg'
        ? 'w-38'
        : 'w-28';

  return (
    <img
      src={LOGO_SRC[variant]}
      alt="Red de Proveedores del Maule"
      className={cn('block h-auto shrink-0 select-none object-contain', dims, className)}
    />
  );
}

interface OrganizerLogosProps {
  variant?: 'black' | 'white';
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

/** Renders both organizing marks side-by-side with CIMMA always first. */
export function OrganizerLogos({
  variant = 'black',
  size = 'sm',
  className,
}: OrganizerLogosProps) {
  const cimmaDims =
    size === 'xs'
      ? 'h-7 w-auto'
      : size === 'md'
        ? 'h-12 w-auto'
        : 'h-9 w-auto';

  const redDims =
    size === 'xs'
      ? 'h-7 w-auto'
      : size === 'md'
        ? 'h-11 w-auto'
        : 'h-9 w-auto';

  const dividerColor =
    variant === 'white' ? 'bg-[#e5cba0]/35' : 'bg-[#cbb78e]';

  return (
    <div className={cn('inline-flex items-center gap-3 select-none', className)}>
      <img
        src={CIMMA_SRC[variant]}
        alt="CIMMA · Arte, Visión, Transformación"
        className={cn('block shrink-0 object-contain', cimmaDims)}
      />
      <span aria-hidden="true" className={cn('h-6 w-px shrink-0', dividerColor)} />
      <img
        src={LOGO_SRC[variant]}
        alt="Red de Proveedores del Maule"
        className={cn('block shrink-0 object-contain', redDims)}
      />
    </div>
  );
}
