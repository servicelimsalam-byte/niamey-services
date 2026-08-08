import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors } from '../theme/tokens';

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Étape ${current + 1} sur ${steps.length} : ${steps[current]}`}
      style={styles.row}
    >
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <View key={label} style={styles.step}>
            <View style={styles.dotRow}>
              <View style={[styles.dot, done && styles.dotDone, active && styles.dotActive]}>
                {done ? (
                  <Icon name="Check" size={12} color={colors.surface} />
                ) : (
                  <AppText
                    variant="caption"
                    weight="800"
                    style={{ color: active ? colors.surface : colors.muted }}
                  >
                    {i + 1}
                  </AppText>
                )}
              </View>
              {i < steps.length - 1 ? (
                <View style={[styles.line, done && styles.lineDone]} />
              ) : null}
            </View>
            <AppText
              variant="caption"
              weight={active ? '700' : '500'}
              numberOfLines={1}
              style={{ color: active ? colors.text : colors.muted }}
            >
              {label}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  step: { flex: 1, alignItems: 'center', gap: 4 },
  dotRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: colors.success, borderColor: colors.success },
  dotActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  line: { flex: 1, height: 2, backgroundColor: colors.line, marginHorizontal: 4 },
  lineDone: { backgroundColor: colors.success },
});
