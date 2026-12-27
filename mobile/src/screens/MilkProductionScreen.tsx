import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, Image } from 'react-native';
import { api, ApiError } from '../api/client';
import { Button, Card, EmptyState, Field, StatCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { Animal, MedicineUsage, MilkProduction, Paginated } from '../types';

const MILK_CAN_3D = require('../../assets/3d/milk_can_3d.jpg');

type RangeKey = 'today' | '7d' | '30d';
type PeriodFilter = 'all' | 'morning' | 'evening' | 'other';

export default function MilkProductionScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const [range, setRange] = useState<RangeKey>('today');
  const [filterAnimalId, setFilterAnimalId] = useState<number | null>(null);
  const [filterPeriod, setFilterPeriod] = useState<PeriodFilter>('all');
  const [items, setItems] = useState<MilkProduction[]>([]);
  const [totalQty, setTotalQty] = useState<number>(0);
  const [withdrawals, setWithdrawals] = useState<MedicineUsage[]>([]);
  const [withdrawalAlert, setWithdrawalAlert] = useState<string | null>(null);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const [animalId, setAnimalId] = useState<number | null>(null);
  const [productionDate, setProductionDate] = useState(today);
  const [period, setPeriod] = useState<'morning' | 'evening' | 'other'>('morning');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'L' | 'kg'>('L');
  const [notes, setNotes] = useState('');
  const [editReason, setEditReason] = useState('');
  const [needsApproval, setNeedsApproval] = useState(false);
  const [approvalNotice, setApprovalNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const getFromDate = (r: RangeKey) => {
    const d = new Date();
    if (r === '7d') d.setDate(d.getDate() - 6);
    if (r === '30d') d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = getFromDate(range);
      const q = new URLSearchParams({ from, to: today });
      if (filterAnimalId) q.set('animal_id', String(filterAnimalId));
      if (filterPeriod !== 'all') q.set('period', filterPeriod);

      const [prod, anim] = await Promise.all([
        api<Paginated<MilkProduction, { total_quantity: number; active_withdrawals?: MedicineUsage[] }>>(`/milk-productions?${q.toString()}`),
        api<Paginated<Animal>>('/animals?status=active&per_page=100'),
      ]);
      setItems(prod.items);
      setTotalQty(prod.summary?.total_quantity ?? 0);
      setWithdrawals(prod.summary?.active_withdrawals ?? []);
      setAnimals(anim.items);
      setAnimalId((prev) => {
        if (prev && anim.items.some((a) => a.id === prev)) return prev;
        return anim.items.length > 0 ? anim.items[0].id : null;
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load milk records.');
    } finally {
      setLoading(false);
    }
  }, [range, today, filterAnimalId, filterPeriod]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const startEdit = (m: MilkProduction) => {
    setEditingId(m.id);
    setProductionDate(m.production_date);
    setPeriod(m.period);
    setQuantity(String(parseFloat(m.quantity)));
    setUnit(m.unit === 'kg' ? 'kg' : 'L');
    setNotes(m.notes ?? '');
    setShowForm(true);
    setError(null);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setProductionDate(today);
    setQuantity('');
    setNotes('');
    setEditReason('');
    setNeedsApproval(false);
    setApprovalNotice(null);
    setError(null);
  };

  const requestEditPermission = async () => {
    if (!editingId) return;
    if (editReason.trim().length < 5) {
      setError('Please enter why this entry was mistaken (at least 5 characters).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api('/edit-requests', {
        method: 'POST',
        body: {
          module: 'milk_productions',
          record_id: editingId,
          reason: editReason.trim(),
        },
      });
      setNeedsApproval(false);
      setApprovalNotice('Edit request sent to Admin! Once Admin approves, submit your correction with the reason.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to send edit request.');
    } finally {
      setSaving(false);
    }
  };

  const saveRecord = async () => {
    const qty = parseFloat(quantity);
    if (isNaN(qty) || qty <= 0) {
      setError('Enter a valid milk quantity greater than 0.');
      return;
    }
    if (!editingId && !animalId) {
      setError('Please select an animal first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await api(`/milk-productions/${editingId}`, {
          method: 'PUT',
          body: {
            production_date: productionDate.trim() || today,
            period,
            quantity: qty,
            unit,
            notes: notes.trim() || null,
            edit_reason: editReason.trim() || undefined,
          },
        });
      } else {
        const res = await api<MilkProduction & { withdrawal_warning?: { message: string } | null }>('/milk-productions', {
          method: 'POST',
          body: {
            animal_id: animalId,
            production_date: productionDate.trim() || today,
            period,
            quantity: qty,
            unit,
            notes: notes.trim() || null,
          },
        });
        setWithdrawalAlert(res.withdrawal_warning?.message ?? null);
      }
      closeForm();
      load();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EDIT_APPROVAL_REQUIRED') {
        setNeedsApproval(true);
      }
      setError(e instanceof ApiError ? e.message : 'Failed to save milk record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: 10, paddingBottom: 36 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      {withdrawalAlert ? (
        <Card style={{ borderColor: theme.warning, backgroundColor: `${theme.warning}16` }}>
          <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 13 }}>⚠ {withdrawalAlert}</Text>
        </Card>
      ) : null}

      {withdrawals.length > 0 ? (
        <Card style={{ borderColor: theme.warning, backgroundColor: `${theme.warning}16` }}>
          <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 13 }}>
            ⚠ Milk Withdrawal Active ({withdrawals.length} animal{withdrawals.length > 1 ? 's' : ''})
          </Text>
          {withdrawals.slice(0, 3).map((w) => (
            <Text key={w.id} style={{ color: theme.text, fontSize: 12, marginTop: 3 }}>
              • #{w.animal?.tag_number} ({w.medicine?.name}) — hold milk until {w.withdrawal_ends_at}
            </Text>
          ))}
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([
          { key: 'today', label: 'Today' },
          { key: '7d', label: '7 Days' },
          { key: '30d', label: '30 Days' },
        ] as { key: RangeKey; label: string }[]).map((r) => (
          <Pressable
            key={r.key}
            onPress={() => setRange(r.key)}
            style={[s.pill, { backgroundColor: range === r.key ? theme.accent : theme.surface, borderColor: range === r.key ? theme.accent : theme.border }]}
          >
            <Text style={{ color: range === r.key ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 13 }}>{r.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Period filter matching MilkProductionController::index (?period=) */}
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
        {(['all', 'morning', 'evening', 'other'] as PeriodFilter[]).map((pf) => (
          <Pressable
            key={pf}
            onPress={() => setFilterPeriod(pf)}
            style={[
              s.filterChip,
              { flex: 1, alignItems: 'center', backgroundColor: filterPeriod === pf ? theme.primary : theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={{ color: filterPeriod === pf ? '#fff' : theme.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' }}>
              {pf}
            </Text>
          </Pressable>
        ))}
      </View>

      {animals.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 36, marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable
              onPress={() => setFilterAnimalId(null)}
              style={[s.filterChip, { backgroundColor: filterAnimalId === null ? theme.primary : theme.surface, borderColor: theme.border }]}
            >
              <Text style={{ color: filterAnimalId === null ? '#fff' : theme.textMuted, fontSize: 12, fontWeight: '600' }}>All Animals</Text>
            </Pressable>
            {animals.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => setFilterAnimalId(a.id)}
                style={[s.filterChip, { backgroundColor: filterAnimalId === a.id ? theme.primary : theme.surface, borderColor: theme.border }]}
              >
                <Text style={{ color: filterAnimalId === a.id ? '#fff' : theme.textMuted, fontSize: 12, fontWeight: '600' }}>#{a.tag_number}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      ) : null}

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: spacing.md, padding: 16 }}>
        <Image
          source={MILK_CAN_3D}
          style={{ width: 74, height: 74, borderRadius: 18, borderWidth: 1.5, borderColor: 'rgba(56, 189, 248, 0.45)' }}
        />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700' }}>
            {range === 'today' ? "Today's Milk" : range === '7d' ? 'Last 7 Days Milk' : 'Last 30 Days Milk'}
          </Text>
          <Text style={{ color: theme.text, fontSize: 30, fontWeight: '900', marginTop: 2 }}>{totalQty} L</Text>
          <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
            {items.length} record{items.length === 1 ? '' : 's'} logged
          </Text>
        </View>
      </Card>

      {error ? (
        <Card style={{ borderColor: theme.danger, marginBottom: spacing.sm, paddingVertical: 10 }}>
          <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text>
        </Card>
      ) : null}

      <Button
        title={showForm ? 'Cancel' : '+ Add Milk Record'}
        onPress={() => (showForm ? closeForm() : setShowForm(true))}
        variant={showForm ? 'ghost' : 'primary'}
      />

      {showForm ? (
        <Card>
            {!editingId ? (
              <>
                <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 8 }}>
                  Select Animal ({animals.length} active)
                </Text>
                {animals.length === 0 ? (
                  <View style={{ backgroundColor: theme.surfaceAlt, borderRadius: radius.sm, padding: 12, marginBottom: spacing.md }}>
                    <Text style={{ color: theme.warning, fontSize: 13, marginBottom: 8 }}>
                      No active animals available yet. Add an animal first.
                    </Text>
                    <Button title="Go to Animals Tab" onPress={() => nav.navigate('Animals')} variant="ghost" />
                  </View>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {animals.map((a) => {
                        const active = animalId === a.id;
                        return (
                          <Pressable
                            key={a.id}
                            onPress={() => setAnimalId(a.id)}
                            style={[s.animalChip, { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border }]}
                          >
                            <MaterialCommunityIcons name="cow" size={16} color={active ? theme.onAccent : theme.accent} />
                            <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 13 }}>
                              #{a.tag_number}
                              {a.name ? ` · ${a.name}` : ''}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                )}
              </>
            ) : (
              <Text style={{ color: theme.accent, fontWeight: '700', marginBottom: 10 }}>Editing Milk Record #{editingId}</Text>
            )}

            <Field label="Date" value={productionDate} onChangeText={setProductionDate} placeholder="YYYY-MM-DD" />

            <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 8 }}>Milking Shift</Text>
            <View style={{ flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.md }}>
              {(['morning', 'evening', 'other'] as const).map((p) => {
                const active = period === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => setPeriod(p)}
                    style={[s.shiftBtn, { backgroundColor: active ? theme.primary : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border }]}
                  >
                    <Text style={{ color: active ? '#fff' : theme.text, fontWeight: '700', textTransform: 'capitalize', fontSize: 13 }}>{p}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 2 }}>
                <Field label={`Quantity (${unit})`} value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" placeholder="e.g. 14.5" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Unit</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {(['L', 'kg'] as const).map((u) => (
                    <Pressable
                      key={u}
                      onPress={() => setUnit(u)}
                      style={[s.shiftBtn, { backgroundColor: unit === u ? theme.accent : theme.surfaceAlt, borderColor: theme.border }]}
                    >
                      <Text style={{ color: unit === u ? theme.onAccent : theme.text, fontWeight: '700' }}>{u}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>

            <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Optional remarks" />
            {editingId && user?.role !== 'admin' ? (
              <>
                <Field
                  label="Edit Reason (required for Admin approval & audit) *"
                  value={editReason}
                  onChangeText={setEditReason}
                  placeholder="Explain why this entry was mistaken..."
                />
                {approvalNotice ? (
                  <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700', marginBottom: 10 }}>{approvalNotice}</Text>
                ) : null}
                {needsApproval ? (
                  <View style={{ marginBottom: 10 }}>
                    <Button
                      title="Request Edit Permission from Admin"
                      variant="ghost"
                      onPress={requestEditPermission}
                      loading={saving}
                    />
                  </View>
                ) : null}
              </>
            ) : null}
            <Button title={editingId ? 'Update Record' : 'Save Record'} onPress={saveRecord} loading={saving} />
        </Card>
      ) : null}

      {items.length === 0 ? (
        <EmptyState title="No milk records" message="Tap + Add Milk Record to log morning or evening milk." />
      ) : (
        items.map((item) => (
          <Card key={item.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <MaterialCommunityIcons name="cow" size={18} color={theme.accent} />
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                  #{item.animal?.tag_number ?? item.animal_id}
                  {item.animal?.name ? ` · ${item.animal.name}` : ''}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 16 }}>
                  {item.quantity} {item.unit}
                </Text>
                <Pressable onPress={() => startEdit(item)} hitSlop={8}>
                  <Ionicons name="create-outline" size={19} color={theme.textMuted} />
                </Pressable>
              </View>
            </View>
            <Text style={{ color: theme.textMuted, marginTop: 4, fontSize: 12, textTransform: 'capitalize' }}>
              {item.production_date} · {item.period} shift{item.notes ? ` · ${item.notes}` : ''}
            </Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  pill: { flex: 1, paddingVertical: 9, borderRadius: 20, borderWidth: 1, alignItems: 'center' },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1, justifyContent: 'center' },
  animalChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1 },
  shiftBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
});
