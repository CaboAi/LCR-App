export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "renter" | "landlord" | "agent";
export type PropertyStatus = "active" | "rented" | "paused";
export type LeaseStatus =
  | "pending"
  | "sent_for_signature"
  | "signed"
  | "active"
  | "completed"
  | "cancelled";
export type LeadStatus =
  "Interested" | "Contacted" | "Viewing Scheduled" | "Lease Sent";
export type RatingCategory = "property" | "renter";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      profile_accounts: {
        Row: ProfileAccount;
        Insert: { id: string } & Partial<Omit<ProfileAccount, "id">>;
        Update: Partial<
          Pick<
            ProfileAccount,
            "role" | "first_name" | "last_name" | "phone_number"
          >
        >;
        Relationships: [
          {
            foreignKeyName: "profile_accounts_id_fkey";
            columns: ["id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      properties: {
        Row: Property;
        Insert: PropertyInsert;
        Update: PropertyUpdate;
        Relationships: [
          {
            foreignKeyName: "properties_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "properties_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      leases: {
        Row: Lease;
        Insert: LeaseInsert;
        Update: LeaseUpdate;
        Relationships: [
          {
            foreignKeyName: "leases_property_id_fkey";
            columns: ["property_id"];
            isOneToOne: false;
            referencedRelation: "properties";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leases_renter_id_fkey";
            columns: ["renter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      leads: {
        Row: Lead;
        Insert: LeadInsert;
        Update: LeadUpdate;
        Relationships: [
          {
            foreignKeyName: "leads_property_id_fkey";
            columns: ["property_id"];
            isOneToOne: false;
            referencedRelation: "properties";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_renter_id_fkey";
            columns: ["renter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: Message;
        Insert: MessageInsert;
        Update: MessageUpdate;
        Relationships: [
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: Notification;
        Insert: NotificationInsert;
        Update: NotificationUpdate;
        Relationships: [];
      };
      commissions: {
        Row: Commission;
        Insert: CommissionInsert;
        Update: CommissionUpdate;
        Relationships: [
          {
            foreignKeyName: "commissions_lease_id_fkey";
            columns: ["lease_id"];
            isOneToOne: false;
            referencedRelation: "leases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commissions_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ratings: {
        Row: Rating;
        Insert: RatingInsert;
        Update: RatingUpdate;
        Relationships: [
          {
            foreignKeyName: "ratings_rater_id_fkey";
            columns: ["rater_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ratings_renter_id_fkey";
            columns: ["renter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ratings_property_id_fkey";
            columns: ["property_id"];
            isOneToOne: false;
            referencedRelation: "properties";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: AuditLog;
        Insert: AuditLogInsert;
        Update: AuditLogUpdate;
        Relationships: [];
      };
      api_usage: {
        Row: ApiUsage;
        Insert: ApiUsageInsert;
        Update: ApiUsageUpdate;
        Relationships: [];
      };
      saved_properties: {
        Row: SavedProperty;
        Insert: SavedPropertyInsert;
        Update: SavedPropertyUpdate;
        Relationships: [
          {
            foreignKeyName: "saved_properties_property_id_fkey";
            columns: ["property_id"];
            isOneToOne: false;
            referencedRelation: "properties";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "saved_properties_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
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
      finalize_lease_signature: {
        Args: {
          p_lease_id: string;
          p_version_id: string;
          p_consent_version: string;
          p_language: string;
          p_accepted: boolean;
        };
        Returns: Json;
      };
    };
    Enums: {
      user_role: UserRole;
      property_status: PropertyStatus;
      lead_status: LeadStatus;
    };
    CompositeTypes: {
      [_: string]: never;
    };
  };
};

export type Profile = {
  id: string;
  full_name: string | null;
  bio: string | null;
  avatar_url: string | null;
};

export type ProfileAccount = {
  id: string;
  role: UserRole;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone_number: string | null;
  created_at: string;
  updated_at: string;
};

/** Only use for the signed-in account's own screen, never a counterparty. */
export type AccountProfile = Profile & ProfileAccount;

export type ProfileInsert = {
  id: string;
  full_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
};

export type ProfileUpdate = {
  bio?: string | null;
  avatar_url?: string | null;
};

export type Property = {
  id: string;
  landlord_id: string;
  agent_id: string | null;
  address: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  property_type: string;
  bedrooms: number;
  bathrooms: number;
  monthly_rent_mxn: number;
  status: PropertyStatus;
  description: string | null;
  house_rules: string | null;
  amenities: string[];
  photos: string[];
  available_from: string | null;
  created_at: string;
  updated_at: string;
};

export type PropertyInsert = {
  id?: string;
  landlord_id: string;
  agent_id?: string | null;
  address: string;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  property_type: string;
  bedrooms: number;
  bathrooms: number;
  monthly_rent_mxn: number;
  status?: PropertyStatus;
  description?: string | null;
  house_rules?: string | null;
  amenities?: string[];
  photos?: string[];
  available_from?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type PropertyUpdate = {
  id?: string;
  landlord_id?: string;
  agent_id?: string | null;
  address?: string;
  city?: string;
  latitude?: number | null;
  longitude?: number | null;
  property_type?: string;
  bedrooms?: number;
  bathrooms?: number;
  monthly_rent_mxn?: number;
  status?: PropertyStatus;
  description?: string | null;
  house_rules?: string | null;
  amenities?: string[];
  photos?: string[];
  available_from?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type Lease = {
  contract_snapshot: Json;
  id: string;
  property_id: string;
  renter_id: string;
  start_date: string;
  end_date: string;
  status: string;
  monthly_rent: number | null;
  envelope_id: string | null;
  landlord_signed_by: string | null;
  landlord_signed_version_id: string | null;
  landlord_signed_at: string | null;
  landlord_signature_url: string | null;
  landlord_document_url: string | null;
  landlord_signature_consent_version: string | null;
  landlord_signature_language: string | null;
  signed_by: string | null;
  signed_version_id: string | null;
  signature_language: string | null;
  signature_url: string | null;
  document_url: string | null;
  signed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type LeaseInsert = {
  id?: string;
  property_id: string;
  renter_id: string;
  start_date: string;
  end_date: string;
  status?: string;
  monthly_rent?: number | null;
  envelope_id?: string | null;
  signature_url?: string | null;
  document_url?: string | null;
  signed_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type LeaseUpdate = {
  id?: string;
  property_id?: string;
  renter_id?: string;
  start_date?: string;
  end_date?: string;
  status?: string;
  monthly_rent?: number | null;
  envelope_id?: string | null;
  signature_url?: string | null;
  document_url?: string | null;
  signed_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type Lead = {
  id: string;
  property_id: string;
  renter_id: string;
  status: LeadStatus;
  message: string | null;
  created_at: string;
  updated_at: string;
};

export type LeadInsert = {
  id?: string;
  property_id: string;
  renter_id: string;
  status?: LeadStatus;
  message?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type LeadUpdate = {
  id?: string;
  property_id?: string;
  renter_id?: string;
  status?: LeadStatus;
  message?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type Message = {
  id: string;
  lead_id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

export type MessageInsert = {
  id?: string;
  lead_id: string;
  sender_id: string;
  content: string;
  created_at?: string;
};

export type MessageUpdate = {
  id?: string;
  lead_id?: string;
  sender_id?: string;
  content?: string;
  created_at?: string;
};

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

export type Notification = {
  id: string;
  user_id: string;
  type: NotificationType;
  // Structured, canonical interpolation values (raw address, raw lead-status
  // enum, names). Localized into copy at read time by NotificationCenter.
  params: Json;
  // title/content are legacy: composed copy is gone, but old rows may still
  // carry them and they serve as a cheap render fallback.
  title: string | null;
  content: string | null;
  metadata: Json;
  is_read: boolean;
  created_at: string;
};

export type NotificationInsert = {
  id?: string;
  user_id: string;
  type: NotificationType;
  params?: Json;
  title?: string | null;
  content?: string | null;
  metadata?: Json;
  is_read?: boolean;
  created_at?: string;
};

export type NotificationUpdate = {
  id?: string;
  user_id?: string;
  type?: NotificationType;
  params?: Json;
  title?: string | null;
  content?: string | null;
  metadata?: Json;
  is_read?: boolean;
  created_at?: string;
};

export type Commission = {
  id: string;
  lease_id: string;
  agent_id: string;
  amount_mxn: number;
  status: string;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CommissionInsert = {
  id?: string;
  lease_id: string;
  agent_id: string;
  amount_mxn: number;
  status?: string;
  paid_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type CommissionUpdate = {
  id?: string;
  property_id?: string;
  agent_id?: string;
  amount_mxn?: number;
  status?: string;
  paid_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type Rating = {
  id: string;
  property_id: string | null;
  renter_id: string | null;
  rater_id: string;
  category: RatingCategory;
  rating: number;
  comment: string | null;
  created_at: string;
};

export type RatingInsert = {
  id?: string;
  property_id?: string | null;
  renter_id?: string | null;
  rater_id: string;
  category: RatingCategory;
  rating: number;
  comment?: string | null;
  created_at?: string;
};

export type RatingUpdate = {
  id?: string;
  property_id?: string | null;
  renter_id?: string | null;
  rater_id?: string;
  category?: RatingCategory;
  rating?: number;
  comment?: string | null;
  created_at?: string;
};

export type AuditLog = {
  id: string;
  actor_id: string | null;
  action: string;
  target_id: string | null;
  metadata: Json;
  created_at: string;
};

export type AuditLogInsert = {
  id?: string;
  actor_id?: string | null;
  action: string;
  target_id?: string | null;
  metadata?: Json;
  created_at?: string;
};

export type AuditLogUpdate = {
  id?: string;
  actor_id?: string | null;
  action?: string;
  target_id?: string | null;
  metadata?: Json;
  created_at?: string;
};

export type ApiUsage = {
  id: string;
  user_id: string;
  created_at: string;
};

export type ApiUsageInsert = {
  id?: string;
  user_id: string;
  created_at?: string;
};

export type ApiUsageUpdate = {
  id?: string;
  user_id?: string;
  created_at?: string;
};

export type SavedProperty = {
  id: string;
  user_id: string;
  property_id: string;
  created_at: string;
};

export type SavedPropertyInsert = {
  id?: string;
  user_id: string;
  property_id: string;
  created_at?: string;
};

export type SavedPropertyUpdate = {
  id?: string;
  user_id?: string;
  property_id?: string;
  created_at?: string;
};
