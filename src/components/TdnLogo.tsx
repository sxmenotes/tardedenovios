import { cn } from '@/lib/cn';

interface TdnLogoProps {
  tone?: 'dark' | 'light';
  className?: string;
}

export function TdnLogo({ tone = 'dark', className }: TdnLogoProps) {
  return (
    <img
      src="/logo-tdn.png"
      alt="Tardes de Novios · Vive la experiencia"
      className={cn(
        'block select-none object-contain transition-[filter] duration-500',
        tone === 'light' && 'brightness-0 invert',
        className,
      )}
    />
  );
}
