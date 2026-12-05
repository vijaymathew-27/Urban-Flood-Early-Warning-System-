import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import StatCard from './components/StatCard';
import RiskDistribution from './components/RiskDistribution';
import MapComponent from './components/MapComponent';
import TrendCharts from './components/TrendCharts';
import ThreatList from './components/ThreatList';
import AlertFeed from './components/AlertFeed';
import LocationTable from './components/LocationTable';
import WhatIfCalculatorModal from './components/WhatIfCalculatorModal';
import SimulationControlsModal from './components/SimulationControlsModal';
import MlModelModal from './components/MlModelModal';
import StationDetailModal from './components/StationDetailModal';
import WeatherWidget from './components/WeatherWidget';
import RiskMapPage from './components/RiskMapPage';
import RiskAlertBanner from './components/RiskAlertBanner';
import HistoryPage from './components/HistoryPage';

// New Advanced Intelligence Components
import CityDigitalTwin3D from './components/CityDigitalTwin3D';
import WhatIfSimulatorView from './components/WhatIfSimulatorView';
import GlobalLocationIntelligenceBar from './components/GlobalLocationIntelligenceBar';
import GeminiAiAssistantView from './components/GeminiAiAssistantView';
import SatelliteIntelligenceView from './components/SatelliteIntelligenceView';
import CommunityReportsView from './components/CommunityReportsView';
import EmergencyAssistanceView from './components/EmergencyAssistanceView';
import FloodHotspotsView from './components/FloodHotspotsView';
import AdminCommandCentreView from './components/AdminCommandCentreView';
import LiveLocationDashboardView from './components/LiveLocationDashboardView';

