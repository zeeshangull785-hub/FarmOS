import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, ApiError, getApiErrorMessage } from '../api/client';
import { Button, Card, EmptyState, Field, StatCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { Animal, FeedConsumption, FeedPurchase, FeedType, InventoryItem, Paginated, StockMovement } from '../types';

const FEED_CATEGORIES: { key: FeedType['category']; label: string }[] = [
  { key: 'green_fodder', label: 'Green Fodder' },
  { key: 'dry_fodder', label: 'Dry Fodder' },
  { key: 'bhoosa', label: 'Bhoosa' },
  { key: 'wanda', label: 'Wanda' },
  { key: 'silage', label: 'Silage' },
  { key: 'other', label: 'Other' },
];

const INV_CATEGORIES = ['all', 'feed', 'medicine', 'supply', 'other'] as const;
const MOVE_TYPES = ['all', 'in', 'out', 'adjustment', 'disposal'] as const;
const UNITS = ['kg', 'bag', 'ton', 'L', 'pcs'] as const;
type SubTab = 'types' | 'purchases' | 'consumptions' | 'inventory';

export default function FeedInventoryScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [tab, setTab] = useState<SubTab>('types');

  const [typeSearch, setTypeSearch] = useState('');
  const [typeCategoryFilter, setTypeCategoryFilter] = useState<'all' | FeedType['category']>('all');
  const [invSearch, setInvSearch] = useState('');
  const [invCatFilter, setInvCatFilter] = useState<(typeof INV_CATEGORIES)[number]>('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [moveTypeFilter, setMoveTypeFilter] = useState<(typeof MOVE_TYPES)[number]>('all');

  const [feedTypes, setFeedTypes] = useState<FeedType[]>([]);
  const [purchases, setPurchases] = useState<FeedPurchase[]>([]);
  const [consumptions, setConsumptions] = useState<FeedConsumption[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [totalFeedCost, setTotalFeedCost] = useState<number>(0);
  const [totalUsedQty, setTotalUsedQty] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'none' | 'add_type' | 'edit_type' | 'purchase' | 'consume' | 'inv_item' | 'stock_move'>('none');

  const today = new Date().toISOString().slice(0, 10);

  const [editingFeedId, setEditingFeedId] = useState<number | null>(null);
  const [selectedFeedId, setSelectedFeedId] = useState<number | null>(null);
  const [selectedAnimalId, setSelectedAnimalId] = useState<number | null>(null);
  const [invItemId, setInvItemId] = useState<number | null>(null);
  const [invCategory, setInvCategory] = useState<InventoryItem['category']>('supply');
  const [moveType, setMoveType] = useState<StockMovement['movement_type']>('in');
  const [allowNegative, setAllowNegative] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<FeedType['category']>('green_fodder');
  const [unit, setUnit] = useState<string>('kg');
  const [lowThreshold, setLowThreshold] = useState('');
  const [entryDate, setEntryDate] = useState(today);
  const [qty, setQty] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [supplier, setSupplier] = useState('');
  const [groupLabel, setGroupLabel] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const fParams = new URLSearchParams({ per_page: '100' });
      if (typeSearch.trim()) fParams.set('search', typeSearch.trim());
      if (typeCategoryFilter !== 'all') fParams.set('category', typeCategoryFilter);

      const iParams = new URLSearchParams({ per_page: '100' });
      if (invSearch.trim()) iParams.set('search', invSearch.trim());
      if (invCatFilter !== 'all') iParams.set('category', invCatFilter);
      if (lowStockOnly) iParams.set('low_stock', '1');

      const mParams = new URLSearchParams({ per_page: '30' });
      if (moveTypeFilter !== 'all') mParams.set('movement_type', moveTypeFilter);

      const [fRes, pRes, cRes, iRes, mRes, aRes] = await Promise.all([
        api<Paginated<FeedType>>(`/feed-types?${fParams.toString()}`),
        api<Paginated<FeedPurchase, { total_cost: number }>>('/feed-purchases?per_page=50'),
        api<Paginated<FeedConsumption, { total_quantity: number }>>('/feed-consumptions?per_page=50'),
        api<Paginated<InventoryItem>>(`/inventory-items?${iParams.toString()}`),
        api<Paginated<StockMovement>>(`/stock-movements?${mParams.toString()}`),
        api<Paginated<Animal>>('/animals?status=active&per_page=100'),
      ]);
      setFeedTypes(fRes.items);
      setPurchases(pRes.items);
      setTotalFeedCost(pRes.summary?.total_cost ?? 0);
      setConsumptions(cRes.items);
      setTotalUsedQty(cRes.summary?.total_quantity ?? 0);
      setInventory(iRes.items);
      setMovements(mRes.items);
      setAnimals(aRes.items);
      setSelectedFeedId((prev) => (prev && fRes.items.some((f) => f.id === prev) ? prev : fRes.items[0]?.id ?? null));
      setInvItemId((prev) => (prev && iRes.items.some((i) => i.id === prev) ? prev : iRes.items[0]?.id ?? null));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load feed & stock.');
    } finally {
      setLoading(false);
    }
  }, [typeSearch, typeCategoryFilter, invSearch, invCatFilter, lowStockOnly, moveTypeFilter]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const resetForm = () => {
    setEditingFeedId(null);
    setEntryDate(today);
    setQty('');
    setUnitCost('');
    setSupplier('');
    setLowThreshold('');
    setGroupLabel('');
    setReason('');
    setNotes('');
    setAllowNegative(false);
    setSelectedAnimalId(null);
  };

  const switchMode = (next: typeof mode) => {
    setError(null);
    resetForm();
    setName('');
    setMode((curr) => (curr === next ? 'none' : next));
  };

  const startEditFeed = (ft: FeedType) => {
    setError(null);
    setEditingFeedId(ft.id);
    setName(ft.name);
    setCategory(ft.category);
    setUnit(ft.unit);
    setLowThreshold(ft.inventory_item?.low_stock_threshold ?? '');
    setMode('edit_type');
  };

  const totalFeedStock =
    Math.round(feedTypes.reduce((sum, f) => sum + parseFloat(f.inventory_item?.current_stock ?? '0'), 0) * 100) / 100;

  const parsedQty = parseFloat(qty);
  const parsedCost = parseFloat(unitCost);
  const previewTotalCost =
    !isNaN(parsedQty) && parsedQty > 0 && !isNaN(parsedCost) && parsedCost >= 0
      ? Math.round(parsedQty * parsedCost * 100) / 100
      : null;

  const saveFeedType = async () => {
    setSaving(true);
    setError(null);
    try {
      const threshold = lowThreshold.trim() !== '' ? parseFloat(lowThreshold) : null;
      if (mode === 'edit_type' && editingFeedId) {
        await api(`/feed-types/${editingFeedId}`, {
          method: 'PUT',
          body: { name: name.trim(), category, unit, low_stock_threshold: threshold },
        });
      } else {
        await api('/feed-types', {
          method: 'POST',
          body: {
            name: name.trim(),
            category,
            unit,
            low_stock_threshold: threshold,
            initial_quantity: qty.trim() !== '' ? parseFloat(qty) : null,
            initial_unit_cost: unitCost.trim() !== '' ? parseFloat(unitCost) : null,
            supplier_name: supplier.trim() || undefined,
          },
        });
      }
      setName('');
      resetForm();
      setMode('none');
      load();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Failed to save feed type.'));
    } finally {
      setSaving(false);
    }
  };

  const deactivateFeedType = (ft: FeedType) => {
    Alert.alert('Remove Feed Type', `Deactivate "${ft.name}"? Historical purchase and usage records will be preserved.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await api(`/feed-types/${ft.id}`, { method: 'PUT', body: { is_active: false } });
            load();
          } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Failed to remove feed type.');
          }
        },
      },
    ]);
  };

  const recordPurchase = async () => {
    const q = parseFloat(qty);
    const c = parseFloat(unitCost);
    if (!selectedFeedId || isNaN(q) || q <= 0 || isNaN(c) || c < 0) {
      setError('Select a feed type and enter valid quantity and unit cost.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api('/feed-purchases', {
        method: 'POST',
        headers: { 'Idempotency-Key': `fp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
        body: {
          feed_type_id: selectedFeedId,
          supplier_name: supplier.trim() || undefined,
          purchase_date: entryDate.trim() || today,
          quantity: q,
          unit_cost: c,
          notes: notes.trim() || undefined,
        },
      });
      resetForm();
      setMode('none');
      setTab('purchases');
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to record purchase.');
    } finally {
      setSaving(false);
    }
  };

  const recordConsumption = async () => {
    const q = parseFloat(qty);
    if (!selectedFeedId || isNaN(q) || q <= 0) {
      setError('Select a feed type and enter valid quantity.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api('/feed-consumptions', {
        method: 'POST',
        headers: { 'Idempotency-Key': `fc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
        body: {
          feed_type_id: selectedFeedId,
          animal_id: selectedAnimalId,
          consumption_date: entryDate.trim() || today,
          quantity: q,
          group_label: groupLabel.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      });
      resetForm();
      setMode('none');
      setTab('consumptions');
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to record consumption.');
    } finally {
      setSaving(false);
    }
  };

  const createInventoryItem = async () => {
    if (!name.trim()) {
      setError('Item name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api('/inventory-items', {
        method: 'POST',
        body: {
          name: name.trim(),
          category: invCategory,
          unit,
          low_stock_threshold: lowThreshold.trim() ? parseFloat(lowThreshold) : undefined,
          notes: notes.trim() || undefined,
        },
      });
      setName('');
      resetForm();
      setMode('none');
      setTab('inventory');
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create inventory item.');
    } finally {
      setSaving(false);
    }
  };

  const recordStockMovement = async () => {
    const q = parseFloat(qty);
    if (!invItemId || isNaN(q) || q === 0) {
      setError('Select an inventory item and enter a non-zero quantity.');
      return;
    }
    const costVal = unitCost.trim() ? parseFloat(unitCost) : undefined;
    setSaving(true);
    setError(null);
    try {
      await api('/stock-movements', {
        method: 'POST',
        headers: { 'Idempotency-Key': `sm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
        body: {
          inventory_item_id: invItemId,
          movement_type: moveType,
          quantity: q,
          unit_cost: costVal,
          total_cost: costVal !== undefined ? Math.round(Math.abs(q) * costVal * 100) / 100 : undefined,
          reason: reason.trim() || undefined,
          allow_negative: allowNegative,
        },
      });
      resetForm();
      setMode('none');
      setTab('inventory');
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to record stock movement.');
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
      {/* Summary KPIs */}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <StatCard
          label="Total Feed Stock"
          value={`${totalFeedStock} kg`}
          hint={`${totalUsedQty} kg consumed`}
          accentColor={theme.accent}
          icon={<MaterialCommunityIcons name="barley" size={20} color={theme.accent} />}
        />
        <StatCard
          label="Total Feed Cost"
          value={`Rs. ${totalFeedCost.toLocaleString()}`}
          hint={`${purchases.length} purchases`}
          accentColor={theme.warning}
          icon={<Ionicons name="wallet" size={18} color={theme.warning} />}
        />
      </View>

      {/* Feed Action Buttons */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            title="+ Type"
            onPress={() => switchMode('add_type')}
            variant={mode === 'add_type' || mode === 'edit_type' ? 'primary' : 'ghost'}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Purchase" onPress={() => switchMode('purchase')} variant={mode === 'purchase' ? 'primary' : 'ghost'} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Consume" onPress={() => switchMode('consume')} variant={mode === 'consume' ? 'primary' : 'ghost'} />
        </View>
      </View>

      {tab === 'inventory' ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button title="+ Supply Item" onPress={() => switchMode('inv_item')} variant={mode === 'inv_item' ? 'primary' : 'ghost'} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Adjust Stock" onPress={() => switchMode('stock_move')} variant={mode === 'stock_move' ? 'primary' : 'ghost'} />
          </View>
        </View>
      ) : null}

      {error ? (
        <Card style={{ borderColor: theme.danger, paddingVertical: 10 }}>
          <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text>
        </Card>
      ) : null}

      {/* Inline Full-Flow Forms */}
      {mode === 'add_type' || mode === 'edit_type' ? (
        <Card>
          <Text style={{ color: theme.accent, fontWeight: '700', marginBottom: 8 }}>
            {mode === 'edit_type' ? 'Edit Feed Type' : 'New Feed Type'}
          </Text>
          <Field label="Feed Type Name" required value={name} onChangeText={setName} placeholder="e.g. Green Fodder, Wanda, Bhoosa" />
          <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700', marginBottom: 6 }}>
            Category<Text style={{ color: theme.danger, fontWeight: '900' }}> *</Text>
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {FEED_CATEGORIES.map((c) => {
                const active = category === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    style={[s.chip, { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border }]}
                  >
                    <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>{c.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700', marginBottom: 6 }}>
            Unit<Text style={{ color: theme.danger, fontWeight: '900' }}> *</Text>
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
            {UNITS.map((u) => {
              const active = unit === u;
              return (
                <Pressable
                  key={u}
                  onPress={() => setUnit(u)}
                  style={[s.chip, { flex: 1, alignItems: 'center', backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border }]}
                >
                  <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>{u}</Text>
                </Pressable>
              );
            })}
          </View>
          {mode === 'add_type' ? (
            <>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label={`Initial Qty (${unit})`} required value={qty} onChangeText={setQty} keyboardType="decimal-pad" placeholder="e.g. 100" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label={`Price / ${unit} (Rs.)`} required value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" placeholder="e.g. 80" />
                </View>
              </View>
              <Field label="Supplier (optional)" value={supplier} onChangeText={setSupplier} placeholder="Optional" />
            </>
          ) : null}
          <Field label="Low Stock Alert Threshold" required value={lowThreshold} onChangeText={setLowThreshold} keyboardType="decimal-pad" placeholder="e.g. 20" />
          {previewTotalCost !== null && mode === 'add_type' ? (
            <View style={[s.costBox, { backgroundColor: `${theme.accent}1A`, borderColor: theme.accent }]}>
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>Calculated Total Cost</Text>
              <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '800' }}>Rs. {previewTotalCost.toLocaleString()}</Text>
            </View>
          ) : null}
          <Button title={mode === 'edit_type' ? 'Update Feed Type' : 'Save Feed Type'} onPress={saveFeedType} loading={saving} />
        </Card>
      ) : null}

      {mode === 'purchase' || mode === 'consume' ? (
        <Card>
          <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700', marginBottom: 6 }}>
            Select Feed<Text style={{ color: theme.danger, fontWeight: '900' }}> *</Text>
          </Text>
          {feedTypes.length === 0 ? (
            <Text style={{ color: theme.warning, marginBottom: 12 }}>No feed types yet. Tap + Type first.</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {feedTypes.map((ft) => {
                  const active = selectedFeedId === ft.id;
                  return (
                    <Pressable
                      key={ft.id}
                      onPress={() => setSelectedFeedId(ft.id)}
                      style={[s.chip, { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border }]}
                    >
                      <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>
                        {ft.name} ({ft.inventory_item?.current_stock ?? '0'} {ft.unit})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          )}

          <Field label="Date" required value={entryDate} onChangeText={setEntryDate} placeholder="YYYY-MM-DD" />

          {mode === 'consume' ? (
            <>
              <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>Animal (optional)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    onPress={() => setSelectedAnimalId(null)}
                    style={[s.chip, { backgroundColor: selectedAnimalId === null ? theme.accent : theme.surfaceAlt, borderColor: selectedAnimalId === null ? theme.accent : theme.border }]}
                  >
                    <Text style={{ color: selectedAnimalId === null ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>Whole Herd</Text>
                  </Pressable>
                  {animals.map((a) => {
                    const active = selectedAnimalId === a.id;
                    return (
                      <Pressable
                        key={a.id}
                        onPress={() => setSelectedAnimalId(a.id)}
                        style={[s.chip, { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border }]}
                      >
                        <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>#{a.tag_number}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
              <Field label="Group Label (optional)" value={groupLabel} onChangeText={setGroupLabel} placeholder="e.g. Milking Cows" />
            </>
          ) : null}

          <Field label="Quantity" required value={qty} onChangeText={setQty} keyboardType="decimal-pad" placeholder="e.g. 50" />
          {mode === 'purchase' ? (
            <>
              <Field label="Price / Unit (Rs.)" required value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" placeholder="e.g. 95" />
              <Field label="Supplier (optional)" value={supplier} onChangeText={setSupplier} placeholder="e.g. Agri Mill" />
              {previewTotalCost !== null ? (
                <View style={[s.costBox, { backgroundColor: `${theme.accent}1A`, borderColor: theme.accent }]}>
                  <Text style={{ color: theme.textMuted, fontSize: 13 }}>Total Purchase Cost</Text>
                  <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '800' }}>Rs. {previewTotalCost.toLocaleString()}</Text>
                </View>
              ) : null}
            </>
          ) : null}
          <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Optional notes" />
          <Button
            title={mode === 'purchase' ? 'Save Purchase' : 'Record Consumption'}
            onPress={mode === 'purchase' ? recordPurchase : recordConsumption}
            loading={saving}
          />
        </Card>
      ) : null}

      {mode === 'inv_item' ? (
        <Card>
          <Field label="Item Name *" value={name} onChangeText={setName} placeholder="e.g. Milk Can, Syringe" />
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>Category</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
            {(['supply', 'medicine', 'feed', 'other'] as const).map((c) => (
              <Pressable
                key={c}
                onPress={() => setInvCategory(c)}
                style={[s.chip, { flex: 1, alignItems: 'center', backgroundColor: invCategory === c ? theme.accent : theme.surfaceAlt, borderColor: invCategory === c ? theme.accent : theme.border }]}
              >
                <Text style={{ color: invCategory === c ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 11, textTransform: 'capitalize' }}>{c}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>Unit</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
            {UNITS.map((u) => (
              <Pressable
                key={u}
                onPress={() => setUnit(u)}
                style={[s.chip, { flex: 1, alignItems: 'center', backgroundColor: unit === u ? theme.accent : theme.surfaceAlt, borderColor: unit === u ? theme.accent : theme.border }]}
              >
                <Text style={{ color: unit === u ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 11 }}>{u}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Low Stock Alert" value={lowThreshold} onChangeText={setLowThreshold} keyboardType="decimal-pad" placeholder="Optional" />
          <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Optional remarks" />
          <Button title="Create Inventory Item" onPress={createInventoryItem} loading={saving} />
        </Card>
      ) : null}

      {mode === 'stock_move' ? (
        <Card>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>Select Item</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {inventory.map((inv) => {
                const active = invItemId === inv.id;
                return (
                  <Pressable
                    key={inv.id}
                    onPress={() => setInvItemId(inv.id)}
                    style={[s.chip, { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border }]}
                  >
                    <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>
                      {inv.name} ({inv.current_stock} {inv.unit})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
            {(['in', 'out', 'adjustment', 'disposal'] as const).map((mt) => (
              <Pressable
                key={mt}
                onPress={() => setMoveType(mt)}
                style={[s.chip, { flex: 1, alignItems: 'center', backgroundColor: moveType === mt ? theme.accent : theme.surfaceAlt, borderColor: moveType === mt ? theme.accent : theme.border }]}
              >
                <Text style={{ color: moveType === mt ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 11, textTransform: 'capitalize' }}>{mt}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label="Quantity" value={qty} onChangeText={setQty} keyboardType="decimal-pad" placeholder="e.g. 10" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Unit Cost (optional)" value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" placeholder="Rs." />
            </View>
          </View>
          <Field label="Reason" value={reason} onChangeText={setReason} placeholder="e.g. Restocked / Damaged" />
          {user?.role === 'admin' && moveType === 'adjustment' ? (
            <Pressable onPress={() => setAllowNegative((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Ionicons name={allowNegative ? 'checkbox' : 'square-outline'} size={20} color={allowNegative ? theme.accent : theme.textMuted} />
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>Allow negative stock (Admin override)</Text>
            </Pressable>
          ) : null}
          <Button title="Save Movement" onPress={recordStockMovement} loading={saving} />
        </Card>
      ) : null}

      {/* Sub-Tabs */}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {([
          { key: 'types', label: `Types (${feedTypes.length})` },
          { key: 'purchases', label: `Purchases (${purchases.length})` },
          { key: 'consumptions', label: `Usage (${consumptions.length})` },
          { key: 'inventory', label: `Stock (${inventory.length})` },
        ] as { key: SubTab; label: string }[]).map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[s.subTab, { backgroundColor: active ? theme.primary : theme.surface, borderColor: active ? theme.accent : theme.border }]}
            >
              <Text style={{ color: active ? '#fff' : theme.textMuted, fontWeight: '700', fontSize: 11 }} numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'types' ? (
        <View style={{ gap: 10 }}>
          <Field label="Search Feed Types" value={typeSearch} onChangeText={setTypeSearch} placeholder="Search by name..." />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable
                onPress={() => setTypeCategoryFilter('all')}
                style={[s.filterChip, { backgroundColor: typeCategoryFilter === 'all' ? theme.accent : theme.surface, borderColor: theme.border }]}
              >
                <Text style={{ color: typeCategoryFilter === 'all' ? theme.onAccent : theme.textMuted, fontSize: 11, fontWeight: '700' }}>All</Text>
              </Pressable>
              {FEED_CATEGORIES.map((c) => (
                <Pressable
                  key={c.key}
                  onPress={() => setTypeCategoryFilter(c.key)}
                  style={[s.filterChip, { backgroundColor: typeCategoryFilter === c.key ? theme.accent : theme.surface, borderColor: theme.border }]}
                >
                  <Text style={{ color: typeCategoryFilter === c.key ? theme.onAccent : theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                    {c.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          {feedTypes.length === 0 ? (
            <EmptyState title="No feed types yet" message="Tap + Type to add Green Fodder, Dry Fodder, Wanda or Bhoosa." />
          ) : (
            feedTypes.map((item) => (
              <Card key={item.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{item.name}</Text>
                    <Text style={{ color: theme.textMuted, marginTop: 3, fontSize: 12, textTransform: 'capitalize' }}>
                      {item.category.replace('_', ' ')}
                      {item.inventory_item?.low_stock_threshold ? ` · Alert ≤ ${item.inventory_item.low_stock_threshold} ${item.unit}` : ''}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 15 }}>
                      {item.inventory_item?.current_stock ?? '0'} {item.unit}
                    </Text>
                    <Pressable onPress={() => startEditFeed(item)} hitSlop={8}>
                      <Ionicons name="create-outline" size={18} color={theme.textMuted} />
                    </Pressable>
                    <Pressable onPress={() => deactivateFeedType(item)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={theme.danger} />
                    </Pressable>
                  </View>
                </View>
              </Card>
            ))
          )}
        </View>
      ) : null}

      {tab === 'purchases' ? (
        <View style={{ gap: 10 }}>
          {purchases.length === 0 ? (
            <EmptyState title="No purchases recorded" message="Tap Purchase to log feed stock and cost." />
          ) : (
            purchases.map((item) => (
              <Card key={item.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{item.feed_type?.name ?? `Feed #${item.feed_type_id}`}</Text>
                  <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 15 }}>Rs. {item.total_cost}</Text>
                </View>
                <Text style={{ color: theme.textMuted, marginTop: 4, fontSize: 12 }}>
                  {item.purchase_date} · {item.quantity} {item.unit} @ Rs. {item.unit_cost}
                  {item.supplier_name ? ` · ${item.supplier_name}` : ''}
                </Text>
                {item.notes ? <Text style={{ color: theme.textMuted, marginTop: 2, fontSize: 11 }}>{item.notes}</Text> : null}
              </Card>
            ))
          )}
        </View>
      ) : null}

      {tab === 'consumptions' ? (
        <View style={{ gap: 10 }}>
          {consumptions.length === 0 ? (
            <EmptyState title="No feed usage recorded" message="Tap Consume to deduct daily feed used." />
          ) : (
            consumptions.map((item) => (
              <Card key={item.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{item.feed_type?.name ?? `Feed #${item.feed_type_id}`}</Text>
                  <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 15 }}>
                    -{item.quantity} {item.unit}
                  </Text>
                </View>
                <Text style={{ color: theme.textMuted, marginTop: 4, fontSize: 12 }}>
                  {item.consumption_date} · {item.animal ? `#${item.animal.tag_number}` : item.group_label || 'Whole Herd'}
                </Text>
                {item.notes ? <Text style={{ color: theme.textMuted, marginTop: 2, fontSize: 11 }}>{item.notes}</Text> : null}
              </Card>
            ))
          )}
        </View>
      ) : null}

      {tab === 'inventory' ? (
        <View style={{ gap: 10 }}>
          <Field label="Search Inventory" value={invSearch} onChangeText={setInvSearch} placeholder="Item name..." />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable
                onPress={() => setLowStockOnly((v) => !v)}
                style={[s.filterChip, { backgroundColor: lowStockOnly ? theme.danger : theme.surface, borderColor: lowStockOnly ? theme.danger : theme.border }]}
              >
                <Text style={{ color: lowStockOnly ? '#fff' : theme.textMuted, fontSize: 11, fontWeight: '700' }}>Low Stock Only</Text>
              </Pressable>
              {INV_CATEGORIES.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setInvCatFilter(c)}
                  style={[s.filterChip, { backgroundColor: invCatFilter === c ? theme.accent : theme.surface, borderColor: theme.border }]}
                >
                  <Text style={{ color: invCatFilter === c ? theme.onAccent : theme.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' }}>
                    {c}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          {inventory.length === 0 ? (
            <EmptyState title="No inventory items" message="Feed types and supplies appear here." />
          ) : (
            inventory.map((item) => {
              const low = item.low_stock_threshold !== null && parseFloat(item.current_stock) <= parseFloat(item.low_stock_threshold);
              return (
                <Card key={item.id}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{item.name}</Text>
                    <Text style={{ color: low ? theme.danger : theme.accent, fontWeight: '800', fontSize: 15 }}>
                      {item.current_stock} {item.unit}
                    </Text>
                  </View>
                  <Text style={{ color: theme.textMuted, marginTop: 4, fontSize: 12, textTransform: 'capitalize' }}>
                    {item.category}
                    {item.low_stock_threshold ? ` · Alert ≤ ${item.low_stock_threshold}` : ''}
                    {low ? ' · Low stock!' : ''}
                  </Text>
                </Card>
              );
            })
          )}

          {movements.length > 0 ? (
            <Card>
              <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 8 }}>Stock Movements</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                {MOVE_TYPES.map((mt) => (
                  <Pressable
                    key={mt}
                    onPress={() => setMoveTypeFilter(mt)}
                    style={{
                      flex: 1,
                      paddingVertical: 5,
                      borderRadius: 8,
                      alignItems: 'center',
                      backgroundColor: moveTypeFilter === mt ? theme.primary : theme.surfaceAlt,
                    }}
                  >
                    <Text style={{ color: moveTypeFilter === mt ? '#fff' : theme.textMuted, fontSize: 10, fontWeight: '700', textTransform: 'capitalize' }}>
                      {mt}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {movements.slice(0, 10).map((mv) => (
                <View key={mv.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderTopWidth: 1, borderTopColor: theme.border }}>
                  <Text style={{ color: theme.textMuted, fontSize: 12, flex: 1 }}>
                    {mv.item?.name ?? `#${mv.inventory_item_id}`} · {mv.movement_type}
                    {mv.reason ? ` (${mv.reason})` : ''}
                  </Text>
                  <Text style={{ color: parseFloat(mv.quantity_delta) >= 0 ? theme.accent : theme.warning, fontWeight: '700', fontSize: 12 }}>
                    {parseFloat(mv.quantity_delta) >= 0 ? `+${mv.quantity_delta}` : mv.quantity_delta} {mv.unit}
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  subTab: { flex: 1, paddingVertical: 9, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', borderWidth: 1 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  costBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, marginBottom: 12 },
});
