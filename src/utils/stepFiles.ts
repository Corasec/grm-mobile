/**
 * Files linked to their step. The app gives each step an identifier when it is entered (even
 * offline); the files of the step carry it. The server links them whatever their order of
 * synchronisation, and sends back the step of each file (``step_id``).
 */

/** New step identifier (UUID v4). */
export function newStepClientId(random: (bytes: Uint8Array) => Uint8Array = defaultRandom): string {
  const b = random(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function defaultRandom(bytes: Uint8Array): Uint8Array {
  // react-native-get-random-values provides crypto.getRandomValues (imported in index.js)
  return (globalThis as any).crypto.getRandomValues(bytes);
}

type StepLike = { id?: string | number | null; client_id?: string | null };
type FileLike = { step_id?: string | number | null; step_client_id?: string | null; deleted_date?: any };

/** Files of ``step``: same step identifier, or linked by the server to the step id. */
export function filesOfStep<T extends FileLike>(step: StepLike, files: T[] | null | undefined): T[] {
  if (!files?.length) return [];
  return files.filter((file) => {
    if (file.deleted_date) return false;
    if (step.client_id && file.step_client_id && file.step_client_id === step.client_id) return true;
    return file.step_id != null && file.step_id !== '' && step.id != null && String(file.step_id) === String(step.id);
  });
}

const AUDIO = /\.(mp3|wav|m4a|aac|ogg|oga|flac|amr|3gp)(\?.*)?$/i;

export function isAudioFile(file: { is_audio?: boolean; file?: string; local_url?: string; file_name?: string }): boolean {
  if (file.is_audio) return true;
  return [file.file, file.local_url, file.file_name].some((name) => typeof name === 'string' && AUDIO.test(name));
}

/** Moment sent to the server: ISO string from an epoch (ms) or an ISO string; null when unknown. */
export function toIsoMoment(value: number | string | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null;
  const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
