export type Category = "account" | "product" | "marketplace" | "payment" | "commission" | "platform_announcement";
export type Notice = {
  id: string;
  title: string;
  message: string;
  category: Category;
  created_at: string;
  is_read: boolean;
  read_at: string | null;
};
type History = { notifications: Notice[]; page: number; limit: number };
type Receipt = { id: string; is_read: true; read_at: string };

export const pageSize = 20;

export function notificationApi(token: string, signal: AbortSignal) {
  const origin = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
  async function request<T>(path: string, method = "GET"): Promise<T> {
    if (!origin) throw Error("CONFIG");
    const result = await fetch(origin + "/api/notifications" + path, {
      method,
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
    });
    if (!result.ok) throw Error(result.status === 401 ? "AUTH_REQUIRED" : "UNAVAILABLE");
    return result.json();
  }
  return {
    history: (page: number) => request<History>(`?page=${page}&limit=${pageSize}`),
    count: () => request<{ unread_count: number }>("/unread-count"),
    read: (id: string) => request<Receipt>("/" + encodeURIComponent(id) + "/read", "PATCH"),
    readAll: () => request<{ updated: number }>("/read-all", "PATCH"),
  };
}
