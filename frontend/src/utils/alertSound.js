export const ALERT_SOUND_STORAGE_KEY = 'fdc-alert-sound-preference-v1';
export const ALERT_SOUND_CHANGE_EVENT = 'fdc:alert-sound-change';

export const ALERT_SOUND_PRESETS = Object.freeze([
  {
    id: 'clear-ping',
    name: 'ปิ๊งใส',
    description: 'ใสและสั้น เหมาะกับการใช้งานทั่วไป',
    notes: [
      { at: 0, duration: 0.16, frequency: 1046, frequencyEnd: 1568, type: 'sine', gain: 0.16 },
      { at: 0.04, duration: 0.22, frequency: 1568, type: 'sine', gain: 0.08 },
    ],
  },
  {
    id: 'short-ping',
    name: 'ปิ๊งสั้น',
    description: 'เสียงเดียว กระชับและเบา',
    notes: [
      { at: 0, duration: 0.12, frequency: 1320, type: 'sine', gain: 0.17 },
    ],
  },
  {
    id: 'digital',
    name: 'ดิจิทัล',
    description: 'สัญญาณสั้นคมชัดสองระดับ',
    notes: [
      { at: 0, duration: 0.09, frequency: 740, type: 'square', gain: 0.08 },
      { at: 0.11, duration: 0.12, frequency: 1110, type: 'square', gain: 0.08 },
    ],
  },
  {
    id: 'double-ping',
    name: 'สองจังหวะ',
    description: 'ปิ๊งสองครั้งเพื่อแยกจากเสียงอื่น',
    notes: [
      { at: 0, duration: 0.11, frequency: 880, type: 'sine', gain: 0.15 },
      { at: 0.17, duration: 0.15, frequency: 1320, type: 'sine', gain: 0.17 },
    ],
  },
  {
    id: 'radar',
    name: 'เรดาร์',
    description: 'เสียงสแกนไล่ระดับแบบสูนย์ควบคุม',
    notes: [
      { at: 0, duration: 0.28, frequency: 620, frequencyEnd: 1060, type: 'sine', gain: 0.14 },
      { at: 0.1, duration: 0.24, frequency: 1060, type: 'sine', gain: 0.07 },
    ],
  },
  {
    id: 'bell',
    name: 'กระดิ่ง',
    description: 'กังวานนุ่ม ลดความล้าจากการแจ้งเตือน',
    notes: [
      { at: 0, duration: 0.42, frequency: 988, type: 'sine', gain: 0.12 },
      { at: 0, duration: 0.5, frequency: 1976, type: 'sine', gain: 0.045 },
    ],
  },
  {
    id: 'sonar',
    name: 'โซนาร์',
    description: 'โทนลึกแล้วไล่สูงอย่างนุ่มนวล',
    notes: [
      { at: 0, duration: 0.46, frequency: 520, frequencyEnd: 780, type: 'sine', gain: 0.14 },
    ],
  },
  {
    id: 'pulse',
    name: 'ชีพจร',
    description: 'สามจังหวะสั้นที่ได้ยินชัดในห้องทำงาน',
    notes: [
      { at: 0, duration: 0.08, frequency: 880, type: 'triangle', gain: 0.12 },
      { at: 0.12, duration: 0.08, frequency: 880, type: 'triangle', gain: 0.12 },
      { at: 0.24, duration: 0.1, frequency: 1175, type: 'triangle', gain: 0.14 },
    ],
  },
  {
    id: 'command',
    name: 'คำสั่ง',
    description: 'ไล่สามระดับ เด่นชัดสำหรับห้องควบคุม',
    notes: [
      { at: 0, duration: 0.09, frequency: 640, type: 'square', gain: 0.07 },
      { at: 0.1, duration: 0.09, frequency: 960, type: 'square', gain: 0.075 },
      { at: 0.2, duration: 0.14, frequency: 1280, type: 'square', gain: 0.08 },
    ],
  },
  {
    id: 'neon',
    name: 'นีออน',
    description: 'โทนสูงสว่างและทันสมัย',
    notes: [
      { at: 0, duration: 0.13, frequency: 1200, frequencyEnd: 1800, type: 'sine', gain: 0.13 },
      { at: 0.15, duration: 0.2, frequency: 1500, type: 'sine', gain: 0.11 },
    ],
  },
]);

export const DEFAULT_ALERT_SOUND_PREFERENCE = Object.freeze({
  enabled: true,
  soundId: 'digital',
  volume: 0.65,
});

const presetIds = new Set(ALERT_SOUND_PRESETS.map((preset) => preset.id));
const playedAlertKeys = new Set();
const pendingAlertKeys = new Set();
let audioContext = null;
let audioUnlocked = false;

function browserWindow() {
  return typeof window === 'undefined' ? null : window;
}

export function normalizeAlertSoundPreference(value = {}) {
  const volume = Number(value?.volume);
  return {
    enabled: value?.enabled !== false,
    soundId: presetIds.has(value?.soundId) ? value.soundId : DEFAULT_ALERT_SOUND_PREFERENCE.soundId,
    volume: Number.isFinite(volume)
      ? Math.min(1, Math.max(0, volume))
      : DEFAULT_ALERT_SOUND_PREFERENCE.volume,
  };
}

export function readAlertSoundPreference(storage = browserWindow()?.localStorage) {
  if (!storage) return { ...DEFAULT_ALERT_SOUND_PREFERENCE };
  try {
    const value = storage.getItem(ALERT_SOUND_STORAGE_KEY);
    return normalizeAlertSoundPreference(value ? JSON.parse(value) : DEFAULT_ALERT_SOUND_PREFERENCE);
  } catch {
    return { ...DEFAULT_ALERT_SOUND_PREFERENCE };
  }
}

