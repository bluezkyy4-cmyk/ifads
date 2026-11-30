import React from 'react';
import DA4200Sheet from '../MetCorrection/DA4200Sheet';

function getRecordMode(record) {
  return record?.computeMeta?.mode || record?.mode || '';
}

function MetRecordSheet({ record, showCellNumbers = false }) {
  if (!record) {
    return (
      <div className="flex h-full min-h-[240px] items-center justify-center border border-fdc-grid/60 bg-fdc-black/30 p-6 text-center text-sm text-fdc-muted">
        CONC MET source not found
      </div>
    );
  }

  const displayResult = record.computeResult || null;
  const displayMeta = record.computeMeta || {};
  const mode = getRecordMode(record);

  return (
    <DA4200Sheet
      computeResult={displayResult}
      regCorr={displayMeta?.regCorr}
      metData={displayMeta?.metData}
      mode={mode}
      avgMvv={displayMeta?.avgMvv ?? record.avgMvv}
      targetAlt={displayMeta?.targetAlt}
      gunAlt={displayMeta?.gunAlt}
      computeMeta={displayMeta}
      showCellNumbers={showCellNumbers}
    />
  );
}

export default function MetCorrectionDetail({ record, relatedConcurrentRecord = null, activeTab = 'subsequent', showCellNumbers = false }) {
  if (!record) {
    return <div className="py-10 text-center text-sm text-fdc-muted">ยังไม่ได้เลือก MET correction</div>;
  }

  const baseMode = getRecordMode(record);
  const isMetToTarget = baseMode === 'subsequent';
  const hasConcurrent = Boolean(relatedConcurrentRecord);
  const selectedTab = isMetToTarget
    ? (activeTab === 'concurrent' ? 'concurrent' : 'subsequent')
    : baseMode || 'met';

  const activeRecord = isMetToTarget && selectedTab === 'concurrent'
    ? relatedConcurrentRecord
    : record;
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {isMetToTarget && !hasConcurrent && (
        <div className="m-3 mb-2 shrink-0 border border-fdc-neon-yellow bg-fdc-neon-yellow px-3 py-2 text-detail font-bold uppercase tracking-wider text-fdc-on-neon-yellow">
          CONC MET source not found
        </div>
      )}

      <div className="min-h-0 flex-1">
        <MetRecordSheet record={activeRecord} showCellNumbers={showCellNumbers} />
      </div>
    </div>
  );
}
