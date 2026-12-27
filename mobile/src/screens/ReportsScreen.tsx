import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { Card, EmptyState } from '../components/ui';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { ReportCatalogItem, ReportResult } from '../types';

type PeriodMode = 'monthly' | 'quarterly' | 'yearly';

const MONTHS = [
  { num: 12, label: 'Dec' },
  { num: 11, label: 'Nov' },
  { num: 10, label: 'Oct' },
  { num: 9, label: 'Sep' },
  { num: 8, label: 'Aug' },
  { num: 7, label: 'Jul' },
  { num: 6, label: 'Jun' },
  { num: 5, label: 'May' },
  { num: 4, label: 'Apr' },
  { num: 3, label: 'Mar' },
  { num: 2, label: 'Feb' },
  { num: 1, label: 'Jan' },
] as const;

const QUARTERS = [
  { num: 1, label: 'Q1 (Jan–Mar)', startMonth: 1, endMonth: 3 },
  { num: 2, label: 'Q2 (Apr–Jun)', startMonth: 4, endMonth: 6 },
  { num: 3, label: 'Q3 (Jul–Sep)', startMonth: 7, endMonth: 9 },
  { num: 4, label: 'Q4 (Oct–Dec)', startMonth: 10, endMonth: 12 },
] as const;

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function lastDayOfMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

export default function ReportsScreen() {
  const { theme } = useTheme();
  const now = useMemo(() => new Date(), []);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('monthly');
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [quarter, setQuarter] = useState<number>(Math.floor(now.getMonth() / 3) + 1);

  const [catalog, setCatalog] = useState<ReportCatalogItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>('profit_loss');
  const [report, setReport] = useState<ReportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { from, to, periodLabel } = useMemo(() => {
    if (periodMode === 'monthly') {
      const mLabel = MONTHS.find((m) => m.num === month)?.label ?? '';
      return {
        from: `${year}-${pad2(month)}-01`,
        to: `${year}-${pad2(month)}-${pad2(lastDayOfMonth(year, month))}`,
        periodLabel: `${mLabel} ${year}`,
      };
    }
    if (periodMode === 'quarterly') {
      const q = QUARTERS.find((x) => x.num === quarter) ?? QUARTERS[0];
      return {
        from: `${year}-${pad2(q.startMonth)}-01`,
        to: `${year}-${pad2(q.endMonth)}-${pad2(lastDayOfMonth(year, q.endMonth))}`,
        periodLabel: `${q.label} ${year}`,
      };
    }
    return {
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      periodLabel: `Full Year ${year}`,
    };
  }, [periodMode, year, month, quarter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      if (catalog.length === 0) {
        const [cat, rep] = await Promise.all([
          api<ReportCatalogItem[]>('/reports'),
          api<ReportResult>(`/reports/${selectedKey}${qs}`),
        ]);
        setCatalog(cat);
        setReport(rep);
      } else {
        const rep = await api<ReportResult>(`/reports/${selectedKey}${qs}`);
        setReport(rep);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load report.');
    } finally {
      setLoading(false);
    }
  }, [selectedKey, from, to, catalog.length]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      {error ? <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}

      {/* Period Mode + Year Selector */}
      <Card style={{ padding: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
            {(['monthly', 'quarterly', 'yearly'] as const).map((m) => {
              const active = periodMode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setPeriodMode(m)}
                  style={[
                    s.modePill,
                    { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border },
                  ]}
                >
                  <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '800', fontSize: 12, textTransform: 'capitalize' }}>
                    {m}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 }}>
            <Pressable onPress={() => setYear((y) => y - 1)} hitSlop={8} style={[s.yearBtn, { borderColor: theme.border, backgroundColor: theme.surfaceAlt }]}>
              <Ionicons name="chevron-back" size={16} color={theme.text} />
            </Pressable>
            <Text style={{ color: theme.text, fontWeight: '900', fontSize: 13 }}>{year}</Text>
            <Pressable onPress={() => setYear((y) => y + 1)} hitSlop={8} style={[s.yearBtn, { borderColor: theme.border, backgroundColor: theme.surfaceAlt }]}>
              <Ionicons name="chevron-forward" size={16} color={theme.text} />
            </Pressable>
          </View>
        </View>

        {periodMode === 'monthly' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {MONTHS.map((m) => {
              const active = month === m.num;
              return (
                <Pressable
                  key={m.num}
                  onPress={() => setMonth(m.num)}
                  style={[
                    s.subPill,
                    { backgroundColor: active ? theme.primary : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border },
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : theme.textMuted, fontWeight: '800', fontSize: 12 }}>
                    {m.label} {year}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {periodMode === 'quarterly' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {QUARTERS.map((q) => {
              const active = quarter === q.num;
              return (
                <Pressable
                  key={q.num}
                  onPress={() => setQuarter(q.num)}
                  style={[
                    s.subPill,
                    { flexGrow: 1, alignItems: 'center', backgroundColor: active ? theme.primary : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border },
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : theme.textMuted, fontWeight: '800', fontSize: 12 }}>
                    {q.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Card>

      {/* 16 Report Types */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {catalog.map((c) => {
          const active = c.key === selectedKey;
          return (
            <Pressable
              key={c.key}
              onPress={() => setSelectedKey(c.key)}
              style={[
                s.pill,
                { backgroundColor: active ? theme.accent : theme.surface, borderColor: active ? theme.accent : theme.border },
              ]}
            >
              <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>{c.title}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {report ? (
        <>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16, flex: 1 }}>{report.title}</Text>
              <View style={{ backgroundColor: `${theme.accent}22`, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 }}>
                <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 11 }}>{periodLabel}</Text>
              </View>
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
              Period: {report.from} → {report.to}
            </Text>
            <View style={{ marginTop: 12, gap: 6 }}>
              {Object.entries(report.summary).map(([k, v]) => (
                <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <Text style={{ color: theme.textMuted, fontSize: 13, textTransform: 'capitalize' }}>
                    {k.replace(/_/g, ' ')}
                  </Text>
                  <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 13 }}>{String(v)}</Text>
                </View>
              ))}
            </View>
          </Card>

          {Array.isArray(report.rows) && report.rows.length > 0 ? (
            <Card>
              <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 8 }}>
                Records ({report.rows.length})
              </Text>
              {report.rows.slice(0, 25).map((r: any, idx: number) => (
                <View key={r.id ?? idx} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <Text style={{ color: theme.text, fontSize: 12 }}>
                    {Object.entries(r)
                      .filter(([k, val]) => val !== null && typeof val !== 'object' && !['farm_id', 'created_by', 'updated_by', 'created_at', 'updated_at'].includes(k))
                      .slice(0, 4)
                      .map(([k, val]) => `${k.replace(/_/g, ' ')}: ${val}`)
                      .join(' · ')}
                  </Text>
                </View>
              ))}
            </Card>
          ) : (
            <EmptyState title="No detailed rows" message={`No records found for ${periodLabel}. Summary totals are shown above.`} />
          )}
        </>
      ) : (
        <EmptyState title="Loading reports..." message="Select any of the 16 V1 farm reports above." />
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  pill: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.md, borderWidth: 1 },
  modePill: { flex: 1, paddingVertical: 7, borderRadius: radius.md, borderWidth: 1, alignItems: 'center' },
  subPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.md, borderWidth: 1 },
  yearBtn: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
