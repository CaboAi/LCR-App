export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      api_usage: {
        Row: {
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          id: string;
          metadata: NonNullable<Json>;
          target_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          target_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          target_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_target_id_fkey";
            columns: ["target_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      commissions: {
        Row: {
          agent_id: string;
          amount_mxn: number;
          created_at: string;
          id: string;
          lease_id: string;
          paid_at: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          agent_id: string;
          amount_mxn: number;
          created_at?: string;
          id?: string;
          lease_id: string;
          paid_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          agent_id?: string;
          amount_mxn?: number;
          created_at?: string;
          id?: string;
          lease_id?: string;
          paid_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commissions_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commissions_lease_id_fkey";
            columns: ["lease_id"];
            isOneToOne: false;
            referencedRelation: "leases";
            referencedColumns: ["id"];
          },
        ];
      };
      leads: {
        Row: {
          created_at: string;
          id: string;
          message: string | null;
          property_id: string;
          renter_id: string;
          status: Database["public"]["Enums"]["lead_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          message?: string | null;
          property_id: string;
          renter_id: string;
          status?: Database["public"]["Enums"]["lead_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          message?: string | null;
          property_id?: string;
          renter_id?: string;
          status?: Database["public"]["Enums"]["lead_status"];
          updated_at?: string;
        };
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
      leases: {
        Row: {
          contract_snapshot: Json | null;
          created_at: string;
          document_url: string | null;
          end_date: string;
          envelope_id: string | null;
          id: string;
          landlord_document_url: string | null;
          landlord_signature_consent_version: string | null;
          landlord_signature_language: string | null;
          landlord_signature_url: string | null;
          landlord_signed_at: string | null;
          landlord_signed_by: string | null;
          landlord_signed_version_id: string | null;
          monthly_rent: number | null;
          property_id: string;
          renter_id: string;
          signature_consent_version: string | null;
          signature_consented_at: string | null;
          signature_language: string | null;
          signature_url: string | null;
          signed_at: string | null;
          signed_by: string | null;
          signed_version_id: string | null;
          start_date: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          contract_snapshot?: Json | null;
          created_at?: string;
          document_url?: string | null;
          end_date: string;
          envelope_id?: string | null;
          id?: string;
          landlord_document_url?: string | null;
          landlord_signature_consent_version?: string | null;
          landlord_signature_language?: string | null;
          landlord_signature_url?: string | null;
          landlord_signed_at?: string | null;
          landlord_signed_by?: string | null;
          landlord_signed_version_id?: string | null;
          monthly_rent?: number | null;
          property_id: string;
          renter_id: string;
          signature_consent_version?: string | null;
          signature_consented_at?: string | null;
          signature_language?: string | null;
          signature_url?: string | null;
          signed_at?: string | null;
          signed_by?: string | null;
          signed_version_id?: string | null;
          start_date: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          contract_snapshot?: Json | null;
          created_at?: string;
          document_url?: string | null;
          end_date?: string;
          envelope_id?: string | null;
          id?: string;
          landlord_document_url?: string | null;
          landlord_signature_consent_version?: string | null;
          landlord_signature_language?: string | null;
          landlord_signature_url?: string | null;
          landlord_signed_at?: string | null;
          landlord_signed_by?: string | null;
          landlord_signed_version_id?: string | null;
          monthly_rent?: number | null;
          property_id?: string;
          renter_id?: string;
          signature_consent_version?: string | null;
          signature_consented_at?: string | null;
          signature_language?: string | null;
          signature_url?: string | null;
          signed_at?: string | null;
          signed_by?: string | null;
          signed_version_id?: string | null;
          start_date?: string;
          status?: string;
          updated_at?: string;
        };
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
      messages: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          lead_id: string;
          sender_id: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          created_at?: string;
          id?: string;
          lead_id: string;
          sender_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          lead_id?: string;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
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
        Row: {
          content: string | null;
          created_at: string;
          id: string;
          is_read: boolean;
          metadata: Json | null;
          params: NonNullable<Json>;
          title: string | null;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          content?: string | null;
          created_at?: string;
          id?: string;
          is_read?: boolean;
          metadata?: Json | null;
          params?: NonNullable<Json>;
          title?: string | null;
          type: string;
          user_id: string;
        };
        Update: {
          content?: string | null;
          created_at?: string;
          id?: string;
          is_read?: boolean;
          metadata?: Json | null;
          params?: NonNullable<Json>;
          title?: string | null;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_accounts: {
        Row: {
          created_at: string;
          email: string | null;
          first_name: string | null;
          id: string;
          last_name: string | null;
          phone_number: string | null;
          role: Database["public"]["Enums"]["user_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          first_name?: string | null;
          id: string;
          last_name?: string | null;
          phone_number?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          first_name?: string | null;
          id?: string;
          last_name?: string | null;
          phone_number?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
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
      profiles: {
        Row: {
          avatar_url: string | null;
          bio: string | null;
          full_name: string | null;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          bio?: string | null;
          full_name?: string | null;
          id: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string | null;
          full_name?: string | null;
          id?: string;
        };
        Relationships: [];
      };
      properties: {
        Row: {
          address: string;
          agent_id: string | null;
          amenities: string[] | null;
          available_from: string | null;
          bathrooms: number;
          bedrooms: number;
          city: string;
          created_at: string;
          description: string | null;
          house_rules: string | null;
          id: string;
          landlord_id: string;
          latitude: number | null;
          longitude: number | null;
          monthly_rent_mxn: number;
          photos: string[] | null;
          property_type: string;
          status: Database["public"]["Enums"]["property_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          agent_id?: string | null;
          amenities?: string[] | null;
          available_from?: string | null;
          bathrooms: number;
          bedrooms: number;
          city: string;
          created_at?: string;
          description?: string | null;
          house_rules?: string | null;
          id?: string;
          landlord_id: string;
          latitude?: number | null;
          longitude?: number | null;
          monthly_rent_mxn: number;
          photos?: string[] | null;
          property_type: string;
          status?: Database["public"]["Enums"]["property_status"];
          updated_at?: string;
        };
        Update: {
          address?: string;
          agent_id?: string | null;
          amenities?: string[] | null;
          available_from?: string | null;
          bathrooms?: number;
          bedrooms?: number;
          city?: string;
          created_at?: string;
          description?: string | null;
          house_rules?: string | null;
          id?: string;
          landlord_id?: string;
          latitude?: number | null;
          longitude?: number | null;
          monthly_rent_mxn?: number;
          photos?: string[] | null;
          property_type?: string;
          status?: Database["public"]["Enums"]["property_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "properties_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "properties_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ratings: {
        Row: {
          category: Database["public"]["Enums"]["rating_category"];
          comment: string | null;
          created_at: string;
          id: string;
          property_id: string | null;
          rater_id: string;
          rating: number;
          renter_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          category: Database["public"]["Enums"]["rating_category"];
          comment?: string | null;
          created_at?: string;
          id?: string;
          property_id?: string | null;
          rater_id: string;
          rating: number;
          renter_id?: string | null;
        };
        Update: {
          category?: Database["public"]["Enums"]["rating_category"];
          comment?: string | null;
          created_at?: string;
          id?: string;
          property_id?: string | null;
          rater_id?: string;
          rating?: number;
          renter_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ratings_property_id_fkey";
            columns: ["property_id"];
            isOneToOne: false;
            referencedRelation: "properties";
            referencedColumns: ["id"];
          },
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
        ];
      };
      saved_properties: {
        Row: {
          created_at: string;
          id: string;
          property_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          property_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          property_id?: string;
          user_id?: string;
        };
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
      [_ in never]: never;
    };
    Functions: {
      account_deletion_allowed: {
        Args: { p_user_id: string };
        Returns: boolean;
      };
      claim_photo_cleanup: {
        Args: { p_owner_id?: string; p_property_id?: string };
        Returns: {
          bucket: string;
          claim_token: string;
          id: string;
          prefix: string;
        }[];
      };
      finalize_lease_signature: {
        Args: {
          p_accepted: boolean;
          p_consent_version: string;
          p_language: string;
          p_lease_id: string;
          p_version_id: string;
        };
        Returns: Json;
      };
      finish_photo_cleanup: {
        Args: { p_claim_token: string; p_failed: boolean; p_job_id: string };
        Returns: boolean;
      };
      photo_cleanup_paths: {
        Args: { p_claim_token: string; p_job_id: string };
        Returns: {
          path: string;
        }[];
      };
      photo_cleanup_pending: {
        Args: { p_owner_id?: string; p_property_id?: string };
        Returns: boolean;
      };
      update_my_profile: {
        Args: {
          p_bio: string;
          p_first_name: string;
          p_last_name: string;
          p_phone_number: string;
          p_profile_id: string;
        };
        Returns: string;
      };
    };
    Enums: {
      lead_status:
        | "Interested"
        | "Contacted"
        | "Viewing Scheduled"
        | "Lease Sent"
        | "Deposit Paid";
      property_status: "active" | "rented" | "paused";
      rating_category: "property" | "renter";
      user_role: "renter" | "landlord" | "agent";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      lead_status: [
        "Interested",
        "Contacted",
        "Viewing Scheduled",
        "Lease Sent",
        "Deposit Paid",
      ],
      property_status: ["active", "rented", "paused"],
      rating_category: ["property", "renter"],
      user_role: ["renter", "landlord", "agent"],
    },
  },
} as const;
