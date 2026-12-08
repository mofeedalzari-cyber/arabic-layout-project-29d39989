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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          body: string
          created_at: string
          id: string
          network_id: string
          sender_id: string | null
          sender_name: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          network_id: string
          sender_id?: string | null
          sender_name?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          network_id?: string
          sender_id?: string | null
          sender_name?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
        ]
      }
      app_flags: {
        Row: {
          enabled: boolean
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          key: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      card_requests: {
        Row: {
          agent_full_name: string | null
          agent_id: string
          agent_username: string
          approved_quantity: number | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          network_id: string
          network_name: string
          notes: string | null
          package_id: string
          package_name: string
          paid_amount: number
          payment_method: string
          quantity: number
          reject_reason: string | null
          status: string
          total_value: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_full_name?: string | null
          agent_id: string
          agent_username: string
          approved_quantity?: number | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          network_id: string
          network_name: string
          notes?: string | null
          package_id: string
          package_name: string
          paid_amount?: number
          payment_method?: string
          quantity: number
          reject_reason?: string | null
          status?: string
          total_value?: number
          unit_price?: number
          updated_at?: string
        }
        Update: {
          agent_full_name?: string | null
          agent_id?: string
          agent_username?: string
          approved_quantity?: number | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          network_id?: string
          network_name?: string
          notes?: string | null
          package_id?: string
          package_name?: string
          paid_amount?: number
          payment_method?: string
          quantity?: number
          reject_reason?: string | null
          status?: string
          total_value?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_requests_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_requests_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      cards: {
        Row: {
          assigned_at: string | null
          assigned_to: string | null
          created_at: string
          id: string
          network_id: string
          package_id: string
          password: string | null
          sold_at: string | null
          sold_to: string | null
          status: Database["public"]["Enums"]["card_status"]
          username: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          assigned_to?: string | null
          created_at?: string
          id?: string
          network_id: string
          package_id: string
          password?: string | null
          sold_at?: string | null
          sold_to?: string | null
          status?: Database["public"]["Enums"]["card_status"]
          username: string
        }
        Update: {
          assigned_at?: string | null
          assigned_to?: string | null
          created_at?: string
          id?: string
          network_id?: string
          package_id?: string
          password?: string | null
          sold_at?: string | null
          sold_to?: string | null
          status?: Database["public"]["Enums"]["card_status"]
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "cards_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cards_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_entries: {
        Row: {
          amount: number
          created_at: string
          currency: string
          entry_kind: string
          id: string
          network_id: string
          network_name: string | null
          rate: number
          sale_amount: number
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency: string
          entry_kind: string
          id?: string
          network_id: string
          network_name?: string | null
          rate: number
          sale_amount?: number
          sale_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          entry_kind?: string
          id?: string
          network_id?: string
          network_name?: string | null
          rate?: number
          sale_amount?: number
          sale_id?: string
        }
        Relationships: []
      }
      commission_settlements: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          network_id: string
          note: string | null
          recorded_by: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency: string
          id?: string
          network_id: string
          note?: string | null
          recorded_by: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          network_id?: string
          note?: string | null
          recorded_by?: string
        }
        Relationships: []
      }
      customer_payments: {
        Row: {
          agent_id: string
          amount: number
          created_at: string
          customer_id: string
          id: string
          network_id: string | null
          note: string | null
          payment_kind: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          amount: number
          created_at?: string
          customer_id: string
          id?: string
          network_id?: string | null
          note?: string | null
          payment_kind?: string | null
        }
        Update: {
          agent_id?: string
          amount?: number
          created_at?: string
          customer_id?: string
          id?: string
          network_id?: string | null
          note?: string | null
          payment_kind?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          agent_id: string
          created_at: string
          credit_limit: number | null
          id: string
          name: string
          network_id: string | null
          updated_at: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          credit_limit?: number | null
          id?: string
          name: string
          network_id?: string | null
          updated_at?: string
          whatsapp: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          credit_limit?: number | null
          id?: string
          name?: string
          network_id?: string | null
          updated_at?: string
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
        ]
      }
      device_tokens: {
        Row: {
          created_at: string
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          platform?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      join_requests: {
        Row: {
          agent_full_name: string | null
          agent_id: string
          agent_phone: string | null
          agent_username: string
          decided_at: string | null
          decided_by: string | null
          id: string
          network_id: string
          reject_reason: string | null
          requested_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          agent_full_name?: string | null
          agent_id: string
          agent_phone?: string | null
          agent_username: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          network_id: string
          reject_reason?: string | null
          requested_at?: string
          status?: string
        }
        Update: {
          agent_full_name?: string | null
          agent_id?: string
          agent_phone?: string | null
          agent_username?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          network_id?: string
          reject_reason?: string | null
          requested_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "join_requests_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
        ]
      }
      login_attempts: {
        Row: {
          attempts: number
          first_attempt_at: string
          last_attempt_at: string
          locked_until: string | null
          phone_key: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          first_attempt_at?: string
          last_attempt_at?: string
          locked_until?: string | null
          phone_key: string
        }
        Update: {
          attempts?: number
          first_attempt_at?: string
          last_attempt_at?: string
          locked_until?: string | null
          phone_key?: string
        }
        Relationships: []
      }
      logs: {
        Row: {
          action: string
          actor_username: string | null
          created_at: string
          entity: string | null
          entity_id: string | null
          id: string
          metadata: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_username?: string | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_username?: string | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      mikrotiks: {
        Row: {
          allow_agent_provision: boolean
          created_at: string
          created_by: string | null
          host: string
          id: string
          name: string
          network_id: string
          notes: string | null
          password: string
          port: number
          updated_at: string
          use_https: boolean
          username: string
        }
        ComputedFields: never
        Insert: {
          allow_agent_provision?: boolean
          created_at?: string
          created_by?: string | null
          host: string
          id?: string
          name: string
          network_id: string
          notes?: string | null
          password?: string
          port?: number
          updated_at?: string
          use_https?: boolean
          username: string
        }
        Update: {
          allow_agent_provision?: boolean
          created_at?: string
          created_by?: string | null
          host?: string
          id?: string
          name?: string
          network_id?: string
          notes?: string | null
          password?: string
          port?: number
          updated_at?: string
          use_https?: boolean
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "mikrotiks_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
        ]
      }
      network_commission_settings: {
        Row: {
          created_at: string
          is_exempt: boolean
          network_id: string
          rate: number
          terms_accepted_at: string | null
          terms_rate: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_exempt?: boolean
          network_id: string
          rate?: number
          terms_accepted_at?: string | null
          terms_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          is_exempt?: boolean
          network_id?: string
          rate?: number
          terms_accepted_at?: string | null
          terms_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "network_commission_settings_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: true
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
        ]
      }
      networks: {
        Row: {
          cover_url: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          owner_id: string | null
          primary_color: string
          secondary_color: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          owner_id?: string | null
          primary_color?: string
          secondary_color?: string
          updated_at?: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          owner_id?: string | null
          primary_color?: string
          secondary_color?: string
          updated_at?: string
        }
        Relationships: []
      }
      packages: {
        Row: {
          allowed_time: string | null
          color: string | null
          created_at: string
          data_size: string | null
          description: string | null
          hotspot_profile: string | null
          icon: string | null
          id: string
          is_active: boolean
          name: string
          network_id: string
          price: number
          sort_order: number
          speed: string | null
          updated_at: string
          validity: string | null
        }
        ComputedFields: never
        Insert: {
          allowed_time?: string | null
          color?: string | null
          created_at?: string
          data_size?: string | null
          description?: string | null
          hotspot_profile?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          network_id: string
          price: number
          sort_order?: number
          speed?: string | null
          updated_at?: string
          validity?: string | null
        }
        Update: {
          allowed_time?: string | null
          color?: string | null
          created_at?: string
          data_size?: string | null
          description?: string | null
          hotspot_profile?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          network_id?: string
          price?: number
          sort_order?: number
          speed?: string | null
          updated_at?: string
          validity?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "packages_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_requests: {
        Row: {
          created_at: string
          id: string
          note: string | null
          phone: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          phone: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          phone?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          is_active: boolean
          network_id: string | null
          phone: string | null
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          is_active?: boolean
          network_id?: string | null
          phone?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          network_id?: string | null
          phone?: string | null
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
        ]
      }
      request_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          note: string | null
          recorded_by: string
          recorded_by_username: string | null
          request_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          note?: string | null
          recorded_by: string
          recorded_by_username?: string | null
          request_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          note?: string | null
          recorded_by?: string
          recorded_by_username?: string | null
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_payments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "card_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          agent_full_name: string | null
          agent_id: string | null
          agent_username: string
          buyer_name: string | null
          card_id: string | null
          card_number: string | null
          customer_id: string | null
          id: string
          is_external: boolean
          network_id: string
          network_name: string
          package_id: string
          package_name: string
          price: number
          sold_at: string
          transaction_no: string
        }
        ComputedFields: never
        Insert: {
          agent_full_name?: string | null
          agent_id?: string | null
          agent_username: string
          buyer_name?: string | null
          card_id?: string | null
          card_number?: string | null
          customer_id?: string | null
          id?: string
          is_external?: boolean
          network_id: string
          network_name: string
          package_id: string
          package_name: string
          price: number
          sold_at?: string
          transaction_no?: string
        }
        Update: {
          agent_full_name?: string | null
          agent_id?: string | null
          agent_username?: string
          buyer_name?: string | null
          card_id?: string | null
          card_number?: string | null
          customer_id?: string | null
          id?: string
          is_external?: boolean
          network_id?: string
          network_name?: string
          package_id?: string
          package_name?: string
          price?: number
          sold_at?: string
          transaction_no?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      user_notifications: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string | null
          id: string
          is_read: boolean
          kind: string
          network_id: string | null
          path: string
          read_at: string | null
          tag: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          is_read?: boolean
          kind: string
          network_id?: string | null
          path?: string
          read_at?: string | null
          tag?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          is_read?: boolean
          kind?: string
          network_id?: string | null
          path?: string
          read_at?: string | null
          tag?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notifications_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_orders: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          bank_account: string | null
          bank_ref: string | null
          card_id: string | null
          card_password: string | null
          card_username: string | null
          created_at: string
          customer_name: string | null
          id: string
          network_id: string
          network_name: string
          note: string | null
          package_id: string
          package_name: string
          paid_at: string | null
          price: number
          receipt_path: string | null
          reject_reason: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          bank_account?: string | null
          bank_ref?: string | null
          card_id?: string | null
          card_password?: string | null
          card_username?: string | null
          created_at?: string
          customer_name?: string | null
          id?: string
          network_id: string
          network_name: string
          note?: string | null
          package_id: string
          package_name: string
          paid_at?: string | null
          price: number
          receipt_path?: string | null
          reject_reason?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          bank_account?: string | null
          bank_ref?: string | null
          card_id?: string | null
          card_password?: string | null
          card_username?: string | null
          created_at?: string
          customer_name?: string | null
          id?: string
          network_id?: string
          network_name?: string
          note?: string | null
          package_id?: string
          package_name?: string
          paid_at?: string | null
          price?: number
          receipt_path?: string | null
          reject_reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_orders_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_orders_network_id_fkey"
            columns: ["network_id"]
            isOneToOne: false
            referencedRelation: "networks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_orders_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _admin_check_agent: { Args: { _agent: string }; Returns: undefined }
      _commission_summary_raw: {
        Args: { _from?: string; _network_id?: string; _to?: string }
        Returns: {
          commission_all_time: number
          commission_total: number
          currency: string
          due_total: number
          is_exempt: boolean
          network_id: string
          network_name: string
          owner_share: number
          paid_all_time: number
          paid_total: number
          rate: number
          sales_count: number
          sales_total: number
          terms_accepted_at: string
        }[]
      }
      accept_commission_terms: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      admin_add_agent_customer: {
        Args: { _agent: string; _name: string; _whatsapp: string }
        Returns: string
      }
      admin_agent_cabin: {
        Args: { _agent: string }
        Returns: {
          available: number
          color: string
          currency: string
          package_id: string
          package_name: string
          price: number
        }[]
      }
      admin_agent_customers: {
        Args: { _agent: string }
        Returns: {
          id: string
          name: string
          whatsapp: string
        }[]
      }
      admin_cabin_agents: {
        Args: Record<PropertyKey, never>
        Returns: {
          full_name: string
          id: string
          username: string
        }[]
      }
      admin_delete_agent: { Args: { _agent_id: string }; Returns: Json }
      admin_delete_cards:
        | {
            Args: { _ids: string[] }
            Returns: {
              deleted: number
              skipped_sold: number
            }[]
          }
        | {
            Args: { _force?: boolean; _ids: string[] }
            Returns: {
              deleted: number
              skipped_sold: number
            }[]
          }
      admin_delete_network: {
        Args: { _network_id: string }
        Returns: undefined
      }
      admin_delete_package: {
        Args: { _package_id: string }
        Returns: undefined
      }
      admin_delete_request_payment: {
        Args: { _payment_id: string }
        Returns: {
          paid_amount: number
          remaining: number
        }[]
      }
      admin_delete_user_orders: { Args: { _ids: string[] }; Returns: number }
      admin_list_cards: {
        Args: {
          _agent_id?: string
          _limit?: number
          _network_id: string
          _package_id?: string
          _search?: string
        }
        Returns: {
          assigned_at: string
          assigned_to: string
          assigned_username: string
          created_at: string
          id: string
          package_id: string
          package_name: string
          password: string
          sold_at: string
          sold_to: string
          sold_username: string
          status: string
          username: string
        }[]
      }
      admin_merge_customers: {
        Args: { _source: string; _target: string }
        Returns: undefined
      }
      admin_network: { Args: { _uid: string }; Returns: string }
      admin_reset_balance: {
        Args: Record<PropertyKey, never>
        Returns: {
          cleared: number
          payments_deleted: number
          requests_updated: number
        }[]
      }
      admin_reset_paid: {
        Args: { _agent_id?: string }
        Returns: {
          cleared: number
          payments_deleted: number
          requests_updated: number
        }[]
      }
      admin_reverse_sale: { Args: { _sale_id: string }; Returns: Json }
      admin_sell_for_agent: {
        Args: { _agent: string; _customer_id: string; _package_id: string }
        Returns: {
          card_password: string
          card_username: string
          package_name: string
          price: number
          sale_id: string
          transaction_no: string
        }[]
      }
      admin_set_customer_limit: {
        Args: { _customer_id: string; _limit: number }
        Returns: undefined
      }
      admin_settle_customer_via_agent: {
        Args: { _amount?: number; _customer_id: string; _note?: string }
        Returns: {
          agent_applied: number
          agent_remaining_debt: number
          customer_balance: number
          customer_paid: number
        }[]
      }
      admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_transfer_customer: {
        Args: { _customer_id: string; _to_agent: string }
        Returns: {
          amount: number
          moved_cards: number
          moved_sales: number
        }[]
      }
      admin_transfer_customer_merge: {
        Args: { _customer_id: string; _merge_into: string; _to_agent: string }
        Returns: {
          amount: number
          moved_cards: number
          moved_sales: number
        }[]
      }
      admin_transfer_sold_cards: {
        Args: { _force_customer?: string; _ids: string[]; _to_agent: string }
        Returns: {
          amount: number
          moved: number
        }[]
      }
      admin_unassign_cards: { Args: { _ids: string[] }; Returns: number }
      admin_update_agent: {
        Args: {
          _agent_id: string
          _full_name?: string
          _password?: string
          _phone?: string
          _update_full_name?: boolean
          _update_phone?: boolean
        }
        Returns: Json
      }
      admin_update_request_payment: {
        Args: { _amount: number; _note: string; _payment_id: string }
        Returns: {
          paid_amount: number
          remaining: number
        }[]
      }
      admin_user_orders: {
        Args: { _status?: string }
        Returns: {
          approved_at: string
          available: number
          created_at: string
          customer_name: string
          id: string
          network_id: string
          network_name: string
          note: string
          package_id: string
          package_name: string
          phone: string
          price: number
          receipt_path: string
          reject_reason: string
          status: string
          user_id: string
          username: string
        }[]
      }
      admin_wipe_database: { Args: Record<PropertyKey, never>; Returns: Json }
      agent_cabin: {
        Args: Record<PropertyKey, never>
        Returns: {
          available: number
          color: string
          currency: string
          data_size: string
          network_id: string
          network_name: string
          package_id: string
          package_name: string
          price: number
          sold_count: number
          speed: string
          validity: string
        }[]
      }
      agent_hotspot_router: {
        Args: Record<PropertyKey, never>
        Returns: {
          host: string
          id: string
          name: string
          password: string
          port: number
          use_https: boolean
          username: string
        }[]
      }
      agent_list_package_cards: {
        Args: { _package_id: string }
        Returns: {
          assigned_at: string
          id: string
          sold_at: string
          status: Database["public"]["Enums"]["card_status"]
          username: string
        }[]
      }
      agent_push_targets: {
        Args: { _agent_id: string }
        Returns: {
          token: string
          user_id: string
        }[]
      }
      agent_push_tokens: {
        Args: { _agent_id: string }
        Returns: {
          token: string
        }[]
      }
      approve_card_request: {
        Args: { _request_id: string }
        Returns: {
          approved: number
          remaining: number
        }[]
      }
      approve_join_request: {
        Args: { _request_id: string }
        Returns: undefined
      }
      approve_user_order: {
        Args: { _order_id: string }
        Returns: {
          card_password: string
          card_username: string
        }[]
      }
      bulk_upload_cards: {
        Args: { _entries: Json; _package_id: string }
        Returns: {
          duplicates: number
          errors: number
          inserted: number
        }[]
      }
      can_notify_user: { Args: { _target: string }; Returns: boolean }
      commission_period_report: {
        Args: {
          _from?: string
          _network_id?: string
          _period: string
          _to?: string
        }
        Returns: {
          bucket: string
          commission_total: number
          currency: string
          network_id: string
          network_name: string
          paid_total: number
          sales_count: number
          sales_total: number
        }[]
      }
      commission_push_targets: {
        Args: { _network_id: string }
        Returns: {
          token: string
          user_id: string
        }[]
      }
      commission_summary: {
        Args: { _from?: string; _network_id?: string; _to?: string }
        Returns: {
          commission_all_time: number
          commission_total: number
          currency: string
          due_total: number
          is_exempt: boolean
          network_id: string
          network_name: string
          owner_share: number
          paid_all_time: number
          paid_total: number
          rate: number
          sales_count: number
          sales_total: number
          terms_accepted_at: string
        }[]
      }
      create_my_network: { Args: { _name: string }; Returns: string }
      dashboard_breakdown: { Args: Record<PropertyKey, never>; Returns: Json }
      delete_customer: {
        Args: { _customer_id: string; _delete_cards?: boolean }
        Returns: undefined
      }
      delete_customer_payment: {
        Args: { _payment_id: string }
        Returns: undefined
      }
      delete_my_account: { Args: { _password: string }; Returns: Json }
      delete_my_orders: { Args: { _ids: string[] }; Returns: number }
      delete_sale:
        | { Args: { _sale_id: string }; Returns: undefined }
        | {
            Args: { _delete_card?: boolean; _sale_id: string }
            Returns: undefined
          }
      delete_stale_device_tokens: {
        Args: { _tokens: string[] }
        Returns: number
      }
      enqueue_user_notifications: {
        Args: {
          _body: string
          _dedupe_key: string
          _kind: string
          _network_id: string
          _path: string
          _tag: string
          _title: string
          _user_ids: string[]
        }
        Returns: {
          notification_id: string
          unread_count: number
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_user: { Args: { _user_id: string }; Returns: boolean }
      is_superadmin: { Args: { _uid: string }; Returns: boolean }
      join_request_push_targets: {
        Args: Record<PropertyKey, never>
        Returns: {
          agent_full_name: string
          agent_username: string
          network_id: string
          request_id: string
          token: string
          user_id: string
        }[]
      }
      list_active_networks: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      login_attempt: {
        Args: { _account_type: string; _identifier: string; _password: string }
        Returns: Json
      }
      login_guard_check: { Args: { _phone: string }; Returns: number }
      login_guard_record: {
        Args: { _ok: boolean; _phone: string }
        Returns: number
      }
      mark_notifications_read: {
        Args: { _ids?: string[]; _path?: string }
        Returns: number
      }
      my_orders: {
        Args: Record<PropertyKey, never>
        Returns: {
          approved_at: string
          card_password: string
          card_username: string
          created_at: string
          customer_name: string
          id: string
          network_name: string
          package_name: string
          price: number
          receipt_path: string
          reject_reason: string
          status: string
        }[]
      }
      my_owned_network_id: { Args: Record<PropertyKey, never>; Returns: string }
      network_admin_push_targets: {
        Args: { _network_id: string }
        Returns: {
          token: string
          user_id: string
        }[]
      }
      network_admin_push_tokens: {
        Args: { _network_id: string }
        Returns: {
          token: string
        }[]
      }
      network_agent_push_targets: {
        Args: { _network_id: string }
        Returns: {
          token: string
          user_id: string
        }[]
      }
      network_agent_push_tokens: {
        Args: { _network_id: string }
        Returns: {
          token: string
        }[]
      }
      network_customers: {
        Args: Record<PropertyKey, never>
        Returns: {
          agent_id: string
          agent_username: string
          balance: number
          charges: number
          created_at: string
          id: string
          name: string
          paid: number
          sales_total: number
          whatsapp: string
        }[]
      }
      next_invoice_number: { Args: Record<PropertyKey, never>; Returns: number }
      norm_customer_name: { Args: { _n: string }; Returns: string }
      norm_customer_phone: { Args: { _p: string }; Returns: string }
      package_counts: {
        Args: { _network_id: string }
        Returns: {
          assigned: number
          available: number
          my_assigned: number
          package_id: string
          sold: number
        }[]
      }
      reconcile_agent_debts: {
        Args: { _network_id?: string }
        Returns: {
          created: number
          total_value: number
        }[]
      }
      record_customer_charge: {
        Args: { _amount: number; _customer_id: string; _note?: string }
        Returns: string
      }
      record_customer_repayment: {
        Args: {
          _amount: number
          _customer_id: string
          _note?: string
          _payment_kind: string
        }
        Returns: {
          agent_applied: number
          customer_balance: number
          customer_paid: number
        }[]
      }
      record_external_sale: {
        Args: {
          _buyer_name: string
          _card_number: string
          _customer_id: string
          _package_id: string
          _quantity: number
          _unit_price: number
        }
        Returns: number
      }
      record_request_payment: {
        Args: { _amount: number; _note?: string; _request_id: string }
        Returns: {
          paid_amount: number
          remaining: number
        }[]
      }
      register_device_token: {
        Args: { _platform?: string; _token: string }
        Returns: undefined
      }
      reject_card_request: {
        Args: { _reason?: string; _request_id: string }
        Returns: undefined
      }
      reject_join_request: {
        Args: { _reason?: string; _request_id: string }
        Returns: undefined
      }
      reject_user_order: {
        Args: { _order_id: string; _reason?: string }
        Returns: undefined
      }
      request_cards: {
        Args: {
          _notes?: string
          _package_id: string
          _payment_method?: string
          _quantity: number
        }
        Returns: string
      }
      restore_create_agent: {
        Args: { _full_name: string; _phone: string; _username: string }
        Returns: string
      }
      restore_insert_rows: {
        Args: { _rows: Json; _table: string }
        Returns: number
      }
      restore_profile_index: { Args: Record<PropertyKey, never>; Returns: Json }
      restore_wipe_my_network: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      sell_card: {
        Args: { _package_id: string }
        Returns: {
          card_password: string
          card_username: string
          network_name: string
          package_name: string
          price: number
          sale_id: string
          sold_at: string
          transaction_no: string
        }[]
      }
      sell_instant_card: {
        Args: { _package_id: string; _password: string; _username: string }
        Returns: {
          card_password: string
          card_username: string
          network_name: string
          package_name: string
          price: number
          sale_id: string
          sold_at: string
          transaction_no: string
        }[]
      }
      set_agent_active: {
        Args: { _active: boolean; _agent_id: string }
        Returns: undefined
      }
      set_agent_network: {
        Args: { _agent_id: string; _network_id: string }
        Returns: undefined
      }
      settle_agent_debt: {
        Args: { _agent_id: string; _amount: number; _note?: string }
        Returns: {
          applied: number
          payments_count: number
          remaining_debt: number
        }[]
      }
      sold_card_credentials: {
        Args: { _card_ids: string[] }
        Returns: {
          id: string
          password: string
          username: string
        }[]
      }
      submit_password_reset_request: {
        Args: { _note?: string; _phone: string }
        Returns: undefined
      }
      superadmin_agents: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          network_id: string
          network_name: string
          phone: string
          role: string
          sold_count: number
          sold_value: number
          username: string
        }[]
      }
      superadmin_cards: {
        Args: {
          _limit?: number
          _network_id?: string
          _package_id?: string
          _search?: string
          _status?: string
        }
        Returns: {
          assigned_at: string
          assigned_to: string
          assigned_username: string
          created_at: string
          id: string
          network_id: string
          network_name: string
          package_id: string
          package_name: string
          password: string
          sold_at: string
          sold_to: string
          sold_username: string
          status: string
          username: string
        }[]
      }
      superadmin_create_network: {
        Args: { _currency?: string; _name: string }
        Returns: string
      }
      superadmin_create_package: {
        Args: {
          _allowed_time?: string
          _color?: string
          _data_size?: string
          _name: string
          _network_id: string
          _price: number
          _speed?: string
          _validity?: string
        }
        Returns: string
      }
      superadmin_delete_agent: { Args: { _agent_id: string }; Returns: Json }
      superadmin_delete_network: {
        Args: { _network_id: string }
        Returns: Json
      }
      superadmin_delete_reset_requests: {
        Args: { _ids: string[] }
        Returns: number
      }
      superadmin_export_network: {
        Args: { _network_id: string }
        Returns: Json
      }
      superadmin_networks: {
        Args: Record<PropertyKey, never>
        Returns: {
          agents_count: number
          assigned_count: number
          available_count: number
          cards_count: number
          created_at: string
          currency: string
          id: string
          is_active: boolean
          name: string
          owner_id: string
          owner_phone: string
          owner_username: string
          packages_count: number
          paid_value: number
          remaining_value: number
          requests_value: number
          sold_count: number
          sold_value: number
        }[]
      }
      superadmin_packages: {
        Args: Record<PropertyKey, never>
        Returns: {
          assigned: number
          available: number
          created_at: string
          currency: string
          id: string
          is_active: boolean
          name: string
          network_id: string
          network_name: string
          price: number
          sold: number
        }[]
      }
      superadmin_record_commission_payment: {
        Args: {
          _amount: number
          _currency: string
          _network_id: string
          _note?: string
        }
        Returns: string
      }
      superadmin_reset_password: {
        Args: { _new_password: string; _target_user_id: string }
        Returns: undefined
      }
      superadmin_reset_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          matched_full_name: string
          matched_network_name: string
          matched_user_id: string
          matched_username: string
          note: string
          phone: string
          resolved_at: string
          status: string
        }[]
      }
      superadmin_resolve_reset_request: {
        Args: { _id: string; _status?: string }
        Returns: undefined
      }
      superadmin_set_agent_active: {
        Args: { _active: boolean; _agent_id: string }
        Returns: undefined
      }
      superadmin_set_commission: {
        Args: { _exempt: boolean; _network_id: string; _rate: number }
        Returns: undefined
      }
      superadmin_set_network_active: {
        Args: { _active: boolean; _network_id: string }
        Returns: undefined
      }
      superadmin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      superadmin_update_network: {
        Args: { _currency?: string; _name?: string; _network_id: string }
        Returns: undefined
      }
      superadmin_update_user_phone: {
        Args: { _phone: string; _user_id: string }
        Returns: Json
      }
      user_create_order: { Args: { _package_id: string }; Returns: string }
      user_fulfill_order: {
        Args: {
          _bank_account: string
          _bank_ref: string
          _order_id: string
          _user_id: string
        }
        Returns: {
          card_password: string
          card_username: string
          network_name: string
          package_name: string
          price: number
        }[]
      }
      user_request_card: {
        Args: {
          _customer_name: string
          _note?: string
          _package_id: string
          _receipt_path?: string
        }
        Returns: string
      }
      user_store: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_phone: string
          available: number
          color: string
          currency: string
          data_size: string
          network_id: string
          network_name: string
          package_id: string
          package_name: string
          price: number
          speed: string
          validity: string
        }[]
      }
      username_from_phone: { Args: { _phone: string }; Returns: string }
    }
    Enums: {
      app_role: "admin" | "agent" | "superadmin" | "user"
      card_status: "AVAILABLE" | "ASSIGNED" | "SOLD"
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
    Enums: {
      app_role: ["admin", "agent", "superadmin", "user"],
      card_status: ["AVAILABLE", "ASSIGNED", "SOLD"],
    },
  },
} as const
