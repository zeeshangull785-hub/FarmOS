export type Role = 'admin' | 'staff' | 'doctor' | 'milkman';

export interface User {
  id: number;
  name: string;
  username: string;
  role: Role;
  farm_id: number | null;
  must_change_password?: boolean;
  permissions: string[];
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
  code?: string;
  errors: Record<string, string[]>;
  request_id?: string;
}

export interface LoginResult {
  token: string;
  expires_at: string;
  user: User;
}

export interface PageMeta {
  page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface Paginated<T, S = Record<string, unknown>> {
  items: T[];
  meta: PageMeta;
  summary?: S;
}

export type AnimalStatus = 'active' | 'sold' | 'deceased' | 'inactive';

export interface Animal {
  id: number;
  tag_number: string;
  name: string | null;
  breed: string;
  gender: 'female' | 'male';
  date_of_birth: string | null;
  estimated_age_months: number | null;
  purchase_date: string | null;
  purchase_price: string | null;
  sale_date?: string | null;
  sale_price?: string | null;
  buyer_name?: string | null;
  sale_notes?: string | null;
  status: AnimalStatus;
  notes: string | null;
}

export interface MilkProduction {
  id: number;
  animal_id: number;
  production_date: string;
  period: 'morning' | 'evening' | 'other';
  quantity: string;
  unit: string;
  notes: string | null;
  animal?: { id: number; tag_number: string; name: string | null; breed: string };
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  total_billed?: string | number | null;
  total_paid?: string | number | null;
  outstanding_balance?: number;
}

export interface MilkSale {
  id: number;
  customer_id: number | null;
  sale_date: string;
  quantity: string;
  unit: string;
  unit_price: string;
  total_amount: string;
  paid_amount: string;
  payment_status: 'paid' | 'partial' | 'outstanding';
  payment_method: string | null;
  payment_date: string | null;
  notes: string | null;
  customer?: { id: number; name: string; phone: string | null } | null;
}

export interface InventoryItem {
  id: number;
  name: string;
  category: 'feed' | 'medicine' | 'supply' | 'other';
  unit: string;
  current_stock: string;
  low_stock_threshold: string | null;
  notes: string | null;
}

export interface StockMovement {
  id: number;
  inventory_item_id: number;
  movement_type: 'in' | 'out' | 'adjustment' | 'disposal';
  quantity_delta: string;
  unit: string;
  total_cost: string | null;
  reason: string | null;
  occurred_at: string;
  item?: { id: number; name: string; category: string; unit: string };
}

export interface FeedType {
  id: number;
  inventory_item_id: number;
  name: string;
  category: 'green_fodder' | 'dry_fodder' | 'bhoosa' | 'wanda' | 'silage' | 'other';
  unit: string;
  inventory_item?: { id: number; current_stock: string; low_stock_threshold: string | null; unit: string };
}

export interface FeedPurchase {
  id: number;
  feed_type_id: number;
  supplier_name: string | null;
  purchase_date: string;
  quantity: string;
  unit: string;
  unit_cost: string;
  total_cost: string;
  notes: string | null;
  feed_type?: { id: number; name: string; category: string; unit: string };
}

export interface FeedConsumption {
  id: number;
  feed_type_id: number;
  animal_id: number | null;
  consumption_date: string;
  quantity: string;
  unit: string;
  group_label: string | null;
  notes: string | null;
  feed_type?: { id: number; name: string; category: string; unit: string };
  animal?: { id: number; tag_number: string; name: string | null } | null;
}

export interface Doctor {
  id: number;
  user_id: number | null;
  name: string;
  phone: string | null;
  specialty: string | null;
  clinic_name: string | null;
  license_number: string | null;
  notes: string | null;
  is_active: boolean;
}

export interface DoctorVisit {
  id: number;
  doctor_id: number | null;
  animal_id: number | null;
  visit_date: string;
  reason: string;
  findings: string | null;
  diagnosis: string | null;
  instructions: string | null;
  service_fee: string;
  follow_up_date: string | null;
  status: 'scheduled' | 'completed' | 'follow_up';
  doctor?: { id: number; name: string; specialty: string | null; phone?: string | null } | null;
  animal?: { id: number; tag_number: string; name: string | null; breed?: string } | null;
}

export interface AnimalHealthRecord {
  id: number;
  animal_id: number;
  doctor_id: number | null;
  doctor_visit_id: number | null;
  recorded_date: string;
  condition_name: string;
  symptoms: string | null;
  diagnosis: string | null;
  treatment_plan: string | null;
  treatment_date: string | null;
  follow_up_date: string | null;
  status: 'active' | 'recovering' | 'recovered' | 'chronic';
  notes: string | null;
  animal?: { id: number; tag_number: string; name: string | null; breed?: string };
  doctor?: { id: number; name: string; specialty: string | null } | null;
}

export interface Medicine {
  id: number;
  inventory_item_id: number;
  name: string;
  category: 'antibiotic' | 'anti_inflammatory' | 'antiparasitic' | 'vitamin' | 'vaccine' | 'antiseptic' | 'other';
  unit: string;
  default_unit_cost: string | null;
  notes: string | null;
  is_active: boolean;
  inventory_item?: { id: number; current_stock: string; low_stock_threshold: string | null; unit: string };
}

export interface MedicineUsage {
  id: number;
  medicine_id: number;
  animal_id: number;
  doctor_id: number | null;
  usage_date: string;
  quantity: string;
  unit: string;
  dosage: string | null;
  frequency: string | null;
  duration_days: number | null;
  unit_cost: string | null;
  total_cost: string | null;
  withdrawal_days: number | null;
  withdrawal_ends_at: string | null;
  withdrawal_notes: string | null;
  notes: string | null;
  medicine?: { id: number; name: string; category?: string; unit?: string };
  animal?: { id: number; tag_number: string; name: string | null; breed?: string };
  doctor?: { id: number; name: string; specialty?: string | null } | null;
}

export interface VaccinationRecord {
  id: number;
  animal_id: number;
  doctor_id: number | null;
  vaccine_name: string;
  vaccination_date: string;
  dose: string | null;
  administered_by: string | null;
  cost: string;
  next_due_date: string | null;
  status: 'scheduled' | 'completed' | 'missed';
  notes: string | null;
  animal?: { id: number; tag_number: string; name: string | null; breed?: string };
  doctor?: { id: number; name: string; specialty?: string | null } | null;
}

export interface BreedingRecord {
  id: number;
  animal_id: number;
  breeding_date: string;
  method: 'natural' | 'ai' | 'embryo_transfer' | 'other';
  sire_details: string | null;
  pregnancy_check_date: string | null;
  pregnancy_status: 'pending' | 'pregnant' | 'not_pregnant' | 'aborted' | 'calved';
  expected_calving_date: string | null;
  actual_calving_date: string | null;
  calving_outcome: 'live_birth' | 'twins' | 'stillbirth' | 'complication' | 'other' | null;
  offspring_animal_id: number | null;
  notes: string | null;
  animal?: { id: number; tag_number: string; name: string | null; breed?: string };
  offspring?: { id: number; tag_number: string; name: string | null; breed?: string } | null;
}

export interface AnimalHistory {
  animal: Animal;
  total_milk_liters: number;
  active_withdrawals: MedicineUsage[];
  milk_productions: MilkProduction[];
  feed_consumptions: FeedConsumption[];
  doctor_visits: DoctorVisit[];
  health_records: AnimalHealthRecord[];
  medicine_usages: MedicineUsage[];
  vaccinations: VaccinationRecord[];
  breeding_records: BreedingRecord[];
}

export interface DashboardActivity {
  id: number;
  action: string;
  module: string;
  subject_id: number | null;
  actor: string;
  created_at: string | null;
}

export interface DashboardData {
  total_animals: number;
  active_animals: number;
  animal_breakdown: {
    active: number;
    sold: number;
    deceased: number;
    inactive: number;
  };
  today_milk_liters: number;
  month_milk_liters: number;
  today_sales_amount: number;
  today_cash_received: number;
  month_sales_amount: number;
  month_cash_received: number;
  today_income_amount?: number;
  month_income_amount?: number;
  today_expenses_amount: number;
  month_expenses_amount: number;
  month_net_profit: number;
  unread_notifications_count?: number;
  today_feed_consumed_kg: number;
  total_feed_stock_kg: number;
  low_stock_count: number;
  low_stock_items: InventoryItem[];
  outstanding_sales_amount: number;
  total_customers: number;
  active_withdrawal_count: number;
  active_withdrawals: MedicineUsage[];
  active_health_issues_count: number;
  overdue_vaccinations_count: number;
  upcoming_vaccinations_count: number;
  upcoming_follow_ups_count: number;
  pregnant_animals_count: number;
  upcoming_calvings_count: number;
  recent_doctor_visits: DoctorVisit[];
  upcoming_vaccinations: VaccinationRecord[];
  upcoming_calvings: BreedingRecord[];
  milk_trend_7d: { date: string; label: string; liters: number }[];
  recent_activities: DashboardActivity[];
}

export interface FinancialTransaction {
  id: number;
  type: 'income' | 'expense';
  category: string;
  transaction_date: string;
  amount: string;
  paid_amount: string;
  payment_status: 'paid' | 'partial' | 'outstanding';
  payment_method: string | null;
  description: string | null;
  animal_id: number | null;
  source_type: string | null;
  animal?: { id: number; tag_number: string; name: string | null } | null;
}

export interface FinanceSummary {
  from: string;
  to: string;
  total_income: number;
  cash_received: number;
  total_expenses: number;
  cash_paid: number;
  net_profit: number;
  by_category: { type: 'income' | 'expense'; category: string; total: number; count: number }[];
}

export interface ReportCatalogItem {
  key: string;
  title: string;
}

export interface ReportResult {
  key: string;
  title: string;
  from: string;
  to: string;
  summary: Record<string, string | number>;
  rows: any;
}

export interface ReminderItem {
  id: number;
  category: string;
  title: string;
  message: string | null;
  due_date: string;
  status: 'pending' | 'completed' | 'dismissed';
  animal?: { id: number; tag_number: string; name: string | null } | null;
}

export interface FarmNotificationItem {
  id: number;
  category: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
}

export interface ManagedUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: Role;
  is_active: boolean;
  permissions: string[];
}
