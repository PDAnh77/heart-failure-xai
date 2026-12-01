import axios from "axios";

let accessToken: string | null = null; // Token lưu trong bộ nhớ (mất khi reload)
let refreshPromise: Promise<string> | null = null; // Promise dùng chung để tránh gọi /auth/refresh trùng lặp
let onAuthFailure: (() => void) | null = null; // Callback khi auth thất bại

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const setOnAuthFailure = (callback: (() => void) | null) => {
  onAuthFailure = callback;
};

export const getAccessToken = () => accessToken;

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

/**
 * Làm mới Access Token thông qua cookie refresh_token.
 * Gộp chung các yêu cầu gọi đồng thời vào một Promise duy nhất và tự động
 * thử lại khi backend trả về 409 (Refresh in progress) để tránh bị đăng xuất nhầm.
 */
export const refreshAccessToken = async (): Promise<string> => {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const retryDelays = [250, 500, 1000];

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        const res = await axios.post(
          "/api/auth/refresh",
          {},
          { withCredentials: true },
        );
        const newAccessToken: string = res.data.access_token;
        setAccessToken(newAccessToken);
        return newAccessToken;
      } catch (error: any) {
        const status = error?.response?.status;
        // Backend trả 409 khi refresh token vừa được xoay vòng trong 20s gần nhất
        if (status === 409 && attempt < retryDelays.length) {
          await sleep(retryDelays[attempt]);
          continue;
        }
        throw error;
      }
    }

    throw new Error("Unable to refresh access token");
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
};

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

// Tự động gắn Access Token vào mỗi request
api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Xử lý khi Access Token hết hạn hoặc chưa có (401/403)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      originalRequest &&
      (error.response?.status === 401 || error.response?.status === 403) &&
      !originalRequest._retry
    ) {
      originalRequest._retry = true;

      try {
        const newAccessToken = await refreshAccessToken();
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError: any) {
        setAccessToken(null);
        // Chỉ báo mất phiên đăng nhập khi refresh thực sự bị từ chối xác thực
        const refreshStatus = refreshError?.response?.status;
        if (onAuthFailure && (refreshStatus === 401 || refreshStatus === 403)) {
          onAuthFailure();
        }
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  },
);
