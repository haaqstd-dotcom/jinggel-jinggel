import { Skull, Sparkles as Flower, type LucideProps } from 'lucide-react';

// Hiasan yang berubah jadi tengkorak di mode gelap.
export function Sparkles({ className = '', ...props }: LucideProps) {
  return (
    <>
      <Flower {...props} className={`deco-flower ${className}`} />
      <Skull {...props} className={`deco-skull ${className}`} />
    </>
  );
}
