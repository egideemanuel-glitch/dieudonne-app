import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bike,
  Compass,
  ExternalLink,
  KeyRound,
  LocateFixed,
  MapPin,
  Navigation,
  Plus,
  Star,
  Truck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  assignDelivery,
  createDeliveryRequest,
  listDeliveryAgents,
  listDeliveryOrders,
  registerAsDeliveryAgent,
  updateDeliveryStatus,
} from '../../services/deliveryService';
import type { AppSection, DeliveryAgent, DeliveryOrder } from '../../types/models';

interface DeliverySectionProps {
  onBack?: () => void;
  onOpenSection?: (section: AppSection, focusId?: string) => void;
}

interface GpsCoords {
  lat: number;
  lng: number;
  accuracyMeters?: number;
}

const HUB_COORDS: Record<string, { lat: number; lng: number }> = {
  'Central Warehouse Hub': { lat: -1.9441, lng: 30.0619 }, // Kigali City Center
  'Kigali Innovation City': { lat: -1.9367, lng: 30.1306 },
  'Nyarugenge, Kigali': { lat: -1.9536, lng: 30.0606 },
  'Kacyiru, Gasabo': { lat: -1.9396, lng: 30.0886 },
  'Kimironko, Gasabo': { lat: -1.9482, lng: 30.1257 },
  'Remera, Kigali': { lat: -1.9579, lng: 30.1095 },
};

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function buildDirectionsUrl(origin: string, destination: string, gps?: GpsCoords | null): string {
  const orig = gps ? `${gps.lat.toFixed(6)},${gps.lng.toFixed(6)}` : origin;
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(orig)}&destination=${encodeURIComponent(destination)}&travelmode=driving`;
}

export function DeliverySection({ onBack }: DeliverySectionProps) {
  const { profile, requireAuth } = useAuth();

  const [deliveries, setDeliveries] = useState<DeliveryOrder[]>([]);
  const [agents, setAgents] = useState<DeliveryAgent[]>([]);
  const [tab, setTab] = useState<'active' | 'agents' | 'history'>('active');

  // GPS & Location Permission state
  const [gpsCoords, setGpsCoords] = useState<GpsCoords | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable'>('idle');
  const [gpsError, setGpsError] = useState('');

  // Modals
  const [newDeliveryModal, setNewDeliveryModal] = useState(false);
  const [registerAgentModal, setRegisterAgentModal] = useState(false);

  // Forms
  const [custName, setCustName] = useState('');
  const [dropoffArea, setDropoffArea] = useState('Nyarugenge, Kigali');
  const [pickupLocation, setPickupLocation] = useState('Central Warehouse Hub');
  const [feeUsd, setFeeUsd] = useState(5.0);

  // Agent form
  const [vehicle, setVehicle] = useState<'bicycle' | 'motorcycle' | 'car' | 'van'>('motorcycle');
  const [phone, setPhone] = useState('+250 788 000 111');

  const [feedback, setFeedback] = useState('');

  const loadData = () => {
    Promise.all([listDeliveryOrders(), listDeliveryAgents()]).then(([dList, aList]) => {
      setDeliveries(dList);
      setAgents(aList);
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const requestCurrentLocation = (applyToField?: 'pickup' | 'dropoff') => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      setGpsError('Geolocation is not supported by this browser/device.');
      return;
    }
    setGpsStatus('requesting');
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: GpsCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: Math.round(pos.coords.accuracy),
        };
        setGpsCoords(coords);
        setGpsStatus('granted');
        const label = `GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`;
        if (applyToField === 'pickup') setPickupLocation(label);
        if (applyToField === 'dropoff') setDropoffArea(label);
        setFeedback(`Location captured (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}, ±${coords.accuracyMeters}m).`);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsError('Location permission denied. Enable location access in your browser/Android settings or enter your district manually.');
        } else if (err.code === err.TIMEOUT) {
          setGpsStatus('unavailable');
          setGpsError('GPS lookup timed out. Check device signal or enter address manually.');
        } else {
          setGpsStatus('unavailable');
          setGpsError('Unable to determine GPS position right now. Enter address manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const routeMetrics = useMemo(() => {
    const knownPickup = HUB_COORDS[pickupLocation];
    const origin = gpsCoords || knownPickup;
    const dest = HUB_COORDS[dropoffArea];
    if (!origin || !dest) return null;
    const km = haversineKm(origin, dest);
    const estMinutes = Math.max(8, Math.round((km / 26) * 60 + 6));
    return { km: km.toFixed(1), estMinutes };
  }, [gpsCoords, pickupLocation, dropoffArea]);

  const handleCreateDelivery = async (e: FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) return;
    const item = await createDeliveryRequest({
      orderId: `ORD-${Date.now().toString().slice(-4)}`,
      customerName: custName.trim(),
      dropoffArea: dropoffArea.trim(),
      pickupLocation: pickupLocation.trim(),
      feeUsd: Number(feeUsd) || 5.0,
    });
    setDeliveries((prev) => [item, ...prev]);
    setNewDeliveryModal(false);
    setCustName('');
    setFeedback(`Delivery dispatch created. Confirmation PIN: ${item.confirmationCode}`);
  };

  const handleRegisterAgent = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    const ag = await registerAsDeliveryAgent(profile, vehicle, phone);
    setAgents((prev) => [ag, ...prev]);
    setRegisterAgentModal(false);
    setFeedback(`Registered ${profile.displayName} as a DIEUDONNE courier provider.`);
  };

  const handleStatusChange = async (id: string, status: DeliveryOrder['status']) => {
    await updateDeliveryStatus(id, status);
    setDeliveries((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status } : d)),
    );
    setFeedback(`Updated delivery package status to ${status.replace('_', ' ')}.`);
  };

  const handleAssign = async (deliveryId: string, agent: DeliveryAgent) => {
    await assignDelivery(deliveryId, agent);
    loadData();
    setFeedback(`Assigned delivery package to ${agent.displayName}.`);
  };

  const activeDeliveries = deliveries.filter((d) => d.status !== 'delivered' && d.status !== 'failed');
  const pastDeliveries = deliveries.filter((d) => d.status === 'delivered' || d.status === 'failed');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <Truck className="w-6 h-6 text-[#E5484D]" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100">
                DIEUDONNE Delivery & Logistics
              </h1>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              GPS route directions, privacy-preserving dispatch areas, couriers, and PIN confirmation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => requestCurrentLocation()}
            disabled={gpsStatus === 'requesting'}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold hover:border-[#E5484D] cursor-pointer disabled:opacity-50"
          >
            <LocateFixed className={`w-4 h-4 ${gpsStatus === 'granted' ? 'text-emerald-600' : 'text-[#E5484D]'}`} />
            {gpsStatus === 'requesting'
              ? 'Locating…'
              : gpsCoords
              ? `GPS Ready (±${gpsCoords.accuracyMeters ?? 0}m)`
              : 'Enable GPS'}
          </button>
          <button
            type="button"
            onClick={() => setNewDeliveryModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Request Delivery
          </button>
          <button
            type="button"
            onClick={() => setRegisterAgentModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            <Bike className="w-4 h-4" />
            Become Courier
          </button>
        </div>
      </div>

      {/* Location & Directions Status Strip */}
      {(gpsCoords || gpsError) && (
        <div
          className={`p-3.5 rounded-xl text-xs border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            gpsError
              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
              : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 shrink-0" />
            {gpsError ? (
              <span>{gpsError}</span>
            ) : (
              <span>
                Device GPS active: <strong>{gpsCoords?.lat.toFixed(5)}, {gpsCoords?.lng.toFixed(5)}</strong> (accuracy ±{gpsCoords?.accuracyMeters}m). Directions links use your live origin.
              </span>
            )}
          </div>
          {gpsCoords && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${gpsCoords.lat},${gpsCoords.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline shrink-0"
            >
              View on Google Maps
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
          {feedback}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'active', label: `Active Dispatches (${activeDeliveries.length})` },
            { id: 'agents', label: `Registered Couriers (${agents.length})` },
            { id: 'history', label: `Delivery History (${pastDeliveries.length})` },
          ] as const
        ).map((tItem) => (
          <button
            type="button"
            key={tItem.id}
            onClick={() => setTab(tItem.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === tItem.id
                ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                : 'bg-white dark:bg-[#141417] text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-zinc-100 border border-[#E6E6E1] dark:border-zinc-800'
            }`}
          >
            {tItem.label}
          </button>
        ))}
      </div>

      {/* Tab: Active Dispatches */}
      {tab === 'active' && (
        <div className="space-y-4">
          {activeDeliveries.length === 0 ? (
            <div className="py-12 text-center bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl text-xs text-zinc-500">
              No active delivery dispatches in transit.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeDeliveries.map((del) => {
                const origCoord = gpsCoords || HUB_COORDS[del.pickupLocation];
                const destCoord = HUB_COORDS[del.dropoffArea];
                const estDistKm = origCoord && destCoord ? haversineKm(origCoord, destCoord) : null;
                const etaMin = estDistKm !== null ? Math.max(8, Math.round((estDistKm / 26) * 60 + 6)) : null;

                return (
                  <div key={del.id} className="p-5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num font-bold text-xs text-[#E5484D]">{del.orderId}</span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-600">
                          {del.status.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <div className="font-bold text-sm text-[#111110] dark:text-zinc-100">{del.customerName}</div>
                        <div className="flex items-center gap-1.5 text-zinc-500">
                          <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span className="truncate">Destination: <strong>{del.dropoffArea}</strong></span>
                        </div>
                        <div className="flex items-center gap-1.5 text-zinc-500">
                          <Navigation className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span className="truncate">Pickup: {del.pickupLocation}</span>
                        </div>
                        {estDistKm !== null && (
                          <div className="text-[11px] text-zinc-500 font-mono-num">
                            Est. route: {estDistKm.toFixed(1)} km · ~{etaMin} min drive
                          </div>
                        )}
                        {del.assignedAgentName && (
                          <div className="text-emerald-600 font-semibold text-[11px]">
                            Courier: {del.assignedAgentName}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1 text-zinc-500">
                          <KeyRound className="w-3.5 h-3.5 text-[#E5484D]" />
                          PIN: <strong className="font-mono-num text-[#111110] dark:text-zinc-100">{del.confirmationCode}</strong>
                        </span>
                        <span className="font-mono-num font-bold text-emerald-600">${del.feeUsd.toFixed(2)}</span>
                      </div>

                      <a
                        href={buildDirectionsUrl(del.pickupLocation, del.dropoffArea, gpsCoords)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-1.5 px-3 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 hover:border-[#E5484D] text-[11px] font-semibold flex items-center justify-center gap-1.5 text-[#111110] dark:text-zinc-100"
                      >
                        <Navigation className="w-3 h-3 text-[#E5484D]" />
                        Open Turn-by-Turn Directions
                        <ExternalLink className="w-3 h-3 text-zinc-400" />
                      </a>

                      {/* Quick status transitions */}
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        {del.status === 'requested' && agents[0] && (
                          <button
                            type="button"
                            onClick={() => handleAssign(del.id, agents[0])}
                            className="col-span-2 py-1.5 rounded-lg bg-[#E5484D] text-white font-semibold text-[11px] cursor-pointer"
                          >
                            Dispatch to {agents[0].displayName}
                          </button>
                        )}
                        {del.status === 'assigned' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(del.id, 'picked_up')}
                            className="py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 font-semibold text-[11px] cursor-pointer"
                          >
                            Picked Up
                          </button>
                        )}
                        {(del.status === 'assigned' || del.status === 'picked_up') && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(del.id, 'in_transit')}
                            className="py-1.5 rounded-lg bg-amber-500/10 text-amber-600 font-semibold text-[11px] cursor-pointer"
                          >
                            In Transit
                          </button>
                        )}
                        {del.status === 'in_transit' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(del.id, 'delivered')}
                            className="col-span-2 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 font-semibold text-[11px] cursor-pointer"
                          >
                            Verify PIN & Confirm Delivered
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Couriers */}
      {tab === 'agents' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              Verified Couriers & Fleet ({agents.length})
            </h2>
            <button
              type="button"
              onClick={() => setRegisterAgentModal(true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold cursor-pointer"
            >
              + Register Courier
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {agents.map((ag) => (
              <div key={ag.id} className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-[#111110] dark:text-zinc-100">{ag.displayName}</div>
                  <span className="capitalize font-semibold text-[10px] px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800">
                    {ag.vehicleType}
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-500">
                  <span>Completed: <strong>{ag.completedDeliveries} trips</strong></span>
                  <span className="flex items-center gap-1 text-amber-500 font-bold">
                    <Star className="w-3.5 h-3.5 fill-current" /> {ag.rating}
                  </span>
                </div>
                {ag.phone && <div className="text-zinc-400">Contact: {ag.phone}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: History */}
      {tab === 'history' && (
        <div className="space-y-4">
          <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
            Delivered Shipments History
          </h2>
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl divide-y divide-[#E6E6E1] dark:divide-zinc-800">
            {pastDeliveries.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">No completed deliveries yet.</div>
            ) : (
              pastDeliveries.map((del) => (
                <div key={del.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-sm text-[#111110] dark:text-zinc-100">{del.customerName} · {del.orderId}</div>
                    <div className="text-zinc-500 mt-0.5">{del.dropoffArea}</div>
                  </div>
                  <div className="text-end">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 font-bold text-[10px] uppercase">
                      {del.status}
                    </span>
                    <div className="font-mono-num font-bold mt-1">${del.feeUsd.toFixed(2)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal: Create Delivery Request */}
      {newDeliveryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Create Delivery Request</h3>
            <form onSubmit={handleCreateDelivery} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Customer / Recipient Name</label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="e.g. Marie Uwase"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold">Dropoff Area (District / GPS)</label>
                  <button
                    type="button"
                    onClick={() => requestCurrentLocation('dropoff')}
                    className="text-[11px] font-semibold text-[#E5484D] hover:underline cursor-pointer"
                  >
                    Use My GPS
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={dropoffArea}
                  onChange={(e) => setDropoffArea(e.target.value)}
                  placeholder="e.g. Kacyiru, Gasabo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold">Pickup Location</label>
                    <button
                      type="button"
                      onClick={() => requestCurrentLocation('pickup')}
                      className="text-[10px] font-semibold text-[#E5484D] hover:underline cursor-pointer"
                    >
                      GPS
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Delivery Fee (USD)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={feeUsd}
                    onChange={(e) => setFeeUsd(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-mono-num"
                  />
                </div>
              </div>
              {routeMetrics && (
                <div className="p-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 flex items-center justify-between text-[11px]">
                  <span>Estimated Distance: <strong>{routeMetrics.km} km</strong> (~{routeMetrics.estMinutes} min)</span>
                  <a
                    href={buildDirectionsUrl(pickupLocation, dropoffArea, gpsCoords)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#E5484D] font-semibold underline"
                  >
                    Preview Route
                  </a>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewDeliveryModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Dispatch Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Register Courier */}
      {registerAgentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Register as DIEUDONNE Courier</h3>
            <form onSubmit={handleRegisterAgent} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Vehicle Mode</label>
                <select
                  value={vehicle}
                  onChange={(e) => setVehicle(e.target.value as 'bicycle' | 'motorcycle' | 'car' | 'van')}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                >
                  <option value="motorcycle">Motorcycle</option>
                  <option value="bicycle">Bicycle</option>
                  <option value="car">Car</option>
                  <option value="van">Van / Light Truck</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Phone Number for Dispatches</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRegisterAgentModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Join Courier Fleet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
