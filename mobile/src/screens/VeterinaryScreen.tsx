import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError, getApiErrorMessage } from '../api/client';
import { Button, Card, EmptyState, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import {
  Animal,
  AnimalHealthRecord,
  BreedingRecord,
  Doctor,
  DoctorVisit,
  Medicine,
  MedicineUsage,
  Paginated,
  VaccinationRecord,
} from '../types';

type TabKey = 'visits' | 'health' | 'medicines' | 'vaccines' | 'breeding';

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function VeterinaryScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [tab, setTab] = useState<TabKey>('visits');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [animals, setAnimals] = useState<Animal[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [visits, setVisits] = useState<DoctorVisit[]>([]);
  const [healthRecords, setHealthRecords] = useState<AnimalHealthRecord[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [usages, setUsages] = useState<MedicineUsage[]>([]);
  const [withdrawals, setWithdrawals] = useState<MedicineUsage[]>([]);
  const [vaccinations, setVaccinations] = useState<VaccinationRecord[]>([]);
  const [breedings, setBreedings] = useState<BreedingRecord[]>([]);

  // Shared selectors & list filters (matches MilkProductionScreen animal filter)
  const [filterAnimalId, setFilterAnimalId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedAnimalId, setSelectedAnimalId] = useState<number | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState<number | null>(null);
  const [selectedMedicineId, setSelectedMedicineId] = useState<number | null>(null);

  // Visit / Doctor form
  const [addingDoctor, setAddingDoctor] = useState(false);
  const [editingVisitId, setEditingVisitId] = useState<number | null>(null);
  const [editingHealthId, setEditingHealthId] = useState<number | null>(null);
  const [editingVaccineId, setEditingVaccineId] = useState<number | null>(null);
  const [docName, setDocName] = useState('');
  const [docPhone, setDocPhone] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('');
  const [visitDate, setVisitDate] = useState(todayStr());
  const [visitReason, setVisitReason] = useState('');
  const [visitDiagnosis, setVisitDiagnosis] = useState('');
  const [visitFee, setVisitFee] = useState('');
  const [visitFollowUp, setVisitFollowUp] = useState('');

  // Health form
  const [conditionName, setConditionName] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');

  // Medicine / Usage form
  const [addingMedicine, setAddingMedicine] = useState(false);
  const [medName, setMedName] = useState('');
  const [medUnit, setMedUnit] = useState('ml');
  const [medInitQty, setMedInitQty] = useState('');
  const [medUnitCost, setMedUnitCost] = useState('');
  const [usageQty, setUsageQty] = useState('');
  const [usageDosage, setUsageDosage] = useState('');
  const [withdrawalDays, setWithdrawalDays] = useState('');
  const [withdrawalNotes, setWithdrawalNotes] = useState('');

  // Vaccination form
  const [vaccineName, setVaccineName] = useState('');
  const [vaccineDose, setVaccineDose] = useState('');
  const [vaccineCost, setVaccineCost] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');

  // Breeding form
  const [breedingDate, setBreedingDate] = useState(todayStr());
  const [breedingMethod, setBreedingMethod] = useState<'ai' | 'natural'>('ai');
  const [sireDetails, setSireDetails] = useState('');
  const [expectedCalving, setExpectedCalving] = useState('');

  const can = (perm: string) =>
    !!user && (user.role === 'admin' || user.permissions.includes('*') || user.permissions.includes(perm));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams({ per_page: '50' });
      if (filterAnimalId) q.set('animal_id', String(filterAnimalId));
      if (searchQuery.trim()) q.set('search', searchQuery.trim());
      const qs = q.toString();

      const reqs: Promise<void>[] = [];
      if (can('animals.read') && animals.length === 0) {
        reqs.push(
          api<Paginated<Animal>>('/animals?per_page=100').then((r) => {
            setAnimals(r.items);
            setSelectedAnimalId((prev) => prev ?? (r.items.length ? r.items[0].id : null));
          }),
        );
      }
      if (can('animals.read') && (tab === 'medicines' || tab === 'visits')) {
        reqs.push(api<MedicineUsage[]>('/milk-withdrawals').then(setWithdrawals));
      }
      if (can('vet.read') && tab === 'visits') {
        if (doctors.length === 0) {
          reqs.push(
            api<Paginated<Doctor>>('/doctors?per_page=100').then((r) => {
              setDoctors(r.items);
              setSelectedDoctorId((prev) => prev ?? (r.items.length ? r.items[0].id : null));
            }),
          );
        }
        reqs.push(api<Paginated<DoctorVisit>>(`/doctor-visits?${qs}`).then((r) => setVisits(r.items)));
      }
      if (can('vet.read') && tab === 'health') {
        if (doctors.length === 0) {
          reqs.push(
            api<Paginated<Doctor>>('/doctors?per_page=100').then((r) => {
              setDoctors(r.items);
              setSelectedDoctorId((prev) => prev ?? (r.items.length ? r.items[0].id : null));
            }),
          );
        }
        reqs.push(api<Paginated<AnimalHealthRecord>>(`/health-records?${qs}`).then((r) => setHealthRecords(r.items)));
      }
      if (can('medicines.read') && tab === 'medicines') {
        reqs.push(
          api<Paginated<Medicine>>('/medicines?per_page=100').then((r) => {
            setMedicines(r.items);
            setSelectedMedicineId((prev) => prev ?? (r.items.length ? r.items[0].id : null));
          }),
        );
        reqs.push(api<Paginated<MedicineUsage>>(`/medicine-usages?${qs}`).then((r) => setUsages(r.items)));
      }
      if (can('vaccinations.read') && tab === 'vaccines') {
        if (can('vet.read') && doctors.length === 0) {
          reqs.push(
            api<Paginated<Doctor>>('/doctors?per_page=100').then((r) => {
              setDoctors(r.items);
              setSelectedDoctorId((prev) => prev ?? (r.items.length ? r.items[0].id : null));
            }),
          );
        }
        reqs.push(api<Paginated<VaccinationRecord>>(`/vaccinations?${qs}`).then((r) => setVaccinations(r.items)));
      }
      if (can('breeding.read') && tab === 'breeding') {
        reqs.push(api<Paginated<BreedingRecord>>(`/breeding-records?${qs}`).then((r) => setBreedings(r.items)));
      }
      await Promise.all(reqs);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load veterinary data.');
    } finally {
      setLoading(false);
    }
  }, [tab, filterAnimalId, searchQuery]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const notify = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 3500);
  };

  const saveDoctor = async () => {
    setSaving(true);
    setError(null);
    try {
      await api('/doctors', {
        method: 'POST',
        body: {
          name: docName.trim(),
          phone: docPhone.trim(),
          specialty: docSpecialty.trim() || null,
        },
      });
      setDocName('');
      setDocPhone('');
      setDocSpecialty('');
      setAddingDoctor(false);
      notify('Doctor added.');
      load();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Failed to add doctor.'));
    } finally {
      setSaving(false);
    }
  };

  const saveVisit = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        doctor_id: selectedDoctorId,
        animal_id: selectedAnimalId,
        visit_date: visitDate,
        reason: visitReason.trim(),
        diagnosis: visitDiagnosis.trim() || null,
        service_fee: visitFee ? parseFloat(visitFee) : 0,
        follow_up_date: visitFollowUp.trim() || null,
      };
      if (editingVisitId) {
        await api(`/doctor-visits/${editingVisitId}`, { method: 'PUT', body: payload });
      } else {
        await api('/doctor-visits', { method: 'POST', body: payload });
      }
      setEditingVisitId(null);
      setVisitReason('');
      setVisitDiagnosis('');
      setVisitFee('');
      setVisitFollowUp('');
      setShowForm(false);
      notify(editingVisitId ? 'Visit updated & doctor notified.' : 'Doctor visit recorded.');
      load();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Failed to save visit.'));
    } finally {
      setSaving(false);
    }
  };

  const saveHealth = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        animal_id: selectedAnimalId,
        doctor_id: selectedDoctorId,
        recorded_date: todayStr(),
        condition_name: conditionName.trim(),
        symptoms: symptoms.trim() || null,
        treatment_plan: treatmentPlan.trim() || null,
      };
      if (editingHealthId) {
        await api(`/health-records/${editingHealthId}`, { method: 'PUT', body: payload });
      } else {
        await api('/health-records', { method: 'POST', body: payload });
      }
      setEditingHealthId(null);
      setConditionName('');
      setSymptoms('');
      setTreatmentPlan('');
      setShowForm(false);
      notify(editingHealthId ? 'Health record updated & doctor notified.' : 'Health record saved.');
      load();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Failed to save health record.'));
    } finally {
      setSaving(false);
    }
  };

  const saveMedicine = async () => {
    if (!medName.trim()) return setError('Medicine name is required.');
    setSaving(true);
    setError(null);
    try {
      await api('/medicines', {
        method: 'POST',
        body: {
          name: medName.trim(),
          category: 'other',
          unit: medUnit.trim() || 'ml',
          initial_quantity: medInitQty ? parseFloat(medInitQty) : 0,
          default_unit_cost: medUnitCost ? parseFloat(medUnitCost) : null,
        },
      });
      setMedName('');
      setMedInitQty('');
      setMedUnitCost('');
      setAddingMedicine(false);
      notify('Medicine added to catalogue.');
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to add medicine.');
    } finally {
      setSaving(false);
    }
  };

  const saveUsage = async () => {
    if (!selectedAnimalId || !selectedMedicineId || !usageQty) {
      return setError('Select animal, medicine, and quantity.');
    }
    setSaving(true);
    setError(null);
    try {
      await api('/medicine-usages', {
        method: 'POST',
        body: {
          animal_id: selectedAnimalId,
          medicine_id: selectedMedicineId,
          doctor_id: selectedDoctorId,
          usage_date: todayStr(),
          quantity: parseFloat(usageQty),
          dosage: usageDosage.trim() || null,
          withdrawal_days: withdrawalDays.trim() ? parseInt(withdrawalDays, 10) : null,
          withdrawal_notes: withdrawalNotes.trim() || null,
        },
      });
      setUsageQty('');
      setUsageDosage('');
      setWithdrawalDays('');
      setWithdrawalNotes('');
      setShowForm(false);
      notify('Medicine usage recorded and stock updated.');
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to record usage.');
    } finally {
      setSaving(false);
    }
  };

  const saveVaccination = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        animal_id: selectedAnimalId,
        doctor_id: selectedDoctorId,
        vaccine_name: vaccineName.trim(),
        vaccination_date: todayStr(),
        dose: vaccineDose.trim() || null,
        cost: vaccineCost ? parseFloat(vaccineCost) : 0,
        next_due_date: nextDueDate.trim() || null,
      };
      if (editingVaccineId) {
        await api(`/vaccinations/${editingVaccineId}`, { method: 'PUT', body: payload });
      } else {
        await api('/vaccinations', { method: 'POST', body: payload });
      }
      setEditingVaccineId(null);
      setVaccineName('');
      setVaccineDose('');
      setVaccineCost('');
      setNextDueDate('');
      setShowForm(false);
      notify(editingVaccineId ? 'Vaccination updated & doctor notified.' : 'Vaccination recorded.');
      load();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Failed to save vaccination.'));
    } finally {
      setSaving(false);
    }
  };

  const saveBreeding = async () => {
    if (!selectedAnimalId) return setError('Select an animal.');
    setSaving(true);
    setError(null);
    try {
      await api('/breeding-records', {
        method: 'POST',
        body: {
          animal_id: selectedAnimalId,
          breeding_date: breedingDate,
          method: breedingMethod,
          sire_details: sireDetails.trim() || null,
          expected_calving_date: expectedCalving.trim() || null,
          pregnancy_status: expectedCalving.trim() ? 'pregnant' : 'pending',
        },
      });
      setSireDetails('');
      setExpectedCalving('');
      setShowForm(false);
      notify('Breeding record saved.');
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save breeding record.');
    } finally {
      setSaving(false);
    }
  };

  const filteredPickerAnimals = pickerSearch.trim()
    ? animals.filter(
        (a) =>
          a.tag_number.toLowerCase().includes(pickerSearch.trim().toLowerCase()) ||
          (a.name ?? '').toLowerCase().includes(pickerSearch.trim().toLowerCase()) ||
          a.breed.toLowerCase().includes(pickerSearch.trim().toLowerCase()),
      )
    : animals;

  const renderAnimalPicker = () => (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>
        Select Animal ({filteredPickerAnimals.length})
      </Text>
      <TextInput
        value={pickerSearch}
        onChangeText={setPickerSearch}
        placeholder="Search animal tag or name..."
        placeholderTextColor={theme.textMuted}
        style={[s.searchInput, { color: theme.text, backgroundColor: theme.surfaceAlt, borderColor: theme.border, marginBottom: 8 }]}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {filteredPickerAnimals.map((a) => {
          const active = selectedAnimalId === a.id;
          return (
            <Pressable
              key={a.id}
              onPress={() => setSelectedAnimalId(a.id)}
              style={[
                s.chip,
                { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border },
              ]}
            >
              <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>
                #{a.tag_number} {a.name ?? ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'visits', label: 'Visits' },
    { key: 'health', label: 'Health' },
    { key: 'medicines', label: 'Meds' },
    { key: 'vaccines', label: 'Vaccines' },
    { key: 'breeding', label: 'Breeding' },
  ];

  const renderDoctorPicker = () =>
    doctors.length > 0 ? (
      <View style={{ marginBottom: spacing.md }}>
        <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Assign Doctor (sends alert)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {doctors.map((d) => {
            const active = selectedDoctorId === d.id;
            return (
              <Pressable
                key={d.id}
                onPress={() => setSelectedDoctorId(active ? null : d.id)}
                style={[
                  s.chip,
                  { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border },
                ]}
              >
                <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>{d.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    ) : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      {/* Active Milk Withdrawal Warning Banner */}
      {withdrawals.length > 0 ? (
        <Card style={{ borderColor: theme.warning, backgroundColor: `${theme.warning}16` }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Ionicons name="warning" size={18} color={theme.warning} />
            <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 14 }}>
              Milk Withdrawal Active ({withdrawals.length})
            </Text>
          </View>
          {withdrawals.slice(0, 3).map((w) => (
            <Text key={w.id} style={{ color: theme.text, fontSize: 12, marginTop: 2 }}>
              • #{w.animal?.tag_number} ({w.medicine?.name}) — hold milk until {w.withdrawal_ends_at}
            </Text>
          ))}
        </Card>
      ) : null}

      {/* Segmented Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => {
                setTab(t.key);
                setShowForm(false);
                setError(null);
              }}
              style={[
                s.tabPill,
                { backgroundColor: active ? theme.accent : theme.surface, borderColor: active ? theme.accent : theme.border },
              ]}
            >
              <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 13 }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Live Animal Search + Animal Filter Bar (same workflow as Milk Production) */}
      <View style={{ gap: 8 }}>
        <View style={[s.searchRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search animal tag, name, vaccine, reason..."
            placeholderTextColor={theme.textMuted}
            style={{ flex: 1, color: theme.text, fontSize: 14, paddingVertical: 8 }}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {animals.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Pressable
              onPress={() => setFilterAnimalId(null)}
              style={[
                s.chip,
                { backgroundColor: filterAnimalId === null ? theme.primary : theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={{ color: filterAnimalId === null ? '#fff' : theme.textMuted, fontWeight: '700', fontSize: 12 }}>
                All Animals
              </Text>
            </Pressable>
            {animals.map((a) => {
              const active = filterAnimalId === a.id;
              return (
                <Pressable
                  key={`flt-${a.id}`}
                  onPress={() => {
                    setFilterAnimalId(a.id);
                    setSelectedAnimalId(a.id);
                  }}
                  style={[
                    s.chip,
                    { backgroundColor: active ? theme.primary : theme.surface, borderColor: active ? theme.accent : theme.border },
                  ]}
                >
                  <Text style={{ color: active ? '#fff' : theme.textMuted, fontWeight: '700', fontSize: 12 }}>
                    #{a.tag_number} {a.name ?? ''}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {error ? <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}
      {success ? <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '700' }}>{success}</Text> : null}

      {/* Action Bar — balanced 3D buttons, only active button is highlighted */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button
            title={showForm ? 'Close Form' : `+ New ${tabs.find((x) => x.key === tab)?.label} Entry`}
            variant={showForm ? 'primary' : 'ghost'}
            onPress={() => {
              setAddingDoctor(false);
              setAddingMedicine(false);
              setEditingVisitId(null);
              setEditingHealthId(null);
              setEditingVaccineId(null);
              setError(null);
              setShowForm((v) => !v);
            }}
          />
        </View>
        {tab === 'visits' ? (
          <View style={{ flex: 1 }}>
            <Button
              title={addingDoctor ? 'Close Doctor' : '+ Add Doctor'}
              variant={addingDoctor ? 'primary' : 'ghost'}
              onPress={() => {
                setShowForm(false);
                setError(null);
                setAddingDoctor((v) => !v);
              }}
            />
          </View>
        ) : null}
        {tab === 'medicines' ? (
          <View style={{ flex: 1 }}>
            <Button
              title={addingMedicine ? 'Close Med' : '+ Add Med'}
              variant={addingMedicine ? 'primary' : 'ghost'}
              onPress={() => {
                setShowForm(false);
                setError(null);
                setAddingMedicine((v) => !v);
              }}
            />
          </View>
        ) : null}
      </View>

      {/* Add Doctor Form */}
      {tab === 'visits' && addingDoctor ? (
        <Card>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Add Veterinarian</Text>
          <Field label="Doctor Name" required value={docName} onChangeText={setDocName} placeholder="Dr. Ahmed" />
          <Field label="Phone" required value={docPhone} onChangeText={setDocPhone} keyboardType="phone-pad" placeholder="0300-1234567" />
          <Field label="Specialty" value={docSpecialty} onChangeText={setDocSpecialty} placeholder="Large Animal Vet" />
          <Button title="Save Doctor" loading={saving} onPress={saveDoctor} />
        </Card>
      ) : null}

      {/* Add Medicine Form */}
      {tab === 'medicines' && addingMedicine ? (
        <Card>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Add Medicine to Catalogue</Text>
          <Field label="Medicine Name *" value={medName} onChangeText={setMedName} placeholder="Oxytetracycline" />
          <Field label="Unit" value={medUnit} onChangeText={setMedUnit} placeholder="ml / tablet / dose" />
          <Field label="Opening Stock" value={medInitQty} onChangeText={setMedInitQty} keyboardType="numeric" placeholder="100" />
          <Field label="Unit Cost" value={medUnitCost} onChangeText={setMedUnitCost} keyboardType="numeric" placeholder="50" />
          <Button title="Save Medicine" loading={saving} onPress={saveMedicine} />
        </Card>
      ) : null}

      {/* Main Entry Forms */}
      {showForm && tab === 'visits' ? (
        <Card>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>
            {editingVisitId ? 'Edit Visit / Assign Doctor' : 'Record Doctor Visit'}
          </Text>
          {renderAnimalPicker()}
          {renderDoctorPicker()}
          <Field label="Visit Date (YYYY-MM-DD)" required value={visitDate} onChangeText={setVisitDate} />
          <Field label="Reason *" value={visitReason} onChangeText={setVisitReason} placeholder="Fever / routine checkup" />
          <Field label="Diagnosis" value={visitDiagnosis} onChangeText={setVisitDiagnosis} placeholder="Veterinary findings" />
          <Field label="Service Fee" value={visitFee} onChangeText={setVisitFee} keyboardType="numeric" placeholder="0" />
          <Field label="Follow-up Date (optional)" value={visitFollowUp} onChangeText={setVisitFollowUp} placeholder="YYYY-MM-DD" />
          <Button title={editingVisitId ? 'Update Visit' : 'Save Visit'} loading={saving} onPress={saveVisit} />
        </Card>
      ) : null}

      {showForm && tab === 'health' ? (
        <Card>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>
            {editingHealthId ? 'Edit Health Record / Assign Doctor' : 'Record Illness / Treatment'}
          </Text>
          {renderAnimalPicker()}
          {renderDoctorPicker()}
          <Field label="Condition / Illness *" value={conditionName} onChangeText={setConditionName} placeholder="Mastitis" />
          <Field label="Symptoms" value={symptoms} onChangeText={setSymptoms} placeholder="Swelling, reduced milk" />
          <Field label="Treatment Plan" value={treatmentPlan} onChangeText={setTreatmentPlan} placeholder="Vet-prescribed course" />
          <Button title={editingHealthId ? 'Update Health Record' : 'Save Health Record'} loading={saving} onPress={saveHealth} />
        </Card>
      ) : null}

      {showForm && tab === 'medicines' ? (
        <Card>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Record Medicine Usage</Text>
          {renderAnimalPicker()}
          <View style={{ marginBottom: spacing.md }}>
            <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Medicine</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {medicines.map((m) => {
                const active = selectedMedicineId === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setSelectedMedicineId(m.id)}
                    style={[
                      s.chip,
                      { backgroundColor: active ? theme.accent : theme.surfaceAlt, borderColor: active ? theme.accent : theme.border },
                    ]}
                  >
                    <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>
                      {m.name} ({m.inventory_item?.current_stock ?? 0} {m.unit})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          <Field label="Quantity Used *" value={usageQty} onChangeText={setUsageQty} keyboardType="numeric" placeholder="10" />
          <Field label="Dosage (vet-prescribed)" value={usageDosage} onChangeText={setUsageDosage} placeholder="10 ml IM" />
          <Field
            label="Milk Withdrawal Days (only if prescribed by vet)"
            value={withdrawalDays}
            onChangeText={setWithdrawalDays}
            keyboardType="numeric"
            placeholder="Leave empty if none"
          />
          <Field label="Withdrawal Notes" value={withdrawalNotes} onChangeText={setWithdrawalNotes} placeholder="Discard milk per vet guidance" />
          <Button title="Save Usage & Deduct Stock" loading={saving} onPress={saveUsage} />
        </Card>
      ) : null}

      {showForm && tab === 'vaccines' ? (
        <Card>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>
            {editingVaccineId ? 'Edit Vaccination / Assign Doctor' : 'Record Vaccination'}
          </Text>
          {renderAnimalPicker()}
          {renderDoctorPicker()}
          <Field label="Vaccine Name *" value={vaccineName} onChangeText={setVaccineName} placeholder="FMD Vaccine" />
          <Field label="Dose" value={vaccineDose} onChangeText={setVaccineDose} placeholder="2 ml" />
          <Field label="Cost" value={vaccineCost} onChangeText={setVaccineCost} keyboardType="numeric" placeholder="0" />
          <Field label="Next Due Date (optional)" value={nextDueDate} onChangeText={setNextDueDate} placeholder="YYYY-MM-DD" />
          <Button title={editingVaccineId ? 'Update Vaccination' : 'Save Vaccination'} loading={saving} onPress={saveVaccination} />
        </Card>
      ) : null}

      {showForm && tab === 'breeding' ? (
        <Card>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Record Breeding</Text>
          {renderAnimalPicker()}
          <Field label="Breeding Date (YYYY-MM-DD)" value={breedingDate} onChangeText={setBreedingDate} />
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
            {(['ai', 'natural'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setBreedingMethod(m)}
                style={[
                  s.chip,
                  {
                    backgroundColor: breedingMethod === m ? theme.accent : theme.surfaceAlt,
                    borderColor: breedingMethod === m ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text style={{ color: breedingMethod === m ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>
                  {m === 'ai' ? 'Artificial Insemination' : 'Natural'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Field label="Sire Details" value={sireDetails} onChangeText={setSireDetails} placeholder="Bull ID / semen batch" />
          <Field label="Expected Calving Date (optional)" value={expectedCalving} onChangeText={setExpectedCalving} placeholder="YYYY-MM-DD" />
          <Button title="Save Breeding Record" loading={saving} onPress={saveBreeding} />
        </Card>
      ) : null}

      {/* Lists */}
      {tab === 'visits' ? (
        visits.length ? (
          visits.map((v) => (
            <Card key={v.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{v.reason}</Text>
                <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 12 }}>{v.visit_date}</Text>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                {v.animal ? `#${v.animal.tag_number} ${v.animal.name ?? ''}` : 'Farm-wide'}
                {v.doctor ? ` · ${v.doctor.name}` : ''}
                {Number(v.service_fee) > 0 ? ` · Fee: ${v.service_fee}` : ''}
              </Text>
              {v.diagnosis ? <Text style={{ color: theme.text, fontSize: 13, marginTop: 4 }}>Dx: {v.diagnosis}</Text> : null}
              {v.follow_up_date ? (
                <Text style={{ color: theme.warning, fontSize: 12, marginTop: 4 }}>Follow-up: {v.follow_up_date}</Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Button
                    title={v.doctor ? 'Edit / Doctor' : 'Assign Doctor'}
                    variant="ghost"
                    onPress={() => {
                      setAddingDoctor(false);
                      setEditingVisitId(v.id);
                      setSelectedAnimalId(v.animal_id);
                      setSelectedDoctorId(v.doctor_id);
                      setVisitDate(v.visit_date);
                      setVisitReason(v.reason);
                      setVisitDiagnosis(v.diagnosis ?? '');
                      setVisitFee(String(v.service_fee ?? ''));
                      setVisitFollowUp(v.follow_up_date ?? '');
                      setShowForm(true);
                    }}
                  />
                </View>
                {v.status === 'scheduled' ? (
                  <View style={{ flex: 1 }}>
                    <Button
                      title="✓ Mark Done"
                      onPress={async () => {
                        try {
                          await api(`/doctor-visits/${v.id}`, { method: 'PUT', body: { status: 'completed' } });
                          notify('Visit marked completed.');
                          load();
                        } catch (e) {
                          setError(e instanceof ApiError ? e.message : 'Failed to update visit.');
                        }
                      }}
                    />
                  </View>
                ) : null}
              </View>
            </Card>
          ))
        ) : (
          <EmptyState title="No doctor visits yet" message="Record a farm or animal veterinary visit above." />
        )
      ) : null}

      {tab === 'health' ? (
        healthRecords.length ? (
          healthRecords.map((h) => (
            <Card key={h.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{h.condition_name}</Text>
                <Text style={{ color: h.status === 'recovered' ? theme.accent : theme.warning, fontWeight: '700', fontSize: 12 }}>
                  {h.status.toUpperCase()}
                </Text>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                #{h.animal?.tag_number} · {h.recorded_date}
              </Text>
              {h.treatment_plan ? <Text style={{ color: theme.text, fontSize: 13, marginTop: 4 }}>{h.treatment_plan}</Text> : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Button
                    title={h.doctor ? 'Edit / Doctor' : 'Assign Doctor'}
                    variant="ghost"
                    onPress={() => {
                      setEditingHealthId(h.id);
                      setSelectedAnimalId(h.animal_id);
                      setSelectedDoctorId(h.doctor_id ?? null);
                      setConditionName(h.condition_name);
                      setSymptoms(h.symptoms ?? '');
                      setTreatmentPlan(h.treatment_plan ?? '');
                      setShowForm(true);
                    }}
                  />
                </View>
                {h.status !== 'recovered' ? (
                  <View style={{ flex: 1 }}>
                    <Button
                      title="✓ Recovered"
                      onPress={async () => {
                        try {
                          await api(`/health-records/${h.id}`, { method: 'PUT', body: { status: 'recovered' } });
                          notify('Animal marked as recovered.');
                          load();
                        } catch (e) {
                          setError(e instanceof ApiError ? e.message : 'Failed to update status.');
                        }
                      }}
                    />
                  </View>
                ) : null}
              </View>
            </Card>
          ))
        ) : (
          <EmptyState title="No health records" message="Track animal illnesses, diagnoses, and treatments here." />
        )
      ) : null}

      {tab === 'medicines' ? (
        <>
          {medicines.length > 0 ? (
            <Card>
              <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14, marginBottom: 8 }}>Medicine Stock</Text>
              {medicines.map((m) => (
                <View key={m.id} style={s.row}>
                  <Text style={{ color: theme.text, fontWeight: '600' }}>{m.name}</Text>
                  <Text style={{ color: theme.accent, fontWeight: '700' }}>
                    {m.inventory_item?.current_stock ?? 0} {m.unit}
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}
          {usages.length ? (
            usages.map((u) => (
              <Card key={u.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>
                    {u.medicine?.name} · {u.quantity} {u.unit}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{u.usage_date}</Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                  Animal #{u.animal?.tag_number} {u.dosage ? `· ${u.dosage}` : ''}
                </Text>
                {u.withdrawal_ends_at ? (
                  <Text style={{ color: theme.warning, fontWeight: '700', fontSize: 12, marginTop: 4 }}>
                    Milk withdrawal until {u.withdrawal_ends_at}
                  </Text>
                ) : null}
              </Card>
            ))
          ) : (
            <EmptyState title="No medicine usage yet" message="Add medicines and record animal treatments above." />
          )}
        </>
      ) : null}

      {tab === 'vaccines' ? (
        vaccinations.length ? (
          vaccinations.map((v) => (
            <Card key={v.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{v.vaccine_name}</Text>
                <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 12 }}>{v.vaccination_date}</Text>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                #{v.animal?.tag_number} {v.animal?.name ?? ''} {v.doctor ? `· ${v.doctor.name}` : ''} {v.dose ? `· Dose: ${v.dose}` : ''}{' '}
                {v.next_due_date ? `· Next due: ${v.next_due_date}` : ''}
              </Text>
              <View style={{ marginTop: spacing.sm }}>
                <Button
                  title={v.doctor ? 'Edit / Change Doctor' : 'Edit / Assign Doctor'}
                  variant="ghost"
                  onPress={() => {
                    setEditingVaccineId(v.id);
                    setSelectedAnimalId(v.animal_id);
                    setSelectedDoctorId(v.doctor_id ?? null);
                    setVaccineName(v.vaccine_name);
                    setVaccineDose(v.dose ?? '');
                    setVaccineCost(String(v.cost ?? ''));
                    setNextDueDate(v.next_due_date ?? '');
                    setShowForm(true);
                  }}
                />
              </View>
            </Card>
          ))
        ) : (
          <EmptyState title="No vaccination records" message="Record vaccinations and schedule next due dates." />
        )
      ) : null}

      {tab === 'breeding' ? (
        breedings.length ? (
          breedings.map((b) => (
            <Card key={b.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                  #{b.animal?.tag_number} · {b.method.toUpperCase()}
                </Text>
                <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 12 }}>{b.pregnancy_status.toUpperCase()}</Text>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                Bred: {b.breeding_date}
                {b.expected_calving_date ? ` · Expected calving: ${b.expected_calving_date}` : ''}
                {b.actual_calving_date ? ` · Calved: ${b.actual_calving_date}` : ''}
              </Text>
            </Card>
          ))
        ) : (
          <EmptyState title="No breeding records" message="Track breeding, pregnancy checks, and calving history." />
        )
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  searchInput: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
});
