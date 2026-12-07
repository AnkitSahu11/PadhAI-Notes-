const API_BASE_URL = import.meta.env.VITE_API_URL || '';

function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}
export class ApiError extends Error {
  constructor(message, status, code = 'API_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let refreshPromise = null;

async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(apiUrl('/api/auth/refresh'), {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiRequest(path, options = {}, { retryOnAuthError = true } = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...options.headers,
  };

 const response = await fetch(apiUrl(path), {
    ...options,
    headers,
    credentials: 'include',
  });

  if (
    response.status === 401 &&
    retryOnAuthError &&
    !path.startsWith('/api/auth/login') &&
    !path.startsWith('/api/auth/signup') &&
    !path.startsWith('/api/auth/refresh')
  ) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiRequest(path, options, { retryOnAuthError: false });
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const errPayload = data?.error;
    throw new ApiError(
      errPayload?.message || `Request failed (${response.status})`,
      response.status,
      errPayload?.code || 'API_ERROR',
      errPayload?.details || null
    );
  }

  return data;
}

function sendXhrUpload(path, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
   xhr.open('POST', apiUrl(path), true);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      let data = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
        return;
      }

      const errPayload = data?.error;
      reject(
        new ApiError(
          errPayload?.message || `Upload failed (${xhr.status})`,
          xhr.status,
          errPayload?.code || 'UPLOAD_ERROR',
          errPayload?.details || null
        )
      );
    };

    xhr.onerror = () => {
      reject(new ApiError('Network error while uploading file.', 0, 'NETWORK_ERROR'));
    };

    xhr.send(formData);
  });
}

export async function uploadWithProgress(path, formData, onProgress) {
  try {
    return await sendXhrUpload(path, formData, onProgress);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      const refreshed = await refreshSession();
      if (refreshed) {
        return sendXhrUpload(path, formData, onProgress);
      }
    }
    throw err;
  }
}

export async function streamSseRequest(
  path,
  body,
  { onUserMessage, onToken, onDone, onError, signal } = {},
  { retryOnAuthError = true } = {}
) {
 const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
    signal,
  });

  if (response.status === 401 && retryOnAuthError) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return streamSseRequest(
        path,
        body,
        { onUserMessage, onToken, onDone, onError, signal },
        { retryOnAuthError: false }
      );
    }
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await response.json() : null;
    const errPayload = data?.error;
    throw new ApiError(
      errPayload?.message || `Request failed (${response.status})`,
      response.status,
      errPayload?.code || 'STREAM_ERROR',
      errPayload?.details || null
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatchBlock = (block) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    let payload = null;
    try {
      payload = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }

    if (eventName === 'user_message') onUserMessage?.(payload);
    else if (eventName === 'token') onToken?.(payload?.delta || '');
    else if (eventName === 'done') onDone?.(payload);
    else if (eventName === 'error') onError?.(new Error(payload?.message || 'Streaming error'));
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        if (block.trim()) dispatchBlock(block);
      }
    }
    if (buffer.trim()) {
      dispatchBlock(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}
