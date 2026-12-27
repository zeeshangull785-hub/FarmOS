import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { Button, Card, EmptyState, Field, StatCard } from '../components/ui';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { FinanceSummary, FinancialTransaction, Paginated } from '../types';

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function FinanceScreen() {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [items, setItems] = useState<FinancialTransaction[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [showForm, setShowForm] = useState(false);

  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState('operating');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayStr());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = filterType === 'all' ? '' : `?type=${filterType}`;
      const [sum, list] = await Promise.all([
        api<FinanceSummary>('/finance/summary'),
        api<Paginated<FinancialTransaction>>(`/finance/transactions${q}`),
      ]);
      setSummary(sum);
      setItems(list.items);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load finance data.');
    } finally {
      setLoading(false);
    }
  }, [filterType]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const save = async () => {
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) return setError('Enter a valid amount greater than 0.');
    setSaving(true);
    setError(null);
    try {
      await api('/finance/transactions', {
        method: 'POST',
        body: {
          type: txType,
          category: category.trim() || (txType === 'income' ? 'other_income' : 'other_expense'),
          transaction_date: date,
          amount: amt,
          description: description.trim() || null,
        },
      });
      setAmount('');
      setDescription('');
      setShowForm(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      {error ? <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatCard label="Month Income" value={summary ? `Rs. ${summary.total_income.toLocaleString()}` : null} />
        <StatCard label="Month Expenses" value={summary ? `Rs. ${summary.total_expenses.toLocaleString()}` : null} />
      </View>
      <StatCard
        label="Net Profit / Loss"
        value={summary ? `Rs. ${summary.net_profit.toLocaleString()}` : null}
        hint={summary ? `${summary.from} → ${summary.to}` : undefined}
      />

      <Button title={showForm ? 'Close Form' : '+ Add Income / Expense'} onPress={() => setShowForm((v) => !v)} />

      {showForm ? (
        <Card>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
            {(['expense', 'income'] as const).map((t) => (
              <Pressable
                key={t}
                onPress={() => {
                  setTxType(t);
                  setCategory(t === 'income' ? 'other_income' : 'operating');
                }}
                style={[
                  s.chip,
                  { backgroundColor: txType === t ? theme.accent : theme.surfaceAlt, borderColor: txType === t ? theme.accent : theme.border },
                ]}
              >
                <Text style={{ color: txType === t ? theme.onAccent : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>{t}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Category" value={category} onChangeText={setCategory} placeholder="feed / medicines / operating / animal_sales" />
          <Field label="Amount (Rs.) *" value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="5000" />
          <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
          <Field label="Description" value={description} onChangeText={setDescription} placeholder="Details" />
          <Button title="Save Transaction" loading={saving} onPress={save} />
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['all', 'income', 'expense'] as const).map((f) => (
          <Pressable
            key={f}
            onPress={() => setFilterType(f)}
            style={[
              s.chip,
              { flex: 1, alignItems: 'center', backgroundColor: filterType === f ? theme.accent : theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={{ color: filterType === f ? theme.onAccent : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>{f}</Text>
          </Pressable>
        ))}
      </View>

      {items.length ? (
        items.map((tx) => (
          <Card key={tx.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14, flex: 1 }}>
                {tx.description || tx.category}
              </Text>
              <Text style={{ color: tx.type === 'income' ? theme.accent : theme.warning, fontWeight: '800', fontSize: 15 }}>
                {tx.type === 'income' ? '+' : '-'} Rs. {Number(tx.amount).toLocaleString()}
              </Text>
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
              {tx.transaction_date} · {tx.category} · {tx.payment_status.toUpperCase()}
              {tx.source_type ? ` · auto-linked (${tx.source_type})` : ''}
            </Text>
          </Card>
        ))
      ) : (
        <EmptyState title="No financial transactions yet" message="Milk sales, feed purchases, and vet costs auto-link here." />
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.md, borderWidth: 1 },
});
