import React, { useState } from 'react';
import { ArrowLeft, LogOut, Moon, RefreshCw, ScrollText, Sun } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import EntityRelationshipViewer from '../components/Entity/EntityRelationshipViewer';
import UnitActivityLogViewer from '../components/Log/UnitActivityLogViewer';
import FireAlertOverlay from '../components/common/FireAlertOverlay';
import Modal from '../components/common/Modal';
import { useAuth } from '../context/AuthContext';
import { ScenarioProvider, useScenario } from '../context/ScenarioContext';
import { useTheme } from '../hooks/useTheme';
import { matchesCommanderFireAlert } from '../utils/fireAlert';
import AlertSoundSettingsButton from '../components/common/AlertSoundSettingsButton';
import FiringPlanExecutionAlertDeck from '../components/common/FiringPlanExecutionAlertDeck';

function CommanderEntitySurface() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const {
    scenario,
    missions,
    loadScenario,
    loadError,
    lastServerEvent,
    connectionState,
    socket,
  } = useScenario();
  const [logOpen, setLogOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="commander-entity-page">
      <FireAlertOverlay
        socket={socket}
        shouldDisplay={(alert) => matchesCommanderFireAlert(alert, scenario?.id)}
      />
      <header className="commander-entity-header">
        <button type="button" className="commander-entity-icon-btn" onClick={() => navigate('/commander')} aria-label="กลับไป Scenario List">
          <ArrowLeft size={19} aria-hidden="true" />
        </button>
        <div className="commander-entity-title">
          <span>COMMANDER · ENTITY</span>
          <strong>{scenario?.name || 'LOADING SCENARIO'}</strong>
        </div>
        <div className="commander-entity-header-actions">
          <span className={`commander-entity-connection is-${connectionState || 'offline'}`}>{connectionState || 'offline'}</span>
          <span className="commander-entity-user">{user?.displayName || user?.username}</span>
          <button type="button" className="commander-entity-log-btn" onClick={() => setLogOpen(true)} aria-haspopup="dialog">
            <ScrollText size={17} aria-hidden="true" /> LOG
          </button>
          <button type="button" className="commander-entity-icon-btn" onClick={toggle} aria-label={theme === 'night' ? 'เปลี่ยนเป็น Day Mode' : 'เปลี่ยนเป็น Night Mode'}>
            {theme === 'night' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <AlertSoundSettingsButton className="commander-entity-icon-btn" />
          <button type="button" className="commander-entity-icon-btn" onClick={() => loadScenario({ source: 'commander-manual-refresh' }, { immediate: true })} aria-label="รีเฟรช Entity">
            <RefreshCw size={18} aria-hidden="true" />
          </button>
          <button type="button" className="commander-entity-icon-btn is-danger" onClick={handleLogout} aria-label="ออกจากระบบ">
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="commander-entity-main">
        {loadError ? <div className="commander-entity-error" role="alert">{loadError}</div> : null}
        {scenario ? (
          <EntityRelationshipViewer
            scenario={scenario}
            missions={missions}
            socket={socket}
            canEdit
            lastServerEvent={lastServerEvent}
            onRefresh={() => loadScenario({ source: 'entity-inline-edit' }, { immediate: true })}
          />
        ) : (
          <div className="commander-entity-loading">LOADING ENTITY RELATIONSHIPS</div>
        )}
      </main>
      <Modal
        open={logOpen}
        variant="hud-center"
        panelClassName="unit-log-modal-panel"
        bodyClassName="unit-log-modal-body"
        accessible
        onClose={() => setLogOpen(false)}
        title="UNIT ACTIVITY LOG"
      >
        <UnitActivityLogViewer scenario={scenario} socket={socket} allowAllUnits />
      </Modal>
    </div>
  );
}

export default function CommanderEntityPage() {
  const { id } = useParams();
  return (
    <ScenarioProvider scenarioId={id}>
      <FiringPlanExecutionAlertDeck />
      <CommanderEntitySurface />
    </ScenarioProvider>
  );
}
