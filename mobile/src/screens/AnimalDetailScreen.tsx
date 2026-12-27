import { useFocusEffect, useRoute } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { Button, Card, EmptyState, Field, StatCard } from '../components/ui';
import { spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { AnimalHistory, AnimalStatus } from '../types';

const STATUSES: AnimalStatus[] = ['active', 'sold', 'deceased', 'inactive'];

export default function AnimalDetailScreen() {
  const { theme } = useTheme();
  const route = useRoute<any>();
  const animalId = route.params?.id as number;
  const [history, setHistory] = useState<AnimalHistory | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [tag, setTag] = useState('');
  const [name, setName] = useState('');
  const [breed, setBreed] = useState('');
  const [gender, setGender] = useState<'female' | 'male'>('female');
  const [dob, setDob] = useState('');
  const [ageMonths, setAgeMonths] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [price, setPrice] = useState('');
  const [saleDate, setSaleDate] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<AnimalHistory>(`/animals/${animalId}/history`);
      setHistory(res);
      setTag(res.animal.tag_number);
      setName(res.animal.name ?? '');
      setBreed(res.animal.breed);
      setGender(res.animal.gender);
      setDob(res.animal.date_of_birth ?? '');
      setAgeMonths(res.animal.estimated_age_months !== null ? String(res.animal.estimated_age_months) : '');
      setPurchaseDate(res.animal.purchase_date ?? '');
      setPrice(res.animal.purchase_price !== null ? String(res.animal.purchase_price) : '');
      setSaleDate(res.animal.sale_date ?? '');
      setSalePrice(res.animal.sale_price != null ? String(res.animal.sale_price) : '');
      setBuyerName(res.animal.buyer_name ?? '');
      setSaleNotes(res.animal.sale_notes ?? '');
      setNotes(res.animal.notes ?? '');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load animal.');
    } finally {
      setLoading(false);
    }
  }, [animalId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const updateStatus = async (status: AnimalStatus) => {
    try {
      await api(`/animals/${animalId}`, { method: 'PUT', body: { status } });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update status.');
    }
  };

  const saveEdit = async () => {
    if (!tag.trim() || !breed.trim()) {
      setError('Tag number and breed are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api(`/animals/${animalId}`, {
        method: 'PUT',
        body: {
          tag_number: tag.trim(),
          name: name.trim() || null,
          breed: breed.trim(),
          gender,
          date_of_birth: dob.trim() || null,
          estimated_age_months: ageMonths.trim() ? parseInt(ageMonths, 10) : null,
          purchase_date: purchaseDate.trim() || null,
          purchase_price: price.trim() ? parseFloat(price) : null,
          sale_date: saleDate.trim() || null,
          sale_price: salePrice.trim() ? parseFloat(salePrice) : null,
          buyer_name: buyerName.trim() || null,
          sale_notes: saleNotes.trim() || null,
          notes: notes.trim() || null,
        },
      });
      setEditing(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update animal.');
    } finally {
      setSaving(false);
    }
  };

  const animal = history?.animal;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: 28 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      {error ? <Text style={{ color: theme.danger }}>{error}</Text> : null}

      {animal ? (
        <>
          {history.active_withdrawals && history.active_withdrawals.length > 0 ? (
            <Card style={{ borderColor: theme.warning, backgroundColor: `${theme.warning}16` }}>
              <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 14 }}>
                ⚠ Milk Withdrawal Warning Active
              </Text>
              {history.active_withdrawals.map((w) => (
                <Text key={w.id} style={{ color: theme.text, fontSize: 12, marginTop: 4 }}>
                  • {w.medicine?.name ?? 'Medicine'} — do not sell or mix milk until {w.withdrawal_ends_at}
                  {w.withdrawal_notes ? ` (${w.withdrawal_notes})` : ''}
                </Text>
              ))}
            </Card>
          ) : null}

          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.text, fontSize: 22, fontWeight: '800', flex: 1 }}>
                #{animal.tag_number} {animal.name ? `· ${animal.name}` : ''}
              </Text>
              <Pressable onPress={() => setEditing((v) => !v)} hitSlop={8}>
                <Text style={{ color: theme.accent, fontWeight: '700' }}>{editing ? 'Cancel' : 'Edit'}</Text>
              </Pressable>
            </View>
            <Text style={{ color: theme.textMuted, marginTop: 4 }}>
              {animal.breed} · {animal.gender} · Status: {animal.status}
              {animal.estimated_age_months ? ` · Age: ${animal.estimated_age_months}m` : ''}
            </Text>
            {animal.date_of_birth || animal.purchase_date ? (
              <Text style={{ color: theme.textMuted, marginTop: 2, fontSize: 12 }}>
                {animal.date_of_birth ? `DOB: ${animal.date_of_birth} ` : ''}
                {animal.purchase_date ? `· Acquired: ${animal.purchase_date}` : ''}
              </Text>
            ) : null}
            {animal.purchase_price ? (
              <Text style={{ color: theme.textMuted, marginTop: 2, fontSize: 12 }}>
                Purchase Value: Rs. {Number(animal.purchase_price).toLocaleString()}
              </Text>
            ) : null}
            {animal.notes ? <Text style={{ color: theme.textMuted, marginTop: 4, fontSize: 12 }}>{animal.notes}</Text> : null}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md }}>
              {STATUSES.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => updateStatus(s)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 12,
                    backgroundColor: animal.status === s ? theme.accent : theme.surfaceAlt,
                  }}
                >
                  <Text style={{ color: animal.status === s ? theme.onAccent : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>

          {editing ? (
            <Card>
              <Field label="Tag Number *" value={tag} onChangeText={setTag} />
              <Field label="Name" value={name} onChangeText={setName} />
              <Field label="Breed *" value={breed} onChangeText={setBreed} />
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
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Date of Birth" value={dob} onChangeText={setDob} placeholder="YYYY-MM-DD" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Age (Months)" value={ageMonths} onChangeText={setAgeMonths} keyboardType="number-pad" />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Purchase Date" value={purchaseDate} onChangeText={setPurchaseDate} placeholder="YYYY-MM-DD" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Purchase Price (Rs.)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Sale Date (if sold)" value={saleDate} onChangeText={setSaleDate} placeholder="YYYY-MM-DD" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Sale Price (Rs.)" value={salePrice} onChangeText={setSalePrice} keyboardType="decimal-pad" />
                </View>
              </View>
              <Field label="Buyer Name (if sold)" value={buyerName} onChangeText={setBuyerName} placeholder="Buyer / Mandi name" />
              <Field label="Sale Notes" value={saleNotes} onChangeText={setSaleNotes} placeholder="Sale details" />
              <Field label="Notes" value={notes} onChangeText={setNotes} />
              <Button title="Save Changes" onPress={saveEdit} loading={saving} />
            </Card>
          ) : null}

          <Card>
            <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 6 }}>Purchase & Sale Valuation</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>
              Purchase: {animal.purchase_price ? `Rs. ${Number(animal.purchase_price).toLocaleString()}` : 'Not recorded'}
              {animal.purchase_date ? ` (${animal.purchase_date})` : ''}
            </Text>
            {animal.status === 'sold' || animal.sale_price ? (
              <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '700', marginTop: 4 }}>
                Sold: {animal.sale_price ? `Rs. ${Number(animal.sale_price).toLocaleString()}` : 'Price not set'}
                {animal.buyer_name ? ` · Buyer: ${animal.buyer_name}` : ''}
                {animal.sale_date ? ` (${animal.sale_date})` : ''}
              </Text>
            ) : null}
          </Card>

          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <StatCard label="Total Recorded Milk" value={`${history.total_milk_liters} L`} />
            <StatCard label="Feed Entries" value={`${history.feed_consumptions.length}`} />
          </View>

          <Card>
            <Text style={{ color: theme.text, fontWeight: '700', marginBottom: spacing.sm }}>Recent Milk Production</Text>
            {history.milk_productions.length === 0 ? (
              <Text style={{ color: theme.textMuted }}>No milk records yet.</Text>
            ) : (
              history.milk_productions.slice(0, 10).map((m) => (
                <View key={m.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <Text style={{ color: theme.text }}>
                    {m.production_date} ({m.period})
                  </Text>
                  <Text style={{ color: theme.accent, fontWeight: '700' }}>
                    {m.quantity} {m.unit}
                  </Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={{ color: theme.text, fontWeight: '700', marginBottom: spacing.sm }}>Recent Feed Consumption</Text>
            {history.feed_consumptions.length === 0 ? (
              <Text style={{ color: theme.textMuted }}>No animal-specific feed records yet.</Text>
            ) : (
              history.feed_consumptions.slice(0, 10).map((f) => (
                <View key={f.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <Text style={{ color: theme.text }}>
                    {f.consumption_date} · {f.feed_type?.name ?? 'Feed'}
                  </Text>
                  <Text style={{ color: theme.warning, fontWeight: '700' }}>
                    {f.quantity} {f.unit}
                  </Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={{ color: theme.text, fontWeight: '700', marginBottom: spacing.sm }}>Medical & Doctor Visits</Text>
            {(history.doctor_visits?.length ?? 0) === 0 && (history.health_records?.length ?? 0) === 0 ? (
              <Text style={{ color: theme.textMuted }}>No medical or visit records yet.</Text>
            ) : (
              <>
                {history.doctor_visits?.slice(0, 5).map((v) => (
                  <View key={`v-${v.id}`} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>
                      {v.visit_date} · {v.reason}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      {v.doctor?.name ?? 'Vet'}{v.diagnosis ? ` · Dx: ${v.diagnosis}` : ''}
                    </Text>
                  </View>
                ))}
                {history.health_records?.slice(0, 5).map((h) => (
                  <View key={`h-${h.id}`} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>
                      {h.recorded_date} · {h.condition_name} ({h.status})
                    </Text>
                    {h.treatment_plan ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>{h.treatment_plan}</Text> : null}
                  </View>
                ))}
              </>
            )}
          </Card>

          <Card>
            <Text style={{ color: theme.text, fontWeight: '700', marginBottom: spacing.sm }}>Medicines & Vaccinations</Text>
            {(history.medicine_usages?.length ?? 0) === 0 && (history.vaccinations?.length ?? 0) === 0 ? (
              <Text style={{ color: theme.textMuted }}>No medicine or vaccination records yet.</Text>
            ) : (
              <>
                {history.medicine_usages?.slice(0, 5).map((u) => (
                  <View key={`u-${u.id}`} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>
                      {u.usage_date} · {u.medicine?.name ?? 'Medicine'} ({u.quantity} {u.unit})
                    </Text>
                    {u.withdrawal_ends_at ? (
                      <Text style={{ color: theme.warning, fontSize: 12 }}>Withdrawal until {u.withdrawal_ends_at}</Text>
                    ) : null}
                  </View>
                ))}
                {history.vaccinations?.slice(0, 5).map((vac) => (
                  <View key={`vac-${vac.id}`} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>
                      {vac.vaccination_date} · Vaccine: {vac.vaccine_name}
                    </Text>
                    {vac.next_due_date ? (
                      <Text style={{ color: theme.accent, fontSize: 12 }}>Next due: {vac.next_due_date}</Text>
                    ) : null}
                  </View>
                ))}
              </>
            )}
          </Card>

          <Card>
            <Text style={{ color: theme.text, fontWeight: '700', marginBottom: spacing.sm }}>Breeding & Calving History</Text>
            {(history.breeding_records?.length ?? 0) === 0 ? (
              <Text style={{ color: theme.textMuted }}>No breeding records yet.</Text>
            ) : (
              history.breeding_records?.slice(0, 5).map((b) => (
                <View key={`b-${b.id}`} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <Text style={{ color: theme.text, fontWeight: '600' }}>
                    {b.breeding_date} · {b.method.toUpperCase()} · {b.pregnancy_status.toUpperCase()}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {b.expected_calving_date ? `Expected calving: ${b.expected_calving_date}` : ''}
                    {b.actual_calving_date ? ` · Calved: ${b.actual_calving_date}` : ''}
                  </Text>
                </View>
              ))
            )}
          </Card>
        </>
      ) : (
        <EmptyState title="Loading animal..." message="Fetching profile and history." />
      )}
    </ScrollView>
  );
}
