import React, { useMemo } from 'react';
import LazyZDiagram from '../ComputationPanel/LazyZDiagram';

function SourceCellBadge({ cell }) {
  if (cell == null) return null;
  return (
    <span
      className="inline-flex rounded-sm border border-fdc-grid/80 bg-fdc-black/70 px-1 py-0.5 font-numeric text-[10px] font-bold leading-none text-fdc-muted"
      title={`อ้างอิง Firing Sheet Cell ${cell}`}
    >
      CELL {cell}
    </span>
  );
}

function PrecisionCell({ index, label, value, unit, sourceCell = null }) {
  return (
    <div className="grid grid-cols-[34px_minmax(0,1fr)_88px] items-center border-b border-fdc-grid/60 px-3 py-2">
      <div className="font-numeric text-xs font-black text-fdc-lime">{index}</div>
      <div className="min-w-0">
        <div className="truncate text-detail font-bold text-fdc-yellow-text">{label}</div>
        <div className="mt-0.5 flex items-center gap-2">
          <div className="font-numeric text-base font-black text-fdc-yellow-text">{value ?? '—'}</div>
          <SourceCellBadge cell={sourceCell} />
        </div>
      </div>
      <div className="text-right text-label text-fdc-muted">{unit}</div>
    </div>
  );
}

function buildSnapshot(correction) {
  const data = correction?.data;
  if (!data) return null;
  return data.snapshot || {
    registration: data.registration,
    source: data.source,
    inputs: [
      ['CHT RG', data.shd?.range, 87],
      ['CHT DF', data.shd?.df, 89],
      ['DHD DF', data.dhd?.df, data.sourceCells?.dhdDf],
      ['DHD ELEV', data.dhd?.el, data.sourceCells?.dhdElevation],
      ['ADJ QE', data.dhd?.adjQe, data.sourceCells?.adjustedQe],
      ['RG @ ELEV', data.lazyZ?.rangeAtAdjEl, data.sourceCells?.rangeAtElevation],
      ['DHD TI', data.dhd?.ti, data.sourceCells?.tiAtElevation],
      ['TI @ ELEV', data.lazyZ?.tiAtAdjEl, data.sourceCells?.tiAtElevation],
    ],
    worksheetRows: [
      { index: 1, label: 'ระยะแผ่นเรขา', value: data.shd?.range, unit: '(10 ม.)' },
      { index: 2, label: 'ป.อยู่ หน้า/หลัง ศก.ร้อย', value: [data.worksheet?.rangeSide, data.worksheet?.rangeValue].filter(Boolean).join(' ') || '—', unit: '(10 ม.)' },
      { index: 3, label: 'ระยะที่ยิงได้ ((1) ± (2))', value: data.worksheet?.worksheetRange, unit: '(10 ม.)' },
      { index: 4, label: 'ป.อยู่ ซ้าย/ขวา ศก.ร้อย', value: [data.worksheet?.deflectionSide, data.worksheet?.deflectionValue].filter(Boolean).join(' ') || '—', unit: '(5 ม.)' },
      { index: 5, label: 'ระยะที่ยิงได้ (3)', value: data.worksheet?.worksheetRange, unit: '(10 ม.)' },
      { index: 9, label: 'มุมทิศกำหนด (7) ± (8)', value: data.worksheet?.worksheetDeflection, unit: '(1 มิล)' },
      { index: 10, label: 'มุมทิศแผ่นเรขา', value: data.shd?.df, unit: '(1 มิล)' },
      { index: 11, label: 'ตัวแก้มุมทิศทั้งสิ้น ((9) − (10))', value: data.lazyZ?.totalDeflectionLabel, unit: '(1 มิล)' },
      { index: 12, label: 'ตัวแก้มุมเยื้อง (ตรง สก)', value: data.lazyZ?.driftAtAdjEl, unit: '(1 มิล)' },
      { index: 13, label: 'ตัวแก้มุมทิศประจำส่วนบรรจุ (11) − (12)', value: data.lazyZ?.gftDeflectionLabel, unit: '(1 มิล)' },
    ],
    diagramData: { shd: data.shd, dhd: data.dhd, lazyZ: data.lazyZ },
    factors: data.factors,
  };
}

