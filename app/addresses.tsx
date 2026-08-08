import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useAddresses, useCreateAddress, useDeleteAddress } from '@/features/addresses/address.hooks';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, spacing } from '@/shared/theme/tokens';

export default function Addresses() {
  const { data, isLoading, isError, error, refetch } = useAddresses();
  const create = useCreateAddress();
  const remove = useDeleteAddress();

  const [label, setLabel] = useState('');
  const [text, setText] = useState('');
  const [formError, setFormError] = useState('');

  function addAddress() {
    setFormError('');
    if (!label.trim() || !text.trim()) {
      setFormError('Le nom et l’adresse sont obligatoires.');
      return;
    }
    create.mutate(
      { label: label.trim(), address_text: text.trim() },
      {
        onSuccess: () => {
          setLabel('');
          setText('');
        },
        onError: (e) => setFormError(getErrorMessage(e)),
      },
    );
  }

  function onDelete(id: string) {
    Alert.alert('Supprimer l’adresse', 'Voulez-vous vraiment supprimer cette adresse ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => remove.mutate(id) },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader title="Adresses" subtitle="Vos adresses enregistrées" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState
          icon="MapPin"
          title="Aucune adresse"
          subtitle="Enregistrez vos adresses fréquentes pour gagner du temps."
        />
      ) : null}

      {(data ?? []).map((a) => (
        <Card key={a.id} style={styles.addressCard}>
          <View style={styles.addressIcon}>
            <Icon name="MapPin" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>{a.label}</AppText>
            <AppText variant="small" muted>{a.address_text}</AppText>
          </View>
          <Button title="" icon="Trash2" variant="ghost" onPress={() => onDelete(a.id)} />
        </Card>
      ))}

      <View style={styles.form}>
        <AppText variant="h3" style={{ fontWeight: '700' }}>Nouvelle adresse</AppText>
        <Field
          label="Nom"
          value={label}
          onChangeText={setLabel}
          placeholder="Maison, Bureau…"
          accessibilityLabel="Nom de l'adresse"
        />
        <Field
          label="Adresse"
          value={text}
          onChangeText={setText}
          placeholder="Quartier, rue, repère…"
          error={formError}
          accessibilityLabel="Adresse"
        />
        <Button
          title="Enregistrer"
          icon="Plus"
          loading={create.isPending}
          onPress={addAddress}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  addressCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  addressIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: { gap: spacing.md },
});
