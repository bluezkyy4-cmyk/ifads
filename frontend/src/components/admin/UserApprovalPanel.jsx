import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Pause, Pencil, Play, RefreshCw, Save, ShieldCheck, UserX } from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';

const STATUSES = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'];
const EDITABLE_ROLES = ['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO', 'GUN', 'XO', 'OBSERVER'];
const SPECIAL_ROLES = new Set(['GUN', 'XO', 'OBSERVER']);
const STATUS_STYLE = {
  PENDING: 'border-fdc-neon-yellow bg-fdc-neon-yellow text-fdc-on-neon-yellow',
  APPROVED: 'border-lime-500/50 bg-lime-950/25 text-lime-300',
  REJECTED: 'border-red-500/50 bg-red-950/25 text-red-300',
  SUSPENDED: 'border-fdc-neon-yellow bg-fdc-neon-yellow text-fdc-on-neon-yellow',
};

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function mappingSummary(user) {
  const mapping = user.gunlineMapping || user.xoMapping || user.observerMapping;
  if (!mapping) return '';
  if (user.gunlineMapping) return `${mapping.scenario?.name || '—'} · ${mapping.firingUnit?.callSign || '—'} · GUN ${mapping.gunNumber}`;
  if (user.xoMapping) return `${mapping.scenario?.name || '—'} · ${mapping.firingUnit?.callSign || '—'}`;
  return `${mapping.scenario?.name || '—'} · ${mapping.observer?.callSign || '—'}`;
}

