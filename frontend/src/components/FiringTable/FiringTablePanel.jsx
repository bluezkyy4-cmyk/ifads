import React, { useEffect, useMemo, useState } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { getFiringTableColumnLabel } from '../../utils/firingTableLabels';

class FiringTableErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="panel text-center py-8">
          <div className="text-red-400 font-bold mb-2">Render Error</div>
          <div className="text-fdc-muted text-xs font-numeric">{String(this.state.error)}</div>
        </div>
      );
    }
    return this.props.children;
  }
}

const TABLE_TYPES = ['A', 'B', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
const TABLE_COLUMNS = {
  A: ['LineNo', 'QE_min(mil)', 'QE_max(mil)'],
  B: ['met_line', 'height_trajectory_base_m'],
  E: ['temp_f', 'delta_mv_ms', 'curve'],
  F: [
    'range',
    'elevation_mils',
    'fuze_setting_graze',
    'delta_fs_per_10m_hob',
    'delta_range_per_mil',
    'fork',
    'tof_sec',
    'drift_mils',
    'col9_crosswind',
    'col10_mv_decrease',
    'col11_mv_increase',
    'col12_headwind',
    'col13_tailwind',
    'col14_temp_decrease',
    'col15_temp_increase',
    'col16_density_decrease',
    'col17_density_increase',
    'col18_weight_decrease',
    'col19_weight_increase',
    'curve',
  ],
  G: [
    'range',
    'elevation_mils',
    'pe_r',
    'pe_d',
    'pe_hb',
    'pe_tb',
    'pe_rb',
    'angle_of_fall',
    'cot_angle_of_fall',
    'terminal_velocity',
    'max_ordinate',
    'csf_plus',
    'csf_minus',
    'curve',
  ],
  H: ['range', 'azimuth', 'range_corr', 'curve'],
  I: ['latitude_deg', 'range', 'azimuth', 'defl_corr', 'curve'],
  J: [
    'fuze_setting',
    'fs_mv_dec',
    'fs_mv_inc',
    'fs_headwind',
    'fs_tailwind',
    'fs_dens_dec',
    'fs_dens_inc',
    'fs_temp_dec',
    'fs_temp_inc',
    'fs_wt_dec',
    'fs_wt_inc',
    'curve',
  ],
  K: ['cht_rg', 'height_trajectory_base_m', 'curve'],
};

function formatValue(value) {
  return value == null || value === '' ? '—' : String(value);
}

function getColumnWidth(columns) {
  return `${Math.max(100, columns.length * 92)}px`;
}

export default function FiringTablePanel({ selectedCharge, fillHeight = false }) {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [activeTableType, setActiveTableType] = useState('E');
  const chargeKey = selectedCharge?.key || '';

  useEffect(() => {
    if (!selectedCharge) {
      setTables([]);
      setLoadError(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    api.get('/firing-tables', {
      params: {
        charge: selectedCharge.charge,
        weaponType: selectedCharge.weaponType,
      },
    }).then(async (response) => {
      const summaries = response.data || [];
      const details = await Promise.all(
        summaries.map((item) => api.get(`/firing-tables/${item.id}`).then((detail) => detail.data)),
      );
      setTables(details);
    }).catch((err) => {
      const msg = err?.response?.data?.error || err?.message || 'โหลด Firing Table ไม่ได้';
      toast.error(msg);
      setLoadError(msg);
      setTables([]);
    }).finally(() => {
      setLoading(false);
    });
  }, [chargeKey]);

  useEffect(() => {
    if (!tables.some((item) => item.tableType === activeTableType)) {
      setActiveTableType(tables[0]?.tableType || 'E');
    }
  }, [tables, activeTableType]);

  const activeTable = useMemo(
    () => tables.find((item) => item.tableType === activeTableType) || null,
    [tables, activeTableType],
  );
  const rows = useMemo(() => {
    const sourceRows = Array.isArray(activeTable?.data) ? [...activeTable.data] : [];
    if (!sourceRows.every((row) => row && typeof row === 'object' && 'range' in row && 'curve' in row)) {
      return sourceRows;
    }

    const lowAngle = sourceRows
      .filter((row) => Number(row.curve) === 0)
      .sort((a, b) => Number(a.range) - Number(b.range));
    const highAngle = sourceRows
      .filter((row) => Number(row.curve) !== 0)
      .sort((a, b) => Number(b.range) - Number(a.range));

    return [...lowAngle, ...highAngle];
  }, [activeTable]);
  const columns = useMemo(
    () => {
      if (rows.length === 0) return [];
      const preferred = TABLE_COLUMNS[activeTableType] || [];
      const actual = Reflect.ownKeys(rows[0]).filter((key) => typeof key === 'string');
      const ordered = preferred.filter((key) => actual.includes(key));
      const remainder = actual.filter((key) => !ordered.includes(key));
      return [...ordered, ...remainder];
    },
    [rows, activeTableType],
  );

  if (!selectedCharge) {
    return (
      <div className="panel text-center text-fdc-muted py-8">
        เลือก Charge จากแถบซ้ายก่อน
      </div>
    );
  }

  if (loading) {
    return (
      <div className="panel text-center text-fdc-muted py-8">
        <div className="text-fdc-lime text-xs font-bold tracking-widest mb-1" style={{ fontFamily: 'var(--font-family-heading)' }}>LOADING</div>
        <div className="text-xs">{selectedCharge.charge} — {selectedCharge.weaponType}</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="panel text-center py-8">
        <div className="text-red-400 font-bold text-xs mb-1">โหลดไม่ได้</div>
        <div className="text-fdc-muted text-xs font-numeric">{loadError}</div>
      </div>
    );
  }

  return (
    <FiringTableErrorBoundary>
    <div className={fillHeight ? 'flex h-full min-h-0 flex-col gap-4' : 'space-y-4'}>
      <div className="panel flex-shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-fdc-yellow-text">{selectedCharge.charge}</div>
            <div className="text-xs text-fdc-muted">{selectedCharge.weaponType}</div>
          </div>
          <div className="grid w-full max-w-md grid-cols-7 gap-1">
            {TABLE_TYPES.map((tableType) => {
              const exists = tables.some((item) => item.tableType === tableType);
              return (
                <button
                  key={tableType}
                  type="button"
                  disabled={!exists}
                  onClick={() => setActiveTableType(tableType)}
                  className={`h-8 border-b-2 text-xs font-bold tracking-wide transition-colors ${
                    activeTableType === tableType
                      ? 'border-fdc-olive text-fdc-lime'
                      : exists
                        ? 'border-transparent text-fdc-muted hover:border-fdc-olive/40 hover:text-fdc-yellow-text'
                        : 'border-transparent text-gray-700 cursor-not-allowed'
                  }`}
                >
                  {tableType}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {activeTable ? (
        <div className={fillHeight ? 'panel flex min-h-0 flex-1 flex-col' : 'panel'}>
          <div className="panel-header flex-shrink-0">
            Table {activeTable.tableType} / {activeTable.name}
          </div>
          <div className={fillHeight ? 'min-h-0 flex-1 overflow-auto' : 'overflow-auto'}>
            <table
              className="text-xs font-numeric table-fixed"
              style={{ width: getColumnWidth(columns), minWidth: '100%' }}
            >
              <colgroup>
                {columns.map((column) => (
                  <col key={column} style={{ width: `${100 / columns.length}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-fdc-grid text-fdc-yellow-text">
                  {columns.map((column, index) => (
                    <th key={column} className="px-2 py-1 text-center whitespace-nowrap font-bold">
                      {index + 1}
                    </th>
                  ))}
                </tr>
                <tr className="border-b border-fdc-border text-fdc-muted">
                  {columns.map((column) => (
                    <th key={column} className="px-2 py-1 text-center whitespace-nowrap">
                      {getFiringTableColumnLabel(column)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index} className="border-b border-fdc-grid hover:bg-fdc-panel/50">
                    {columns.map((column) => (
                      <td key={column} className="px-2 py-1 whitespace-nowrap text-center text-fdc-yellow-text">
                        {formatValue(row[column])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="panel text-center text-fdc-muted py-8">
          ไม่พบข้อมูลตารางของ Charge นี้
        </div>
      )}
    </div>
    </FiringTableErrorBoundary>
  );
}
