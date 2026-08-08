import type React from 'react';
import type { LucideProps } from 'lucide-react-native';
import * as Icons from 'lucide-react-native';
import { colors } from '../theme/tokens';
export type IconName = keyof typeof Icons;
export function Icon({ name, size = 22, color = colors.text, ...props }: LucideProps & { name: IconName }) {
  // eslint-disable-next-line import/namespace -- lookup dynamique sur les exports nommés de lucide-react-native
  const Component = Icons[name] as React.ComponentType<LucideProps> | undefined;
  if (!Component) return null;
  return <Component size={size} color={color} strokeWidth={2} {...props} />;
}
