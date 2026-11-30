import React, { useEffect, useRef, useState } from 'react';
import { Check, Play, Volume2, VolumeX } from 'lucide-react';
import Modal from './Modal';
import {
  ALERT_SOUND_CHANGE_EVENT,
  ALERT_SOUND_PRESETS,
  ALERT_SOUND_STORAGE_KEY,
  playAlertSoundPreset,
  readAlertSoundPreference,
  writeAlertSoundPreference,
} from '../../utils/alertSound';

export default function AlertSoundSettingsButton({
  className = '',
  showLabel = false,
  label = 'เสียง',
}) {
  const [open, setOpen] = useState(false);
  const [preference, setPreference] = useState(() => readAlertSoundPreference());
  const [previewingId, setPreviewingId] = useState('');
  const previewTimerRef = useRef(null);

  useEffect(() => {
    const syncPreference = (event) => {
      if (event.type === 'storage' && event.key !== ALERT_SOUND_STORAGE_KEY) return;
      setPreference(event.detail || readAlertSoundPreference());
    };
    window.addEventListener(ALERT_SOUND_CHANGE_EVENT, syncPreference);
    window.addEventListener('storage', syncPreference);
    return () => {
      window.removeEventListener(ALERT_SOUND_CHANGE_EVENT, syncPreference);
      window.removeEventListener('storage', syncPreference);
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    };
  }, []);

  const updatePreference = (patch) => {
    const next = writeAlertSoundPreference({ ...preference, ...patch });
    setPreference(next);
  };

  const preview = async (soundId) => {
    setPreviewingId(soundId);
    await playAlertSoundPreset(soundId, preference.volume);
    if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => setPreviewingId(''), 700);
  };

  const TriggerIcon = preference.enabled && preference.volume > 0 ? Volume2 : VolumeX;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className || 'flex min-h-11 min-w-11 items-center justify-center gap-2 border border-fdc-border px-3 text-button font-bold text-fdc-muted transition-colors hover:border-lime-400 hover:text-lime-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300'}
        aria-label={`ตั้งค่าเสียงแจ้งเตือน: ${preference.enabled ? 'เปิด' : 'ปิด'}`}
        title="ตั้งค่าเสียงแจ้งเตือน"
        aria-haspopup="dialog"
      >
        <TriggerIcon size={16} aria-hidden="true" />
        {showLabel ? <span>{label}</span> : null}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="ALERT SOUND"
        accessible
        ariaLabel="ตั้งค่าเสียงแจ้งเตือน"
        panelClassName="max-w-3xl"
        bodyClassName="p-4 sm:p-5"
      >
        <div className="flex min-w-0 flex-col gap-5">
          <section className="grid min-w-0 gap-3 border border-fdc-border bg-black/20 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(220px,0.7fr)] sm:items-center">
            <div className="min-w-0">
              <div className="text-label font-bold text-fdc-yellow-text">เสียงเตือนเมื่อมี Alert ใหม่</div>
              <div className="mt-1 text-detail text-fdc-muted">บันทึกเฉพาะอุปกรณ์นี้ ไม่ส่งไปยัง Server</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preference.enabled}
              onClick={() => updatePreference({ enabled: !preference.enabled })}
              className={`flex min-h-11 items-center justify-center gap-2 border px-4 text-button font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 ${preference.enabled ? 'border-lime-400 bg-lime-400/20 text-lime-100' : 'border-fdc-border bg-black/20 text-fdc-muted'}`}
            >
              {preference.enabled ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
              {preference.enabled ? 'เปิดเสียง' : 'ปิดเสียง'}
            </button>
          </section>

          <section className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="alert-sound-volume" className="text-label font-bold text-fdc-yellow-text">ระดับเสียง</label>
              <output htmlFor="alert-sound-volume" className="font-numeric text-label font-bold text-lime-200">{Math.round(preference.volume * 100)}%</output>
            </div>
            <input
              id="alert-sound-volume"
              type="range"
              min="0"
              max="100"
              step="5"
              value={Math.round(preference.volume * 100)}
              onChange={(event) => updatePreference({ volume: Number(event.target.value) / 100 })}
              className="min-h-11 w-full accent-lime-400"
            />
          </section>

          <section className="min-w-0" aria-labelledby="alert-sound-choice-title">
            <div id="alert-sound-choice-title" className="mb-3 text-label font-bold text-fdc-yellow-text">เลือกเสียงปิ๊ง</div>
            <div className="grid min-w-0 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="เสียงแจ้งเตือน 10 แบบ">
              {ALERT_SOUND_PRESETS.map((sound, index) => {
                const selected = preference.soundId === sound.id;
                const previewing = previewingId === sound.id;
                return (
                  <div
                    key={sound.id}
                    className={`grid min-w-0 grid-cols-[minmax(0,1fr)_44px] border transition-colors ${selected ? 'border-lime-400 bg-lime-400/10' : 'border-fdc-border bg-black/15'}`}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => updatePreference({ soundId: sound.id })}
                      className="flex min-h-14 min-w-0 items-center gap-3 px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-lime-300"
                    >
                      <span className="font-numeric text-detail font-bold text-lime-200">{String(index + 1).padStart(2, '0')}</span>
                      <span className="min-w-0 flex-1">
                        <strong className="block text-label text-fdc-yellow-text">{sound.name}</strong>
                        <span className="mt-0.5 block text-detail leading-snug text-fdc-muted">{sound.description}</span>
                      </span>
                      {selected ? <Check className="h-4 w-4 shrink-0 text-lime-300" aria-hidden="true" /> : null}
                    </button>
                    <button
                      type="button"
                      onClick={() => preview(sound.id)}
                      className="flex min-h-11 min-w-11 items-center justify-center border-l border-fdc-border text-fdc-muted transition-colors hover:bg-lime-400/10 hover:text-lime-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-lime-300"
                      aria-label={`ลองฟัง ${sound.name}`}
                      title={`ลองฟัง ${sound.name}`}
                    >
                      <Play className={`h-4 w-4 ${previewing ? 'text-lime-300' : ''}`} fill={previewing ? 'currentColor' : 'none'} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="sr-only" aria-live="polite">
            {previewingId ? `กำลังลองเสียง ${ALERT_SOUND_PRESETS.find((sound) => sound.id === previewingId)?.name || ''}` : ''}
          </div>
        </div>
      </Modal>
    </>
  );
}
