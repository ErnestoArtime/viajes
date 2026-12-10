import { Injectable, inject } from "@angular/core";
import {
  getSupabaseClient,
  SupabaseConfigurationError,
} from "@viajes/supabase-adapter";
import { AuthService } from "./auth.service";

export type QuoteRequestStatus =
  | "submitted"
  | "reviewing"
  | "quoted"
  | "accepted"
  | "confirmed"
  | "completed"
  | "rejected"
  | "cancelled";
export const requestStatusLabels: Record<QuoteRequestStatus, string> = {
  submitted: "Enviada",
  reviewing: "En revisión",
  quoted: "Cotizada",
  accepted: "Aceptada",
  confirmed: "Confirmada",
  completed: "Completada",
  rejected: "Rechazada",
  cancelled: "Cancelada",
};
export interface RequestQuote {
  id: string;
  amount: number;
  currency: string;
  expires_at: string;
  conditions: string | null;
  deposit_amount: number;
}
export interface OperatorQuoteRequest {
  id: string;
  reference: string;
  status: QuoteRequestStatus;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: number;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  notes: string | null;
  createdAt: string;
  agencyName: string;
  agencyEmail: string;
  agencyPhone: string | null;
  quote: RequestQuote | null;
  items: Array<{
    listing_id: string;
    listing_name: string | null;
    quantity: number;
  }>;
  events: Array<{
    id: number;
    from_status: string | null;
    to_status: QuoteRequestStatus;
    note: string | null;
    created_at: string;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    currency: string;
    method: string;
    reference: string;
    created_at: string;
  }>;
  revisions: Array<{
    id: number;
    terms: {
      amount: number;
      currency: string;
      expiresAt: string;
      conditions: string;
      deposit: number;
    };
    created_at: string;
  }>;
}
export interface CreateQuoteDraft {
  amount: number;
  currency: "USD" | "CUP" | "EUR";
  expiresAt: string;
  conditions?: string;
  deposit: number;
  commission: number;
}
@Injectable({ providedIn: "root" })
export class OperatorRequestsRepository {
  private readonly client = getSupabaseClient();
  private readonly auth = inject(AuthService);
  async list(
    traveler = false,
    page = 0,
    status = "all",
    search = "",
  ): Promise<{ items: OperatorQuoteRequest[]; count: number }> {
    if (!this.client) throw new SupabaseConfigurationError();
    const profile = this.auth.profile();
    if (!profile || (!traveler && !profile.tenantId))
      throw new Error("not_authorized");
    let query = this.client
      .from("quote_requests")
      .select(
        "id,reference,status,check_in,check_out,adults,children,rooms,contact_name,contact_email,contact_phone,notes,created_at,agency_name,agency_email,agency_phone,quotes(id,amount,currency,expires_at,conditions,deposit_amount),quote_request_items(listing_id,listing_name,quantity),reservation_events(id,from_status,to_status,note,created_at),payment_records(id,amount,currency,method,reference,created_at),quote_revisions(id,terms,created_at)",
        { count: "exact" },
      );
    query = traveler
      ? query.eq("traveler_id", profile.id)
      : query.eq("tenant_id", profile.tenantId);
    if (status !== "all") query = query.eq("status", status);
    if (search.trim())
      query = query.ilike(
        "reference",
        `%${search.trim().replace(/[%_]/g, "")}%`,
      );
    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(page * 25, page * 25 + 24);
    if (error) throw error;
    return {
      count: count ?? 0,
      items: (data ?? []).map((request) => ({
        id: request.id,
        reference: request.reference,
        status: request.status as QuoteRequestStatus,
        checkIn: request.check_in,
        checkOut: request.check_out,
        adults: request.adults,
        children: request.children,
        rooms: request.rooms,
        contactName: request.contact_name,
        contactEmail: request.contact_email,
        contactPhone: request.contact_phone,
        notes: request.notes,
        createdAt: request.created_at,
        agencyName: request.agency_name,
        agencyEmail: request.agency_email,
        agencyPhone: request.agency_phone,
        quote: (Array.isArray(request.quotes)
          ? request.quotes[0]
          : request.quotes) as RequestQuote | null,
        items: request.quote_request_items,
        events: request.reservation_events,
        payments: request.payment_records,
        revisions: request.quote_revisions,
      })),
    };
  }
  async transition(
    id: string,
    status: QuoteRequestStatus,
    note?: string,
  ): Promise<void> {
    if (!this.client) throw new SupabaseConfigurationError();
    const { error } = await this.client.rpc("transition_quote_request", {
      p_quote_request_id: id,
      p_to_status: status,
      p_note: note ?? null,
    });
    if (error) throw error;
  }
  async createQuote(id: string, draft: CreateQuoteDraft): Promise<void> {
    if (!this.client) throw new SupabaseConfigurationError();
    const { error } = await this.client.rpc("create_priced_quote", {
      p_request: id,
      p_amount: draft.amount,
      p_currency: draft.currency,
      p_expires: draft.expiresAt,
      p_conditions: draft.conditions ?? null,
      p_deposit: draft.deposit,
      p_commission: draft.commission,
    });
    if (error) throw error;
  }
  async recordPayment(
    id: string,
    amount: number,
    method: string,
    reference: string,
  ): Promise<void> {
    const { error } = await this.client!.rpc("record_payment", {
      p_request: id,
      p_amount: amount,
      p_method: method,
      p_reference: reference,
    });
    if (error) throw error;
  }
  async reopenQuote(id: string): Promise<void> {
    const { error } = await this.client!.rpc("reopen_quote", { p_request: id });
    if (error) throw error;
  }
}
