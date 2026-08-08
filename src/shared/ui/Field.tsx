import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { colors, radius, spacing } from '../theme/tokens';

export function Field({
  label,
  error,
  helper,
  leftIcon,
  rightIcon,
  onRightIconPress,
  disabled,
  ...props
}: {
  label: string;
  error?: string;
  helper?: string;
  leftIcon?: IconName;
  rightIcon?: IconName;
  onRightIconPress?: () => void;
  disabled?: boolean;
} & React.ComponentProps<typeof TextInput>) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.line;

  return (
    <View style={styles.wrap}>
      <AppText
        variant="label"
        weight="600"
        style={{ color: error ? colors.danger : colors.text }}
      >
        {label}
      </AppText>
      <View
        style={[
          styles.inputWrap,
          { borderColor },
          focused && { borderWidth: 1.5, borderColor: colors.primary },
          error && { borderWidth: 1.5, borderColor: colors.danger },
          disabled && { backgroundColor: colors.canvas, opacity: 0.7 },
        ]}
      >
        {leftIcon ? (
          <Icon name={leftIcon} size={18} color={focused ? colors.primary : colors.muted} />
        ) : null}
        <TextInput
          {...props}
          editable={!disabled}
          placeholderTextColor={colors.muted}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[styles.input, props.multiline && styles.multiline, props.style]}
        />
        {rightIcon && onRightIconPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={props.accessibilityLabel ? `${props.accessibilityLabel} (afficher/masquer)` : 'Action du champ'}
            onPress={onRightIconPress}
            hitSlop={10}
          >
            <Icon name={rightIcon} size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" style={{ color: colors.danger }}>
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="caption" muted>
          {helper}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.md - 4,
    color: colors.text,
    fontSize: 16,
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
});