import { api } from './services/api';
import { Shield, CloudRain, Droplets, AlertOctagon, MapPin, BarChart3, Bell, CloudLightning, AlertTriangle, ArrowRight, Maximize2 } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboardData, setDashboardData] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSyncingWeather, setIsSyncingWeather] = useState(false);
  const [error, setError] = useState(null);

  // Modals state
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isSimulationOpen, setIsSimulationOpen] = useState(false);
  const [isMlModelOpen, setIsMlModelOpen] = useState(false);
  const [modalStation, setModalStation] = useState(null);

  // Active selection for map and weather telemetry
  const [selectedStation, setSelectedStation] = useState(null);

  // Simulation Intensity link for 3D Twin
  const [simIntensity, setSimIntensity] = useState(45);
  const [isSimActive, setIsSimActive] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setRefreshing(true);
      const [summary, health] = await Promise.all([
        api.getDashboardSummary(),
        api.getHealth().catch((err) => ({ status: 'degraded', error: err.message })),
      ]);
      setDashboardData(summary);
      setHealthData(health);
      setError(null);

      setModalStation((prev) => {
        if (!prev || !summary?.locations) return prev;
        return summary.locations.find((l) => l.id === prev.id) || prev;
      });
      setSelectedStation((prev) => {
        if (!prev || !summary?.locations) return prev;
        return summary.locations.find((l) => l.id === prev.id) || prev;
      });
    } catch (err) {
      console.error('Fetch error in App:', err);
      setError(err.message || 'Failed to connect to backend server.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleAcknowledgeAlert = async (alertId) => {
    try {
      await api.acknowledgeAlert(alertId, {
        operator_name: 'Control Room Officer',
        notes: 'Barricades & pumps activated.',
      });
      await fetchData();
    } catch (err) {
      alert(`Failed to acknowledge alert: ${err.message}`);
    }
  };

  const handleResolveAlert = async (alertId) => {
    try {
      await api.resolveAlert(alertId, {
        operator_name: 'Control Room Officer',
        resolution_notes: 'Water level confirmed safely receded.',
      });
      await fetchData();
    } catch (err) {
      alert(`Failed to resolve alert: ${err.message}`);
    }
  };

  const handleTriggerCloudburstOnStation = async (locationId) => {
    try {
      await api.injectSimulationScenario({
        scenario: 'monsoon_cloudburst',
        location_id: locationId,
      });
      await fetchData();
    } catch (err) {
      alert(`Failed to simulate crisis: ${err.message}`);
    }
  };

  const handleSyncWeather = async () => {
    try {
      setIsSyncingWeather(true);
      await api.syncWeather();
      await fetchData();
    } catch (err) {
      alert(`Weather API Notice: ${err.message}`);
    } finally {
      setIsSyncingWeather(false);
    }
  };

  if (loading && !dashboardData) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#060b13', color: '#94a3b8' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#00f5ff', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>
            URBAN FLOOD INTELLIGENCE PLATFORM
          </div>
          <div style={{ fontSize: '0.85rem' }}>Synchronizing 3D Digital Twin, satellite feeds & hydrological sensors...</div>
        </div>
      </div>
    );
  }

  const overallLevel = dashboardData?.overall_city_risk_level || 'LOW';
  const overallScore = dashboardData?.overall_city_risk_score !== undefined ? `${dashboardData.overall_city_risk_score}/100` : '0/100';
  const activeThreats = dashboardData?.active_threats || [];
  const topActiveThreat = activeThreats.length > 0 ? activeThreats[0] : null;

  return (
    <div className="app-container" style={{ background: '#060b13', minHeight: '100vh', color: '#e2e8f0', display: 'flex', flexDirection: 'column' }}>
      
      {/* Universal Top Header */}
      <Header
        health={healthData}
        isRefreshing={refreshing}
        onRefresh={fetchData}
        onOpenCalculator={() => setIsCalculatorOpen(true)}
        onOpenSimulation={() => setIsSimulationOpen(true)}
        onOpenMlModel={() => setIsMlModelOpen(true)}
        dataFreshnessStatus={dashboardData?.data_freshness_status}
        lastUpdated={dashboardData?.last_updated}
        lastUpdatedHuman={dashboardData?.last_updated_human}
        onSyncWeather={handleSyncWeather}
        isSyncingWeather={isSyncingWeather}
        activeTab={activeTab}
        onTabChange={(tabId) => setActiveTab(tabId)}
      />

      {/* Global Location Search & Live GPS Bar */}
      <div style={{ padding: '16px 24px 0 24px' }}>
        <GlobalLocationIntelligenceBar
          selectedLocation={selectedStation}
          onSelectLocation={(loc) => setSelectedStation(loc)}
          onOpenLiveLocation={() => setActiveTab('livelocation')}
        />
      </div>

      {/* Active Threat Alert Banner */}
      {topActiveThreat && (
        <div style={{ padding: '0 24px 14px 24px' }}>
          <RiskAlertBanner
            threat={topActiveThreat}
            onAcknowledge={() => handleAcknowledgeAlert(topActiveThreat.id)}
          />
        </div>
      )}

      {/* Main Tab Content Display */}
      <main style={{ flex: 1, padding: '0 24px 24px 24px' }}>
        
        {/* TAB: PRECISE LIVE LOCATION & GPS FLOOD INTELLIGENCE */}
        {activeTab === 'livelocation' && (
          <LiveLocationDashboardView
            onSelectStation={(loc) => setSelectedStation(loc)}
            onNavigateToTwin={() => setActiveTab('twin')}
          />
        )}

        {/* TAB 1: OVERVIEW DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* Top Stat Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
              <StatCard
                title="OVERALL CITY RISK"
                value={overallScore}
                subValue={overallLevel}
                riskLevel={overallLevel}
                icon={Shield}
              />
              <StatCard
                title="PEAK MONSOON RAINFALL"
                value={`${dashboardData?.peak_rainfall_intensity_mmh || 0} mm/h`}
                subValue="3-hour accumulation"
                icon={CloudRain}
              />
              <StatCard
                title="MAX CANAL SURGE"
                value={`${dashboardData?.max_water_level_m || 0} m`}
                subValue="Sensor Danger Baseline"
                icon={Droplets}
              />
              <StatCard
                title="ACTIVE THREAT ALARMS"
                value={activeThreats.length}
                subValue="Culvert / Underpass Breaches"
                icon={AlertOctagon}
              />
            </div>

            {/* Split View: Live Map & Weather Widget */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '20px' }}>
              <div style={{ background: 'rgba(15, 23, 42, 0.85)', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.12)', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <div style={{ fontSize: '0.9rem', fontWeight: '800', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <MapPin size={16} color="#00f5ff" /> Live Sensor Hydrological Map
                  </div>
                  <button
                    onClick={() => setActiveTab('map')}
                    style={{ background: 'transparent', border: 'none', color: '#00f5ff', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '700' }}
                  >
                    Expanded View <ArrowRight size={13} />
                  </button>
                </div>
                <MapComponent
                  locations={dashboardData?.locations || []}
                  selectedLocation={selectedStation}
                  onSelectLocation={(loc) => setSelectedStation(loc)}
                  onDeselect={() => setSelectedStation(null)}
                  height="380px"
                />
              </div>

              <div>
                <WeatherWidget
                  locationId={selectedStation?.id}
                  locationName={selectedStation?.name}
                  locations={dashboardData?.locations || []}
                  onLocationChange={(loc) => setSelectedStation(loc)}
                  onSyncWeather={handleSyncWeather}
                  isSyncing={isSyncingWeather}
                />
              </div>
            </div>

            {/* Risk Distribution & Sensor Locations Table */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
              <RiskDistribution distribution={dashboardData?.risk_distribution} />
              <LocationTable
                locations={dashboardData?.locations || []}
                onSelectLocation={(loc) => setModalStation(loc)}
                onTriggerCrisis={(id) => handleTriggerCloudburstOnStation(id)}
              />
            </div>

            {/* Threat List & Alerts Feed */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
              <ThreatList threats={activeThreats} />
              <AlertFeed
                alerts={dashboardData?.recent_alerts || []}
                onAcknowledge={handleAcknowledgeAlert}
                onResolve={handleResolveAlert}
              />
            </div>
          </div>
        )}

        {/* TAB 2: GLOBAL FLOOD MAP */}
        {activeTab === 'map' && (
          <RiskMapPage
            locations={dashboardData?.locations || []}
            selectedLocation={selectedStation}
            onSelectLocation={(loc) => setSelectedStation(loc)}
            onOpenStationDetail={(loc) => setModalStation(loc)}
            onOpenSimulation={() => setIsSimulationOpen(true)}
            onSyncWeather={handleSyncWeather}
            isSyncingWeather={isSyncingWeather}
            lastUpdated={dashboardData?.last_updated_human}
            dashboardSummary={dashboardData}
          />
        )}

        {/* TAB 3: 3D CITY DIGITAL TWIN */}
        {activeTab === 'twin' && (
          <CityDigitalTwin3D
            selectedLocation={selectedStation}
            locations={dashboardData?.locations || []}
            onSelectLocation={(loc) => setSelectedStation(loc)}
            simulationIntensity={simIntensity}
            isSimulating={isSimActive}
            onToggleSimulation={() => setIsSimActive(!isSimActive)}
          />
        )}

        {/* TAB 4: WHAT-IF SCENARIO SIMULATOR */}
        {activeTab === 'whatif' && (
          <WhatIfSimulatorView
            onSyncWithDigitalTwin={(intensity) => {
              setSimIntensity(intensity);
              setIsSimActive(true);
            }}
          />
        )}

        {/* TAB 5: GEMINI AI ASSISTANT */}
        {activeTab === 'assistant' && (
          <GeminiAiAssistantView selectedLocation={selectedStation} />
        )}

        {/* TAB 6: SATELLITE RADAR FLOOD DETECTION */}
        {activeTab === 'satellite' && (
          <SatelliteIntelligenceView />
        )}

        {/* TAB 7: CITIZEN COMMUNITY REPORTING */}
        {activeTab === 'community' && (
          <CommunityReportsView />
        )}

        {/* TAB 8: EMERGENCY SAFE ROUTES */}
        {activeTab === 'emergency' && (
          <EmergencyAssistanceView selectedLocation={selectedStation} />
        )}

        {/* TAB 9: DYNAMIC FLOOD HOTSPOTS */}
        {activeTab === 'hotspots' && (
          <FloodHotspotsView
            onSelectHotspot={(item) => {
              setSelectedStation(item);
              setActiveTab('twin');
            }}
          />
        )}

        {/* TAB 10: HISTORICAL FLOOD RECORDS */}
        {activeTab === 'history' && (
          <HistoryPage />
        )}

        {/* TAB 11: ADMIN COMMAND & OPERATIONS CENTRE */}
        {activeTab === 'admin' && (
          <AdminCommandCentreView />
        )}

      </main>

      {/* Legacy Working Modals */}
      {isCalculatorOpen && (
        <WhatIfCalculatorModal onClose={() => setIsCalculatorOpen(false)} />
      )}

      {isSimulationOpen && (
        <SimulationControlsModal
          locations={dashboardData?.locations || []}
          onClose={() => setIsSimulationOpen(false)}
          onScenarioInjected={fetchData}
        />
      )}

      {isMlModelOpen && (
        <MlModelModal onClose={() => setIsMlModelOpen(false)} />
      )}

      {modalStation && (
        <StationDetailModal
          station={modalStation}
          onClose={() => setModalStation(null)}
          onTriggerCrisis={(id) => handleTriggerCloudburstOnStation(id)}
        />
      )}

    </div>
  );
}
