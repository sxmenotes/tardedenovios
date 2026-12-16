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
