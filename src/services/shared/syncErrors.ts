// What a failed request means for the synchronisation.

/** Identifier given by the server (a number); records created on the phone have a random text id. */
export function isServerId(id: unknown): boolean {
  return id != null && /^\d+$/.test(String(id));
}

function statusOf(error: any): number | null {
  const status = error?.response?.status;
  return typeof status === 'number' ? status : null;
}

/**
 * The server answered and refused (bad data, no right, issue closed...): sending the same thing
 * again would be refused again. Network problems, server errors, an expired session (handled by
 * its own screen) or too many requests are worth another try.
 */
export function isRefusedByServer(error: any): boolean {
  const status = statusOf(error);
  return status != null && status >= 400 && status < 500 && ![401, 408, 429].includes(status);
}

function firstText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = firstText(item);
      if (text) return text;
    }
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) {
      const text = firstText(item);
      if (text) return text;
    }
  }
  return null;
}

/** The field the server complains about first (validation errors), null otherwise. */
export function refusedField(error: any): string | null {
  const data = error?.response?.data;
  if (!data || typeof data !== 'object') return null;
  const errors = data.errors && typeof data.errors === 'object' ? data.errors : data;
  const field = Object.keys(errors).find((key) => !['message', 'detail', 'non_field_errors'].includes(key));
  return field ?? null;
}

/** The explanation given by the server, for the person using the phone. */
export function refusalMessage(error: any): string {
  const data = error?.response?.data;
  if (data && typeof data === 'object') {
    const detail = firstText(data.detail) ?? firstText(data.errors) ?? firstText(
      Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'message'))
    ) ?? firstText(data.message);
    if (detail) return detail;
  }
  if (typeof data === 'string' && data.length < 200) return data;
  const status = statusOf(error);
  return status ? `HTTP ${status}` : String(error?.message ?? error ?? '');
}
