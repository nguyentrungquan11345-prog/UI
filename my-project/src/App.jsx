import React, { useState, useEffect, useRef } from 'react';
import { 
  Leaf, 
  Droplet, 
  Wind, 
  Sun, 
  Thermometer, 
  Calendar, 
  Clock, 
  Trash2, 
  Plus, 
  Search, 
  Sliders, 
  X, 
  Power, 
  AlertTriangle, 
  CheckCircle2, 
  Activity,
  Wifi,
  WifiOff,
  SlidersHorizontal,
  ChevronRight,
  Sparkles
} from 'lucide-react';

export default function App() {
  // Navigation & Tabs state
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // Modals state
  const [showPlantModal, setShowPlantModal] = useState(false);
  const [showSchedModal, setShowSchedModal] = useState(false);
  const [showSimulator, setShowSimulator] = useState(false);
  
  // Local notification toasts
  const [toasts, setToasts] = useState([]);
  
  // Client state synced with Server
  const [sensors, setSensors] = useState({ soilMoisture: 2450, temperature: 28.5, airHumidity: 62, light: 850 });
  const [thresholds, setThresholds] = useState({ dry: 1200, wet: 3800 });
  const [autoWater, setAutoWater] = useState(true);
  const [valveActive, setValveActive] = useState(false);
  const [valveZones, setValveZones] = useState({ A: false, B: false, C: false });
  const [fluctuate, setFluctuate] = useState(true);
  const [logs, setLogs] = useState([]);
  const [plants, setPlants] = useState([]);
  const [schedules, setSchedules] = useState([]);
  
  // Connection state
  const [connected, setConnected] = useState(true);
  
  // Filters
  const [plantSearch, setPlantSearch] = useState('');

  // Refs to avoid double popups
  const lastLogsCount = useRef(0);
  const [timeStr, setTimeStr] = useState('12:00:00');

  // Helper: Toast alerts generator
  const triggerToast = (type, title, message) => {
    const id = Date.now() + Math.random().toString(36).substring(2, 5);
    setToasts(prev => [...prev, { id, type, title, message }]);
    
    // Auto dismiss
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  // Polling Dashboard API
  const fetchDashboard = async () => {
    try {
      const res = await fetch('/api/dashboard');
      if (!res.ok) throw new Error();
      const data = await res.json();
      
      setSensors(data.sensors);
      setThresholds(data.thresholds);
      setAutoWater(data.autoWater);
      setValveActive(data.valveActive);
      setValveZones(data.valveZones);
      setFluctuate(data.fluctuate);
      setLogs(data.logs);
      setConnected(true);

      // Check if new logs appeared on Server
      if (data.logs.length > 0) {
        if (lastLogsCount.current === 0) {
          lastLogsCount.current = data.logs.length;
        } else if (data.logs.length > lastLogsCount.current) {
          const latest = data.logs[0];
          let toastType = 'info';
          if (latest.type === 'success') toastType = 'success';
          else if (latest.type === 'warning') toastType = 'warning';
          else if (latest.type === 'danger') toastType = 'danger';

          triggerToast(toastType, 'System Response', latest.msg);
          lastLogsCount.current = data.logs.length;
        }
      }
    } catch (e) {
      setConnected(false);
    }
  };

  const fetchPlants = async () => {
    try {
      const res = await fetch('/api/plants');
      if (res.ok) {
        const data = await res.json();
        setPlants(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchSchedules = async () => {
    try {
      const res = await fetch('/api/schedules');
      if (res.ok) {
        const data = await res.json();
        setSchedules(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // INITIAL LOAD & BACKGROUND POLLING
  useEffect(() => {
    fetchDashboard();
    fetchPlants();
    fetchSchedules();

    // Clock
    const timer = setInterval(() => {
      setTimeStr(new Date().toLocaleTimeString('en-US'));
    }, 1000);

    // REST poll loop every 1.5 seconds
    const pollTimer = setInterval(fetchDashboard, 1500);

    return () => {
      clearInterval(timer);
      clearInterval(pollTimer);
    };
  }, []);

  // Sync logs length changes
  useEffect(() => {
    lastLogsCount.current = logs.length;
  }, [logs]);

  const handleTogglePump = async () => {
    const targetState = !valveActive;
    try {
      const res = await fetch('/api/water/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: targetState })
      });
      if (res.ok) {
        const result = await res.json();
        setValveActive(result.state.valveActive);
        setValveZones(result.state.valveZones);
        setAutoWater(result.state.autoWater);
        
        triggerToast(
          targetState ? 'success' : 'info', 
          targetState ? 'Pump Activated' : 'Pump Deactivated', 
          targetState ? 'Switched to manual mode. Pump is active.' : 'Water pump valves are completely closed.'
        );
      }
    } catch (e) {
      triggerToast('danger', 'Connection Error', 'Could not send pump control command.');
    }
  };

  const handleToggleZone = async (zone, currentOpen) => {
    const targetOpen = !currentOpen;
    try {
      const res = await fetch('/api/water/zone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zone, open: targetOpen })
      });
      if (res.ok) {
        const result = await res.json();
        setValveActive(result.state.valveActive);
        setValveZones(result.state.valveZones);
        setAutoWater(result.state.autoWater);
        
        triggerToast('info', 'Valve Control', `Successfully ${targetOpen ? 'opened' : 'closed'} solenoid valve for Zone ${zone}.`);
      }
    } catch (e) {
      triggerToast('danger', 'Connection Error', 'Could not control zone valve.');
    }
  };

  const handleUpdateSettings = async (updates) => {
    try {
      const res = await fetch('/api/settings/thresholds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        const result = await res.json();
        setThresholds(result.state.thresholds);
        setAutoWater(result.state.autoWater);
        setFluctuate(result.state.fluctuate);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleUpdateSimulator = async (updates) => {
    try {
      const res = await fetch('/api/simulator/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        const result = await res.json();
        setSensors(result.state.sensors);
        setFluctuate(result.state.fluctuate);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddPlantSubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const newPlant = {
      name: formData.get('name'),
      type: formData.get('type'),
      zone: formData.get('zone'),
      waterFreq: formData.get('waterFreq'),
      idealMoist: parseInt(formData.get('idealMoist')),
      date: formData.get('date'),
      notes: formData.get('notes'),
    };

    try {
      const res = await fetch('/api/plants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newPlant)
      });
      if (res.ok) {
        triggerToast('success', 'Plant Registered', `Successfully registered ${newPlant.name} in Zone ${newPlant.zone}.`);
        setShowPlantModal(false);
        fetchPlants();
      }
    } catch (e) {
      triggerToast('danger', 'Error Adding Plant', 'Could not save new plant.');
    }
  };

  const handleDeletePlant = async (id) => {
    if (!confirm('Are you sure you want to delete this plant from the database?')) return;
    try {
      const res = await fetch(`/api/plants/${id}`, { method: 'DELETE' });
      if (res.ok) {
        triggerToast('info', 'Plant Deleted', 'Plant information has been removed.');
        fetchPlants();
      }
    } catch (e) {
      triggerToast('danger', 'Deletion Error', 'Could not delete plant.');
    }
  };

  const handleAddScheduleSubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const checkedDays = Array.from(e.target.querySelectorAll('input[name="schedDays"]:checked')).map(chk => parseInt(chk.value));
    
    if (checkedDays.length === 0) {
      alert('Please select at least 1 repeat day in the week!');
      return;
    }

    const newSched = {
      name: formData.get('name'),
      zone: formData.get('zone'),
      time: formData.get('time'),
      duration: parseInt(formData.get('duration')),
      days: checkedDays
    };

    try {
      const res = await fetch('/api/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSched)
      });
      if (res.ok) {
        triggerToast('success', 'Schedule Set', `Set schedule '${newSched.name}' successfully.`);
        setShowSchedModal(false);
        fetchSchedules();
      }
    } catch (e) {
      triggerToast('danger', 'Scheduling Error', 'Could not create new watering schedule.');
    }
  };

  const handleDeleteSchedule = async (id) => {
    if (!confirm('Are you sure you want to delete this automatic watering schedule?')) return;
    try {
      const res = await fetch(`/api/schedules/${id}`, { method: 'DELETE' });
      if (res.ok) {
        triggerToast('info', 'Schedule Cancelled', 'Watering schedule has been removed.');
        fetchSchedules();
      }
    } catch (e) {
      triggerToast('danger', 'Cancellation Error', 'Could not delete watering schedule.');
    }
  };

  const getLcdLines = () => {
    const padStr = (str, len) => {
      const vnMap = {
        'á': 'a', 'à': 'a', 'ả': 'a', 'ã': 'a', 'ạ': 'a', 'ă': 'a', 'ắ': 'a', 'ằ': 'a', 'ẳ': 'a', 'ẵ': 'a', 'ặ': 'a', 'â': 'a', 'ấ': 'a', 'ầ': 'a', 'ẩ': 'a', 'ẫ': 'a', 'ậ': 'a',
        'é': 'e', 'è': 'e', 'ẻ': 'e', 'ẽ': 'e', 'ẹ': 'e', 'ê': 'e', 'ế': 'e', 'ề': 'e', 'ể': 'e', 'ễ': 'e', 'ệ': 'e',
        'í': 'i', 'ì': 'i', 'ỉ': 'i', 'ĩ': 'i', 'ị': 'i',
        'ó': 'o', 'ò': 'o', 'ỏ': 'o', 'õ': 'o', 'ọ': 'o', 'ô': 'o', 'ố': 'o', 'ồ': 'o', 'ổ': 'o', 'ỗ': 'o', 'ộ': 'o', 'ơ': 'o', 'ớ': 'o', 'ờ': 'o', 'ở': 'o', 'ỡ': 'o', 'ợ': 'o',
        'ú': 'u', 'ù': 'u', 'ủ': 'u', 'ũ': 'u', 'ụ': 'u', 'ư': 'u', 'ứ': 'u', 'ừ': 'u', 'ử': 'u', 'ữ': 'u', 'ự': 'u',
        'ý': 'y', 'ỳ': 'y', 'ỷ': 'y', 'ỹ': 'y', 'ỵ': 'y', 'đ': 'd',
        'Á': 'A', 'À': 'A', 'Ả': 'A', 'Ã': 'A', 'Ạ': 'A', 'Ă': 'A', 'Ắ': 'A', 'Ằ': 'A', 'Ẳ': 'A', 'Ẵ': 'A', 'Ặ': 'A', 'Â': 'A', 'Ấ': 'A', 'Ầ': 'A', 'Ẩ': 'A', 'Ẫ': 'A', 'Ậ': 'A',
        'É': 'E', 'È': 'E', 'Ẻ': 'E', 'Ẽ': 'E', 'Ẹ': 'E', 'Ê': 'E', 'Ế': 'E', 'Ề': 'E', 'Ể': 'E', 'Ễ': 'E', 'Ệ': 'E',
        'Í': 'I', 'Ì': 'I', 'Ỉ': 'I', 'Ĩ': 'I', 'Ị': 'I',
        'Ó': 'O', 'Ò': 'O', 'Ỏ': 'O', 'Õ': 'O', 'Ọ': 'O', 'Ô': 'O', 'Ố': 'O', 'Ồ': 'O', 'Ổ': 'O', 'Ỗ': 'O', 'Ộ': 'O', 'Ơ': 'O', 'Ớ': 'O', 'Ờ': 'O', 'Ở': 'O', 'Ỡ': 'O', 'Ợ': 'O',
        'Ú': 'U', 'Ù': 'U', 'Ủ': 'U', 'Ũ': 'U', 'Ụ': 'U', 'Ư': 'U', 'Ứ': 'U', 'Ừ': 'U', 'Ử': 'U', 'Ữ': 'U', 'Ự': 'U',
        'Ý': 'Y', 'Ỹ': 'Y', 'Ỵ': 'Y', 'Đ': 'D'
      };
      const cleaned = str.split('').map(c => vnMap[c] || c).join('').toUpperCase();
      if (cleaned.length > len) return cleaned.substring(0, len);
      return cleaned + ' '.repeat(len - cleaned.length);
    };

    const soil = sensors.soilMoisture;
    const temp = sensors.temperature.toFixed(1);
    const hum = sensors.airHumidity;

    // Line 1
    let l1 = `MODE: ${autoWater ? 'AUTO' : 'MANU'} | `;
    if (soil < thresholds.dry) l1 += 'STAT: DRY';
    else if (soil > thresholds.wet) l1 += 'STAT: FLOODED!';
    else l1 += 'STAT: ONLINE';

    // Line 2
    let l2 = 'PUMP: ';
    if (valveActive) {
      const active = [];
      if (valveZones.A) active.push('A');
      if (valveZones.B) active.push('B');
      if (valveZones.C) active.push('C');
      l2 += `OPEN [${active.join(',') || 'ALL'}]`;
    } else {
      l2 += 'OFF';
    }

    // Line 3
    const l3 = `TEMP: ${temp}C | HUM: ${hum}%`;

    // Line 4
    let soilCat = 'NORMAL';
    if (soil < thresholds.dry) soilCat = 'TOO DRY!';
    else if (soil > thresholds.wet) soilCat = 'FLOODED!!';
    const l4 = `SOIL MOIST: ${soil} (${soilCat})`;

    return [padStr(l1, 20), padStr(l2, 20), padStr(l3, 20), padStr(l4, 20)];
  };

  const lcdLines = getLcdLines();

  // Weekly Calendar Hours Renderer
  const hoursGrid = [];
  const startHour = 6;
  const endHour = 22;
  for (let h = startHour; h <= endHour; h++) {
    hoursGrid.push(`${h.toString().padStart(2, '0')}:00`);
  }

  // Days of week
  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="flex min-h-screen w-full bg-black/40 backdrop-blur-[8px] shadow-[0_0_60px_rgba(0,0,0,0.85)] overflow-hidden rounded-[30px] my-6">
      
      {/* ==========================================================================
         SIDEBAR NAVIGATION
         ========================================================================== */}
      <aside className="w-[280px] bg-slate-950/70 border-r border-white/5 backdrop-blur-xl flex flex-col p-8 z-40 max-lg:hidden">
        <div className="flex items-center gap-3 mb-12">
          <Leaf className="text-brand-emerald text-shadow" size={32} />
          <h2 className="text-xl font-bold bg-gradient-to-r from-white via-slate-100 to-brand-emerald bg-clip-text text-transparent">
            SmartGarden
          </h2>
        </div>

        <nav className="flex flex-col gap-3 flex-1">
          <button 
            onClick={() => setActiveTab('dashboard')}
            className={`flex items-center gap-4 px-5 py-4 rounded-xl font-semibold text-sm transition-all border ${
              activeTab === 'dashboard' 
                ? 'bg-gradient-to-r from-brand-emerald/15 to-brand-sky/5 border-brand-emerald/25 text-white shadow-inner shadow-brand-emerald/10' 
                : 'border-transparent text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Activity className={activeTab === 'dashboard' ? 'text-brand-emerald' : ''} size={18} />
            <span>Dashboard</span>
          </button>

          <button 
            onClick={() => setActiveTab('watering')}
            className={`flex items-center gap-4 px-5 py-4 rounded-xl font-semibold text-sm transition-all border ${
              activeTab === 'watering' 
                ? 'bg-gradient-to-r from-brand-emerald/15 to-brand-sky/5 border-brand-emerald/25 text-white shadow-inner shadow-brand-emerald/10' 
                : 'border-transparent text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Droplet className={activeTab === 'watering' ? 'text-brand-emerald' : ''} size={18} />
            <span>Watering</span>
          </button>

          <button 
            onClick={() => setActiveTab('plants')}
            className={`flex items-center gap-4 px-5 py-4 rounded-xl font-semibold text-sm transition-all border ${
              activeTab === 'plants' 
                ? 'bg-gradient-to-r from-brand-emerald/15 to-brand-sky/5 border-brand-emerald/25 text-white shadow-inner shadow-brand-emerald/10' 
                : 'border-transparent text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Leaf className={activeTab === 'plants' ? 'text-brand-emerald' : ''} size={18} />
            <span>Plants</span>
          </button>

          <button 
            onClick={() => setActiveTab('schedule')}
            className={`flex items-center gap-4 px-5 py-4 rounded-xl font-semibold text-sm transition-all border ${
              activeTab === 'schedule' 
                ? 'bg-gradient-to-r from-brand-emerald/15 to-brand-sky/5 border-brand-emerald/25 text-white shadow-inner shadow-brand-emerald/10' 
                : 'border-transparent text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Calendar className={activeTab === 'schedule' ? 'text-brand-emerald' : ''} size={18} />
            <span>Schedules</span>
          </button>
        </nav>

        <div className="pt-6 border-t border-white/5">
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="w-2 h-2 rounded-full bg-brand-emerald animate-ping"></span>
            <span>System Online</span>
          </div>
        </div>
      </aside>

      {/* ==========================================================================
         MAIN CONTENT AREA
         ========================================================================== */}
      <main className="flex-1 flex flex-col p-8 lg:px-12 overflow-y-auto h-screen relative">
        
        {/* TOP BAR HEADER */}
        <header className="flex justify-between items-center mb-10 max-sm:flex-col max-sm:items-start gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2 max-sm:text-2xl bg-gradient-to-r from-white via-slate-100 to-brand-emerald bg-clip-text text-transparent">
              Hello, Gardener! <span className="animate-bounce">👋</span>
            </h1>
            <p className="text-slate-300 text-sm mt-1">Database synced with Node.js Backend Server.</p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            {!connected && (
              <div className="bg-red-950/40 border border-red-500/30 text-red-400 px-3 py-1.5 rounded-xl flex items-center gap-2 text-xs font-semibold animate-pulse mr-2">
                <WifiOff size={14} /> Server Disconnected!
              </div>
            )}
            
            <button 
              onClick={() => setShowSimulator(true)}
              className="bg-brand-sky/15 hover:bg-brand-sky/25 border border-brand-sky/35 text-brand-sky font-semibold px-4 py-2 rounded-xl flex items-center gap-2 text-sm transition-all hover:scale-105 active:scale-95"
            >
              <SlidersHorizontal size={14} /> IoT Simulator
            </button>

            <div className="bg-white/5 border border-white/5 px-4 py-2.5 rounded-xl font-mono text-base font-bold tracking-widest text-slate-200 text-shadow shadow-md">
              {timeStr}
            </div>
          </div>
        </header>

        {/* TOAST ALERTS CONTAINER */}
        <div className="fixed top-8 right-8 flex flex-col gap-3 z-50 pointer-events-none">
          {toasts.map(t => (
            <div 
              key={t.id} 
              className={`toast pointer-events-auto active bg-slate-950/95 border border-white/5 rounded-xl p-4 shadow-2xl flex items-start gap-3 w-[330px] transition-all`}
            >
              <div className={`mt-0.5 text-lg ${
                t.type === 'success' ? 'text-brand-emerald' : 
                t.type === 'warning' ? 'text-brand-amber' : 
                t.type === 'danger' ? 'text-brand-rose' : 'text-brand-sky'
              }`}>
                {t.type === 'success' && <CheckCircle2 size={18} />}
                {t.type === 'warning' && <AlertTriangle size={18} />}
                {t.type === 'danger' && <AlertTriangle size={18} />}
                {t.type === 'info' && <Sparkles size={18} />}
              </div>
              <div>
                <div className="font-semibold text-sm text-white">{t.title}</div>
                <div className="text-xs text-slate-300 leading-normal mt-0.5">{t.message}</div>
              </div>
            </div>
          ))}
        </div>

        {/* ==========================================================================
           TAB CONTENT: DASHBOARD
           ========================================================================== */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-8">
            
            {/* Left side: LCD & Meters (Grid Col span 3) */}
            <div className="xl:col-span-3 flex flex-col gap-8">
              
              {/* Simulated LCD Card */}
              <div className={`glass-panel border-brand-emerald/15 ${
                sensors.soilMoisture < thresholds.dry ? 'border-brand-amber/30 bg-yellow-950/5 shadow-[0_0_20px_rgba(245,158,11,0.05)]' :
                sensors.soilMoisture > thresholds.wet ? 'animate-flash-red bg-rose-950/5' : ''
              }`}>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-semibold text-sm tracking-wide text-slate-300 uppercase flex items-center gap-2">
                    <Sliders size={16} /> Simulated 20x4 LCD Screen
                  </h3>
                  <span className="text-[10px] bg-brand-emerald/15 text-brand-emerald border border-brand-emerald/30 font-mono px-2 py-0.5 rounded">
                    Retro Liquid Glow
                  </span>
                </div>
                <div className={`lcd-screen p-5 flex flex-col font-mono text-[1.4rem] tracking-wider leading-[1.65] rounded-xl ${
                  sensors.soilMoisture < thresholds.dry ? 'text-brand-amber bg-yellow-950/40 border-brand-amber/40 alert-dry' :
                  sensors.soilMoisture > thresholds.wet ? 'text-brand-rose bg-rose-950/40 border-brand-rose/40 alert-flood' :
                  'text-green-400'
                }`}>
                  {lcdLines.map((line, idx) => (
                    <div key={idx} className="lcd-line whitespace-pre">{line}</div>
                  ))}
                </div>
              </div>

              {/* Gauges Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Temp */}
                <div className="glass-panel flex items-center gap-5 p-5">
                  <div className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center text-brand-rose">
                    <Thermometer size={26} />
                  </div>
                  <div className="flex-1">
                    <span className="text-slate-300 text-xs font-semibold block">Temperature</span>
                    <h2 className="text-2xl font-bold mt-0.5 text-white">{sensors.temperature.toFixed(1)} °C</h2>
                    <div className="h-[6px] bg-white/5 rounded-full overflow-hidden mt-3">
                      <div className="h-full bg-brand-rose rounded-full shadow-[0_0_10px_rgba(244,63,94,0.4)]" style={{ width: `${Math.min(100, Math.max(0, (sensors.temperature / 50) * 100))}%` }}></div>
                    </div>
                  </div>
                </div>

                {/* Hum */}
                <div className="glass-panel flex items-center gap-5 p-5">
                  <div className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center text-brand-sky">
                    <Wind size={26} />
                  </div>
                  <div className="flex-1">
                    <span className="text-slate-300 text-xs font-semibold block">Air Humidity</span>
                    <h2 className="text-2xl font-bold mt-0.5 text-white">{sensors.airHumidity} %</h2>
                    <div className="h-[6px] bg-white/5 rounded-full overflow-hidden mt-3">
                      <div className="h-full bg-brand-sky rounded-full shadow-[0_0_10px_rgba(14,165,233,0.4)]" style={{ width: `${sensors.airHumidity}%` }}></div>
                    </div>
                  </div>
                </div>

                {/* Soil */}
                <div className="glass-panel flex items-center gap-5 p-5">
                  <div className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center text-brand-emerald">
                    <Droplet size={26} />
                  </div>
                  <div className="flex-1">
                    <span className="text-slate-300 text-xs font-semibold block">Soil Moisture</span>
                    <h2 className="text-2xl font-bold mt-0.5 text-white">{sensors.soilMoisture}</h2>
                    <span className={`text-[10px] block mt-0.5 font-bold ${
                      sensors.soilMoisture < thresholds.dry ? 'text-brand-amber' :
                      sensors.soilMoisture > thresholds.wet ? 'text-brand-rose' : 'text-brand-emerald'
                    }`}>
                      (Status: {
                        sensors.soilMoisture < thresholds.dry ? 'Dry, Hot' : 
                        sensors.soilMoisture > thresholds.wet ? 'Waterlogged!' : 'Normal'
                      })
                    </span>
                    <div className="h-[6px] bg-white/5 rounded-full overflow-hidden mt-3">
                      <div className="h-full bg-brand-emerald rounded-full shadow-[0_0_10px_rgba(16,185,129,0.4)]" style={{ width: `${Math.min(100, Math.max(0, (sensors.soilMoisture / 4095) * 100))}%` }}></div>
                    </div>
                  </div>
                </div>

                {/* Light */}
                <div className="glass-panel flex items-center gap-5 p-5">
                  <div className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center text-brand-amber">
                    <Sun size={26} />
                  </div>
                  <div className="flex-1">
                    <span className="text-slate-300 text-xs font-semibold block">Light</span>
                    <h2 className="text-2xl font-bold mt-0.5 text-white">{sensors.light} lux</h2>
                    <div className="h-[6px] bg-white/5 rounded-full overflow-hidden mt-3">
                      <div className="h-full bg-brand-amber rounded-full shadow-[0_0_10px_rgba(245,158,11,0.4)]" style={{ width: `${Math.min(100, Math.max(0, (sensors.light / 2500) * 100))}%` }}></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right side: Pump Controller & Logs (Grid Col span 2) */}
            <div className="xl:col-span-2 flex flex-col gap-8">
              
              {/* Pump Circular Button Card */}
              <div className="glass-panel flex flex-col items-center justify-center text-center p-8">
                <h3 className="font-bold text-sm tracking-widest text-slate-300 uppercase mb-4">System Water Pump</h3>
                
                <div className="flex gap-2 mb-6">
                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                    valveActive ? 'bg-brand-emerald/15 text-brand-emerald border border-brand-emerald/30 animate-pulse' : 'bg-brand-rose/15 text-brand-rose border border-brand-rose/30'
                  }`}>
                    {valveActive ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                  <span className="bg-white/5 border border-white/5 px-3 py-1 rounded-full text-xs text-slate-300 font-bold">
                    {autoWater ? 'MODE: AUTO' : 'MODE: MANUAL'}
                  </span>
                </div>

                <div className="relative w-36 h-36 flex items-center justify-center mb-6">
                  <div className={`absolute inset-0 flex items-center justify-center pointer-events-none transition-all ${valveActive ? 'opacity-100' : 'opacity-0'}`}>
                    <div className="absolute w-[95px] h-[95px] border-2 border-brand-sky/40 rounded-full animate-ripple"></div>
                    <div className="absolute w-[95px] h-[95px] border-2 border-brand-sky/40 rounded-full animate-ripple" style={{ animationDelay: '0.8s' }}></div>
                    <div className="absolute w-[95px] h-[95px] border-2 border-brand-sky/40 rounded-full animate-ripple" style={{ animationDelay: '1.6s' }}></div>
                  </div>

                  <button 
                    onClick={handleTogglePump}
                    className={`w-24 h-24 rounded-full flex items-center justify-center text-2xl transition-all border shadow-2xl relative z-10 active:scale-95 ${
                      valveActive 
                        ? 'bg-gradient-to-br from-brand-sky to-sky-700 text-white border-brand-sky/50 shadow-brand-sky/40 hover:scale-105' 
                        : 'bg-gradient-to-br from-slate-900 to-slate-800 text-gray-500 border-white/5 hover:text-white hover:scale-105'
                    }`}
                  >
                    <Power size={32} />
                  </button>
                </div>

                <p className="text-xs text-slate-300 leading-normal max-w-[240px]">
                  Click to toggle emergency watering (system will switch to manual control).
                </p>
              </div>

              {/* Log List Card */}
              <div className="glass-panel flex-1 flex flex-col max-h-[300px]">
                <h3 className="font-bold text-sm tracking-widest text-slate-300 uppercase mb-4 flex items-center gap-2">
                  <Activity size={16} /> System Activity Log
                </h3>
                <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-3">
                  {logs.length === 0 ? (
                    <div className="text-center text-slate-300 py-10 text-xs">No activity logs yet.</div>
                  ) : (
                    logs.map((log, idx) => (
                      <div 
                        key={idx} 
                        className={`flex items-center justify-between p-3 rounded-xl border border-white/5 bg-white/[0.01] hover:bg-white/[0.03] transition-all border-l-4 ${
                          log.type === 'success' ? 'border-l-brand-emerald' : 
                          log.type === 'warning' ? 'border-l-brand-amber' : 
                          log.type === 'danger' ? 'border-l-brand-rose' : 'border-l-brand-sky'
                        }`}
                      >
                        <div className="flex-1 pr-4">
                          <span className="text-xs font-semibold leading-relaxed block text-white">{log.msg}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono font-bold whitespace-nowrap">{log.time}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* ==========================================================================
           TAB CONTENT: WATERING
           ========================================================================== */}
        {activeTab === 'watering' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Configurations panel */}
            <div className="glass-panel">
              <h2 className="text-xl font-bold flex items-center gap-2 mb-2"><SlidersHorizontal size={22} className="text-brand-emerald" /> Watering Configuration & Limits</h2>
              <p className="text-gray-400 text-sm mb-6">Set soil moisture sensor thresholds for the server to automatically operate the water pump.</p>
              
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <label className="text-sm font-semibold">Dry Threshold (Need watering):</label>
                    <span className="font-mono text-sm bg-white/5 border border-white/5 px-2 py-0.5 rounded font-bold">{thresholds.dry}</span>
                  </div>
                  <input 
                    type="range" 
                    min="500" 
                    max="2000" 
                    step="50"
                    value={thresholds.dry}
                    onChange={(e) => handleUpdateSettings({ dry: parseInt(e.target.value) })}
                    className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-brand-emerald"
                  />
                  <span className="text-[10px] text-gray-400 block mt-2 leading-relaxed">
                    When the sensor reports moisture below this level, the Auto-Watering mode will trigger emergency irrigation.
                  </span>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-3">
                    <label className="text-sm font-semibold">Flood Threshold (Stop pump):</label>
                    <span className="font-mono text-sm bg-white/5 border border-white/5 px-2 py-0.5 rounded font-bold">{thresholds.wet}</span>
                  </div>
                  <input 
                    type="range" 
                    min="3000" 
                    max="4095" 
                    step="50"
                    value={thresholds.wet}
                    onChange={(e) => handleUpdateSettings({ wet: parseInt(e.target.value) })}
                    className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-brand-emerald"
                  />
                  <span className="text-[10px] text-gray-400 block mt-2 leading-relaxed">
                    When moisture exceeds this level, the pump and all valves immediately close to prevent flooding and root rot.
                  </span>
                </div>

                <div className="pt-6 border-t border-white/5 flex items-start gap-4">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={autoWater}
                      onChange={(e) => handleUpdateSettings({ autoWater: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-emerald"></div>
                  </label>
                  <div>
                    <strong className="block text-sm font-bold">Enable Auto-Watering Mode</strong>
                    <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">Node.js server will automatically toggle the pump based on schedules and soil sensor readings.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Zone Control panel */}
            <div className="glass-panel">
              <h2 className="text-xl font-bold flex items-center gap-2 mb-2"><Sliders size={22} className="text-brand-sky" /> Water Valve Distribution by Zone</h2>
              <p className="text-gray-400 text-sm mb-6">Manually open or close the solenoid valve for specific zones.</p>

              <div className="space-y-4">
                {/* Zone A */}
                <div className={`flex justify-between items-center p-4 rounded-2xl border border-white/5 transition-all ${valveZones.A ? 'bg-brand-sky/5 border-brand-sky/30 shadow-md shadow-brand-sky/5' : 'bg-white/[0.01]'}`}>
                  <div>
                    <h3 className="font-semibold text-sm">Zone A - Leafy Vegetables</h3>
                    <span className="text-xs text-gray-400">Spinach, Lettuce, Water Spinach</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={valveZones.A}
                        onChange={() => handleToggleZone('A', valveZones.A)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-sky"></div>
                    </label>
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wider ${
                      valveZones.A ? 'bg-brand-sky/15 text-brand-sky border border-brand-sky/30 animate-pulse' : 'bg-white/5 text-gray-400 border border-white/5'
                    }`}>
                      {valveZones.A ? 'OPEN' : 'CLOSED'}
                    </span>
                  </div>
                </div>

                {/* Zone B */}
                <div className={`flex justify-between items-center p-4 rounded-2xl border border-white/5 transition-all ${valveZones.B ? 'bg-brand-sky/5 border-brand-sky/30 shadow-md shadow-brand-sky/5' : 'bg-white/[0.01]'}`}>
                  <div>
                    <h3 className="font-semibold text-sm">Zone B - Fruit Trees</h3>
                    <span className="text-xs text-gray-400">Cherry Tomatoes, Bell Peppers, Strawberries</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={valveZones.B}
                        onChange={() => handleToggleZone('B', valveZones.B)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-sky"></div>
                    </label>
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wider ${
                      valveZones.B ? 'bg-brand-sky/15 text-brand-sky border border-brand-sky/30 animate-pulse' : 'bg-white/5 text-gray-400 border border-white/5'
                    }`}>
                      {valveZones.B ? 'OPEN' : 'CLOSED'}
                    </span>
                  </div>
                </div>

                {/* Zone C */}
                <div className={`flex justify-between items-center p-4 rounded-2xl border border-white/5 transition-all ${valveZones.C ? 'bg-brand-sky/5 border-brand-sky/30 shadow-md shadow-brand-sky/5' : 'bg-white/[0.01]'}`}>
                  <div>
                    <h3 className="font-semibold text-sm">Zone C - Ornamental Flowers</h3>
                    <span className="text-xs text-gray-400">Velvet Roses, Daisies, Peace Lilies</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={valveZones.C}
                        onChange={() => handleToggleZone('C', valveZones.C)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-sky"></div>
                    </label>
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wider ${
                      valveZones.C ? 'bg-brand-sky/15 text-brand-sky border border-brand-sky/30 animate-pulse' : 'bg-white/5 text-gray-400 border border-white/5'
                    }`}>
                      {valveZones.C ? 'OPEN' : 'CLOSED'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==========================================================================
           TAB CONTENT: PLANTS
           ========================================================================== */}
        {activeTab === 'plants' && (
          <div className="flex flex-col gap-6">
            
            <div className="flex justify-between items-center gap-4 max-sm:flex-col max-sm:items-stretch">
              <div className="relative w-80 max-sm:w-full">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input 
                  type="text" 
                  value={plantSearch}
                  onChange={(e) => setPlantSearch(e.target.value)}
                  placeholder="Search plants..."
                  className="w-full bg-white/5 border border-white/5 py-2.5 pl-11 pr-4 rounded-xl focus:border-brand-emerald/45 focus:bg-white/[0.08] outline-none text-sm transition-all"
                />
              </div>

              <button 
                onClick={() => setShowPlantModal(true)}
                className="bg-gradient-to-r from-brand-emerald to-emerald-600 hover:scale-[1.02] hover:shadow-lg hover:shadow-brand-emerald/20 transition-all text-white font-bold py-2.5 px-5 rounded-xl flex items-center gap-2 text-sm justify-center"
              >
                <Plus size={16} /> Add Plant Info
              </button>
            </div>

            {/* Plants Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {plants.filter(p => p.name.toLowerCase().includes(plantSearch.toLowerCase()) || p.zone.includes(plantSearch)).length === 0 ? (
                <div className="glass-panel text-center py-16 md:col-span-2 xl:col-span-3">
                  <Search size={40} className="text-gray-500 mx-auto mb-3" />
                  <p className="text-gray-400 text-sm">No matching plants found.</p>
                </div>
              ) : (
                plants
                  .filter(p => p.name.toLowerCase().includes(plantSearch.toLowerCase()) || p.zone.includes(plantSearch))
                  .map(p => {
                    let healthClass = 'bg-brand-emerald/15 text-brand-emerald border-brand-emerald/30';
                    let healthText = 'Healthy';
                    
                    if (sensors.soilMoisture < thresholds.dry) {
                      healthClass = 'bg-brand-amber/15 text-brand-amber border-brand-amber/30';
                      healthText = 'Withered';
                    } else if (sensors.soilMoisture > thresholds.wet) {
                      healthClass = 'bg-brand-rose/15 text-brand-rose border-brand-rose/30 animate-pulse';
                      healthText = 'Waterlogged';
                    }

                    return (
                      <div key={p.id} className="plant-card glass-panel flex flex-col justify-between gap-5">
                        <div className="flex justify-between items-start gap-4">
                          <div>
                            <h3 className="font-bold text-lg">{
                              p.type === 'fruit' ? '🍅' : 
                              p.type === 'flower' ? '🌸' : 
                              p.type === 'succulent' ? '🌵' : '🥬'
                            } {p.name}</h3>
                            <span className="bg-white/5 border border-white/5 px-2.5 py-0.5 rounded text-[10px] text-gray-400 font-bold block w-fit mt-1.5">
                              Zone {p.zone}
                            </span>
                          </div>
                          <span className={`px-2 py-0.5 rounded-lg border text-xs font-bold ${healthClass}`}>
                            {healthText}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 bg-white/[0.01] border border-white/5 p-3 rounded-xl">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-gray-400 uppercase font-bold">Water Frequency</span>
                            <span className="text-xs font-semibold">{p.waterFreq} times/day</span>
                          </div>
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-gray-400 uppercase font-bold">Optimal Moisture</span>
                            <span className="text-xs font-semibold">{p.idealMoist} ADC</span>
                          </div>
                        </div>

                        {p.notes && (
                          <p className="text-xs text-gray-400 leading-relaxed italic">
                            Notes: {p.notes}
                          </p>
                        )}

                        <div className="flex justify-between items-center border-t border-white/5 pt-4 mt-auto">
                          <span className="text-[10px] text-gray-400 font-semibold">Planted: {new Date(p.date).toLocaleDateString('en-US')}</span>
                          <div className="flex gap-2">
                            <button 
                              onClick={() => handleToggleZone(p.zone, valveZones[p.zone])}
                              className="bg-brand-sky/10 hover:bg-brand-sky text-brand-sky hover:text-white border border-brand-sky/20 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all"
                            >
                              <Droplet size={12} /> Irrigate Zone
                            </button>
                            <button 
                              onClick={() => handleDeletePlant(p.id)}
                              className="text-white/40 hover:text-brand-rose hover:bg-brand-rose/10 p-1.5 rounded-lg transition-all"
                              title="Delete Plant"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        )}

        {/* ==========================================================================
           TAB CONTENT: SCHEDULES
           ========================================================================== */}
        {activeTab === 'schedule' && (
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-8">
            <div className="xl:col-span-2 glass-panel flex flex-col max-h-[600px]">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold">Watering Schedules</h2>
                <button 
                  onClick={() => setShowSchedModal(true)}
                  className="bg-gradient-to-r from-brand-emerald to-emerald-600 hover:scale-[1.02] transition-all text-white font-bold py-2.5 px-4 rounded-xl flex items-center gap-2 text-xs"
                >
                  <Plus size={14} /> Set Schedule
                </button>
              </div>

              <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-4 pr-1">
                {schedules.length === 0 ? (
                  <div className="text-center py-16 text-gray-500 text-xs">No watering schedules set yet.</div>
                ) : (
                  schedules.map(s => (
                    <div key={s.id} className="bg-white/[0.01] border border-white/5 rounded-2xl p-4 flex justify-between items-center gap-4 hover:bg-white/[0.03] transition-all">
                      <div>
                        <h4 className="font-bold text-sm">📅 {s.name}</h4>
                        <div className="text-[11px] text-gray-400 flex flex-col gap-0.5 mt-1">
                          <span>Watering Zone: <strong>{s.zone === 'ALL' ? 'All Zones' : `Zone ${s.zone}`}</strong></span>
                          <span>Start: <strong>{s.time}</strong> | Duration: <strong>{s.duration} mins</strong></span>
                        </div>
                        <div className="flex gap-1.5 mt-3">
                          {[1,2,3,4,5,6,0].map(dayIdx => {
                            const isActive = s.days.includes(dayIdx);
                            return (
                              <span key={dayIdx} className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                isActive ? 'bg-brand-emerald/15 text-brand-emerald border-brand-emerald/30' : 'bg-white/5 text-gray-500 border-transparent'
                              }`}>
                                {weekdayNames[dayIdx]}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      <button 
                        onClick={() => handleDeleteSchedule(s.id)}
                        className="text-white/40 hover:text-brand-rose hover:bg-brand-rose/10 p-2 rounded-xl transition-all"
                        title="Xóa lịch"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Calendar visual side */}
            <div className="xl:col-span-3 glass-panel flex flex-col">
              <h2 className="text-xl font-bold mb-1">Weekly Schedule</h2>
              <p className="text-gray-400 text-xs mb-6">Visual chart representing the system's scheduled automatic watering hours.</p>
              
              <div className="border border-white/5 rounded-2xl overflow-hidden bg-black/20 flex flex-col flex-1">
                <div className="grid grid-cols-8 bg-white/5 border-b border-white/5 py-3 text-center text-xs font-bold">
                  <div className="text-gray-400">Hour</div>
                  <div>Mon</div>
                  <div>Tue</div>
                  <div>Wed</div>
                  <div>Thu</div>
                  <div>Fri</div>
                  <div>Sat</div>
                  <div>Sun</div>
                </div>

                <div className="grid grid-cols-8 auto-rows-[40px] relative overflow-y-auto no-scrollbar max-h-[400px]">
                  {hoursGrid.map((hStr, idx) => (
                    <React.Fragment key={idx}>
                      <div className="flex items-center justify-center text-[10px] text-gray-400 font-mono font-semibold border-r border-white/5 border-b border-dashed border-white/5">
                        {hStr}
                      </div>
                      {[1,2,3,4,5,6,0].map(dayIdx => (
                        <div key={dayIdx} className="border-r border-white/[0.02] border-b border-dashed border-white/[0.02]"></div>
                      ))}
                    </React.Fragment>
                  ))}

                  {schedules.map((s, sIdx) => {
                    const [h, m] = s.time.split(':').map(Number);
                    if (h < startHour || h > endHour) return null;

                    const rowStart = h - startHour + 1;
                    const minutesOffset = (m / 60) * 40;

                    return s.days.map((day, dIdx) => {
                      const colIdx = day === 0 ? 8 : day + 1;
                      return (
                        <div 
                          key={`${sIdx}-${dIdx}`}
                          className="absolute bg-gradient-to-br from-brand-sky/25 to-brand-sky/10 border border-brand-sky/40 rounded-lg text-[9px] text-white p-1 overflow-hidden text-ellipsis whitespace-nowrap text-center shadow-lg pointer-events-none z-10"
                          style={{
                            gridRow: rowStart,
                            gridColumn: colIdx,
                            marginTop: `${minutesOffset}px`,
                            height: `${Math.max(22, (s.duration / 60) * 40)}px`,
                            width: 'calc(100% / 8 - 4px)',
                            marginLeft: '2px'
                          }}
                        >
                          {s.name}
                        </div>
                      );
                    });
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* ==========================================================================
         MODAL WINDOW: ADD PLANT
         ========================================================================== */}
      {showPlantModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="glass-panel w-full max-w-[550px] shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button 
              onClick={() => setShowPlantModal(false)}
              className="absolute top-5 right-5 text-gray-400 hover:text-white transition-all"
            >
              <X size={22} />
            </button>

            <h2 className="text-xl font-bold flex items-center gap-2 mb-6"><Leaf className="text-brand-emerald" size={22} /> Add New Plant</h2>
            
            <form onSubmit={handleAddPlantSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Plant Name:</label>
                  <input type="text" name="name" required placeholder="Carrots, Marigolds..." className="bg-white/5 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-emerald/45 focus:bg-white/[0.08]" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Plant Type:</label>
                  <select name="type" required className="bg-slate-900 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-emerald/45 text-white">
                    <option value="vegetable">🥬 Vegetables</option>
                    <option value="fruit">🍅 Fruits</option>
                    <option value="flower">🌸 Flowers</option>
                    <option value="succulent">🌵 Succulents</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Planting Zone:</label>
                  <select name="zone" required className="bg-slate-900 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-emerald/45 text-white">
                    <option value="A">Zone A (Leafy Vegetables)</option>
                    <option value="B">Zone B (Fruit Trees)</option>
                    <option value="C">Zone C (Ornamental Flowers)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Water Frequency:</label>
                  <select name="waterFreq" required className="bg-slate-900 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-emerald/45 text-white">
                    <option value="1">Once a day</option>
                    <option value="2">Twice a day</option>
                    <option value="0.5">Every 2 days</option>
                    <option value="0.2">Every 5 days</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Ideal Moisture (ADC):</label>
                  <input type="number" name="idealMoist" min="500" max="3500" defaultValue="2200" required className="bg-white/5 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-emerald/45 text-white" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Planting Date:</label>
                  <input type="date" name="date" required className="bg-white/5 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-emerald/45 text-white" />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-gray-400 font-semibold">Care Notes:</label>
                <textarea name="notes" rows="3" placeholder="Periodic fertilizing..." className="bg-white/5 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-emerald/45 focus:bg-white/[0.08]" />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-white/5">
                <button type="button" onClick={() => setShowPlantModal(false)} className="bg-white/5 hover:bg-white/10 px-5 py-2.5 rounded-xl text-xs font-semibold">Cancel</button>
                <button type="submit" className="bg-gradient-to-r from-brand-emerald to-emerald-600 text-white font-bold px-6 py-2.5 rounded-xl text-xs shadow-md">Save Plant</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================================================
         MODAL WINDOW: ADD SCHEDULE
         ========================================================================== */}
      {showSchedModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="glass-panel w-full max-w-[550px] shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button 
              onClick={() => setShowSchedModal(false)}
              className="absolute top-5 right-5 text-gray-400 hover:text-white transition-all"
            >
              <X size={22} />
            </button>

            <h2 className="text-xl font-bold flex items-center gap-2 mb-6"><Calendar className="text-brand-sky" size={22} /> Set Watering Schedule</h2>

            <form onSubmit={handleAddScheduleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Schedule Name:</label>
                  <input type="text" name="name" required placeholder="Summer watering, Light mist..." className="bg-white/5 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-sky/45 focus:bg-white/[0.08]" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Select Zone:</label>
                  <select name="zone" required className="bg-slate-900 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-sky/45 text-white">
                    <option value="A">Zone A (Leafy Vegetables)</option>
                    <option value="B">Zone B (Fruit Trees)</option>
                    <option value="C">Zone C (Ornamental Flowers)</option>
                    <option value="ALL">All Zones</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Start Time:</label>
                  <input type="time" name="time" required className="bg-white/5 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-sky/45 text-white" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-gray-400 font-semibold">Duration (mins):</label>
                  <input type="number" name="duration" min="1" max="120" defaultValue="15" required className="bg-white/5 border border-white/5 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-brand-sky/45 text-white" />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs text-gray-400 font-semibold">Repeat on days:</label>
                <div className="grid grid-cols-7 gap-2">
                  {[1,2,3,4,5,6,0].map(dayIdx => (
                    <label key={dayIdx} className="cursor-pointer">
                      <input type="checkbox" name="schedDays" value={dayIdx} defaultChecked={dayIdx !== 0 && dayIdx !== 6} className="sr-only peer" />
                      <span className="h-10 rounded-lg border border-white/5 flex items-center justify-center font-bold text-xs text-gray-400 peer-checked:bg-brand-sky/15 peer-checked:text-brand-sky peer-checked:border-brand-sky/35 select-none transition-all">
                        {weekdayNames[dayIdx]}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-white/5">
                <button type="button" onClick={() => setShowSchedModal(false)} className="bg-white/5 hover:bg-white/10 px-5 py-2.5 rounded-xl text-xs font-semibold">Cancel</button>
                <button type="submit" className="bg-gradient-to-r from-brand-sky to-sky-600 text-white font-bold px-6 py-2.5 rounded-xl text-xs shadow-md">Save Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================================================
         PERSISTENT FLOATING IoT SIMULATOR PANEL
         ========================================================================== */}
      {showSimulator && (
        <div className="fixed bottom-6 right-6 w-[380px] max-w-[calc(100vw-3rem)] bg-slate-950/95 border border-brand-sky/30 rounded-[20px] shadow-2xl z-50 p-6 animate-in slide-in-from-bottom duration-300">
          <div className="flex justify-between items-center border-b border-brand-sky/20 pb-3 mb-4">
            <h4 className="text-xs font-extrabold tracking-widest text-brand-sky uppercase flex items-center gap-2">
              <SlidersHorizontal size={14} /> IoT Sensor Simulator
            </h4>
            <button 
              onClick={() => setShowSimulator(false)}
              className="text-gray-400 hover:text-white transition-all"
            >
              <X size={18} />
            </button>
          </div>

          <div className="space-y-4">
            <p className="text-[11px] text-slate-400 leading-normal">
              Adjust sensor parameters to test the automated response of the system.
            </p>

            {/* Soil Slider */}
            <div>
              <div className="flex justify-between items-center text-xs font-bold mb-1">
                <span>Soil Moisture (ADC):</span>
                <span className="text-brand-emerald font-mono font-extrabold">{sensors.soilMoisture}</span>
              </div>
              <input 
                type="range"
                min="200"
                max="4095"
                step="20"
                value={sensors.soilMoisture}
                onChange={(e) => handleUpdateSimulator({ soilMoisture: parseInt(e.target.value) })}
                className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-brand-emerald"
              />
              <div className="grid grid-cols-3 gap-2 mt-2">
                <button 
                  onClick={() => handleUpdateSimulator({ soilMoisture: 850 })}
                  className="bg-white/5 hover:bg-brand-amber/10 border border-transparent hover:border-brand-amber/30 text-[10px] text-gray-400 hover:text-brand-amber font-bold py-1 rounded transition-all"
                >
                  Dry (850)
                </button>
                <button 
                  onClick={() => handleUpdateSimulator({ soilMoisture: 2200 })}
                  className="bg-white/5 hover:bg-brand-emerald/10 border border-transparent hover:border-brand-emerald/30 text-[10px] text-gray-400 hover:text-brand-emerald font-bold py-1 rounded transition-all"
                >
                  Moist (2200)
                </button>
                <button 
                  onClick={() => handleUpdateSimulator({ soilMoisture: 3950 })}
                  className="bg-white/5 hover:bg-brand-rose/10 border border-transparent hover:border-brand-rose/30 text-[10px] text-gray-400 hover:text-brand-rose font-bold py-1 rounded transition-all"
                >
                  Wet (3950)
                </button>
              </div>
            </div>

            {/* Temp & Hum grid */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between items-center text-xs font-bold mb-1">
                  <span>Temperature (°C):</span>
                  <span className="text-brand-rose font-mono font-extrabold">{sensors.temperature.toFixed(1)}</span>
                </div>
                <input 
                  type="range"
                  min="10"
                  max="50"
                  step="0.5"
                  value={sensors.temperature}
                  onChange={(e) => handleUpdateSimulator({ temperature: parseFloat(e.target.value) })}
                  className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-brand-rose"
                />
              </div>
              <div>
                <div className="flex justify-between items-center text-xs font-bold mb-1">
                  <span>Air Humidity (%):</span>
                  <span className="text-brand-sky font-mono font-extrabold">{sensors.airHumidity}</span>
                </div>
                <input 
                  type="range"
                  min="20"
                  max="100"
                  step="1"
                  value={sensors.airHumidity}
                  onChange={(e) => handleUpdateSimulator({ airHumidity: parseInt(e.target.value) })}
                  className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-brand-sky"
                />
              </div>
            </div>

            {/* Light */}
            <div>
              <div className="flex justify-between items-center text-xs font-bold mb-1">
                <span>Light (lux):</span>
                <span className="text-brand-amber font-mono font-extrabold">{sensors.light}</span>
              </div>
              <input 
                type="range"
                min="0"
                max="2500"
                step="50"
                value={sensors.light}
                onChange={(e) => handleUpdateSimulator({ light: parseInt(e.target.value) })}
                className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-brand-amber"
              />
            </div>

            {/* Fluctuate checkbox */}
            <div className="pt-3 border-t border-white/5 flex items-center gap-3 text-xs text-gray-400">
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={fluctuate}
                  onChange={(e) => handleUpdateSimulator({ fluctuate: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-sky"></div>
              </label>
              <span>Auto-fluctuate environmental data</span>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
