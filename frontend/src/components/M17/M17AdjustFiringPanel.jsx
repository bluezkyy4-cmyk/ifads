import React, { useCallback, useEffect, useMemo, useState } from 'react';
import M17PlottingBoard from './M17PlottingBoard';

const ZOOM_MIN = 0.75;
const ZOOM_MAX = 2.5;
const WHEEL_ZOOM_STEP = 0.12;
const M17_GRID_METERS = 20;

function clampZoom(value) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(value) || 1));
}

function isFiniteDisplayValue(value) {
  return value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value));
}

export default function M17AdjustFiringPanel({
  projection,
  loading = false,
  error = '',
  frameMode: controlledFrameMode,
  onFrameModeChange,
}) {
  const [internalFrameMode, setInternalFrameMode] = useState('otl');
  const [zoomLevel, setZoomLevel] = useState(1);
  const frameMode = controlledFrameMode === 'gtl' || controlledFrameMode === 'otl'
    ? controlledFrameMode
    : internalFrameMode;
  const setFrameMode = useCallback((nextMode) => {
    const normalizedMode = nextMode === 'gtl' ? 'gtl' : 'otl';
    setInternalFrameMode(normalizedMode);
    onFrameModeChange?.(normalizedMode);
  }, [onFrameModeChange]);
  const handleBoardWheel = useCallback((event) => {
    if (!event.deltaY) return;
    event.preventDefault();
    const direction = event.deltaY < 0 ? 1 : -1;
    setZoomLevel((value) => clampZoom(value + direction * WHEEL_ZOOM_STEP));
  }, []);

  const frames = projection?.board?.frames || {};
  const gtlAvailable = frames.gtl?.available !== false && isFiniteDisplayValue(frames.gtl?.indexMils);
  useEffect(() => {
    if (frameMode === 'gtl' && !gtlAvailable) {
      setFrameMode('otl');
    }
  }, [frameMode, gtlAvailable, setFrameMode]);
  const selectedFrameKey = frameMode === 'gtl' && gtlAvailable ? 'gtl' : 'otl';
  const selectedFrame = frames[selectedFrameKey] || frames.otl || null;
  const frameRails = useMemo(() => {
    const activeIndexMils = selectedFrame?.indexMils ?? projection?.board?.indexMils;
    if (!isFiniteDisplayValue(activeIndexMils)) return [];
    return ['otl', 'gtl']
      .map((mode) => {
        const frame = frames[mode];
        if (mode === 'gtl' && !gtlAvailable) return null;
        if (!isFiniteDisplayValue(frame?.indexMils)) return null;
        return {
          mode,
          label: mode.toUpperCase(),
          deltaMils: Number(frame.indexMils) - Number(activeIndexMils),
          meters: 100,
          active: mode === selectedFrameKey,
        };
      })
      .filter(Boolean);
  }, [frames, gtlAvailable, projection?.board?.indexMils, selectedFrame?.indexMils, selectedFrameKey]);
  const boardData = useMemo(() => {
    const target = selectedFrame?.target || projection?.board?.target;
    const targetLabel = target?.label || projection?.targetNumber || 'T';
    const framePoints = Array.isArray(selectedFrame?.points) ? selectedFrame.points : (projection?.points || []);
    const frameExplosionPoints = Array.isArray(selectedFrame?.explosionPoints)
      ? selectedFrame.explosionPoints
      : (projection?.explosionPoints || []);
    const aimpoints = target
      ? [{
          gun: 'T',
          label: targetLabel,
          along: 0,
          right: 0,
          radius: 0,
          visible: true,
        }]
      : [];
    const bursts = [
      ...framePoints.map((point, index) => ({
        id: point.id,
        roundId: point.roundId || null,
        source: point.source || null,
        gun: point.label || `R${index + 1}`,
        label: point.label || `R${index + 1}`,
        along: Number(point.alongMeters ?? point.along ?? 0) || 0,
        right: Number(point.rightMeters ?? point.right ?? 0) || 0,
        radius: point.source === 'draft' || point.source === 'draft-override' ? 4 : 0,
        centerCheck: point.centerCheck || null,
        centerChecks: point.centerChecks || null,
        transition: point.transition || null,
        visible: true,
      })),
      ...frameExplosionPoints.map((point, index) => ({
        gun: point.label || `X${index + 1}`,
        label: point.label || `X${index + 1}`,
        along: Number(point.alongMeters ?? point.along ?? 0) || 0,
        right: Number(point.rightMeters ?? point.right ?? 0) || 0,
        radius: 2,
        centerCheck: point.centerCheck || null,
        centerChecks: point.centerChecks || null,
        visible: true,
      })),
    ];
    return { aimpoints, bursts };
  }, [projection, selectedFrame]);

  if (error && !projection) {
    return <div className="hub-empty compact hub-m17-adjust-error">{error}</div>;
  }

  if (loading && !projection) {
    return <div className="hub-empty compact">LOADING M17</div>;
  }

  if (!projection) {
    return <div className="hub-empty compact">NO M17 DATA</div>;
  }

  const warnings = Array.isArray(projection.warnings) ? projection.warnings : [];
  const gtlWarning = warnings.find((warning) => String(warning).includes('GTL')) || 'GTL unavailable';

  return (
    <div className="hub-m17-adjust-panel">
      <div className="hub-m17-adjust-board">
        <div
          className="hub-m17-board-shell"
          onWheel={handleBoardWheel}
          aria-label="M17 plotting board"
        >
          <M17PlottingBoard
            guns={[]}
            indexMils={selectedFrame?.indexMils ?? projection.board?.indexMils}
            indexLabel={selectedFrame?.indexLabel || projection.board?.indexLabel || 'OT DIR'}
            hotPlot
            aimpoints={boardData.aimpoints}
            bursts={boardData.bursts}
            gridMeters={M17_GRID_METERS}
            zoomLevel={zoomLevel}
            frameLabel={selectedFrameKey.toUpperCase()}
            showGridSpacingLabel={false}
            plotColorMode={selectedFrameKey}
            showFrameRail
            frameRailMeters={100}
            frameRails={frameRails}
          />
        </div>
        <div className="hub-m17-frame-toggle" aria-label="M17 frame mode">
          <button
            type="button"
            className={`hub-m17-frame-btn hub-m17-frame-btn-left ${selectedFrameKey === 'otl' ? 'is-active' : ''}`}
            onClick={() => setFrameMode('otl')}
            title="Observer-Target Line"
          >
            OTL
          </button>
          <button
            type="button"
            className={`hub-m17-frame-btn hub-m17-frame-btn-right ${selectedFrameKey === 'gtl' ? 'is-active' : ''}`}
            onClick={() => setFrameMode('gtl')}
            disabled={!gtlAvailable}
            title={gtlAvailable ? 'Gun-Target Line' : gtlWarning}
          >
            GTL
          </button>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="hub-m17-adjust-warnings">
          {warnings.slice(0, 2).map((warning) => (
            <span key={warning}>{warning}</span>
          ))}
          {warnings.length > 2 && <span>+{warnings.length - 2}</span>}
        </div>
      )}
    </div>
  );
}