export default function UserApprovalPanel({ scenarios = [], refreshRevision = 0, onPendingCountChange }) {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [filter, setFilter] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [review, setReview] = useState(null);
  const [reviewForm, setReviewForm] = useState({
    username: '',
    displayName: '',
    password: '',
    role: 'FDO',
    requestedRole: '',
    status: 'PENDING',
    reviewNote: '',
    scenarioId: '',
    firingUnitId: '',
    gunNumber: '1',
    mappingActive: true,
  });
  const [scenarioDetail, setScenarioDetail] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/auth/admin/users');
      const nextUsers = data.users || [];
      setUsers(nextUsers);
      onPendingCountChange?.(nextUsers.filter((item) => item.status === 'PENDING').length);
    } catch (error) {
      toast.error(error.response?.data?.error || 'โหลดรายการผู้ใช้ไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => { loadUsers(); }, [loadUsers, refreshRevision]);

  useEffect(() => {
    const needsUnitDetail = reviewForm.role === 'XO'
      || (review?.action === 'edit' && reviewForm.role === 'GUN');
    if (!['approve', 'edit'].includes(review?.action) || !needsUnitDetail || !reviewForm.scenarioId) {
      setScenarioDetail(null);
      return;
    }
    let cancelled = false;
    api.get(`/scenarios/${reviewForm.scenarioId}`)
      .then(({ data }) => {
        if (cancelled) return;
        setScenarioDetail(data);
        const units = data?.firingUnits || [];
        setReviewForm((form) => ({
          ...form,
          firingUnitId: units.some((unit) => unit.id === form.firingUnitId) ? form.firingUnitId : units[0]?.id || '',
        }));
      })
      .catch(() => !cancelled && toast.error('โหลดข้อมูล Scenario ไม่สำเร็จ'));
    return () => { cancelled = true; };
  }, [review?.action, reviewForm.role, reviewForm.scenarioId]);

  const pendingCount = users.filter((item) => item.status === 'PENDING').length;
  const filteredUsers = filter === 'ALL' ? users : users.filter((item) => item.status === filter);
  const units = scenarioDetail?.firingUnits || [];
  const selectedUnit = units.find((unit) => unit.id === reviewForm.firingUnitId);
  const gunNumbers = Array.from({ length: Math.max(1, Number(selectedUnit?.gunCount) || 4) }, (_, index) => index + 1);
  const editingSelf = review?.action === 'edit' && String(review?.target?.id) === String(currentUser?.id);
  const editMappingRequired = review?.action === 'edit'
    && reviewForm.status === 'APPROVED'
    && ['XO', 'OBSERVER'].includes(reviewForm.role);
  const editUnitRequired = editMappingRequired
    || (review?.action === 'edit' && reviewForm.role === 'GUN' && Boolean(reviewForm.scenarioId));

  function openReview(target, action) {
    const role = target.requestedRole || target.role || 'FDO';
    const scenarioId = scenarios[0]?.id || '';
    setReview({ target, action });
    setReviewForm({
      username: target.username || '',
      displayName: target.displayName || '',
      password: '',
      role,
      requestedRole: target.requestedRole || '',
      status: target.status || 'PENDING',
      reviewNote: '',
      scenarioId,
      firingUnitId: '',
      gunNumber: '1',
      mappingActive: true,
    });
  }

  function openEdit(target) {
    const mapping = target.gunlineMapping || target.xoMapping || target.observerMapping || null;
    setReview({ target, action: 'edit' });
    setReviewForm({
      username: target.username || '',
      displayName: target.displayName || '',
      password: '',
      role: target.role || 'FDO',
      requestedRole: target.requestedRole || '',
      status: target.status || 'PENDING',
      reviewNote: target.reviewNote || '',
      scenarioId: mapping?.scenarioId || '',
      firingUnitId: mapping?.firingUnitId || '',
      gunNumber: String(mapping?.gunNumber || 1),
      mappingActive: mapping?.active !== false,
    });
  }

  async function submitReview(event) {
    event.preventDefault();
    if (!review) return;
    const { target, action } = review;
    const payload = { reviewNote: reviewForm.reviewNote.trim() };
    if (action === 'edit') {
      Object.assign(payload, {
        username: reviewForm.username.trim(),
        displayName: reviewForm.displayName.trim(),
        ...(reviewForm.password ? { password: reviewForm.password } : {}),
        role: reviewForm.role,
        requestedRole: reviewForm.requestedRole || null,
        status: reviewForm.status,
      });
      if (SPECIAL_ROLES.has(reviewForm.role) && reviewForm.scenarioId) {
        payload.mapping = {
          scenarioId: reviewForm.scenarioId,
          active: Boolean(reviewForm.mappingActive),
          ...(['GUN', 'XO'].includes(reviewForm.role) ? { firingUnitId: reviewForm.firingUnitId } : {}),
          ...(reviewForm.role === 'GUN' ? { gunNumber: Number(reviewForm.gunNumber) } : {}),
        };
      }
    }
    if (action === 'approve') {
      payload.role = reviewForm.role;
      if (reviewForm.role === 'XO') {
        payload.mapping = { scenarioId: reviewForm.scenarioId, firingUnitId: reviewForm.firingUnitId };
      } else if (reviewForm.role === 'OBSERVER') {
        payload.mapping = { scenarioId: reviewForm.scenarioId };
      }
    }
    setSaving(true);
    try {
      if (action === 'edit') await api.put(`/auth/admin/users/${target.id}`, payload);
      else await api.post(`/auth/admin/users/${target.id}/${action}`, payload);
      toast.success(action === 'edit' ? 'บันทึกข้อมูลสมาชิกแล้ว' : action === 'approve' ? 'อนุมัติบัญชีแล้ว' : action === 'reject' ? 'ปฏิเสธคำขอแล้ว' : 'ระงับบัญชีแล้ว');
      setReview(null);
      await loadUsers();
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกสถานะบัญชีไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function reactivate(target) {
    setSaving(true);
    try {
      await api.post(`/auth/admin/users/${target.id}/reactivate`, {});
      toast.success('เปิดใช้งานบัญชีแล้ว');
      await loadUsers();
    } catch (error) {
      toast.error(error.response?.data?.error || 'เปิดใช้งานบัญชีไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-member-management-surface">
      <div className="admin-member-management-toolbar">
        <div className="admin-member-status-tabs" role="tablist" aria-label="กรองสถานะผู้ใช้">
          {STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              className={`admin-member-status-tab ${filter === status ? 'is-active' : ''}`}
              onClick={() => setFilter(status)}
              aria-pressed={filter === status}
            >
              <span>{status}</span>
              {status === 'PENDING' && <span className="font-numeric">{pendingCount}</span>}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="admin-member-refresh"
          onClick={loadUsers}
          disabled={loading}
          aria-label="Refresh member list"
        >
          <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="admin-member-record-list" aria-busy={loading}>
        {filteredUsers.map((account) => {
          const isSelf = String(account.id) === String(currentUser?.id);
          return (
            <article key={account.id} className="admin-member-record-row">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-all text-value font-bold text-fdc-neon-yellow">{account.username}</span>
                  <span className={`border px-2 py-0.5 text-label font-bold ${STATUS_STYLE[account.status] || 'border-fdc-border text-fdc-muted'}`}>{account.status}</span>
                  {isSelf && <span className="text-label text-fdc-muted">CURRENT ADMIN</span>}
                </div>
                <div className="mt-1 text-body text-fdc-muted">{account.displayName}</div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-detail text-fdc-muted">
                  <span>Requested: <b className="text-fdc-neon-yellow">{account.requestedRole || '—'}</b></span>
                  <span>Assigned: <b className="text-fdc-neon-yellow">{account.role}</b></span>
                  <span>{formatDate(account.createdAt)}</span>
                </div>
                {mappingSummary(account) && <div className="mt-1 text-detail text-cyan-200">{mappingSummary(account)}</div>}
                {account.reviewNote && <div className="mt-2 border-l-2 border-fdc-border pl-2 text-detail text-fdc-muted">{account.reviewNote}</div>}
              </div>
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap lg:justify-end">
                <button type="button" className="btn-secondary flex min-h-11 items-center justify-center gap-2" disabled={saving} onClick={() => openEdit(account)}>
                  <Pencil size={17} /> Edit
                </button>
                {['PENDING', 'REJECTED'].includes(account.status) && (
                  <button type="button" className="btn-primary flex min-h-11 items-center justify-center gap-2" disabled={isSelf || saving} onClick={() => openReview(account, 'approve')}>
                    <Check size={17} /> Approve
                  </button>
                )}
                {account.status === 'PENDING' && (
                  <button type="button" className="btn-danger flex min-h-11 items-center justify-center gap-2" disabled={isSelf || saving} onClick={() => openReview(account, 'reject')}>
                    <UserX size={17} /> Reject
                  </button>
                )}
                {account.status === 'APPROVED' && (
                  <button type="button" className="btn-danger flex min-h-11 items-center justify-center gap-2" disabled={isSelf || saving} onClick={() => openReview(account, 'suspend')}>
                    <Pause size={17} /> Suspend
                  </button>
                )}
                {account.status === 'SUSPENDED' && (
                  <button type="button" className="btn-primary flex min-h-11 items-center justify-center gap-2" disabled={isSelf || saving} onClick={() => reactivate(account)}>
                    <Play size={17} /> Reactivate
                  </button>
                )}
              </div>
            </article>
          );
        })}
        {!loading && filteredUsers.length === 0 && <div className="admin-member-empty-row">ไม่มีบัญชีในสถานะนี้</div>}
      </div>

      <Modal
        open={Boolean(review)}
        onClose={() => setReview(null)}
        accessible
        title={review ? `${review.action === 'edit' ? 'EDIT' : review.action.toUpperCase()} USER` : 'REVIEW USER'}
        ariaLabel={review ? `${review.action} user ${review.target.username}` : 'Review user'}
        panelClassName={`admin-user-review-modal ${review?.action === 'edit' ? 'admin-user-edit-modal' : ''}`}
        bodyClassName="admin-user-review-body"
      >
        {review && (
          <form onSubmit={submitReview} className="p-4 sm:p-5">
            <div className="mb-4 border-b border-fdc-border pb-3">
              <div className="text-value font-bold text-fdc-neon-yellow">{review.target.username}</div>
              <div className="text-detail text-fdc-muted">{review.target.displayName}</div>
              {review.action === 'edit' && <div className="mt-1 break-all font-numeric text-label text-fdc-muted">ID · {review.target.id}</div>}
            </div>

            {review.action === 'edit' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="field-label" htmlFor="edit-username">Username</label>
                    <input
                      id="edit-username"
                      className="input-field"
                      value={reviewForm.username}
                      minLength={3}
                      maxLength={32}
                      pattern="[A-Za-z0-9._-]+"
                      onChange={(event) => setReviewForm((form) => ({ ...form, username: event.target.value }))}
                      required
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="edit-display-name">Display Name</label>
                    <input
                      id="edit-display-name"
                      className="input-field"
                      value={reviewForm.displayName}
                      minLength={2}
                      maxLength={120}
                      onChange={(event) => setReviewForm((form) => ({ ...form, displayName: event.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="field-label" htmlFor="edit-password">New Password (optional)</label>
                  <input
                    id="edit-password"
                    className="input-field"
                    type="password"
                    value={reviewForm.password}
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    placeholder="เว้นว่างเพื่อคงรหัสผ่านเดิม"
                    onChange={(event) => setReviewForm((form) => ({ ...form, password: event.target.value }))}
                  />
                  <div className="mt-1 text-label text-fdc-muted">ระบบไม่แสดงรหัสผ่านเดิมหรือ password hash</div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="field-label" htmlFor="edit-role">Assigned Role</label>
                    <select
                      id="edit-role"
                      className="input-field"
                      value={reviewForm.role}
                      disabled={editingSelf}
                      onChange={(event) => setReviewForm((form) => ({ ...form, role: event.target.value, firingUnitId: '', gunNumber: '1' }))}
                    >
                      {EDITABLE_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="edit-requested-role">Requested Role</label>
                    <select id="edit-requested-role" className="input-field" value={reviewForm.requestedRole} onChange={(event) => setReviewForm((form) => ({ ...form, requestedRole: event.target.value }))}>
                      <option value="">—</option>
                      {EDITABLE_ROLES.filter((role) => role !== 'ADMIN').map((role) => <option key={role} value={role}>{role}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="edit-status">Account Status</label>
                    <select id="edit-status" className="input-field" value={reviewForm.status} disabled={editingSelf} onChange={(event) => setReviewForm((form) => ({ ...form, status: event.target.value }))}>
                      {STATUSES.filter((status) => status !== 'ALL').map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </div>
                </div>

                {SPECIAL_ROLES.has(reviewForm.role) && (
                  <fieldset className="border border-fdc-border/80 p-3">
                    <legend className="px-2 text-detail font-bold uppercase tracking-wider text-fdc-neon-yellow">Role Mapping</legend>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="field-label" htmlFor="edit-scenario">Scenario</label>
                        <select
                          id="edit-scenario"
                          className="input-field"
                          value={reviewForm.scenarioId}
                          required={editMappingRequired}
                          onChange={(event) => setReviewForm((form) => ({ ...form, scenarioId: event.target.value, firingUnitId: '' }))}
                        >
                          <option value="">เลือก Scenario</option>
                          {scenarios.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
                        </select>
                      </div>
                      {['GUN', 'XO'].includes(reviewForm.role) && (
                        <div>
                          <label className="field-label" htmlFor="edit-unit">Firing Unit</label>
                          <select
                            id="edit-unit"
                            className="input-field"
                            value={reviewForm.firingUnitId}
                            required={editUnitRequired}
                            onChange={(event) => setReviewForm((form) => ({ ...form, firingUnitId: event.target.value, gunNumber: '1' }))}
                          >
                            <option value="">เลือก Firing Unit</option>
                            {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.callSign} / {unit.unitName}</option>)}
                          </select>
                        </div>
                      )}
                      {reviewForm.role === 'GUN' && (
                        <div>
                          <label className="field-label" htmlFor="edit-gun">Gun Number</label>
                          <select id="edit-gun" className="input-field" value={reviewForm.gunNumber} onChange={(event) => setReviewForm((form) => ({ ...form, gunNumber: event.target.value }))}>
                            {gunNumbers.map((number) => <option key={number} value={number}>GUN {number}</option>)}
                          </select>
                        </div>
                      )}
                      <label className="flex min-h-11 items-center gap-3 border border-fdc-border bg-black/20 px-3 text-detail font-bold text-fdc-neon-yellow">
                        <input type="checkbox" checked={reviewForm.mappingActive} onChange={(event) => setReviewForm((form) => ({ ...form, mappingActive: event.target.checked }))} />
                        MAPPING ACTIVE
                      </label>
                    </div>
                    {reviewForm.role === 'OBSERVER' && <div className="mt-2 text-label text-fdc-muted">Observer identity เดิมจะคงอยู่เมื่อ Scenario เดิม; หากย้าย Scenario ระบบจะสร้าง Observer identity ของบัญชีนี้ใน Scenario ใหม่</div>}
                  </fieldset>
                )}

                <div className="grid grid-cols-1 gap-x-4 gap-y-2 border border-fdc-border/70 bg-black/20 p-3 text-detail sm:grid-cols-2">
                  <div><span className="text-fdc-muted">Created</span><div className="font-numeric text-fdc-neon-yellow">{formatDate(review.target.createdAt)}</div></div>
                  <div><span className="text-fdc-muted">Updated</span><div className="font-numeric text-fdc-neon-yellow">{formatDate(review.target.updatedAt)}</div></div>
                  <div><span className="text-fdc-muted">Reviewed</span><div className="font-numeric text-fdc-neon-yellow">{formatDate(review.target.reviewedAt)}</div></div>
                  <div><span className="text-fdc-muted">Reviewed By</span><div className="text-fdc-neon-yellow">{review.target.reviewedBy?.displayName || review.target.reviewedBy?.username || '—'}</div></div>
                  <div><span className="text-fdc-muted">Sessions</span><div className="font-numeric text-fdc-neon-yellow">{review.target.sessionCount ?? 0}</div></div>
                  <div><span className="text-fdc-muted">Last Seen</span><div className="font-numeric text-fdc-neon-yellow">{formatDate(review.target.lastSeenAt)}</div></div>
                </div>

                {editingSelf && <div className="border border-fdc-neon-yellow bg-fdc-neon-yellow px-3 py-2 text-detail text-fdc-on-neon-yellow">บัญชีที่กำลังใช้งานแก้ Role และ Status ของตนเองไม่ได้</div>}
              </div>
            )}

            {review.action === 'approve' && (
              <div className="space-y-3">
                <div>
                  <label className="field-label" htmlFor="approval-role">Approved Role</label>
                  <select id="approval-role" className="input-field" value={reviewForm.role} onChange={(e) => setReviewForm((form) => ({ ...form, role: e.target.value }))}>
                    {['FDO', 'COMMANDER', 'COMPUTER', 'HCO', 'GUN', 'XO', 'OBSERVER'].map((role) => <option key={role} value={role}>{role}</option>)}
                  </select>
                </div>

                {['XO', 'OBSERVER'].includes(reviewForm.role) && (
                  <div>
                    <label className="field-label" htmlFor="approval-scenario">Scenario</label>
                    <select id="approval-scenario" className="input-field" value={reviewForm.scenarioId} onChange={(e) => setReviewForm((form) => ({ ...form, scenarioId: e.target.value }))} required>
                      <option value="">เลือก Scenario</option>
                      {scenarios.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
                    </select>
                  </div>
                )}

                {reviewForm.role === 'XO' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="field-label" htmlFor="approval-unit">Firing Unit</label>
                      <select id="approval-unit" className="input-field" value={reviewForm.firingUnitId} onChange={(e) => setReviewForm((form) => ({ ...form, firingUnitId: e.target.value }))} required>
                        <option value="">เลือก Firing Unit</option>
                        {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.callSign} / {unit.unitName}</option>)}
                      </select>
                    </div>
                  </div>
                )}
                {reviewForm.role === 'GUN' && (
                  <div className="border border-fdc-border/70 bg-black/20 px-3 py-2 text-detail text-fdc-muted">
                    อนุมัติบัญชีได้โดยยังไม่กำหนด Unit และ Gun Number จากนั้นจึงกำหนด Gun User รายกระบอกใน UNIT DETAIL
                  </div>
                )}
              </div>
            )}

            <div className="mt-3">
              <label className="field-label" htmlFor="review-note">Review Note (optional)</label>
              <textarea id="review-note" className="input-field min-h-24 resize-y" value={reviewForm.reviewNote} maxLength={500} onChange={(e) => setReviewForm((form) => ({ ...form, reviewNote: e.target.value }))} />
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary min-h-11" onClick={() => setReview(null)}>Cancel</button>
              <button type="submit" className={`min-h-11 ${['approve', 'edit'].includes(review.action) ? 'btn-primary' : 'btn-danger'} flex items-center justify-center gap-2`} disabled={saving}>
                {review.action === 'approve' ? <ShieldCheck size={18} /> : review.action === 'edit' ? <Save size={18} /> : <UserX size={18} />}
                {saving ? 'กำลังบันทึก...' : review.action === 'edit' ? 'SAVE CHANGES' : review.action.toUpperCase()}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
