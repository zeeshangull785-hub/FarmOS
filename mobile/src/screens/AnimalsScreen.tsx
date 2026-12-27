import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { Button, Card, EmptyState, Field } from '../components/ui';
import { spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { Animal, AnimalStatus, Paginated } from '../types';

const STATUSES: ('all' | AnimalStatus)[] = ['all', 'active', 'sold', 'deceased', 'inactive'];

export default function AnimalsScreen() {
  const { theme } = useTheme();
  const nav = useNavigation<any>();
  const [items, setItems] = useState<Animal[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | AnimalStatus>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [tag, setTag] = useState('');
  const [name, setName] = useState('');
  const [breed, setBreed] = useState('');
  const [gender, setGender] = useState<'female' | 'male'>('female');
  const [dob, setDob] = useState('');
  const [ageMonths, setAgeMonths] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (status !== 'all') params.set('status', status);
      const res = await api<Paginated<Animal>>(`/animals?${params.toString()}`);
      setItems(res.items);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load animals.');
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const createAnimal = async () => {
    if (!tag.trim() || !breed.trim()) {
      setError('Tag number and breed are required.');
      return;
    }
    const age = ageMonths.trim() ? parseInt(ageMonths, 10) : undefined;
    const price = purchasePrice.trim() ? parseFloat(purchasePrice) : undefined;
    setSaving(true);
    setError(null);
    try {
      await api('/animals', {
        method: 'POST',
        body: {
          tag_number: tag.trim(),
          name: name.trim() || null,
          breed: breed.trim(),
          gender,
          date_of_birth: dob.trim() || null,
          estimated_age_months: age !== undefined && !isNaN(age) ? age : null,
          purchase_date: purchaseDate.trim() || null,
          purchase_price: price !== undefined && !isNaN(price) ? price : null,
          notes: notes.trim() || null,
        },
      });
      setTag('');
      setName('');
      setBreed('');
      setDob('');
      setAgeMonths('');
      setPurchaseDate('');
      setPurchasePrice('');
      setNotes('');
      setShowForm(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create animal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: 12, paddingBottom: 36 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Tag, name or breed..." />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {STATUSES.map((s) => (
          <Pressable
            key={s}
            onPress={() => setStatus(s)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 16,
              backgroundColor: status === s ? theme.accent : theme.surface,
              borderWidth: 1,
              borderColor: status === s ? theme.accent : theme.border,
            }}
          >
            <Text style={{ color: status === s ? theme.onAccent : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>{s}</Text>
          </Pressable>
        ))}
      </View>

      {error ? <Text style={{ color: theme.danger }}>{error}</Text> : null}

      <Button
        title={showForm ? 'Cancel' : '+ Add Animal'}
        onPress={() => {
          setError(null);
          setShowForm((v) => !v);
        }}
        variant={showForm ? 'ghost' : 'primary'}
      />

      {showForm ? (
        <Card>
            <Field label="Tag Number *" value={tag} onChangeText={setTag} placeholder="e.g. C001" />
            <Field label="Name (optional)" value={name} onChangeText={setName} placeholder="e.g. Gauri" />
            <Field label="Breed *" value={breed} onChangeText={setBreed} placeholder="e.g. Sahiwal, Holstein" />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Date of Birth" value={dob} onChangeText={setDob} placeholder="YYYY-MM-DD" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Age (Months)" value={ageMonths} onChangeText={setAgeMonths} keyboardType="number-pad" placeholder="e.g. 36" />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Purchase Date" value={purchaseDate} onChangeText={setPurchaseDate} placeholder="YYYY-MM-DD" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Purchase Price (Rs.)" value={purchasePrice} onChangeText={setPurchasePrice} keyboardType="decimal-pad" placeholder="e.g. 250000" />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}>
              {(['female', 'male'] as const).map((g) => (
                <Pressable
                  key={g}
                  onPress={() => setGender(g)}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 10,
                    alignItems: 'center',
                    backgroundColor: gender === g ? theme.primary : theme.surfaceAlt,
                  }}
                >
                  <Text style={{ color: gender === g ? '#fff' : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>{g}</Text>
                </Pressable>
              ))}
            </View>
            <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Identification / remarks" />
            <Button title="Save Animal" onPress={createAnimal} loading={saving} />
        </Card>
      ) : null}

      {items.length === 0 ? (
        <EmptyState title="No animals found" message="Add your first animal to start tracking." />
      ) : (
        items.map((item) => (
          <Pressable key={item.id} onPress={() => nav.navigate('AnimalDetail', { id: item.id })}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>
                  #{item.tag_number} {item.name ? `· ${item.name}` : ''}
                </Text>
                <Text style={{ color: item.status === 'active' ? theme.accent : theme.textMuted, fontWeight: '700', textTransform: 'capitalize' }}>
                  {item.status}
                </Text>
              </View>
              <Text style={{ color: theme.textMuted, marginTop: 4 }}>
                {item.breed} · {item.gender}
                {item.estimated_age_months ? ` · ${item.estimated_age_months}m` : ''}
                {item.purchase_price ? ` · Rs. ${Number(item.purchase_price).toLocaleString()}` : ''}
              </Text>
            </Card>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}
