import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { api, ApiError, getApiErrorMessage } from '../api/client';
import { Button, Card, EmptyState, Field, StatCard } from '../components/ui';
import { spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { Animal, Customer, MilkSale, Paginated } from '../types';

const METHODS = ['cash', 'bank', 'easypaisa', 'jazzcash'] as const;
const STATUS_FILTERS = ['all', 'paid', 'partial', 'outstanding'] as const;
const RANGE_FILTERS = ['all', 'today', '7d', '30d'] as const;

export default function SalesScreen() {
  const { theme } = useTheme();
  const [tab, setTab] = useState<'sales' | 'customers' | 'animals'>('sales');
  const [soldAnimals, setSoldAnimals] = useState<Animal[]>([]);
  const [activeAnimals, setActiveAnimals] = useState<Animal[]>([]);
  const [sellAnimalId, setSellAnimalId] = useState<number | null>(null);
  const [animalSalePrice, setAnimalSalePrice] = useState('');
  const [animalBuyer, setAnimalBuyer] = useState('');
  const [animalSaleDate, setAnimalSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('all');
  const [rangeFilter, setRangeFilter] = useState<(typeof RANGE_FILTERS)[number]>('all');
  const [filterCustomerId, setFilterCustomerId] = useState<number | null>(null);
  const [custSearch, setCustSearch] = useState('');
  const [sales, setSales] = useState<MilkSale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [totals, setTotals] = useState({ total_amount: 0, total_outstanding: 0, total_quantity: 0, total_paid: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  // Sale form
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [saleDate, setSaleDate] = useState(today);
  const [qty, setQty] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [payMethod, setPayMethod] = useState<string>('cash');
  const [payDate, setPayDate] = useState(today);
  const [saleNotes, setSaleNotes] = useState('');

  // Payment / edit sale state
  const [payingSale, setPayingSale] = useState<MilkSale | null>(null);
  const [editTotalAmount, setEditTotalAmount] = useState('');
  const [newPaidTotal, setNewPaidTotal] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editReasonError, setEditReasonError] = useState<string | null>(null);

  // Customer form
  const [editingCustId, setEditingCustId] = useState<number | null>(null);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custNotes, setCustNotes] = useState('');
  const [custActive, setCustActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const getFromDate = (r: (typeof RANGE_FILTERS)[number]) => {
    if (r === 'all') return null;
    const d = new Date();
    if (r === '7d') d.setDate(d.getDate() - 6);
    if (r === '30d') d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sParams = new URLSearchParams();
      if (statusFilter !== 'all') sParams.set('payment_status', statusFilter);
      if (filterCustomerId) sParams.set('customer_id', String(filterCustomerId));
      const from = getFromDate(rangeFilter);
      if (from) {
        sParams.set('from', from);
        sParams.set('to', today);
      }

      const cParams = new URLSearchParams({ per_page: '100' });
      if (custSearch.trim()) cParams.set('search', custSearch.trim());

      const [sRes, cRes, soldRes, actRes] = await Promise.all([
        api<Paginated<MilkSale, { total_amount: number; total_outstanding: number; total_quantity: number; total_paid: number }>>(
          `/milk-sales?${sParams.toString()}`,
        ),
        api<Paginated<Customer>>(`/customers?${cParams.toString()}`),
        api<Paginated<Animal>>('/animals?status=sold&per_page=100').catch(() => ({ items: [] as Animal[] })),
        api<Paginated<Animal>>('/animals?status=active&per_page=100').catch(() => ({ items: [] as Animal[] })),
      ]);
      setSales(sRes.items);
      setTotals({
        total_amount: sRes.summary?.total_amount ?? 0,
        total_outstanding: sRes.summary?.total_outstanding ?? 0,
        total_quantity: sRes.summary?.total_quantity ?? 0,
        total_paid: sRes.summary?.total_paid ?? 0,
      });
      setCustomers(cRes.items);
      setSoldAnimals(soldRes.items);
      setActiveAnimals(actRes.items);
      setSellAnimalId((prev) => prev ?? (actRes.items.length ? actRes.items[0].id : null));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load sales.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, rangeFilter, filterCustomerId, custSearch, today]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const parsedQ = parseFloat(qty);
  const parsedP = parseFloat(unitPrice);
  const previewSaleTotal = !isNaN(parsedQ) && parsedQ > 0 && !isNaN(parsedP) && parsedP >= 0 ? Math.round(parsedQ * parsedP * 100) / 100 : null;

  const createSale = async () => {
    const q = parseFloat(qty);
    const p = parseFloat(unitPrice);
    const paid = paidAmount.trim() ? parseFloat(paidAmount) : 0;
    if (isNaN(q) || q <= 0 || isNaN(p) || p < 0) {
      setError('Enter valid quantity and unit price.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api('/milk-sales', {
        method: 'POST',
        body: {
          customer_id: customerId,
          sale_date: saleDate.trim() || today,
          quantity: q,
          unit: 'L',
          unit_price: p,
          paid_amount: paid,
          payment_method: paid > 0 ? payMethod : null,
          payment_date: paid > 0 ? payDate.trim() || saleDate.trim() || today : null,
          notes: saleNotes.trim() || null,
        },
      });
      setQty('');
      setUnitPrice('');
      setPaidAmount('');
      setSaleNotes('');
      setShowForm(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to record sale.');
    } finally {
      setSaving(false);
    }
  };

  const saveCustomer = async () => {
    if (!custName.trim()) {
      setError('Customer name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: custName.trim(),
        phone: custPhone.trim() || null,
        address: custAddress.trim() || null,
        notes: custNotes.trim() || null,
        ...(editingCustId ? { is_active: custActive } : {}),
      };
      if (editingCustId) {
        await api(`/customers/${editingCustId}`, { method: 'PUT', body });
      } else {
        await api('/customers', { method: 'POST', body });
      }
      setEditingCustId(null);
      setCustName('');
      setCustPhone('');
      setCustAddress('');
      setCustNotes('');
      setCustActive(true);
      setShowForm(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const submitPaymentUpdate = async () => {
    if (!payingSale) return;
    setEditReasonError(null);
    setSaving(true);
    setError(null);
    try {
      await api(`/milk-sales/${payingSale.id}`, {
        method: 'PUT',
        body: {
          total_amount: editTotalAmount.trim() !== '' ? parseFloat(editTotalAmount) : null,
          paid_amount: newPaidTotal.trim() !== '' ? parseFloat(newPaidTotal) : null,
          payment_method: payMethod,
          payment_date: payDate.trim() || today,
          notes: saleNotes.trim() || null,
          edit_reason: editReason.trim(),
        },
      });
      setPayingSale(null);
      setEditTotalAmount('');
      setNewPaidTotal('');
      setEditReason('');
      setEditReasonError(null);
      setSaleNotes('');
      load();
    } catch (e) {
      if (e instanceof ApiError && e.errors?.edit_reason?.[0]) {
        setEditReasonError(e.errors.edit_reason[0]);
      }
      setError(getApiErrorMessage(e, 'Could not update sale.'));
    } finally {
      setSaving(false);
    }
  };

  const saveAnimalSale = async () => {
    const sp = parseFloat(animalSalePrice);
    if (!sellAnimalId || isNaN(sp) || sp <= 0) {
      setError('Select an active animal and enter a valid sale price.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api(`/animals/${sellAnimalId}`, {
        method: 'PUT',
        body: {
          status: 'sold',
          sale_price: sp,
          sale_date: animalSaleDate.trim() || today,
          buyer_name: animalBuyer.trim() || null,
        },
      });
      setAnimalSalePrice('');
      setAnimalBuyer('');
      setShowForm(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not record animal sale.');
    } finally {
      setSaving(false);
    }
  };

  const totalAnimalSales = soldAnimals.reduce((acc, a) => acc + Number(a.sale_price ?? 0), 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: 10, paddingBottom: 36 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {([
          { key: 'sales', label: 'Milk Sales' },
          { key: 'animals', label: 'Animal Sales' },
          { key: 'customers', label: 'Customers' },
        ] as const).map((t) => (
          <Pressable
            key={t.key}
            onPress={() => {
              setTab(t.key);
              setShowForm(false);
              setPayingSale(null);
              setError(null);
            }}
            style={{
              flex: 1,
              padding: 10,
              borderRadius: 12,
              alignItems: 'center',
              backgroundColor: tab === t.key ? theme.primary : theme.surface,
              borderWidth: 1,
              borderColor: tab === t.key ? theme.accent : theme.border,
            }}
          >
            <Text style={{ color: tab === t.key ? '#fff' : theme.textMuted, fontWeight: '700', fontSize: 12 }}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'animals' ? (
        <>
          <View style={{ flexDirection: 'row', gap: spacing.md, marginBottom: 8 }}>
            <StatCard label="Animals Sold" value={`${soldAnimals.length}`} />
            <StatCard label="Animal Sales Revenue" value={`Rs. ${totalAnimalSales.toLocaleString()}`} />
          </View>
          <Button
            title={showForm ? 'Cancel' : '+ Record Animal Sale'}
            variant={showForm ? 'ghost' : 'primary'}
            onPress={() => setShowForm((v) => !v)}
          />
          {showForm ? (
            <Card>
              <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700', marginBottom: 8 }}>
                Select Active Animal ({activeAnimals.length})
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
                {activeAnimals.map((a) => {
                  const active = sellAnimalId === a.id;
                  return (
                    <Pressable
                      key={a.id}
                      onPress={() => setSellAnimalId(a.id)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        backgroundColor: active ? theme.accent : theme.surfaceAlt,
                        borderWidth: 1,
                        borderColor: theme.border,
                      }}
                    >
                      <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>
                        #{a.tag_number} {a.name ?? ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Field label="Sale Price (Rs.) *" value={animalSalePrice} onChangeText={setAnimalSalePrice} keyboardType="decimal-pad" placeholder="250000" />
              <Field label="Buyer Name" value={animalBuyer} onChangeText={setAnimalBuyer} placeholder="Buyer / Mandi name" />
              <Field label="Sale Date (YYYY-MM-DD)" value={animalSaleDate} onChangeText={setAnimalSaleDate} />
              <Button title="Confirm Animal Sale" loading={saving} onPress={saveAnimalSale} />
            </Card>
          ) : null}
          {soldAnimals.length === 0 ? (
            <EmptyState title="No animals sold yet" message="Record an animal sale above or mark an animal Sold from its profile." />
          ) : (
            soldAnimals.map((a) => (
              <Card key={a.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15 }}>
                    #{a.tag_number} {a.name ? `· ${a.name}` : ''}
                  </Text>
                  <Text style={{ color: theme.accent, fontWeight: '900', fontSize: 15 }}>
                    Rs. {Number(a.sale_price ?? 0).toLocaleString()}
                  </Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                  {a.breed} · Sold: {a.sale_date ?? '—'}{a.buyer_name ? ` · Buyer: ${a.buyer_name}` : ''}
                </Text>
                {a.purchase_price ? (
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
                    Purchase Price: Rs. {Number(a.purchase_price).toLocaleString()}
                  </Text>
                ) : null}
              </Card>
            ))
          )}
        </>
      ) : tab === 'sales' ? (
        <>
          <View style={{ flexDirection: 'row', gap: spacing.md, marginBottom: 8 }}>
            <StatCard
              label="Total Sales"
              value={`Rs. ${totals.total_amount.toLocaleString()}`}
              hint={`${totals.total_quantity} L · Paid: Rs. ${totals.total_paid.toLocaleString()}`}
            />
            <StatCard label="Outstanding" value={`Rs. ${totals.total_outstanding.toLocaleString()}`} />
          </View>

          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
            {RANGE_FILTERS.map((rf) => (
              <Pressable
                key={rf}
                onPress={() => setRangeFilter(rf)}
                style={{
                  flex: 1,
                  paddingVertical: 6,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: rangeFilter === rf ? theme.primary : theme.surface,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <Text style={{ color: rangeFilter === rf ? '#fff' : theme.textMuted, fontWeight: '700', fontSize: 11, textTransform: 'uppercase' }}>
                  {rf}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
            {STATUS_FILTERS.map((sf) => (
              <Pressable
                key={sf}
                onPress={() => setStatusFilter(sf)}
                style={{
                  flex: 1,
                  paddingVertical: 6,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: statusFilter === sf ? theme.accent : theme.surface,
                  borderWidth: 1,
                  borderColor: statusFilter === sf ? theme.accent : theme.border,
                }}
              >
                <Text style={{ color: statusFilter === sf ? theme.onAccent : theme.textMuted, fontWeight: '700', fontSize: 11, textTransform: 'capitalize' }}>
                  {sf}
                </Text>
              </Pressable>
            ))}
          </View>

          {customers.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 34, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable
                  onPress={() => setFilterCustomerId(null)}
                  style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: filterCustomerId === null ? theme.primary : theme.surface, borderWidth: 1, borderColor: theme.border }}
                >
                  <Text style={{ color: filterCustomerId === null ? '#fff' : theme.textMuted, fontSize: 11, fontWeight: '600' }}>All Buyers</Text>
                </Pressable>
                {customers.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => setFilterCustomerId(c.id)}
                    style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: filterCustomerId === c.id ? theme.primary : theme.surface, borderWidth: 1, borderColor: theme.border }}
                  >
                    <Text style={{ color: filterCustomerId === c.id ? '#fff' : theme.textMuted, fontSize: 11, fontWeight: '600' }}>{c.name}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          ) : null}
        </>
      ) : (
        <Field label="Search Customers" value={custSearch} onChangeText={setCustSearch} placeholder="Name or phone..." />
      )}

      {error ? <Text style={{ color: theme.danger, marginBottom: spacing.sm }}>{error}</Text> : null}

      {tab !== 'animals' ? (
        <Button
          title={showForm ? 'Cancel' : tab === 'sales' ? '+ Add Sale' : '+ Add Customer'}
          onPress={() => {
            setEditingCustId(null);
            setCustName('');
            setCustPhone('');
            setCustAddress('');
            setCustNotes('');
            setCustActive(true);
            setShowForm((v) => !v);
          }}
          variant={showForm ? 'ghost' : 'primary'}
        />
      ) : null}

      {showForm && tab === 'sales' ? (
        <Card>
            <Text style={{ color: theme.textMuted, marginBottom: spacing.xs, fontSize: 13, fontWeight: '600' }}>Customer (optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
              <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                <Pressable
                  onPress={() => setCustomerId(null)}
                  style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: customerId === null ? theme.accent : theme.surfaceAlt }}
                >
                  <Text style={{ color: customerId === null ? theme.onAccent : theme.text, fontWeight: '700' }}>Walk-in</Text>
                </Pressable>
                {customers.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => setCustomerId(c.id)}
                    style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: customerId === c.id ? theme.accent : theme.surfaceAlt }}
                  >
                    <Text style={{ color: customerId === c.id ? theme.onAccent : theme.text, fontWeight: '700' }}>{c.name}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <Field label="Sale Date" required value={saleDate} onChangeText={setSaleDate} placeholder="YYYY-MM-DD" />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Quantity (L)" required value={qty} onChangeText={setQty} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Price / L (Rs.)" required value={unitPrice} onChangeText={setUnitPrice} keyboardType="decimal-pad" />
              </View>
            </View>
            {previewSaleTotal !== null ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ color: theme.accent, fontWeight: '800' }}>Total Bill: Rs. {previewSaleTotal.toLocaleString()}</Text>
                {(() => {
                  const p = paidAmount.trim() ? parseFloat(paidAmount) : 0;
                  const rem = !isNaN(p) ? Math.max(0, Math.round((previewSaleTotal - p) * 100) / 100) : previewSaleTotal;
                  return rem > 0 ? (
                    <Text style={{ color: theme.warning, fontWeight: '800' }}>Remaining: Rs. {rem.toLocaleString()}</Text>
                  ) : null;
                })()}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Paid Now (Rs.)" value={paidAmount} onChangeText={setPaidAmount} keyboardType="decimal-pad" placeholder="0" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Payment Date" value={payDate} onChangeText={setPayDate} placeholder="YYYY-MM-DD" />
              </View>
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>Payment Method</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
              {METHODS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setPayMethod(m)}
                  style={{ flex: 1, paddingVertical: 7, borderRadius: 10, alignItems: 'center', backgroundColor: payMethod === m ? theme.primary : theme.surfaceAlt }}
                >
                  <Text style={{ color: payMethod === m ? '#fff' : theme.text, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' }}>{m}</Text>
                </Pressable>
              ))}
            </View>
            <Field label="Notes (optional)" value={saleNotes} onChangeText={setSaleNotes} placeholder="Optional remarks" />
            <Button title="Save Sale" onPress={createSale} loading={saving} />
        </Card>
      ) : null}

      {showForm && tab === 'customers' ? (
        <Card>
            <Field label="Name *" value={custName} onChangeText={setCustName} />
            <Field label="Phone" value={custPhone} onChangeText={setCustPhone} keyboardType="phone-pad" />
            <Field label="Address" value={custAddress} onChangeText={setCustAddress} />
            <Field label="Notes" value={custNotes} onChangeText={setCustNotes} />
            {editingCustId ? (
              <Pressable
                onPress={() => setCustActive((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}
              >
                <Ionicons name={custActive ? 'checkbox' : 'square-outline'} size={20} color={custActive ? theme.accent : theme.textMuted} />
                <Text style={{ color: theme.text, fontWeight: '600' }}>Active Customer</Text>
              </Pressable>
            ) : null}
            <Button title={editingCustId ? 'Update Customer' : 'Save Customer'} onPress={saveCustomer} loading={saving} />
        </Card>
      ) : null}

      {payingSale ? (
        <Card style={{ marginTop: spacing.md, borderColor: theme.accent }}>
          <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 6 }}>
            Edit Sale & Payment · {payingSale.customer?.name ?? 'Walk-in'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Total Bill (Rs.)"
                required
                value={editTotalAmount}
                onChangeText={(val) => {
                  // If the sale was fully paid, keep Paid synced automatically when Admin adjusts Total Bill
                  if (payingSale.payment_status === 'paid' && newPaidTotal === editTotalAmount) {
                    setNewPaidTotal(val);
                  }
                  setEditTotalAmount(val);
                }}
                keyboardType="decimal-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Received / Paid (Rs.)" required value={newPaidTotal} onChangeText={setNewPaidTotal} keyboardType="decimal-pad" />
            </View>
          </View>
          {(() => {
            const t = parseFloat(editTotalAmount);
            const p = parseFloat(newPaidTotal);
            if (isNaN(t) || isNaN(p)) return null;
            const rem = Math.round((t - p) * 100) / 100;
            return (
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  borderRadius: 10,
                  marginBottom: 12,
                  backgroundColor: rem > 0 ? `${theme.warning}1E` : `${theme.accent}1A`,
                  borderWidth: 1,
                  borderColor: rem > 0 ? theme.warning : theme.accent,
                }}
              >
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>Remaining Amount</Text>
                <Text style={{ color: rem > 0 ? theme.warning : theme.accent, fontSize: 14, fontWeight: '900' }}>
                  Rs. {Math.max(0, rem).toLocaleString()} {rem === 0 ? '(Paid)' : '(Due)'}
                </Text>
              </View>
            );
          })()}
          <Field
            label="Edit Reason"
            required
            error={editReasonError ?? undefined}
            value={editReason}
            onChangeText={(v) => {
              setEditReason(v);
              if (editReasonError && v.trim().length >= 3) setEditReasonError(null);
            }}
            placeholder="Required: why is this record being edited?"
          />
          <Field label="Payment Date" value={payDate} onChangeText={setPayDate} placeholder="YYYY-MM-DD" />
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
            {METHODS.map((m) => (
              <Pressable
                key={m}
                onPress={() => setPayMethod(m)}
                style={{ flex: 1, paddingVertical: 7, borderRadius: 10, alignItems: 'center', backgroundColor: payMethod === m ? theme.primary : theme.surfaceAlt }}
              >
                <Text style={{ color: payMethod === m ? '#fff' : theme.text, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' }}>{m}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Notes" value={saleNotes} onChangeText={setSaleNotes} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" onPress={() => setPayingSale(null)} variant="ghost" />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Save Payment" onPress={submitPaymentUpdate} loading={saving} />
            </View>
          </View>
        </Card>
      ) : null}

      {tab === 'animals' ? null : tab === 'sales' ? (
        sales.length === 0 ? (
          <EmptyState title="No sales yet" message="Record daily milk sales and track payments." />
        ) : (
          sales.map((item) => {
            const remaining = Math.max(0, Math.round((parseFloat(item.total_amount) - parseFloat(item.paid_amount)) * 100) / 100);
            return (
            <Card key={item.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{item.customer?.name ?? 'Walk-in'}</Text>
                <Text style={{ color: theme.accent, fontWeight: '800' }}>Rs. {Number(item.total_amount).toLocaleString()}</Text>
              </View>
              <Text style={{ color: theme.textMuted, marginTop: 4, fontSize: 12 }}>
                {item.sale_date} · {item.quantity} {item.unit} @ Rs. {item.unit_price} · Paid: Rs. {Number(item.paid_amount).toLocaleString()} ({item.payment_status}
                {item.payment_method ? ` · ${item.payment_method}` : ''})
              </Text>
              {remaining > 0 ? (
                <Text style={{ color: theme.warning, marginTop: 4, fontSize: 12, fontWeight: '800' }}>
                  Remaining Amount: Rs. {remaining.toLocaleString()}
                </Text>
              ) : null}
              {item.notes ? <Text style={{ color: theme.textMuted, marginTop: 2, fontSize: 11 }}>{item.notes}</Text> : null}
              <View style={{ marginTop: spacing.sm }}>
                <Button
                  title={item.payment_status === 'paid' ? 'Edit Sale / Notes' : 'Update / Collect Payment'}
                  onPress={() => {
                    setPayingSale(item);
                    setEditTotalAmount(String(parseFloat(item.total_amount)));
                    setNewPaidTotal(String(parseFloat(item.paid_amount)));
                    setEditReason('');
                    setEditReasonError(null);
                    setPayMethod(item.payment_method ?? 'cash');
                    setPayDate(item.payment_date ?? today);
                    setSaleNotes(item.notes ?? '');
                  }}
                  variant="ghost"
                />
              </View>
            </Card>
            );
          })
        )
      ) : customers.length === 0 ? (
        <EmptyState title="No customers yet" message="Add regular buyers to track their balances." />
      ) : (
        customers.map((item) => (
          <Card key={item.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>
                {item.name} {!item.is_active ? '(Inactive)' : ''}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ color: (item.outstanding_balance ?? 0) > 0 ? theme.warning : theme.accent, fontWeight: '700' }}>
                  Remaining: Rs. {(item.outstanding_balance ?? 0).toLocaleString()}
                </Text>
                <Pressable
                  onPress={() => {
                    setEditingCustId(item.id);
                    setCustName(item.name);
                    setCustPhone(item.phone ?? '');
                    setCustAddress(item.address ?? '');
                    setCustNotes(item.notes ?? '');
                    setCustActive(item.is_active);
                    setShowForm(true);
                  }}
                  hitSlop={8}
                >
                  <Ionicons name="create-outline" size={18} color={theme.textMuted} />
                </Pressable>
              </View>
            </View>
            <Text style={{ color: theme.textMuted, marginTop: 4, fontSize: 12 }}>
              Billed: Rs. {Number(item.total_billed ?? 0).toLocaleString()} · Paid: Rs. {Number(item.total_paid ?? 0).toLocaleString()}
            </Text>
            {item.phone || item.address || item.notes ? (
              <Text style={{ color: theme.textMuted, marginTop: 2, fontSize: 11 }}>
                {[item.phone, item.address, item.notes].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
          </Card>
        ))
      )}
    </ScrollView>
  );
}