export default function RegistrationCorrectionDetail({ correction }) {
  const snapshot = useMemo(() => buildSnapshot(correction), [correction]);

  if (!snapshot) {
    return <div className="py-10 text-center text-sm text-fdc-muted">ยังไม่ได้เลือกตัวแก้</div>;
  }

  return (
    <div className="flex min-h-[72vh] flex-col space-y-4 p-4">
      <section className="border-b border-gray-800/80 pb-3">
        <div className="text-xs font-bold uppercase tracking-widest text-fdc-lime">Saved Precision Registration Inputs</div>
        <div className="mt-3 grid grid-cols-7 gap-x-3">
          {(snapshot.inputs || []).map(([label, value, sourceCell]) => (
            <div key={label} className="flex min-w-0 flex-col items-center justify-center text-center">
              <div className="w-full truncate text-xs font-bold uppercase tracking-wider text-fdc-muted">{label}</div>
              <div className="mt-1 w-full truncate font-numeric text-lg font-bold text-fdc-yellow-text">{value ?? '—'}</div>
              <div className="mt-1 h-4"><SourceCellBadge cell={sourceCell} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0 overflow-hidden">
          <div className="border-b border-gray-800/80 py-3 text-center text-h2 font-bold tracking-widest text-fdc-lime">
            แผ่นคำนวณตัวแก้ที่บันทึกไว้
          </div>
          <div className="grid grid-cols-2">
            <div className="border-r border-gray-800/80">
              {(snapshot.worksheetRows || []).slice(0, 6).map((row) => (
                <PrecisionCell key={row.index} {...row} />
              ))}
            </div>
            <div>
              {(snapshot.worksheetRows || []).slice(6).map((row) => (
                <PrecisionCell key={row.index} {...row} />
              ))}
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col border-l border-gray-800/80 pl-4">
          <div className="mb-0 text-xs font-bold uppercase tracking-widest text-fdc-lime">
            Saved Lazy Z / Registration Corrections
          </div>
          <LazyZDiagram data={snapshot.diagramData} />
          <div className="-mt-1 grid grid-cols-2 gap-2">
            <div className="text-center">
              <div className="truncate text-input font-semibold text-fdc-muted">ตัวแก้มุมทิศทั้งสิ้น</div>
              <div className="mt-1 truncate font-numeric text-4xl font-black text-fdc-yellow-text">
                {snapshot.diagramData?.lazyZ?.totalDeflectionLabel ?? '—'}
              </div>
            </div>
            <div className="text-center">
              <div className="truncate text-input font-semibold text-fdc-muted">ตัวแก้มุมทิศประจำส่วนบรรจุ</div>
              <div className="mt-1 truncate font-numeric text-4xl font-black text-fdc-yellow-text">
                {snapshot.diagramData?.lazyZ?.gftDeflectionLabel ?? snapshot.factors?.dk ?? '—'}
              </div>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center">
            <div className="w-full max-w-[280px] space-y-0.5">
              {[
                ['RK', snapshot.factors?.rk ?? snapshot.diagramData?.lazyZ?.rangeKLabel ?? '—'],
                ['TK', snapshot.factors?.tk ?? snapshot.diagramData?.lazyZ?.timeKLabel ?? '—'],
                ['DK', snapshot.factors?.dk ?? snapshot.diagramData?.lazyZ?.gftDeflectionLabel ?? '—'],
              ].map(([label, value]) => (
                <div key={label} className="grid grid-cols-[46px_minmax(0,1fr)] items-center border-t border-fdc-grid/60 py-1 text-center">
                  <div className="font-numeric text-detail font-black tracking-widest text-fdc-lime">{label}</div>
                  <div className="min-w-0 truncate font-numeric text-sm font-black text-fdc-yellow-text">{value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
