import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';
import type { CryptoStatus } from '../hooks/useConversationCrypto';

interface SecurityBannerProps {
  status: Extract<CryptoStatus, 'peer-key-missing' | 'peer-key-changed' | 'my-key-changed'>;
  peerName: string | null;
  peerFingerprint: string | null;
  onConfirm: () => void;
}

/**
 * Bannière de sécurité affichée au-dessus de la conversation :
 * - clé du correspondant absente : « Sécurisation de la conversation… »
 *   (l'envoi est bloqué tant que la clé de session n'est pas publiée) ;
 * - fingerprint changé : jamais silencieux, confirmation explicite requise ;
 * - clé du compte changée côté serveur (autre appareil) : confirmation avant
 *   de republier la clé locale.
 */
export function SecurityBanner({ status, peerName, peerFingerprint, onConfirm }: SecurityBannerProps) {
  if (status === 'peer-key-missing') {
    return (
      <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: alpha(colors.info, 0.12) }]}>
        <Icon name="ShieldCheck" size={16} color={colors.info} />
        <AppText variant="caption" weight="600" style={{ color: colors.info, flex: 1 }}>
          Sécurisation de la conversation…
        </AppText>
      </View>
    );
  }

  if (status === 'peer-key-changed') {
    return (
      <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: alpha(colors.warning, 0.12) }]}>
        <Icon name="ShieldAlert" size={16} color={colors.warning} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="caption" weight="700" style={{ color: colors.warning }}>
            Clé de sécurité modifiée{peerName ? ` — ${peerName}` : ''}
          </AppText>
          {peerFingerprint ? (
            <AppText variant="caption" muted numberOfLines={2}>
              Nouvelle empreinte : {peerFingerprint}
            </AppText>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Vérifier la nouvelle clé de sécurité"
          onPress={onConfirm}
          style={styles.actionBtn}
        >
          <AppText variant="caption" weight="700" style={{ color: colors.surface }}>
            J’ai vérifié
          </AppText>
        </Pressable>
      </View>
    );
  }

  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: alpha(colors.warning, 0.12) }]}>
      <Icon name="Smartphone" size={16} color={colors.warning} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" weight="700" style={{ color: colors.warning }}>
          Nouvel appareil détecté sur votre compte
        </AppText>
        <AppText variant="caption" muted>
          Une autre clé a été publiée. Republiez la clé de cet appareil pour continuer (l’historique chiffré de
          l’ancien appareil ne sera plus accessible).
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Republier la clé de cet appareil"
        onPress={onConfirm}
        style={styles.actionBtn}
      >
        <AppText variant="caption" weight="700" style={{ color: colors.surface }}>
          Republier
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  actionBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
});
