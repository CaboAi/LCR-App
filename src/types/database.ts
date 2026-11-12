import type {
  Database as GeneratedDatabase,
  Json as GeneratedJson,
} from "./database.generated";

type GeneratedTables = GeneratedDatabase["public"]["Tables"];

export type Json = GeneratedJson;
export type UserRole = GeneratedDatabase["public"]["Enums"]["user_role"];
export type PropertyStatus =
  GeneratedDatabase["public"]["Enums"]["property_status"];
export type LeaseStatus =
  | "pending"
  | "sent_for_signature"
  | "signed"
  | "active"
  | "completed"
  | "cancelled";
export type LeadStatus = Extract<
  GeneratedDatabase["public"]["Enums"]["lead_status"],
  "Interested" | "Contacted" | "Viewing Scheduled" | "Lease Sent"
>;
export type RatingCategory =
  GeneratedDatabase["public"]["Enums"]["rating_category"];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: GeneratedTables["profiles"]["Relationships"];
      };
      profile_accounts: {
        Row: ProfileAccount;
        Insert: ProfileAccountInsert;
        Update: ProfileAccountUpdate;
        Relationships: GeneratedTables["profile_accounts"]["Relationships"];
      };
      properties: {
        Row: Property;
        Insert: PropertyInsert;
        Update: PropertyUpdate;
        Relationships: GeneratedTables["properties"]["Relationships"];
      };
      leases: {
        Row: Lease;
        Insert: LeaseInsert;
        Update: LeaseUpdate;
        Relationships: GeneratedTables["leases"]["Relationships"];
      };
      leads: {
        Row: Lead;
        Insert: LeadInsert;
        Update: LeadUpdate;
        Relationships: GeneratedTables["leads"]["Relationships"];
      };
      messages: {
        Row: Message;
        Insert: MessageInsert;
        Update: MessageUpdate;
        Relationships: GeneratedTables["messages"]["Relationships"];
      };
      notifications: {
        Row: Notification;
        Insert: never;
        Update: NotificationUpdate;
        Relationships: GeneratedTables["notifications"]["Relationships"];
      };
      commissions: {
        Row: Commission;
        Insert: never;
        Update: never;
        Relationships: GeneratedTables["commissions"]["Relationships"];
      };
      ratings: {
        Row: Rating;
        Insert: RatingInsert;
        Update: RatingUpdate;
        Relationships: GeneratedTables["ratings"]["Relationships"];
      };
      audit_logs: {
        Row: AuditLog;
        Insert: AuditLogInsert;
        Update: AuditLogUpdate;
        Relationships: GeneratedTables["audit_logs"]["Relationships"];
      };
      api_usage: {
        Row: ApiUsage;
        Insert: ApiUsageInsert;
        Update: ApiUsageUpdate;
        Relationships: GeneratedTables["api_usage"]["Relationships"];
      };
      saved_properties: {
        Row: SavedProperty;
        Insert: SavedPropertyInsert;
        Update: SavedPropertyUpdate;
        Relationships: GeneratedTables["saved_properties"]["Relationships"];
      };
    };
    Views: {
      [_: string]: never;
    };
    Functions: {
      update_my_profile: {
        Args: {
          p_profile_id: string;
          p_first_name: string | null;
          p_last_name: string | null;
          p_phone_number: string | null;
          p_bio: string | null;
        };
        Returns: string;
      };
      finalize_lease_signature: GeneratedDatabase["public"]["Functions"]["finalize_lease_signature"];
    };
    Enums: {
      user_role: UserRole;
      property_status: PropertyStatus;
      lead_status: GeneratedDatabase["public"]["Enums"]["lead_status"];
      rating_category: RatingCategory;
    };
    CompositeTypes: {
      [_: string]: never;
    };
  };
};

export type Profile = GeneratedTables["profiles"]["Row"];

export type ProfileAccount = GeneratedTables["profile_accounts"]["Row"];

