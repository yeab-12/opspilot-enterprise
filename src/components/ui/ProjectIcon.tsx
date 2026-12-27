import {
  Cpu,
  Globe,
  GraduationCap,
  Layers,
  Leaf,
  Rocket,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Project } from '../../domain/types';

interface ProjectIconProps {
  iconKey: Project['iconKey'];
  accent: Project['accent'];
  size?: 'sm' | 'md' | 'lg';
}

const ACCENT_CLASSES: Record<Project['accent'], string> = {
  purple: 'bg-gradient-to-br from-[#7C6FF0] to-[#635BFF] text-white',
  green: 'bg-gradient-to-br from-emerald-400 to-emerald-600 text-white',
  orange: 'bg-gradient-to-br from-amber-400 to-orange-500 text-white',
  blue: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white',
};

const SIZE_CLASSES = {
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
};

export function ProjectIcon({ iconKey, accent, size = 'md' }: ProjectIconProps) {
  const Icon = {
    rocket: Rocket,
    leaf: Leaf,
    cart: ShoppingCart,
    cap: GraduationCap,
    shield: ShieldCheck,
    layers: Layers,
    globe: Globe,
    cpu: Cpu,
  }[iconKey];

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center shrink-0 shadow-sm',
        ACCENT_CLASSES[accent],
        SIZE_CLASSES[size]
      )}
    >
      <Icon className={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} />
    </span>
  );
}
