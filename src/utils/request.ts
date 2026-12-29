import axios from "axios";
import config from "../../config";
import { appVersion } from "./appVersion";
import { deviceModel, deviceOs } from "./deviceInfo";
import { isAppVersionObsolete, isSessionRejected, notifySessionRejected } from "./session";
import { cleanUrl, logActivity } from "./activityLog";

/**
 * A request without answer must end: with no limit, a connection stalled by a weak network kept
 * the synchronisation waiting for good (nothing sent, lists late), even after a new login.
 */
export const REQUEST_TIMEOUT_MS = 30 * 1000;
/** Files (photos, recordings) on a slow network. */
export const UPLOAD_TIMEOUT_MS = 2 * 60 * 1000;

export const client = axios.create({ baseURL: config.API_AUTH_BASE_URL, timeout: REQUEST_TIMEOUT_MS });

// Activity log (test versions): each request with its answer or why there was none
client.interceptors.request.use((options: any) => {
  options.metadata = { startedAt: Date.now() };
  // Always the answer of the server: the HTTP cache of the phone (OkHttp) served old lists and
  // histories in a few milliseconds without asking it (new issues and steps missing, even after
  // a new login)
  options.headers = options.headers ?? {};
  options.headers['Cache-Control'] = 'no-cache';
  options.headers['Pragma'] = 'no-cache';
  return options;
});
function requestDetails(options: any) {
  return {
    duration_ms: options?.metadata?.startedAt ? Date.now() - options.metadata.startedAt : undefined,
    timeout_ms: options?.timeout,
  };
}
function requestLabel(options: any) {
  return `${String(options?.method ?? 'get').toUpperCase()} ${cleanUrl(options?.url, options?.params)}`;
}
client.interceptors.response.use(
  (response: any) => {
    const size = typeof response?.data === 'string' ? response.data.length : JSON.stringify(response?.data ?? '').length;
    logActivity('http', `${requestLabel(response?.config)} ${response?.status}`, { ...requestDetails(response?.config), size });
    return response;
  },
  (error: any) => {
    const options = error?.config;
    if (error?.response) {
      const data = error.response.data;
      logActivity('http', `${requestLabel(options)} ${error.response.status}`, {
        ...requestDetails(options),
        // Field names only (never their values)
        fields: data && typeof data === 'object' ? Object.keys(data.errors && typeof data.errors === 'object' ? data.errors : data).join(',') : undefined,
      });
    } else {
      const why = error?.code === 'ECONNABORTED' || /timeout/i.test(error?.message ?? '') ? 'TIMEOUT' : 'NO ANSWER';
      logActivity('http', `${requestLabel(options)} ${why}`, { ...requestDetails(options), error: error?.message });
    }
    return Promise.reject(error);
  }
);

const request = ({ ...options }) => {
  client.defaults.headers.common["App-Version"] = appVersion;
  client.defaults.headers.common["Device-Os"] = deviceOs();
  const model = deviceModel();
  if (model) client.defaults.headers.common["Device-Model"] = model;
  const onSuccess = (response) => response;
  const onError = (error) => {

    if (error.response) {
      // Account deactivated or token deleted: let the app show the blocking screen
      // (or app version refused by the server: the screen then asks to update)
      if (isSessionRejected(error.response.status, error.config)) {
        notifySessionRejected({ obsolete: isAppVersionObsolete(error.response.data) });
      }
      // The request was made and the server responded with a status code
      // that falls out of the range of 2xx
      // console.log(error.response.data);
      // console.log(error.response.status);
      // console.log(error.response.headers);
      return Promise.reject({
        message: `${error.status ?? ''} http client response error: ${error.response.status}`,
        // keep status and body so callers can show the server explanation
        response: { status: error.response.status, data: error.response.data },
      });
      // Reject the promise to handle it in the calling code
    } else if (error.request) {
      // The request was made but no response was received
      // `error.request` is an instance of XMLHttpRequest in the browser and an instance of
      // http.ClientRequest in node.js
      // console.log('The request was made but no response was received - Error: ', error.request);
      // No answer (network, server not reached, time limit): a short reason, not the whole request
      return Promise.reject({ message: error.message || 'Network Error', code: error.code ?? null });
    } else {
      // Something happened in setting up the request that triggered an Error
      console.log('Error', error.message);
      return Promise.reject({ message: error.message });
    }
  };
  // The same reading asked again while it is on its way (several screens, the synchronisation):
  // one request to the server, its answer given to all
  const key = readingKey(options);
  if (key) {
    const current = readingsOnTheirWay.get(key);
    if (current) return current;
    const reading = client(options)
      .then(onSuccess)
      .catch(onError)
      .finally(() => readingsOnTheirWay.delete(key));
    readingsOnTheirWay.set(key, reading);
    return reading;
  }
  return client(options).then(onSuccess).catch(onError);
};

const readingsOnTheirWay = new Map<string, Promise<any>>();

/** Key of a reading (GET); null for what changes something (never merged). */
export function readingKey(options: any): string | null {
  const method = String(options?.method ?? 'get').toLowerCase();
  if (method !== 'get') return null;
  let params = '';
  const raw = options?.params;
  if (raw && typeof raw.toString === 'function' && typeof raw.forEach === 'function') params = raw.toString();
  else if (raw && typeof raw === 'object') params = JSON.stringify(raw);
  return `${options?.url ?? ''}?${params}`;
}



export default request;