/** Only use for the signed-in account's own screen, never a counterparty. */
export type AccountProfile = Profile & ProfileAccount;

export type ProfileInsert = GeneratedTables["profiles"]["Insert"];
export type ProfileUpdate = Partial<Pick<Profile, "bio" | "avatar_url">>;
export type ProfileAccountInsert =
  GeneratedTables["profile_accounts"]["Insert"];
export type ProfileAccountUpdate = Partial<
  Pick<ProfileAccount, "role" | "first_name" | "last_name" | "phone_number">
>;

export type Property = GeneratedTables["properties"]["Row"];
export type PropertyInsert = GeneratedTables["properties"]["Insert"];
export type PropertyUpdate = Pick<
  GeneratedTables["properties"]["Update"],
  | "address"
  | "city"
  | "latitude"
  | "longitude"
  | "property_type"
  | "bedrooms"
  | "bathrooms"
  | "monthly_rent_mxn"
  | "status"
  | "description"
  | "house_rules"
  | "amenities"
  | "photos"
  | "available_from"
  | "updated_at"
>;

export type Lease = GeneratedTables["leases"]["Row"];

type LeaseWritableField =
  | "id"
  | "property_id"
  | "renter_id"
  | "start_date"
  | "end_date"
  | "status"
  | "monthly_rent"
  | "envelope_id"
  | "signature_url"
  | "document_url"
  | "signed_at"
  | "created_at"
  | "updated_at";

export type LeaseInsert = Pick<
  GeneratedTables["leases"]["Insert"],
  LeaseWritableField
>;
export type LeaseUpdate = Pick<
  GeneratedTables["leases"]["Update"],
  LeaseWritableField
>;

export type Lead = GeneratedTables["leads"]["Row"];
export type LeadInsert = Omit<GeneratedTables["leads"]["Insert"], "status"> & {
  status?: LeadStatus;
};
export type LeadUpdate = Omit<GeneratedTables["leads"]["Update"], "status"> & {
  status?: LeadStatus;
};

export type Message = GeneratedTables["messages"]["Row"];
export type MessageInsert = GeneratedTables["messages"]["Insert"];
export type MessageUpdate = GeneratedTables["messages"]["Update"];

// Canonical event slug. Server emits the slug + structured `params`; the client
// renders localized copy via `notifications.types.<type>.title/.body`. Listed
// values are the known events; `(string & {})` keeps autocomplete while allowing
// forward-compatible / legacy slugs.
export type NotificationType =
  | "new_lead"
  | "lead_status_update"
  | "lease_sent"
  | "new_message"
  | (string & {});

export type Notification = GeneratedTables["notifications"]["Row"];
export type NotificationInsert = GeneratedTables["notifications"]["Insert"];
export type NotificationUpdate = Pick<
  GeneratedTables["notifications"]["Update"],
  "is_read"
>;

export type Commission = GeneratedTables["commissions"]["Row"];
export type CommissionInsert = GeneratedTables["commissions"]["Insert"];
export type CommissionUpdate = GeneratedTables["commissions"]["Update"];

export type Rating = GeneratedTables["ratings"]["Row"];
export type RatingInsert = GeneratedTables["ratings"]["Insert"];
export type RatingUpdate = GeneratedTables["ratings"]["Update"];

export type AuditLog = GeneratedTables["audit_logs"]["Row"];
export type AuditLogInsert = GeneratedTables["audit_logs"]["Insert"];
export type AuditLogUpdate = GeneratedTables["audit_logs"]["Update"];

export type ApiUsage = GeneratedTables["api_usage"]["Row"];
export type ApiUsageInsert = GeneratedTables["api_usage"]["Insert"];
export type ApiUsageUpdate = GeneratedTables["api_usage"]["Update"];

export type SavedProperty = GeneratedTables["saved_properties"]["Row"];
export type SavedPropertyInsert = GeneratedTables["saved_properties"]["Insert"];
export type SavedPropertyUpdate = GeneratedTables["saved_properties"]["Update"];
