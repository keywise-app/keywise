'use client';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { callClaude } from '../lib/claude';
import { T, input, label, btn } from '../lib/theme';
import { getLimits } from '../lib/planLimits';
import UnitRecords from './workspace/UnitRecords';
import { belongsToUnit } from '@/lib/workspace/records';
import AddressInput from './AddressInput';
import AddTenantWizard from './AddTenantWizard';

type Building = {
  id: string;
  address: string;
  name: string;
  type: string;
  year_built: number;
  num_units: number;
  mortgage: number;
  insurance: number;
  hoa_fee: number;
  notes: string;
};

type Unit = {
  id: string;
  address: string;
  unit_number: string;
  building_id: string;
  beds: number;
  baths: number;
  sqft: number;
  current_rent: number;
  pets: string;
  laundry: string;
  parking: string;
  garage?: string;
};

type Lease = {
  id: string;
  tenant_name: string;
  property: string;
  rent: number;
  end_date: string;
  status: string;
  email: string;
  phone: string;
};

const BUILDING_TYPES = [
  'Single Family', 'Duplex', 'Triplex', 'Fourplex',
  'Multi-Unit (5+)', 'Apartment Building', 'Condo', 'Townhouse', 'Other',
];

// ── UPGRADE MODAL ─────────────────────────────────────────────────────────────
function UpgradeModal({ reason, onClose }: {
  reason: 'unit' | 'building';
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleUpgrade = async () => {
    setLoading(true);
    setError('');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setError('Not signed in.'); setLoading(false); return; }
      const { data: prof } = await supabase.from('profiles').select('email, full_name').eq('id', user.id).single();
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/stripe/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ user_id: user.id, email: prof?.email || user.email, name: prof?.full_name || '' }),
      });
      const data = await res.json();
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        setError(data.error || 'Failed to start checkout.');
        setLoading(false);
      }
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,52,96,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 20 }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: T.surface, borderRadius: T.radius, padding: 36, maxWidth: 420, width: '100%', boxShadow: '0 24px 80px rgba(15,52,96,0.25)', textAlign: 'center' }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>🔒</div>
        <div style={{ fontWeight: 700, fontSize: 18, color: T.navy, marginBottom: 10 }}>Upgrade to Keywise Pro</div>
        <div style={{ fontSize: 13, color: T.inkMuted, lineHeight: 1.7, marginBottom: 24 }}>
          Your free plan includes up to{' '}
          {reason === 'unit' ? '1 unit' : '1 building'}.{' '}
          Upgrade to Pro for:
        </div>
        <div style={{ background: T.bg, borderRadius: T.radiusSm, padding: '14px 20px', marginBottom: 28, textAlign: 'left' }}>
          {[
            'Unlimited units and buildings',
            'Online rent collection',
            'Automated payment reminders',
            'Priority support',
          ].map(f => (
            <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '5px 0', fontSize: 13, color: T.ink }}>
              <span style={{ color: T.teal, fontWeight: 700 }}>✓</span> {f}
            </div>
          ))}
        </div>
        {error && (
          <div style={{ fontSize: 12, color: T.coral, marginBottom: 12 }}>{error}</div>
        )}
        <button onClick={handleUpgrade} disabled={loading}
          style={{ ...btn.primary, width: '100%', justifyContent: 'center', padding: '13px', fontSize: 14, marginBottom: 12, opacity: loading ? 0.7 : 1 }}>
          {loading ? 'Redirecting to checkout…' : 'Upgrade Now — $49/month →'}
        </button>
        <span onClick={onClose} style={{ fontSize: 13, color: T.inkMuted, cursor: 'pointer' }}>Maybe later</span>
      </div>
    </div>
  );
}

