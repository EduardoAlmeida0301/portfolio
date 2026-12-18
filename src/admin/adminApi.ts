import type { ContentEnvelope, SiteContent } from "@shared/content";
import { apiRequest } from "@/lib/api";

export interface SessionState {
  authenticated: boolean;
  email?: string;
}

export interface HistoryVersion {
  id: number;
  revision: number;
  saved_at: string;
  saved_by: string | null;
}

export const adminApi = {
  session: () => apiRequest<SessionState>("/api/auth/session"),
  login: (email: string, password: string) =>
    apiRequest<SessionState>("/api/auth/login", { method: "POST", json: { email, password } }),
  logout: () => apiRequest<void>("/api/auth/logout", { method: "POST" }),

  loadContent: () => apiRequest<ContentEnvelope>("/api/admin/content"),
  saveContent: (baseRevision: number, content: SiteContent) =>
    apiRequest<ContentEnvelope>("/api/admin/content", { method: "PUT", json: { baseRevision, content } }),

  historyVersion: (id: number) =>
    apiRequest<{ version: HistoryVersion & { content: unknown } }>(`/api/admin/history?id=${id}`),
  history: () => apiRequest<{ versions: HistoryVersion[] }>("/api/admin/history"),
  deleteVersion: (historyId: number) => apiRequest<{ deleted: number }>("/api/admin/history", { method: "DELETE", json: { historyId } }),
  restore: (historyId: number, baseRevision: number) =>
    apiRequest<ContentEnvelope>("/api/admin/history", { method: "POST", json: { historyId, baseRevision } }),

  upload: (file: File) =>
    apiRequest<{ url: string; contentType: string; size: number }>("/api/admin/upload", {
      method: "POST",
      body: file,
      headers: { "Content-Type": "application/octet-stream" },
    }),
};

export const MAX_UPLOAD_MB = 4;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
