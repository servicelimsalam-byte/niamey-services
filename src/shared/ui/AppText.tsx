import { Text, type TextProps } from 'react-native';
import {
  colors,
  lineHeights,
  letterSpacing,
  typography,
} from '../theme/tokens';

export type TextVariant = 'display' | 'title' | 'h2' | 'h3' | 'body' | 'label' | 'small' | 'caption';
export type TextWeight = '400' | '500' | '600' | '700' | '800';

export function AppText({
  variant = 'body',
  muted = false,
  weight,
  style,
  ...props
}: TextProps & { variant?: TextVariant; muted?: boolean; weight?: TextWeight }) {
  return (
    <Text
      {...props}
      style={[
        {
          fontSize: typography[variant],
          lineHeight: lineHeights[variant],
          letterSpacing: variant === 'caption' ? letterSpacing.caption : letterSpacing.normal,
          color: muted ? colors.muted : colors.text,
        },
        weight ? { fontWeight: weight } : null,
        style,
      ]}
    />
  );
}
