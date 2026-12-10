import { Injectable, inject } from "@angular/core";
import {
  getSupabaseClient,
  SupabaseConfigurationError,
} from "@viajes/supabase-adapter";
import { AuthService } from "./auth.service";
import { operationWindow } from "../utils/operation-window";

const listLimit = 8;

export interface InboxArrival {
  reference: string;
  contact_name: string;
  check_in: string;
  check_out: string;
}
export interface InboxQuote {
  expires_at: string;
  request: { reference: string; contact_name: string };
}
interface InboxGroup<T> {
  rows: T[];
  count: number;
}

export interface OperatorInbox {
  today: InboxGroup<InboxArrival>;
  upcoming: InboxGroup<InboxArrival>;
  expiring: InboxGroup<InboxQuote>;
  expired: InboxGroup<InboxQuote>;
}

@Injectable({ providedIn: "root" })
export class OperatorInboxRepository {
  private readonly auth = inject(AuthService);

  async list(date: Date): Promise<OperatorInbox> {
    const client = getSupabaseClient();
    if (!client) throw new SupabaseConfigurationError();
    const tenantId = this.auth.profile()?.tenantId;
    if (!tenantId) throw new Error("not_authorized");

    const window = operationWindow(date);
    const arrivals = () =>
      client
        .from("quote_requests")
        .select("reference,contact_name,check_in,check_out", { count: "exact" })
        .eq("tenant_id", tenantId)
        .eq("status", "confirmed")
        .order("check_in")
        .order("reference")
        .limit(listLimit);
    const quotes = () =>
      client
        .from("quotes")
        .select(
          "expires_at,request:quote_requests!inner(reference,contact_name)",
          { count: "exact" },
        )
        .eq("request.tenant_id", tenantId)
        .eq("request.status", "quoted")
        .limit(listLimit);
    const [today, upcoming, expiring, expired] = await Promise.all([
      arrivals().eq("check_in", window.today),
      arrivals().gt("check_in", window.today),
      quotes()
        .gt("expires_at", window.now)
        .lte("expires_at", window.quoteCutoff)
        .order("expires_at")
        .order("quote_request_id")
        .overrideTypes<InboxQuote[], { merge: false }>(),
      quotes()
        .lte("expires_at", window.now)
        .order("expires_at", { ascending: false })
        .order("quote_request_id")
        .overrideTypes<InboxQuote[], { merge: false }>(),
    ]);
    return {
      today: this.group(today),
      upcoming: this.group(upcoming),
      expiring: this.group(expiring),
      expired: this.group(expired),
    };
  }

  private group<T>(result: {
    data: T[] | null;
    error: unknown;
    count: number | null;
  }): InboxGroup<T> {
    if (result.error) throw result.error;
    return { rows: result.data ?? [], count: result.count ?? 0 };
  }
}
