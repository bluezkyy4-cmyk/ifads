import React, { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import UserApprovalPanel from './UserApprovalPanel';

export default function AdminMemberModal({
  open,
  onClose,
  scenarios: scenarioOptions,
  refreshRevision = 0,
  onPendingCountChange,
}) {
  const navigate = useNavigate();
  const [loadedScenarios, setLoadedScenarios] = useState([]);
  const [loadingScenarios, setLoadingScenarios] = useState(false);
  const suppliedScenarios = Array.isArray(scenarioOptions);
  const scenarios = suppliedScenarios ? scenarioOptions : loadedScenarios;

  useEffect(() => {
    if (!open || suppliedScenarios) return undefined;

    let cancelled = false;
    setLoadingScenarios(true);
    api.get('/scenarios')
      .then(({ data }) => {
        if (!cancelled) setLoadedScenarios(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (!cancelled) toast.error(error.response?.data?.error || 'โหลด Scenario สำหรับจัดการสมาชิกไม่สำเร็จ');
      })
      .finally(() => {
        if (!cancelled) setLoadingScenarios(false);
      });

    return () => { cancelled = true; };
  }, [open, suppliedScenarios]);

  function openAdvancedAdmin() {
    onClose?.();
    navigate('/admin');
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      accessible
      title="MEMBER MANAGEMENT"
      ariaLabel="จัดการสมาชิก"
      panelClassName="admin-member-modal-panel"
      bodyClassName="admin-member-modal-body"
    >
      <div className="admin-member-modal-surface">
        <div className="admin-member-modal-scroll">
          {loadingScenarios && (
            <div className="admin-member-inline-status" role="status">
              กำลังโหลด Scenario สำหรับกำหนดสิทธิ์สมาชิก...
            </div>
          )}
          <UserApprovalPanel
            scenarios={scenarios}
            refreshRevision={refreshRevision}
            onPendingCountChange={onPendingCountChange}
          />
        </div>
        <footer className="admin-member-modal-footer">
          <span className="text-detail text-fdc-muted">เครื่องมือระบบและอุปกรณ์อยู่ใน Advanced Admin</span>
          <button
            type="button"
            className="btn-secondary flex min-h-11 items-center justify-center gap-2"
            onClick={openAdvancedAdmin}
          >
            <Settings size={17} /> ADVANCED ADMIN
          </button>
        </footer>
      </div>
    </Modal>
  );
}
