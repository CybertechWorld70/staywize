export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_feature_state: {
        Row: {
          feature: string
          message: string
          status: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          feature: string
          message: string
          status: number
          updated_at?: string
        }
        Update: {
          feature?: string
          message?: string
          status?: number
          updated_at?: string
        }
        Relationships: []
      }
      airbnb_import_jobs: {
        Row: {
          created_at: string
          dataset_id: string | null
          details: Json | null
          error_message: string | null
          id: string
          run_id: string | null
          status: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dataset_id?: string | null
          details?: Json | null
          error_message?: string | null
          id?: string
          run_id?: string | null
          status?: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          dataset_id?: string | null
          details?: Json | null
          error_message?: string | null
          id?: string
          run_id?: string | null
          status?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      bids: {
        Row: {
          bid: number
          check_in: string
          check_out: string
          created_at: string
          expires: string
          guest_id: string
          guests: number
          id: number
          listing_id: number
          parent: number | null
          policy_version: number | null
          price: number | null
          requires_host_confirmation: boolean
          round: number
          status: string
          thread: number | null
        }
        ComputedFields: never
        Insert: {
          bid: number
          check_in: string
          check_out: string
          created_at?: string
          expires: string
          guest_id: string
          guests: number
          id?: number
          listing_id: number
          parent?: number | null
          policy_version?: number | null
          price?: number | null
          requires_host_confirmation?: boolean
          round?: number
          status: string
          thread?: number | null
        }
        Update: {
          bid?: number
          check_in?: string
          check_out?: string
          created_at?: string
          expires?: string
          guest_id?: string
          guests?: number
          id?: number
          listing_id?: number
          parent?: number | null
          policy_version?: number | null
          price?: number | null
          requires_host_confirmation?: boolean
          round?: number
          status?: string
          thread?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bids_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          bid_id: number
          cancel: string
          check_in: string
          check_out: string
          cleaning: number
          created_at: string
          fee: number
          guest_id: string
          host_phone: string
          id: number
          intl_fee: number
          listing_id: number
          nights: number
          price: number
          ref: string
          status: string
          total: number
        }
        ComputedFields: never
        Insert: {
          bid_id: number
          cancel: string
          check_in: string
          check_out: string
          cleaning: number
          created_at?: string
          fee: number
          guest_id: string
          host_phone: string
          id?: number
          intl_fee?: number
          listing_id: number
          nights: number
          price: number
          ref: string
          status: string
          total: number
        }
        Update: {
          bid_id?: number
          cancel?: string
          check_in?: string
          check_out?: string
          cleaning?: number
          created_at?: string
          fee?: number
          guest_id?: string
          host_phone?: string
          id?: number
          intl_fee?: number
          listing_id?: number
          nights?: number
          price?: number
          ref?: string
          status?: string
          total?: number
        }
        Relationships: []
      }
      decisions: {
        Row: {
          audit: Json | null
          bid_id: number
          by: string
          created_at: string
          id: number
          outcome: string
          price: number | null
          reasons: Json | null
        }
        ComputedFields: never
        Insert: {
          audit?: Json | null
          bid_id: number
          by: string
          created_at?: string
          id?: number
          outcome: string
          price?: number | null
          reasons?: Json | null
        }
        Update: {
          audit?: Json | null
          bid_id?: number
          by?: string
          created_at?: string
          id?: number
          outcome?: string
          price?: number | null
          reasons?: Json | null
        }
        Relationships: []
      }
      holds: {
        Row: {
          bid_id: number
          check_in: string
          check_out: string
          expires: string
          listing_id: number
        }
        ComputedFields: never
        Insert: {
          bid_id: number
          check_in: string
          check_out: string
          expires: string
          listing_id: number
        }
        Update: {
          bid_id?: number
          check_in?: string
          check_out?: string
          expires?: string
          listing_id?: number
        }
        Relationships: []
      }
      host_phones: {
        Row: {
          account_name: string | null
          phone: string
          recipient_code: string | null
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          phone: string
          recipient_code?: string | null
        }
        Update: {
          account_name?: string | null
          phone?: string
          recipient_code?: string | null
        }
        Relationships: []
      }
      ledger: {
        Row: {
          account: string
          amount: number
          created_at: string
          dir: string
          id: number
          ref: string
          txn: string
        }
        ComputedFields: never
        Insert: {
          account: string
          amount: number
          created_at?: string
          dir: string
          id?: number
          ref: string
          txn: string
        }
        Update: {
          account?: string
          amount?: number
          created_at?: string
          dir?: string
          id?: number
          ref?: string
          txn?: string
        }
        Relationships: []
      }
      listings: {
        Row: {
          airbnb_room_id: string | null
          area: string
          bedrooms: number
          blurb: string
          cancel: string
          capacity: number
          city: string
          cleaning: number
          host_phone: string
          id: number
          list_price: number
          paused: boolean
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          airbnb_room_id?: string | null
          area: string
          bedrooms: number
          blurb?: string
          cancel: string
          capacity: number
          city: string
          cleaning?: number
          host_phone: string
          id?: number
          list_price: number
          paused?: boolean
          status?: string
          title: string
        }
        Update: {
          airbnb_room_id?: string | null
          area?: string
          bedrooms?: number
          blurb?: string
          cancel?: string
          capacity?: number
          city?: string
          cleaning?: number
          host_phone?: string
          id?: number
          list_price?: number
          paused?: boolean
          status?: string
          title?: string
        }
        Relationships: []
      }
      otps: {
        Row: {
          exp: string
          h: string
          phone: string
          salt: string
          sent: string
          tries: number
        }
        ComputedFields: never
        Insert: {
          exp: string
          h: string
          phone: string
          salt: string
          sent?: string
          tries?: number
        }
        Update: {
          exp?: string
          h?: string
          phone?: string
          salt?: string
          sent?: string
          tries?: number
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          bid_id: number | null
          booking_id: number | null
          created_at: string
          id: number
          method: string
          ref: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bid_id?: number | null
          booking_id?: number | null
          created_at?: string
          id?: number
          method: string
          ref: string
          status: string
        }
        Update: {
          amount?: number
          bid_id?: number | null
          booking_id?: number | null
          created_at?: string
          id?: number
          method?: string
          ref?: string
          status?: string
        }
        Relationships: []
      }
      payouts: {
        Row: {
          amount: number
          booking_id: number
          host_phone: string
          id: number
          scheduled: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id: number
          host_phone: string
          id?: number
          scheduled: string
          status: string
        }
        Update: {
          amount?: number
          booking_id?: number
          host_phone?: string
          id?: number
          scheduled?: string
          status?: string
        }
        Relationships: []
      }
      pricing_policies: {
        Row: {
          auto_accept: boolean
          auto_counter: boolean
          band: number
          floor: number
          listing_id: number
          review_wide: boolean
          version: number
        }
        ComputedFields: never
        Insert: {
          auto_accept?: boolean
          auto_counter?: boolean
          band?: number
          floor: number
          listing_id: number
          review_wide?: boolean
          version?: number
        }
        Update: {
          auto_accept?: boolean
          auto_counter?: boolean
          band?: number
          floor?: number
          listing_id?: number
          review_wide?: boolean
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "pricing_policies_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          name: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          name?: string
          phone: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          phone?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      listing_available: {
        Args: { _ci: string; _co: string; _lid: number; _skip?: number }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