export default function Portfolio() {
  const [recordsUnit, setRecordsUnit] = useState<Unit | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [leases, setLeases] = useState<Lease[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedBuilding, setExpandedBuilding] = useState<string | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [wizardUnit, setWizardUnit] = useState<Unit | null>(null);
  const [showAddBuilding, setShowAddBuilding] = useState(false);
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [unitIntake, setUnitIntake] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState<Building | null>(null);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [saving, setSaving] = useState(false);
  const [documents, setDocuments] = useState<any[]>([]);
  const [expandedDocs, setExpandedDocs] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [analyses, setAnalyses] = useState<{ [key: string]: string }>({});
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<string | null>(null);
  const [unitLookingUp, setUnitLookingUp] = useState(false);
  const [unitLookupResult, setUnitLookupResult] = useState<string | null>(null);
  const [unitAddressSelected, setUnitAddressSelected] = useState(false);
  const [plan, setPlan] = useState<{ canAddUnit: boolean; canAddBuilding: boolean; unitCount: number; maxUnits: number; buildingCount: number; maxBuildings: number } | null>(null);
  const [showUpgrade, setShowUpgrade] = useState<'unit' | 'building' | null>(null);
  const [showFeaturesModal, setShowFeaturesModal] = useState(false);
  const [featuresUnit, setFeaturesUnit] = useState<Unit | null>(null);
  const [featuresSelected, setFeaturesSelected] = useState<string[]>([]);
  const [featuresCustom, setFeaturesCustom] = useState('');
  const [featuresSaving, setFeaturesSaving] = useState(false);

  const emptyBuilding = {
    address: '', name: '', type: 'Duplex', year_built: '',
    num_units: '2', mortgage: '', insurance: '', hoa_fee: '', notes: '',
  };
  const emptyUnit = {
    building_id: '', unit_number: '', beds: '2', baths: '1',
    sqft: '', current_rent: '', pets: 'No pets', laundry: 'in-unit', parking: 'included', garage: 'No parking',
  };

  const [buildingForm, setBuildingForm] = useState<any>(emptyBuilding);
  const [unitForm, setUnitForm] = useState<any>(emptyUnit);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    setLoading(true);
    try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    const [bRes, uRes, lRes, eRes, profileRes, dRes] = await Promise.all([
      supabase.from('buildings').select('*').eq('user_id', user.id).order('address'),
      supabase.from('properties').select('*').eq('user_id', user.id).eq('is_unit', true).order('unit_number'),
      supabase.from('leases').select('*').eq('user_id', user.id).order('tenant_name'),
      supabase.from('expenses').select('*').eq('user_id', user.id).order('date', { ascending: false }),
      supabase.from('profiles').select('subscription_status').eq('id', user.id).single(),
      supabase.from('documents').select('*').eq('user_id', user.id),
    ]);
    setBuildings(bRes.data || []);
    setUnits(uRes.data || []);
    setLeases(lRes.data || []);
    setExpenses(eRes.data || []);
    setDocuments(dRes.data || []);

    // Derive plan limits client-side — no API round-trip needed
    const status = (profileRes as any).data?.subscription_status ?? 'free';
    const limits = getLimits(status);
    const unitCount = uRes.data?.length ?? 0;
    const buildingCount = bRes.data?.length ?? 0;
    setPlan({
      canAddUnit: unitCount < limits.maxUnits,
      canAddBuilding: buildingCount < limits.maxBuildings,
      unitCount,
      buildingCount,
      maxUnits: limits.maxUnits,
      maxBuildings: limits.maxBuildings,
    });

    if (bRes.data && bRes.data.length > 0 && !expandedBuilding) {
      setExpandedBuilding(bRes.data[0].id);
    }
    } catch (err) {
      console.error('[Portfolio] fetchAll error:', err);
    }
    setLoading(false);
  };

  const saveBuilding = async () => {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const payload = {
      user_id: user.id,
      address: buildingForm.address,
      name: buildingForm.name,
      type: buildingForm.type,
      year_built: +buildingForm.year_built || null,
      num_units: +buildingForm.num_units || 2,
      mortgage: +buildingForm.mortgage || 0,
      insurance: +buildingForm.insurance || 0,
      hoa_fee: +buildingForm.hoa_fee || 0,
      notes: buildingForm.notes,
    };

    let error;
    if (editingBuilding) {
      ({ error } = await supabase.from('buildings').update(payload).eq('id', editingBuilding.id));
    } else {
      ({ error } = await supabase.from('buildings').insert(payload));
    }

    if (error) { alert('Error: ' + error.message); }
    else {
      await fetchAll();
      setShowAddBuilding(false);
      setEditingBuilding(null);
      setBuildingForm(emptyBuilding);
    }
    setSaving(false);
  };

  const saveUnit = async () => {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const building = buildings.find(b => b.id === unitForm.building_id);
    const address = building
      ? building.address + (unitForm.unit_number ? ', Unit ' + unitForm.unit_number : '')
      : '';

    const payload = {
      user_id: user.id,
      building_id: unitForm.building_id,
      unit_number: unitForm.unit_number,
      address,
      is_unit: true,
      beds: +unitForm.beds || 1,
      baths: parseFloat(unitForm.baths) || 1,
      sqft: +unitForm.sqft || null,
      current_rent: +unitForm.current_rent || 0,
      pets: unitForm.pets,
      laundry: unitForm.laundry,
      parking: unitForm.parking,
      garage: unitForm.garage || null,
    };

    let error;
    if (editingUnit) {
      ({ error } = await supabase.from('properties').update(payload).eq('id', editingUnit.id));
    } else {
      ({ error } = await supabase.from('properties').insert(payload));
    }

    if (error) { alert('Error: ' + error.message); }
    else {
      await fetchAll();
      setShowAddUnit(false);
      setEditingUnit(null);
      setUnitForm(emptyUnit);
    }
    setSaving(false);
  };

  const deleteBuilding = async (id: string) => {
    if (!confirm('Delete this building? Units inside will also be removed.')) return;
    // Delete units linked to this building
    await supabase.from('properties').delete().eq('building_id', id);
    // Delete the building itself
    await supabase.from('buildings').delete().eq('id', id);
    // Clean up orphaned properties records (legacy: wizard used to create buildings in properties table)
    await supabase.from('properties').delete().eq('id', id).eq('is_unit', false);
    await fetchAll();
  };

  const deleteUnit = async (id: string) => {
    if (!confirm('Remove this unit?')) return;
    await supabase.from('properties').delete().eq('id', id);
    await fetchAll();
  };

  const formatLookupResult = (d: any): string => {
    const parts: string[] = [];
    if (d.beds) parts.push(`${d.beds} bed`);
    if (d.baths) parts.push(`${d.baths} bath`);
    if (d.sqft) parts.push(`${d.sqft.toLocaleString()} sqft`);
    if (d.year_built) parts.push(`built ${d.year_built}`);
    if (d.estimated_value) parts.push(`est. value $${d.estimated_value.toLocaleString()}`);
    return parts.join(' · ') || 'Some data found';
  };

  const lookupBuildingData = async () => {
    if (!buildingForm.address) return;
    setLookingUp(true);
    setLookupResult(null);
    const res = await fetch('/api/lookup-property', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: buildingForm.address }),
    });
    const data = await res.json();
    console.log('Property lookup result:', data);
    setLookingUp(false);
    if (!data.found || !data.data) {
      setLookupResult('none');
      return;
    }
    const d = data.data;
    const typeMap: Record<string, string> = {
      house: 'Single Family', condo: 'Condo', duplex: 'Duplex',
      apartment: 'Apartment Building', townhouse: 'Townhouse',
    };
    if (d.year_built) setBuildingForm((f: any) => ({ ...f, year_built: d.year_built }));
    if (d.num_units) setBuildingForm((f: any) => ({ ...f, num_units: d.num_units }));
    if (d.property_type) setBuildingForm((f: any) => ({ ...f, type: typeMap[d.property_type.toLowerCase()] ?? f.type }));
    setLookupResult(formatLookupResult(d));
  };

  const lookupUnitData = async () => {
    const building = buildings.find(b => b.id === unitForm.building_id);
    const address = building
      ? building.address + (unitForm.unit_number ? ', Unit ' + unitForm.unit_number : '')
      : '';
    if (!address) return;
    setUnitLookingUp(true);
    setUnitLookupResult(null);
    const res = await fetch('/api/lookup-property', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address }),
    });
    const data = await res.json();
    setUnitLookingUp(false);
    if (!data.found || !data.data) {
      setUnitLookupResult('none');
      return;
    }
    const d = data.data;
    setUnitForm((f: any) => ({
      ...f,
      beds: d.beds ?? f.beds,
      baths: d.baths ? String(d.baths) : f.baths,
      sqft: d.sqft ?? f.sqft,
    }));
    setUnitLookupResult(formatLookupResult(d));
  };

  const openEditBuilding = (building: Building) => {
    setEditingBuilding(building);
    setBuildingForm({
      address: building.address || '',
      name: building.name || '',
      type: building.type || 'Duplex',
      year_built: building.year_built || '',
      num_units: building.num_units || 2,
      mortgage: building.mortgage || '',
      insurance: building.insurance || '',
      hoa_fee: building.hoa_fee || '',
      notes: building.notes || '',
    });
    setLookupResult(null);
    setShowAddBuilding(true);
  };

  const openEditUnit = (unit: Unit) => {
    setEditingUnit(unit);
    setUnitForm({
      building_id: unit.building_id || '',
      unit_number: unit.unit_number || '',
      beds: unit.beds || '2',
      baths: unit.baths || '1',
      sqft: unit.sqft || '',
      current_rent: unit.current_rent || '',
      pets: unit.pets || 'No pets',
      laundry: unit.laundry || 'in-unit',
      parking: unit.parking || 'included',
      garage: unit.garage || 'No parking',
    });
    setUnitLookupResult(null);
    setUnitAddressSelected(false);
    setShowAddUnit(true);
  };

  const analyzeBuilding = async (building: Building) => {
    setAnalyzing(building.id);
    const buildingUnits = units.filter(u => u.building_id === building.id);
    const totalRent = buildingUnits.reduce((s, u) => {
      const lease = leases.find(l => l.status !== 'archived' && belongsToUnit(l, u));
      return s + (lease?.rent || u.current_rent || 0);
    }, 0);
    const monthlyFixed = (building.mortgage || 0) + (building.insurance || 0) + (building.hoa_fee || 0);
    const cashFlow = totalRent - monthlyFixed;

    const result = await callClaude('Analyze this rental property:\n\nBuilding: ' + building.address + '\nType: ' + building.type + '\nUnits: ' + building.num_units + '\nTotal monthly rent: $' + totalRent + '\nMortgage: $' + (building.mortgage || 0) + '/mo\nInsurance: $' + (building.insurance || 0) + '/mo\nHOA: $' + (building.hoa_fee || 0) + '/mo\nNet cash flow: $' + cashFlow + '/mo\n\nProvide: 1) Cash flow assessment, 2) Is this performing well? 3) Key risks, 4) Top 2-3 ways to improve returns. Be specific and practical.');
    setAnalyses(prev => ({ ...prev, [building.id]: result }));
    setAnalyzing(null);
  };

  const getBuildingCashFlow = (building: Building) => {
    if (!building) return { totalRent: 0, fixed: 0, net: 0 };
    const buildingUnits = units.filter(u => u.building_id === building.id);
    const totalRent = buildingUnits.reduce((s, u) => {
      const lease = leases.find(l => !l.status?.includes('archived') && belongsToUnit(l, u));
      return s + (lease?.rent || u.current_rent || 0);
    }, 0);
    const fixed = (building.mortgage || 0) + (building.insurance || 0) + (building.hoa_fee || 0);
    const buildingExpenses = expenses.filter(e =>
      e.building_id === building.id || (building.address && e.property?.includes(building.address))
    );
    const monthExpenses = buildingExpenses
      .filter(e => e.date?.startsWith(new Date().toISOString().slice(0, 7)))
      .reduce((s, e) => s + (e.amount || 0), 0);
    return { totalRent, fixed, net: totalRent - fixed - monthExpenses };
  };

  const getUnitLease = (unit: Unit) =>
    leases.find(l => l.status !== 'archived' && belongsToUnit(l, unit));

  const getDaysLeft = (endDate: string) =>
    Math.ceil((new Date(endDate).getTime() - new Date().getTime()) / 86400000);

  const formatBaths = (baths: number) => {
    if (baths == null) return '1';
    return baths % 1 === 0 ? baths.toString() : baths.toFixed(1);
  };

  // Bathroom options including half baths
  const BATH_OPTIONS = ['1', '1.5', '2', '2.5', '3', '3.5', '4'];
  const BED_OPTIONS = ['Studio', '1', '2', '3', '4', '5'];

  if (loading) return <div style={{ textAlign: 'center', padding: 60, color: T.inkMuted }}>Loading portfolio…</div>;

  return (
    <div>
      {recordsUnit && <UnitRecords unit={recordsUnit} onClose={() => setRecordsUnit(null)} />}
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: T.inkMuted }}>
          {buildings.length} building{buildings.length !== 1 ? 's' : ''} · {units.length} unit{units.length !== 1 ? 's' : ''}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {(
            <button onClick={() => {
              if (plan && !plan.canAddUnit) { setShowUpgrade('unit'); return; }
              setUnitForm({ ...emptyUnit, building_id: buildings[0]?.id || '' }); setEditingUnit(null); setWizardUnit(null); setUnitIntake(true); setShowWizard(true);
            }} style={{ ...btn.ghost, fontSize: 12, padding: '7px 14px' }}>
              + Add Unit
            </button>
          )}
          <button onClick={() => {
            if (plan && !plan.canAddBuilding) { setShowUpgrade('building'); return; }
            setWizardUnit(null); setShowWizard(true);
          }} style={{ ...btn.primary, fontSize: 12, padding: '7px 14px' }}>
            + Add Building
          </button>
        </div>
      </div>

      {/* Empty state */}
      {buildings.length === 0 && (
        <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radius, padding: 48, textAlign: 'center', boxShadow: T.shadow }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🏘️</div>
          <div style={{ fontWeight: 700, fontSize: 16, color: T.navy, marginBottom: 6 }}>Add your first building</div>
          <div style={{ color: T.inkMuted, fontSize: 13, marginBottom: 24, maxWidth: 400, margin: '0 auto 24px' }}>
            Upload a lease to fill in the building, unit and tenant together. Add mortgage, insurance and shared costs later.
          </div>
          <button onClick={() => {setWizardUnit(null);setShowWizard(true);}} style={{ ...btn.primary }}>Upload a lease to add your building</button>
          <button onClick={() => {setBuildingForm(emptyBuilding);setEditingBuilding(null);setShowAddBuilding(true);}} style={{...btn.ghost,marginLeft:8}}>Enter building manually</button>
        </div>
      )}

      {/* Buildings */}
      {buildings.map(building => {
        const cf = getBuildingCashFlow(building);
        const buildingUnits = units.filter(u => u.building_id === building.id);
        const isExpanded = expandedBuilding === building.id;

        return (
          <div key={building.id} style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radius, marginBottom: 20, boxShadow: T.shadow, overflow: 'hidden' }}>

            {/* Building header */}
            <div style={{ padding: isMobile ? '16px' : '20px 24px', borderBottom: isExpanded ? `1px solid ${T.border}` : 'none' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 12 : 0 }}>
                <div style={{ flex: 1, cursor: 'pointer', width: '100%' }} onClick={() => setExpandedBuilding(isExpanded ? null : building.id)}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 20 }}>🏘️</span>
                    <div style={{ fontWeight: 700, fontSize: isMobile ? 15 : 17, color: T.navy }}>
                      {building.name || building.address}
                    </div>
                    {building.name && (
                      <div style={{ fontSize: 13, color: T.inkMuted }}>{building.address}</div>
                    )}
                    <span style={{ background: T.bg, color: T.inkMid, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, border: `1px solid ${T.border}` }}>
                      {building.type || 'Property'} · {building.num_units || 1} unit{(building.num_units || 1) !== 1 ? 's' : ''}
                    </span>
                    {building.year_built && (
                      <span style={{ fontSize: 11, color: T.inkMuted }}>Built {building.year_built}</span>
                    )}
                  </div>

                  {/* Financials */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, auto)', gap: isMobile ? 10 : 24, marginTop: 10 }}>
                    {[
                      { label: 'Rent Income', value: '$' + cf.totalRent.toLocaleString() + '/mo', color: T.greenDark },
                      ...(!isMobile ? [{ label: 'Fixed Costs', value: '$' + cf.fixed.toLocaleString() + '/mo', color: T.coral }] : []),
                      { label: 'Net Cash Flow', value: (cf.net >= 0 ? '+' : '') + '$' + cf.net.toLocaleString() + '/mo', color: cf.net >= 0 ? T.greenDark : T.coral },
                    ].map(item => (
                      <div key={item.label}>
                        <div style={{ fontSize: 11, color: T.inkMuted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.4px' }}>{item.label}</div>
                        <div style={{ fontSize: isMobile ? 14 : 15, fontWeight: 700, color: item.color, marginTop: 2 }}>{item.value}</div>
                      </div>
                    ))}
                  </div>

                  {/* Cost breakdown */}
                  {(building.mortgage > 0 || building.insurance > 0 || building.hoa_fee > 0) && (
                    <div style={{ display: 'flex', gap: isMobile ? 10 : 16, marginTop: 8, flexWrap: 'wrap', flexDirection: isMobile ? 'column' : 'row' }}>
                      {building.mortgage > 0 && <span style={{ fontSize: 12, color: T.inkMuted }}>🏦 ${building.mortgage.toLocaleString()} mortgage</span>}
                      {building.insurance > 0 && <span style={{ fontSize: 12, color: T.inkMuted }}>🛡️ ${building.insurance.toLocaleString()} insurance</span>}
                      {building.hoa_fee > 0 && <span style={{ fontSize: 12, color: T.inkMuted }}>🏘️ ${building.hoa_fee.toLocaleString()} HOA</span>}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', gap: 8, marginLeft: isMobile ? 0 : 16, flexShrink: 0, flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
                  <button onClick={() => analyzeBuilding(building)} disabled={analyzing === building.id}
                    style={{ ...btn.teal, fontSize: isMobile ? 11 : 12, padding: isMobile ? '6px 10px' : '7px 14px' }}>
                    {analyzing === building.id ? 'Analyzing…' : '✦ Analyze'}
                  </button>
                  <button onClick={() => openEditBuilding(building)}
                    style={{ ...btn.ghost, fontSize: isMobile ? 11 : 12, padding: isMobile ? '6px 10px' : '7px 12px' }}>
                    ✏️ Edit
                  </button>
                  <button onClick={() => deleteBuilding(building.id)}
                    style={{ ...btn.danger, fontSize: isMobile ? 11 : 12, padding: isMobile ? '6px 10px' : '7px 12px' }}>
                    Remove
                  </button>
                  <span onClick={() => setExpandedBuilding(isExpanded ? null : building.id)}
                    style={{ fontSize: 16, color: T.inkMuted, cursor: 'pointer', padding: isMobile ? '6px 8px' : '7px 4px', minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    {isExpanded ? '▲' : '▼'}
                  </span>
                </div>
              </div>
            </div>

            {/* AI Analysis */}
            {analyses[building.id] && (
              <div style={{ padding: '0 24px 16px', borderBottom: `1px solid ${T.border}` }}>
                <div style={{ background: T.tealLight, border: `1px solid ${T.teal}33`, borderRadius: T.radiusSm, padding: 16, fontSize: 13, lineHeight: 1.75, whiteSpace: 'pre-wrap', color: T.ink }}>
                  {analyses[building.id]}
                </div>
                <button onClick={() => setAnalyses(prev => { const n = { ...prev }; delete n[building.id]; return n; })}
                  style={{ ...btn.danger, fontSize: 11, padding: '4px 10px', marginTop: 8 }}>Dismiss</button>
              </div>
            )}

            {/* Units */}
            {isExpanded && (
              <div style={{ padding: '20px 24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: T.inkMuted, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Units ({buildingUnits.length})
                  </div>
                  <button onClick={() => {
                    if (plan && !plan.canAddUnit) { setShowUpgrade('unit'); return; }
                    setUnitForm({ ...emptyUnit, building_id: building.id }); setEditingUnit(null); setWizardUnit(null); setUnitIntake(true); setShowWizard(true);
                  }} style={{ ...btn.ghost, fontSize: 11, padding: '5px 12px' }}>
                    + Add Unit
                  </button>
                </div>

                {buildingUnits.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '24px', background: T.bg, borderRadius: T.radiusSm, color: T.inkMuted, fontSize: 13 }}>
                    No units yet — add units to track tenants, leases, and cash flow per unit.
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : buildingUnits.length > 2 ? 'repeat(3, 1fr)' : buildingUnits.length === 2 ? '1fr 1fr' : '1fr', gap: 12 }}>
                  {buildingUnits.map(unit => {
                    const lease = getUnitLease(unit);
                    const daysLeft = lease?.end_date ? getDaysLeft(lease.end_date) : null;
                    const expiring = daysLeft !== null && daysLeft <= 90 && daysLeft > 0;
                    const expired = daysLeft !== null && daysLeft < 0;

                    return (
                      <div key={unit.id} style={{ background: T.bg, border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 14, color: T.ink }}>
                              {unit.unit_number ? 'Unit ' + unit.unit_number : unit.address}
                              <button style={{ ...btn.ghost, display: 'block', marginTop: 8 }} onClick={() => setRecordsUnit(unit)}>View connected records →</button>
                            </div>
                            <div style={{ fontSize: 12, color: T.inkMuted, marginTop: 2 }}>
                              {unit.beds === 0 ? 'Studio' : (unit.beds || 1) + 'bd'} · {formatBaths(unit.baths)}ba
                              {unit.sqft ? ' · ' + unit.sqft.toLocaleString() + ' sqft' : ''}
                            </div>
                            <div style={{ fontSize: 11, color: T.inkMuted, marginTop: 2 }}>
                              {unit.laundry && unit.laundry} · {unit.pets && unit.pets}{unit.garage && unit.garage !== 'No parking' ? ' · ' + unit.garage : ''}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                            {lease ? (
                              <span style={{
                                background: expired ? T.coralLight : expiring ? T.amberLight : T.greenLight,
                                color: expired ? T.coral : expiring ? T.amberDark : T.greenDark,
                                fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 20, textTransform: 'uppercase',
                              }}>
                                {expired ? 'Expired' : expiring ? 'Renew Soon' : 'Occupied'}
                              </span>
                            ) : (
                              <span style={{ background: T.surface, color: T.inkMuted, fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 20, textTransform: 'uppercase', border: `1px solid ${T.border}` }}>
                                Vacant
                              </span>
                            )}
                            {!isMobile && (
                              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                <button onClick={() => { setWizardUnit(unit); setShowWizard(true); }}
                                  style={{ background: 'none', border: 'none', color: T.tealDark, fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: '2px 4px' }}>
                                  + Tenant
                                </button>
                                <button onClick={() => openEditUnit(unit)}
                                  style={{ background: 'none', border: 'none', color: T.inkMuted, fontSize: 12, cursor: 'pointer', padding: '2px 4px' }}>
                                  ✏️
                                </button>
                                <button onClick={() => deleteUnit(unit.id)}
                                  style={{ background: 'none', border: 'none', color: T.coral, fontSize: 12, cursor: 'pointer', padding: '2px 4px' }}>
                                  ✕
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {lease ? (
                          <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 10 }}>
                            <div style={{ fontWeight: 600, fontSize: 13, color: T.ink }}>{lease.tenant_name}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: T.navy }}>${(lease.rent || 0).toLocaleString()}/mo</span>
                              <span style={{ fontSize: 11, color: T.inkMuted }}>
                                {daysLeft !== null && daysLeft > 0 ? daysLeft + 'd left' : daysLeft !== null && daysLeft < 0 ? 'expired' : ''}
                              </span>
                            </div>
                            {lease.email && <div style={{ fontSize: 11, color: T.inkMuted, marginTop: 4 }}>📧 {lease.email}</div>}
                            {lease.phone && <div style={{ fontSize: 11, color: T.inkMuted }}>📞 {lease.phone}</div>}
                            {(() => {
                              const unitDocs = documents.filter(d => d.property?.includes(unit.address || '') || d.tenant_name === lease.tenant_name);
                              const expiredDocs = unitDocs.filter(d => d.expiry_date && new Date(d.expiry_date) < new Date());
                              const expiringSoon = unitDocs.filter(d => { if (!d.expiry_date) return false; const days = Math.ceil((new Date(d.expiry_date).getTime() - Date.now()) / 86400000); return days > 0 && days <= 60; });
                              const hasLease = unitDocs.some((d: any) => d.type === 'lease');
                              const hasInsurance = unitDocs.some((d: any) => d.type === 'insurance_renters' && (!d.expiry_date || new Date(d.expiry_date) > new Date()));
                              const isExpanded = expandedDocs === unit.id;
                              return (
                                <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.border}` }}>
                                  <div onClick={() => setExpandedDocs(isExpanded ? null : unit.id)}
                                    style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: 11, color: unitDocs.length > 0 ? T.tealDark : T.inkMuted, fontWeight: 600 }}>📁 {unitDocs.length}</span>
                                    {expiredDocs.length > 0 && <span style={{ background: T.coralLight, color: T.coral, fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 10 }}>{isMobile ? '!' : expiredDocs.length + ' EXPIRED'}</span>}
                                    {expiringSoon.length > 0 && expiredDocs.length === 0 && <span style={{ background: T.amberLight, color: T.amberDark, fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 10 }}>{isMobile ? '⏳' : expiringSoon.length + ' EXPIRING'}</span>}
                                    {!hasLease && <span style={{ fontSize: 10, color: T.amberDark, fontWeight: 600 }}>{isMobile ? '⚠' : '⚠ No lease'}</span>}
                                    {!hasInsurance && <span style={{ fontSize: 10, color: T.amberDark, fontWeight: 600 }}>{isMobile ? '🛡' : '⚠ No insurance'}</span>}
                                    <span style={{ fontSize: 10, color: T.inkMuted, marginLeft: 'auto' }}>{isExpanded ? '▲' : '▼'}</span>
                                  </div>
                                  {isExpanded && (
                                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                      {unitDocs.map((d: any) => (
                                        <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, padding: '6px 8px', background: T.surface, borderRadius: 6, border: `1px solid ${T.border}` }}>
                                          <span style={{ flex: 1, color: T.ink, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
                                          <span style={{ fontSize: 9, color: T.inkMuted, textTransform: 'capitalize', flexShrink: 0 }}>{(d.type || '').replace(/_/g, ' ')}</span>
                                          <button onClick={async (e) => { e.stopPropagation(); if (!d.file_path) return; const { data } = await supabase.storage.from('documents').createSignedUrl(d.file_path, 300); if (data?.signedUrl) window.open(data.signedUrl, '_blank'); }}
                                            style={{ background: 'none', border: 'none', color: T.tealDark, fontSize: 11, cursor: 'pointer', padding: '2px 4px', fontWeight: 600, flexShrink: 0 }}>View</button>
                                          <button onClick={async (e) => { e.stopPropagation(); if (!confirm('Delete "' + d.name + '"?')) return; if (d.file_path) await supabase.storage.from('documents').remove([d.file_path]); await supabase.from('documents').delete().eq('id', d.id); setDocuments(prev => prev.filter(x => x.id !== d.id)); }}
                                            style={{ background: 'none', border: 'none', color: T.coral, fontSize: 11, cursor: 'pointer', padding: '2px 4px', fontWeight: 600, flexShrink: 0 }}>✕</button>
                                        </div>
                                      ))}
                                      {unitDocs.length === 0 && <div style={{ fontSize: 11, color: T.inkMuted, padding: '4px 0' }}>No documents</div>}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        ) : (
                          <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 10 }}>
                            <div style={{ fontSize: 12, color: T.inkMuted, marginBottom: 8 }}>
                              Market rent: <span style={{ fontWeight: 700, color: T.navy }}>${(unit.current_rent || 0).toLocaleString()}/mo</span>
                            </div>
                            <button onClick={() => { setWizardUnit(unit); setShowWizard(true); }}
                              style={{ ...btn.primary, fontSize: 12, padding: '6px 14px' }}>
                              + Add Tenant
                            </button>
                          </div>
                        )}

                        {/* Property Features */}
                        <div style={{ borderTop: `1px solid ${T.border}`, marginTop: 10, paddingTop: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <span style={{ fontWeight: 700, color: T.navy, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.3px' }}>Features</span>
                            <button onClick={() => { setFeaturesUnit(unit); setFeaturesSelected((unit as any).differentiators ? (unit as any).differentiators.split(',').map((s: string) => s.trim()).filter(Boolean) : []); setFeaturesCustom(''); setShowFeaturesModal(true); }}
                              style={{ background: 'none', border: 'none', color: T.tealDark, fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>
                              ✏️ Edit
                            </button>
                          </div>
                          {(unit as any).differentiators ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {(unit as any).differentiators.split(',').slice(0, 5).map((f: string, i: number) => (
                                <span key={i} style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: '2px 8px', fontSize: 10, color: T.inkMid, fontWeight: 500 }}>
                                  {f.trim()}
                                </span>
                              ))}
                              {(unit as any).differentiators.split(',').length > 5 && (
                                <span style={{ fontSize: 10, color: T.inkMuted, padding: '2px 4px' }}>+{(unit as any).differentiators.split(',').length - 5} more</span>
                              )}
                            </div>
                          ) : (
                            <div style={{ fontSize: 11, color: T.inkMuted, fontStyle: 'italic' }}>Add features to improve FMV accuracy →</div>
                          )}
                        </div>

                        {/* Compliance */}
                        <div style={{ borderTop: `1px solid ${T.border}`, marginTop: 10, paddingTop: 10 }}>
                          <div style={{ fontWeight: 700, color: T.navy, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: 6 }}>Compliance</div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <a href={`/tools/ca/ab1482-calculator?unit_id=${unit.id}`}
                              style={{ background: T.bg, border: `1px solid ${T.border}`, borderRadius: 6, padding: '5px 10px', fontSize: 11, fontWeight: 600, color: T.navy, textDecoration: 'none', cursor: 'pointer' }}>
                              ✦ Rent Cap
                            </a>
                            <a href={`/tools/ca/eviction-notice`}
                              style={{ background: T.bg, border: `1px solid ${T.border}`, borderRadius: 6, padding: '5px 10px', fontSize: 11, fontWeight: 600, color: T.navy, textDecoration: 'none', cursor: 'pointer' }}>
                              ⚖ Eviction
                            </a>
                            <a href={`/inspections/${unit.id}/new`}
                              style={{ background: T.bg, border: `1px solid ${T.border}`, borderRadius: 6, padding: '5px 10px', fontSize: 11, fontWeight: 600, color: T.navy, textDecoration: 'none', cursor: 'pointer' }}>
                              📋 Inspect
                            </a>
                          </div>
                        </div>

                        {isMobile && (
                          <div style={{ display: 'flex', gap: 8, marginTop: 10, borderTop: `1px solid ${T.border}`, paddingTop: 10 }}>
                            <button onClick={() => { setWizardUnit(unit); setShowWizard(true); }}
                              style={{ ...btn.ghost, flex: 1, fontSize: 12, padding: '8px' }}>
                              + Tenant
                            </button>
                            <button onClick={() => openEditUnit(unit)}
                              style={{ ...btn.ghost, flex: 1, fontSize: 12, padding: '8px' }}>
                              ✏️ Edit
                            </button>
                            <button onClick={() => deleteUnit(unit.id)}
                              style={{ ...btn.danger, fontSize: 12, padding: '8px 12px' }}>
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Building cost allocation */}
                {buildingUnits.length > 1 && (building.mortgage > 0 || building.insurance > 0) && (
                  <div style={{ marginTop: 16, padding: 14, background: T.bg, borderRadius: T.radiusSm, fontSize: 12, border: `1px solid ${T.border}` }}>
                    <div style={{ fontWeight: 700, color: T.inkMuted, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8, fontSize: 11 }}>
                      Building costs split equally across {buildingUnits.length} units
                    </div>
                    <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                      {building.mortgage > 0 && (
                        <span style={{ color: T.inkMid }}>
                          🏦 ${Math.round(building.mortgage / buildingUnits.length).toLocaleString()}/unit mortgage
                        </span>
                      )}
                      {building.insurance > 0 && (
                        <span style={{ color: T.inkMid }}>
                          🛡️ ${Math.round(building.insurance / buildingUnits.length).toLocaleString()}/unit insurance
                        </span>
                      )}
                      {building.hoa_fee > 0 && (
                        <span style={{ color: T.inkMid }}>
                          🏘️ ${Math.round(building.hoa_fee / buildingUnits.length).toLocaleString()}/unit HOA
                        </span>
                      )}
                      <span style={{ fontWeight: 700, color: T.tealDark }}>
                        = ${Math.round(((building.mortgage || 0) + (building.insurance || 0) + (building.hoa_fee || 0)) / buildingUnits.length).toLocaleString()}/unit total
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Add / Edit Building Modal */}
      {showAddBuilding && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
          onClick={() => { setShowAddBuilding(false); setEditingBuilding(null); setBuildingForm(emptyBuilding); setLookupResult(null); }}>
          <div style={{ background: T.surface, borderRadius: T.radiusLg, padding: 32, width: 540, maxHeight: '90vh', overflowY: 'auto', boxShadow: T.shadowMd }}
            onClick={e => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: 18, color: T.navy, marginBottom: 4 }}>
              {editingBuilding ? 'Edit Building' : 'Add Building'}
            </div>
            <div style={{ fontSize: 13, color: T.inkMuted, marginBottom: 24 }}>
              Mortgage, insurance, and shared costs live at the building level.
            </div>

            {!editingBuilding&&<div style={{background:T.tealLight,padding:14,borderRadius:10,marginBottom:16}}><strong>Have an existing lease?</strong><p>Fill in the building, unit and tenant from your document.</p><button style={btn.primary} onClick={()=>{setShowAddBuilding(false);setWizardUnit(null);setShowWizard(true);}}>Upload a lease instead</button></div>}
            <div style={{ marginBottom: 14 }}>
              <label style={label}>Building Address *</label>
              <AddressInput
                value={buildingForm.address}
                placeholder="42 Maple St, Dana Point, CA 92629"
                onChange={val => { setBuildingForm({ ...buildingForm, address: val }); setLookupResult(null); }}
              />
              {!!buildingForm.address && (
                <div style={{ marginTop: 8 }}>
                  <button
                    onClick={lookupBuildingData}
                    disabled={lookingUp}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 13, color: T.tealDark, fontWeight: 600 }}>
                    {lookingUp ? '✦ Searching public records…' : '✦ Look up property data'}
                  </button>
                </div>
              )}
              {lookupResult && lookupResult !== 'none' && (
                <div style={{ marginTop: 8, background: T.tealLight, border: `1px solid ${T.teal}44`, borderRadius: T.radiusSm, padding: '10px 14px' }}>
                  <div style={{ fontSize: 13, color: T.tealDark, fontWeight: 600 }}>✦ Found: {lookupResult}</div>
                  <div style={{ fontSize: 11, color: T.tealDark, marginTop: 3, opacity: 0.8 }}>Not right? Edit the fields below.</div>
                </div>
              )}
              {lookupResult === 'none' && (
                <div style={{ marginTop: 8, background: T.bg, border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: '10px 14px', fontSize: 13, color: T.inkMuted }}>
                  No public data found for this address. Please fill in manually.
                </div>
              )}
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={label}>Nickname (optional)</label>
              <input style={input} value={buildingForm.name} placeholder="e.g. Maple Duplex, Ocean View Building"
                onChange={e => setBuildingForm({ ...buildingForm, name: e.target.value })} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label style={label}>Building Type</label>
                <select style={input} value={buildingForm.type} onChange={e => setBuildingForm({ ...buildingForm, type: e.target.value })}>
                  {BUILDING_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={label}>Number of Units</label>
                <input style={input} type="number" min="1" value={buildingForm.num_units}
                  onChange={e => setBuildingForm({ ...buildingForm, num_units: e.target.value })} />
              </div>
              <div>
                <label style={label}>Year Built</label>
                <input style={input} type="number" value={buildingForm.year_built} placeholder="1995"
                  onChange={e => setBuildingForm({ ...buildingForm, year_built: e.target.value })} />
              </div>
            </div>

            <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 16, marginBottom: 4 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.inkMuted, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 14 }}>
                Building-level Monthly Costs
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
                {[
                  { label: 'Mortgage ($/mo)', key: 'mortgage', placeholder: '2800' },
                  { label: 'Insurance ($/mo)', key: 'insurance', placeholder: '150' },
                  { label: 'HOA Fee ($/mo)', key: 'hoa_fee', placeholder: '0' },
                ].map(f => (
                  <div key={f.key}>
                    <label style={label}>{f.label}</label>
                    <input style={input} type="number" value={buildingForm[f.key]} placeholder={f.placeholder}
                      onChange={e => setBuildingForm({ ...buildingForm, [f.key]: e.target.value })} />
                  </div>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={label}>Notes</label>
              <textarea value={buildingForm.notes} onChange={e => setBuildingForm({ ...buildingForm, notes: e.target.value })}
                placeholder="Any notes about this building…"
                style={{ ...input, minHeight: 60, resize: 'vertical' as const }} />
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={saveBuilding} disabled={saving || !buildingForm.address} style={{ ...btn.primary }}>
                {saving ? 'Saving…' : editingBuilding ? 'Save Changes' : 'Save Building'}
              </button>
              <button onClick={() => { setShowAddBuilding(false); setEditingBuilding(null); setBuildingForm(emptyBuilding); setLookupResult(null); }}
                style={{ ...btn.ghost }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Unit Modal */}
      {showAddUnit && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
          onClick={() => { setShowAddUnit(false); setEditingUnit(null); setUnitForm(emptyUnit); setUnitLookupResult(null); setUnitAddressSelected(false); }}>
          <div style={{ background: T.surface, borderRadius: T.radiusLg, padding: 32, width: 500, boxShadow: T.shadowMd }}
            onClick={e => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: 18, color: T.navy, marginBottom: 4 }}>
              {editingUnit ? 'Edit Unit' : 'Add Unit'}
            </div>
            <div style={{ fontSize: 13, color: T.inkMuted, marginBottom: 24 }}>
              Each unit has its own lease, tenant, and rent — building costs are shared above.
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={label}>Building</label>
              <select style={input} value={unitForm.building_id}
                onChange={e => setUnitForm({ ...unitForm, building_id: e.target.value })}>
                <option value="">Select building…</option>
                {buildings.map(b => <option key={b.id} value={b.id}>{b.name || b.address}</option>)}
              </select>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={label}>Unit Number / Identifier</label>
              <input style={input} value={unitForm.unit_number} placeholder="e.g. 1, 2, A, B, Upper, Lower"
                onChange={e => setUnitForm({ ...unitForm, unit_number: e.target.value })} />
              {unitForm.building_id && (
                <div style={{ marginTop: 8 }}>
                  <button
                    onClick={lookupUnitData}
                    disabled={unitLookingUp}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 13, color: T.tealDark, fontWeight: 600 }}>
                    {unitLookingUp ? '✦ Searching public records…' : '✦ Look up unit data'}
                  </button>
                </div>
              )}
              {unitLookupResult && unitLookupResult !== 'none' && (
                <div style={{ marginTop: 8, background: T.tealLight, border: `1px solid ${T.teal}44`, borderRadius: T.radiusSm, padding: '10px 14px' }}>
                  <div style={{ fontSize: 13, color: T.tealDark, fontWeight: 600 }}>✦ Found: {unitLookupResult}</div>
                  <div style={{ fontSize: 11, color: T.tealDark, marginTop: 3, opacity: 0.8 }}>Not right? Edit the fields below.</div>
                </div>
              )}
              {unitLookupResult === 'none' && (
                <div style={{ marginTop: 8, background: T.bg, border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: '10px 14px', fontSize: 13, color: T.inkMuted }}>
                  No public data found for this unit. Please fill in manually.
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label style={label}>Bedrooms</label>
                <select style={input} value={unitForm.beds}
                  onChange={e => setUnitForm({ ...unitForm, beds: e.target.value })}>
                  {BED_OPTIONS.map(b => <option key={b} value={b === 'Studio' ? '0' : b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label style={label}>Bathrooms</label>
                <select style={input} value={String(unitForm.baths)}
                  onChange={e => setUnitForm({ ...unitForm, baths: e.target.value })}>
                  {BATH_OPTIONS.map(b => <option key={b} value={b}>{b} bath{parseFloat(b) !== 1 ? 's' : ''}</option>)}
                </select>
              </div>
              <div>
                <label style={label}>Sqft</label>
                <input style={input} type="number" value={unitForm.sqft} placeholder="850"
                  onChange={e => setUnitForm({ ...unitForm, sqft: e.target.value })} />
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={label}>Market Rent ($/mo)</label>
              <input style={input} type="number" value={unitForm.current_rent} placeholder="1800"
                onChange={e => setUnitForm({ ...unitForm, current_rent: e.target.value })} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 24 }}>
              <div>
                <label style={label}>Laundry</label>
                <select style={input} value={unitForm.laundry}
                  onChange={e => setUnitForm({ ...unitForm, laundry: e.target.value })}>
                  {['in-unit', 'shared', 'hookups only', 'none'].map(l => <option key={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <label style={label}>Parking</label>
                <select style={input} value={unitForm.parking}
                  onChange={e => setUnitForm({ ...unitForm, parking: e.target.value })}>
                  {['included', '1 space', '2 spaces', 'street only', 'none'].map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label style={label}>Pets</label>
                <select style={input} value={unitForm.pets}
                  onChange={e => setUnitForm({ ...unitForm, pets: e.target.value })}>
                  {['No pets', 'Cats only', 'Small dogs (under 25 lbs)', 'Large dogs allowed', 'All pets welcome', 'Case by case basis'].map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label style={label}>Garage / Parking</label>
                <select style={input} value={unitForm.garage || 'No parking'}
                  onChange={e => setUnitForm({ ...unitForm, garage: e.target.value })}>
                  {['No parking', 'Street parking only', '1 car garage', '2 car garage', 'Shared garage', 'Carport', 'Assigned spot', 'Driveway'].map(g => <option key={g}>{g}</option>)}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={saveUnit} disabled={saving || !unitForm.building_id} style={{ ...btn.primary }}>
                {saving ? 'Saving…' : editingUnit ? 'Save Changes' : 'Save Unit'}
              </button>
              <button onClick={() => { setShowAddUnit(false); setEditingUnit(null); setUnitForm(emptyUnit); setUnitLookupResult(null); setUnitAddressSelected(false); }}
                style={{ ...btn.ghost }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showWizard && (
        <AddTenantWizard
          preselectedUnit={wizardUnit}
          onManualBuilding={!wizardUnit&&!unitIntake?()=>{setShowWizard(false);setBuildingForm(emptyBuilding);setEditingBuilding(null);setShowAddBuilding(true);}:undefined}
          onManualUnit={unitIntake && buildings.length > 0 ? () => { setShowWizard(false); setUnitIntake(false); setShowAddUnit(true); } : undefined}
          onComplete={() => { setShowWizard(false); setUnitIntake(false); setWizardUnit(null); fetchAll(); }}
          onClose={() => { setShowWizard(false); setUnitIntake(false); setWizardUnit(null); }}
        />
      )}

      {showUpgrade && (
        <UpgradeModal
          reason={showUpgrade}
          onClose={() => setShowUpgrade(null)}
        />
      )}

      {/* Features Modal */}
      {showFeaturesModal && featuresUnit && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,52,96,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}
          onClick={() => setShowFeaturesModal(false)}>
          <div style={{ background: T.surface, borderRadius: 16, padding: isMobile ? 24 : 32, maxWidth: 700, width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(15,52,96,0.25)' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 20, color: T.navy }}>Property Features</div>
              <button onClick={() => setShowFeaturesModal(false)} style={{ background: 'none', border: 'none', fontSize: 22, color: T.inkMuted, cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>
            <div style={{ fontSize: 13, color: T.inkMuted, marginBottom: 16 }}>
              Select features for <strong>{featuresUnit.unit_number ? 'Unit ' + featuresUnit.unit_number : featuresUnit.address}</strong> to improve FMV accuracy.
            </div>
            <div style={{ background: T.tealLight, borderRadius: 8, padding: '10px 14px', marginBottom: 20, fontSize: 12, color: T.tealDark }}>
              💡 Premium features like private yards, garages, and renovations can add $50-200/mo to fair market value.
            </div>

            {([
              ['Outdoor & Parking', ['Attached garage', 'Detached garage', 'Carport', 'Private backyard', 'Shared backyard', 'Patio/deck', 'Balcony', 'Pool access', 'Fenced yard', 'EV charging']],
              ['Laundry & Climate', ['In-unit washer/dryer', 'In-unit hookups only', 'Shared laundry', 'Central AC', 'Central heat', 'Fireplace', 'Ceiling fans']],
              ['Kitchen & Bath', ['New appliances', 'Stainless steel appliances', 'Dishwasher', 'Granite/quartz counters', 'Updated bathroom', 'Walk-in shower', 'Double vanity']],
              ['Layout & Floors', ['Walk-in closet', 'Open floor plan', 'High ceilings', 'Hardwood floors', 'New carpet', 'Built-in storage']],
              ['Smart & Security', ['Smart thermostat', 'Smart locks', 'Security system', 'Doorbell camera', 'Gated community']],
              ['Views & Setting', ['Mountain views', 'Ocean views', 'City views', 'Quiet street', 'Corner unit', 'Top floor', 'Recently renovated']],
              ['Location', ['Walk to beach', 'Walk to downtown', 'Near transit', 'Near schools', 'Near grocery', 'Quiet neighborhood']],
              ['Pets & Utilities', ['Pet friendly', 'Dogs allowed', 'Cats allowed', 'Water included', 'Trash included', 'Internet included']],
            ] as [string, string[]][]).map(([cat, features]) => (
              <div key={cat} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: T.navy, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>{cat}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {features.map(f => {
                    const active = featuresSelected.includes(f);
                    return (
                      <button key={f} onClick={() => setFeaturesSelected(prev => active ? prev.filter(x => x !== f) : [...prev, f])}
                        style={{ background: active ? T.teal : T.surface, color: active ? T.navy : T.inkMuted, border: `1px solid ${active ? T.teal : T.border}`, borderRadius: 14, padding: '5px 11px', fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.12s' }}>
                        {active ? '✓ ' : ''}{f}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.navy, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>Custom Features</div>
              <textarea value={featuresCustom} onChange={e => setFeaturesCustom(e.target.value)}
                placeholder="e.g. Custom built-ins, oversized lot, new roof 2025 (comma separated)"
                style={{ ...input, minHeight: 50, resize: 'vertical' as const }} />
            </div>

            <div style={{ background: T.bg, borderRadius: T.radiusSm, padding: 12, marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: T.inkMuted, marginBottom: 4 }}>Selected: {featuresSelected.length} features</div>
              {featuresSelected.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                  {featuresSelected.map(f => (
                    <span key={f} style={{ background: T.teal, color: T.navy, fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 6 }}>{f}</span>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setShowFeaturesModal(false)} style={{ ...btn.ghost, flex: 1 }}>Cancel</button>
              <button onClick={async () => {
                setFeaturesSaving(true);
                const all = [...featuresSelected, ...featuresCustom.split(',').map(s => s.trim()).filter(Boolean)];
                const str = all.join(', ');
                await supabase.from('properties').update({ differentiators: str }).eq('id', featuresUnit.id);
                setShowFeaturesModal(false);
                setFeaturesSaving(false);
                await fetchAll();
              }} disabled={featuresSaving}
                style={{ ...btn.primary, flex: 1, opacity: featuresSaving ? 0.6 : 1 }}>
                {featuresSaving ? 'Saving...' : 'Save Features'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}