export function writeAlertSoundPreference(value, storage = browserWindow()?.localStorage) {
  const preference = normalizeAlertSoundPreference(value);
  try {
    storage?.setItem(ALERT_SOUND_STORAGE_KEY, JSON.stringify(preference));
  } catch {
    // A private/locked browser may reject localStorage; the current UI state still works.
  }
  const currentWindow = browserWindow();
  currentWindow?.dispatchEvent(new CustomEvent(ALERT_SOUND_CHANGE_EVENT, { detail: preference }));
  return preference;
}

function getAudioContext() {
  const currentWindow = browserWindow();
  if (!currentWindow) return null;
  const AudioContextClass = currentWindow.AudioContext || currentWindow.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioContext || audioContext.state === 'closed') audioContext = new AudioContextClass();
  return audioContext;
}

async function unlockAudio() {
  const context = getAudioContext();
  if (!context) return false;
  try {
    if (context.state === 'suspended') await context.resume();
    if (context.state !== 'running') return false;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, context.currentTime);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(context.currentTime);
    oscillator.stop(context.currentTime + 0.01);
    audioUnlocked = true;
    return true;
  } catch {
    return false;
  }
}

export function installAlertAudioUnlock() {
  const currentWindow = browserWindow();
  if (!currentWindow) return () => {};
  const unlock = () => {
    void unlockAudio().then((unlocked) => {
      if (!unlocked) return;
      ['pointerdown', 'touchstart', 'keydown'].forEach((eventName) => {
        currentWindow.removeEventListener(eventName, unlock, true);
      });
    });
  };
  ['pointerdown', 'touchstart', 'keydown'].forEach((eventName) => {
    currentWindow.addEventListener(eventName, unlock, { capture: true, passive: true });
  });
  return () => {
    ['pointerdown', 'touchstart', 'keydown'].forEach((eventName) => {
      currentWindow.removeEventListener(eventName, unlock, true);
    });
  };
}

function scheduleNote(context, destination, note, baseTime) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = baseTime + Math.max(0, Number(note.at) || 0);
  const duration = Math.max(0.04, Number(note.duration) || 0.12);
  const end = start + duration;
  oscillator.type = note.type || 'sine';
  oscillator.frequency.setValueAtTime(Number(note.frequency) || 880, start);
  if (Number.isFinite(Number(note.frequencyEnd))) {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, Number(note.frequencyEnd)), end);
  }
  const peak = Math.min(0.2, Math.max(0.01, Number(note.gain) || 0.1));
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.018, duration / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  oscillator.connect(gain);
  gain.connect(destination);
  oscillator.start(start);
  oscillator.stop(end + 0.02);
}

export async function playAlertSoundPreset(soundId, volume = DEFAULT_ALERT_SOUND_PREFERENCE.volume) {
  const context = getAudioContext();
  if (!context) return false;
  if (!audioUnlocked || context.state !== 'running') {
    const unlocked = await unlockAudio();
    if (!unlocked) return false;
  }
  const preset = ALERT_SOUND_PRESETS.find((item) => item.id === soundId) || ALERT_SOUND_PRESETS[0];
  const master = context.createGain();
  const safeVolume = Math.min(1, Math.max(0, Number(volume) || 0));
  master.gain.setValueAtTime(safeVolume * 0.55, context.currentTime);
  master.connect(context.destination);
  const baseTime = context.currentTime + 0.015;
  preset.notes.forEach((note) => scheduleNote(context, master, note, baseTime));
  const durationMs = Math.ceil((Math.max(
    ...preset.notes.map((note) => (Number(note.at) || 0) + (Number(note.duration) || 0.12)),
  ) + 0.12) * 1000);
  browserWindow()?.setTimeout(() => {
    try {
      master.disconnect();
    } catch {
      // The browser may already have collected/disconnected the completed graph.
    }
  }, durationMs);
  return true;
}

export function alertSoundEventKey(alert = {}) {
  const source = String(alert.source || alert.kind || 'ALERT').trim().toUpperCase();
  const eventType = String(alert.eventType || alert.type || alert.kicker || 'UPDATE').trim().toUpperCase();
  const stableId = alert.eventId
    || alert.alertId
    || alert.id
    || alert.dispatchId
    || alert.commandId
    || alert.missionFireEventId
    || alert.missionId
    || alert.cffId
    || alert.cffNumber
    || alert.targetNumber;
  if (!stableId) return '';
  const revision = Number(alert.revision || alert.version || alert.shotNumber || 1) || 1;
  return [source, eventType, String(stableId), revision].join(':');
}

export async function playAlertSoundOnce(alert, preference = readAlertSoundPreference()) {
  const normalized = normalizeAlertSoundPreference(preference);
  if (!normalized.enabled || normalized.volume <= 0) return false;
  const key = alertSoundEventKey(alert);
  if (!key || playedAlertKeys.has(key) || pendingAlertKeys.has(key)) return false;
  pendingAlertKeys.add(key);
  try {
    const played = await playAlertSoundPreset(normalized.soundId, normalized.volume);
    if (played) playedAlertKeys.add(key);
    return played;
  } finally {
    pendingAlertKeys.delete(key);
  }
}

export function resetAlertSoundDedupeForTests() {
  playedAlertKeys.clear();
  pendingAlertKeys.clear();
}
