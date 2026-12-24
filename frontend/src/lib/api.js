const API_BASE = import.meta.env.VITE_API_URL || "/api";

const ACCESS_KEY = "connectx_access_token";
const REFRESH_KEY = "connectx_refresh_token";
const USER_KEY = "connectx_user";

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(user, tokens) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  if (tokens?.access) localStorage.setItem(ACCESS_KEY, tokens.access);
  if (tokens?.refresh) localStorage.setItem(REFRESH_KEY, tokens.refresh);
}

export function updateStoredUser(user) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

export function resolveWsUrl(token) {
  if (import.meta.env.VITE_WS_URL) {
    return `${import.meta.env.VITE_WS_URL}/connectx/?token=${encodeURIComponent(token)}`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/connectx/?token=${encodeURIComponent(token)}`;
}

async function tryRefresh() {
  const refresh = getRefreshToken();
  if (!refresh) return null;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.access) {
      localStorage.setItem(ACCESS_KEY, data.access);
      return data.access;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiFetch(path, options = {}, retry = true) {
  const token = getAccessToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && retry && getRefreshToken()) {
    const newAccess = await tryRefresh();
    if (newAccess) {
      return apiFetch(path, options, false);
    }
    clearSession();
    window.dispatchEvent(new CustomEvent("connectx:unauthorized"));
  }

  let data = null;
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await res.json();
  }

  if (!res.ok) {
    const message =
      data?.detail ||
      (data && typeof data === "object"
        ? Object.values(data).flat().join(" ")
        : null) ||
      `Request failed (${res.status})`;
    const error = new Error(message);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  sendOTP: (phone) =>
    apiFetch("/auth/otp/send/", {
      method: "POST",
      body: JSON.stringify({ phone }),
    }),
  verifyOTP: (phone, otp) =>
    apiFetch("/auth/otp/verify/", {
      method: "POST",
      body: JSON.stringify({ phone, otp }),
    }),
  register: (payload) =>
    apiFetch("/auth/register/", {
      method: "POST",
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  login: (phone, password) =>
    apiFetch("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ phone, password }),
    }),
  me: () => apiFetch("/auth/me/"),
  updateProfile: (formData) =>
    apiFetch("/auth/me/", {
      method: "PATCH",
      body: formData,
    }),
  changePassword: (oldPassword, newPassword) =>
    apiFetch("/auth/change-password/", {
      method: "POST",
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    }),
  deleteAccount: (password) =>
    apiFetch("/auth/me/", {
      method: "DELETE",
      body: JSON.stringify({ password }),
    }),
  searchUsers: (q = "") => apiFetch(`/users/?q=${encodeURIComponent(q)}`),
  getContacts: (q = "") => apiFetch(`/contacts/?q=${encodeURIComponent(q)}`),
  saveContact: (phone, nickname = "") =>
    apiFetch("/contacts/", {
      method: "POST",
      body: JSON.stringify({ phone, nickname }),
    }),
  updateContact: (userId, nickname) =>
    apiFetch(`/contacts/${userId}/`, {
      method: "PATCH",
      body: JSON.stringify({ nickname }),
    }),
  removeContact: (userId) =>
    apiFetch(`/contacts/${userId}/`, {
      method: "DELETE",
    }),
  getConversations: () => apiFetch("/conversations/"),
  startConversation: (payload) =>
    apiFetch("/conversations/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getConversation: (convId) => apiFetch(`/conversations/${convId}/`),
  deleteConversation: (convId) =>
    apiFetch(`/conversations/${convId}/`, {
      method: "DELETE",
    }),
  createGroup: (formData) =>
    apiFetch("/conversations/group/", {
      method: "POST",
      body: formData,
    }),
  updateGroup: (convId, formData) =>
    apiFetch(`/conversations/${convId}/`, {
      method: "PATCH",
      body: formData,
    }),
  addGroupMembers: (convId, userIds) =>
    apiFetch(`/conversations/${convId}/members/`, {
      method: "POST",
      body: JSON.stringify({ user_ids: userIds }),
    }),
  removeGroupMember: (convId, userId) =>
    apiFetch(`/conversations/${convId}/members/${userId}/`, {
      method: "DELETE",
    }),
  getMessages: (convId, q = "") =>
    apiFetch(`/conversations/${convId}/messages/${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  clearConversation: (convId) =>
    apiFetch(`/conversations/${convId}/clear/`, {
      method: "DELETE",
    }),
  sendMediaMessage: (convId, formData) =>
    apiFetch(`/conversations/${convId}/messages/`, {
      method: "POST",
      body: formData,
    }),
  editMessage: (messageId, content) =>
    apiFetch(`/messages/${messageId}/`, {
      method: "PATCH",
      body: JSON.stringify({ content }),
    }),
  deleteMessage: (messageId) =>
    apiFetch(`/messages/${messageId}/`, {
      method: "DELETE",
    }),
  deleteForMe: (messageId) =>
    apiFetch(`/messages/${messageId}/delete-for-me/`, {
      method: "POST",
    }),
  toggleStarMessage: (messageId) =>
    apiFetch(`/messages/${messageId}/star/`, {
      method: "POST",
    }),
  togglePinMessage: (messageId) =>
    apiFetch(`/messages/${messageId}/pin/`, {
      method: "POST",
    }),
  forwardMessage: (messageId, conversationIds) =>
    apiFetch(`/messages/${messageId}/forward/`, {
      method: "POST",
      body: JSON.stringify({ conversation_ids: conversationIds }),
    }),
  translateMessage: (messageId, targetLang = "en") =>
    apiFetch(`/messages/${messageId}/translate/`, {
      method: "POST",
      body: JSON.stringify({ target_lang: targetLang }),
    }),
  getStarredMessages: () => apiFetch("/messages/starred/"),
  getStatuses: () => apiFetch("/statuses/"),
  createStatus: (formData) =>
    apiFetch("/statuses/", {
      method: "POST",
      body: formData,
    }),
  deleteStatus: (statusId) =>
    apiFetch(`/statuses/${statusId}/`, {
      method: "DELETE",
    }),
  markStatusViewed: (statusId) =>
    apiFetch(`/statuses/${statusId}/view/`, {
      method: "POST",
    }),
  reactMessage: (messageId, emoji) =>
    apiFetch(`/messages/${messageId}/react/`, {
      method: "POST",
      body: JSON.stringify({ emoji }),
    }),
  getCalls: () => apiFetch("/calls/"),
  deleteCall: (callId) =>
    apiFetch(`/calls/${callId}/`, {
      method: "DELETE",
    }),
  clearCalls: () =>
    apiFetch("/calls/clear/", {
      method: "DELETE",
    }),
  getBlocked: () => apiFetch("/blocked/"),
  blockUser: (userId) =>
    apiFetch("/blocked/", {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    }),
  unblockUser: (userId) =>
    apiFetch(`/blocked/${userId}/`, {
      method: "DELETE",
    }),
};
