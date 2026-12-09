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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      appointment_reminder_settings: {
        Row: {
          d1_afternoon_enabled: boolean
          d1_afternoon_message: string
          d1_morning_enabled: boolean
          d1_morning_message: string
          day_of_enabled: boolean
          day_of_message: string
          enabled: boolean
          no_show_task_enabled: boolean
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          d1_afternoon_enabled?: boolean
          d1_afternoon_message?: string
          d1_morning_enabled?: boolean
          d1_morning_message?: string
          day_of_enabled?: boolean
          day_of_message?: string
          enabled?: boolean
          no_show_task_enabled?: boolean
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          d1_afternoon_enabled?: boolean
          d1_afternoon_message?: string
          d1_morning_enabled?: boolean
          d1_morning_message?: string
          day_of_enabled?: boolean
          day_of_message?: string
          enabled?: boolean
          no_show_task_enabled?: boolean
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      appointment_reminders: {
        Row: {
          appointment_at: string
          created_at: string
          finished_at: string | null
          id: string
          kind: string
          last_error: string | null
          lead_id: string
          organization_id: string
          result: Json | null
          scheduled_for: string
          started_at: string | null
          status: string
        }
        Insert: {
          appointment_at: string
          created_at?: string
          finished_at?: string | null
          id?: string
          kind: string
          last_error?: string | null
          lead_id: string
          organization_id: string
          result?: Json | null
          scheduled_for: string
          started_at?: string | null
          status?: string
        }
        Update: {
          appointment_at?: string
          created_at?: string
          finished_at?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          lead_id?: string
          organization_id?: string
          result?: Json | null
          scheduled_for?: string
          started_at?: string | null
          status?: string
        }
        Relationships: []
      }
      admin_credentials: {
        Row: {
          created_at: string
          email: string
          id: string
          password_hash: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          password_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          password_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      admin_sessions: {
        Row: {
          admin_email: string
          created_at: string
          expires_at: string
          id: string
          token: string
        }
        Insert: {
          admin_email: string
          created_at?: string
          expires_at: string
          id?: string
          token: string
        }
        Update: {
          admin_email?: string
          created_at?: string
          expires_at?: string
          id?: string
          token?: string
        }
        Relationships: []
      }
      announcement_dismissals: {
        Row: {
          announcement_id: string
          dismissed_at: string
          id: string
          user_id: string
        }
        Insert: {
          announcement_id: string
          dismissed_at?: string
          id?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          dismissed_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_dismissals_announcement_id_fkey"
            columns: ["announcement_id"]
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_dismissals_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "auth.users"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          content: string
          created_at: string | null
          created_by: string | null
          gif_url: string | null
          id: string
          is_active: boolean
          scheduled_at: string | null
          target_organization_id: string | null
          target_type: string
          template_type: string | null
          title: string
        }
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          gif_url?: string | null
          id?: string
          is_active?: boolean
          scheduled_at?: string | null
          target_organization_id?: string | null
          target_type?: string
          template_type?: string | null
          title: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          gif_url?: string | null
          id?: string
          is_active?: boolean
          scheduled_at?: string | null
          target_organization_id?: string | null
          target_type?: string
          template_type?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_target_organization_id_fkey"
            columns: ["target_organization_id"]
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "auth.users"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_distribution_settings: {
        Row: {
          capacity_enabled: boolean | null
          created_at: string
          id: string
          is_active: boolean
          is_paused: boolean
          max_capacity: number | null
          organization_id: string
          pause_reason: string | null
          pause_until: string | null
          priority_weight: number | null
          updated_at: string
          user_id: string
          working_hours: Json | null
        }
        Insert: {
          capacity_enabled?: boolean | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_paused?: boolean
          max_capacity?: number | null
          organization_id: string
          pause_reason?: string | null
          pause_until?: string | null
          priority_weight?: number | null
          updated_at?: string
          user_id: string
          working_hours?: Json | null
        }
        Update: {
          capacity_enabled?: boolean | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_paused?: boolean
          max_capacity?: number | null
          organization_id?: string
          pause_reason?: string | null
          pause_until?: string | null
          priority_weight?: number | null
          updated_at?: string
          user_id?: string
          working_hours?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_distribution_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      app_config: {
        Row: {
          config_key: string
          config_value: string
          created_at: string
          description: string | null
          id: string
          updated_at: string
        }
        Insert: {
          config_key: string
          config_value: string
          created_at?: string
          description?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          config_key?: string
          config_value?: string
          created_at?: string
          description?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      automation_logs: {
        Row: {
          actions_executed: Json | null
          conditions_met: boolean
          created_at: string
          error_message: string | null
          id: string
          lead_id: string | null
          organization_id: string
          rule_id: string
          status: string
          trigger_data: Json | null
        }
        Insert: {
          actions_executed?: Json | null
          conditions_met: boolean
          created_at?: string
          error_message?: string | null
          id?: string
          lead_id?: string | null
          organization_id: string
          rule_id: string
          status?: string
          trigger_data?: Json | null
        }
        Update: {
          actions_executed?: Json | null
          conditions_met?: boolean
          created_at?: string
          error_message?: string | null
          id?: string
          lead_id?: string | null
          organization_id?: string
          rule_id?: string
          status?: string
          trigger_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_logs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_logs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "automation_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_rules: {
        Row: {
          actions: Json
          conditions: Json
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          trigger_config: Json | null
          trigger_type: string
          updated_at: string
        }
        Insert: {
          actions?: Json
          conditions?: Json
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          trigger_config?: Json | null
          trigger_type: string
          updated_at?: string
        }
        Update: {
          actions?: Json
          conditions?: Json
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          trigger_config?: Json | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_rules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      consortium_administrators: {
        Row: {
          color: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
        }
        Relationships: []
      }
      consortium_commission_installments: {
        Row: {
          administrator_id: string | null
          amount: number
          commission_rule_id: string | null
          created_at: string
          due_month: string
          id: string
          n: number
          organization_id: string
          paid_on: string | null
          production_month: string
          received_on: string | null
          sale_id: string
          seller_amount: number
          seller_share_percent: number
          seller_user_id: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          administrator_id?: string | null
          amount: number
          commission_rule_id?: string | null
          created_at?: string
          due_month: string
          id?: string
          n: number
          organization_id: string
          paid_on?: string | null
          production_month: string
          received_on?: string | null
          sale_id: string
          seller_amount?: number
          seller_share_percent?: number
          seller_user_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          administrator_id?: string | null
          amount?: number
          commission_rule_id?: string | null
          created_at?: string
          due_month?: string
          id?: string
          n?: number
          organization_id?: string
          paid_on?: string | null
          production_month?: string
          received_on?: string | null
          sale_id?: string
          seller_amount?: number
          seller_share_percent?: number
          seller_user_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consortium_commission_installments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "consortium_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consortium_commission_installments_administrator_id_fkey"
            columns: ["administrator_id"]
            isOneToOne: false
            referencedRelation: "consortium_administrators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consortium_commission_installments_commission_rule_id_fkey"
            columns: ["commission_rule_id"]
            isOneToOne: false
            referencedRelation: "consortium_commission_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      consortium_commission_rules: {
        Row: {
          administrator_id: string | null
          asset_type: string | null
          chargeback: Json
          commission_percent: number
          created_at: string
          created_by: string | null
          id: string
          installment_percents: number[]
          is_active: boolean
          organization_id: string
          seller_share_percent: number
          seller_tiers: Json | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          administrator_id?: string | null
          asset_type?: string | null
          chargeback?: Json
          commission_percent: number
          created_at?: string
          created_by?: string | null
          id?: string
          installment_percents: number[]
          is_active?: boolean
          organization_id: string
          seller_share_percent?: number
          seller_tiers?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          administrator_id?: string | null
          asset_type?: string | null
          chargeback?: Json
          commission_percent?: number
          created_at?: string
          created_by?: string | null
          id?: string
          installment_percents?: number[]
          is_active?: boolean
          organization_id?: string
          seller_share_percent?: number
          seller_tiers?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consortium_commission_rules_administrator_id_fkey"
            columns: ["administrator_id"]
            isOneToOne: false
            referencedRelation: "consortium_administrators"
            referencedColumns: ["id"]
          },
        ]
      }
      consortium_plans: {
        Row: {
          adjustment_index: string
          admin_fee_percent: number
          administrator_id: string
          asset_type: string
          created_at: string
          created_by: string | null
          credit_max: number
          credit_min: number
          fixed_bid_percent: number | null
          id: string
          insurance_monthly_percent: number
          is_active: boolean
          max_embedded_bid_percent: number
          name: string
          notes: string | null
          organization_id: string
          reduced_installment_percent: number
          reserve_fund_percent: number
          terms: number[]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          adjustment_index?: string
          admin_fee_percent: number
          administrator_id: string
          asset_type: string
          created_at?: string
          created_by?: string | null
          credit_max: number
          credit_min: number
          fixed_bid_percent?: number | null
          id?: string
          insurance_monthly_percent?: number
          is_active?: boolean
          max_embedded_bid_percent?: number
          name: string
          notes?: string | null
          organization_id: string
          reduced_installment_percent?: number
          reserve_fund_percent?: number
          terms: number[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          adjustment_index?: string
          admin_fee_percent?: number
          administrator_id?: string
          asset_type?: string
          created_at?: string
          created_by?: string | null
          credit_max?: number
          credit_min?: number
          fixed_bid_percent?: number | null
          id?: string
          insurance_monthly_percent?: number
          is_active?: boolean
          max_embedded_bid_percent?: number
          name?: string
          notes?: string | null
          organization_id?: string
          reduced_installment_percent?: number
          reserve_fund_percent?: number
          terms?: number[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      consortium_proposals: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          first_viewed_at: string | null
          id: string
          last_viewed_at: string | null
          lead_id: string
          organization_id: string
          payload: Json
          token: string
          view_count: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          first_viewed_at?: string | null
          id?: string
          last_viewed_at?: string | null
          lead_id: string
          organization_id: string
          payload: Json
          token?: string
          view_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          first_viewed_at?: string | null
          id?: string
          last_viewed_at?: string | null
          lead_id?: string
          organization_id?: string
          payload?: Json
          token?: string
          view_count?: number
        }
        Relationships: []
      }
      consortium_sales: {
        Row: {
          adhesion_date: string
          administrator_id: string | null
          asset_type: string | null
          cancel_at_installment: number | null
          cancel_reason: string | null
          cancelled_on: string | null
          contract_number: string | null
          created_at: string
          created_by: string | null
          credit_amount: number
          first_installment_paid_on: string | null
          group_code: string | null
          id: string
          installment_amount: number | null
          lead_id: string
          organization_id: string
          quota_number: string | null
          seller_user_id: string | null
          status: string
          term_months: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          adhesion_date?: string
          administrator_id?: string | null
          asset_type?: string | null
          cancel_at_installment?: number | null
          cancel_reason?: string | null
          cancelled_on?: string | null
          contract_number?: string | null
          created_at?: string
          created_by?: string | null
          credit_amount: number
          first_installment_paid_on?: string | null
          group_code?: string | null
          id?: string
          installment_amount?: number | null
          lead_id: string
          organization_id: string
          quota_number?: string | null
          seller_user_id?: string | null
          status?: string
          term_months?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          adhesion_date?: string
          administrator_id?: string | null
          asset_type?: string | null
          cancel_at_installment?: number | null
          cancel_reason?: string | null
          cancelled_on?: string | null
          contract_number?: string | null
          created_at?: string
          created_by?: string | null
          credit_amount?: number
          first_installment_paid_on?: string | null
          group_code?: string | null
          id?: string
          installment_amount?: number | null
          lead_id?: string
          organization_id?: string
          quota_number?: string | null
          seller_user_id?: string | null
          status?: string
          term_months?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consortium_sales_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consortium_sales_administrator_id_fkey"
            columns: ["administrator_id"]
            isOneToOne: false
            referencedRelation: "consortium_administrators"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          ends_on: string
          format: string
          id: string
          metric: string
          name: string
          organization_id: string
          participant_user_ids: string[] | null
          prize: string | null
          reveal_on: string | null
          starts_on: string
          target: number | null
          team_ids: string[] | null
          winners: Json | null
        }
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          ends_on: string
          format: string
          id?: string
          metric: string
          name: string
          organization_id: string
          participant_user_ids?: string[] | null
          prize?: string | null
          reveal_on?: string | null
          starts_on: string
          target?: number | null
          team_ids?: string[] | null
          winners?: Json | null
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          ends_on?: string
          format?: string
          id?: string
          metric?: string
          name?: string
          organization_id?: string
          participant_user_ids?: string[] | null
          prize?: string | null
          reveal_on?: string | null
          starts_on?: string
          target?: number | null
          team_ids?: string[] | null
          winners?: Json | null
        }
        Relationships: []
      }
      conversation_responses: {
        Row: {
          created_at: string
          id: string
          inbound_at: string
          inbound_on: string
          instance_id: string
          is_first_response: boolean
          lead_id: string
          organization_id: string
          replied_at: string | null
          response_seconds: number | null
          seller_user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          inbound_at: string
          inbound_on: string
          instance_id: string
          is_first_response?: boolean
          lead_id: string
          organization_id: string
          replied_at?: string | null
          response_seconds?: number | null
          seller_user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          inbound_at?: string
          inbound_on?: string
          instance_id?: string
          is_first_response?: boolean
          lead_id?: string
          organization_id?: string
          replied_at?: string | null
          response_seconds?: number | null
          seller_user_id?: string
        }
        Relationships: []
      }
      commission_configs: {
        Row: {
          commission_type: string
          commission_value: number
          created_at: string
          id: string
          is_active: boolean
          organization_id: string
          updated_at: string
        }
        Insert: {
          commission_type?: string
          commission_value?: number
          created_at?: string
          id?: string
          is_active?: boolean
          organization_id: string
          updated_at?: string
        }
        Update: {
          commission_type?: string
          commission_value?: number
          created_at?: string
          id?: string
          is_active?: boolean
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_configs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      commissions: {
        Row: {
          commission_rate: number
          commission_type: string
          commission_value: number
          created_at: string
          id: string
          lead_id: string | null
          organization_id: string
          paid_at: string | null
          sale_value: number
          status: string
          user_id: string
        }
        Insert: {
          commission_rate: number
          commission_type: string
          commission_value: number
          created_at?: string
          id?: string
          lead_id?: string | null
          organization_id: string
          paid_at?: string | null
          sale_value: number
          status?: string
          user_id: string
        }
        Update: {
          commission_rate?: number
          commission_type?: string
          commission_value?: number
          created_at?: string
          id?: string
          lead_id?: string | null
          organization_id?: string
          paid_at?: string | null
          sale_value?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commissions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      facebook_integration_tokens: {
        Row: {
          created_at: string
          encrypted_access_token: string | null
          encrypted_page_access_token: string | null
          id: string
          integration_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          encrypted_access_token?: string | null
          encrypted_page_access_token?: string | null
          id?: string
          integration_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          encrypted_access_token?: string | null
          encrypted_page_access_token?: string | null
          id?: string
          integration_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "facebook_integration_tokens_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: true
            referencedRelation: "facebook_integrations"
            referencedColumns: ["id"]
          },
        ]
      }
      facebook_integrations: {
        Row: {
          ad_account_id: string | null
          ad_accounts: Json | null
          auth_type: string
          business_id: string | null
          business_name: string | null
          created_at: string
          expires_at: string | null
          id: string
          organization_id: string
          page_id: string | null
          page_name: string | null
          selected_form_id: string | null
          selected_form_name: string | null
          updated_at: string
          user_id: string
          webhook_verified: boolean | null
        }
        Insert: {
          ad_account_id?: string | null
          ad_accounts?: Json | null
          auth_type?: string
          business_id?: string | null
          business_name?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          organization_id: string
          page_id?: string | null
          page_name?: string | null
          selected_form_id?: string | null
          selected_form_name?: string | null
          updated_at?: string
          user_id: string
          webhook_verified?: boolean | null
        }
        Update: {
          ad_account_id?: string | null
          ad_accounts?: Json | null
          auth_type?: string
          business_id?: string | null
          business_name?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          organization_id?: string
          page_id?: string | null
          page_name?: string | null
          selected_form_id?: string | null
          selected_form_name?: string | null
          updated_at?: string
          user_id?: string
          webhook_verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "facebook_integrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      facebook_webhook_logs: {
        Row: {
          created_at: string
          error_message: string | null
          event_type: string
          facebook_lead_id: string | null
          form_id: string | null
          id: string
          lead_id: string | null
          organization_id: string
          page_id: string | null
          payload: Json | null
          status: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          event_type: string
          facebook_lead_id?: string | null
          form_id?: string | null
          id?: string
          lead_id?: string | null
          organization_id: string
          page_id?: string | null
          payload?: Json | null
          status?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_type?: string
          facebook_lead_id?: string | null
          form_id?: string | null
          id?: string
          lead_id?: string | null
          organization_id?: string
          page_id?: string | null
          payload?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "facebook_webhook_logs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facebook_webhook_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      form_webhook_logs: {
        Row: {
          created_at: string
          error_message: string | null
          event_type: string
          id: string
          lead_id: string | null
          organization_id: string
          payload: Json | null
          status: string
          webhook_token: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          event_type?: string
          id?: string
          lead_id?: string | null
          organization_id: string
          payload?: Json | null
          status?: string
          webhook_token: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_type?: string
          id?: string
          lead_id?: string | null
          organization_id?: string
          payload?: Json | null
          status?: string
          webhook_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_webhook_logs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_webhook_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_automation_rules: {
        Row: {
          actions: Json | null
          conditions: Json | null
          created_at: string
          funnel_stage_id: string
          id: string
          is_active: boolean
          sequence_order: number | null
          trigger_config: Json | null
          trigger_type: string
          updated_at: string
        }
        Insert: {
          actions?: Json | null
          conditions?: Json | null
          created_at?: string
          funnel_stage_id: string
          id?: string
          is_active?: boolean
          sequence_order?: number | null
          trigger_config?: Json | null
          trigger_type: string
          updated_at?: string
        }
        Update: {
          actions?: Json | null
          conditions?: Json | null
          created_at?: string
          funnel_stage_id?: string
          id?: string
          is_active?: boolean
          sequence_order?: number | null
          trigger_config?: Json | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "funnel_automation_rules_funnel_stage_id_fkey"
            columns: ["funnel_stage_id"]
            isOneToOne: false
            referencedRelation: "funnel_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_collaborators: {
        Row: {
          created_at: string
          funnel_id: string
          id: string
          organization_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          funnel_id: string
          id?: string
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          funnel_id?: string
          id?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "funnel_collaborators_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funnel_collaborators_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_permissions: {
        Row: {
          created_at: string | null
          funnel_id: string
          id: string
          organization_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          funnel_id: string
          id?: string
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          funnel_id?: string
          id?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "funnel_permissions_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funnel_permissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_source_mappings: {
        Row: {
          created_at: string
          funnel_id: string
          id: string
          organization_id: string
          source_identifier: string | null
          source_type: string
          target_stage_id: string
        }
        Insert: {
          created_at?: string
          funnel_id: string
          id?: string
          organization_id: string
          source_identifier?: string | null
          source_type: string
          target_stage_id: string
        }
        Update: {
          created_at?: string
          funnel_id?: string
          id?: string
          organization_id?: string
          source_identifier?: string | null
          source_type?: string
          target_stage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "funnel_source_mappings_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funnel_source_mappings_target_stage_id_fkey"
            columns: ["target_stage_id"]
            isOneToOne: false
            referencedRelation: "funnel_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_stage_history: {
        Row: {
          duration_in_previous_stage: number | null
          from_stage_id: string | null
          funnel_id: string | null
          id: string
          lead_id: string | null
          moved_at: string | null
          moved_by: string | null
          notes: string | null
          to_stage_id: string | null
        }
        Insert: {
          duration_in_previous_stage?: number | null
          from_stage_id?: string | null
          funnel_id?: string | null
          id?: string
          lead_id?: string | null
          moved_at?: string | null
          moved_by?: string | null
          notes?: string | null
          to_stage_id?: string | null
        }
        Update: {
          duration_in_previous_stage?: number | null
          from_stage_id?: string | null
          funnel_id?: string | null
          id?: string
          lead_id?: string | null
          moved_at?: string | null
          moved_by?: string | null
          notes?: string | null
          to_stage_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "funnel_stage_history_from_stage_id_fkey"
            columns: ["from_stage_id"]
            isOneToOne: false
            referencedRelation: "funnel_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funnel_stage_history_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funnel_stage_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funnel_stage_history_to_stage_id_fkey"
            columns: ["to_stage_id"]
            isOneToOne: false
            referencedRelation: "funnel_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_stages: {
        Row: {
          automation_enabled: boolean
          color: string
          created_at: string
          default_value: number | null
          description: string | null
          funnel_id: string
          icon: string | null
          id: string
          is_final: boolean
          linked_event: string | null
          max_days_in_stage: number | null
          name: string
          position: number
          required_fields: Json | null
          stage_config: Json | null
          stage_type: string
          updated_at: string
        }
        Insert: {
          automation_enabled?: boolean
          color?: string
          created_at?: string
          default_value?: number | null
          description?: string | null
          funnel_id: string
          icon?: string | null
          id?: string
          is_final?: boolean
          linked_event?: string | null
          max_days_in_stage?: number | null
          name: string
          position: number
          required_fields?: Json | null
          stage_config?: Json | null
          stage_type?: string
          updated_at?: string
        }
        Update: {
          automation_enabled?: boolean
          color?: string
          created_at?: string
          default_value?: number | null
          description?: string | null
          funnel_id?: string
          icon?: string | null
          id?: string
          is_final?: boolean
          linked_event?: string | null
          max_days_in_stage?: number | null
          name?: string
          position?: number
          required_fields?: Json | null
          stage_config?: Json | null
          stage_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "funnel_stages_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          created_at: string
          current_value: number
          deadline: string | null
          id: string
          organization_id: string
          target_value: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          current_value?: number
          deadline?: string | null
          id?: string
          organization_id: string
          target_value?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_value?: number
          deadline?: string | null
          id?: string
          organization_id?: string
          target_value?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_integrations: {
        Row: {
          calendar_id: string | null
          created_at: string | null
          id: string
          is_active: boolean | null
          organization_id: string
          token_expires_at: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          calendar_id?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          organization_id: string
          token_expires_at: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          calendar_id?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          organization_id?: string
          token_expires_at?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_integrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_tokens: {
        Row: {
          created_at: string | null
          encrypted_access_token: string
          encrypted_refresh_token: string
          id: string
          integration_id: string
          token_expires_at: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          encrypted_access_token: string
          encrypted_refresh_token: string
          id?: string
          integration_id: string
          token_expires_at: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          encrypted_access_token?: string
          encrypted_refresh_token?: string
          id?: string
          integration_id?: string
          token_expires_at?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_tokens_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: true
            referencedRelation: "google_calendar_integrations"
            referencedColumns: ["id"]
          },
        ]
      }
      impersonation_logs: {
        Row: {
          actor_user_id: string
          ended_at: string | null
          id: string
          reason: string
          started_at: string
          target_organization_id: string | null
          target_user_id: string
          user_agent: string | null
        }
        Insert: {
          actor_user_id: string
          ended_at?: string | null
          id?: string
          reason: string
          started_at?: string
          target_organization_id?: string | null
          target_user_id: string
          user_agent?: string | null
        }
        Update: {
          actor_user_id?: string
          ended_at?: string | null
          id?: string
          reason?: string
          started_at?: string
          target_organization_id?: string | null
          target_user_id?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      items: {
        Row: {
          cost_price: number
          created_at: string
          description: string | null
          duration: string | null
          icon: string | null
          id: string
          item_type: string
          name: string
          organization_id: string
          profit_margin: number | null
          resource: string | null
          sale_price: number
          stock_quantity: number | null
          updated_at: string
        }
        Insert: {
          cost_price?: number
          created_at?: string
          description?: string | null
          duration?: string | null
          icon?: string | null
          id?: string
          item_type: string
          name: string
          organization_id: string
          profit_margin?: number | null
          resource?: string | null
          sale_price?: number
          stock_quantity?: number | null
          updated_at?: string
        }
        Update: {
          cost_price?: number
          created_at?: string
          description?: string | null
          duration?: string | null
          icon?: string | null
          id?: string
          item_type?: string
          name?: string
          organization_id?: string
          profit_margin?: number | null
          resource?: string | null
          sale_price?: number
          stock_quantity?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_boards: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name?: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_boards_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_card_assignees: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          card_id: string
          completed_at: string | null
          id: string
          is_completed: boolean | null
          user_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          card_id: string
          completed_at?: string | null
          id?: string
          is_completed?: boolean | null
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          card_id?: string
          completed_at?: string | null
          id?: string
          is_completed?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_card_assignees_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "kanban_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_cards: {
        Row: {
          calendar_event_id: string | null
          calendar_event_link: string | null
          column_id: string
          content: string
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          estimated_time: number | null
          id: string
          is_collaborative: boolean
          lead_id: string | null
          position: number
          requires_all_approval: boolean
          timer_start_column_id: string | null
          timer_started_at: string | null
          updated_at: string
        }
        Insert: {
          calendar_event_id?: string | null
          calendar_event_link?: string | null
          column_id: string
          content: string
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          estimated_time?: number | null
          id?: string
          is_collaborative?: boolean
          lead_id?: string | null
          position?: number
          requires_all_approval?: boolean
          timer_start_column_id?: string | null
          timer_started_at?: string | null
          updated_at?: string
        }
        Update: {
          calendar_event_id?: string | null
          calendar_event_link?: string | null
          column_id?: string
          content?: string
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          estimated_time?: number | null
          id?: string
          is_collaborative?: boolean
          lead_id?: string | null
          position?: number
          requires_all_approval?: boolean
          timer_start_column_id?: string | null
          timer_started_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_cards_column_id_fkey"
            columns: ["column_id"]
            isOneToOne: false
            referencedRelation: "kanban_columns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_cards_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_columns: {
        Row: {
          auto_delete_enabled: boolean
          auto_delete_hours: number | null
          block_backward_movement: boolean
          board_id: string
          created_at: string
          id: string
          is_completion_stage: boolean
          position: number
          stage_color: string | null
          title: string
        }
        Insert: {
          auto_delete_enabled?: boolean
          auto_delete_hours?: number | null
          block_backward_movement?: boolean
          board_id: string
          created_at?: string
          id?: string
          is_completion_stage?: boolean
          position?: number
          stage_color?: string | null
          title: string
        }
        Update: {
          auto_delete_enabled?: boolean
          auto_delete_hours?: number | null
          block_backward_movement?: boolean
          board_id?: string
          created_at?: string
          id?: string
          is_completion_stage?: boolean
          position?: number
          stage_color?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_columns_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "kanban_boards"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          activity_type: string
          attachment_name: string | null
          attachment_url: string | null
          content: string
          created_at: string
          id: string
          lead_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          activity_type: string
          attachment_name?: string | null
          attachment_url?: string | null
          content: string
          created_at?: string
          id?: string
          lead_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_type?: string
          attachment_name?: string | null
          attachment_url?: string | null
          content?: string
          created_at?: string
          id?: string
          lead_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_consortium_profiles: {
        Row: {
          asset_type: string | null
          bid_amount: number | null
          bid_percent: number | null
          desired_credit: number | null
          desired_term_months: number | null
          lead_id: string
          max_installment: number | null
          organization_id: string
          purchase_timeframe: string | null
          updated_at: string
          updated_by: string | null
          uses_fgts: boolean | null
        }
        Insert: {
          asset_type?: string | null
          bid_amount?: number | null
          bid_percent?: number | null
          desired_credit?: number | null
          desired_term_months?: number | null
          lead_id: string
          max_installment?: number | null
          organization_id: string
          purchase_timeframe?: string | null
          updated_at?: string
          updated_by?: string | null
          uses_fgts?: boolean | null
        }
        Update: {
          asset_type?: string | null
          bid_amount?: number | null
          bid_percent?: number | null
          desired_credit?: number | null
          desired_term_months?: number | null
          lead_id?: string
          max_installment?: number | null
          organization_id?: string
          purchase_timeframe?: string | null
          updated_at?: string
          updated_by?: string | null
          uses_fgts?: boolean | null
        }
        Relationships: []
      }
      lead_distribution_configs: {
        Row: {
          auto_redistribute: boolean
          created_at: string
          description: string | null
          distribution_method: string
          distribution_weights: Json
          eligible_agents: string[] | null
          filter_rules: Json | null
          funnel_id: string | null
          funnel_stage_id: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          redistribution_timeout_minutes: number | null
          smart_rules: Json | null
          source_identifiers: Json | null
          source_type: string
          team_id: string | null
          triggers: Json
          updated_at: string
        }
        Insert: {
          auto_redistribute?: boolean
          created_at?: string
          description?: string | null
          distribution_method?: string
          distribution_weights?: Json
          eligible_agents?: string[] | null
          filter_rules?: Json | null
          funnel_id?: string | null
          funnel_stage_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id: string
          redistribution_timeout_minutes?: number | null
          smart_rules?: Json | null
          source_identifiers?: Json | null
          source_type?: string
          team_id?: string | null
          triggers?: Json
          updated_at?: string
        }
        Update: {
          auto_redistribute?: boolean
          created_at?: string
          description?: string | null
          distribution_method?: string
          distribution_weights?: Json
          eligible_agents?: string[] | null
          filter_rules?: Json | null
          funnel_id?: string | null
          funnel_stage_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          redistribution_timeout_minutes?: number | null
          smart_rules?: Json | null
          source_identifiers?: Json | null
          source_type?: string
          team_id?: string | null
          triggers?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_distribution_configs_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_distribution_configs_funnel_stage_id_fkey"
            columns: ["funnel_stage_id"]
            isOneToOne: false
            referencedRelation: "funnel_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_distribution_configs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_distribution_configs_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_distribution_history: {
        Row: {
          batch_id: string | null
          config_id: string | null
          created_at: string
          distribution_method: string
          from_user_id: string | null
          id: string
          is_redistribution: boolean
          lead_id: string
          organization_id: string
          redistribution_reason: string | null
          source_type: string | null
          to_user_id: string
          trigger_source: string
        }
        Insert: {
          batch_id?: string | null
          config_id?: string | null
          created_at?: string
          distribution_method: string
          from_user_id?: string | null
          id?: string
          is_redistribution?: boolean
          lead_id: string
          organization_id: string
          redistribution_reason?: string | null
          source_type?: string | null
          to_user_id: string
          trigger_source: string
        }
        Update: {
          batch_id?: string | null
          config_id?: string | null
          created_at?: string
          distribution_method?: string
          from_user_id?: string | null
          id?: string
          is_redistribution?: boolean
          lead_id?: string
          organization_id?: string
          redistribution_reason?: string | null
          source_type?: string | null
          to_user_id?: string
          trigger_source?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_distribution_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_distribution_history_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_items: {
        Row: {
          created_at: string
          id: string
          item_id: string
          lead_id: string
          quantity: number
          total_price: number
          unit_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          lead_id: string
          quantity?: number
          total_price?: number
          unit_price?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          lead_id?: string
          quantity?: number
          total_price?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_items_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_tag_assignments: {
        Row: {
          created_at: string
          id: string
          lead_id: string
          tag_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          lead_id: string
          tag_id: string
        }
        Update: {
          created_at?: string
          id?: string
          lead_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_tag_assignments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_tag_assignments_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "lead_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_tags: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_tags_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          additional_data: Json | null
          aguardando_resposta_desde: string | null
          avatar_url: string | null
          calendar_event_id: string | null
          created_at: string
          data_agendamento_reuniao: string | null
          data_agendamento_venda: string | null
          data_conclusao: string | null
          data_inicio: string | null
          descricao_negocio: string | null
          duplicate_attempts_count: number | null
          duplicate_attempts_history: Json | null
          email: string | null
          empresa: string | null
          facebook_lead_id: string | null
          funnel_id: string | null
          funnel_stage_id: string | null
          id: string
          idade: number | null
          is_online: boolean | null
          last_duplicate_attempt_at: string | null
          last_message_at: string | null
          last_seen: string | null
          lead_score: number
          nome_lead: string
          organization_id: string | null
          position: number | null
          responsavel: string | null
          responsavel_user_id: string | null
          source: string | null
          stage: string | null
          status_reuniao: string | null
          telefone_lead: string
          updated_at: string
          valor: number | null
          whatsapp_instance_id: string | null
        }
        Insert: {
          additional_data?: Json | null
          aguardando_resposta_desde?: string | null
          avatar_url?: string | null
          calendar_event_id?: string | null
          created_at?: string
          data_agendamento_reuniao?: string | null
          data_agendamento_venda?: string | null
          data_conclusao?: string | null
          data_inicio?: string | null
          descricao_negocio?: string | null
          duplicate_attempts_count?: number | null
          duplicate_attempts_history?: Json | null
          email?: string | null
          empresa?: string | null
          facebook_lead_id?: string | null
          funnel_id?: string | null
          funnel_stage_id?: string | null
          id?: string
          idade?: number | null
          is_online?: boolean | null
          last_duplicate_attempt_at?: string | null
          last_message_at?: string | null
          last_seen?: string | null
          lead_score?: number
          nome_lead: string
          organization_id?: string | null
          position?: number | null
          responsavel?: string | null
          responsavel_user_id?: string | null
          source?: string | null
          stage?: string | null
          status_reuniao?: string | null
          telefone_lead: string
          updated_at?: string
          valor?: number | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          additional_data?: Json | null
          aguardando_resposta_desde?: string | null
          avatar_url?: string | null
          calendar_event_id?: string | null
          created_at?: string
          data_agendamento_reuniao?: string | null
          data_agendamento_venda?: string | null
          data_conclusao?: string | null
          data_inicio?: string | null
          descricao_negocio?: string | null
          duplicate_attempts_count?: number | null
          duplicate_attempts_history?: Json | null
          email?: string | null
          empresa?: string | null
          facebook_lead_id?: string | null
          funnel_id?: string | null
          funnel_stage_id?: string | null
          id?: string
          idade?: number | null
          is_online?: boolean | null
          last_duplicate_attempt_at?: string | null
          last_message_at?: string | null
          last_seen?: string | null
          lead_score?: number
          nome_lead?: string
          organization_id?: string | null
          position?: number | null
          responsavel?: string | null
          responsavel_user_id?: string | null
          source?: string | null
          stage?: string | null
          status_reuniao?: string | null
          telefone_lead?: string
          updated_at?: string
          valor?: number | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_funnel_stage_id_fkey"
            columns: ["funnel_stage_id"]
            isOneToOne: false
            referencedRelation: "funnel_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      mensagens_chat: {
        Row: {
          corpo_mensagem: string
          created_at: string
          data_hora: string
          direcao: string
          evolution_message_id: string | null
          id: string
          id_lead: string
          media_metadata: Json | null
          media_type: string | null
          media_url: string | null
          quoted_message_id: string | null
          status_entrega: string | null
          whatsapp_instance_id: string | null
        }
        Insert: {
          corpo_mensagem: string
          created_at?: string
          data_hora?: string
          direcao: string
          evolution_message_id?: string | null
          id?: string
          id_lead: string
          media_metadata?: Json | null
          media_type?: string | null
          media_url?: string | null
          quoted_message_id?: string | null
          status_entrega?: string | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          corpo_mensagem?: string
          created_at?: string
          data_hora?: string
          direcao?: string
          evolution_message_id?: string | null
          id?: string
          id_lead?: string
          media_metadata?: Json | null
          media_type?: string | null
          media_url?: string | null
          quoted_message_id?: string | null
          status_entrega?: string | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mensagens_chat_id_lead_fkey"
            columns: ["id_lead"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mensagens_chat_quoted_message_id_fkey"
            columns: ["quoted_message_id"]
            isOneToOne: false
            referencedRelation: "mensagens_chat"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "mensagens_chat"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_conversion_logs: {
        Row: {
          created_at: string
          error_message: string | null
          event_id: string | null
          event_name: string
          events_received: number | null
          funnel_id: string | null
          id: string
          lead_id: string | null
          organization_id: string
          pixel_id: string
          request_payload: Json | null
          response_payload: Json | null
          status: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          event_id?: string | null
          event_name: string
          events_received?: number | null
          funnel_id?: string | null
          id?: string
          lead_id?: string | null
          organization_id: string
          pixel_id: string
          request_payload?: Json | null
          response_payload?: Json | null
          status?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_id?: string | null
          event_name?: string
          events_received?: number | null
          funnel_id?: string | null
          id?: string
          lead_id?: string | null
          organization_id?: string
          pixel_id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_conversion_logs_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_conversion_logs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_conversion_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_pixel_integrations: {
        Row: {
          access_token: string
          created_at: string
          funnel_id: string | null
          id: string
          is_active: boolean
          organization_id: string
          pixel_id: string
          updated_at: string
        }
        Insert: {
          access_token: string
          created_at?: string
          funnel_id?: string | null
          id?: string
          is_active?: boolean
          organization_id: string
          pixel_id: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          created_at?: string
          funnel_id?: string | null
          id?: string
          is_active?: boolean
          organization_id?: string
          pixel_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_pixel_integrations_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "sales_funnels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_pixel_integrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          card_id: string | null
          created_at: string
          due_date: string | null
          from_user_id: string | null
          id: string
          lead_id: string | null
          message: string
          read: boolean
          time_estimate: number | null
          title: string
          type: string
          updated_at: string
          user_id: string
          viewed_at: string | null
        }
        Insert: {
          card_id?: string | null
          created_at?: string
          due_date?: string | null
          from_user_id?: string | null
          id?: string
          lead_id?: string | null
          message: string
          read?: boolean
          time_estimate?: number | null
          title: string
          type: string
          updated_at?: string
          user_id: string
          viewed_at?: string | null
        }
        Update: {
          card_id?: string | null
          created_at?: string
          due_date?: string | null
          from_user_id?: string | null
          id?: string
          lead_id?: string | null
          message?: string
          read?: boolean
          time_estimate?: number | null
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_custom_roles: {
        Row: {
          can_assign_leads: boolean | null
          can_create_leads: boolean | null
          can_create_tasks: boolean | null
          can_delete_leads: boolean | null
          can_delete_tasks: boolean | null
          can_edit_all_tasks: boolean | null
          can_edit_leads: boolean | null
          can_edit_own_tasks: boolean | null
          can_manage_automations: boolean | null
          can_manage_collaborators: boolean | null
          can_manage_integrations: boolean | null
          can_manage_tags: boolean | null
          can_move_leads_pipeline: boolean | null
          can_send_messages: boolean | null
          can_view_all_conversations: boolean | null
          can_view_all_leads: boolean | null
          can_view_assigned_leads: boolean | null
          can_view_chat: boolean | null
          can_view_kanban: boolean | null
          can_view_pipeline: boolean | null
          can_view_reports: boolean | null
          can_view_team_leads: boolean | null
          color: string | null
          created_at: string | null
          description: string | null
          id: string
          name: string
          organization_id: string
          updated_at: string | null
        }
        Insert: {
          can_assign_leads?: boolean | null
          can_create_leads?: boolean | null
          can_create_tasks?: boolean | null
          can_delete_leads?: boolean | null
          can_delete_tasks?: boolean | null
          can_edit_all_tasks?: boolean | null
          can_edit_leads?: boolean | null
          can_edit_own_tasks?: boolean | null
          can_manage_automations?: boolean | null
          can_manage_collaborators?: boolean | null
          can_manage_integrations?: boolean | null
          can_manage_tags?: boolean | null
          can_move_leads_pipeline?: boolean | null
          can_send_messages?: boolean | null
          can_view_all_conversations?: boolean | null
          can_view_all_leads?: boolean | null
          can_view_assigned_leads?: boolean | null
          can_view_chat?: boolean | null
          can_view_kanban?: boolean | null
          can_view_pipeline?: boolean | null
          can_view_reports?: boolean | null
          can_view_team_leads?: boolean | null
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          organization_id: string
          updated_at?: string | null
        }
        Update: {
          can_assign_leads?: boolean | null
          can_create_leads?: boolean | null
          can_create_tasks?: boolean | null
          can_delete_leads?: boolean | null
          can_delete_tasks?: boolean | null
          can_edit_all_tasks?: boolean | null
          can_edit_leads?: boolean | null
          can_edit_own_tasks?: boolean | null
          can_manage_automations?: boolean | null
          can_manage_collaborators?: boolean | null
          can_manage_integrations?: boolean | null
          can_manage_tags?: boolean | null
          can_move_leads_pipeline?: boolean | null
          can_send_messages?: boolean | null
          can_view_all_conversations?: boolean | null
          can_view_all_leads?: boolean | null
          can_view_assigned_leads?: boolean | null
          can_view_chat?: boolean | null
          can_view_kanban?: boolean | null
          can_view_pipeline?: boolean | null
          can_view_reports?: boolean | null
          can_view_team_leads?: boolean | null
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_custom_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          custom_role_id: string | null
          display_name: string | null
          email: string | null
          id: string
          is_active: boolean | null
          organization_id: string
          role: Database["public"]["Enums"]["organization_role"]
          user_id: string | null
        }
        Insert: {
          created_at?: string
          custom_role_id?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          organization_id: string
          role?: Database["public"]["Enums"]["organization_role"]
          user_id?: string | null
        }
        Update: {
          created_at?: string
          custom_role_id?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          organization_id?: string
          role?: Database["public"]["Enums"]["organization_role"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_custom_role_id_fkey"
            columns: ["custom_role_id"]
            isOneToOne: false
            referencedRelation: "organization_custom_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_settings: {
        Row: {
          consortium_sale_counts_on: string
          organization_id: string
          ranking_show_values: boolean
          segment: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          consortium_sale_counts_on?: string
          organization_id: string
          ranking_show_values?: boolean
          segment?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          consortium_sale_counts_on?: string
          organization_id?: string
          ranking_show_values?: boolean
          segment?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      pinned_messages: {
        Row: {
          created_at: string
          id: string
          lead_id: string
          message_id: string
          pinned_by: string
        }
        Insert: {
          created_at?: string
          id?: string
          lead_id: string
          message_id: string
          pinned_by: string
        }
        Update: {
          created_at?: string
          id?: string
          lead_id?: string
          message_id?: string
          pinned_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "pinned_messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pinned_messages_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "mensagens_chat"
            referencedColumns: ["id"]
          },
        ]
      }
      production_blocks: {
        Row: {
          auto_recurring: boolean | null
          created_at: string | null
          end_date: string | null
          id: string
          is_closed: boolean | null
          month: number
          notes: string | null
          organization_id: string
          previous_month_profit: number | null
          profit_change_percentage: number | null
          profit_change_value: number | null
          recurrence_day: number | null
          start_date: string | null
          total_cost: number | null
          total_profit: number | null
          total_revenue: number | null
          total_sales: number | null
          updated_at: string | null
          year: number
        }
        Insert: {
          auto_recurring?: boolean | null
          created_at?: string | null
          end_date?: string | null
          id?: string
          is_closed?: boolean | null
          month: number
          notes?: string | null
          organization_id: string
          previous_month_profit?: number | null
          profit_change_percentage?: number | null
          profit_change_value?: number | null
          recurrence_day?: number | null
          start_date?: string | null
          total_cost?: number | null
          total_profit?: number | null
          total_revenue?: number | null
          total_sales?: number | null
          updated_at?: string | null
          year: number
        }
        Update: {
          auto_recurring?: boolean | null
          created_at?: string | null
          end_date?: string | null
          id?: string
          is_closed?: boolean | null
          month?: number
          notes?: string | null
          organization_id?: string
          previous_month_profit?: number | null
          profit_change_percentage?: number | null
          profit_change_value?: number | null
          recurrence_day?: number | null
          start_date?: string | null
          total_cost?: number | null
          total_profit?: number | null
          total_revenue?: number | null
          total_sales?: number | null
          updated_at?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "production_blocks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      production_expenses: {
        Row: {
          id: string
          organization_id: string
          production_block_id: string
          category: string
          description: string | null
          amount: number
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          production_block_id: string
          category?: string
          description?: string | null
          amount: number
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          production_block_id?: string
          category?: string
          description?: string | null
          amount?: number
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "production_expenses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_expenses_production_block_id_fkey"
            columns: ["production_block_id"]
            isOneToOne: false
            referencedRelation: "production_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          button_click_sound_enabled: boolean | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          job_title: string | null
          notification_sound_enabled: boolean | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          button_click_sound_enabled?: boolean | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          job_title?: string | null
          notification_sound_enabled?: boolean | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          button_click_sound_enabled?: boolean | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          job_title?: string | null
          notification_sound_enabled?: boolean | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      score_events: {
        Row: {
          amount: number | null
          created_at: string
          details: Json
          event_kind: string
          id: string
          lead_id: string | null
          occurred_at: string
          occurred_on: string
          organization_id: string
          points: number
          source_id: string
          source_table: string
          user_id: string
          void_reason: string | null
          voided_at: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          details?: Json
          event_kind: string
          id?: string
          lead_id?: string | null
          occurred_at: string
          occurred_on: string
          organization_id: string
          points?: number
          source_id: string
          source_table: string
          user_id: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          details?: Json
          event_kind?: string
          id?: string
          lead_id?: string | null
          occurred_at?: string
          occurred_on?: string
          organization_id?: string
          points?: number
          source_id?: string
          source_table?: string
          user_id?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: []
      }
      score_rules: {
        Row: {
          daily_cap: number | null
          enabled: boolean
          event_kind: string
          organization_id: string
          points: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          daily_cap?: number | null
          enabled?: boolean
          event_kind: string
          organization_id: string
          points: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          daily_cap?: number | null
          enabled?: boolean
          event_kind?: string
          organization_id?: string
          points?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      seller_goals: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          metric: string
          month: string
          organization_id: string
          scope: string
          scope_id: string | null
          target: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          metric: string
          month: string
          organization_id: string
          scope: string
          scope_id?: string | null
          target: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          metric?: string
          month?: string
          organization_id?: string
          scope?: string
          scope_id?: string | null
          target?: number
        }
        Relationships: []
      }
      sales_funnels: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          icon_color: string | null
          id: string
          is_active: boolean
          is_default: boolean
          is_restricted: boolean
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          icon_color?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          is_restricted?: boolean
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          icon_color?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          is_restricted?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_funnels_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          amount: number | null
          created_at: string | null
          end_date: string | null
          extra_collaborators: number | null
          id: string
          mp_payer_email: string | null
          mp_preapproval_id: string | null
          organization_id: string | null
          plan_id: string
          start_date: string | null
          status: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          amount?: number | null
          created_at?: string | null
          end_date?: string | null
          extra_collaborators?: number | null
          id?: string
          mp_payer_email?: string | null
          mp_preapproval_id?: string | null
          organization_id?: string | null
          plan_id: string
          start_date?: string | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          amount?: number | null
          created_at?: string | null
          end_date?: string | null
          extra_collaborators?: number | null
          id?: string
          mp_payer_email?: string | null
          mp_preapproval_id?: string | null
          organization_id?: string | null
          plan_id?: string
          start_date?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      super_admins_list: {
        Row: {
          email: string | null
          user_id: string
        }
        Insert: {
          email?: string | null
          user_id: string
        }
        Update: {
          email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      system_activities: {
        Row: {
          activity_type: string
          created_at: string
          description: string
          id: string
          lead_id: string | null
          metadata: Json | null
          organization_id: string
          user_id: string
        }
        Insert: {
          activity_type: string
          created_at?: string
          description: string
          id?: string
          lead_id?: string | null
          metadata?: Json | null
          organization_id: string
          user_id: string
        }
        Update: {
          activity_type?: string
          created_at?: string
          description?: string
          id?: string
          lead_id?: string | null
          metadata?: Json | null
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_activities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      team_goals: {
        Row: {
          created_at: string
          current_value: number
          end_date: string
          goal_type: string
          id: string
          organization_id: string
          period_type: string
          start_date: string
          target_value: number
          team_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_value?: number
          end_date: string
          goal_type: string
          id?: string
          organization_id: string
          period_type?: string
          start_date: string
          target_value?: number
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_value?: number
          end_date?: string
          goal_type?: string
          id?: string
          organization_id?: string
          period_type?: string
          start_date?: string
          target_value?: number
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_goals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          id: string
          joined_at: string
          role: string | null
          team_id: string
          user_id: string
        }
        Insert: {
          id?: string
          joined_at?: string
          role?: string | null
          team_id: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          role?: string | null
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          avatar_url: string | null
          color: string | null
          created_at: string
          description: string | null
          id: string
          leader_id: string | null
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          leader_id?: string | null
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          leader_id?: string | null
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_achievements: {
        Row: {
          code: string
          details: Json
          earned_at: string
          id: string
          organization_id: string
          period_key: string
          user_id: string
        }
        Insert: {
          code: string
          details?: Json
          earned_at?: string
          id?: string
          organization_id: string
          period_key?: string
          user_id: string
        }
        Update: {
          code?: string
          details?: Json
          earned_at?: string
          id?: string
          organization_id?: string
          period_key?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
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
      user_section_access: {
        Row: {
          created_at: string | null
          id: string
          is_enabled: boolean
          section_key: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_enabled?: boolean
          section_key: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_enabled?: boolean
          section_key?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          created_at: string
          duration_minutes: number | null
          id: string
          login_at: string
          logout_at: string | null
          organization_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          duration_minutes?: number | null
          id?: string
          login_at?: string
          logout_at?: string | null
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number | null
          id?: string
          login_at?: string
          logout_at?: string | null
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_configs: {
        Row: {
          created_at: string
          default_responsible_user_id: string | null
          funnel_id: string | null
          funnel_stage_id: string | null
          id: string
          is_active: boolean
          name: string | null
          organization_id: string
          tag_id: string | null
          updated_at: string
          webhook_token: string
        }
        Insert: {
          created_at?: string
          default_responsible_user_id?: string | null
          funnel_id?: string | null
          funnel_stage_id?: string | null
          id?: string
          is_active?: boolean
          name?: string | null
          organization_id: string
          tag_id?: string | null
          updated_at?: string
          webhook_token?: string
        }
        Update: {
          created_at?: string
          default_responsible_user_id?: string | null
          funnel_id?: string | null
          funnel_stage_id?: string | null
          id?: string
          is_active?: boolean
          name?: string | null
          organization_id?: string
          tag_id?: string | null
          updated_at?: string
          webhook_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_configs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_configs_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "lead_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_logs: {
        Row: {
          created_at: string
          direction: string | null
          error_message: string | null
          event_type: string
          id: string
          instance_name: string
          message_content: string | null
          message_type: string | null
          organization_id: string
          payload: Json | null
          remote_jid: string | null
          sender_name: string | null
          status: string
        }
        Insert: {
          created_at?: string
          direction?: string | null
          error_message?: string | null
          event_type: string
          id?: string
          instance_name: string
          message_content?: string | null
          message_type?: string | null
          organization_id: string
          payload?: Json | null
          remote_jid?: string | null
          sender_name?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          direction?: string | null
          error_message?: string | null
          event_type?: string
          id?: string
          instance_name?: string
          message_content?: string | null
          message_type?: string | null
          organization_id?: string
          payload?: Json | null
          remote_jid?: string | null
          sender_name?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_queue: {
        Row: {
          attempts: number
          created_at: string
          error_message: string | null
          id: string
          max_attempts: number
          organization_id: string | null
          payload: Json
          processed_at: string | null
          status: string
          webhook_type: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          id?: string
          max_attempts?: number
          organization_id?: string | null
          payload: Json
          processed_at?: string | null
          status?: string
          webhook_type: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          id?: string
          max_attempts?: number
          organization_id?: string | null
          payload?: Json
          processed_at?: string | null
          status?: string
          webhook_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_queue_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_goals: {
        Row: {
          created_at: string
          id: string
          month: number
          organization_id: string
          target_value: number
          updated_at: string
          year: number
        }
        Insert: {
          created_at?: string
          id?: string
          month: number
          organization_id: string
          target_value?: number
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          id?: string
          month?: number
          organization_id?: string
          target_value?: number
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "appointment_goals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      broadcast_contacts: {
        Row: {
          broadcast_id: string
          created_at: string
          error_message: string | null
          id: string
          lead_id: string
          name: string
          phone: string
          sent_at: string | null
          status: string
        }
        Insert: {
          broadcast_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          lead_id: string
          name: string
          phone: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          broadcast_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          lead_id?: string
          name?: string
          phone?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "broadcast_contacts_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "broadcasts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "broadcast_contacts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      broadcasts: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string
          delay_seconds: number
          error_count: number
          id: string
          message_text: string
          name: string
          organization_id: string
          sent_count: number
          status: string
          total_contacts: number
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by: string
          delay_seconds?: number
          error_count?: number
          id?: string
          message_text: string
          name: string
          organization_id: string
          sent_count?: number
          status?: string
          total_contacts?: number
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string
          delay_seconds?: number
          error_count?: number
          id?: string
          message_text?: string
          name?: string
          organization_id?: string
          sent_count?: number
          status?: string
          total_contacts?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "broadcasts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_channel_memberships: {
        Row: {
          created_at: string
          last_message_at: string | null
          lead_id: string
          organization_id: string
          source: string
          transferred_at: string | null
          transferred_by_user_id: string | null
          transferred_from_instance_id: string | null
          whatsapp_instance_id: string
        }
        Insert: {
          created_at?: string
          last_message_at?: string | null
          lead_id: string
          organization_id: string
          source: string
          transferred_at?: string | null
          transferred_by_user_id?: string | null
          transferred_from_instance_id?: string | null
          whatsapp_instance_id: string
        }
        Update: {
          created_at?: string
          last_message_at?: string | null
          lead_id?: string
          organization_id?: string
          source?: string
          transferred_at?: string | null
          transferred_by_user_id?: string | null
          transferred_from_instance_id?: string | null
          whatsapp_instance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_channel_memberships_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_channel_memberships_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      ranking_competitions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          organization_id: string
          reveal_at: string | null
          revealed_at: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          organization_id: string
          reveal_at?: string | null
          revealed_at?: string | null
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          organization_id?: string
          reveal_at?: string | null
          revealed_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ranking_competitions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      redistribution_batches: {
        Row: {
          batch_type: string
          config_id: string | null
          created_at: string
          created_by: string | null
          id: string
          organization_id: string
          status: string
          total_leads: number
        }
        Insert: {
          batch_type: string
          config_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          organization_id: string
          status?: string
          total_leads?: number
        }
        Update: {
          batch_type?: string
          config_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          organization_id?: string
          status?: string
          total_leads?: number
        }
        Relationships: [
          {
            foreignKeyName: "redistribution_batches_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "lead_distribution_configs"
            referencedColumns: ["id"]
          },
        ]
      }
      task_completion_logs: {
        Row: {
          base_points: number
          bonus_due_date: number
          bonus_timer: number
          card_id: string
          completed_at: string
          had_due_date: boolean
          had_timer: boolean
          id: string
          organization_id: string
          user_id: string
          was_on_time_due_date: boolean
          was_on_time_timer: boolean
        }
        Insert: {
          base_points?: number
          bonus_due_date?: number
          bonus_timer?: number
          card_id: string
          completed_at?: string
          had_due_date?: boolean
          had_timer?: boolean
          id?: string
          organization_id: string
          user_id: string
          was_on_time_due_date?: boolean
          was_on_time_timer?: boolean
        }
        Update: {
          base_points?: number
          bonus_due_date?: number
          bonus_timer?: number
          card_id?: string
          completed_at?: string
          had_due_date?: boolean
          had_timer?: boolean
          id?: string
          organization_id?: string
          user_id?: string
          was_on_time_due_date?: boolean
          was_on_time_timer?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "task_completion_logs_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "kanban_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_match_log: {
        Row: {
          id: string
          lead_id: string
          matched_at: string
          matched_keyword: string
          organization_id: string
          whatsapp_instance_id: string
        }
        Insert: {
          id?: string
          lead_id: string
          matched_at?: string
          matched_keyword: string
          organization_id: string
          whatsapp_instance_id: string
        }
        Update: {
          id?: string
          lead_id?: string
          matched_at?: string
          matched_keyword?: string
          organization_id?: string
          whatsapp_instance_id?: string
        }
        Relationships: []
      }
      whatsapp_channel_members: {
        Row: {
          created_at: string
          organization_id: string
          user_id: string
          whatsapp_instance_id: string
        }
        Insert: {
          created_at?: string
          organization_id: string
          user_id: string
          whatsapp_instance_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          user_id?: string
          whatsapp_instance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_channel_members_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_tracking_rules: {
        Row: {
          case_sensitive: boolean
          created_at: string
          detect_unknown_contacts: boolean
          enabled: boolean
          keywords: string[]
          match_mode: string
          organization_id: string
          updated_at: string
          whatsapp_instance_id: string
        }
        Insert: {
          case_sensitive?: boolean
          created_at?: string
          detect_unknown_contacts?: boolean
          enabled?: boolean
          keywords?: string[]
          match_mode?: string
          organization_id: string
          updated_at?: string
          whatsapp_instance_id: string
        }
        Update: {
          case_sensitive?: boolean
          created_at?: string
          detect_unknown_contacts?: boolean
          enabled?: boolean
          keywords?: string[]
          match_mode?: string
          organization_id?: string
          updated_at?: string
          whatsapp_instance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_tracking_rules_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_instances: {
          Row: {
            accepts_leads: boolean
            channel_color: string | null
            channel_name: string | null
            connected_at: string | null
            created_at: string
          id: string
          instance_name: string
          lead_alert_group_id: string | null
          lead_alert_last_sent_at: string | null
          lead_alert_source_filters: string[]
          lead_alert_interest_rules: Json
          lead_alerts_enabled: boolean
          organization_id: string | null
          phone_number: string | null
          qr_code: string | null
          status: string
          updated_at: string
          user_id: string
          webhook_url: string | null
        }
          Insert: {
            accepts_leads?: boolean
            channel_color?: string | null
            channel_name?: string | null
            connected_at?: string | null
            created_at?: string
          id?: string
          instance_name: string
          lead_alert_group_id?: string | null
          lead_alert_last_sent_at?: string | null
          lead_alert_source_filters?: string[]
          lead_alert_interest_rules?: Json
          lead_alerts_enabled?: boolean
          organization_id?: string | null
          phone_number?: string | null
          qr_code?: string | null
          status?: string
          updated_at?: string
          user_id: string
          webhook_url?: string | null
        }
          Update: {
            accepts_leads?: boolean
            channel_color?: string | null
            channel_name?: string | null
            connected_at?: string | null
            created_at?: string
          id?: string
          instance_name?: string
          lead_alert_group_id?: string | null
          lead_alert_last_sent_at?: string | null
          lead_alert_source_filters?: string[]
          lead_alert_interest_rules?: Json
          lead_alerts_enabled?: boolean
          organization_id?: string | null
          phone_number?: string | null
          qr_code?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_instances_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      panel_ad_entries_daily: {
        Args: { p_organization_id: string; p_from: string; p_to: string }
        Returns: {
          day: string
          leads: number
          source_key: string
          source_label: string
        }[]
      }
      panel_attendance: {
        Args: { p_organization_id: string; p_from: string; p_to: string; p_funnel_id?: string }
        Returns: {
          attended: number
          confirmed: number
          day: string
          lost: number
          new_leads: number
          no_show: number
          scheduled: number
          scheduled_from_ads: number
          won: number
        }[]
      }
      lead_open_tasks: {
        Args: { p_lead_ids: string[] }
        Returns: {
          card_id: string
          due_date: string | null
          lead_id: string
        }[]
      }
      admin_logout_system: {
        Args: { p_token: string }
        Returns: undefined
      }
      admin_get_user_subscription: {
        Args: { p_user_id: string }
        Returns: Json
      }
      admin_create_announcement: {
        Args: {
          p_token: string
          p_title: string
          p_content: string
          p_gif_url?: string | null
          p_template_type?: string | null
          p_target_type?: string
          p_target_organization_id?: string | null
          p_scheduled_at?: string | null
        }
        Returns: string
      }
      admin_update_announcement: {
        Args: {
          p_token: string
          p_id: string
          p_title?: string | null
          p_content?: string | null
          p_gif_url?: string | null
          p_template_type?: string | null
          p_target_type?: string | null
          p_target_organization_id?: string | null
          p_is_active?: boolean | null
          p_scheduled_at?: string | null
        }
        Returns: boolean
      }
      admin_list_announcements: {
        Args: { p_token: string }
        Returns: {
          id: string
          title: string
          content: string
          gif_url: string | null
          template_type: string | null
          target_type: string
          target_organization_id: string | null
          is_active: boolean
          scheduled_at: string | null
          created_by: string | null
          created_at: string
          org_name: string | null
        }[]
      }
      admin_delete_announcement: {
        Args: { p_token: string; p_id: string }
        Returns: boolean
      }
      admin_login_system: {
        Args: { p_email: string; p_password: string }
        Returns: Json
      }
      admin_manage_user_subscription: { Args: { params: Json }; Returns: Json }
      admin_update_subscription: {
        Args: {
          target_amount?: number
          target_organization_id?: string
          target_plan_id: string
          target_user_id: string
        }
        Returns: undefined
      }
      check_admin_password: {
        Args: { p_email: string; p_password: string }
        Returns: boolean
      }
      decrypt_oauth_token: {
        Args: { encrypted_token: string; encryption_key: string }
        Returns: string
      }
      encrypt_oauth_token: {
        Args: { encryption_key: string; plain_token: string }
        Returns: string
      }
      ensure_user_organization: { Args: never; Returns: Json }
      bulk_insert_leads: {
        Args: { p_leads: Json; p_organization_id: string }
        Returns: { inserted: number }
      }
      get_accessible_funnel_ids: {
        Args: { p_organization_id: string }
        Returns: {
          funnel_id: string
        }[]
      }
      get_auth_user_id_by_email: { Args: { p_email: string }; Returns: string }
      get_member_custom_role_permissions: {
        Args: { org_id: string }
        Returns: {
          can_assign_leads: boolean
          can_create_leads: boolean
          can_create_tasks: boolean
          can_delete_leads: boolean
          can_delete_tasks: boolean
          can_edit_all_tasks: boolean
          can_edit_leads: boolean
          can_edit_own_tasks: boolean
          can_manage_automations: boolean
          can_manage_collaborators: boolean
          can_manage_integrations: boolean
          can_manage_tags: boolean
          can_move_leads_pipeline: boolean
          can_send_messages: boolean
          can_view_all_conversations: boolean
          can_view_all_leads: boolean
          can_view_assigned_leads: boolean
          can_view_chat: boolean
          can_view_kanban: boolean
          can_view_pipeline: boolean
          can_view_reports: boolean
          can_view_team_leads: boolean
          custom_role_color: string
          custom_role_id: string
          custom_role_name: string
        }[]
      }
      get_facebook_integrations_masked: {
        Args: never
        Returns: {
          created_at: string
          id: string
          needs_reconnect: boolean
          organization_id: string
          page_id: string
          page_name: string
          selected_form_id: string
          selected_form_name: string
          updated_at: string
          webhook_verified: boolean
        }[]
      }
      get_facebook_token_by_integration: {
        Args: { p_integration_id: string }
        Returns: {
          ad_account_id: string
          encrypted_access_token: string
          encrypted_page_access_token: string
          integration_id: string
          page_id: string
        }[]
      }
      get_facebook_tokens_secure: {
        Args: { p_organization_id: string }
        Returns: {
          ad_account_id: string
          encrypted_access_token: string
          encrypted_page_access_token: string
          integration_id: string
          page_id: string
        }[]
      }
      get_my_org_ids: { Args: never; Returns: string[] }
      get_my_org_ids_final: { Args: never; Returns: string[] }
      get_my_organization_memberships: {
        Args: never
        Returns: {
          is_owner: boolean
          organization_id: string
          organization_name: string
          role: string
        }[]
      }
      get_my_whatsapp_instances: {
        Args: never
          Returns: {
            accepts_leads: boolean
            connected_at: string | null
            created_at: string
          id: string
          instance_name: string
          organization_id: string | null
          phone_number: string | null
          qr_code: string | null
          status: string
          updated_at: string
          user_id: string
          webhook_url: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "whatsapp_instances"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_pipeline_stage_counts: {
        Args: {
          p_organization_id: string
          p_funnel_id?: string | null
          p_responsavel_user_ids?: string[] | null
          p_responsavel_user_id?: string | null
        }
        Returns: {
          stage_id: string
          lead_count: number
        }[]
      }
      get_organization_members_masked: {
        Args: { p_organization_id?: string | null }
        Returns: {
          avatar_url: string
          created_at: string
          email: string
          full_name: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["organization_role"]
          user_id: string
        }[]
      }
      get_user_details: {
        Args: { _target_user_id: string }
        Returns: {
          avatar_url: string
          created_at: string
          email: string
          email_confirmed_at: string
          full_name: string
          job_title: string
          last_sign_in_at: string
          organization_id: string
          organization_name: string
          user_id: string
          user_role: string
        }[]
      }
      get_user_organization_id: { Args: { _user_id: string }; Returns: string }
      get_user_organization_role: {
        Args: { _user_id: string }
        Returns: {
          organization_id: string
          role: Database["public"]["Enums"]["organization_role"]
        }[]
      }
      get_user_role_in_org: {
        Args: { p_org_id: string; p_user_id: string }
        Returns: string
      }
      has_org_access: { Args: { org_id: string }; Returns: boolean }
      has_role: { Args: { _role: string; _user_id: string }; Returns: boolean }
      is_same_organization: {
        Args: { _organization_id: string; _user_id: string }
        Returns: boolean
      }
      preview_organization_member_deletion: {
        Args: { p_member_id: string; p_organization_id: string }
        Returns: {
          active_leads: number
          closed_leads: number
          has_auth_user: boolean
          member_name: string
          roulettes_in: number
          teams_as_leader: number
        }
      }
      consortium_commission_generate_pending: {
        Args: { p_organization_id: string }
        Returns: number
      }
      consortium_sales_summary: {
        Args: { p_from: string; p_organization_id: string; p_to: string }
        Returns: {
          credit_total: number
          sales_count: number
          seller_user_id: string | null
        }[]
      }
      view_consortium_proposal: {
        Args: { p_token: string }
        Returns: Json
      }
      set_consortium_sale_rule: {
        Args: { p_organization_id: string; p_rule: string }
        Returns: string
      }
      set_ranking_show_values: {
        Args: { p_organization_id: string; p_show: boolean }
        Returns: boolean
      }
      set_organization_segment: {
        Args: { p_organization_id: string; p_segment: string }
        Returns: string
      }
      funnel_intelligence: {
        Args: { p_from: string; p_funnel_id: string; p_organization_id: string; p_to: string }
        Returns: Json
      }
      attendance_metrics: {
        Args: { p_from: string; p_organization_id: string; p_to: string }
        Returns: {
          answered: number
          answered_5min: number
          avg_seconds: number | null
          channels: number
          channels_connected: number
          conversations: number
          first_response_avg_seconds: number | null
          median_seconds: number | null
          oldest_pending_at: string | null
          pending: number
          user_id: string
        }[]
      }
      campaign_standings: {
        Args: { p_campaign_id: string }
        Returns: { entity_id: string; entity_type: string; hidden: boolean; value: number | null }[]
      }
      end_impersonation: { Args: { p_log_id: string }; Returns: boolean }
      gamification_refresh: { Args: { p_organization_id: string }; Returns: undefined }
      get_tv_token: { Args: { p_organization_id: string }; Returns: string | null }
      goals_progress: {
        Args: { p_month: string; p_organization_id: string }
        Returns: { achieved: number | null; goal_id: string; metric: string; scope: string; scope_id: string | null; target: number | null }[]
      }
      ranking_feed: {
        Args: { p_limit?: number; p_organization_id: string }
        Returns: { amount: number | null; id: string; kind: string; occurred_at: string; user_id: string }[]
      }
      seller_profile: { Args: { p_daily_points?: number; p_organization_id: string; p_user_id: string }; Returns: Json }
      set_tv_token: { Args: { p_enable: boolean; p_organization_id: string }; Returns: string | null }
      tv_board: { Args: { p_token: string }; Returns: Json }
      ranking_board: {
        Args: { p_from: string; p_organization_id: string; p_to: string }
        Returns: {
          fast_replies: number
          leads_received: number
          meetings_done: number
          meetings_scheduled: number
          points: number
          production: number | null
          sales: number
          user_id: string
        }[]
      }
      reveal_ranking_competition: {
        Args: { p_org_id: string }
        Returns: boolean
      }
      safe_calculate_daily_revenue: { Args: { p_token: string }; Returns: Json }
      safe_calculate_mrr: { Args: { p_token: string }; Returns: Json }
      safe_count_main_users: { Args: { p_token: string }; Returns: number }
      safe_count_paying_users: { Args: { p_token: string }; Returns: Json }
      safe_delete_admin: {
        Args: { p_target_email: string; p_token: string }
        Returns: { error?: string; success: boolean }
      }
      safe_get_all_subscriptions: {
        Args: { p_token: string }
        Returns: { plan_id: string; user_id: string }[]
      }
      safe_get_user_subscription: {
        Args: { p_token: string; user_id: string }
        Returns: Json
      }
      safe_list_all_users: { Args: { p_token: string }; Returns: Json }
      safe_list_admins: {
        Args: { p_token: string }
        Returns: { created_at: string; email: string }[]
      }
      safe_list_owner_users: {
        Args: { p_token: string }
        Returns: {
          created_at: string
          email: string
          email_confirmed_at: string | null
          id: string
          is_active: boolean | null
          last_sign_in_at: string | null
          organization_name: string | null
        }[]
      }
      safe_manage_user_subscription: {
        Args: {
          p_organization_id?: string
          p_plan_id: string
          p_token: string
          p_user_id: string
        }
        Returns: Json
      }
      safe_subscription_growth: { Args: { p_token: string }; Returns: Json }
      set_user_active_organization: {
        Args: { _org_id: string }
        Returns: boolean
      }
      update_facebook_tokens_secure: {
        Args: {
          p_encrypted_access_token: string
          p_encrypted_page_access_token: string
          p_integration_id: string
        }
        Returns: boolean
      }
      upsert_admin_credential: {
        Args: { p_email: string; p_password: string }
        Returns: { error?: string; success: boolean }
      }
      validate_admin_token: { Args: { p_token: string }; Returns: boolean }
    }
    Enums: {
      app_role: "super_admin" | "owner" | "admin" | "member"
      organization_role: "owner" | "admin" | "member"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["super_admin", "owner", "admin", "member"],
      organization_role: ["owner", "admin", "member"],
    },
  },
} as const
